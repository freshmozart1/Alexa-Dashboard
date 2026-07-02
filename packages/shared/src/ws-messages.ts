import type { Device, DeviceState, Room } from './types.js';

/**
 * Messages pushed from server to clients. Clients never send messages;
 * commands go over REST so each action gets a real HTTP status.
 */
export type ServerMessage =
  /** Sent once on (re)connect. Clients fully replace local state — no gap-filling. */
  | { type: 'snapshot'; devices: Device[]; rooms: Room[] }
  | { type: 'device:state'; id: string; state: DeviceState; online: boolean }
  | { type: 'device:added'; device: Device }
  | { type: 'device:removed'; id: string }
  /** Metadata (names/rooms/hidden) changed in Settings; carries the full new picture. */
  | { type: 'meta:changed'; devices: Device[]; rooms: Room[] };
