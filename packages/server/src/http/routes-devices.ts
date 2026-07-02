import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodType } from 'zod';
import {
  brightnessBody,
  colorBody,
  colorTempBody,
  deviceMetaPatch,
  powerBody,
} from '@dashboard/shared';
import type { Registry } from '../devices/registry.js';

function parse<T>(schema: ZodType<T>, body: unknown, reply: FastifyReply): T | null {
  const result = schema.safeParse(body);
  if (!result.success) {
    void reply.code(400).send({ error: 'Invalid request body', issues: result.error.issues });
    return null;
  }
  return result.data;
}

type IdParams = { Params: { id: string } };

export function registerDeviceRoutes(app: FastifyInstance, registry: Registry): void {
  app.get('/api/devices', async () => registry.list());

  app.post<IdParams>('/api/devices/:id/power', async (req, reply) => {
    const body = parse(powerBody, req.body, reply);
    if (!body) return reply;
    return registry.setPower(req.params.id, body.on);
  });

  app.post<IdParams>('/api/devices/:id/brightness', async (req, reply) => {
    const body = parse(brightnessBody, req.body, reply);
    if (!body) return reply;
    return registry.setBrightness(req.params.id, body.brightness);
  });

  app.post<IdParams>('/api/devices/:id/color', async (req, reply) => {
    const body = parse(colorBody, req.body, reply);
    if (!body) return reply;
    return registry.setColor(req.params.id, body.hue, body.saturation);
  });

  app.post<IdParams>('/api/devices/:id/color-temp', async (req, reply) => {
    const body = parse(colorTempBody, req.body, reply);
    if (!body) return reply;
    return registry.setColorTemp(req.params.id, body.kelvin);
  });

  app.patch<IdParams>('/api/devices/:id', async (req, reply) => {
    const body = parse(deviceMetaPatch, req.body, reply);
    if (!body) return reply;
    return registry.patchMeta(req.params.id, body);
  });

  app.post('/api/discovery/scan', async (_req, reply) => {
    void registry.discoverAll();
    return reply.code(202).send({ scanning: true });
  });
}
