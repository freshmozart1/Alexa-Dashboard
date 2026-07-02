import * as THREE from 'three';
import type { SceneParams } from '../presets';

/**
 * Thunderstorm flashes: a full-scene white quad far behind everything whose
 * opacity spikes in short random bursts (double-strike pattern).
 */
export class LightningLayer {
  readonly mesh: THREE.Mesh;
  private material: THREE.MeshBasicMaterial;
  private geometry: THREE.PlaneGeometry;
  private nextFlash = 0;
  private flashUntil = 0;
  private secondStrike = false;

  constructor() {
    this.geometry = new THREE.PlaneGeometry(80, 50);
    this.material = new THREE.MeshBasicMaterial({
      color: '#eaf2ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.set(0, 6, -18);
    this.mesh.visible = false;
  }

  update(time: number, params: SceneParams): void {
    if (!params.lightning) {
      this.mesh.visible = false;
      this.nextFlash = 0;
      return;
    }
    if (this.nextFlash === 0) this.nextFlash = time + 1 + Math.random() * 4;

    if (time >= this.nextFlash) {
      this.flashUntil = time + 0.12;
      if (this.secondStrike) {
        this.secondStrike = false;
        this.nextFlash = time + 3 + Math.random() * 7;
      } else {
        // Follow up with a second strike shortly after, like real lightning.
        this.secondStrike = Math.random() < 0.6;
        this.nextFlash = this.secondStrike ? time + 0.25 + Math.random() * 0.2 : time + 3 + Math.random() * 7;
      }
    }

    const active = time < this.flashUntil;
    this.mesh.visible = active;
    if (active) {
      const t = 1 - (this.flashUntil - time) / 0.12;
      this.material.opacity = (1 - t) * 0.55;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
