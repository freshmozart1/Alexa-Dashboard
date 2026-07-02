/** Grouping of Open-Meteo WMO weather codes into the conditions the UI and 3D scene care about. */
export type ConditionKind =
  | 'clear'
  | 'partly'
  | 'overcast'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunder';

export interface Condition {
  kind: ConditionKind;
  label: string;
  /** 0–1, drives precipitation particle density in the scene. */
  intensity: number;
}

export function conditionForCode(code: number): Condition {
  if (code === 0) return { kind: 'clear', label: 'Clear', intensity: 0 };
  if (code === 1 || code === 2) return { kind: 'partly', label: 'Partly cloudy', intensity: 0 };
  if (code === 3) return { kind: 'overcast', label: 'Overcast', intensity: 0 };
  if (code === 45 || code === 48) return { kind: 'fog', label: 'Fog', intensity: 0 };
  if (code >= 51 && code <= 57) return { kind: 'drizzle', label: 'Drizzle', intensity: 0.3 };
  if (code >= 61 && code <= 63) return { kind: 'rain', label: 'Rain', intensity: 0.5 };
  if ((code >= 65 && code <= 67) || code === 82)
    return { kind: 'rain', label: 'Heavy rain', intensity: 1 };
  if (code === 80 || code === 81) return { kind: 'rain', label: 'Showers', intensity: 0.75 };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return { kind: 'snow', label: 'Snow', intensity: 0.6 };
  if (code >= 95) return { kind: 'thunder', label: 'Thunderstorm', intensity: 1 };
  return { kind: 'partly', label: 'Mixed', intensity: 0 };
}

/** Wind strength 0–1 independent of the weather code (tree sway, cloud drift, rain skew). */
export function windStrength(windKmh: number): number {
  if (windKmh >= 40) return 0.8;
  if (windKmh >= 20) return 0.4;
  return Math.max(0, windKmh / 50);
}
