import type { Device, DeviceMetaPatch, HealthResponse, Room, RoomPatchBody } from '@dashboard/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // non-JSON error body; keep statusText
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });
const patch = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

export const api = {
  health: () => request<HealthResponse>('/api/health'),
  getDevices: () => request<Device[]>('/api/devices'),
  setPower: (id: string, on: boolean) => post<Device>(`/api/devices/${id}/power`, { on }),
  setBrightness: (id: string, brightness: number) =>
    post<Device>(`/api/devices/${id}/brightness`, { brightness }),
  setColor: (id: string, hue: number, saturation: number) =>
    post<Device>(`/api/devices/${id}/color`, { hue, saturation }),
  setColorTemp: (id: string, kelvin: number) =>
    post<Device>(`/api/devices/${id}/color-temp`, { kelvin }),
  patchDevice: (id: string, body: DeviceMetaPatch) => patch<Device>(`/api/devices/${id}`, body),
  getRooms: () => request<Room[]>('/api/rooms'),
  createRoom: (name: string) => post<Room>('/api/rooms', { name }),
  patchRoom: (id: string, body: RoomPatchBody) => patch<Room>(`/api/rooms/${id}`, body),
  deleteRoom: (id: string) => request<void>(`/api/rooms/${id}`, { method: 'DELETE' }),
  scan: () => post<{ scanning: boolean }>('/api/discovery/scan', {}),
};
