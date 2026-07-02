import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ServerMessage } from '@dashboard/shared';
import { Store } from '../store/db.js';
import { MockAdapter } from './adapters/mock.js';
import { Registry } from './registry.js';

let dir: string;
let store: Store;
let adapter: MockAdapter;
let registry: Registry;
let messages: ServerMessage[];

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'dashboard-test-'));
  store = await Store.open(dir);
  adapter = new MockAdapter({ mutateIntervalMs: 0, latencyMs: [0, 1] });
  registry = new Registry(store, [adapter]);
  messages = [];
  registry.on('message', (msg) => messages.push(msg));
  await registry.start();
  // 'found' handlers persist metadata asynchronously; let them settle.
  await new Promise((r) => setTimeout(r, 20));
});

afterEach(async () => {
  await registry.stop();
  rmSync(dir, { recursive: true, force: true });
});

describe('registry', () => {
  it('lists discovered devices with default metadata', () => {
    const devices = registry.list();
    expect(devices.length).toBeGreaterThan(0);
    const lamp = devices.find((d) => d.id === 'mock:light-desk');
    expect(lamp).toMatchObject({
      name: 'Desk Lamp',
      vendorName: 'Desk Lamp',
      roomId: null,
      hidden: false,
      online: true,
    });
  });

  it('merges persisted metadata over live devices', async () => {
    const room = await registry.addRoom('Office');
    await registry.patchMeta('mock:light-desk', { name: 'Schreibtisch', roomId: room.id });
    const device = registry.list().find((d) => d.id === 'mock:light-desk');
    expect(device).toMatchObject({
      name: 'Schreibtisch',
      vendorName: 'Desk Lamp',
      roomId: room.id,
    });
  });

  it('resets the name override when patched to null', async () => {
    await registry.patchMeta('mock:light-desk', { name: 'Custom' });
    await registry.patchMeta('mock:light-desk', { name: null });
    const device = registry.list().find((d) => d.id === 'mock:light-desk');
    expect(device?.name).toBe('Desk Lamp');
  });

  it('runs commands and broadcasts the confirmed state', async () => {
    messages.length = 0;
    const device = await registry.setPower('mock:plug-coffee', true);
    expect(device.state.on).toBe(true);
    const stateMsg = messages.find((m) => m.type === 'device:state');
    expect(stateMsg).toMatchObject({ id: 'mock:plug-coffee', state: { on: true } });
  });

  it('rejects capability commands the device does not support', async () => {
    await expect(registry.setBrightness('mock:plug-coffee', 50)).rejects.toMatchObject({
      statusCode: 422,
    });
  });

  it('rejects commands for unknown devices with 404', async () => {
    await expect(registry.setPower('mock:nope', true)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('clamps color temperature into the device range', async () => {
    const device = await registry.setColorTemp('mock:light-floor', 9000);
    expect(device.state.colorTempK).toBe(6500);
  });

  it('moves devices to Unassigned when their room is deleted', async () => {
    const room = await registry.addRoom('Doomed');
    await registry.patchMeta('mock:light-desk', { roomId: room.id });
    await registry.deleteRoom(room.id);
    const device = registry.list().find((d) => d.id === 'mock:light-desk');
    expect(device?.roomId).toBeNull();
  });

  it('keeps metadata across store reopen (restart survival)', async () => {
    await registry.patchMeta('mock:light-desk', { name: 'Persisted' });
    const reopened = await Store.open(dir);
    expect(reopened.getMeta('mock:light-desk')?.name).toBe('Persisted');
  });
});
