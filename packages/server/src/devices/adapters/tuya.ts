import TuyAPI from 'tuyapi';
import type { DeviceState } from '@dashboard/shared';
import { NotFoundError, OfflineError } from '../../errors.js';
import type { TuyaDeviceConfig } from '../../store/db.js';
import { DeviceAdapter, type AdapterDevice } from '../adapter.js';

type DpsValue = string | number | boolean;
type DpsMap = Record<string, unknown>;

interface Handle {
  tuya: TuyAPI;
  config: TuyaDeviceConfig;
  device: AdapterDevice;
  announced: boolean;
  stopping: boolean;
  reconnectMs: number;
  reconnectTimer?: NodeJS.Timeout;
}

const MIN_K = 2700;
const MAX_K = 6500;

/**
 * Tuya / Smart Life via local TCP (tuyapi). Devices can't be discovered without
 * credentials; they are configured in data/db.json (see README for how to get
 * the device id + local key). State changes are pushed over the persistent
 * socket, so voice-triggered changes show up near-instantly.
 *
 * DPS layout: plugs use dps 1 (on/off); lights use the common "v2" layout —
 * 20 on/off, 21 mode, 22 brightness (10-1000), 23 white temp (0-1000),
 * 24 colour as hex-encoded HSV.
 */
export class TuyaAdapter extends DeviceAdapter {
  readonly vendor = 'tuya';
  private handles = new Map<string, Handle>();

  constructor(private configs: TuyaDeviceConfig[]) {
    super();
  }

  async start(): Promise<void> {
    if (this.configs.length === 0) {
      console.warn(
        '[tuya] adapter enabled but no devices configured — add them to data/db.json under "tuyaDevices"',
      );
      return;
    }
    for (const config of this.configs) this.setup(config);
  }

  async stop(): Promise<void> {
    for (const handle of this.handles.values()) {
      handle.stopping = true;
      clearTimeout(handle.reconnectTimer);
      handle.tuya.disconnect();
    }
  }

  async discover(): Promise<void> {
    // Config-driven: reconnect anything that dropped.
    for (const handle of this.handles.values()) {
      if (!handle.device.online) this.connect(handle);
    }
  }

  getDevices(): AdapterDevice[] {
    return [...this.handles.values()].map((h) => h.device);
  }

  private setup(config: TuyaDeviceConfig): void {
    const type = config.type ?? 'plug';
    const device: AdapterDevice = {
      id: `tuya:${config.id}`,
      vendor: 'tuya',
      type,
      vendorName: config.name ?? `Tuya ${config.id.slice(-4)}`,
      capabilities:
        type === 'light'
          ? {
              power: true,
              brightness: true,
              color: true,
              colorTemp: { minK: MIN_K, maxK: MAX_K },
            }
          : { power: true },
      state: { on: false },
      online: false,
    };

    const tuya = new TuyAPI({
      id: config.id,
      key: config.key,
      ip: config.ip,
      version: config.version ?? '3.3',
      issueGetOnConnect: false,
    });

    const handle: Handle = {
      tuya,
      config,
      device,
      announced: false,
      stopping: false,
      reconnectMs: 1000,
    };
    this.handles.set(device.id, handle);

    tuya.on('connected', () => {
      handle.reconnectMs = 1000;
      handle.device.online = true;
      if (!handle.announced) {
        handle.announced = true;
        this.emit('found', handle.device);
      } else {
        this.emit('found', handle.device);
      }
      // Seed the current dps state.
      tuya.get({ schema: true }).catch(() => {});
    });

    tuya.on('data', (payload) => this.applyDps(handle, payload?.dps));
    tuya.on('dp-refresh', (payload) => this.applyDps(handle, payload?.dps));

    tuya.on('disconnected', () => {
      if (handle.device.online) {
        handle.device.online = false;
        if (handle.announced) this.emit('lost', handle.device);
      }
      this.scheduleReconnect(handle);
    });

    tuya.on('error', (err: Error) => {
      console.warn(`[tuya] ${device.id}: ${err.message}`);
    });

    this.connect(handle);
  }

  private connect(handle: Handle): void {
    if (handle.stopping) return;
    void (async () => {
      try {
        if (!handle.config.ip) await handle.tuya.find({ timeout: 5 });
        await handle.tuya.connect();
      } catch (err) {
        console.warn(
          `[tuya] ${handle.device.id} unreachable (${(err as Error).message}) — retrying in ${handle.reconnectMs / 1000}s`,
        );
        this.scheduleReconnect(handle);
      }
    })();
  }

  private scheduleReconnect(handle: Handle): void {
    if (handle.stopping || handle.reconnectTimer) return;
    handle.reconnectTimer = setTimeout(() => {
      handle.reconnectTimer = undefined;
      handle.reconnectMs = Math.min(handle.reconnectMs * 2, 60_000);
      this.connect(handle);
    }, handle.reconnectMs);
    handle.reconnectTimer.unref?.();
  }

  private applyDps(handle: Handle, dps: DpsMap | undefined): void {
    if (!dps) return;
    const state = handle.device.state;
    const isLight = handle.device.type === 'light';

    if (isLight) {
      if (typeof dps['20'] === 'boolean') state.on = dps['20'];
      if (typeof dps['22'] === 'number') {
        state.brightness = Math.round(clamp(dps['22'], 10, 1000) / 10);
      }
      if (typeof dps['23'] === 'number') {
        state.colorTempK = Math.round(MIN_K + (clamp(dps['23'], 0, 1000) / 1000) * (MAX_K - MIN_K));
      }
      if (typeof dps['24'] === 'string') {
        const hsv = parseHsvHex(dps['24']);
        if (hsv) {
          state.hue = hsv.h;
          state.saturation = Math.round(hsv.s / 10);
          state.brightness = Math.round(hsv.v / 10);
        }
      }
    } else if (typeof dps['1'] === 'boolean') {
      state.on = dps['1'];
    }

    handle.device.online = true;
    if (handle.announced) this.emit('state', handle.device);
  }

  private handleOrThrow(id: string): Handle {
    const handle = this.handles.get(id);
    if (!handle) throw new NotFoundError(`Unknown Tuya device "${id}"`);
    return handle;
  }

  private async command(
    id: string,
    data: Record<string, DpsValue>,
  ): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    if (!handle.tuya.isConnected()) throw new OfflineError(`"${id}" is not connected`);
    const result = await this.withTimeout(
      handle.tuya.set({ multiple: true, data, shouldWaitForResponse: true }),
    );
    this.applyDps(handle, result?.dps ?? data);
    return { ...handle.device.state };
  }

  async setPower(id: string, on: boolean): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    const dp = handle.device.type === 'light' ? '20' : '1';
    return this.command(id, { [dp]: on });
  }

  async setBrightness(id: string, brightness: number): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    const value = Math.round(clamp(brightness, 1, 100) * 10);
    const state = handle.device.state;
    // In colour mode brightness lives in the V component of dps 24.
    if (state.hue !== undefined && state.saturation !== undefined && isColourMode(state)) {
      return this.command(id, {
        '20': true,
        '24': hsvHex(state.hue, state.saturation * 10, value),
      });
    }
    return this.command(id, { '20': true, '21': 'white', '22': value });
  }

  async setColor(id: string, hue: number, saturation: number): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    const v = Math.round(clamp(handle.device.state.brightness ?? 100, 1, 100) * 10);
    return this.command(id, {
      '20': true,
      '21': 'colour',
      '24': hsvHex(Math.round(hue), Math.round(saturation) * 10, v),
    });
  }

  async setColorTemp(id: string, kelvin: number): Promise<DeviceState> {
    const scaled = Math.round(((clamp(kelvin, MIN_K, MAX_K) - MIN_K) / (MAX_K - MIN_K)) * 1000);
    return this.command(id, { '20': true, '21': 'white', '23': scaled });
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function isColourMode(state: DeviceState): boolean {
  // Colour mode is implied when the last known saturation is meaningful.
  return (state.saturation ?? 0) > 0;
}

/** dps 24 format: hhhhssssvvvv — hue 0-360, sat 0-1000, value 0-1000, hex-encoded. */
function hsvHex(h: number, s: number, v: number): string {
  return [h, s, v].map((n) => Math.round(n).toString(16).padStart(4, '0')).join('');
}

function parseHsvHex(raw: string): { h: number; s: number; v: number } | null {
  if (!/^[0-9a-f]{12}$/i.test(raw)) return null;
  return {
    h: parseInt(raw.slice(0, 4), 16),
    s: parseInt(raw.slice(4, 8), 16),
    v: parseInt(raw.slice(8, 12), 16),
  };
}
