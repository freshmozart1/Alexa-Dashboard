import * as THREE from 'three';
import type { SceneParams } from '../presets';
import { glowTexture, moonTexture } from './textures';

/**
 * Sun disc + glow and crescent moon. The sky gradient itself is CSS behind the
 * transparent canvas (cheap, smooth-transitioning); this layer only adds the
 * celestial bodies.
 */
export class SkyLayer {
  readonly group = new THREE.Group();
  private sun: THREE.Sprite;
  private sunGlow: THREE.Sprite;
  private moon: THREE.Sprite;
  private textures: THREE.Texture[] = [];

  constructor() {
    const sunCore = glowTexture(128, 'rgba(255, 244, 214, 1)', 'rgba(255, 214, 130, 0)');
    const sunHalo = glowTexture(128, 'rgba(255, 200, 100, 0.55)', 'rgba(255, 190, 90, 0)');
    const moonTex = moonTexture(128);
    this.textures.push(sunCore, sunHalo, moonTex);

    this.sun = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: sunCore, transparent: true, depthWrite: false }),
    );
    this.sun.scale.setScalar(3.2);

    this.sunGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: sunHalo, transparent: true, depthWrite: false }),
    );
    this.sunGlow.scale.setScalar(9);

    this.moon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false }),
    );
    this.moon.scale.setScalar(2.6);

    const position = new THREE.Vector3(-5.5, 5.2, -14);
    this.sun.position.copy(position);
    this.sunGlow.position.copy(position);
    this.moon.position.copy(position);

    this.group.add(this.sunGlow, this.sun, this.moon);
  }

  update(time: number, params: SceneParams): void {
    const sunMat = this.sun.material;
    const glowMat = this.sunGlow.material;
    const moonMat = this.moon.material;
    sunMat.opacity = params.sun;
    glowMat.opacity = params.sun * (0.75 + 0.25 * Math.sin(time * 0.7));
    moonMat.opacity = params.moon * 0.9;
    this.sun.visible = params.sun > 0.01;
    this.sunGlow.visible = this.sun.visible;
    this.moon.visible = params.moon > 0.01;
    // Gentle breathing of the halo size.
    this.sunGlow.scale.setScalar(9 + Math.sin(time * 0.5) * 0.5);
  }

  dispose(): void {
    for (const tex of this.textures) tex.dispose();
    this.sun.material.dispose();
    this.sunGlow.material.dispose();
    this.moon.material.dispose();
  }
}
