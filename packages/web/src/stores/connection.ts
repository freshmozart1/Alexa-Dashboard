import { ref } from 'vue';
import { defineStore } from 'pinia';
import { connectWs, type ConnStatus, type WsHandle } from '../api/ws';
import { useDevicesStore } from './devices';
import { useRoomsStore } from './rooms';

export const useConnectionStore = defineStore('connection', () => {
  const status = ref<ConnStatus>('connecting');
  let handle: WsHandle | null = null;

  /** Opens the WebSocket and routes messages into the devices/rooms stores. */
  function init(): void {
    if (handle) return;
    const devices = useDevicesStore();
    const rooms = useRoomsStore();

    handle = connectWs({
      onStatus: (s) => (status.value = s),
      onMessage: (msg) => {
        switch (msg.type) {
          case 'snapshot':
          case 'meta:changed':
            devices.applySnapshot(msg.devices);
            rooms.set(msg.rooms);
            break;
          case 'device:state':
            devices.applyState(msg.id, msg.state, msg.online);
            break;
          case 'device:added':
            devices.upsert(msg.device);
            break;
          case 'device:removed':
            devices.remove(msg.id);
            break;
        }
      },
    });
  }

  return { status, init };
});
