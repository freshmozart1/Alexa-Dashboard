<script setup lang="ts">
import { computed } from 'vue';
import { useWeatherStore } from '../stores/weather';

const weather = useWeatherStore();

const temp = computed(() =>
  weather.weather ? `${Math.round(weather.weather.tempC)}°` : null,
);
</script>

<template>
  <RouterLink v-if="weather.status === 'error'" class="badge link" to="/settings">
    Set weather location
  </RouterLink>
  <p v-else-if="temp" class="badge">
    <span class="temp">{{ temp }}</span>
    <span class="cond">{{ weather.condition?.label }}</span>
  </p>
  <p v-else class="badge muted">Loading weather…</p>
</template>

<style scoped>
.badge {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
}

.temp {
  font-size: 1.6rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.cond {
  font-size: 0.85rem;
  font-weight: 550;
  color: var(--muted);
}

.muted {
  font-size: 0.85rem;
  color: var(--muted);
}

.link {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--accent-ink);
  text-decoration: none;
  border-bottom: 1px dashed currentColor;
}

[data-theme='dark'] .link {
  color: var(--accent);
}
</style>
