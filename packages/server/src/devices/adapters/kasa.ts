// CJS package: named ESM imports fail at runtime, so import the namespace.
import tplinkApi from 'tplink-smarthome-api';
import type { Bulb, Client, Plug } from 'tplink-smarthome-api';
import type { DeviceState } from '@dashboard/shared';
import { NotFoundError } from '../../errors.js';
import { DeviceAdapter, type AdapterDevice } from '../adapter.js';

type KasaDevice = Bulb | Plug;

interface LightStateLike {
  on_off?: 0 | 1;
  brightness?: number;
  hue?: number;
  saturation?: number;
  color_temp?: number;
  dft_on_state?: Omit<LightStateLike, 'dft_on_state'>;
}

interface Handle {
  kasa: KasaDevice;
  device: AdapterDevice;
  failures: number;
  nextAttempt: number;
  backoffMs: number;
}

const POLL_MS = 5000;

/**
 * TP-Link Kasa: local protocol with built-in UDP broadcast discovery.
 * Extra hosts (for Docker on macOS or VLANs, where broadcast doesn't reach)
 * are queried directly. State is polled every 5 s via getSysInfo.
 */
export class KasaAdapter extends DeviceAdapter {
  readonly vendor = 'kasa';
  private client: Client | null = null;
  private handles = new Map<string, Handle>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private staticHosts: string[] = []) {
    super();
  }

  async start(): Promise<void> {
    const client = new tplinkApi.Client();
    this.client = client;

    client.on('device-new', (kasa) => this.register(kasa));
    client.on('device-online', (kasa) => this.setOnline(kasa, true));
    client.on('device-offline', (kasa) => this.setOnline(kasa, false));
    client.on('error', (err) => console.error('[kasa] client error:', err.message));

    this.startDiscovery();
    this.timer = setInterval(() => void this.pollAll(), POLL_MS);
    this.timer.unref?.();
  }

  private startDiscovery(): void {
    this.client?.startDiscovery({
      discoveryInterval: 30_000,
      offlineTolerance: 3,
      devices: this.staticHosts.map((host) => ({ host })),
    });
  }

  async stop(): Promise<void> {
    clearInterval(this.timer);
    this.client?.stopDiscovery();
    for (const { kasa } of this.handles.values()) kasa.closeConnection();
  }

  async discover(): Promise<void> {
    // Restart the periodic broadcast cycle so a scan fires immediately.
    this.client?.stopDiscovery();
    this.startDiscovery();
  }

  getDevices(): AdapterDevice[] {
    return [...this.handles.values()].map((h) => h.device);
  }

  private register(kasa: KasaDevice): void {
    const id = `kasa:${kasa.id}`;
    if (this.handles.has(id)) {
      this.setOnline(kasa, true);
      return;
    }

    const bulb = kasa.deviceType === 'bulb' ? (kasa as Bulb) : null;
    const device: AdapterDevice = {
      id,
      vendor: 'kasa',
      type: bulb ? 'light' : 'plug',
      vendorName: kasa.alias || kasa.model,
      capabilities: {
        power: true,
        ...(bulb?.supportsBrightness ? { brightness: true } : {}),
        ...(bulb?.supportsColor ? { color: true } : {}),
        ...(bulb?.supportsColorTemperature && bulb.colorTemperatureRange
          ? {
              colorTemp: {
                minK: bulb.colorTemperatureRange.min,
                maxK: bulb.colorTemperatureRange.max,
              },
            }
          : {}),
      },
      state: this.stateFromSysInfo(kasa),
      online: true,
    };
    this.handles.set(id, { kasa, device, failures: 0, nextAttempt: 0, backoffMs: POLL_MS });
    this.emit('found', device);
  }

  private setOnline(kasa: KasaDevice, online: boolean): void {
    const handle = this.handles.get(`kasa:${kasa.id}`);
    if (!handle || handle.device.online === online) return;
    handle.device.online = online;
    this.emit(online ? 'found' : 'lost', handle.device);
  }

  private async pollAll(): Promise<void> {
    const now = Date.now();
    await Promise.allSettled(
      [...this.handles.values()]
        .filter((h) => now >= h.nextAttempt)
        .map((h) => this.poll(h)),
    );
  }

  private async poll(handle: Handle): Promise<void> {
    try {
      await this.withTimeout(handle.kasa.getSysInfo() as Promise<unknown>, POLL_MS);
      const next = this.stateFromSysInfo(handle.kasa);
      const wasOffline = !handle.device.online;
      const changed = JSON.stringify(next) !== JSON.stringify(handle.device.state);
      handle.failures = 0;
      handle.backoffMs = POLL_MS;
      handle.nextAttempt = 0;
      handle.device.state = next;
      handle.device.online = true;
      if (wasOffline) this.emit('found', handle.device);
      else if (changed) this.emit('state', handle.device);
    } catch {
      handle.failures += 1;
      if (handle.failures >= 3 && handle.device.online) {
        handle.device.online = false;
        this.emit('lost', handle.device);
      }
      handle.backoffMs = Math.min(handle.backoffMs * 2, 60_000);
      handle.nextAttempt = Date.now() + handle.backoffMs;
    }
  }

  private stateFromSysInfo(kasa: KasaDevice): DeviceState {
    if (kasa.deviceType === 'bulb') {
      const sysInfo = kasa.sysInfo as { light_state?: LightStateLike };
      return this.stateFromLightState(sysInfo.light_state ?? {});
    }
    const sysInfo = kasa.sysInfo as { relay_state?: 0 | 1 };
    return { on: sysInfo.relay_state === 1 };
  }

  private stateFromLightState(ls: LightStateLike): DeviceState {
    // When off, the bulb reports its would-be-on values under dft_on_state.
    const active = ls.on_off === 1 ? ls : { ...ls.dft_on_state, on_off: ls.on_off };
    return {
      on: ls.on_off === 1,
      brightness: active.brightness,
      hue: active.hue,
      saturation: active.saturation,
      colorTempK: active.color_temp || undefined,
    };
  }

  private handleOrThrow(id: string): Handle {
    const handle = this.handles.get(id);
    if (!handle) throw new NotFoundError(`Unknown Kasa device "${id}"`);
    return handle;
  }

  private async readState(handle: Handle): Promise<DeviceState> {
    if (handle.kasa.deviceType === 'bulb') {
      const ls = await (handle.kasa as Bulb).lighting.getLightState();
      return this.stateFromLightState(ls as LightStateLike);
    }
    const on = await (handle.kasa as Plug).getPowerState();
    return { ...handle.device.state, on };
  }

  private async command(
    handle: Handle,
    run: () => Promise<unknown>,
  ): Promise<DeviceState> {
    return this.withTimeout(
      (async () => {
        await run();
        const state = await this.readState(handle);
        handle.device.state = state;
        handle.device.online = true;
        return state;
      })(),
    );
  }

  async setPower(id: string, on: boolean): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    return this.command(handle, () =>
      handle.kasa.deviceType === 'bulb'
        ? (handle.kasa as Bulb).lighting.setLightState({ on_off: on ? 1 : 0 })
        : (handle.kasa as Plug).setPowerState(on),
    );
  }

  async setBrightness(id: string, brightness: number): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    return this.command(handle, () =>
      (handle.kasa as Bulb).lighting.setLightState({
        on_off: 1,
        brightness: Math.round(brightness),
      }),
    );
  }

  async setColor(id: string, hue: number, saturation: number): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    return this.command(handle, () =>
      (handle.kasa as Bulb).lighting.setLightState({
        on_off: 1,
        hue: Math.round(hue),
        saturation: Math.round(saturation),
        color_temp: 0, // 0 switches the bulb into color mode
      }),
    );
  }

  async setColorTemp(id: string, kelvin: number): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    return this.command(handle, () =>
      (handle.kasa as Bulb).lighting.setLightState({
        on_off: 1,
        color_temp: Math.round(kelvin),
      }),
    );
  }
}
