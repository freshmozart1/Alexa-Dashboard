import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { Device, DeviceState } from '@dashboard/shared';
import { api } from '../api/http';
import { useToastsStore } from './toasts';

export const useDevicesStore = defineStore('devices', () => {
  const byId = ref<Record<string, Device>>({});
  const loaded = ref(false);

  const all = computed(() =>
    Object.values(byId.value).sort((a, b) => a.name.localeCompare(b.name)),
  );
  const visible = computed(() => all.value.filter((d) => !d.hidden));

  function devicesInRoom(roomId: string | null): Device[] {
    return visible.value.filter((d) => d.roomId === roomId);
  }

  // ---- WS message application ----------------------------------------------

  function applySnapshot(devices: Device[]): void {
    byId.value = Object.fromEntries(devices.map((d) => [d.id, d]));
    loaded.value = true;
  }

  function upsert(device: Device): void {
    byId.value[device.id] = device;
  }

  function remove(id: string): void {
    delete byId.value[id];
  }

  function applyState(id: string, state: DeviceState, online: boolean): void {
    const device = byId.value[id];
    if (!device) return;
    device.state = state;
    device.online = online;
  }

  // ---- commands (optimistic) -------------------------------------------------

  async function runCommand(
    id: string,
    applyOptimistic: (state: DeviceState) => void,
    call: () => Promise<Device>,
  ): Promise<void> {
    const device = byId.value[id];
    if (!device) return;
    const previous = { ...device.state };
    applyOptimistic(device.state);
    try {
      upsert(await call());
    } catch (err) {
      device.state = previous;
      const toasts = useToastsStore();
      toasts.error(
        err instanceof Error && err.message
          ? `${device.name}: ${err.message}`
          : `Couldn't reach ${device.name}`,
      );
    }
  }

  const setPower = (id: string, on: boolean) =>
    runCommand(id, (s) => (s.on = on), () => api.setPower(id, on));

  const setBrightness = (id: string, brightness: number) =>
    runCommand(
      id,
      (s) => {
        s.brightness = brightness;
        s.on = true;
      },
      () => api.setBrightness(id, brightness),
    );

  const setColor = (id: string, hue: number, saturation: number) =>
    runCommand(
      id,
      (s) => {
        s.hue = hue;
        s.saturation = saturation;
        s.on = true;
      },
      () => api.setColor(id, hue, saturation),
    );

  const setColorTemp = (id: string, kelvin: number) =>
    runCommand(
      id,
      (s) => {
        s.colorTempK = kelvin;
        s.on = true;
      },
      () => api.setColorTemp(id, kelvin),
    );

  // ---- metadata --------------------------------------------------------------

  async function patchMeta(
    id: string,
    patch: { name?: string | null; roomId?: string | null; hidden?: boolean },
  ): Promise<void> {
    try {
      upsert(await api.patchDevice(id, patch));
    } catch (err) {
      const toasts = useToastsStore();
      toasts.error(err instanceof Error ? err.message : 'Saving failed');
    }
  }

  return {
    byId,
    loaded,
    all,
    visible,
    devicesInRoom,
    applySnapshot,
    upsert,
    remove,
    applyState,
    setPower,
    setBrightness,
    setColor,
    setColorTemp,
    patchMeta,
  };
});
