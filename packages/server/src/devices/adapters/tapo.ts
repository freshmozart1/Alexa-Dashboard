import { cloudLogin, loginDeviceByIp, type TapoDeviceInfo } from 'tp-link-tapo-connect';
import type { DeviceState } from '@dashboard/shared';
import { NotFoundError, OfflineError } from '../../errors.js';
import { DeviceAdapter, type AdapterDevice } from '../adapter.js';

type TapoApi = Awaited<ReturnType<typeof loginDeviceByIp>>;
/** The published type misses bulb fields (brightness, hue, …); they arrive anyway. */
type FullInfo = TapoDeviceInfo & Record<string, unknown>;

interface Handle {
  api: TapoApi;
  ip: string;
  device: AdapterDevice;
  failures: number;
  nextAttempt: number;
  backoffMs: number;
}

const POLL_MS = 5000;

/**
 * TP-Link Tapo: local KLAP protocol, but requires TP-Link account credentials
 * even for LAN control. Device IPs come from the cloud device list and/or
 * TAPO_HOSTS. No push — state is polled every 5 s.
 */
export class TapoAdapter extends DeviceAdapter {
  readonly vendor = 'tapo';
  private handles = new Map<string, Handle>();
  private knownIps = new Set<string>();
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private creds: { email: string; password: string },
    private staticHosts: string[] = [],
  ) {
    super();
  }

  async start(): Promise<void> {
    await this.discover();
    this.timer = setInterval(() => void this.pollAll(), POLL_MS);
    this.timer.unref?.();
  }

  async stop(): Promise<void> {
    clearInterval(this.timer);
  }

  async discover(): Promise<void> {
    const candidates = new Set(this.staticHosts);
    try {
      const cloud = await cloudLogin(this.creds.email, this.creds.password);
      for (const device of await cloud.listDevices()) {
        if (device.ip) candidates.add(device.ip);
      }
    } catch (err) {
      console.warn('[tapo] cloud device listing failed:', (err as Error).message);
    }

    for (const ip of candidates) {
      if (this.knownIps.has(ip)) continue;
      try {
        await this.addDevice(ip);
      } catch (err) {
        console.warn(`[tapo] could not reach device at ${ip}:`, (err as Error).message);
      }
    }
  }

  getDevices(): AdapterDevice[] {
    return [...this.handles.values()].map((h) => h.device);
  }

  private async addDevice(ip: string): Promise<void> {
    const api = await loginDeviceByIp(this.creds.email, this.creds.password, ip);
    const info = (await api.getDeviceInfo()) as FullInfo;
    this.knownIps.add(ip);

    const isLight = String(info.type ?? '').toUpperCase().includes('BULB');
    const device: AdapterDevice = {
      id: `tapo:${info.device_id}`,
      vendor: 'tapo',
      type: isLight ? 'light' : 'plug',
      vendorName: decodeNickname(info.nickname) || info.model,
      capabilities: {
        power: true,
        ...('brightness' in info ? { brightness: true } : {}),
        ...('hue' in info ? { color: true } : {}),
        // The named-preset setter (below) constrains what we can request.
        ...('color_temp' in info ? { colorTemp: { minK: 2700, maxK: 5500 } } : {}),
      },
      state: stateFromInfo(info),
      online: true,
    };
    this.handles.set(device.id, {
      api,
      ip,
      device,
      failures: 0,
      nextAttempt: 0,
      backoffMs: POLL_MS,
    });
    this.emit('found', device);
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
      const info = (await this.withTimeout(handle.api.getDeviceInfo(), POLL_MS)) as FullInfo;
      this.applyInfo(handle, info);
    } catch {
      handle.failures += 1;
      if (handle.failures === 1) {
        // KLAP sessions expire routinely — one silent re-login before backing off.
        try {
          handle.api = await loginDeviceByIp(this.creds.email, this.creds.password, handle.ip);
          const info = (await handle.api.getDeviceInfo()) as FullInfo;
          this.applyInfo(handle, info);
          return;
        } catch {
          // fall through to failure accounting
        }
      }
      if (handle.failures >= 3 && handle.device.online) {
        handle.device.online = false;
        this.emit('lost', handle.device);
      }
      handle.backoffMs = Math.min(handle.backoffMs * 2, 60_000);
      handle.nextAttempt = Date.now() + handle.backoffMs;
    }
  }

  private applyInfo(handle: Handle, info: FullInfo): void {
    const wasOffline = !handle.device.online;
    handle.failures = 0;
    handle.backoffMs = POLL_MS;
    handle.nextAttempt = 0;
    handle.device.online = true;

    const next = stateFromInfo(info);
    const changed = JSON.stringify(next) !== JSON.stringify(handle.device.state);
    handle.device.state = next;
    if (wasOffline) this.emit('found', handle.device);
    else if (changed) this.emit('state', handle.device);
  }

  private handleOrThrow(id: string): Handle {
    const handle = this.handles.get(id);
    if (!handle) throw new NotFoundError(`Unknown Tapo device "${id}"`);
    return handle;
  }

  private async command(
    id: string,
    run: (api: TapoApi, current: DeviceState) => Promise<void>,
  ): Promise<DeviceState> {
    const handle = this.handleOrThrow(id);
    return this.withTimeout(
      (async () => {
        try {
          await run(handle.api, handle.device.state);
        } catch {
          // Session may have expired mid-flight; re-login once and retry.
          handle.api = await loginDeviceByIp(this.creds.email, this.creds.password, handle.ip);
          await run(handle.api, handle.device.state);
        }
        const info = (await handle.api.getDeviceInfo()) as FullInfo;
        this.applyInfo(handle, info);
        return handle.device.state;
      })(),
      5000,
    ).catch((err) => {
      throw err instanceof NotFoundError ? err : new OfflineError(`Tapo device not responding`);
    });
  }

  async setPower(id: string, on: boolean): Promise<DeviceState> {
    return this.command(id, (api) => (on ? api.turnOn() : api.turnOff()));
  }

  async setBrightness(id: string, brightness: number): Promise<DeviceState> {
    return this.command(id, (api) => api.setBrightness(Math.round(brightness)));
  }

  async setColor(id: string, hue: number, saturation: number): Promise<DeviceState> {
    return this.command(id, (api, current) =>
      api.setHSL(Math.round(hue), Math.round(saturation), current.brightness ?? 100),
    );
  }

  async setColorTemp(id: string, kelvin: number): Promise<DeviceState> {
    // The library only exposes named white presets; snap to the closest one.
    const preset = kelvin < 3300 ? 'warmwhite' : kelvin < 5000 ? 'white' : 'daylightwhite';
    return this.command(id, (api) => api.setColour(preset));
  }
}

function decodeNickname(nickname: unknown): string {
  if (typeof nickname !== 'string' || nickname === '') return '';
  try {
    const decoded = Buffer.from(nickname, 'base64').toString('utf8');
    // Heuristic: valid base64 of readable text; otherwise it was already plain.
    return /[\x00-\x08\x0e-\x1f]/.test(decoded) ? nickname : decoded;
  } catch {
    return nickname;
  }
}

function stateFromInfo(info: FullInfo): DeviceState {
  return {
    on: Boolean(info.device_on),
    brightness: typeof info.brightness === 'number' ? info.brightness : undefined,
    hue: typeof info.hue === 'number' ? info.hue : undefined,
    saturation: typeof info.saturation === 'number' ? info.saturation : undefined,
    colorTempK:
      typeof info.color_temp === 'number' && info.color_temp > 0 ? info.color_temp : undefined,
  };
}
