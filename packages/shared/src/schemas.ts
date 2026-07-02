import { z } from 'zod';

export const powerBody = z.object({
  on: z.boolean(),
});

export const brightnessBody = z.object({
  brightness: z.number().min(0).max(100),
});

export const colorBody = z.object({
  hue: z.number().min(0).max(360),
  saturation: z.number().min(0).max(100),
});

export const colorTempBody = z.object({
  kelvin: z.number().min(1000).max(10000),
});

export const deviceMetaPatch = z.object({
  name: z.string().trim().min(1).max(60).nullable().optional(),
  roomId: z.string().nullable().optional(),
  hidden: z.boolean().optional(),
});

export const roomCreateBody = z.object({
  name: z.string().trim().min(1).max(40),
});

export const roomPatchBody = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  sortOrder: z.number().int().optional(),
});

export type PowerBody = z.infer<typeof powerBody>;
export type BrightnessBody = z.infer<typeof brightnessBody>;
export type ColorBody = z.infer<typeof colorBody>;
export type ColorTempBody = z.infer<typeof colorTempBody>;
export type DeviceMetaPatch = z.infer<typeof deviceMetaPatch>;
export type RoomCreateBody = z.infer<typeof roomCreateBody>;
export type RoomPatchBody = z.infer<typeof roomPatchBody>;
