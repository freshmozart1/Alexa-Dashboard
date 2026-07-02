<script setup lang="ts">
import type { Device } from '@dashboard/shared';
import { useDevicesStore } from '../../stores/devices';
import { useRoomsStore } from '../../stores/rooms';

const devices = useDevicesStore();
const rooms = useRoomsStore();

function commitName(device: Device, event: Event): void {
  const raw = (event.target as HTMLInputElement).value.trim();
  // Empty input restores the vendor-reported name.
  const name = raw === '' || raw === device.vendorName ? null : raw;
  void devices.patchMeta(device.id, { name });
}

function commitRoom(device: Device, event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  void devices.patchMeta(device.id, { roomId: value === '' ? null : value });
}
</script>

<template>
  <div class="editor">
    <p v-if="devices.all.length === 0" class="hint">No devices discovered yet.</p>
    <ul v-else class="list">
      <li v-for="device in devices.all" :key="device.id" class="row">
        <span class="dot" :class="{ online: device.online }" :title="device.online ? 'Online' : 'Offline'" />
        <div class="info">
          <input
            class="field name"
            :value="device.name"
            :placeholder="device.vendorName"
            :aria-label="`Name for ${device.vendorName}`"
            @change="(e) => commitName(device, e)"
          />
          <span class="tag">{{ device.vendor }} · {{ device.type }}</span>
        </div>
        <select
          class="field room"
          :value="device.roomId ?? ''"
          :aria-label="`Room for ${device.name}`"
          @change="(e) => commitRoom(device, e)"
        >
          <option value="">No room</option>
          <option v-for="room in rooms.sorted" :key="room.id" :value="room.id">
            {{ room.name }}
          </option>
        </select>
        <label class="hide">
          <input
            type="checkbox"
            :checked="device.hidden"
            @change="devices.patchMeta(device.id, { hidden: !device.hidden })"
          />
          Hide
        </label>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.hint {
  color: var(--muted);
  font-size: 0.9rem;
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--offline);
  flex: none;
}

.dot.online {
  background: var(--ok);
}

.info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.name {
  width: 100%;
}

.tag {
  font-size: 0.72rem;
  color: var(--muted);
  letter-spacing: 0.04em;
}

.room {
  max-width: 150px;
}

.hide {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

@media (max-width: 560px) {
  .row {
    flex-wrap: wrap;
  }

  .info {
    flex-basis: calc(100% - 20px);
  }
}
</style>
