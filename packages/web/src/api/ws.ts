import type { ServerMessage } from '@dashboard/shared';

export type ConnStatus = 'connecting' | 'connected' | 'reconnecting';

export interface WsHandlers {
  onMessage(msg: ServerMessage): void;
  onStatus(status: ConnStatus): void;
}

export interface WsHandle {
  close(): void;
}

/**
 * Reconnecting WebSocket client. The server sends a full snapshot on every
 * (re)connect, so there is no gap-filling logic here — missed events don't matter.
 */
export function connectWs(handlers: WsHandlers): WsHandle {
  let socket: WebSocket | null = null;
  let attempts = 0;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

  function open(): void {
    if (closed) return;
    handlers.onStatus(attempts === 0 ? 'connecting' : 'reconnecting');
    socket = new WebSocket(url);

    socket.onopen = () => {
      attempts = 0;
      handlers.onStatus('connected');
    };
    socket.onmessage = (event) => {
      try {
        handlers.onMessage(JSON.parse(event.data as string) as ServerMessage);
      } catch (err) {
        console.error('[ws] bad message', err);
      }
    };
    socket.onclose = () => scheduleRetry();
    socket.onerror = () => socket?.close();
  }

  function scheduleRetry(): void {
    if (closed || retryTimer) return;
    handlers.onStatus('reconnecting');
    const base = Math.min(15_000, 500 * 2 ** attempts);
    const delay = base + Math.random() * base * 0.3;
    attempts += 1;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      open();
    }, delay);
  }

  // Mobile browsers kill background sockets: reconnect promptly when we're visible again.
  const onVisible = () => {
    if (document.visibilityState !== 'visible' || closed) return;
    if (socket && socket.readyState !== WebSocket.CLOSED) return;
    clearTimeout(retryTimer);
    retryTimer = undefined;
    open();
  };
  document.addEventListener('visibilitychange', onVisible);

  open();

  return {
    close() {
      closed = true;
      clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange', onVisible);
      socket?.close();
    },
  };
}
