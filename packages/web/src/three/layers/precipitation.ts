import * as THREE from 'three';
import type { SceneParams } from '../presets';
import { rainTexture, snowTexture } from './textures';

const BOX = { width: 26, height: 16, depth: 10 }; // spawn volume in front of the camera

interface System {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
  velocities: Float32Array;
  phases: Float32Array;
  capacity: number;
}

/**
 * Rain and snow as two THREE.Points systems — one draw call each. Particle
 * positions are mutated in place; intensity controls the draw range so quiet
 * weather costs almost nothing.
 */
export class PrecipitationLayer {
  readonly group = new THREE.Group();
  private rain: System;
  private snow: System;

  constructor(budget: number) {
    this.rain = this.makeSystem(budget, {
      map: rainTexture(),
      size: 0.55,
      color: new THREE.Color('#cfe0f5'),
      opacity: 0.55,
    });
    this.snow = this.makeSystem(Math.round(budget * 0.6), {
      map: snowTexture(),
      size: 0.22,
      color: new THREE.Color('#ffffff'),
      opacity: 0.9,
    });
    this.group.add(this.rain.points, this.snow.points);
  }

  private makeSystem(
    capacity: number,
    opts: { map: THREE.Texture; size: number; color: THREE.Color; opacity: number },
  ): System {
    const positions = new Float32Array(capacity * 3);
    const velocities = new Float32Array(capacity);
    const phases = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) {
      positions[i * 3] = (Math.random() - 0.5) * BOX.width;
      positions[i * 3 + 1] = Math.random() * BOX.height - 2;
      positions[i * 3 + 2] = -3 - Math.random() * BOX.depth;
      velocities[i] = 0.6 + Math.random() * 0.7;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      map: opts.map,
      size: opts.size,
      color: opts.color,
      transparent: true,
      opacity: opts.opacity,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geometry, material);
    points.visible = false;
    points.frustumCulled = false; // positions move every frame; skip recomputing bounds
    return { points, geometry, material, velocities, phases, capacity };
  }

  update(time: number, dt: number, params: SceneParams): void {
    this.updateSystem(this.rain, time, dt, params.rain, {
      fallSpeed: 22,
      skew: 6,
      flutter: 0,
      wind: params.wind,
    });
    this.updateSystem(this.snow, time, dt, params.snow, {
      fallSpeed: 2.2,
      skew: 3.5,
      flutter: 0.8,
      wind: params.wind,
    });
  }

  private updateSystem(
    system: System,
    time: number,
    dt: number,
    intensity: number,
    motion: { fallSpeed: number; skew: number; flutter: number; wind: number },
  ): void {
    const active = Math.round(system.capacity * intensity);
    system.points.visible = active > 0;
    if (active === 0) return;
    system.geometry.setDrawRange(0, active);

    const positions = system.geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = positions.array as Float32Array;
    for (let i = 0; i < active; i++) {
      const j = i * 3;
      const v = system.velocities[i] ?? 1;
      array[j + 1]! -= motion.fallSpeed * v * dt;
      array[j]! += motion.wind * motion.skew * v * dt;
      if (motion.flutter > 0) {
        array[j]! += Math.sin(time * 1.7 + (system.phases[i] ?? 0)) * motion.flutter * dt;
      }
      // Recycle particles that left the volume.
      if (array[j + 1]! < -3) {
        array[j + 1]! = BOX.height - 2;
        array[j]! = (Math.random() - 0.5) * BOX.width;
      }
      if (array[j]! > BOX.width / 2) array[j]! -= BOX.width;
    }
    positions.needsUpdate = true;
  }

  dispose(): void {
    for (const system of [this.rain, this.snow]) {
      system.geometry.dispose();
      system.material.map?.dispose();
      system.material.dispose();
    }
  }
}
