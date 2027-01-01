import * as THREE from 'three';
import { tileableFbm2D } from './noise';
import { buildPbrTextureSet, buildWaterPbrMaps } from './pbrMaps';

export interface Materials3D {
  concrete: THREE.MeshStandardMaterial;
  industrial: THREE.MeshStandardMaterial;
  slateTile: THREE.MeshPhysicalMaterial;
  wood: THREE.MeshStandardMaterial;
  lacqueredWood: THREE.MeshPhysicalMaterial;
  ashlarStone: THREE.MeshStandardMaterial;
  shikkuiPlaster: THREE.MeshStandardMaterial;
  basaltRock: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshPhysicalMaterial;
  gold: THREE.MeshPhysicalMaterial;
  vermilion: THREE.MeshPhysicalMaterial;
  playerSuit: THREE.MeshPhysicalMaterial;
  playerCape: THREE.MeshPhysicalMaterial;
  enemySuit: THREE.MeshPhysicalMaterial;
  enemyScarf: THREE.MeshPhysicalMaterial;
  samuraiArmor: THREE.MeshPhysicalMaterial;
  samuraiCrimson: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  blade: THREE.MeshPhysicalMaterial;
  windowGlowAmber: THREE.MeshBasicMaterial;
  windowGlowVermilion: THREE.MeshBasicMaterial;
  windowDark: THREE.MeshStandardMaterial;
  lanternAmber: THREE.MeshBasicMaterial;
  lanternVermilion: THREE.MeshBasicMaterial;
  ruby: THREE.MeshPhysicalMaterial;
  sapphire: THREE.MeshPhysicalMaterial;
  ceramic: THREE.MeshPhysicalMaterial;
  puddle: THREE.MeshStandardMaterial;
  cable: THREE.MeshStandardMaterial;
  mossGrass: THREE.MeshStandardMaterial;
  pineNeedle: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

export function createMaterials3D(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): Materials3D {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // 1. Rain-slicked weathered architectural concrete (expansion seams + damp puddle roughness)
  const concPbr = buildPbrTextureSet(
    256,
    (u, v, _x, _y, out) => {
      const base = tileableFbm2D(u, v, 4, 4, 4, 11);
      const fine = tileableFbm2D(u, v, 18, 18, 2, 23);
      const streak = tileableFbm2D(u, v, 12, 2, 3, 37);
      const seamX = Math.abs((u * 2) % 1 - 0.5) < 0.016;
      const seamY = Math.abs((v * 2) % 1 - 0.5) < 0.016;
      const isSeam = seamX || seamY;
      const dampPatch = Math.max(0, base - 0.52) * 2.1;
      const stain = Math.max(0, streak - 0.52) * 1.4;
      const lum = isSeam ? 0.36 : 0.72 + base * 0.44 + (fine - 0.5) * 0.26 - stain * 0.42;

      out.h = isSeam ? 0.12 : 0.56 + (fine - 0.5) * 0.32 + (base - 0.5) * 0.16;
      out.r = 56 * lum;
      out.g = 68 * lum;
      out.b = 90 * lum;
      // Wet pockets gleam near-mirror (0.14), rough porous aggregate (0.82)
      out.roughness = isSeam ? 0.88 : Math.max(0.14, 0.78 - dampPatch * 0.58 + (fine - 0.5) * 0.14);
    },
    { maxAnisotropy: maxAniso, normalStrength: 3.6, aoDepth: 0.32, track }
  );

  // 2. Corrugated industrial steel cladding with bare metallic ribs & oxidized rust seams
  const indPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const rib = 0.5 + 0.5 * Math.sin(u * Math.PI * 16);
      const patina = tileableFbm2D(u, v, 5, 5, 3, 51);
      const micro = tileableFbm2D(u, v, 20, 4, 2, 67);
      const seam = v > 0.47 && v < 0.53;
      const rustMask = Math.max(0, Math.min(1, (patina - 0.56) * 2.6));
      const s = seam ? 0.4 : 0.68 + rib * 0.46 + (micro - 0.5) * 0.1;

      out.h = seam ? 0.14 : 0.3 + rib * 0.58 + (micro - 0.5) * 0.08 - rustMask * 0.1;
      out.r = 56 * s + rustMask * 86;
      out.g = 70 * s + rustMask * 32;
      out.b = 90 * s - rustMask * 14;
      // Steel ribs metallic & shiny, rust & rivet seams matte dielectric
      out.roughness = Math.min(0.95, 0.24 + rustMask * 0.64 + (seam ? 0.35 : 0) + (1 - rib) * 0.12);
      out.metalness = Math.max(0.05, 0.88 - rustMask * 0.78 - (seam ? 0.4 : 0));
    },
    { maxAnisotropy: maxAniso, normalStrength: 4.5, includeMetalnessMap: true, aoDepth: 0.35, track }
  );

  // 3. Glazed Kawara slate roof tiles with cupped channels & damp moss joints
  const slatePbr = buildPbrTextureSet(
    256,
    (u, v, _x, _y, out) => {
      const rows = 6;
      const cols = 6;
      const rIdx = Math.floor(v * rows);
      const lv = (v * rows) % 1;
      const shiftU = ((u * cols + (rIdx % 2) * 0.5) % 1 + 1) % 1;
      const arch = Math.sin(shiftU * Math.PI);
      const isJoint = shiftU < 0.06 || shiftU > 0.94 || lv > 0.88;
      const wear = tileableFbm2D(u, v, 8, 8, 3, 89);
      const moss = isJoint ? Math.max(0, wear - 0.45) * 1.4 : Math.max(0, wear - 0.66) * 1.5;

      const tileSlope = 0.72 + (1 - lv) * 0.3 + arch * 0.22;
      const lum = isJoint ? 0.35 : (0.58 + wear * 0.35) * tileSlope;
      out.h = isJoint ? 0.14 : 0.48 + arch * 0.36 + (1 - lv) * 0.2;
      out.r = 46 * lum + moss * 20;
      out.g = 62 * lum + moss * 68;
      out.b = 88 * lum + moss * 14;
      // Glazed slate gleams cleanly in moonlight (0.22) unless covered in damp moss (0.86)
      out.roughness = isJoint ? 0.84 : Math.min(0.9, 0.22 + moss * 0.66 + (wear - 0.5) * 0.12);
    },
    { maxAnisotropy: maxAniso, normalStrength: 4.4, aoDepth: 0.38, track }
  );

  // 4. Aged cedar wood planks with anisotropic grain fibers, knots & plank gaps
  const woodPbr = buildPbrTextureSet(
    256,
    (u, v, _x, _y, out) => {
      const planks = 4;
      const plankIdx = Math.floor(v * planks);
      const lv = (v * planks) % 1;
      const isGap = lv < 0.045 || lv > 0.955;
      const warp = tileableFbm2D(u, v, 3, 6, 3, 127 + plankIdx * 19);
      const grainNoise = tileableFbm2D(u, v, 24, 4, 2, 151);
      const knotU = ((plankIdx * 0.31 + 0.25) % 0.75) + 0.12;
      const kd = Math.hypot((u - knotU) * 1.6, (lv - 0.5) * 2.1);
      const rings = 0.5 + 0.5 * Math.sin((lv * 14 + warp * 8.2 + Math.exp(-kd * 6) * 4.5) * 1.35);
      const tone = [1.08, 0.88, 1.0, 0.92][plankIdx % 4];
      const sh = isGap ? 0.25 : (0.72 + rings * 0.32 - Math.exp(-kd * 8) * 0.3) * tone;

      out.h = isGap ? 0.08 : 0.48 + rings * 0.24 + (grainNoise - 0.5) * 0.22;
      out.r = 112 * sh;
      out.g = 76 * sh;
      out.b = 52 * sh;
      out.roughness = isGap ? 0.92 : Math.max(0.42, 0.78 - rings * 0.2 + (grainNoise - 0.5) * 0.14);
    },
    { maxAnisotropy: maxAniso, normalStrength: 3.4, aoDepth: 0.34, track }
  );

  // 5. Royal Crimson Urushi Lacquer over polished cedar grain
  const lacPbr = buildPbrTextureSet(
    256,
    (u, v, _x, _y, out) => {
      const warp = tileableFbm2D(u, v, 3, 5, 3, 307);
      const brush = tileableFbm2D(u, v, 18, 2, 2, 313);
      const grain = 0.5 + 0.5 * Math.sin(((v * 4) % 1) * 14 + warp * 7.2);
      const sh = 0.8 + grain * 0.25 + (brush - 0.5) * 0.08;

      out.h = 0.5 + grain * 0.12 + (brush - 0.5) * 0.08;
      out.r = 148 * sh;
      out.g = 42 * sh;
      out.b = 32 * sh;
      out.roughness = Math.max(0.14, 0.26 - grain * 0.08 + (brush - 0.5) * 0.08);
    },
    { maxAnisotropy: maxAniso, normalStrength: 1.6, aoDepth: 0.12, track }
  );

  // 6. Chiseled mossy Ashlar stone masonry with crisp beveled blocks & recessed mortar
  const stonePbr = buildPbrTextureSet(
    256,
    (u, v, _x, _y, out) => {
      const rows = 5;
      const cols = 3;
      const rIdx = Math.floor(v * rows);
      const lv = (v * rows) % 1;
      const su = (u * cols + (rIdx % 2) * 0.5) % 1;
      const cIdx = Math.floor((u * cols + (rIdx % 2) * 0.5) % cols);

      const mortar = lv < 0.09 || lv > 0.91 || su < 0.06 || su > 0.94;
      const edgeBevel = Math.min(lv, 1 - lv, su, 1 - su);
      const chisel = tileableFbm2D(u, v, 12, 12, 3, 251 + rIdx * 7 + cIdx);
      const fine = tileableFbm2D(u, v, 28, 28, 2, 277);
      const blockVar = ((rIdx * 17 + cIdx * 31) % 9) * 0.032 - 0.12;
      const moss = mortar ? Math.max(0, chisel - 0.42) * 1.45 : Math.max(0, chisel - 0.68) * 1.3;
      const lum = mortar ? 0.34 : 0.72 + blockVar + (chisel - 0.5) * 0.38 + (fine - 0.5) * 0.18;

      out.h = mortar ? 0.12 : 0.42 + Math.min(0.24, edgeBevel * 1.5) + chisel * 0.25 + (fine - 0.5) * 0.1;
      out.r = 76 * lum + moss * 16;
      out.g = 86 * lum + moss * 68;
      out.b = 104 * lum + moss * 14;
      out.roughness = mortar ? 0.92 : Math.max(0.36, 0.72 - (chisel - 0.5) * 0.26 + moss * 0.22);
    },
    { maxAnisotropy: maxAniso, normalStrength: 4.8, aoDepth: 0.42, track }
  );

  // 7. Hand-troweled Shikkui white lime castle plaster with subtle damp rain aging
  const plasterPbr = buildPbrTextureSet(
    256,
    (u, v, _x, _y, out) => {
      const trowel = tileableFbm2D(u, v, 5, 4, 3, 331);
      const fine = tileableFbm2D(u, v, 22, 22, 2, 349);
      const drip = tileableFbm2D(u, v, 10, 2, 2, 367);
      const rainStain = Math.max(0, drip - 0.58) * 0.45;
      const lum = 0.84 + (trowel - 0.5) * 0.18 + (fine - 0.5) * 0.08 - rainStain;

      out.h = 0.5 + (trowel - 0.5) * 0.26 + (fine - 0.5) * 0.14;
      out.r = 166 * lum;
      out.g = 174 * lum;
      out.b = 188 * lum;
      out.roughness = Math.min(0.94, 0.78 - rainStain * 0.28 + (fine - 0.5) * 0.1);
    },
    { maxAnisotropy: maxAniso, normalStrength: 2.2, aoDepth: 0.18, track }
  );

  // 8. Stratified wet columnar canyon basalt rock
  const basaltPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const warp = tileableFbm2D(u, v, 3, 6, 2, 401);
      const colWave = Math.sin(u * Math.PI * 10 + warp * 1.8);
      const strata = tileableFbm2D(u, v, 10, 4, 3, 419);
      const micro = tileableFbm2D(u, v, 24, 24, 2, 433);
      const crevice = Math.abs(colWave) < 0.14 ? 0.22 : 0;
      const wetVein = Math.max(0, strata - 0.56) * 2.0;
      const lum = 0.68 + strata * 0.4 + colWave * 0.16 - crevice;

      out.h = 0.5 + colWave * 0.34 + (strata - 0.5) * 0.22 + (micro - 0.5) * 0.1 - crevice;
      out.r = 44 * lum;
      out.g = 56 * lum;
      out.b = 76 * lum;
      out.roughness = Math.max(0.22, 0.68 - wetVein * 0.42 + crevice * 0.5);
    },
    { maxAnisotropy: maxAniso, normalStrength: 4.5, aoDepth: 0.36, track }
  );

  // 9. Anisotropic hairline-brushed gunmetal steel
  const steelPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const streak = tileableFbm2D(u, v, 2, 36, 3, 521);
      const sheenVar = tileableFbm2D(u, v, 6, 6, 2, 541);
      const lum = 0.88 + (streak - 0.5) * 0.18 + (sheenVar - 0.5) * 0.1;

      out.h = 0.5 + (streak - 0.5) * 0.22;
      out.r = 166 * lum;
      out.g = 186 * lum;
      out.b = 208 * lum;
      out.roughness = Math.max(0.14, 0.26 + (streak - 0.5) * 0.14 + (sheenVar - 0.5) * 0.08);
    },
    { maxAnisotropy: maxAniso, normalStrength: 2.0, aoDepth: 0.14, track }
  );

  // 10. Hammered & engraved Imperial gold filigree (Tsuchime hammered finish)
  const goldPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const dimple = Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI * 16) * 0.5 + 0.5;
      const polish = tileableFbm2D(u, v, 6, 6, 3, 607);
      const sh = 0.9 + dimple * 0.14 + (polish - 0.5) * 0.1;

      out.h = 0.45 + dimple * 0.32 + (polish - 0.5) * 0.15;
      out.r = 246 * sh;
      out.g = 196 * sh;
      out.b = 76 * sh;
      out.roughness = Math.max(0.1, 0.18 + (1 - dimple) * 0.12 + (polish - 0.5) * 0.06);
    },
    { maxAnisotropy: maxAniso, normalStrength: 2.4, aoDepth: 0.16, track }
  );

  // 11. Shrine & Palace painted vermilion lacquered timber
  const vermPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const grain = tileableFbm2D(u, v, 14, 3, 3, 653);
      const patina = tileableFbm2D(u, v, 5, 5, 2, 677);
      const sh = 0.84 + (grain - 0.5) * 0.18 - Math.max(0, patina - 0.62) * 0.25;

      out.h = 0.5 + (grain - 0.5) * 0.22;
      out.r = 188 * sh;
      out.g = 46 * sh;
      out.b = 36 * sh;
      out.roughness = Math.max(0.2, 0.32 + (patina - 0.5) * 0.2);
    },
    { maxAnisotropy: maxAniso, normalStrength: 2.1, aoDepth: 0.16, track }
  );

  // 12. Woven midnight indigo Sashiko cloth for Shinobi Prince
  const playerClothPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const wx = Math.sin(u * Math.PI * 32);
      const wy = Math.sin(v * Math.PI * 32);
      const weave = 0.5 + 0.5 * (wx * wy);
      const drape = tileableFbm2D(u, v, 4, 4, 2, 709);
      const sh = 0.8 + weave * 0.22 + (drape - 0.5) * 0.16;

      out.h = 0.4 + weave * 0.38 + (drape - 0.5) * 0.18;
      out.r = 30 * sh;
      out.g = 44 * sh;
      out.b = 72 * sh;
      out.roughness = Math.min(0.92, 0.68 + (1 - weave) * 0.18);
    },
    { maxAnisotropy: maxAniso, normalStrength: 2.8, aoDepth: 0.22, track }
  );

  // 13. Heavy crimson silk brocade cloth (cape & Samurai waist/trim)
  const silkClothPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const twill = 0.5 + 0.5 * Math.sin((u * 24 + v * 24) * Math.PI);
      const cross = 0.5 + 0.5 * Math.sin((u * 24 - v * 24) * Math.PI);
      const weave = twill * 0.65 + cross * 0.35;
      const sh = 0.82 + weave * 0.24;

      out.h = 0.42 + weave * 0.32;
      out.r = 196 * sh;
      out.g = 42 * sh;
      out.b = 38 * sh;
      out.roughness = 0.52 + (1 - weave) * 0.22;
    },
    { maxAnisotropy: maxAniso, normalStrength: 2.4, aoDepth: 0.18, track }
  );

  // 14. Matte Stealth Black Ripstop Ninja Weave (preserves crisp cloth lighting silhouette!)
  const blackClothPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const threadX = Math.abs(Math.sin(u * Math.PI * 24)) > 0.85 ? 1 : 0;
      const threadY = Math.abs(Math.sin(v * Math.PI * 24)) > 0.85 ? 1 : 0;
      const grid = Math.max(threadX, threadY);
      const noise = tileableFbm2D(u, v, 8, 8, 2, 743);
      const base = 11 + grid * 5 + (noise - 0.5) * 4;

      out.h = 0.42 + grid * 0.34 + (noise - 0.5) * 0.16;
      out.r = base;
      out.g = base + 1;
      out.b = base + 4;
      out.roughness = grid > 0 ? 0.62 : 0.84;
    },
    { maxAnisotropy: maxAniso, normalStrength: 3.0, aoDepth: 0.2, track }
  );

  // 15. Lacquered O-Yoroi Samurai Iron Scale Armor (kozane lamellae + laced grooves)
  const samuraiArmorPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const rows = 8;
      const lv = (v * rows) % 1;
      const cols = 12;
      const lu = (u * cols) % 1;
      const isCord = lv < 0.16 || lv > 0.88;
      const bevel = Math.min(lu, 1 - lu) < 0.1 ? 0.25 : 1.0;
      const n = tileableFbm2D(u, v, 10, 10, 2, 787);

      out.h = isCord ? 0.2 : 0.5 + bevel * 0.32 + (n - 0.5) * 0.08;
      out.r = isCord ? 92 : 34 + n * 14;
      out.g = isCord ? 24 : 32 + n * 14;
      out.b = isCord ? 24 : 44 + n * 16;
      out.roughness = isCord ? 0.72 : 0.2 + (1 - bevel) * 0.22;
      out.metalness = isCord ? 0.08 : 0.84;
    },
    { maxAnisotropy: maxAniso, normalStrength: 4.2, includeMetalnessMap: true, aoDepth: 0.32, track }
  );

  // 16. Folded Tamahagane Damascus Steel Katana Blade + Misty Hamon Temper Edge
  const bladePbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const wave = tileableFbm2D(u, v, 3, 14, 3, 829);
      const fold = 0.5 + 0.5 * Math.sin((u * 10 + wave * 6) * Math.PI);
      const hamonEdge = v < 0.32 + Math.sin(u * Math.PI * 10) * 0.04;
      const sh = hamonEdge ? 1.0 : 0.86 + fold * 0.12;

      out.h = 0.5 + (fold - 0.5) * 0.18 + (hamonEdge ? 0.05 : 0);
      out.r = 222 * sh;
      out.g = 236 * sh;
      out.b = 250 * sh;
      out.roughness = hamonEdge ? 0.07 : 0.14 + (1 - fold) * 0.09;
    },
    { maxAnisotropy: maxAniso, normalStrength: 1.5, aoDepth: 0.08, track }
  );

  // 17. Imperial Cobalt-Porcelain Ceramic with Subtle Crackle Glaze
  const ceramicPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const cloud = tileableFbm2D(u, v, 6, 6, 3, 881);
      const fine = tileableFbm2D(u, v, 20, 20, 2, 907);
      const crackle = Math.abs(fine - 0.5) < 0.025 ? 0.18 : 0;
      const sh = 0.86 + cloud * 0.28 - crackle * 0.25;

      out.h = 0.58 + (cloud - 0.5) * 0.08 - crackle;
      out.r = 38 * sh;
      out.g = 76 * sh;
      out.b = 126 * sh;
      out.roughness = crackle > 0 ? 0.45 : 0.12 + (cloud - 0.5) * 0.06;
    },
    { maxAnisotropy: maxAniso, normalStrength: 1.8, aoDepth: 0.15, track }
  );

  // 18. Deep Pine Bark (vertical deeply fissured organic ridges)
  const barkPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const fissure = tileableFbm2D(u, v, 14, 3, 3, 941);
      const plate = Math.sin(u * Math.PI * 16 + fissure * 3.5);
      const isCrack = plate < -0.35;
      const sh = isCrack ? 0.42 : 0.82 + fissure * 0.35;

      out.h = isCrack ? 0.14 : 0.56 + plate * 0.26 + (fissure - 0.5) * 0.2;
      out.r = 46 * sh;
      out.g = 32 * sh;
      out.b = 24 * sh;
      out.roughness = isCrack ? 0.96 : 0.84 - fissure * 0.12;
    },
    { maxAnisotropy: maxAniso, normalStrength: 4.5, aoDepth: 0.38, repeatX: 2, repeatY: 2, track }
  );

  // 19. Moonlit Pine Needles (directional crisp needle tufts)
  const pinePbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const needles = tileableFbm2D(u, v, 24, 10, 3, 977);
      const cluster = tileableFbm2D(u, v, 6, 6, 2, 991);
      const sh = 0.72 + needles * 0.45 + (cluster - 0.5) * 0.25;

      out.h = 0.35 + needles * 0.52;
      out.r = 18 * sh;
      out.g = 48 * sh;
      out.b = 38 * sh;
      out.roughness = 0.74 + (1 - needles) * 0.2;
    },
    { maxAnisotropy: maxAniso, normalStrength: 3.8, aoDepth: 0.3, repeatX: 3, repeatY: 3, track }
  );

  // 20. Wet Riverbank Mossy Turf
  const mossPbr = buildPbrTextureSet(
    128,
    (u, v, _x, _y, out) => {
      const loam = tileableFbm2D(u, v, 8, 8, 3, 1013);
      const tuft = tileableFbm2D(u, v, 22, 22, 2, 1031);
      const sh = 0.76 + loam * 0.36 + (tuft - 0.5) * 0.22;

      out.h = 0.4 + tuft * 0.4 + (loam - 0.5) * 0.22;
      out.r = 24 * sh;
      out.g = 52 * sh;
      out.b = 40 * sh;
      out.roughness = Math.max(0.45, 0.88 - loam * 0.25);
    },
    { maxAnisotropy: maxAniso, normalStrength: 3.2, aoDepth: 0.26, repeatX: 6, repeatY: 6, track }
  );

  // 21. Flowing Canyon River Wave Normal & Roughness Maps
  const waterPbr = buildWaterPbrMaps(
    128,
    maxAniso,
    6,
    3,
    track,
    (u, v) => {
      const a = Math.sin(u * Math.PI * 6 + v * Math.PI * 4) * 0.22;
      const b = Math.cos(u * Math.PI * 10 - v * Math.PI * 6) * 0.14;
      const c = tileableFbm2D(u, v, 8, 8, 3, 503) * 0.56;
      return 0.35 + a + b + c;
    }
  );

  // --- Instantiate Calibrated PBR Material Suite ---
  const concrete = new THREE.MeshStandardMaterial({
    map: concPbr.map,
    normalMap: concPbr.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: concPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
  });

  const industrial = new THREE.MeshStandardMaterial({
    map: indPbr.map,
    normalMap: indPbr.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: indPbr.roughnessMap,
    roughness: 1.0,
    metalnessMap: indPbr.metalnessMap,
    metalness: 1.0,
  });

  const slateTile = new THREE.MeshPhysicalMaterial({
    map: slatePbr.map,
    normalMap: slatePbr.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: slatePbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.16,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });

  const wood = new THREE.MeshStandardMaterial({
    map: woodPbr.map,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: woodPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
  });

  const lacqueredWood = new THREE.MeshPhysicalMaterial({
    map: lacPbr.map,
    normalMap: lacPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: lacPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
  });

  const ashlarStone = new THREE.MeshStandardMaterial({
    map: stonePbr.map,
    normalMap: stonePbr.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: stonePbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
  });

  const shikkuiPlaster = new THREE.MeshStandardMaterial({
    map: plasterPbr.map,
    normalMap: plasterPbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: plasterPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const basaltRock = new THREE.MeshStandardMaterial({
    map: basaltPbr.map,
    normalMap: basaltPbr.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: basaltPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.1,
  });

  const brushedSteel = new THREE.MeshPhysicalMaterial({
    map: steelPbr.map,
    normalMap: steelPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: steelPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.92,
    anisotropy: isSoftwareGl ? 0 : 0.75,
  });

  const gold = new THREE.MeshPhysicalMaterial({
    map: goldPbr.map,
    normalMap: goldPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: goldPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.96,
    emissive: 0x4c3004,
    emissiveIntensity: 0.22,
  });

  const vermilion = new THREE.MeshPhysicalMaterial({
    map: vermPbr.map,
    normalMap: vermPbr.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: vermPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    clearcoat: 0.75,
    clearcoatRoughness: 0.2,
  });

  const playerSuit = new THREE.MeshPhysicalMaterial({
    map: playerClothPbr.map,
    normalMap: playerClothPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: playerClothPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
    sheen: 0.4,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0x5274a8),
  });

  const playerCape = new THREE.MeshPhysicalMaterial({
    map: silkClothPbr.map,
    normalMap: silkClothPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: silkClothPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    sheen: 0.65,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xff7260),
    side: THREE.DoubleSide,
  });

  const enemySuit = new THREE.MeshPhysicalMaterial({
    map: blackClothPbr.map,
    normalMap: blackClothPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: blackClothPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    sheen: 0.28,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0x3a4860),
  });

  const enemyScarf = new THREE.MeshPhysicalMaterial({
    map: blackClothPbr.map,
    normalMap: blackClothPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: blackClothPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    sheen: 0.3,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0x38445c),
    side: THREE.DoubleSide,
  });

  const samuraiArmor = new THREE.MeshPhysicalMaterial({
    map: samuraiArmorPbr.map,
    normalMap: samuraiArmorPbr.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: samuraiArmorPbr.roughnessMap,
    roughness: 1.0,
    metalnessMap: samuraiArmorPbr.metalnessMap,
    metalness: 1.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });

  const samuraiCrimson = new THREE.MeshPhysicalMaterial({
    map: silkClothPbr.map,
    normalMap: silkClothPbr.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: silkClothPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.12,
    sheen: 0.55,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xeb6452),
    side: THREE.DoubleSide,
  });

  const skin = new THREE.MeshStandardMaterial({
    color: 0xd8a888,
    roughness: 0.56,
    metalness: 0.02,
  });

  const hair = new THREE.MeshStandardMaterial({
    color: 0x121319,
    roughness: 0.48,
    metalness: 0.1,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xaad8ff,
    roughness: 0.06,
    metalness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.34,
    ior: 1.52,
    clearcoat: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x134a68,
    normalMap: waterPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: waterPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.48,
    ior: 1.333,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: 0x0a2538,
    emissiveIntensity: 0.48,
  });

  const blade = new THREE.MeshPhysicalMaterial({
    map: bladePbr.map,
    normalMap: bladePbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: bladePbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.98,
    anisotropy: isSoftwareGl ? 0 : 0.8,
    emissive: 0x6ca8dc,
    emissiveIntensity: 0.2,
  });

  const windowGlowAmber = new THREE.MeshBasicMaterial({ color: 0xf7b95b });
  const windowGlowVermilion = new THREE.MeshBasicMaterial({ color: 0xe65f40 });
  const windowDark = new THREE.MeshStandardMaterial({ color: 0x182436, roughness: 0.2, metalness: 0.45 });
  const lanternAmber = new THREE.MeshBasicMaterial({ color: 0xffc66e });
  const lanternVermilion = new THREE.MeshBasicMaterial({ color: 0xff6e4a });

  const ruby = new THREE.MeshPhysicalMaterial({
    color: 0xf0382e,
    roughness: 0.08,
    metalness: 0.15,
    ior: 1.77,
    clearcoat: 1.0,
    emissive: 0xb01414,
    emissiveIntensity: 0.85,
  });

  const sapphire = new THREE.MeshPhysicalMaterial({
    color: 0x52c2ff,
    roughness: 0.08,
    metalness: 0.15,
    ior: 1.77,
    clearcoat: 1.0,
    emissive: 0x0e68b0,
    emissiveIntensity: 0.85,
  });

  const ceramic = new THREE.MeshPhysicalMaterial({
    map: ceramicPbr.map,
    normalMap: ceramicPbr.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: ceramicPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const puddle = new THREE.MeshStandardMaterial({
    color: 0x6ea0cc,
    roughness: 0.04,
    metalness: 0.88,
    transparent: true,
    opacity: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    depthWrite: false,
  });

  const cable = new THREE.MeshStandardMaterial({
    color: 0x111824,
    roughness: 0.52,
    metalness: 0.48,
  });

  const mossGrass = new THREE.MeshStandardMaterial({
    map: mossPbr.map,
    normalMap: mossPbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: mossPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
  });

  const pineNeedle = new THREE.MeshStandardMaterial({
    map: pinePbr.map,
    normalMap: pinePbr.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: pinePbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
  });

  const bark = new THREE.MeshStandardMaterial({
    map: barkPbr.map,
    normalMap: barkPbr.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: barkPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });

  const allMats: THREE.Material[] = [
    concrete,
    industrial,
    slateTile,
    wood,
    lacqueredWood,
    ashlarStone,
    shikkuiPlaster,
    basaltRock,
    brushedSteel,
    gold,
    vermilion,
    playerSuit,
    playerCape,
    enemySuit,
    enemyScarf,
    samuraiArmor,
    samuraiCrimson,
    skin,
    hair,
    glass,
    water,
    blade,
    windowGlowAmber,
    windowGlowVermilion,
    windowDark,
    lanternAmber,
    lanternVermilion,
    ruby,
    sapphire,
    ceramic,
    puddle,
    cable,
    mossGrass,
    pineNeedle,
    bark,
  ];

  return {
    concrete,
    industrial,
    slateTile,
    wood,
    lacqueredWood,
    ashlarStone,
    shikkuiPlaster,
    basaltRock,
    brushedSteel,
    gold,
    vermilion,
    playerSuit,
    playerCape,
    enemySuit,
    enemyScarf,
    samuraiArmor,
    samuraiCrimson,
    skin,
    hair,
    glass,
    water,
    blade,
    windowGlowAmber,
    windowGlowVermilion,
    windowDark,
    lanternAmber,
    lanternVermilion,
    ruby,
    sapphire,
    ceramic,
    puddle,
    cable,
    mossGrass,
    pineNeedle,
    bark,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMats.forEach((m) => m.dispose());
    },
  };
}
