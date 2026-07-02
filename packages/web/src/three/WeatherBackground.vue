<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import type { ConditionKind } from '../lib/wmo';
import { useUiStore } from '../stores/ui';
import { useWeatherStore } from '../stores/weather';
import type { WeatherSceneHandle } from './useWeatherScene';

const weather = useWeatherStore();
const ui = useUiStore();

const canvasEl = ref<HTMLCanvasElement | null>(null);
let scene: WeatherSceneHandle | null = null;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dev/test override: ?scene=rain&wind=0.8&night=1 forces a preset.
const KINDS: ConditionKind[] = ['clear', 'partly', 'overcast', 'fog', 'drizzle', 'rain', 'snow', 'thunder'];
const params = new URLSearchParams(location.search);
const sceneOverride = KINDS.find((k) => k === params.get('scene')) ?? null;
const windOverride = params.has('wind') ? Number(params.get('wind')) : null;
const nightOverride = params.get('night') === '1';

interface Effective {
  kind: ConditionKind;
  intensity: number;
  wind: number;
  isDay: boolean;
}

const effective = computed<Effective>(() => {
  if (sceneOverride) {
    return {
      kind: sceneOverride,
      intensity: 1,
      wind: windOverride ?? (sceneOverride === 'thunder' ? 0.8 : 0.3),
      isDay: !nightOverride,
    };
  }
  return {
    kind: weather.condition?.kind ?? 'partly',
    intensity: weather.condition?.intensity ?? 0,
    wind: windOverride ?? weather.wind,
    isDay: weather.weather ? weather.weather.isDay : !ui.resolvedDark,
  };
});

onMounted(async () => {
  if (reducedMotion || !canvasEl.value) return;
  // three.js is ~0.5 MB — load it after the dashboard has painted.
  const { createWeatherScene } = await import('./useWeatherScene');
  if (!canvasEl.value) return;
  scene = createWeatherScene(canvasEl.value);
  watchEffect(() => {
    const e = effective.value;
    scene?.applyWeather(e.kind, e.intensity, e.wind, e.isDay);
  });
});

onBeforeUnmount(() => {
  scene?.dispose();
  scene = null;
});

// CSS sky gradient — always rendered; the WebGL canvas draws on top of it.
const GRADIENTS: Record<ConditionKind, [day: string, night: string]> = {
  clear: ['#6db3e8, #cde4f4', '#0a1228, #1c2b47'],
  partly: ['#7fb5dd, #d3e3ee', '#0c1526, #223148'],
  overcast: ['#8d9aa8, #c3ccd4', '#11161e, #272f3a'],
  fog: ['#a8b2ba, #d8dde1', '#161a20, #2b323b'],
  drizzle: ['#7c93a8, #b9c8d3', '#0e141d, #232e3c'],
  rain: ['#5f7891, #a3b7c6', '#0a0f17, #1d2836'],
  snow: ['#a3b6c8, #e3ebf1', '#141a24, #2e3947'],
  thunder: ['#4a5a70, #8195a8', '#070b12, #182230'],
};

const gradient = computed(() => {
  const e = effective.value;
  const pair = GRADIENTS[e.kind];
  const stops = e.isDay && !ui.resolvedDark ? pair[0] : pair[1];
  return `linear-gradient(180deg, ${stops})`;
});
</script>

<template>
  <div class="weather-bg" :style="{ background: gradient }" aria-hidden="true">
    <canvas v-if="!reducedMotion" ref="canvasEl" class="weather-canvas" />
  </div>
</template>

<style scoped>
.weather-bg {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  transition: background 2s ease;
}

.weather-canvas {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
