import * as THREE from 'three';

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft radial glow — used for the sun and as the cloud puff sprite. */
export function glowTexture(size: number, inner: string, outer: string): THREE.Texture {
  return canvasTexture(size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
}

/** Crescent moon on a transparent square. */
export function moonTexture(size: number): THREE.Texture {
  return canvasTexture(size, (ctx) => {
    const r = size * 0.32;
    const c = size / 2;
    ctx.fillStyle = 'rgba(240, 244, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    // Bite out a circle to make the crescent.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(c + r * 0.45, c - r * 0.2, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Thin vertical streak for rain drops. */
export function rainTexture(): THREE.Texture {
  return canvasTexture(32, (ctx) => {
    const g = ctx.createLinearGradient(16, 0, 16, 32);
    g.addColorStop(0, 'rgba(200, 220, 245, 0)');
    g.addColorStop(0.5, 'rgba(200, 220, 245, 0.9)');
    g.addColorStop(1, 'rgba(200, 220, 245, 0.1)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.lineTo(16, 30);
    ctx.stroke();
  });
}

/** Soft round dot for snowflakes. */
export function snowTexture(): THREE.Texture {
  return glowTexture(32, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
}
