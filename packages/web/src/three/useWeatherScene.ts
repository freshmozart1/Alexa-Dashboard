import * as THREE from 'three';
import type { ConditionKind } from '../lib/wmo';
import { CALM, lerpParams, paramsFor, type SceneParams } from './presets';
import { CloudLayer } from './layers/clouds';
import { LightningLayer } from './layers/lightning';
import { PrecipitationLayer } from './layers/precipitation';
import { SkyLayer } from './layers/sky';
import { TreeLayer } from './layers/trees';

export interface WeatherSceneHandle {
  applyWeather(kind: ConditionKind, intensity: number, wind: number, isDay: boolean): void;
  dispose(): void;
}

const TRANSITION_S = 2;

/**
 * Owns the WebGL renderer and the render loop. Everything here is plain
 * module-scope state — no Vue reactivity may ever touch three.js objects
 * (proxied Object3Ds destroy frame rates).
 */
export function createWeatherScene(canvas: HTMLCanvasElement): WeatherSceneHandle | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true, // the CSS sky gradient shows through
      antialias: false,
      powerPreference: 'low-power',
    });
  } catch {
    return null; // WebGL unavailable — caller falls back to the CSS gradient
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 120);
  camera.position.set(0, 0, 9);

  // Particle budget scales with viewport so phones draw ~40% of desktop.
  const budget = Math.round(
    3000 * Math.min(1, (window.innerWidth * window.innerHeight) / (1440 * 900)),
  );

  const sky = new SkyLayer();
  const clouds = new CloudLayer();
  const precipitation = new PrecipitationLayer(Math.max(800, budget));
  const trees = new TreeLayer();
  const lightning = new LightningLayer();

  // Fog: a translucent gray veil between the scenery and the camera.
  const hazeMaterial = new THREE.MeshBasicMaterial({
    color: '#aeb8c2',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hazeGeometry = new THREE.PlaneGeometry(60, 40);
  const haze = new THREE.Mesh(hazeGeometry, hazeMaterial);
  haze.position.set(0, 0, -5);

  scene.add(lightning.mesh, sky.group, clouds.group, precipitation.group, trees.group, haze);

  let from: SceneParams = { ...CALM };
  let target: SceneParams = { ...CALM };
  let current: SceneParams = { ...CALM };
  let progress = 1;

  let time = 0;
  let lastFrame = performance.now();
  let raf = 0;
  let running = false;
  let disposed = false;

  function resize(): void {
    const { innerWidth: w, innerHeight: h } = window;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    // Clamp dt so returning from a background tab doesn't teleport particles.
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    time += dt;

    if (progress < 1) {
      progress = Math.min(1, progress + dt / TRANSITION_S);
      const eased = progress * progress * (3 - 2 * progress);
      current = progress >= 1 ? target : lerpParams(from, target, eased);
    }

    sky.update(time, current);
    clouds.update(time, dt, current);
    precipitation.update(time, dt, current);
    trees.update(time, current);
    lightning.update(time, current);
    hazeMaterial.opacity = current.haze * 0.45;

    renderer.render(scene, camera);
  }

  function start(): void {
    if (running || disposed) return;
    running = true;
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop(): void {
    running = false;
    cancelAnimationFrame(raf);
  }

  // Kill the loop entirely while the tab is hidden.
  const onVisibility = () => {
    if (document.visibilityState === 'visible') start();
    else stop();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', resize);

  resize();
  start();

  return {
    applyWeather(kind, intensity, wind, isDay) {
      from = { ...current };
      target = paramsFor(kind, intensity, wind, isDay);
      progress = 0;
    },
    dispose() {
      disposed = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      sky.dispose();
      clouds.dispose();
      precipitation.dispose();
      trees.dispose();
      lightning.dispose();
      hazeGeometry.dispose();
      hazeMaterial.dispose();
      renderer.dispose();
    },
  };
}
