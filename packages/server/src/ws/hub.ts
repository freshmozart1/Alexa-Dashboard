import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import type { ServerMessage } from '@dashboard/shared';
import type { Registry } from '../devices/registry.js';

const OPEN = 1; // WebSocket.OPEN

/**
 * One-way server→client push. Every new connection immediately receives a full
 * snapshot, so clients never need gap-filling after reconnects.
 */
export class WsHub {
  private alive = new Map<WebSocket, boolean>();
  private heartbeat: NodeJS.Timeout | undefined;

  attach(app: FastifyInstance, registry: Registry): void {
    registry.on('message', (msg) => this.broadcast(msg));

    app.get('/ws', { websocket: true }, (socket: WebSocket) => {
      this.alive.set(socket, true);
      socket.on('pong', () => this.alive.set(socket, true));
      socket.on('close', () => this.alive.delete(socket));
      socket.on('error', () => this.alive.delete(socket));
      socket.send(JSON.stringify(registry.snapshot()));
    });

    // Terminate clients that miss a ping cycle (mobile browsers kill sockets silently).
    this.heartbeat = setInterval(() => {
      for (const [socket, isAlive] of this.alive) {
        if (!isAlive) {
          socket.terminate();
          this.alive.delete(socket);
          continue;
        }
        this.alive.set(socket, false);
        socket.ping();
      }
    }, 30_000);
    this.heartbeat.unref?.();
  }

  broadcast(msg: ServerMessage): void {
    const data = JSON.stringify(msg);
    for (const socket of this.alive.keys()) {
      if (socket.readyState === OPEN) socket.send(data);
    }
  }

  close(): void {
    clearInterval(this.heartbeat);
    for (const socket of this.alive.keys()) socket.terminate();
    this.alive.clear();
  }
}
