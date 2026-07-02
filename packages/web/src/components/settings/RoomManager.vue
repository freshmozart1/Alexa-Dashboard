<script setup lang="ts">
import { ref } from 'vue';
import { useRoomsStore } from '../../stores/rooms';

const rooms = useRoomsStore();
const newName = ref('');

async function add(): Promise<void> {
  const name = newName.value.trim();
  if (!name) return;
  await rooms.create(name);
  newName.value = '';
}

function commitRename(id: string, event: Event): void {
  const name = (event.target as HTMLInputElement).value.trim();
  const current = rooms.rooms.find((r) => r.id === id);
  if (name && current && name !== current.name) void rooms.rename(id, name);
}

function confirmDelete(id: string, name: string): void {
  if (confirm(`Delete "${name}"? Its devices move to Unassigned.`)) {
    void rooms.removeRoom(id);
  }
}
</script>

<template>
  <div class="manager">
    <p v-if="rooms.sorted.length === 0" class="hint">
      No rooms yet. Create one to group your devices.
    </p>

    <ul v-else class="list">
      <li v-for="(room, index) in rooms.sorted" :key="room.id" class="row">
        <input
          class="field name"
          :value="room.name"
          :aria-label="`Room name for ${room.name}`"
          @change="(e) => commitRename(room.id, e)"
        />
        <button
          class="text-btn"
          :disabled="index === 0"
          aria-label="Move up"
          @click="rooms.move(room.id, -1)"
        >
          ↑
        </button>
        <button
          class="text-btn"
          :disabled="index === rooms.sorted.length - 1"
          aria-label="Move down"
          @click="rooms.move(room.id, 1)"
        >
          ↓
        </button>
        <button class="text-btn danger" @click="confirmDelete(room.id, room.name)">Delete</button>
      </li>
    </ul>

    <form class="add" @submit.prevent="add">
      <input v-model="newName" class="field" placeholder="e.g. Living room" maxlength="40" />
      <button type="submit" class="btn">Add room</button>
    </form>
  </div>
</template>

<style scoped>
.manager {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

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
  gap: 8px;
}

.row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.name {
  flex: 1;
  min-width: 0;
}

.text-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.danger {
  color: var(--danger);
}

.add {
  display: flex;
  gap: 8px;
}

.add .field {
  flex: 1;
}

.btn {
  background: linear-gradient(135deg, var(--accent), var(--accent-deep));
  color: #3a2600;
  font-weight: 650;
  padding: 8px 16px;
  border-radius: var(--radius-sm);
}
</style>
