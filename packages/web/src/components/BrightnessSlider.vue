<script setup lang="ts">
import { computed, ref } from 'vue';

const props = defineProps<{
  value: number;
  disabled?: boolean;
}>();

const emit = defineEmits<{ set: [brightness: number] }>();

// While dragging we show the local value; committed state comes back via the store.
const dragValue = ref<number | null>(null);
const shown = computed(() => dragValue.value ?? props.value);

const THROTTLE_MS = 250;
let lastSent = 0;

function onInput(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  dragValue.value = value;
  const now = Date.now();
  if (now - lastSent >= THROTTLE_MS) {
    lastSent = now;
    emit('set', value);
  }
}

function onChange(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  lastSent = Date.now();
  emit('set', value);
  dragValue.value = null;
}
</script>

<template>
  <label class="brightness">
    <span class="sr-only">Brightness</span>
    <input
      type="range"
      min="1"
      max="100"
      :value="shown"
      :disabled="disabled"
      @input="onInput"
      @change="onChange"
    />
    <span class="pct">{{ shown }}%</span>
  </label>
</template>

<style scoped>
.brightness {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pct {
  font-size: 0.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
  min-width: 4ch;
  text-align: right;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

input[type='range'] {
  flex: 1;
  appearance: none;
  -webkit-appearance: none;
  height: 28px;
  background: transparent;
  margin: 0;
}

input[type='range']::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 3px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--accent) 65%, transparent),
    color-mix(in srgb, var(--muted) 30%, transparent)
  );
}

input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 22px;
  height: 22px;
  margin-top: -8px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid var(--line);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}

input[type='range']::-moz-range-track {
  height: 6px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--muted) 30%, transparent);
}

input[type='range']::-moz-range-thumb {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid var(--line);
}

input[type='range']:disabled {
  opacity: 0.4;
}
</style>
