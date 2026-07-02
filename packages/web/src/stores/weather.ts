import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { conditionForCode, windStrength } from '../lib/wmo';

export interface Coords {
  lat: number;
  lon: number;
}

export interface CurrentWeather {
  tempC: number;
  code: number;
  windKmh: number;
  isDay: boolean;
  fetchedAt: number;
}

type WeatherStatus = 'idle' | 'locating' | 'loading' | 'ready' | 'error';

const REFRESH_MS = 10 * 60 * 1000;
const COORDS_KEY = 'weather-coords';

function loadSavedCoords(): Coords | null {
  try {
    const raw = localStorage.getItem(COORDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Coords;
    return Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon) ? parsed : null;
  } catch {
    return null;
  }
}

export const useWeatherStore = defineStore('weather', () => {
  const coords = ref<Coords | null>(loadSavedCoords());
  const weather = ref<CurrentWeather | null>(null);
  const status = ref<WeatherStatus>('idle');
  const errorHint = ref<string | null>(null);
  let timer: ReturnType<typeof setInterval> | undefined;

  const condition = computed(() =>
    weather.value ? conditionForCode(weather.value.code) : null,
  );
  const wind = computed(() => (weather.value ? windStrength(weather.value.windKmh) : 0));

  function setCoords(next: Coords): void {
    coords.value = next;
    localStorage.setItem(COORDS_KEY, JSON.stringify(next));
    void refresh();
  }

  /** Asks the browser for the location. Falls back to manual entry in Settings. */
  function locate(): void {
    if (!('geolocation' in navigator)) {
      status.value = 'error';
      errorHint.value = 'Geolocation is not available — set a location in Settings.';
      return;
    }
    status.value = 'locating';
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => {
        status.value = 'error';
        errorHint.value = 'Location was denied — set a location in Settings.';
      },
      { timeout: 10_000, maximumAge: 30 * 60 * 1000 },
    );
  }

  async function refresh(): Promise<void> {
    if (!coords.value) return;
    status.value = weather.value ? 'ready' : 'loading';
    try {
      const url =
        'https://api.open-meteo.com/v1/forecast' +
        `?latitude=${coords.value.lat.toFixed(4)}&longitude=${coords.value.lon.toFixed(4)}` +
        '&current=temperature_2m,weather_code,wind_speed_10m,is_day';
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
      const body = (await res.json()) as {
        current: {
          temperature_2m: number;
          weather_code: number;
          wind_speed_10m: number;
          is_day: number;
        };
      };
      weather.value = {
        tempC: body.current.temperature_2m,
        code: body.current.weather_code,
        windKmh: body.current.wind_speed_10m,
        isDay: body.current.is_day === 1,
        fetchedAt: Date.now(),
      };
      status.value = 'ready';
      errorHint.value = null;
    } catch (err) {
      // Keep showing the last data if we have any; the scene degrades gracefully.
      if (!weather.value) {
        status.value = 'error';
        errorHint.value = 'Weather is unavailable right now.';
      }
      console.error('[weather]', err);
    }
  }

  function init(): void {
    if (timer) return;
    if (coords.value) void refresh();
    else locate();

    timer = setInterval(() => void refresh(), REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      const stale = !weather.value || Date.now() - weather.value.fetchedAt > REFRESH_MS;
      if (document.visibilityState === 'visible' && stale) void refresh();
    });
  }

  return { coords, weather, status, errorHint, condition, wind, init, locate, setCoords, refresh };
});
