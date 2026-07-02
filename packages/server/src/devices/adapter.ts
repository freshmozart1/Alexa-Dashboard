import { EventEmitter } from 'node:events';
import type { Capabilities, DeviceState, DeviceType, Vendor } from '@dashboard/shared';
import { GatewayTimeoutError } from '../errors.js';

/** A live device as seen by a vendor adapter — no user metadata attached. */
export interface AdapterDevice {
  /** "<vendor>:<hardware id>" */
  id: string;
  vendor: Vendor;
  type: DeviceType;
  vendorName: string;
  capabilities: Capabilities;
  state: DeviceState;
  online: boolean;
}

interface AdapterEvents {
  /** State changed (poll result, vendor push, or post-command confirmation). */
  state: [device: AdapterDevice];
  /** Device discovered (first sight or reappearing after being lost). */
  found: [device: AdapterDevice];
  /** Device became unreachable. The registry marks it offline but keeps it listed. */
  lost: [device: AdapterDevice];
}

export abstract class DeviceAdapter extends EventEmitter<AdapterEvents> {
  abstract readonly vendor: Vendor;

  /** Begin discovery and state polling. Must not throw on individual device failures. */
  abstract start(): Promise<void>;
  abstract stop(): Promise<void>;
  /** On-demand re-scan triggered via POST /api/discovery/scan. */
  abstract discover(): Promise<void>;
  abstract getDevices(): AdapterDevice[];

  /** All set* commands resolve with the confirmed post-command state (re-read from the device). */
  abstract setPower(id: string, on: boolean): Promise<DeviceState>;
  abstract setBrightness(id: string, brightness: number): Promise<DeviceState>;
  abstract setColor(id: string, hue: number, saturation: number): Promise<DeviceState>;
  abstract setColorTemp(id: string, kelvin: number): Promise<DeviceState>;

  /** Hard timeout wrapper so a dead device can never hang an HTTP request. */
  protected async withTimeout<T>(work: Promise<T>, ms = 3000): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        work,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new GatewayTimeoutError()), ms);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}
