// Fast deterministic procedural noise utilities (1D fBm + seamless periodic 2D fBm)

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function hash2Periodic(ix: number, iy: number, px: number, py: number, seed: number): number {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise1D(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = smoothstep(f);
  return hash1(i) * (1 - u) + hash1(i + 1) * u;
}

export function fbm1D(x: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise1D(x * freq + i * 19.37) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm; // 0..1
}

// Seamless periodic 2D value noise wrapping cleanly across [0, periodX) x [0, periodY)
export function periodicNoise2D(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed = 0
): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const v00 = hash2Periodic(ix, iy, periodX, periodY, seed);
  const v10 = hash2Periodic(ix + 1, iy, periodX, periodY, seed);
  const v01 = hash2Periodic(ix, iy + 1, periodX, periodY, seed);
  const v11 = hash2Periodic(ix + 1, iy + 1, periodX, periodY, seed);

  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fy;
}

// Seamless multi-octave periodic fBm normalized to [0..1]
export function tileableFbm2D(
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves = 4,
  seed = 1
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = Math.max(1, Math.round(baseFreqX));
  let fy = Math.max(1, Math.round(baseFreqY));

  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise2D(u * fx, v * fy, fx, fy, seed + i * 13.1) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

// Seamless volumetric mist / storm cloud sheet with feathered top & bottom edges
export function createMistNoiseCanvas(
  w: number,
  h: number,
  rgb: [number, number, number],
  seed: number,
  freqX = 4,
  freqY = 2,
  contrast = 1.45
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // Soft bell envelope vertically so top and bottom edges never show a seam
    const env = Math.sin(v * Math.PI);
    const vMask = Math.pow(env, 1.35);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      // Slight domain warp for billowing cloud/fog wisps
      const warpX = (tileableFbm2D(u, v, freqX, freqY, 2, seed + 5) - 0.5) * 0.14;
      const warpY = (tileableFbm2D(u, v, freqX, freqY, 2, seed + 17) - 0.5) * 0.12;
      const n = tileableFbm2D(u + warpX, v + warpY, freqX, freqY, 4, seed);
      const shaped = Math.max(0, Math.min(1, (n - 0.28) * contrast));
      const idx = (y * w + x) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = Math.round(shaped * vMask * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  return c;
}

// Fine monochrome cinema film grain tile (rendered softly to eliminate banding & add texture)
export function createFilmGrainCanvas(size = 160): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let i = 0; i < size * size; i++) {
    // Triangular-ish distribution around mid-gray for natural photographic grain
    const n = (Math.random() + Math.random()) * 0.5;
    const lum = Math.round(n * 255);
    const idx = i * 4;
    data[idx] = lum;
    data[idx + 1] = lum;
    data[idx + 2] = lum + 6 > 255 ? 255 : lum + 6; // subtle cool moonlit tint
    data[idx + 3] = Math.round(Math.abs(n - 0.5) * 2 * 255);
  }

  ctx.putImageData(img, 0, 0);
  return c;
}
