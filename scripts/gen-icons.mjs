// Generates the PWA icon set into packages/web/public/icons without any image
// dependencies — draws a warm glowing bulb on a dusk-blue sky, encodes PNG by hand.
// Run: node scripts/gen-icons.mjs
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../packages/web/public/icons',
);
mkdirSync(outDir, { recursive: true });

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, pixelFn) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      const i = rowStart + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => c1.map((v, i) => Math.round(lerp(v, c2[i], t)));
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (edge0, edge1, v) => {
  const t = clamp01((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const SKY_TOP = [30, 58, 95];
const SKY_BOTTOM = [12, 21, 36];
const GLOW = [255, 184, 77];
const BULB = [255, 244, 221];
const BASE = [214, 205, 189];

function roundedRectCoverage(x, y, size, radius) {
  const cx = Math.max(radius, Math.min(size - radius, x + 0.5));
  const cy = Math.max(radius, Math.min(size - radius, y + 0.5));
  const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
  return 1 - smooth(radius - 1, radius + 1, d);
}

function makeIcon(size, { fullBleed }) {
  // Maskable/full-bleed icons keep artwork inside the 80% safe zone.
  const scale = fullBleed ? 0.8 : 1;
  const cx = size / 2;
  const bulbCy = size * (0.5 - 0.06 * scale);
  const bulbR = size * 0.17 * scale;
  const glowR = size * 0.42 * scale;
  const baseW = size * 0.115 * scale;
  const baseTop = bulbCy + bulbR * 0.82;
  const baseBottom = baseTop + size * 0.1 * scale;
  const cornerR = size * 0.22;

  return encodePng(size, (x, y) => {
    const alpha = fullBleed ? 1 : roundedRectCoverage(x, y, size, cornerR);
    if (alpha <= 0) return [0, 0, 0, 0];

    let color = mix(SKY_TOP, SKY_BOTTOM, y / size);

    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - bulbCy);
    if (d < glowR) {
      const t = (1 - d / glowR) ** 2;
      color = mix(color, GLOW, t * 0.85);
    }

    const bulbCov = 1 - smooth(bulbR - 1, bulbR + 1, d);
    if (bulbCov > 0) color = mix(color, BULB, bulbCov);

    const inBaseX = 1 - smooth(baseW - 1, baseW + 1, Math.abs(x + 0.5 - cx));
    if (y + 0.5 > baseTop && y + 0.5 < baseBottom && inBaseX > 0) {
      color = mix(color, BASE, inBaseX);
    }

    return [...color, Math.round(alpha * 255)];
  });
}

const targets = [
  ['icon-192.png', 192, { fullBleed: false }],
  ['icon-512.png', 512, { fullBleed: false }],
  ['icon-maskable-512.png', 512, { fullBleed: true }],
  ['apple-touch-icon.png', 180, { fullBleed: true }],
];

for (const [name, size, opts] of targets) {
  writeFileSync(path.join(outDir, name), makeIcon(size, opts));
  console.log(`wrote ${name} (${size}x${size})`);
}
