import * as THREE from 'three';
import type { SceneParams } from '../presets';

interface Tree {
  group: THREE.Group;
  phase: number;
  flexibility: number;
}

const DAY = new THREE.Color('#2c5540');
const NIGHT = new THREE.Color('#16241f');
const TRUNK_DAY = new THREE.Color('#4a3826');
const TRUNK_NIGHT = new THREE.Color('#211a12');

/**
 * Low-poly conifer silhouettes along the bottom edge. Wind sways each tree by
 * rotating it around its base — 7 objects, trivially cheap, reads clearly.
 */
export class TreeLayer {
  readonly group = new THREE.Group();
  private trees: Tree[] = [];
  private foliage: THREE.MeshBasicMaterial;
  private trunk: THREE.MeshBasicMaterial;
  private geometries: THREE.BufferGeometry[] = [];

  constructor() {
    this.foliage = new THREE.MeshBasicMaterial({ color: DAY.clone() });
    this.trunk = new THREE.MeshBasicMaterial({ color: TRUNK_DAY.clone() });

    const positions = [-11, -7.5, -4.5, 0, 3.5, 7, 10.5];
    for (const [index, x] of positions.entries()) {
      const size = 0.8 + Math.random() * 0.9;
      const tree = this.makeTree(size);
      tree.position.set(x + (Math.random() - 0.5) * 1.2, -5.4, -6 - (index % 3) * 1.6);
      this.group.add(tree);
      this.trees.push({
        group: tree,
        phase: Math.random() * Math.PI * 2,
        flexibility: 0.7 + Math.random() * 0.6,
      });
    }
  }

  private makeTree(size: number): THREE.Group {
    const tree = new THREE.Group();
    const trunkGeo = new THREE.CylinderGeometry(0.08 * size, 0.12 * size, 0.7 * size, 5);
    this.geometries.push(trunkGeo);
    const trunk = new THREE.Mesh(trunkGeo, this.trunk);
    trunk.position.y = 0.35 * size;
    tree.add(trunk);

    // Three stacked cones, narrowing upward.
    const tiers = [
      { radius: 1.0, height: 1.3, y: 1.1 },
      { radius: 0.75, height: 1.1, y: 1.9 },
      { radius: 0.5, height: 0.9, y: 2.6 },
    ];
    for (const tier of tiers) {
      const geo = new THREE.ConeGeometry(tier.radius * size, tier.height * size, 7);
      this.geometries.push(geo);
      const cone = new THREE.Mesh(geo, this.foliage);
      cone.position.y = tier.y * size;
      tree.add(cone);
    }
    return tree;
  }

  update(time: number, params: SceneParams): void {
    const wind = params.wind;
    const nightness = Math.max(params.moon, params.cloudDarkness * 0.6);
    this.foliage.color.copy(DAY).lerp(NIGHT, nightness);
    this.trunk.color.copy(TRUNK_DAY).lerp(TRUNK_NIGHT, nightness);

    for (const tree of this.trees) {
      // Base lean downwind plus oscillation; gusts via a second sine.
      const gust = Math.sin(time * 2.3 + tree.phase) * Math.sin(time * 0.61 + tree.phase * 2);
      tree.group.rotation.z =
        -wind * 0.08 * tree.flexibility - gust * wind * 0.075 * tree.flexibility;
    }
  }

  dispose(): void {
    for (const geo of this.geometries) geo.dispose();
    this.foliage.dispose();
    this.trunk.dispose();
  }
}
