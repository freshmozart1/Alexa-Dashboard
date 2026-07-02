<script setup lang="ts">
import { computed } from 'vue';
import { useConnectionStore } from '../stores/connection';
import { useDevicesStore } from '../stores/devices';
import { useRoomsStore } from '../stores/rooms';
import { useUiStore } from '../stores/ui';
import RoomSection from '../components/RoomSection.vue';
import WeatherBadge from '../components/WeatherBadge.vue';

const devices = useDevicesStore();
const rooms = useRoomsStore();
const connection = useConnectionStore();
const ui = useUiStore();

const groups = computed(() => {
  const named = rooms.sorted
    .map((room) => ({ id: room.id, name: room.name, devices: devices.devicesInRoom(room.id) }))
    .filter((group) => group.devices.length > 0);
  const unassigned = devices.devicesInRoom(null);
  if (unassigned.length > 0) {
    named.push({
      id: 'unassigned',
      name: rooms.sorted.length > 0 ? 'Unassigned' : 'Devices',
      devices: unassigned,
    });
  }
  return named;
});

const themeLabel = computed(
  () => ({ auto: 'Auto', light: 'Light', dark: 'Dark' })[ui.theme],
);
</script>

<template>
  <div class="page">
    <header class="header">
      <div class="title">
        <h1>Home</h1>
        <WeatherBadge />
      </div>
      <div class="actions">
        <span v-if="connection.status !== 'connected'" class="pill glass">Reconnecting…</span>
        <button class="text-btn" :title="`Theme: ${themeLabel}`" @click="ui.cycleTheme()">
          {{ themeLabel }}
        </button>
        <RouterLink class="gear" to="/settings" aria-label="Settings">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 8.5A3.5 3.5 0 1 0 12 15.5 3.5 3.5 0 0 0 12 8.5Zm9 3.5c0-.6-.05-1.1-.14-1.65l2-1.56-2-3.46-2.37.95a8.1 8.1 0 0 0-2.84-1.64L15.25 2h-4l-.4 2.54a8.1 8.1 0 0 0-2.84 1.64l-2.37-.95-2 3.46 2 1.56A8.6 8.6 0 0 0 5.5 12c0 .6.05 1.1.14 1.65l-2 1.56 2 3.46 2.37-.95a8.1 8.1 0 0 0 2.84 1.64l.4 2.54h4l.4-2.54a8.1 8.1 0 0 0 2.84-1.64l2.37.95 2-3.46-2-1.56c.09-.55.14-1.05.14-1.65Z"
            />
          </svg>
        </RouterLink>
      </div>
    </header>

    <main class="rooms">
      <RoomSection
        v-for="group in groups"
        :key="group.id"
        :title="group.name"
        :devices="group.devices"
      />

      <section v-if="devices.loaded && devices.visible.length === 0" class="empty glass">
        <h2>No devices yet</h2>
        <p>
          The server is discovering. Devices appear here as they're found — check
          <RouterLink to="/settings">Settings</RouterLink> to trigger a scan.
        </p>
      </section>
      <section v-else-if="!devices.loaded" class="empty glass">
        <p>Connecting to your home…</p>
      </section>
    </main>
  </div>
</template>

<style scoped>
.page {
  max-width: 1100px;
  margin: 0 auto;
  padding: max(18px, env(safe-area-inset-top)) 20px 48px;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 26px;
}

.title {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

h1 {
  font-size: 1.9rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  /* readable directly over the sky, without a card behind it */
  text-shadow: 0 1px 12px color-mix(in srgb, var(--surface) 70%, transparent);
}

.actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pill {
  font-size: 0.78rem;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 999px;
  color: var(--muted);
}

.gear {
  color: var(--muted);
  display: inline-flex;
  padding: 8px;
  border-radius: var(--radius-sm);
}

.gear:hover {
  color: var(--ink);
  background: var(--surface);
}

.rooms {
  display: flex;
  flex-direction: column;
  gap: 26px;
}

.empty {
  padding: 32px;
  text-align: center;
  color: var(--muted);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty h2 {
  color: var(--ink);
  font-size: 1.1rem;
}

.empty a {
  color: inherit;
}
</style>
