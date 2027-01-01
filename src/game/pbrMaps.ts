import * as THREE from 'three';

export interface PbrTexel {
  /** Height [0..1] used to derive Sobel tangent-space normalMap */
  h: number;
  /** Albedo RGB [0..255] */
  r: number;
  g: number;
  b: number;
  /** Linear roughness [0..1] */
  roughness: number;
  /** Linear metalness [0..1] (optional, omit if uniform) */
  metalness?: number;
}

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  metalnessMap?: THREE.DataTexture;
}

function makeDataTexture(
  data: Uint8Array,
  size: number,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a cohesive multi-channel PBR texture bundle (sRGB Albedo with micro-AO,
 * linear Sobel Tangent-Space Normal Map, linear Roughness Map, and optional linear Metalness Map)
 * from a single tileable procedural texel sampler.
 */
export function buildPbrTextureSet(
  size: number,
  sampler: (u: number, v: number, x: number, y: number, out: PbrTexel) => void,
  options: {
    maxAnisotropy: number;
    normalStrength?: number;
    includeMetalnessMap?: boolean;
    aoDepth?: number;
    repeatX?: number;
    repeatY?: number;
    track: <T extends THREE.Texture>(t: T) => T;
  }
): PbrTextureSet {
  const total = size * size;
  const heights = new Float32Array(total);
  const albedoData = new Uint8Array(total * 4);
  const normalData = new Uint8Array(total * 4);
  const roughData = new Uint8Array(total * 4);
  const metalData = options.includeMetalnessMap ? new Uint8Array(total * 4) : null;

  const texel: PbrTexel = { h: 0.5, r: 128, g: 128, b: 128, roughness: 0.5, metalness: 0 };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      sampler(u, v, x, y, texel);
      const idx = y * size + x;
      const p4 = idx * 4;
      heights[idx] = texel.h;

      albedoData[p4] = Math.max(0, Math.min(255, Math.round(texel.r)));
      albedoData[p4 + 1] = Math.max(0, Math.min(255, Math.round(texel.g)));
      albedoData[p4 + 2] = Math.max(0, Math.min(255, Math.round(texel.b)));
      albedoData[p4 + 3] = 255;

      const rg = Math.max(0, Math.min(255, Math.round(texel.roughness * 255)));
      roughData[p4] = rg;
      roughData[p4 + 1] = rg;
      roughData[p4 + 2] = rg;
      roughData[p4 + 3] = 255;

      if (metalData) {
        const mt = Math.max(0, Math.min(255, Math.round((texel.metalness ?? 0) * 255)));
        metalData[p4] = mt;
        metalData[p4 + 1] = mt;
        metalData[p4 + 2] = mt;
        metalData[p4 + 3] = 255;
      }
    }
  }

  // Sobel 3x3 tangent-space normal + cavity micro-AO pass with wrap-around tiling
  const strength = options.normalStrength ?? 3.2;
  const aoDepth = options.aoDepth ?? 0.24;
  const mask = size - 1;
  const sampleH = (sx: number, sy: number): number => {
    const wx = ((sx % size) + size) & mask;
    const wy = ((sy % size) + size) & mask;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = heights[y * size + x];
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      // Standard OpenGL tangent-space normal (-dX, dY, 1/strength)
      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;

      // Subtle cavity occlusion darkens narrow grooves in albedo for deeper relief
      if (aoDepth > 0.001) {
        const avgNbr = (tl + t + tr + l + r + bl + b + br) * 0.125;
        const cavity = Math.max(0, avgNbr - c);
        const aoMul = Math.max(0.55, 1.0 - cavity * aoDepth * 4.2);
        albedoData[p4] = Math.round(albedoData[p4] * aoMul);
        albedoData[p4 + 1] = Math.round(albedoData[p4 + 1] * aoMul);
        albedoData[p4 + 2] = Math.round(albedoData[p4 + 2] * aoMul);
      }
    }
  }

  const rx = options.repeatX ?? 1;
  const ry = options.repeatY ?? 1;

  const map = options.track(makeDataTexture(albedoData, size, true, options.maxAnisotropy, rx, ry));
  const normalMap = options.track(makeDataTexture(normalData, size, false, options.maxAnisotropy, rx, ry));
  const roughnessMap = options.track(makeDataTexture(roughData, size, false, options.maxAnisotropy, rx, ry));
  const metalnessMap = metalData
    ? options.track(makeDataTexture(metalData, size, false, options.maxAnisotropy, rx, ry))
    : undefined;

  return { map, normalMap, roughnessMap, metalnessMap };
}

/**
 * Generates seamless tileable normal + roughness maps for animated river water waves.
 */
export function buildWaterPbrMaps(
  size: number,
  maxAnisotropy: number,
  repeatX: number,
  repeatY: number,
  track: <T extends THREE.Texture>(t: T) => T,
  waveFn: (u: number, v: number) => number
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const set = buildPbrTextureSet(
    size,
    (u, v, _x, _y, out) => {
      const h = waveFn(u, v);
      out.h = h;
      out.r = 255;
      out.g = 255;
      out.b = 255;
      // Crest glints mirror-smooth, troughs slightly more diffused
      out.roughness = 0.05 + (1.0 - Math.max(0, Math.min(1, h))) * 0.14;
    },
    {
      maxAnisotropy,
      normalStrength: 3.8,
      aoDepth: 0,
      repeatX,
      repeatY,
      track: (t) => t,
    }
  );
  // Dispose unused albedo map generated by helper and only track normal + roughness
  set.map.dispose();
  track(set.normalMap);
  track(set.roughnessMap);
  return { normalMap: set.normalMap, roughnessMap: set.roughnessMap };
}
