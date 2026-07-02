import * as THREE from 'three';
import type { SceneParams } from '../presets';
import { glowTexture } from './textures';

interface CloudSprite {
  sprite: THREE.Sprite;
  baseX: number;
  speed: number;
  /** Clouds appear in order of rank as density rises (0 = first). */
  rank: number;
  scale: number;
}

const COUNT = 18;
const SPAN = 30; // world-units of horizontal wraparound

const WHITE = new THREE.Color('#ffffff');
const STORM = new THREE.Color('#5a6572');

/** Drifting soft billboard sprites. One texture, ≤18 sprites, one material each. */
export class CloudLayer {
  readonly group = new THREE.Group();
  private clouds: CloudSprite[] = [];
  private texture: THREE.Texture;

  constructor() {
    this.texture = glowTexture(256, 'rgba(255,255,255,0.9)', 'rgba(255,255,255,0)');
    for (let i = 0; i < COUNT; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.texture,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(material);
      const scale = 4 + Math.random() * 6;
      sprite.scale.set(scale * 1.8, scale * 0.62, 1);
      sprite.position.set(
        (Math.random() - 0.5) * SPAN,
        2.5 + Math.random() * 4.5,
        -10 - Math.random() * 6,
      );
      this.group.add(sprite);
      this.clouds.push({
        sprite,
        baseX: sprite.position.x,
        speed: 0.25 + Math.random() * 0.5,
        rank: i / COUNT,
        scale,
      });
    }
  }

  update(_time: number, dt: number, params: SceneParams): void {
    const drift = (0.1 + params.wind * 1.4) * dt;
    for (const cloud of this.clouds) {
      // Density gates clouds in rank order, with a soft edge for the newest one.
      const visibility = THREE.MathUtils.clamp((params.cloudDensity - cloud.rank) * 6, 0, 1);
      const material = cloud.sprite.material;
      material.opacity = visibility * 0.75;
      cloud.sprite.visible = visibility > 0.01;
      if (!cloud.sprite.visible) continue;

      material.color.copy(WHITE).lerp(STORM, params.cloudDarkness);
      cloud.sprite.position.x += drift * cloud.speed;
      if (cloud.sprite.position.x > SPAN / 2) cloud.sprite.position.x -= SPAN;
    }
  }

  dispose(): void {
    this.texture.dispose();
    for (const cloud of this.clouds) cloud.sprite.material.dispose();
  }
}
