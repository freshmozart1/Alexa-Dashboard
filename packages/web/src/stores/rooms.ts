import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { Room } from '@dashboard/shared';
import { api } from '../api/http';
import { useToastsStore } from './toasts';

export const useRoomsStore = defineStore('rooms', () => {
  const rooms = ref<Room[]>([]);

  const sorted = computed(() => [...rooms.value].sort((a, b) => a.sortOrder - b.sortOrder));

  function set(next: Room[]): void {
    rooms.value = next;
  }

  async function guard<T>(work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (err) {
      const toasts = useToastsStore();
      toasts.error(err instanceof Error ? err.message : 'Saving failed');
      return undefined;
    }
  }

  // The server broadcasts meta:changed after each mutation, which updates every
  // client (including this one); applying the response too just makes it instant.
  const create = (name: string) =>
    guard(async () => {
      const room = await api.createRoom(name);
      if (!rooms.value.some((r) => r.id === room.id)) rooms.value.push(room);
      return room;
    });

  const rename = (id: string, name: string) =>
    guard(async () => {
      const room = await api.patchRoom(id, { name });
      const idx = rooms.value.findIndex((r) => r.id === id);
      if (idx >= 0) rooms.value[idx] = room;
      return room;
    });

  const move = (id: string, direction: -1 | 1) =>
    guard(async () => {
      const list = sorted.value;
      const idx = list.findIndex((r) => r.id === id);
      const other = list[idx + direction];
      const current = list[idx];
      if (!current || !other) return;
      // Swap sort orders server-side; meta:changed will re-sync everyone.
      await api.patchRoom(current.id, { sortOrder: other.sortOrder });
      await api.patchRoom(other.id, { sortOrder: current.sortOrder });
    });

  const removeRoom = (id: string) =>
    guard(async () => {
      await api.deleteRoom(id);
      rooms.value = rooms.value.filter((r) => r.id !== id);
    });

  return { rooms, sorted, set, create, rename, move, removeRoom };
});
