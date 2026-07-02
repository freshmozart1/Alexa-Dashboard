import { existsSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

/**
 * Serves the built frontend in production. In dev the Vite server proxies to
 * us instead, and the dist directory usually doesn't exist.
 */
export async function registerStatic(app: FastifyInstance, webDist: string): Promise<void> {
  if (!existsSync(webDist)) {
    app.log.info(`web dist not found at ${webDist} — static serving disabled (dev mode?)`);
    return;
  }
  await app.register(fastifyStatic, { root: webDist });
  // SPA fallback: unknown non-API paths get index.html (client-side routing).
  app.setNotFoundHandler((req, reply) => {
    if (req.raw.url?.startsWith('/api') || req.raw.url?.startsWith('/ws')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply.sendFile('index.html');
  });
}
