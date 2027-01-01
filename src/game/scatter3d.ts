import * as THREE from 'three';
import { applyBoxProjectionUv } from './hiPolyGeo';
import type { Materials3D } from './materials3d';
import type { RenderScene } from './renderer';

const SCALE = 0.025;
const BASE_Y_PX = 470;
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

/** Organic faceted boulder mesh (origin at lower third so rocks sit embedded cleanly) */
function createBoulderGeo(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.5, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lump =
      1.0 +
      0.24 * Math.sin(x * 5.2 + y * 3.7) +
      0.18 * Math.cos(z * 4.9 - y * 2.3);
    pos.setXYZ(i, x * lump * 1.15, (y * lump * 0.72) + 0.14, z * lump);
  }
  geo.computeVertexNormals();
  // Project rock/stone UVs from each face's dominant axis so the texture never smears over lumps
  return applyBoxProjectionUv(geo, 1.4);
}

/** Bamboo culm with one texture wrap around the stalk and isotropic texel density along its length */
function createBambooStalkGeo(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.85, 1.0, 1.0, 7);
  const uv = geo.attributes.uv;
  const index = geo.index;
  if (uv && index && geo.groups.length > 0) {
    const torso = geo.groups[0];
    const seen = new Uint8Array(uv.count);
    for (let i = torso.start; i < torso.start + torso.count; i++) {
      const vi = index.getX(i);
      if (seen[vi]) continue;
      seen[vi] = 1;
      uv.setXY(vi, uv.getX(vi), uv.getY(vi) * 8);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/** Multi-blade clustered reed / grass / fern tuft geometry rooted at y = 0 */
function createGrassTuftGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const bladeCount = 5;

  for (let b = 0; b < bladeCount; b++) {
    const ang = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.25;
    const tilt = 0.24 + (b % 3) * 0.1;
    const h = 0.48 + (b % 3) * 0.14;
    const w = 0.055;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);

    const p0x = cos * 0.03 - sin * w;
    const p0z = sin * 0.03 + cos * w;
    const p1x = cos * 0.03 + sin * w;
    const p1z = sin * 0.03 - cos * w;

    const p2x = cos * (0.03 + tilt) + sin * (w * 0.45);
    const p2z = sin * (0.03 + tilt) - cos * (w * 0.45);
    const p3x = cos * (0.03 + tilt) - sin * (w * 0.45);
    const p3z = sin * (0.03 + tilt) + cos * (w * 0.45);

    const tipX = cos * (0.04 + tilt * 1.85);
    const tipZ = sin * (0.04 + tilt * 1.85);

    // Lower quad (2 triangles) + upper tip triangle
    const addTri = (
      ax: number, ay: number, az: number, au: number, av: number,
      bx: number, by: number, bz: number, bu: number, bv: number,
      cx: number, cy: number, cz: number, cu: number, cv: number
    ) => {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      uvs.push(au, av, bu, bv, cu, cv);
      // Outward slanted normal
      normals.push(cos * 0.4, 0.9, sin * 0.4, cos * 0.4, 0.9, sin * 0.4, cos * 0.4, 0.9, sin * 0.4);
    };

    addTri(p0x, 0, p0z, 0, 0, p1x, 0, p1z, 1, 0, p2x, h * 0.55, p2z, 1, 0.55);
    addTri(p0x, 0, p0z, 0, 0, p2x, h * 0.55, p2z, 1, 0.55, p3x, h * 0.55, p3z, 0, 0.55);
    addTri(p3x, h * 0.55, p3z, 0, 0.55, p2x, h * 0.55, p2z, 1, 0.55, tipX, h, tipZ, 0.5, 1);

    // Reverse face winding so slender blades remain crisp from 360-degree camera angles
    addTri(p1x, 0, p1z, 1, 0, p0x, 0, p0z, 0, 0, p2x, h * 0.55, p2z, 1, 0.55);
    addTri(p2x, h * 0.55, p2z, 1, 0.55, p0x, 0, p0z, 0, 0, p3x, h * 0.55, p3z, 0, 0.55);
    addTri(p2x, h * 0.55, p2z, 1, 0.55, p3x, h * 0.55, p3z, 0, 0.55, tipX, h, tipZ, 0.5, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Gently cupped fallen leaf card resting flat with raised curved tip */
function createLeafClusterGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.14);
  s.quadraticCurveTo(0.1, -0.02, 0.04, 0.14);
  s.lineTo(0, 0.18);
  s.lineTo(-0.04, 0.14);
  s.quadraticCurveTo(-0.1, -0.02, 0, -0.14);
  const geo = new THREE.ShapeGeometry(s, 6);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    pos.setY(i, 0.015 + Math.abs(z) * 0.09);
  }
  geo.computeVertexNormals();
  return geo;
}

interface ScatterInstance {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  r: number;
  g: number;
  b: number;
}

function emitInstancedLayer(
  worldGroup: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: ScatterInstance[],
  castShadow = false
): void {
  if (items.length === 0) {
    geo.dispose();
    return;
  }
  const inst = new THREE.InstancedMesh(geo, mat, items.length);
  inst.castShadow = castShadow;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx, it.ry, it.rz);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    color.setRGB(it.r, it.g, it.b);
    inst.setColorAt(i, color);
  }

  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  worldGroup.add(inst);
}

/**
 * Populates deterministic, gameplay-lane-aware procedural 3D scattering across
 * rooftops, broken stone bridge spans, palace courtyard ledges, gorge beds, and the forest sanctuary shore.
 */
export function populateProceduralScatter(
  worldGroup: THREE.Group,
  s: RenderScene,
  mats: Materials3D,
  isSoftwareGl: boolean
): void {
  const rand = mulberry32(1337 + s.platforms.length * 97 + Math.round(s.arenaRight));

  const boulders: ScatterInstance[] = [];
  const roofStones: ScatterInstance[] = [];
  const grassTufts: ScatterInstance[] = [];
  const fallenLeaves: ScatterInstance[] = [];
  const brokenTiles: ScatterInstance[] = [];
  const shoreBamboo: ScatterInstance[] = [];

  // Keep player lane (|z| < 1.15 on solid rooftops) and interactive props unobstructed
  const isNearProp = (wx: number): boolean => {
    if (Math.abs(wx - toWX(s.crown.x)) < 1.6) return true;
    for (const d of s.destructibles) {
      if (Math.abs(wx - toWX(d.x + d.w * 0.5)) < 1.0) return true;
    }
    for (const l of s.ladders) {
      if (Math.abs(wx - toWX(l.x)) < 1.1) return true;
    }
    return false;
  };

  // 1. Rooftop, bridge, and palace architectural perimeter scattering
  for (const p of s.platforms) {
    if (p.isOneWay) continue;
    const x1 = toWX(p.x) + 0.55;
    const x2 = toWX(p.x + p.w) - 0.55;
    const span = x2 - x1;
    if (span < 1.4) continue;
    const pyTop = toWY(p.y) + (p.style === 'palace_floor' ? 0.045 : 0.0);
    const depth = p.isBrokenSpan ? 4.4 : 8.5;
    const maxZ = depth * 0.44;

    const stoneCount = Math.min(24, Math.floor(span * (p.isBrokenSpan ? 1.4 : 1.15)));
    for (let i = 0; i < stoneCount; i++) {
      const wx = x1 + rand() * span;
      // Place strictly outside the playable z combat ribbon [-1.15, +1.15] (or behind on bridge)
      const backSide = p.isBrokenSpan ? rand() < 0.72 : rand() < 0.65;
      const wz = backSide
        ? -(1.25 + rand() * (maxZ - 1.35))
        : 1.25 + rand() * Math.max(0.2, maxZ - 1.5);

      const roll = rand();
      if (p.style === 'slate_pagoda' && roll < 0.48) {
        const sc = 0.7 + rand() * 0.7;
        brokenTiles.push({
          x: wx,
          y: pyTop + 0.02,
          z: wz,
          rx: (rand() - 0.5) * 0.14,
          ry: rand() * Math.PI * 2,
          rz: (rand() - 0.5) * 0.16,
          sx: sc * (0.8 + rand() * 0.5),
          sy: 0.35 + rand() * 0.2,
          sz: sc * (0.9 + rand() * 0.4),
          r: 0.8 + rand() * 0.3,
          g: 0.82 + rand() * 0.25,
          b: 0.88 + rand() * 0.22,
        });
      } else if (roll < 0.75) {
        const sc = 0.24 + rand() * 0.32;
        roofStones.push({
          x: wx,
          y: pyTop - 0.03,
          z: wz,
          rx: (rand() - 0.5) * 0.3,
          ry: rand() * Math.PI * 2,
          rz: (rand() - 0.5) * 0.3,
          sx: sc * (0.9 + rand() * 0.5),
          sy: sc * (0.55 + rand() * 0.35),
          sz: sc * (0.9 + rand() * 0.5),
          r: 0.75 + rand() * 0.3,
          g: 0.78 + rand() * 0.28,
          b: 0.82 + rand() * 0.26,
        });
      } else if (!isNearProp(wx)) {
        // Resilient weeds sprouting from rooftop mortar seams
        const sc = 0.65 + rand() * 0.65;
        grassTufts.push({
          x: wx,
          y: pyTop,
          z: wz,
          rx: 0,
          ry: rand() * Math.PI * 2,
          rz: 0,
          sx: sc,
          sy: sc * (0.7 + rand() * 0.55),
          sz: sc,
          r: 0.78 + rand() * 0.32,
          g: 0.88 + rand() * 0.32,
          b: 0.78 + rand() * 0.25,
        });
      }
    }

    // Wind-blown crimson & amber leaves resting near eaves, puddles, and bridge stones
    const leafCount = Math.min(36, Math.floor(span * 1.9));
    for (let i = 0; i < leafCount; i++) {
      const wx = x1 + rand() * span;
      const wz = (rand() < 0.5 ? -1 : 1) * (0.95 + rand() * (maxZ - 1.1));
      const sc = 0.8 + rand() * 0.9;
      fallenLeaves.push({
        x: wx,
        y: pyTop + 0.015,
        z: wz,
        rx: (rand() - 0.5) * 0.08,
        ry: rand() * Math.PI * 2,
        rz: (rand() - 0.5) * 0.08,
        sx: sc,
        sy: 1,
        sz: sc * (0.85 + rand() * 0.4),
        r: 0.85 + rand() * 0.35,
        g: 0.45 + rand() * 0.65,
        b: 0.35 + rand() * 0.4,
      });
    }
  }

  // 2. Submerged rocky Gorge River boulders beneath the Broken Bridge
  if (s.gorgeRiver) {
    const gx1 = toWX(s.gorgeRiver.startX) + 0.4;
    const gx2 = toWX(s.gorgeRiver.endX) - 0.4;
    const gwy = toWY(s.gorgeRiver.waterY);
    const gSpan = Math.max(1, gx2 - gx1);
    const gorgeCount = 34;
    for (let i = 0; i < gorgeCount; i++) {
      const wx = gx1 + rand() * gSpan;
      // Bias slightly outside exact center swim channel so emergent rocks frame the passage cleanly
      const wz = (rand() < 0.5 ? -1 : 1) * (2.6 + rand() * 11.5);
      const sc = 0.45 + rand() * 1.05;
      boulders.push({
        x: wx,
        y: gwy - 0.35 - rand() * 2.2,
        z: wz,
        rx: (rand() - 0.5) * 0.45,
        ry: rand() * Math.PI * 2,
        rz: (rand() - 0.5) * 0.45,
        sx: sc * (0.9 + rand() * 0.55),
        sy: sc * (0.65 + rand() * 0.5),
        sz: sc * (0.9 + rand() * 0.55),
        r: 0.7 + rand() * 0.35,
        g: 0.75 + rand() * 0.35,
        b: 0.82 + rand() * 0.3,
      });
    }
  }

  // 3. Open Escape River Shore, Cliff Base Boulders, Reeds, Ferns & Bamboo Grove
  const x1 = toWX(s.river.startX);
  const x2 = toWX(s.river.endX);
  const wy = toWY(s.river.waterY);
  const shoreX = x2 - 4.2;
  const shoreSurfaceY = (wx: number): number => {
    if (wx <= shoreX - 0.6) return wy - 0.25;
    if (wx >= shoreX + 4.8) return wy + 1.45;
    const t = (wx - shoreX) / 4.8;
    return wy + Math.max(-0.22, Math.min(1.45, t * 1.45));
  };

  // Rocky basalt boulders tumbling along the waterfall cliff foot & shallow bank edge
  const bankBoulderCount = 62;
  for (let i = 0; i < bankBoulderCount; i++) {
    const atCliff = i < bankBoulderCount * 0.32;
    const wx = atCliff ? x1 + 0.3 + rand() * 2.2 : shoreX - 0.4 + rand() * 11.2;
    const wz = (rand() - 0.5) * 32;
    const sc = 0.35 + rand() * 1.0;
    const bankElevation = atCliff ? wy - 0.2 : shoreSurfaceY(wx);
    boulders.push({
      x: wx,
      y: bankElevation - 0.14,
      z: wz,
      rx: (rand() - 0.5) * 0.35,
      ry: rand() * Math.PI * 2,
      rz: (rand() - 0.5) * 0.35,
      sx: sc * (0.95 + rand() * 0.5),
      sy: sc * (0.6 + rand() * 0.45),
      sz: sc * (0.95 + rand() * 0.5),
      r: 0.72 + rand() * 0.35,
      g: 0.8 + rand() * 0.35,
      b: 0.76 + rand() * 0.32,
    });
  }

  // Lush riverbank reeds, shoreline grass tufts & forest undergrowth ferns around the Kuromatsu pines
  const reedCount = 190;
  for (let i = 0; i < reedCount; i++) {
    const wx = shoreX + 0.1 + rand() * 11.8;
    const wz = (rand() - 0.5) * 32;
    const slopeY = shoreSurfaceY(wx);
    const sc = 0.85 + rand() * 1.1;
    grassTufts.push({
      x: wx,
      y: slopeY - 0.04,
      z: wz,
      rx: (rand() - 0.5) * 0.12,
      ry: rand() * Math.PI * 2,
      rz: (rand() - 0.5) * 0.12,
      sx: sc,
      sy: sc * (0.9 + rand() * 0.75),
      sz: sc,
      r: 0.78 + rand() * 0.35,
      g: 0.9 + rand() * 0.35,
      b: 0.78 + rand() * 0.28,
    });
  }

  // Clustered wild Bamboo stalks along the far forest background flanking the sanctuary grove
  const bambooCount = 84;
  for (let i = 0; i < bambooCount; i++) {
    const clusterIdx = Math.floor(i / 4);
    const cx = shoreX + 4.8 + (clusterIdx % 5) * 1.85;
    const cz = -15 + ((clusterIdx * 3.1) % 30);
    const wx = cx + (rand() - 0.5) * 0.75;
    const wz = cz + (rand() - 0.5) * 0.75;
    const hScale = 2.4 + rand() * 2.2;
    const groundY = shoreSurfaceY(wx);
    shoreBamboo.push({
      x: wx,
      y: groundY - 0.15 + hScale * 0.5,
      z: wz,
      rx: (rand() - 0.5) * 0.12,
      ry: rand() * Math.PI * 2,
      rz: (rand() - 0.5) * 0.12,
      sx: 0.055 + rand() * 0.025,
      sy: hScale,
      sz: 0.055 + rand() * 0.025,
      r: 0.65 + rand() * 0.35,
      g: 0.95 + rand() * 0.25,
      b: 0.68 + rand() * 0.25,
    });
  }

  // Emit all batched InstancedMesh scatter layers cleanly into worldGroup
  emitInstancedLayer(worldGroup, createBoulderGeo(), mats.basaltRock, boulders, !isSoftwareGl);
  emitInstancedLayer(worldGroup, createBoulderGeo(), mats.ashlarStone, roofStones, false);
  emitInstancedLayer(worldGroup, createGrassTuftGeo(), mats.pineNeedle, grassTufts, false);
  emitInstancedLayer(worldGroup, createLeafClusterGeo(), mats.lacqueredWood, fallenLeaves, false);
  emitInstancedLayer(worldGroup, new THREE.BoxGeometry(0.42, 0.09, 0.34), mats.slateTile, brokenTiles, false);
  emitInstancedLayer(worldGroup, createBambooStalkGeo(), mats.mossGrass, shoreBamboo, false);
}
