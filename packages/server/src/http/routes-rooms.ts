import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodType } from 'zod';
import { roomCreateBody, roomPatchBody } from '@dashboard/shared';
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

export function registerRoomRoutes(app: FastifyInstance, registry: Registry): void {
  app.get('/api/rooms', async () => registry.rooms());

  app.post('/api/rooms', async (req, reply) => {
    const body = parse(roomCreateBody, req.body, reply);
    if (!body) return reply;
    const room = await registry.addRoom(body.name);
    return reply.code(201).send(room);
  });

  app.patch<IdParams>('/api/rooms/:id', async (req, reply) => {
    const body = parse(roomPatchBody, req.body, reply);
    if (!body) return reply;
    return registry.patchRoom(req.params.id, body);
  });

  app.delete<IdParams>('/api/rooms/:id', async (req, reply) => {
    await registry.deleteRoom(req.params.id);
    return reply.code(204).send();
  });
}
