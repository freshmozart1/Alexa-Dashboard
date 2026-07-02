import type { ConditionKind } from '../lib/wmo';

/** Continuous parameters the scene lerps between when the weather changes. */
export interface SceneParams {
  /** 0–1 visibility of the sun disc (day) */
  sun: number;
  /** 0–1 visibility of the moon (night) */
  moon: number;
  /** 0–1 how many clouds are shown and how opaque they are */
  cloudDensity: number;
  /** 0–1 white fluffy → dark storm gray */
  cloudDarkness: number;
  /** 0–1 rain particle intensity */
  rain: number;
  /** 0–1 snow particle intensity */
  snow: number;
  /** 0–1 full-screen haze (fog) */
  haze: number;
  /** 0–1 wind: tree sway, cloud drift speed, precipitation skew */
  wind: number;
  /** thunderstorm flashes active (not lerped) */
  lightning: boolean;
}

export const CALM: SceneParams = {
  sun: 1,
  moon: 0,
  cloudDensity: 0.15,
  cloudDarkness: 0,
  rain: 0,
  snow: 0,
  haze: 0,
  wind: 0.1,
  lightning: false,
};

export function paramsFor(
  kind: ConditionKind,
  intensity: number,
  wind: number,
  isDay: boolean,
): SceneParams {
  const base: SceneParams = {
    ...CALM,
    sun: isDay ? 1 : 0,
    moon: isDay ? 0 : 1,
    wind: Math.max(wind, 0.1),
    lightning: false,
  };

  switch (kind) {
    case 'clear':
      return { ...base, cloudDensity: 0.05 };
    case 'partly':
      return { ...base, cloudDensity: 0.35, sun: base.sun * 0.9, moon: base.moon * 0.9 };
    case 'overcast':
      return { ...base, cloudDensity: 0.9, cloudDarkness: 0.35, sun: 0, moon: 0 };
    case 'fog':
      return { ...base, cloudDensity: 0.5, cloudDarkness: 0.15, haze: 0.8, sun: 0, moon: 0 };
    case 'drizzle':
      return {
        ...base,
        cloudDensity: 0.75,
        cloudDarkness: 0.4,
        rain: Math.max(intensity, 0.25),
        sun: 0,
        moon: 0,
      };
    case 'rain':
      return {
        ...base,
        cloudDensity: 0.95,
        cloudDarkness: 0.55,
        rain: Math.max(intensity, 0.5),
        sun: 0,
        moon: 0,
      };
    case 'snow':
      return {
        ...base,
        cloudDensity: 0.8,
        cloudDarkness: 0.2,
        snow: Math.max(intensity, 0.5),
        sun: 0,
        moon: 0,
      };
    case 'thunder':
      return {
        ...base,
        cloudDensity: 1,
        cloudDarkness: 0.85,
        rain: 1,
        wind: Math.max(wind, 0.5),
        sun: 0,
        moon: 0,
        lightning: true,
      };
  }
}

export function lerpParams(current: SceneParams, target: SceneParams, t: number): SceneParams {
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    sun: mix(current.sun, target.sun),
    moon: mix(current.moon, target.moon),
    cloudDensity: mix(current.cloudDensity, target.cloudDensity),
    cloudDarkness: mix(current.cloudDarkness, target.cloudDarkness),
    rain: mix(current.rain, target.rain),
    snow: mix(current.snow, target.snow),
    haze: mix(current.haze, target.haze),
    wind: mix(current.wind, target.wind),
    lightning: target.lightning,
  };
}
