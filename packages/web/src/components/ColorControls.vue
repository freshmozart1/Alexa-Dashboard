<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Capabilities, DeviceState } from '@dashboard/shared';

const props = defineProps<{
  capabilities: Capabilities;
  state: DeviceState;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  color: [hue: number, saturation: number];
  colorTemp: [kelvin: number];
}>();

const hasColor = computed(() => !!props.capabilities.color);
const tempRange = computed(() => props.capabilities.colorTemp ?? null);

const mode = ref<'color' | 'white'>(hasColor.value ? 'color' : 'white');

// ---- hue/saturation wheel ----------------------------------------------------

const WHEEL = 148;
const wheelEl = ref<HTMLDivElement | null>(null);
const drag = ref<{ hue: number; sat: number } | null>(null);
const THROTTLE_MS = 250;
let lastSent = 0;

const hue = computed(() => drag.value?.hue ?? props.state.hue ?? 0);
const sat = computed(() => drag.value?.sat ?? props.state.saturation ?? 100);

const dotStyle = computed(() => {
  const angle = (hue.value * Math.PI) / 180;
  const radius = (sat.value / 100) * (WHEEL / 2 - 12);
  const x = WHEEL / 2 + Math.cos(angle) * radius;
  const y = WHEEL / 2 + Math.sin(angle) * radius;
  return { left: `${x}px`, top: `${y}px`, background: `hsl(${hue.value} ${sat.value}% 60%)` };
});

function pick(event: PointerEvent, final: boolean): void {
  const el = wheelEl.value;
  if (!el || props.disabled) return;
  const rect = el.getBoundingClientRect();
  const dx = event.clientX - rect.left - rect.width / 2;
  const dy = event.clientY - rect.top - rect.height / 2;
  const h = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);
  const s = Math.round(Math.min(1, Math.hypot(dx, dy) / (rect.width / 2 - 12)) * 100);
  drag.value = { hue: h, sat: s };
  const now = Date.now();
  if (final || now - lastSent >= THROTTLE_MS) {
    lastSent = now;
    emit('color', h, s);
  }
  if (final) drag.value = null;
}

function onPointerDown(event: PointerEvent): void {
  (event.target as HTMLElement).setPointerCapture(event.pointerId);
  pick(event, false);
}

// ---- color temperature ---------------------------------------------------------

const dragKelvin = ref<number | null>(null);
const kelvin = computed(
  () => dragKelvin.value ?? props.state.colorTempK ?? tempRange.value?.minK ?? 2700,
);
let lastKelvinSent = 0;

function onKelvinInput(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  dragKelvin.value = value;
  const now = Date.now();
  if (now - lastKelvinSent >= THROTTLE_MS) {
    lastKelvinSent = now;
    emit('colorTemp', value);
  }
}

function onKelvinChange(event: Event): void {
  emit('colorTemp', Number((event.target as HTMLInputElement).value));
  dragKelvin.value = null;
}
</script>

<template>
  <div class="color-controls">
    <div v-if="hasColor && tempRange" class="modes" role="tablist">
      <button
        role="tab"
        :aria-selected="mode === 'color'"
        :class="{ active: mode === 'color' }"
        @click="mode = 'color'"
      >
        Color
      </button>
      <button
        role="tab"
        :aria-selected="mode === 'white'"
        :class="{ active: mode === 'white' }"
        @click="mode = 'white'"
      >
        White
      </button>
    </div>

    <div
      v-if="hasColor && mode === 'color'"
      ref="wheelEl"
      class="wheel"
      :class="{ disabled }"
      :style="{ width: `${WHEEL}px`, height: `${WHEEL}px` }"
      @pointerdown="onPointerDown"
      @pointermove="(e) => e.buttons === 1 && pick(e, false)"
      @pointerup="(e) => pick(e, true)"
    >
      <span class="dot" :style="dotStyle" />
    </div>

    <label v-if="tempRange && (!hasColor || mode === 'white')" class="temp">
      <span class="temp-label">Warm</span>
      <input
        type="range"
        :min="tempRange.minK"
        :max="tempRange.maxK"
        step="50"
        :value="kelvin"
        :disabled="disabled"
        @input="onKelvinInput"
        @change="onKelvinChange"
      />
      <span class="temp-label">Cool</span>
    </label>
  </div>
</template>

<style scoped>
.color-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 10px;
}

.modes {
  display: flex;
  gap: 4px;
  background: color-mix(in srgb, var(--muted) 15%, transparent);
  border-radius: 999px;
  padding: 3px;
}

.modes button {
  font-size: 0.8rem;
  font-weight: 600;
  padding: 4px 14px;
  border-radius: 999px;
  color: var(--muted);
}

.modes button.active {
  background: var(--surface-strong);
  color: var(--ink);
}

.wheel {
  position: relative;
  border-radius: 50%;
  touch-action: none;
  cursor: crosshair;
  background:
    radial-gradient(circle closest-side, #fff 0%, rgba(255, 255, 255, 0) 70%),
    conic-gradient(in hsl longer hue, hsl(0 100% 60%) 0deg, hsl(360 100% 60%) 360deg);
  border: 1px solid var(--line);
}

.wheel.disabled {
  opacity: 0.4;
  pointer-events: none;
}

.dot {
  position: absolute;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.temp {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.temp-label {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--muted);
}

.temp input[type='range'] {
  flex: 1;
  appearance: none;
  -webkit-appearance: none;
  height: 28px;
  background: transparent;
  margin: 0;
}

.temp input[type='range']::-webkit-slider-runnable-track {
  height: 8px;
  border-radius: 4px;
  background: linear-gradient(90deg, #ffb46b, #fff6e8, #cfe0ff);
}

.temp input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 22px;
  height: 22px;
  margin-top: -7px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid var(--line);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}

.temp input[type='range']::-moz-range-track {
  height: 8px;
  border-radius: 4px;
  background: linear-gradient(90deg, #ffb46b, #fff6e8, #cfe0ff);
}

.temp input[type='range']::-moz-range-thumb {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid var(--line);
}
</style>
