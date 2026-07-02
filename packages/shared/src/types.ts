export type Vendor = 'mock' | 'kasa' | 'tapo' | 'tuya';

/** 'tv' is reserved for a future adapter; unused in v1. */
export type DeviceType = 'plug' | 'light' | 'tv';

export interface ColorTempRange {
  minK: number;
  maxK: number;
}

export interface Capabilities {
  power: true;
  brightness?: boolean;
  /** hue/saturation color mode */
  color?: boolean;
  colorTemp?: ColorTempRange;
}

export interface DeviceState {
  on: boolean;
  /** 0–100 */
  brightness?: number;
  /** 0–360 */
  hue?: number;
  /** 0–100 */
  saturation?: number;
  /** Kelvin, within the device's ColorTempRange */
  colorTempK?: number;
}

/** User-editable metadata, persisted server-side and merged onto live devices. */
export interface DeviceMeta {
  id: string;
  /** User override; null means "use the vendor-reported name". */
  name: string | null;
  roomId: string | null;
  hidden: boolean;
}

export interface Device {
  /** "<vendor>:<hardware id>", e.g. "kasa:8006AB…" */
  id: string;
  vendor: Vendor;
  type: DeviceType;
  /** Effective display name (user override or vendor name). */
  name: string;
  /** Name as reported by the vendor/device itself. */
  vendorName: string;
  roomId: string | null;
  hidden: boolean;
  capabilities: Capabilities;
  state: DeviceState;
  online: boolean;
}

export interface Room {
  id: string;
  name: string;
  sortOrder: number;
}

export interface AdapterHealth {
  name: string;
  deviceCount: number;
  running: boolean;
}

export interface HealthResponse {
  ok: boolean;
  version: string;
  adapters: AdapterHealth[];
}
