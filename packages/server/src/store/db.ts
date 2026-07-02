import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { JSONFile } from 'lowdb/node';
import { Low } from 'lowdb';
import type { DeviceMeta, DeviceMetaPatch, Room, RoomPatchBody } from '@dashboard/shared';

/** Tuya devices can't be discovered without credentials; they are configured here. */
export interface TuyaDeviceConfig {
  id: string;
  key: string;
  ip?: string;
  /** Tuya local protocol version, e.g. "3.3" (default) or "3.4"/"3.5" for newer devices. */
  version?: string;
  name?: string;
  type?: 'plug' | 'light';
}

interface DbData {
  rooms: Room[];
  deviceMeta: Record<string, DeviceMeta>;
  tuyaDevices: TuyaDeviceConfig[];
}

export class Store {
  private constructor(private db: Low<DbData>) {}

  static async open(dataDir: string): Promise<Store> {
    await mkdir(dataDir, { recursive: true });
    // Not JSONFilePreset: it swaps in a memory adapter when NODE_ENV=test,
    // which would make persistence behave differently under vitest.
    const db = new Low<DbData>(new JSONFile(path.join(dataDir, 'db.json')), {
      rooms: [],
      deviceMeta: {},
      tuyaDevices: [],
    });
    await db.read();
    // Backfill keys missing from db.json files written by older versions.
    db.data.rooms ??= [];
    db.data.deviceMeta ??= {};
    db.data.tuyaDevices ??= [];
    return new Store(db);
  }

  get rooms(): Room[] {
    return [...this.db.data.rooms].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async addRoom(name: string): Promise<Room> {
    const room: Room = {
      id: crypto.randomUUID(),
      name,
      sortOrder: this.db.data.rooms.length,
    };
    this.db.data.rooms.push(room);
    await this.db.write();
    return room;
  }

  async patchRoom(id: string, patch: RoomPatchBody): Promise<Room | undefined> {
    const room = this.db.data.rooms.find((r) => r.id === id);
    if (!room) return undefined;
    if (patch.name !== undefined) room.name = patch.name;
    if (patch.sortOrder !== undefined) room.sortOrder = patch.sortOrder;
    await this.db.write();
    return room;
  }

  /** Deletes a room; devices assigned to it fall back to "Unassigned". */
  async deleteRoom(id: string): Promise<boolean> {
    const before = this.db.data.rooms.length;
    this.db.data.rooms = this.db.data.rooms.filter((r) => r.id !== id);
    if (this.db.data.rooms.length === before) return false;
    for (const meta of Object.values(this.db.data.deviceMeta)) {
      if (meta.roomId === id) meta.roomId = null;
    }
    await this.db.write();
    return true;
  }

  getMeta(id: string): DeviceMeta | undefined {
    return this.db.data.deviceMeta[id];
  }

  /** Persists a default record for a newly seen device so metadata survives offline periods. */
  async ensureMeta(id: string): Promise<DeviceMeta> {
    const existing = this.db.data.deviceMeta[id];
    if (existing) return existing;
    const meta: DeviceMeta = { id, name: null, roomId: null, hidden: false };
    this.db.data.deviceMeta[id] = meta;
    await this.db.write();
    return meta;
  }

  async patchMeta(id: string, patch: DeviceMetaPatch): Promise<DeviceMeta> {
    const meta = await this.ensureMeta(id);
    if (patch.name !== undefined) meta.name = patch.name;
    if (patch.roomId !== undefined) meta.roomId = patch.roomId;
    if (patch.hidden !== undefined) meta.hidden = patch.hidden;
    await this.db.write();
    return meta;
  }

  get tuyaDevices(): TuyaDeviceConfig[] {
    return this.db.data.tuyaDevices;
  }
}
