<script setup lang="ts">
import { onMounted } from 'vue';
import { useConnectionStore } from './stores/connection';
import { useToastsStore } from './stores/toasts';
import { useUiStore } from './stores/ui';
import { useWeatherStore } from './stores/weather';
import WeatherBackground from './three/WeatherBackground.vue';

const connection = useConnectionStore();
const weather = useWeatherStore();
const toasts = useToastsStore();
useUiStore(); // instantiating applies the persisted theme

onMounted(() => {
  connection.init();
  weather.init();
});
</script>

<template>
  <WeatherBackground />
  <RouterView />
  <div class="toasts" aria-live="polite">
    <div v-for="toast in toasts.toasts" :key="toast.id" class="toast glass" :class="toast.kind">
      {{ toast.text }}
    </div>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  bottom: max(16px, env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 50;
  width: min(92vw, 420px);
}

.toast {
  padding: 10px 14px;
  font-size: 0.9rem;
  font-weight: 550;
  text-align: center;
}

.toast.error {
  border-color: color-mix(in srgb, var(--danger) 45%, transparent);
}
</style>
