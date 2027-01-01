import * as THREE from 'three';
import {
  applyBoxProjectionUv,
  createCurvedPagodaRoofGeo,
  createWorldUvBoxGeo,
  createWorldUvCylinderGeo,
  getSharedToroPostGeo,
  getSharedToroRoofGeo,
} from './hiPolyGeo';
import type { Materials3D } from './materials3d';
import type { RenderScene } from './renderer';
import type { Platform } from './types';

/**
 * Extra world dressing for Kage Pursuit.
 *
 * Everything here is purely decorative (no gameplay colliders) and is kept OUT of the combat ribbon
 * (|z| < ~1.6) so it can never hide or block the player, enemies, pickups or destructibles.
 * Every object is anchored to real level data (platform tops, water lines, street level) and every
 * textured mesh uses world-space UV mapping so texel density is constant regardless of object size.
 */

const SCALE = 0.025;
const BASE_Y_PX = 470;
const STREET_Y = (BASE_Y_PX - (BASE_Y_PX + 240)) * SCALE; // alley pavement top (-6)
const VALLEY_Y = -26; // valley floor plane used by the background environment
const toWX = (x: number): number => x * SCALE;
const toWY = (y: number): number => (BASE_Y_PX - y) * SCALE;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Placement {
  x: number;
  y: number;
  z: number;
  ry?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const _dummy = new THREE.Object3D();

function emitInstanced(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  list: Placement[],
  receiveShadow = false
): void {
  if (list.length === 0) {
    geo.dispose();
    return;
  }
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  inst.receiveShadow = receiveShadow;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    _dummy.position.set(it.x, it.y, it.z);
    _dummy.rotation.set(0, it.ry ?? 0, 0);
    _dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    _dummy.updateMatrix();
    inst.setMatrixAt(i, _dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  group.add(inst);
}

/** Organic craggy basalt spire with box-projected UVs (no texture smearing on steep faces) */
function createCragGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lump = 1.0 + 0.22 * Math.sin(x * 4.1 + y * 2.3) + 0.16 * Math.cos(z * 3.7 - y * 1.9);
    // Taller than wide, flattened base so spires sit firmly on the riverbed
    const yy = y < -0.55 ? -0.55 : y;
    pos.setXYZ(i, x * lump * 0.95, yy * lump * 1.7, z * lump * 0.95);
  }
  geo.computeVertexNormals();
  return applyBoxProjectionUv(geo, 0.7);
}

/** Japanese stone lantern (ishidoro) built from the shared lathe profiles; origin on the ground */
function addStoneLantern(group: THREE.Group, mats: Materials3D, x: number, y: number, z: number, k: number): void {
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(createWorldUvBoxGeo(0.72 * k, 0.16 * k, 0.72 * k, 0.6), mats.ashlarStone);
  plinth.position.y = 0.08 * k;
  plinth.receiveShadow = true;
  g.add(plinth);

  const post = new THREE.Mesh(getSharedToroPostGeo(), mats.ashlarStone);
  post.position.y = 0.16 * k;
  post.scale.setScalar(k);
  g.add(post);

  // Glowing paper-lit firebox sitting on the post cap
  const fireY = 0.16 * k + 0.88 * k;
  const fire = new THREE.Mesh(new THREE.BoxGeometry(0.3 * k, 0.3 * k, 0.3 * k), mats.lanternAmber);
  fire.position.y = fireY + 0.15 * k;
  g.add(fire);

  const cap = new THREE.Mesh(createWorldUvBoxGeo(0.46 * k, 0.07 * k, 0.46 * k, 0.6), mats.ashlarStone);
  cap.position.y = fireY + 0.3 * k + 0.035 * k;
  g.add(cap);

  const roof = new THREE.Mesh(getSharedToroRoofGeo(), mats.ashlarStone);
  roof.position.y = fireY + 0.3 * k + 0.07 * k;
  roof.scale.setScalar(k * 1.25);
  g.add(roof);

  g.position.set(x, y, z);
  group.add(g);
}

function addBarrel(group: THREE.Group, mats: Materials3D, x: number, y: number, z: number, h: number): void {
  const r = 0.3;
  const body = new THREE.Mesh(createWorldUvCylinderGeo(r * 0.94, r * 0.94, h, 14, 0.7), mats.wood);
  body.position.set(x, y + h * 0.5, z);
  body.receiveShadow = true;
  group.add(body);
  for (const fy of [0.22, 0.78]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.955, 0.018, 6, 18), mats.brushedSteel);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(x, y + h * fy, z);
    group.add(hoop);
  }
  const lid = new THREE.Mesh(createWorldUvCylinderGeo(r * 0.9, r * 0.9, 0.04, 14, 0.7), mats.lacqueredWood);
  lid.position.set(x, y + h + 0.02, z);
  group.add(lid);
}

function addCrate(
  group: THREE.Group,
  mats: Materials3D,
  x: number,
  y: number,
  z: number,
  size: number,
  ry: number
): void {
  const crate = new THREE.Mesh(createWorldUvBoxGeo(size, size, size, 0.8), mats.wood);
  crate.position.set(x, y + size * 0.5, z);
  crate.rotation.y = ry;
  crate.receiveShadow = true;
  group.add(crate);
  // Iron-strapped lid band
  const strap = new THREE.Mesh(createWorldUvBoxGeo(size + 0.02, 0.05, size + 0.02, 0.8), mats.brushedSteel);
  strap.position.set(x, y + size * 0.82, z);
  strap.rotation.y = ry;
  group.add(strap);
}

function addLaundryRack(
  group: THREE.Group,
  mats: Materials3D,
  x: number,
  y: number,
  z: number,
  width: number,
  rand: () => number
): void {
  const poleH = 2.0;
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(createWorldUvCylinderGeo(0.04, 0.045, poleH, 8, 0.8), mats.wood);
    pole.position.set(x + side * width * 0.5, y + poleH * 0.5, z);
    group.add(pole);
  }
  const bar = new THREE.Mesh(createWorldUvCylinderGeo(0.028, 0.028, width + 0.16, 8, 0.8), mats.wood);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(x, y + poleH - 0.06, z);
  group.add(bar);

  // Drying cloth panels hanging from the bar (thin slabs so they read from every camera angle)
  const cloths = [mats.shikkuiPlaster, mats.samuraiCrimson, mats.enemyScarf, mats.shikkuiPlaster];
  const count = Math.max(2, Math.floor(width / 0.6));
  for (let i = 0; i < count; i++) {
    const cw = 0.34 + rand() * 0.14;
    const ch = 0.6 + rand() * 0.34;
    const cloth = new THREE.Mesh(
      createWorldUvBoxGeo(cw, ch, 0.015, 1.2),
      cloths[Math.floor(rand() * cloths.length)]
    );
    const cx = x - width * 0.5 + 0.3 + ((i + 0.5) / count) * (width - 0.6);
    cloth.position.set(cx, y + poleH - 0.09 - ch * 0.5, z);
    cloth.rotation.z = (rand() - 0.5) * 0.06;
    group.add(cloth);
  }
}

function addVentStack(group: THREE.Group, mats: Materials3D, x: number, y: number, z: number, h: number): void {
  const base = new THREE.Mesh(createWorldUvBoxGeo(0.44, 0.16, 0.44, 0.7), mats.concrete);
  base.position.set(x, y + 0.08, z);
  base.receiveShadow = true;
  group.add(base);
  const pipe = new THREE.Mesh(createWorldUvCylinderGeo(0.1, 0.11, h, 10, 0.7), mats.brushedSteel);
  pipe.position.set(x, y + 0.16 + h * 0.5, z);
  group.add(pipe);
  const hood = new THREE.Mesh(createWorldUvCylinderGeo(0.19, 0.12, 0.14, 10, 0.7), mats.industrial);
  hood.position.set(x, y + 0.16 + h + 0.07, z);
  group.add(hood);
}

/** Small rooftop service hut (stairwell shed) with lit window, door and slate cap */
function addRoofHut(group: THREE.Group, mats: Materials3D, x: number, y: number, z: number): void {
  const w = 2.3;
  const h = 2.0;
  const d = 1.5;
  const body = new THREE.Mesh(createWorldUvBoxGeo(w, h, d, 0.5), mats.shikkuiPlaster);
  body.position.set(x, y + h * 0.5, z);
  body.receiveShadow = true;
  group.add(body);

  const roof = new THREE.Mesh(createWorldUvBoxGeo(w + 0.4, 0.14, d + 0.4, 0.6), mats.slateTile);
  roof.position.set(x, y + h + 0.07, z);
  group.add(roof);

  const frontZ = z + d * 0.5;
  const door = new THREE.Mesh(createWorldUvBoxGeo(0.72, 1.5, 0.06, 0.8), mats.lacqueredWood);
  door.position.set(x - 0.45, y + 0.75, frontZ + 0.03);
  group.add(door);

  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.5), mats.windowGlowAmber);
  win.position.set(x + 0.55, y + 1.2, frontZ + 0.012);
  group.add(win);
  const sill = new THREE.Mesh(createWorldUvBoxGeo(0.62, 0.06, 0.1, 0.8), mats.lacqueredWood);
  sill.position.set(x + 0.55, y + 0.92, frontZ + 0.05);
  group.add(sill);
}

function isBlocked(wx: number, halfW: number, p: Platform, s: RenderScene): boolean {
  for (const prop of p.props) {
    if (Math.abs(wx - toWX(p.x + prop.rx)) < halfW + prop.w * SCALE * 0.5 + 0.4) return true;
  }
  for (const l of p.lanterns) {
    if (Math.abs(wx - toWX(l.x)) < halfW + 0.7) return true;
  }
  for (const v of p.vents) {
    if (Math.abs(wx - toWX(v.x)) < halfW + 0.9) return true;
  }
  for (const lad of s.ladders) {
    if (Math.abs(wx - toWX(lad.x)) < halfW + 1.0) return true;
  }
  return false;
}

/** Back parapet, pipe run and deterministic rooftop clutter for the Act I city rooftops */
function dressRooftop(
  group: THREE.Group,
  mats: Materials3D,
  p: Platform,
  s: RenderScene,
  rand: () => number,
  lite: boolean
): void {
  const pw = p.w * SCALE;
  const x1 = toWX(p.x);
  const x2 = toWX(p.x + p.w);
  const cx = (x1 + x2) * 0.5;
  const top = toWY(p.y);
  const depth = 8.5; // mirrors buildPlatformMesh for solid rooftops
  const backZ = -depth * 0.5;

  // Low back parapet wall with stone coping closes the rear edge of the roof
  const parapet = new THREE.Mesh(createWorldUvBoxGeo(pw - 0.3, 0.55, 0.24, 0.6), mats.concrete);
  parapet.position.set(cx, top + 0.275, backZ + 0.2);
  parapet.receiveShadow = true;
  group.add(parapet);
  const coping = new THREE.Mesh(createWorldUvBoxGeo(pw - 0.1, 0.07, 0.36, 0.6), mats.ashlarStone);
  coping.position.set(cx, top + 0.585, backZ + 0.2);
  group.add(coping);

  // Industrial roofs get a steel conduit run bracketed to the parapet
  if (p.style === 'industrial') {
    const pipeLen = pw - 1.6;
    const pipe = new THREE.Mesh(createWorldUvCylinderGeo(0.07, 0.07, pipeLen, 10, 0.8), mats.brushedSteel);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(cx, top + 0.95, backZ + 0.4);
    group.add(pipe);
    const brackets = Math.max(2, Math.floor(pipeLen / 3));
    for (let i = 0; i <= brackets; i++) {
      const bx = cx - pipeLen * 0.5 + (i / brackets) * pipeLen;
      const bracket = new THREE.Mesh(createWorldUvBoxGeo(0.07, 0.42, 0.16, 0.8), mats.brushedSteel);
      bracket.position.set(bx, top + 0.76, backZ + 0.36);
      group.add(bracket);
    }
  }

  // One service hut per roof, in a free spot
  for (let attempt = 0; attempt < 14; attempt++) {
    const hx = x1 + 2.0 + rand() * Math.max(0.1, pw - 4.0);
    if (!isBlocked(hx, 1.5, p, s)) {
      addRoofHut(group, mats, hx, top, -2.95);
      break;
    }
  }

  // Scattered clutter cycling through barrels / crates / laundry / vent stacks
  const slots = Math.max(2, Math.floor(pw / (lite ? 7 : 4.6)));
  for (let i = 0; i < slots; i++) {
    let placed = false;
    for (let attempt = 0; attempt < 10 && !placed; attempt++) {
      const wx = x1 + 1.3 + rand() * Math.max(0.1, pw - 2.6);
      if (isBlocked(wx, 0.9, p, s)) continue;
      const wz = -2.9 - rand() * 0.3;
      placed = true;
      switch (i % 4) {
        case 0: {
          addBarrel(group, mats, wx, top, wz, 0.78);
          addBarrel(group, mats, wx + 0.62, top, wz - 0.1, 0.7);
          if (!lite) addBarrel(group, mats, wx + 0.3, top, wz - 0.45, 0.74);
          break;
        }
        case 1: {
          addCrate(group, mats, wx, top, wz, 0.72, rand() * 0.6 - 0.3);
          addCrate(group, mats, wx + 0.78, top, wz, 0.58, rand() * 0.6 - 0.3);
          addCrate(group, mats, wx + 0.36, top + 0.72, wz - 0.04, 0.5, rand() * 0.8 - 0.4);
          break;
        }
        case 2: {
          addLaundryRack(group, mats, wx, top, wz, 2.2, rand);
          break;
        }
        default: {
          addVentStack(group, mats, wx, top, wz, 1.3 + rand() * 0.9);
          break;
        }
      }
    }
  }
}

interface TownBuckets {
  roofs: Placement[];
  winAmber: Placement[];
  winVerm: Placement[];
  winDark: Placement[];
  lanternAmber: Placement[];
  lanternVerm: Placement[];
  doors: Placement[];
}

interface RowOptions {
  xStart: number;
  xEnd: number;
  frontZ: number;
  depth: number;
  minTop: number;
  maxTop: number;
  minW: number;
  maxW: number;
  litChance: number;
  shopfronts: boolean;
}

/** A continuous row of machiya-style townhouses standing on the valley floor / alley pavement */
function addTownhouseRow(
  group: THREE.Group,
  mats: Materials3D,
  rand: () => number,
  o: RowOptions,
  b: TownBuckets
): void {
  const bodyMats = [mats.shikkuiPlaster, mats.concrete, mats.lacqueredWood, mats.shikkuiPlaster];
  let x = o.xStart;
  while (x < o.xEnd) {
    const w = Math.min(o.minW + rand() * (o.maxW - o.minW), o.xEnd - x);
    if (w < 2.2) break;
    const cx = x + w * 0.5;
    const top = o.minTop + rand() * (o.maxTop - o.minTop);
    const bodyH = top - VALLEY_Y;
    const zc = o.frontZ - o.depth * 0.5;
    const bodyMat = bodyMats[Math.floor(rand() * bodyMats.length)];

    const body = new THREE.Mesh(createWorldUvBoxGeo(w, bodyH, o.depth, 0.4), bodyMat);
    body.position.set(cx, VALLEY_Y + bodyH * 0.5, zc);
    body.receiveShadow = true;
    group.add(body);

    // Swept slate roof (instanced) over the body
    b.roofs.push({
      x: cx,
      y: top - 0.02,
      z: zc,
      sx: (w * 1.1) / 4.6,
      sy: 0.8 + rand() * 0.8,
      sz: (o.depth + 0.9) / 4.8,
    });

    const zf = o.frontZ + 0.02;
    const cols = Math.max(1, Math.floor((w - 0.8) / 1.3));
    const colStep = (w - 0.8) / cols;
    const firstRowY = STREET_Y + 2.7;
    for (let y = firstRowY; y < top - 1.2; y += 2.5) {
      for (let c = 0; c < cols; c++) {
        const wx = x + 0.4 + (c + 0.5) * colStep;
        const roll = rand();
        if (roll < o.litChance) {
          (rand() < 0.26 ? b.winVerm : b.winAmber).push({ x: wx, y, z: zf });
        } else {
          b.winDark.push({ x: wx, y, z: zf });
        }
      }
    }

    if (o.shopfronts) {
      // Street-level door with a glowing paper lantern beside it
      const doorX = cx + (rand() - 0.5) * w * 0.35;
      b.doors.push({ x: doorX, y: STREET_Y + 1.05, z: zf + 0.02 });
      (rand() < 0.5 ? b.lanternAmber : b.lanternVerm).push({
        x: doorX + 0.78,
        y: STREET_Y + 2.3,
        z: zf + 0.24,
      });

      // Timber balcony with lattice rail across the first upper floor
      if (rand() < 0.65 && top > STREET_Y + 5.5) {
        const balY = STREET_Y + 2.7 - 0.72;
        const bw = w * 0.86;
        const deck = new THREE.Mesh(createWorldUvBoxGeo(bw, 0.1, 0.8, 0.8), mats.wood);
        deck.position.set(cx, balY, zf + 0.4);
        group.add(deck);
        const rail = new THREE.Mesh(createWorldUvBoxGeo(bw, 0.5, 0.04, 0.8), mats.lacqueredWood);
        rail.position.set(cx, balY + 0.3, zf + 0.78);
        group.add(rail);
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(createWorldUvCylinderGeo(0.04, 0.04, 0.55, 8, 0.8), mats.lacqueredWood);
          post.position.set(cx + side * (bw * 0.5 - 0.04), balY + 0.33, zf + 0.78);
          group.add(post);
        }
      }
    }

    x += w + 0.25;
  }
}

/**
 * Populates rich, deterministic, gameplay-safe world dressing: background townhouse districts, rooftop
 * clutter and parapets, stone lantern avenues, hanging gorge ivy, floating river debris, craggy canyon
 * spires, torii in the escape river, palace armour stands & lanterns and a moored skiff.
 */
export function populateWorldDetails(
  worldGroup: THREE.Group,
  s: RenderScene,
  mats: Materials3D,
  isSoftwareGl: boolean
): void {
  const rand = mulberry32(7331 + s.platforms.length * 53 + Math.round(s.arenaRight));
  const lite = isSoftwareGl;

  // ---------------------------------------------------------------------------------------------
  // 1. ACT I — background townhouse districts (two rows give the city real depth)
  // ---------------------------------------------------------------------------------------------
  const town: TownBuckets = {
    roofs: [],
    winAmber: [],
    winVerm: [],
    winDark: [],
    lanternAmber: [],
    lanternVerm: [],
    doors: [],
  };

  addTownhouseRow(
    worldGroup,
    mats,
    rand,
    {
      xStart: -10,
      xEnd: 45.5,
      frontZ: -9.5,
      depth: 4.4,
      minTop: 3.5,
      maxTop: 9,
      minW: 3.6,
      maxW: 5.4,
      litChance: 0.42,
      shopfronts: true,
    },
    town
  );
  if (!lite) {
    addTownhouseRow(
      worldGroup,
      mats,
      rand,
      {
        xStart: -9,
        xEnd: 45.5,
        frontZ: -15.2,
        depth: 5,
        minTop: 7,
        maxTop: 15,
        minW: 4.4,
        maxW: 6.6,
        litChance: 0.3,
        shopfronts: false,
      },
      town
    );
  }

  const roofGeo = createCurvedPagodaRoofGeo(4.6, 4.8, 1.5);
  emitInstanced(worldGroup, roofGeo, mats.slateTile, town.roofs, false);
  emitInstanced(worldGroup, new THREE.PlaneGeometry(0.62, 0.95), mats.windowGlowAmber, town.winAmber);
  emitInstanced(worldGroup, new THREE.PlaneGeometry(0.62, 0.95), mats.windowGlowVermilion, town.winVerm);
  emitInstanced(worldGroup, new THREE.PlaneGeometry(0.62, 0.95), mats.windowDark, town.winDark);
  emitInstanced(worldGroup, createWorldUvBoxGeo(0.95, 2.1, 0.1, 0.8), mats.lacqueredWood, town.doors, true);
  const lanternGeo = new THREE.SphereGeometry(0.17, 10, 8);
  emitInstanced(
    worldGroup,
    lanternGeo,
    mats.lanternAmber,
    town.lanternAmber.map((l) => ({ ...l, sy: 1.3 }))
  );
  emitInstanced(
    worldGroup,
    lanternGeo.clone(),
    mats.lanternVermilion,
    town.lanternVerm.map((l) => ({ ...l, sy: 1.3 }))
  );

  // Stone-lantern avenue along the alley between the rooftops and the townhouse row
  for (let lx = -7; lx < 45; lx += 6.4) {
    addStoneLantern(worldGroup, mats, lx, STREET_Y, -7.3, 1.05);
  }

  // ---------------------------------------------------------------------------------------------
  // 2. ACT I — rooftop parapets, conduit and clutter on the solid city rooftops
  // ---------------------------------------------------------------------------------------------
  for (const p of s.platforms) {
    if (p.isOneWay || p.isBrokenSpan || p.isPalace) continue;
    if (p.style !== 'concrete' && p.style !== 'industrial' && p.style !== 'slate_pagoda') continue;
    dressRooftop(worldGroup, mats, p, s, rand, lite);
  }

  // ---------------------------------------------------------------------------------------------
  // 3. ACT II — Broken Bridge: ivy curtains on the bridge faces, floating debris, canyon spires
  // ---------------------------------------------------------------------------------------------
  if (s.gorgeRiver) {
    const gx1 = toWX(s.gorgeRiver.startX);
    const gx2 = toWX(s.gorgeRiver.endX);
    const gwy = toWY(s.gorgeRiver.waterY);

    for (const p of s.platforms) {
      if (!p.isBrokenSpan) continue;
      const pw = p.w * SCALE;
      const px = toWX(p.x + p.w * 0.5);
      const top = toWY(p.y);
      const faceZ = 4.4 * 0.5 + 0.08 + 0.03; // front face of the extruded arch (depth 4.4 + 0.08 bevel)
      const hw = pw * 0.5;
      const vineCount = lite ? 3 : 6;
      for (let i = 0; i < vineCount; i++) {
        // Only hang ivy over the solid abutment ends of the arch (outside the vaulted opening)
        const side = i % 2 === 0 ? -1 : 1;
        const vx = px + side * hw * (0.78 + rand() * 0.16);
        const len = 0.7 + rand() * 1.2;
        const vine = new THREE.Mesh(createWorldUvBoxGeo(0.14 + rand() * 0.08, len, 0.04, 1.2), mats.mossGrass);
        vine.position.set(vx, top - 0.35 - len * 0.5, faceZ);
        vine.rotation.z = (rand() - 0.5) * 0.08;
        worldGroup.add(vine);
      }
    }

    // Broken planks & a drifting barrel on the gorge river (well outside the swim lane)
    const plankGeo = createWorldUvBoxGeo(1.4, 0.06, 0.22, 1.0);
    const planks: Placement[] = [];
    const floatCount = lite ? 5 : 10;
    for (let i = 0; i < floatCount; i++) {
      const fx = gx1 + 2 + rand() * (gx2 - gx1 - 4);
      const fz = (rand() < 0.5 ? -1 : 1) * (1.8 + rand() * 4.2);
      planks.push({ x: fx, y: gwy + 0.02, z: fz, ry: rand() * Math.PI, sx: 0.7 + rand() * 0.7 });
    }
    emitInstanced(worldGroup, plankGeo, mats.wood, planks, true);

    for (let i = 0; i < 2; i++) {
      const bx = gx1 + 8 + rand() * (gx2 - gx1 - 16);
      const bz = (i === 0 ? -1 : 1) * (2.2 + rand() * 2.5);
      const barrel = new THREE.Mesh(createWorldUvCylinderGeo(0.28, 0.28, 0.74, 12, 0.7), mats.wood);
      barrel.rotation.z = Math.PI / 2;
      barrel.rotation.y = rand() * Math.PI;
      barrel.position.set(bx, gwy + 0.12, bz);
      worldGroup.add(barrel);
    }

    // Craggy canyon spires against the rear gorge face (rear wall front face sits at z = -23)
    if (!lite) {
      const crags: Placement[] = [];
      const cragCount = 11;
      for (let i = 0; i < cragCount; i++) {
        const sc = 1.7 + rand() * 1.9;
        crags.push({
          x: gx1 + 1.5 + (i / (cragCount - 1)) * (gx2 - gx1 - 3) + (rand() - 0.5) * 1.6,
          y: gwy - 2.6,
          z: -21.4 - rand() * 1.2,
          ry: rand() * Math.PI * 2,
          sx: sc,
          sy: sc * (0.85 + rand() * 0.6),
          sz: sc,
        });
      }
      emitInstanced(worldGroup, createCragGeo(), mats.basaltRock, crags, true);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // 4. ACT III — palace courtyard: stone lanterns between the colonnade pillars + armour stands
  // ---------------------------------------------------------------------------------------------
  {
    const fy = toWY(s.arenaFloorY);
    const pillarCount = 6;
    const step = (s.arenaRight - s.arenaLeft - 110) / (pillarCount - 1);
    for (let i = 0; i < pillarCount - 1; i++) {
      const mid = toWX(s.arenaLeft + 55 + i * step + step * 0.5);
      if (i % 2 === 0) {
        addStoneLantern(worldGroup, mats, mid, fy, -2.3, 1.0);
      } else {
        // Samurai armour display (yoroi stand) — helmet, cuirass and crest on a lacquered stand
        const g = new THREE.Group();
        const foot = new THREE.Mesh(createWorldUvBoxGeo(0.7, 0.1, 0.5, 0.8), mats.lacqueredWood);
        foot.position.y = 0.05;
        g.add(foot);
        const stand = new THREE.Mesh(createWorldUvCylinderGeo(0.035, 0.04, 1.3, 8, 0.8), mats.wood);
        stand.position.y = 0.75;
        g.add(stand);
        const arms = new THREE.Mesh(createWorldUvBoxGeo(0.95, 0.07, 0.07, 0.8), mats.wood);
        arms.position.y = 1.18;
        g.add(arms);
        const cuirass = new THREE.Mesh(createWorldUvBoxGeo(0.52, 0.62, 0.3, 0.8), mats.samuraiArmor);
        cuirass.position.y = 0.92;
        g.add(cuirass);
        const sash = new THREE.Mesh(createWorldUvBoxGeo(0.54, 0.09, 0.32, 0.8), mats.samuraiCrimson);
        sash.position.y = 0.74;
        g.add(sash);
        for (const side of [-1, 1]) {
          const sode = new THREE.Mesh(createWorldUvBoxGeo(0.26, 0.34, 0.08, 0.8), mats.samuraiCrimson);
          sode.position.set(side * 0.5, 1.1, 0);
          g.add(sode);
        }
        const helm = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
          mats.samuraiArmor
        );
        helm.position.y = 1.36;
        g.add(helm);
        for (const side of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.36, 8), mats.gold);
          horn.position.set(side * 0.13, 1.66, 0.04);
          horn.rotation.z = -side * 0.5;
          g.add(horn);
        }
        g.position.set(mid, fy, -2.1);
        worldGroup.add(g);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // 5. ACT IV — palace cliff roof lanterns
  // ---------------------------------------------------------------------------------------------
  for (const p of s.platforms) {
    if (!p.isPalace || p.style !== 'slate_pagoda') continue;
    const top = toWY(p.y);
    for (const rx of [70, 230]) {
      addStoneLantern(worldGroup, mats, toWX(p.x + rx), top, -3.2, 1.0);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // 6. ESCAPE RIVER — spires, drifting torii, moored skiff
  // ---------------------------------------------------------------------------------------------
  {
    const rx1 = toWX(s.river.startX);
    const rx2 = toWX(s.river.endX);
    const wy = toWY(s.river.waterY);

    if (!lite) {
      const crags: Placement[] = [];
      for (let i = 0; i < 10; i++) {
        const sc = 2.0 + rand() * 2.4;
        crags.push({
          x: rx1 + 3 + (i / 9) * (rx2 - rx1 - 14) + (rand() - 0.5) * 1.6,
          y: wy - 2.6,
          z: -20 - rand() * 6,
          ry: rand() * Math.PI * 2,
          sx: sc,
          sy: sc * (0.9 + rand() * 0.6),
          sz: sc,
        });
      }
      emitInstanced(worldGroup, createCragGeo(), mats.basaltRock, crags, true);
    }

    // Two vermilion torii wading in the river behind the swim lane (posts rest on the riverbed)
    const gates = [
      { x: rx1 + (rx2 - rx1) * 0.38, z: -6.2, span: 5.2 },
      { x: rx1 + (rx2 - rx1) * 0.66, z: -10.5, span: 6.4 },
    ];
    for (const gt of gates) {
      const postH = 5.4;
      const bedY = wy - 2.3;
      const total = wy + postH - bedY;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(createWorldUvCylinderGeo(0.24, 0.3, total, 16, 0.6), mats.vermilion);
        post.position.set(gt.x + side * gt.span * 0.5, bedY + total * 0.5, gt.z);
        post.castShadow = true;
        worldGroup.add(post);
        const base = new THREE.Mesh(createWorldUvCylinderGeo(0.36, 0.38, 0.5, 16, 0.6), mats.basaltRock);
        base.position.set(gt.x + side * gt.span * 0.5, wy - 0.1, gt.z);
        worldGroup.add(base);
      }
      const nuki = new THREE.Mesh(createWorldUvBoxGeo(gt.span + 0.5, 0.22, 0.3, 0.6), mats.vermilion);
      nuki.position.set(gt.x, wy + postH - 1.1, gt.z);
      worldGroup.add(nuki);
      const kasagi = new THREE.Mesh(createWorldUvBoxGeo(gt.span + 1.6, 0.34, 0.5, 0.6), mats.lacqueredWood);
      kasagi.position.set(gt.x, wy + postH + 0.12, gt.z);
      worldGroup.add(kasagi);
      const shimaki = new THREE.Mesh(createWorldUvBoxGeo(gt.span + 1.3, 0.14, 0.4, 0.6), mats.vermilion);
      shimaki.position.set(gt.x, wy + postH - 0.14, gt.z);
      worldGroup.add(shimaki);
      const plaque = new THREE.Mesh(createWorldUvBoxGeo(0.5, 0.7, 0.1, 0.8), mats.gold);
      plaque.position.set(gt.x, wy + postH - 0.7, gt.z + 0.1);
      worldGroup.add(plaque);
    }

    // Moored wooden skiff floating at the waterline, with a small lantern pole
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(createWorldUvBoxGeo(3.4, 0.22, 1.05, 0.9), mats.wood);
    hull.position.y = 0.0;
    boat.add(hull);
    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(createWorldUvBoxGeo(3.4, 0.3, 0.07, 0.9), mats.lacqueredWood);
      side.position.set(0, 0.22, sz * 0.5);
      boat.add(side);
    }
    for (const sx of [-1, 1]) {
      const prow = new THREE.Mesh(createWorldUvBoxGeo(0.7, 0.2, 0.9, 0.9), mats.wood);
      prow.position.set(sx * 1.9, 0.1, 0);
      prow.rotation.z = sx * 0.38;
      boat.add(prow);
    }
    const pole = new THREE.Mesh(createWorldUvCylinderGeo(0.03, 0.035, 1.5, 8, 0.8), mats.wood);
    pole.position.set(1.3, 0.85, 0);
    boat.add(pole);
    const bLamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mats.lanternAmber);
    bLamp.position.set(1.3, 1.65, 0);
    bLamp.scale.y = 1.25;
    boat.add(bLamp);
    boat.position.set(rx1 + (rx2 - rx1) * 0.2, wy + 0.08, -4.6);
    boat.rotation.y = 0.12;
    worldGroup.add(boat);
  }
}
