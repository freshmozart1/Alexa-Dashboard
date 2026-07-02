import { EventEmitter } from 'node:events';
import type {
  AdapterHealth,
  Device,
  DeviceMetaPatch,
  Room,
  RoomPatchBody,
  ServerMessage,
} from '@dashboard/shared';
import { NotFoundError, OfflineError, UnsupportedError } from '../errors.js';
import type { Store } from '../store/db.js';
import type { AdapterDevice, DeviceAdapter } from './adapter.js';

interface Entry {
  device: AdapterDevice;
  adapter: DeviceAdapter;
}

/**
 * Owns the merge of live adapter devices with persisted user metadata (names,
 * rooms, hidden). Everything the WS hub broadcasts originates here.
 */
export class Registry extends EventEmitter<{ message: [ServerMessage] }> {
  private entries = new Map<string, Entry>();
  private running = false;

  constructor(
    private store: Store,
    private adapters: DeviceAdapter[],
  ) {
    super();
  }

  async start(): Promise<void> {
    for (const adapter of this.adapters) {
      adapter.on('found', (d) => {
        this.onFound(adapter, d).catch((err) =>
          console.error(`[registry] failed to register ${d.id}:`, err),
        );
      });
      adapter.on('state', (d) => this.onState(d));
      adapter.on('lost', (d) => this.onLost(d));
      try {
        await adapter.start();
      } catch (err) {
        // One misbehaving vendor must not take the whole server down.
        console.error(`[registry] adapter "${adapter.vendor}" failed to start:`, err);
      }
    }
    this.running = true;
  }

  async stop(): Promise<void> {
    this.running = false;
    await Promise.allSettled(this.adapters.map((a) => a.stop()));
  }

  async discoverAll(): Promise<void> {
    await Promise.allSettled(this.adapters.map((a) => a.discover()));
  }

  private async onFound(adapter: DeviceAdapter, device: AdapterDevice): Promise<void> {
    const isNew = !this.entries.has(device.id);
    this.entries.set(device.id, { device, adapter });
    await this.store.ensureMeta(device.id);
    if (isNew) {
      this.emit('message', { type: 'device:added', device: this.toDevice(device) });
    } else {
      this.emitState(device);
    }
  }

  private onState(device: AdapterDevice): void {
    const entry = this.entries.get(device.id);
    if (!entry) return;
    entry.device = device;
    this.emitState(device);
  }

  private onLost(device: AdapterDevice): void {
    const entry = this.entries.get(device.id);
    if (!entry) return;
    entry.device.online = false;
    this.emitState(entry.device);
  }

  private emitState(device: AdapterDevice): void {
    this.emit('message', {
      type: 'device:state',
      id: device.id,
      state: device.state,
      online: device.online,
    });
  }

  private toDevice(d: AdapterDevice): Device {
    const meta = this.store.getMeta(d.id);
    return {
      id: d.id,
      vendor: d.vendor,
      type: d.type,
      name: meta?.name ?? d.vendorName,
      vendorName: d.vendorName,
      roomId: meta?.roomId ?? null,
      hidden: meta?.hidden ?? false,
      capabilities: d.capabilities,
      state: d.state,
      online: d.online,
    };
  }

  list(): Device[] {
    return [...this.entries.values()]
      .map((e) => this.toDevice(e.device))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  rooms(): Room[] {
    return this.store.rooms;
  }

  snapshot(): ServerMessage {
    return { type: 'snapshot', devices: this.list(), rooms: this.rooms() };
  }

  health(): AdapterHealth[] {
    return this.adapters.map((a) => ({
      name: a.vendor,
      deviceCount: a.getDevices().length,
      running: this.running,
    }));
  }

  private entryOrThrow(id: string): Entry {
    const entry = this.entries.get(id);
    if (!entry) throw new NotFoundError(`Unknown device "${id}"`);
    return entry;
  }

  // ---- commands ------------------------------------------------------------

  async setPower(id: string, on: boolean): Promise<Device> {
    const entry = this.entryOrThrow(id);
    return this.command(entry, () => entry.adapter.setPower(id, on));
  }

  async setBrightness(id: string, brightness: number): Promise<Device> {
    const entry = this.entryOrThrow(id);
    if (!entry.device.capabilities.brightness) {
      throw new UnsupportedError(`"${id}" is not dimmable`);
    }
    return this.command(entry, () => entry.adapter.setBrightness(id, brightness));
  }

  async setColor(id: string, hue: number, saturation: number): Promise<Device> {
    const entry = this.entryOrThrow(id);
    if (!entry.device.capabilities.color) {
      throw new UnsupportedError(`"${id}" does not support color`);
    }
    return this.command(entry, () => entry.adapter.setColor(id, hue, saturation));
  }

  async setColorTemp(id: string, kelvin: number): Promise<Device> {
    const entry = this.entryOrThrow(id);
    const range = entry.device.capabilities.colorTemp;
    if (!range) {
      throw new UnsupportedError(`"${id}" does not support color temperature`);
    }
    const clamped = Math.min(range.maxK, Math.max(range.minK, kelvin));
    return this.command(entry, () => entry.adapter.setColorTemp(id, clamped));
  }

  private async command(
    entry: Entry,
    run: () => Promise<import('@dashboard/shared').DeviceState>,
  ): Promise<Device> {
    if (!entry.device.online) throw new OfflineError(`"${entry.device.id}" is offline`);
    const state = await run();
    entry.device.state = { ...entry.device.state, ...state };
    entry.device.online = true;
    this.emitState(entry.device);
    return this.toDevice(entry.device);
  }

  // ---- metadata / rooms ----------------------------------------------------

  async patchMeta(id: string, patch: DeviceMetaPatch): Promise<Device> {
    const entry = this.entryOrThrow(id);
    await this.store.patchMeta(id, patch);
    this.emitMetaChanged();
    return this.toDevice(entry.device);
  }

  async addRoom(name: string): Promise<Room> {
    const room = await this.store.addRoom(name);
    this.emitMetaChanged();
    return room;
  }

  async patchRoom(id: string, patch: RoomPatchBody): Promise<Room> {
    const room = await this.store.patchRoom(id, patch);
    if (!room) throw new NotFoundError(`Unknown room "${id}"`);
    this.emitMetaChanged();
    return room;
  }

  async deleteRoom(id: string): Promise<void> {
    const deleted = await this.store.deleteRoom(id);
    if (!deleted) throw new NotFoundError(`Unknown room "${id}"`);
    this.emitMetaChanged();
  }

  private emitMetaChanged(): void {
    this.emit('message', { type: 'meta:changed', devices: this.list(), rooms: this.rooms() });
  }
}
