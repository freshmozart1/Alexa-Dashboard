<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ toggle: [on: boolean] }>();
</script>

<template>
  <button
    class="toggle"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    @click="emit('toggle', !modelValue)"
  >
    <span class="knob" />
  </button>
</template>

<style scoped>
.toggle {
  --w: 48px;
  --h: 28px;
  width: var(--w);
  height: var(--h);
  border-radius: calc(var(--h) / 2);
  background: color-mix(in srgb, var(--muted) 35%, transparent);
  border: 1px solid var(--line);
  position: relative;
  flex: none;
  transition: background 0.2s ease;
}

.toggle[aria-checked='true'] {
  background: linear-gradient(135deg, var(--accent), var(--accent-deep));
  box-shadow: 0 0 14px var(--glow);
}

.toggle:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(var(--h) - 6px);
  height: calc(var(--h) - 6px);
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 0.2s ease;
}

.toggle[aria-checked='true'] .knob {
  transform: translateX(calc(var(--w) - var(--h) + 2px));
}
</style>
