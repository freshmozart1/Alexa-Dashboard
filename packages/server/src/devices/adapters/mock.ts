import type { ColorTempRange, DeviceState } from '@dashboard/shared';
import { NotFoundError } from '../../errors.js';
import { DeviceAdapter, type AdapterDevice } from '../adapter.js';

interface MockDef {
  key: string;
  name: string;
  type: 'plug' | 'light';
  brightness?: boolean;
  color?: boolean;
  colorTemp?: ColorTempRange;
  initial?: Partial<DeviceState>;
}

const DEFS: MockDef[] = [
  { key: 'plug-coffee', name: 'Coffee Machine', type: 'plug' },
  { key: 'plug-fan', name: 'Fan', type: 'plug', initial: { on: true } },
  { key: 'plug-tv', name: 'TV Socket', type: 'plug' },
  { key: 'light-desk', name: 'Desk Lamp', type: 'light', brightness: true, initial: { on: true, brightness: 80 } },
  {
    key: 'light-floor', name: 'Floor Lamp', type: 'light', brightness: true,
    colorTemp: { minK: 2700, maxK: 6500 }, initial: { on: true, brightness: 60, colorTempK: 3400 },
  },
  {
    key: 'light-strip', name: 'LED Strip', type: 'light', brightness: true, color: true,
    colorTemp: { minK: 2500, maxK: 6500 }, initial: { brightness: 100, hue: 280, saturation: 80 },
  },
  { key: 'light-bed', name: 'Bedside Lamp', type: 'light', brightness: true, initial: { brightness: 30 } },
  {
    key: 'light-kitchen', name: 'Kitchen Spots', type: 'light', brightness: true,
    colorTemp: { minK: 2700, maxK: 5000 }, initial: { on: true, brightness: 100, colorTempK: 4000 },
  },
];

export interface MockOptions {
  /** How often a random device mutates on its own (simulated Alexa voice command). 0 disables. */
  mutateIntervalMs?: number;
  /** Simulated command latency range in ms. */
  latencyMs?: [number, number];
}

/**
 * Simulated devices for development and tests. Kept permanently: it powers UI
 * work away from home and the vitest suite.
 */
export class MockAdapter extends DeviceAdapter {
  readonly vendor = 'mock';
  private devices = new Map<string, AdapterDevice>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private opts: MockOptions = {}) {
    super();
  }

  async start(): Promise<void> {
    for (const def of DEFS) {
      const device: AdapterDevice = {
        id: `mock:${def.key}`,
        vendor: 'mock',
        type: def.type,
        vendorName: def.name,
        capabilities: {
          power: true,
          ...(def.brightness ? { brightness: true } : {}),
          ...(def.color ? { color: true } : {}),
          ...(def.colorTemp ? { colorTemp: def.colorTemp } : {}),
        },
        state: { on: false, ...def.initial },
        online: true,
      };
      this.devices.set(device.id, device);
      this.emit('found', device);
    }
    const interval = this.opts.mutateIntervalMs ?? 20_000;
    if (interval > 0) {
      this.timer = setInterval(() => this.mutateRandom(), interval);
      this.timer.unref?.();
    }
  }

  async stop(): Promise<void> {
    clearInterval(this.timer);
  }

  async discover(): Promise<void> {}

  getDevices(): AdapterDevice[] {
    return [...this.devices.values()];
  }

  private async deviceWithLatency(id: string): Promise<AdapterDevice> {
    const device = this.devices.get(id);
    if (!device) throw new NotFoundError(`Unknown mock device "${id}"`);
    const [min, max] = this.opts.latencyMs ?? [80, 250];
    await new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
    return device;
  }

  async setPower(id: string, on: boolean): Promise<DeviceState> {
    const device = await this.deviceWithLatency(id);
    device.state.on = on;
    return { ...device.state };
  }

  async setBrightness(id: string, brightness: number): Promise<DeviceState> {
    const device = await this.deviceWithLatency(id);
    device.state.brightness = Math.round(brightness);
    device.state.on = true; // real bulbs turn on when dimmed
    return { ...device.state };
  }

  async setColor(id: string, hue: number, saturation: number): Promise<DeviceState> {
    const device = await this.deviceWithLatency(id);
    device.state.hue = Math.round(hue);
    device.state.saturation = Math.round(saturation);
    device.state.on = true;
    return { ...device.state };
  }

  async setColorTemp(id: string, kelvin: number): Promise<DeviceState> {
    const device = await this.deviceWithLatency(id);
    device.state.colorTempK = Math.round(kelvin);
    device.state.on = true;
    return { ...device.state };
  }

  /** Simulates someone using Alexa voice control in parallel. */
  private mutateRandom(): void {
    const all = [...this.devices.values()];
    const device = all[Math.floor(Math.random() * all.length)];
    if (!device) return;
    if (device.capabilities.brightness && device.state.on && Math.random() < 0.5) {
      device.state.brightness = 10 + Math.round(Math.random() * 90);
    } else {
      device.state.on = !device.state.on;
    }
    this.emit('state', device);
  }
}
