import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import { loadConfig, type Config } from './config.js';
import { HttpError } from './errors.js';
import type { DeviceAdapter } from './devices/adapter.js';
import { MockAdapter } from './devices/adapters/mock.js';
import { Registry } from './devices/registry.js';
import { registerDeviceRoutes } from './http/routes-devices.js';
import { registerRoomRoutes } from './http/routes-rooms.js';
import { registerStatic } from './http/static.js';
import { Store } from './store/db.js';
import { WsHub } from './ws/hub.js';

async function buildAdapters(config: Config, store: Store): Promise<DeviceAdapter[]> {
  const adapters: DeviceAdapter[] = [];
  for (const name of config.adapters) {
    switch (name) {
      case 'mock':
        adapters.push(new MockAdapter());
        break;
      case 'kasa': {
        const { KasaAdapter } = await import('./devices/adapters/kasa.js');
        adapters.push(new KasaAdapter(config.kasaHosts));
        break;
      }
      case 'tapo': {
        if (!config.tapo) {
          console.error('[server] tapo adapter needs TAPO_EMAIL and TAPO_PASSWORD — skipping');
          break;
        }
        const { TapoAdapter } = await import('./devices/adapters/tapo.js');
        adapters.push(new TapoAdapter(config.tapo, config.tapoHosts));
        break;
      }
      case 'tuya': {
        const { TuyaAdapter } = await import('./devices/adapters/tuya.js');
        adapters.push(new TuyaAdapter(store.tuyaDevices));
        break;
      }
      default:
        console.warn(`[server] unknown adapter "${name}" — skipping`);
    }
  }
  if (adapters.length === 0) {
    console.warn('[server] no adapters enabled — falling back to mock');
    adapters.push(new MockAdapter());
  }
  return adapters;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const store = await Store.open(config.dataDir);
  const adapters = await buildAdapters(config, store);
  const registry = new Registry(store, adapters);

  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });
  await app.register(websocket);

  app.setErrorHandler((err: unknown, _req, reply) => {
    const fromFramework = (err as { statusCode?: unknown }).statusCode;
    const status =
      err instanceof HttpError
        ? err.statusCode
        : typeof fromFramework === 'number'
          ? fromFramework
          : 500;
    if (status >= 500) app.log.error(err);
    const message = err instanceof Error ? err.message : 'Internal error';
    void reply.code(status).send({ error: message });
  });

  app.get('/api/health', async () => ({
    ok: true,
    version: '0.1.0',
    adapters: registry.health(),
  }));

  registerDeviceRoutes(app, registry);
  registerRoomRoutes(app, registry);

  const hub = new WsHub();
  hub.attach(app, registry);

  await registerStatic(app, config.webDist);

  await app.listen({ port: config.port, host: config.host });
  await registry.start();
  app.log.info(`adapters running: ${config.adapters.join(', ')}`);

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    hub.close();
    await registry.stop();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
