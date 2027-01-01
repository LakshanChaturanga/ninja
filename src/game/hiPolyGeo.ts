import * as THREE from 'three';

const SHARED_GEOS: THREE.BufferGeometry[] = [];

function registerShared<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.shared = true;
  SHARED_GEOS.push(geo);
  return geo;
}

export function disposeHiPolyGeo(): void {
  for (const g of SHARED_GEOS) {
    g.dispose();
  }
  SHARED_GEOS.length = 0;
}

/** Ensures index + tangents exist so normalMap & anisotropy shade cleanly without warnings */
export function finalizePbrGeo<T extends THREE.BufferGeometry>(geo: T, uvScale = 1): T {
  const uv = geo.attributes.uv;
  if (uv && uvScale !== 1) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
    }
    uv.needsUpdate = true;
  }
  const pos = geo.attributes.position;
  if (!geo.index && pos && pos.count % 3 === 0) {
    const arr = pos.count > 65535 ? new Uint32Array(pos.count) : new Uint16Array(pos.count);
    for (let i = 0; i < pos.count; i++) arr[i] = i;
    geo.setIndex(new THREE.BufferAttribute(arr, 1));
  }
  if (geo.index && geo.attributes.normal && geo.attributes.uv) {
    geo.computeTangents();
  }
  return geo;
}

/** World-space UV BoxGeometry so stone, tile, wood & plaster retain crisp texel density regardless of building size */
export function createWorldUvBoxGeo(w: number, h: number, d: number, tilesPerMeter = 0.42): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  if (uv && uv.count >= 24) {
    const faceDims: Array<[number, number]> = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    for (let f = 0; f < 6; f++) {
      const [fw, fh] = faceDims[f];
      const base = f * 4;
      for (let v = 0; v < 4; v++) {
        uv.setXY(base + v, uv.getX(base + v) * fw * tilesPerMeter, uv.getY(base + v) * fh * tilesPerMeter);
      }
    }
    uv.needsUpdate = true;
  }
  geo.computeTangents();
  return geo;
}

/**
 * World-space UV CylinderGeometry: the texture wraps a whole number of times around the
 * circumference (so there is no visible seam) and keeps square texel density along the length & caps.
 */
export function createWorldUvCylinderGeo(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 12,
  tilesPerMeter = 0.5,
  openEnded = false
): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments, 1, openEnded);
  const uv = geo.attributes.uv;
  const index = geo.index;
  if (!uv || !index || !(height > 0.005) || !(radiusTop + radiusBottom > 0.002)) return geo;

  const avgR = Math.max(0.001, (radiusTop + radiusBottom) * 0.5);
  const circumference = Math.PI * 2 * avgR;
  const uRepeats = Math.max(1, Math.round(circumference * tilesPerMeter));
  const perMeter = uRepeats / circumference;
  const capDiameter = Math.max(radiusTop, radiusBottom) * 2;

  const done = new Uint8Array(uv.count);
  for (let g = 0; g < geo.groups.length; g++) {
    const grp = geo.groups[g];
    const isTorso = g === 0;
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      const vi = index.getX(i);
      if (done[vi]) continue;
      done[vi] = 1;
      if (isTorso) {
        uv.setXY(vi, uv.getX(vi) * uRepeats, uv.getY(vi) * height * perMeter);
      } else {
        uv.setXY(vi, uv.getX(vi) * capDiameter * perMeter, uv.getY(vi) * capDiameter * perMeter);
      }
    }
  }
  uv.needsUpdate = true;
  geo.computeTangents();
  return geo;
}

/**
 * Tri-planar style box projection for organic non-indexed meshes (boulders, rubble):
 * every triangle is mapped from its dominant axis so rock/stone textures never smear.
 */
export function applyBoxProjectionUv<T extends THREE.BufferGeometry>(geo: T, tilesPerUnit = 1): T {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  if (!pos || !nor) return geo;
  const data = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = pos.getX(i);
      v = pos.getZ(i);
    } else if (ax >= az) {
      u = pos.getZ(i);
      v = pos.getY(i);
    } else {
      u = pos.getX(i);
      v = pos.getY(i);
    }
    data[i * 2] = u * tilesPerUnit;
    data[i * 2 + 1] = v * tilesPerUnit;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(data, 2));
  return geo;
}

/** Smooth sori-curved katana blade with beveled cutting edge & yokote kissaki tip */
export function createKatanaBladeGeo(length: number, widthScale: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const h0 = 0.021 * widthScale;
  const curve = length * 0.072; // authentic sori curvature

  s.moveTo(0, -h0);
  const segs = 16;
  // Cutting edge (ha) sweeping up toward kissaki point
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const x = t * length;
    const yOff = curve * t * t;
    const taper = 1 - Math.pow(t, 2.2) * 0.35;
    s.lineTo(x, -h0 * taper + yOff);
  }
  // Sharp extended tip (kissaki)
  s.lineTo(length + 0.11, curve * 1.18 + h0 * 0.55);
  // Spine (mune) curving gracefully back to hilt
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const x = t * length;
    const yOff = curve * t * t;
    const taper = 1 - Math.pow(t, 2.2) * 0.25;
    s.lineTo(x, h0 * taper + yOff);
  }
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth: 0.005 * widthScale,
    bevelEnabled: true,
    bevelThickness: 0.004 * widthScale,
    bevelSize: 0.0045 * widthScale,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.0025 * widthScale);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo, 1.8);
}

/** Ornate sculpted openwork Tsuba handguard */
export function createTsubaGeo(scale: number): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  const r = 0.072 * scale;
  outer.absarc(0, 0, r, 0, Math.PI * 2, false);

  // Two decorative sukashi cutouts for silhouette detail
  for (const dir of [-1, 1]) {
    const hole = new THREE.Path();
    hole.absarc(0, dir * r * 0.52, r * 0.22, 0, Math.PI * 2, true);
    outer.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-0.007, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Beveled 4-point throwing shuriken star (shared high-poly) */
let _shurikenGeo: THREE.ExtrudeGeometry | null = null;
export function getSharedShurikenGeo(): THREE.ExtrudeGeometry {
  if (_shurikenGeo) return _shurikenGeo;
  const shape = new THREE.Shape();
  const outerR = 0.19;
  const innerR = 0.056;
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2;
    const a1 = a0 + Math.PI / 4;
    const px = Math.cos(a0) * outerR;
    const py = Math.sin(a0) * outerR;
    const ix = Math.cos(a1) * innerR;
    const iy = Math.sin(a1) * innerR;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
    shape.quadraticCurveTo(
      Math.cos(a0 + 0.35) * outerR * 0.45,
      Math.sin(a0 + 0.35) * outerR * 0.45,
      ix,
      iy
    );
  }
  shape.closePath();

  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, 0.036, 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.006);
  geo.computeVertexNormals();
  _shurikenGeo = registerShared(geo);
  return _shurikenGeo;
}

/** Sculpted anatomical torso (turned V-taper waist -> ribcage -> collar) */
export function createSculptedTorsoGeo(scale: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, -0.02 * scale),
    new THREE.Vector2(0.145 * scale, 0.01 * scale),
    new THREE.Vector2(0.132 * scale, 0.14 * scale),
    new THREE.Vector2(0.165 * scale, 0.32 * scale),
    new THREE.Vector2(0.188 * scale, 0.48 * scale),
    new THREE.Vector2(0.155 * scale, 0.57 * scale),
    new THREE.Vector2(0.082 * scale, 0.61 * scale),
    new THREE.Vector2(0.01, 0.61 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(0.84, 1, 1.08);
  geo.computeVertexNormals();
  return geo;
}

/** Beveled warrior chest armor / cuirass plate */
export function createChestCuirassGeo(scale: number): THREE.ExtrudeGeometry {
  const w = 0.24 * scale;
  const h = 0.31 * scale;
  const s = new THREE.Shape();
  s.moveTo(-w * 0.38, -h * 0.5);
  s.quadraticCurveTo(w * 0.45, -h * 0.42, w * 0.52, 0);
  s.quadraticCurveTo(w * 0.48, h * 0.44, w * 0.1, h * 0.5);
  s.lineTo(-w * 0.45, h * 0.45);
  s.lineTo(-w * 0.5, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.23 * scale,
    bevelEnabled: true,
    bevelThickness: 0.024 * scale,
    bevelSize: 0.02 * scale,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.115 * scale);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo, 2.2);
}

/** Sculpted flowing curved cape panel */
export function createFlowingCapeGeo(length: number, width: number, curveZ: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-curveZ * 0.6, -length * 0.48, -curveZ, -length);
  s.lineTo(-curveZ - 0.024, -length);
  s.quadraticCurveTo(-curveZ * 0.6 - 0.026, -length * 0.48, -0.028, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/** Swept crescent Samurai horn (kuwagata) */
export function createSamuraiHornGeo(scale: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06 * scale, 0.14 * scale, 0.04 * scale),
    new THREE.Vector3(0.02 * scale, 0.29 * scale, 0.08 * scale),
    new THREE.Vector3(-0.04 * scale, 0.41 * scale, 0.03 * scale),
  ]);
  const geo = new THREE.TubeGeometry(curve, 20, 0.024 * scale, 10, false);
  // Taper tip thickness toward upper vertex
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / (0.41 * scale)));
    const taper = 1.0 - t * 0.72;
    const center = curve.getPoint(t);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * taper,
      center.y + (pos.getY(i) - center.y) * taper,
      center.z + (pos.getZ(i) - center.z) * taper
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/** High-poly sculpted split-toe shinobi Jika-tabi boot */
export function createShinobiBootGeo(scale: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.055 * scale, -0.04 * scale);
  s.lineTo(0.115 * scale, -0.04 * scale);
  s.quadraticCurveTo(0.145 * scale, -0.025 * scale, 0.135 * scale, 0.005 * scale);
  s.quadraticCurveTo(0.085 * scale, 0.038 * scale, 0.02 * scale, 0.048 * scale);
  s.lineTo(-0.052 * scale, 0.048 * scale);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.095 * scale,
    bevelEnabled: true,
    bevelThickness: 0.012 * scale,
    bevelSize: 0.01 * scale,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.0475 * scale);
  geo.computeVertexNormals();
  return geo;
}

/** Turned fluted Crown filigree base ring */
export function createCrownBaseGeo(scale: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.12 * scale, 0.0),
    new THREE.Vector2(0.148 * scale, 0.012 * scale),
    new THREE.Vector2(0.134 * scale, 0.042 * scale),
    new THREE.Vector2(0.146 * scale, 0.082 * scale),
    new THREE.Vector2(0.16 * scale, 0.108 * scale),
    new THREE.Vector2(0.138 * scale, 0.112 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo);
}

/** Ribbed bamboo Japanese Chōchin paper lantern */
let _lanternOrbGeo: THREE.LatheGeometry | null = null;
export function getSharedLanternOrbGeo(): THREE.LatheGeometry {
  if (_lanternOrbGeo) return _lanternOrbGeo;
  const pts: THREE.Vector2[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI;
    const bodyProfile = Math.sin(angle);
    // Subtle ribbed bamboo rings along body
    const rib = 0.035 * Math.abs(Math.sin(t * Math.PI * 7));
    const r = Math.max(0.08, bodyProfile * 0.9 + rib);
    const y = (t - 0.5) * 2.15;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  _lanternOrbGeo = registerShared(geo);
  return _lanternOrbGeo;
}

/** Carved Curved Pagoda Roof with upturned eaves (Irimoya silhouette) */
export function createCurvedPagodaRoofGeo(width: number, depth: number, height: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  s.moveTo(-hw, 0.16);
  // Concave swept traditional Japanese temple roofline curving into central ridge
  s.quadraticCurveTo(-hw * 0.45, 0.05, 0, height);
  s.quadraticCurveTo(hw * 0.45, 0.05, hw, 0.16);
  s.lineTo(hw * 0.95, 0.0);
  s.quadraticCurveTo(0, height * 0.45, -hw * 0.95, 0.0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: depth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo, 0.36);
}

/** Vaulted arched stone bridge span with curved underside */
export function createArchedBridgeGeo(width: number, thickness: number, depth: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, -thickness);
  // Arched vault opening underneath
  s.lineTo(hw * 0.72, -thickness);
  s.quadraticCurveTo(0, -thickness * 0.08, -hw * 0.72, -thickness);
  s.lineTo(-hw, -thickness);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo, 0.42);
}

/** Fluted Imperial Amphora Porcelain Vase (32 segments) */
let _vaseGeo: THREE.LatheGeometry | null = null;
export function getSharedVaseGeo(): THREE.LatheGeometry {
  if (_vaseGeo) return _vaseGeo;
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.19, 0.02),
    new THREE.Vector2(0.21, 0.07),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.32, 0.42),
    new THREE.Vector2(0.33, 0.56),
    new THREE.Vector2(0.22, 0.74),
    new THREE.Vector2(0.13, 0.85),
    new THREE.Vector2(0.16, 0.94),
    new THREE.Vector2(0.23, 1.04),
    new THREE.Vector2(0.2, 1.06),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  _vaseGeo = registerShared(finalizePbrGeo(geo));
  return _vaseGeo;
}

/** Turned Porcelain Teapot (32 segments) */
let _teapotGeo: THREE.LatheGeometry | null = null;
export function getSharedTeapotGeo(): THREE.LatheGeometry {
  if (_teapotGeo) return _teapotGeo;
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.09, 0.01),
    new THREE.Vector2(0.14, 0.08),
    new THREE.Vector2(0.12, 0.16),
    new THREE.Vector2(0.07, 0.19),
    new THREE.Vector2(0.08, 0.21),
    new THREE.Vector2(0.025, 0.24),
    new THREE.Vector2(0.0, 0.26),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  _teapotGeo = registerShared(finalizePbrGeo(geo));
  return _teapotGeo;
}

/** Chamfered beveled wooden tabletop */
export function createBeveledSlabGeo(w: number, h: number, depth: number, radius = 0.08): THREE.ExtrudeGeometry {
  const hw = Math.max(0.05, w * 0.5 - radius);
  const hd = Math.max(0.05, depth * 0.5 - radius);
  const s = new THREE.Shape();
  s.moveTo(-hw, -hd - radius);
  s.lineTo(hw, -hd - radius);
  s.quadraticCurveTo(hw + radius, -hd - radius, hw + radius, -hd);
  s.lineTo(hw + radius, hd);
  s.quadraticCurveTo(hw + radius, hd + radius, hw, hd + radius);
  s.lineTo(-hw, hd + radius);
  s.quadraticCurveTo(-hw - radius, hd + radius, -hw - radius, hd);
  s.lineTo(-hw - radius, -hd);
  s.quadraticCurveTo(-hw - radius, -hd - radius, -hw, -hd - radius);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: Math.min(0.025, h * 0.25),
    bevelSize: Math.min(0.03, radius * 0.5),
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo, 0.55);
}

/** Turned Stone Toro Shrine Pedestal & Lantern Tier */
let _toroPostGeo: THREE.LatheGeometry | null = null;
export function getSharedToroPostGeo(): THREE.LatheGeometry {
  if (_toroPostGeo) return _toroPostGeo;
  const pts = [
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.25, 0.14),
    new THREE.Vector2(0.14, 0.22),
    new THREE.Vector2(0.13, 0.68),
    new THREE.Vector2(0.24, 0.78),
    new THREE.Vector2(0.22, 0.85),
    new THREE.Vector2(0.18, 0.88),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  _toroPostGeo = registerShared(geo);
  return _toroPostGeo;
}

let _toroRoofGeo: THREE.LatheGeometry | null = null;
export function getSharedToroRoofGeo(): THREE.LatheGeometry {
  if (_toroRoofGeo) return _toroRoofGeo;
  const pts = [
    new THREE.Vector2(0.38, 0.0),
    new THREE.Vector2(0.35, 0.05),
    new THREE.Vector2(0.19, 0.16),
    new THREE.Vector2(0.08, 0.24),
    new THREE.Vector2(0.11, 0.3),
    new THREE.Vector2(0.02, 0.38),
    new THREE.Vector2(0.0, 0.39),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  _toroRoofGeo = registerShared(geo);
  return _toroRoofGeo;
}

/** Anatomically contoured limb segment (origin at top pivot, extending downward along -Y) */
export function createLimbSegmentGeo(
  topR: number,
  midR: number,
  botR: number,
  length: number
): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.005, 0.0),
    new THREE.Vector2(topR * 0.92, -0.02 * length),
    new THREE.Vector2(topR, -0.14 * length),
    new THREE.Vector2(midR, -0.46 * length),
    new THREE.Vector2(botR * 1.06, -0.78 * length),
    new THREE.Vector2(botR, -0.96 * length),
    new THREE.Vector2(0.005, -length),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo);
}

/** Organic sculpted human cranium + jawline profile */
export function createSculptedHeadGeo(scale: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.004, 0.0),
    new THREE.Vector2(0.068 * scale, 0.008 * scale),
    new THREE.Vector2(0.105 * scale, 0.042 * scale),
    new THREE.Vector2(0.128 * scale, 0.092 * scale),
    new THREE.Vector2(0.138 * scale, 0.145 * scale),
    new THREE.Vector2(0.13 * scale, 0.19 * scale),
    new THREE.Vector2(0.096 * scale, 0.224 * scale),
    new THREE.Vector2(0.042 * scale, 0.238 * scale),
    new THREE.Vector2(0.0, 0.242 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  // Subtle front-to-back cranial elongation (+X forward nose/jaw direction)
  geo.scale(1.08, 1.0, 0.93);
  geo.computeVertexNormals();
  return finalizePbrGeo(geo);
}

/** Tapered curved shinobi hair strand / ribbon tail */
export function createHairLockGeo(length: number, radius: number, droop = 0.08): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-length * 0.35, -droop * 0.25, 0),
    new THREE.Vector3(-length * 0.72, -droop * 0.7, 0),
    new THREE.Vector3(-length, -droop, 0),
  ]);
  const geo = new THREE.TubeGeometry(curve, 14, radius, 8, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = Math.max(0, Math.min(1, -x / Math.max(0.001, length)));
    const taper = 1.0 - t * 0.84;
    const center = curve.getPoint(t);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * taper,
      center.y + (pos.getY(i) - center.y) * taper,
      center.z + (pos.getZ(i) - center.z) * taper
    );
  }
  geo.computeVertexNormals();
  return finalizePbrGeo(geo);
}

/** Curved lacquered Katana scabbard (Saya) */
export function createSayaGeo(length: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-length * 0.33, -length * 0.015, 0),
    new THREE.Vector3(-length * 0.67, -length * 0.005, 0),
    new THREE.Vector3(-length, length * 0.035, 0),
  ]);
  const geo = new THREE.TubeGeometry(curve, 18, 0.028, 10, false);
  geo.scale(1, 1.32, 0.62); // flattish oval scabbard cross-section
  geo.computeVertexNormals();
  return finalizePbrGeo(geo);
}

/** Pinched traditional Hyōtan healing gourd flask for Vitality pickup */
let _gourdGeo: THREE.LatheGeometry | null = null;
export function getSharedGourdGeo(): THREE.LatheGeometry {
  if (_gourdGeo) return _gourdGeo;
  const pts = [
    new THREE.Vector2(0.005, -0.26),
    new THREE.Vector2(0.11, -0.25),
    new THREE.Vector2(0.18, -0.17),
    new THREE.Vector2(0.19, -0.08),
    new THREE.Vector2(0.095, 0.01),
    new THREE.Vector2(0.145, 0.11),
    new THREE.Vector2(0.125, 0.2),
    new THREE.Vector2(0.055, 0.26),
    new THREE.Vector2(0.072, 0.29),
    new THREE.Vector2(0.038, 0.3),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  _gourdGeo = registerShared(finalizePbrGeo(geo));
  return _gourdGeo;
}

/** Gnarled tapered organic pine tree trunk or curved branch */
export function createGnarledBranchGeo(
  pts: THREE.Vector3[],
  baseR: number,
  tipR: number,
  tubularSegs = 16,
  radialSegs = 10
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseR, radialSegs, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / (radialSegs + 1));
    const t = Math.max(0, Math.min(1, ringIdx / tubularSegs));
    const center = curve.getPointAt(t);
    const scaleRatio = (baseR * (1 - t) + tipR * t) / Math.max(0.001, baseR);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * scaleRatio,
      center.y + (pos.getY(i) - center.y) * scaleRatio,
      center.z + (pos.getZ(i) - center.z) * scaleRatio
    );
  }
  geo.computeVertexNormals();
  return finalizePbrGeo(geo, 1.4);
}

/** Natural multi-lobed pine needle foliage canopy pad (replaces artificial cones!) */
let _foliageCloudGeo: THREE.IcosahedronGeometry | null = null;
export function getSharedFoliageCloudGeo(): THREE.IcosahedronGeometry {
  if (_foliageCloudGeo) return _foliageCloudGeo;
  const geo = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Flatten underside softly like real Japanese Kuromatsu cloud-pruned pine boughs
    const ySculpt = y < 0 ? y * 0.42 : y * 0.62;
    const ripple =
      1.0 +
      0.16 * Math.sin(x * 4.5 + z * 3.1) +
      0.12 * Math.cos(z * 5.2 - x * 2.4) +
      0.08 * Math.sin(y * 6.0 + x * 3.0);
    pos.setXYZ(i, x * ripple, ySculpt * ripple, z * ripple);
  }
  geo.computeVertexNormals();
  _foliageCloudGeo = registerShared(finalizePbrGeo(geo, 2.0));
  return _foliageCloudGeo;
}

/** Curved industrial rooftop exhaust ventilator hood */
let _exhaustHoodGeo: THREE.ExtrudeGeometry | null = null;
export function getSharedExhaustHoodGeo(): THREE.ExtrudeGeometry {
  if (_exhaustHoodGeo) return _exhaustHoodGeo;
  const s = new THREE.Shape();
  s.moveTo(-0.45, 0);
  s.lineTo(-0.45, 0.55);
  s.quadraticCurveTo(-0.45, 1.0, 0.05, 1.0);
  s.lineTo(0.45, 0.72);
  s.lineTo(0.45, 0.4);
  s.lineTo(0.1, 0.45);
  s.lineTo(0.1, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.9,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.45);
  geo.computeVertexNormals();
  _exhaustHoodGeo = registerShared(finalizePbrGeo(geo, 0.7));
  return _exhaustHoodGeo;
}
