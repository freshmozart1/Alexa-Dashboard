import path from 'node:path';
import { fileURLToPath } from 'node:url';

// One level below the package root in both layouts: src/ (tsx dev) and dist/ (built).
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  adapters: string[];
  tapo: { email: string; password: string } | null;
  tapoHosts: string[];
  kasaHosts: string[];
  webDist: string;
}

function csv(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const adapters = (env.ADAPTERS ?? 'mock')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const tapo =
    env.TAPO_EMAIL && env.TAPO_PASSWORD
      ? { email: env.TAPO_EMAIL, password: env.TAPO_PASSWORD }
      : null;

  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR ?? path.join(repoRoot, 'data')),
    adapters,
    tapo,
    tapoHosts: csv(env.TAPO_HOSTS),
    kasaHosts: csv(env.KASA_HOSTS),
    webDist: path.resolve(repoRoot, 'packages/web/dist'),
  };
}
