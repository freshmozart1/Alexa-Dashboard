<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import { api } from '../api/http';
import { useToastsStore } from '../stores/toasts';
import { useUiStore, type ThemeChoice } from '../stores/ui';
import { useWeatherStore } from '../stores/weather';
import DeviceMetaEditor from '../components/settings/DeviceMetaEditor.vue';
import RoomManager from '../components/settings/RoomManager.vue';

const weather = useWeatherStore();
const ui = useUiStore();
const toasts = useToastsStore();

const lat = ref('');
const lon = ref('');
watchEffect(() => {
  if (weather.coords) {
    lat.value = String(weather.coords.lat);
    lon.value = String(weather.coords.lon);
  }
});

function saveCoords(): void {
  const parsedLat = Number(lat.value);
  const parsedLon = Number(lon.value);
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLon)) {
    toasts.error('Enter latitude and longitude as numbers, e.g. 52.52 and 13.40');
    return;
  }
  weather.setCoords({ lat: parsedLat, lon: parsedLon });
  toasts.info('Weather location saved');
}

async function scan(): Promise<void> {
  try {
    await api.scan();
    toasts.info('Scanning for devices…');
  } catch {
    toasts.error('Scan failed — is the server reachable?');
  }
}

function setTheme(event: Event): void {
  ui.theme = (event.target as HTMLSelectElement).value as ThemeChoice;
  localStorage.setItem('theme', ui.theme);
}
</script>

<template>
  <div class="page">
    <header class="header">
      <RouterLink class="back" to="/">‹ Home</RouterLink>
      <h1>Settings</h1>
    </header>

    <section class="glass panel">
      <h2 class="eyebrow">Rooms</h2>
      <RoomManager />
    </section>

    <section class="glass panel">
      <div class="panel-head">
        <h2 class="eyebrow">Devices</h2>
        <button class="text-btn" @click="scan">Scan for new devices</button>
      </div>
      <DeviceMetaEditor />
    </section>

    <section class="glass panel">
      <h2 class="eyebrow">Weather location</h2>
      <p class="hint">
        Drives the live weather and the animated background.
        <span v-if="weather.errorHint"> {{ weather.errorHint }}</span>
      </p>
      <div class="coords">
        <label>
          Latitude
          <input v-model="lat" class="field" inputmode="decimal" placeholder="52.52" />
        </label>
        <label>
          Longitude
          <input v-model="lon" class="field" inputmode="decimal" placeholder="13.40" />
        </label>
      </div>
      <div class="coord-actions">
        <button class="btn" @click="saveCoords">Save location</button>
        <button class="text-btn" @click="weather.locate()">Use my location</button>
      </div>
    </section>

    <section class="glass panel">
      <h2 class="eyebrow">Appearance</h2>
      <label class="theme">
        Theme
        <select class="field" :value="ui.theme" @change="setTheme">
          <option value="auto">Match system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
    </section>
  </div>
</template>

<style scoped>
.page {
  max-width: 720px;
  margin: 0 auto;
  padding: max(18px, env(safe-area-inset-top)) 20px 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.header {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 6px;
}

.back {
  color: var(--muted);
  text-decoration: none;
  font-weight: 600;
}

.back:hover {
  color: var(--ink);
}

h1 {
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.panel {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.hint {
  color: var(--muted);
  font-size: 0.88rem;
}

.coords {
  display: flex;
  gap: 12px;
}

.coords label {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--muted);
}

.coord-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.btn {
  background: linear-gradient(135deg, var(--accent), var(--accent-deep));
  color: #3a2600;
  font-weight: 650;
  padding: 8px 16px;
  border-radius: var(--radius-sm);
  align-self: flex-start;
}

.theme {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--muted);
}
</style>
