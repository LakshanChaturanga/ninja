import * as THREE from 'three';
import type { Materials3D } from './materials3d';
import type { EnemyNinja, Player, SamuraiBoss } from './types';
import {
  createChestCuirassGeo,
  createCrownBaseGeo,
  createFlowingCapeGeo,
  createHairLockGeo,
  createKatanaBladeGeo,
  createLimbSegmentGeo,
  createSamuraiHornGeo,
  createSayaGeo,
  createSculptedHeadGeo,
  createSculptedTorsoGeo,
  createShinobiBootGeo,
  createTsubaGeo,
} from './hiPolyGeo';

export interface CharacterRig3D {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  swordPivot: THREE.Group;
  capeSeg1: THREE.Group;
  capeSeg2: THREE.Group;
  crownMesh: THREE.Group | null;
  skeletonMeshes: THREE.Object3D[];
  contactShadow: THREE.Mesh;
  role: 'player' | 'enemy' | 'samurai_boss';
}

const SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x02040a,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});

const BONE_STRUT_MAT = new THREE.MeshBasicMaterial({
  color: 0xffe27a,
  transparent: true,
  opacity: 0.72,
  depthTest: false,
  wireframe: false,
});

const BONE_WIRE_MAT = new THREE.MeshBasicMaterial({
  color: 0x9fe4ff,
  transparent: true,
  opacity: 0.85,
  depthTest: false,
  wireframe: true,
});

const BONE_NODE_MAT = new THREE.MeshBasicMaterial({
  color: 0xff9a38,
  depthTest: false,
});

const SPINE_NODE_MAT = new THREE.MeshBasicMaterial({
  color: 0x6ce5ff,
  depthTest: false,
});

// Shared unit bone diamond wedge aligned +Y from 0..1 for fast articulated bone gizmos
const UNIT_BONE_GEO = (() => {
  const g = new THREE.ConeGeometry(0.038, 1.0, 4);
  g.translate(0, 0.5, 0);
  return g;
})();
const UNIT_JOINT_GEO = new THREE.SphereGeometry(0.04, 10, 8);
const _upVec = new THREE.Vector3(0, 1, 0);
const _boneDir = new THREE.Vector3();

function attachBoneStrut(
  parent: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radiusScale: number,
  skeletonMeshes: THREE.Object3D[],
  isSpine = false,
  addEndJoint = false
): void {
  _boneDir.subVectors(end, start);
  const len = _boneDir.length();
  if (len < 0.005) return;

  const holder = new THREE.Group();
  holder.visible = false;
  holder.renderOrder = 12;

  const jStart = new THREE.Mesh(UNIT_JOINT_GEO, isSpine ? SPINE_NODE_MAT : BONE_NODE_MAT);
  jStart.scale.setScalar(radiusScale);
  jStart.position.copy(start);
  jStart.renderOrder = 13;
  holder.add(jStart);

  if (addEndJoint) {
    const jEnd = new THREE.Mesh(UNIT_JOINT_GEO, isSpine ? SPINE_NODE_MAT : BONE_NODE_MAT);
    jEnd.scale.setScalar(radiusScale * 0.85);
    jEnd.position.copy(end);
    jEnd.renderOrder = 13;
    holder.add(jEnd);
  }

  const dir = _boneDir.clone().normalize();
  const strut = new THREE.Mesh(UNIT_BONE_GEO, isSpine ? BONE_WIRE_MAT : BONE_STRUT_MAT);
  strut.position.copy(start);
  strut.quaternion.setFromUnitVectors(_upVec, dir);
  strut.scale.set(radiusScale, len, radiusScale);
  strut.renderOrder = 12;
  holder.add(strut);

  parent.add(holder);
  skeletonMeshes.push(holder);
}

export function createCrownGroup(mats: Materials3D, scale = 1): THREE.Group {
  const crown = new THREE.Group();

  // Turned 28-segment fluted gold filigree crown band
  const band = new THREE.Mesh(createCrownBaseGeo(scale), mats.gold);
  crown.add(band);

  // Soft royal crimson silk inner dome cap
  const silkCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.128 * scale, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mats.samuraiCrimson
  );
  silkCap.position.y = 0.055 * scale;
  crown.add(silkCap);

  // Beaded royal pearl filigree base torus
  const baseRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.144 * scale, 0.015 * scale, 12, 28),
    mats.gold
  );
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = 0.012 * scale;
  crown.add(baseRim);

  // 8 sculpted lotus fleur-de-lis crown arches/peaks + finial pearls
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const isCardinal = i % 2 === 0;
    const ph = (i === 0 ? 0.175 : isCardinal ? 0.14 : 0.105) * scale;
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.032 * scale, ph, 14), mats.gold);
    prong.position.set(
      Math.cos(a) * 0.144 * scale,
      0.108 * scale + ph * 0.45,
      Math.sin(a) * 0.144 * scale
    );
    crown.add(prong);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale, 12, 10), mats.gold);
    orb.position.set(
      Math.cos(a) * 0.144 * scale,
      0.108 * scale + ph * 0.94,
      Math.sin(a) * 0.144 * scale
    );
    crown.add(orb);
  }

  // Faceted front Imperial Ruby in gold bezel collar & sapphire flank stones
  const rubyBezel = new THREE.Mesh(new THREE.TorusGeometry(0.028 * scale, 0.007 * scale, 8, 16), mats.gold);
  rubyBezel.rotation.y = Math.PI / 2;
  rubyBezel.position.set(0.142 * scale, 0.062 * scale, 0);
  crown.add(rubyBezel);

  const ruby = new THREE.Mesh(new THREE.OctahedronGeometry(0.027 * scale, 1), mats.ruby);
  ruby.position.set(0.15 * scale, 0.062 * scale, 0);
  crown.add(ruby);

  for (const s of [-1, 1]) {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.021 * scale, 1), mats.sapphire);
    gem.position.set(0.1 * scale, 0.06 * scale, s * 0.116 * scale);
    crown.add(gem);
  }

  return crown;
}

function buildKatanaGroup(mats: Materials3D, length: number, guardScale: number): THREE.Group {
  const sword = new THREE.Group();
  // Tapered wrapped tsuka handle + diamond ito ito cord rings
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.025, 0.3, 18), mats.hair);
  hilt.rotation.z = Math.PI / 2;
  hilt.position.x = -0.11;
  sword.add(hilt);

  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.0045, 8, 14), mats.samuraiCrimson);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = -0.22 + i * 0.044;
    sword.add(ring);
  }

  // Ornate rounded gold kashira pommel cap
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), mats.gold);
  pommel.scale.set(0.75, 1, 1);
  pommel.position.x = -0.26;
  sword.add(pommel);

  // Openwork sukashi gold Tsuba handguard
  const tsuba = new THREE.Mesh(createTsubaGeo(guardScale), mats.gold);
  tsuba.position.x = 0.04;
  sword.add(tsuba);

  // Slotted brass Habaki blade collar clamping base of blade
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.048 * guardScale, 0.022 * guardScale), mats.gold);
  habaki.position.set(0.065, 0.003, 0);
  sword.add(habaki);

  // High-poly sculpted sori-curved tempered Katana blade
  const bladeMesh = new THREE.Mesh(createKatanaBladeGeo(length, guardScale), mats.blade);
  bladeMesh.position.set(0.045, 0, 0);
  bladeMesh.castShadow = true;
  sword.add(bladeMesh);
  return sword;
}

export function createCharacterRig3D(
  role: 'player' | 'enemy' | 'samurai_boss',
  mats: Materials3D
): CharacterRig3D {
  const scale = role === 'samurai_boss' ? 1.42 : role === 'player' ? 1.02 : 0.98;
  const root = new THREE.Group();
  const skeletonMeshes: THREE.Object3D[] = [];

  // Ground contact shadow disc removed per request
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.001, 8),
    SHADOW_MAT
  );
  contactShadow.visible = false;
  root.add(contactShadow);

  const body = new THREE.Group();
  body.position.y = 0.88 * scale; // hip pivot height
  root.add(body);

  const suitMat =
    role === 'samurai_boss'
      ? mats.samuraiArmor
      : role === 'player'
        ? mats.playerSuit
        : mats.enemySuit;

  const trimMat =
    role === 'samurai_boss'
      ? mats.gold
      : role === 'player'
        ? mats.playerCape
        : mats.enemyScarf;

  // Rounded pelvis & knotted obi belt
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.145 * scale, 0.22 * scale, 20),
    suitMat
  );
  pelvis.scale.set(0.86, 1, 1.08);
  pelvis.castShadow = true;
  body.add(pelvis);

  const sash = new THREE.Mesh(
    new THREE.TorusGeometry(0.155 * scale, 0.042 * scale, 10, 24),
    trimMat
  );
  sash.rotation.x = Math.PI / 2;
  sash.scale.set(0.88, 1.1, 1);
  sash.position.y = 0.095 * scale;
  body.add(sash);

  // High-poly sculpted anatomical V-taper torso
  const torso = new THREE.Mesh(createSculptedTorsoGeo(scale), suitMat);
  torso.position.y = 0.04 * scale;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Sculpted beveled armored chest cuirass
  const chestPlate = new THREE.Mesh(
    createChestCuirassGeo(scale),
    role === 'samurai_boss' ? mats.samuraiCrimson : role === 'enemy' ? mats.enemySuit : mats.brushedSteel
  );
  chestPlate.position.set(0.015 * scale, 0.39 * scale, 0);
  chestPlate.castShadow = true;
  body.add(chestPlate);

  if (role === 'samurai_boss') {
    // Tiered beveled O-Yoroi waist armor tassets (kusazuri)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11 * scale, 0.13 * scale, 0.31 * scale, 12, 1, false, -0.5, 1.0),
        i % 2 === 0 ? mats.samuraiCrimson : mats.samuraiArmor
      );
      skirt.position.set(Math.cos(a) * 0.16 * scale, -0.09 * scale, Math.sin(a) * 0.17 * scale);
      skirt.rotation.y = -a + Math.PI / 2;
      skirt.rotation.x = 0.24;
      body.add(skirt);
    }
    // Layered arched shoulder plates (sode) + golden crest studs
    for (const s of [-1, 1]) {
      for (let t = 0; t < 3; t++) {
        const sode = new THREE.Mesh(
          new THREE.CylinderGeometry((0.18 + t * 0.025) * scale, (0.2 + t * 0.025) * scale, 0.095 * scale, 14, 1, false, -0.75, 1.5),
          t === 0 ? mats.gold : mats.samuraiArmor
        );
        sode.position.set(0, (0.64 - t * 0.09) * scale, s * (0.22 + t * 0.04) * scale);
        sode.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        sode.rotation.x = s * 0.28;
        sode.castShadow = true;
        body.add(sode);
      }
    }
  } else {
    // Contoured rounded shoulder pauldrons with brushed metallic bevels
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(
        new THREE.SphereGeometry(0.105 * scale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
        role === 'player' ? mats.brushedSteel : suitMat
      );
      pad.scale.set(1.15, 0.72, 1.1);
      pad.position.set(0, 0.56 * scale, s * 0.21 * scale);
      pad.rotation.x = s * 0.25;
      pad.castShadow = true;
      body.add(pad);
    }
  }

  // Dangling knotted Obi waist sash tails & curved lacquered Katana scabbard (Saya)
  const knotTie = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 12, 10), trimMat);
  knotTie.position.set(0.14 * scale, 0.085 * scale, -0.1 * scale);
  body.add(knotTie);
  const sashTailGeo = createHairLockGeo(0.24 * scale, 0.024 * scale, 0.14 * scale);
  const sashTail = new THREE.Mesh(sashTailGeo, trimMat);
  sashTail.position.set(0.12 * scale, 0.07 * scale, -0.1 * scale);
  sashTail.rotation.z = 1.1;
  body.add(sashTail);

  if (role === 'player' || role === 'samurai_boss') {
    const sayaLen = role === 'samurai_boss' ? 1.25 : 0.92;
    const saya = new THREE.Mesh(createSayaGeo(sayaLen), mats.lacqueredWood);
    saya.position.set(0.1 * scale, 0.08 * scale, -0.18 * scale);
    saya.rotation.z = 0.34;
    saya.rotation.y = 0.1;
    body.add(saya);
    const kojiri = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), mats.gold);
    kojiri.position.set((0.1 - sayaLen * 0.94) * scale, (0.08 - sayaLen * 0.32) * scale, -0.18 * scale);
    body.add(kojiri);
  } else {
    // Stealth black ninjas carry a diagonal Ninjato scabbard + tactical utility bandolier across chest/back
    const bandolier = new THREE.Mesh(new THREE.TorusGeometry(0.195 * scale, 0.018 * scale, 8, 22), mats.hair);
    bandolier.position.set(0, 0.35 * scale, 0);
    bandolier.rotation.set(0.55, 0.4, 0);
    bandolier.scale.set(0.88, 1.35, 1.0);
    body.add(bandolier);
    const backSaya = new THREE.Mesh(createSayaGeo(0.84), mats.lacqueredWood);
    backSaya.position.set(-0.14 * scale, 0.52 * scale, -0.04 * scale);
    backSaya.rotation.set(0.42, 0.18, 0.92);
    body.add(backSaya);
  }

  // Sculpted anatomical neck & sculpted Human Head group
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056 * scale, 0.072 * scale, 0.11 * scale, 16),
    role === 'player' ? mats.skin : suitMat
  );
  neck.position.set(0, 0.64 * scale, 0);
  body.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.67 * scale, 0);
  body.add(head);

  const cranium = new THREE.Mesh(
    createSculptedHeadGeo(scale),
    role === 'player' ? mats.skin : suitMat
  );
  cranium.castShadow = true;
  head.add(cranium);

  if (role === 'player') {
    // Contoured nose bridge, ears, lower fabric ninja mask & sweeping organic hair locks
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018 * scale, 0.048 * scale, 8), mats.skin);
    nose.rotation.x = Math.PI * 0.5;
    nose.rotation.z = -Math.PI * 0.5;
    nose.position.set(0.142 * scale, 0.11 * scale, 0);
    head.add(nose);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022 * scale, 10, 8), mats.skin);
      ear.scale.set(0.45, 1.15, 0.45);
      ear.position.set(-0.01 * scale, 0.115 * scale, s * 0.125 * scale);
      head.add(ear);
    }

    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132 * scale, 0.105 * scale, 0.105 * scale, 22),
      mats.playerSuit
    );
    mask.scale.set(1.06, 1.0, 0.94);
    mask.position.y = 0.062 * scale;
    head.add(mask);

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.145 * scale, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      mats.hair
    );
    hairCap.scale.set(1.08, 0.98, 0.96);
    hairCap.position.set(-0.012 * scale, 0.135 * scale, 0);
    hairCap.castShadow = true;
    head.add(hairCap);

    // Sweeping curved hair strands & billowing headband ribbons (no cone spikes!)
    const lockGeo = createHairLockGeo(0.2 * scale, 0.032 * scale, 0.06 * scale);
    for (let i = 0; i < 6; i++) {
      const tuft = new THREE.Mesh(lockGeo, mats.hair);
      tuft.position.set(-0.11 * scale, (0.19 - (i % 2) * 0.032) * scale, (i - 2.5) * 0.036 * scale);
      tuft.rotation.y = (i - 2.5) * 0.14;
      tuft.rotation.z = 0.25 + (i % 2) * 0.22;
      head.add(tuft);
    }

    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.138 * scale, 0.02 * scale, 12, 24),
      mats.playerCape
    );
    headband.rotation.x = Math.PI / 2;
    headband.scale.set(1.08, 0.95, 1.0);
    headband.position.y = 0.165 * scale;
    head.add(headband);

    const tailGeo = createHairLockGeo(0.32 * scale, 0.016 * scale, 0.1 * scale);
    for (const s of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, mats.playerCape);
      tail.position.set(-0.14 * scale, 0.16 * scale, s * 0.025 * scale);
      tail.rotation.y = s * 0.22;
      tail.rotation.z = 0.12 * s;
      head.add(tail);
    }

    // Determined eyes under sculpted brow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.035 * scale, 0.016 * scale, 0.13 * scale), mats.skin);
    brow.position.set(0.128 * scale, 0.148 * scale, 0);
    head.add(brow);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe6f4ff });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale, 10, 8), eyeMat);
      eye.scale.set(0.5, 0.55, 1.35);
      eye.position.set(0.136 * scale, 0.128 * scale, s * 0.044 * scale);
      head.add(eye);
    }
  } else if (role === 'enemy') {
    // Stealth Black Hooded Ninja with sculpted fabric cowl fold & trailing cloth tail
    const cowl = new THREE.Mesh(
      new THREE.TorusGeometry(0.128 * scale, 0.032 * scale, 10, 22),
      mats.enemyScarf
    );
    cowl.rotation.x = Math.PI / 2;
    cowl.position.y = 0.028 * scale;
    head.add(cowl);

    const hoodTail = new THREE.Mesh(createHairLockGeo(0.22 * scale, 0.034 * scale, 0.08 * scale), mats.enemyScarf);
    hoodTail.position.set(-0.12 * scale, 0.18 * scale, 0);
    hoodTail.rotation.z = 0.15;
    head.add(hoodTail);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff6248 });
    const slit = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.14 * scale, 10), eyeMat);
    slit.rotation.x = Math.PI / 2;
    slit.position.set(0.136 * scale, 0.128 * scale, 0);
    head.add(slit);
  } else {
    // Towering Samurai Captain sculpted Kabuto + fierce Mempo armored face mask + crescent Kuwagata horns
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.175 * scale, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.65),
      mats.samuraiArmor
    );
    dome.position.y = 0.135 * scale;
    dome.castShadow = true;
    head.add(dome);

    const mempo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.136 * scale, 0.112 * scale, 0.095 * scale, 18),
      mats.samuraiArmor
    );
    mempo.position.set(0.015 * scale, 0.068 * scale, 0);
    head.add(mempo);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.17 * scale, 0.018 * scale, 10, 24),
      mats.gold
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.115 * scale;
    head.add(rim);

    // Flared curved shikoro neck guard
    const guard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185 * scale, 0.28 * scale, 0.17 * scale, 20, 1, true, Math.PI * 0.32, Math.PI * 1.36),
      mats.samuraiCrimson
    );
    guard.position.set(-0.02 * scale, 0.045 * scale, 0);
    guard.rotation.y = Math.PI / 2;
    head.add(guard);

    const crestMedallion = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * scale, 0.042 * scale, 0.02 * scale, 16), mats.gold);
    crestMedallion.rotation.z = Math.PI / 2;
    crestMedallion.position.set(0.168 * scale, 0.175 * scale, 0);
    head.add(crestMedallion);

    const hornGeo = createSamuraiHornGeo(scale);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, mats.gold);
      horn.position.set(0.148 * scale, 0.165 * scale, s * 0.05 * scale);
      horn.scale.z = s;
      head.add(horn);
    }

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd25e });
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.016 * scale, 0.016 * scale, 0.165 * scale, 12), eyeMat);
    visor.rotation.x = Math.PI / 2;
    visor.position.set(0.142 * scale, 0.115 * scale, 0);
    head.add(visor);
  }

  // Optional wearable Golden Imperial Crown (shown on Shinobi Prince after claiming it!)
  let crownMesh: THREE.Group | null = null;
  if (role === 'player') {
    crownMesh = createCrownGroup(mats, 0.92);
    crownMesh.position.set(0, 0.23 * scale, 0);
    crownMesh.visible = false;
    head.add(crownMesh);
  }

  // Sculpted flowing curved 2-segment Warrior Cape / Battle Scarf
  const capeSeg1 = new THREE.Group();
  capeSeg1.position.set(-0.145 * scale, 0.56 * scale, 0);
  body.add(capeSeg1);
  const capeW = role === 'player' ? 0.45 * scale : role === 'samurai_boss' ? 0.5 * scale : 0.16 * scale;
  const capeL1 = role === 'player' ? 0.52 * scale : 0.38 * scale;
  const c1 = new THREE.Mesh(createFlowingCapeGeo(capeL1, capeW, 0.09 * scale), trimMat);
  c1.castShadow = true;
  capeSeg1.add(c1);

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(-0.09 * scale, -capeL1, 0);
  capeSeg1.add(capeSeg2);
  const capeL2 = role === 'player' ? 0.58 * scale : 0.36 * scale;
  const c2 = new THREE.Mesh(createFlowingCapeGeo(capeL2, capeW * 1.12, -0.07 * scale), trimMat);
  capeSeg2.add(c2);

  // Anatomically Contoured Arms with sculpted bicep/forearm taper, articulated elbow pivot, bracer & hand
  const upperArmGeo = createLimbSegmentGeo(0.056 * scale, 0.062 * scale, 0.048 * scale, 0.3 * scale);
  const foreArmGeo = createLimbSegmentGeo(0.054 * scale, 0.05 * scale, 0.036 * scale, 0.28 * scale);
  const makeArm = (side: -1 | 1): { arm: THREE.Group; elbowPivot: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(0, 0.54 * scale, side * 0.23 * scale);

    const upper = new THREE.Mesh(upperArmGeo, suitMat);
    upper.castShadow = true;
    arm.add(upper);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.29 * scale, 0);
    arm.add(elbowPivot);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.048 * scale, 12, 10), suitMat);
    elbowPivot.add(elbow);

    const fore = new THREE.Mesh(
      foreArmGeo,
      role === 'player' ? mats.playerCape : role === 'samurai_boss' ? mats.samuraiArmor : suitMat
    );
    fore.castShadow = true;
    elbowPivot.add(fore);

    const wristRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.04 * scale, 0.008 * scale, 8, 16),
      role === 'player' || role === 'samurai_boss' ? mats.gold : suitMat
    );
    wristRing.rotation.x = Math.PI / 2;
    wristRing.position.set(0, -0.25 * scale, 0);
    elbowPivot.add(wristRing);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 14, 12), role === 'player' ? mats.skin : suitMat);
    hand.scale.set(1.15, 0.9, 0.78);
    hand.position.set(0.01 * scale, -0.29 * scale, 0);
    elbowPivot.add(hand);

    // Live humerus & radius/ulna bone struts inside the rotating pivots
    attachBoneStrut(arm, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.29 * scale, 0), 0.78 * scale, skeletonMeshes);
    attachBoneStrut(elbowPivot, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.01 * scale, -0.28 * scale, 0), 0.7 * scale, skeletonMeshes, false, true);

    return { arm, elbowPivot };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);
  const leftArm = leftArmRig.arm;
  const leftElbow = leftArmRig.elbowPivot;
  const rightArm = rightArmRig.arm;
  const rightElbow = rightArmRig.elbowPivot;
  body.add(leftArm, rightArm);

  // Sculpted Curved Katana / Nodachi mounted in articulated right wrist pivot
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.012 * scale, -0.28 * scale, 0.025 * scale);
  const swordLen = role === 'samurai_boss' ? 1.55 : role === 'player' ? 1.05 : 0.85;
  const swordMesh = buildKatanaGroup(mats, swordLen, role === 'samurai_boss' ? 1.3 : 1.0);
  swordPivot.add(swordMesh);
  rightElbow.add(swordPivot);
  attachBoneStrut(
    swordPivot,
    new THREE.Vector3(0.04, 0, 0),
    new THREE.Vector3(swordLen * 0.98, 0.03, 0),
    0.58 * scale,
    skeletonMeshes,
    true,
    true
  );

  // Anatomically Contoured Legs with muscular quadriceps/calf taper, articulated knee pivot & Jika-tabi boots
  const thighGeo = createLimbSegmentGeo(0.078 * scale, 0.072 * scale, 0.056 * scale, 0.42 * scale);
  const shinGeo = createLimbSegmentGeo(0.06 * scale, 0.062 * scale, 0.04 * scale, 0.4 * scale);
  const bootGeo = createShinobiBootGeo(scale);
  const makeLeg = (side: -1 | 1): { leg: THREE.Group; kneePivot: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(0, -0.05 * scale, side * 0.1 * scale);

    const thigh = new THREE.Mesh(thighGeo, suitMat);
    thigh.castShadow = true;
    leg.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.41 * scale, 0);
    leg.add(kneePivot);

    const kneeCop = new THREE.Mesh(
      new THREE.SphereGeometry(0.06 * scale, 14, 10),
      role === 'samurai_boss' ? mats.gold : role === 'enemy' ? mats.enemySuit : mats.brushedSteel
    );
    kneeCop.scale.set(1.12, 1.0, 0.88);
    kneeCop.position.set(0.014 * scale, 0, 0);
    kneePivot.add(kneeCop);

    const shin = new THREE.Mesh(
      shinGeo,
      role === 'samurai_boss' ? mats.samuraiArmor : role === 'enemy' ? mats.enemySuit : mats.brushedSteel
    );
    shin.castShadow = true;
    kneePivot.add(shin);

    const boot = new THREE.Mesh(bootGeo, mats.hair);
    boot.position.set(0.015 * scale, -0.38 * scale, 0);
    boot.castShadow = true;
    kneePivot.add(boot);

    // Live femur, tibia & ankle-to-toe bone struts inside the rotating leg & knee pivots
    attachBoneStrut(leg, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.41 * scale, 0), 0.92 * scale, skeletonMeshes);
    attachBoneStrut(kneePivot, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.38 * scale, 0), 0.8 * scale, skeletonMeshes, false, true);
    attachBoneStrut(kneePivot, new THREE.Vector3(0, -0.38 * scale, 0), new THREE.Vector3(0.14 * scale, -0.42 * scale, 0), 0.56 * scale, skeletonMeshes, false, true);

    return { leg, kneePivot };
  };
  const leftLegRig = makeLeg(-1);
  const rightLegRig = makeLeg(1);
  const leftLeg = leftLegRig.leg;
  const leftKnee = leftLegRig.kneePivot;
  const rightLeg = rightLegRig.leg;
  const rightKnee = rightLegRig.kneePivot;
  body.add(leftLeg, rightLeg);

  // Spine, pelvis girdle, clavicles, skull & cloak hierarchical bone struts
  attachBoneStrut(body, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.34 * scale, 0), 1.05 * scale, skeletonMeshes, true);
  attachBoneStrut(body, new THREE.Vector3(0, 0.34 * scale, 0), new THREE.Vector3(0, 0.67 * scale, 0), 1.0 * scale, skeletonMeshes, true);
  attachBoneStrut(body, new THREE.Vector3(0, 0.54 * scale, 0), new THREE.Vector3(0, 0.54 * scale, -0.23 * scale), 0.78 * scale, skeletonMeshes, true);
  attachBoneStrut(body, new THREE.Vector3(0, 0.54 * scale, 0), new THREE.Vector3(0, 0.54 * scale, 0.23 * scale), 0.78 * scale, skeletonMeshes, true);
  attachBoneStrut(body, new THREE.Vector3(0, -0.04 * scale, 0), new THREE.Vector3(0, -0.05 * scale, -0.1 * scale), 0.82 * scale, skeletonMeshes, true);
  attachBoneStrut(body, new THREE.Vector3(0, -0.04 * scale, 0), new THREE.Vector3(0, -0.05 * scale, 0.1 * scale), 0.82 * scale, skeletonMeshes, true);
  attachBoneStrut(head, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.24 * scale, 0), 0.9 * scale, skeletonMeshes, true, true);
  attachBoneStrut(head, new THREE.Vector3(0, 0.12 * scale, 0), new THREE.Vector3(0.14 * scale, 0.11 * scale, 0), 0.55 * scale, skeletonMeshes, true, true);
  attachBoneStrut(capeSeg1, new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.09 * scale, -capeL1, 0), 0.58 * scale, skeletonMeshes, true);
  attachBoneStrut(capeSeg2, new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.06 * scale, -capeL2, 0), 0.52 * scale, skeletonMeshes, true, true);

  return {
    root,
    body,
    head,
    leftArm,
    leftElbow,
    rightArm,
    rightElbow,
    leftLeg,
    leftKnee,
    rightLeg,
    rightKnee,
    swordPivot,
    capeSeg1,
    capeSeg2,
    crownMesh,
    skeletonMeshes,
    contactShadow,
    role,
  };
}

function setSkeletonVisibility(rig: CharacterRig3D, visible: boolean): void {
  for (let i = 0; i < rig.skeletonMeshes.length; i++) {
    rig.skeletonMeshes[i].visible = visible;
  }
}

export function posePlayerRig(
  rig: CharacterRig3D,
  p: Player,
  wx: number,
  wy: number,
  wz: number,
  time: number,
  showSkeleton: boolean
): void {
  rig.root.position.set(wx, wy, wz);
  rig.root.rotation.y = -p.yaw;
  setSkeletonVisibility(rig, showSkeleton);
  if (rig.crownMesh) rig.crownMesh.visible = p.hasCrown;

  // Dynamic cape billow proportional to 3D run speed & air momentum
  const horizSpeed = Math.hypot(p.vx, p.vz);
  const speedNorm = Math.min(1, Math.hypot(horizSpeed, p.vy * 0.4) / 480);
  const flutter = Math.sin(time * 13.5 + p.x * 0.04) * 0.18 * (0.35 + speedNorm);
  rig.capeSeg1.rotation.z = -(0.28 + speedNorm * 0.85 + flutter);
  rig.capeSeg2.rotation.z = -(0.18 + speedNorm * 0.42 + Math.sin(time * 16 + p.x * 0.05) * 0.24);

  // Reset base pose & all joint axes cleanly
  rig.contactShadow.visible = true;
  rig.body.position.set(0, 0.9, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0.24);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0.24);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  rig.swordPivot.rotation.set(0, 0, -0.35);

  const act = p.action;
  if (act === 'run' || act === 'dash') {
    const s = Math.sin(p.runCycle);
    const c = Math.cos(p.runCycle);
    const lean = act === 'dash' ? 0.68 : 0.3;
    rig.body.rotation.z = -lean;
    rig.body.position.y = (act === 'dash' ? 0.78 : 0.86) + Math.abs(c) * (act === 'dash' ? 0.04 : 0.09);
    if (act === 'dash') {
      rig.head.rotation.z = 0.28;
      rig.leftLeg.rotation.z = 0.95;
      rig.leftKnee.rotation.z = -0.85;
      rig.rightLeg.rotation.z = -1.05;
      rig.rightKnee.rotation.z = -0.45;
      rig.leftArm.rotation.z = -1.25;
      rig.leftElbow.rotation.z = 0.15;
      rig.rightArm.rotation.z = -1.38;
      rig.rightElbow.rotation.z = 0.12;
      rig.swordPivot.rotation.z = -1.85;
    } else {
      rig.leftLeg.rotation.z = s * 0.96 + 0.12;
      rig.leftKnee.rotation.z = -Math.max(0.15, (c + 0.55) * 1.05);
      rig.rightLeg.rotation.z = -s * 0.96 + 0.12;
      rig.rightKnee.rotation.z = -Math.max(0.15, (-c + 0.55) * 1.05);
      rig.leftArm.rotation.z = -s * 0.78 + 0.16;
      rig.leftElbow.rotation.z = 0.95;
      rig.rightArm.rotation.z = s * 0.5 - 0.62;
      rig.rightElbow.rotation.z = 0.38;
      rig.swordPivot.rotation.z = -1.72;
    }
  } else if (act === 'jump') {
    rig.body.rotation.z = -0.22;
    rig.head.rotation.z = 0.1;
    rig.leftLeg.rotation.z = 1.08;
    rig.leftKnee.rotation.z = -1.32;
    rig.rightLeg.rotation.z = -0.48;
    rig.rightKnee.rotation.z = -0.78;
    rig.leftArm.rotation.z = 0.85;
    rig.leftElbow.rotation.z = 0.88;
    rig.rightArm.rotation.z = -0.75;
    rig.rightElbow.rotation.z = 0.45;
    rig.swordPivot.rotation.z = -1.35;
  } else if (act === 'double_jump') {
    // Tight tucked forward aerial somersault ball
    rig.body.position.y = 0.94;
    rig.body.rotation.z = -((time * 22) % (Math.PI * 2));
    rig.head.rotation.z = -0.35;
    rig.leftLeg.rotation.z = 1.38;
    rig.leftKnee.rotation.z = -1.75;
    rig.rightLeg.rotation.z = 1.18;
    rig.rightKnee.rotation.z = -1.68;
    rig.leftArm.rotation.z = 1.12;
    rig.leftElbow.rotation.z = 1.15;
    rig.rightArm.rotation.z = -0.85;
    rig.rightElbow.rotation.z = 0.95;
    rig.swordPivot.rotation.z = -1.75;
  } else if (act === 'backflip') {
    // Crisp evasive reverse shinobi back-tuck while keeping eye-line forward
    rig.body.position.y = 0.98;
    const spin = ((0.32 - Math.max(0, p.backflipTimer)) / 0.32) * Math.PI * 2;
    rig.body.rotation.z = spin;
    rig.head.rotation.z = -0.25;
    rig.leftLeg.rotation.z = 1.28;
    rig.leftKnee.rotation.z = -1.65;
    rig.rightLeg.rotation.z = 0.98;
    rig.rightKnee.rotation.z = -1.52;
    rig.leftArm.rotation.z = 1.05;
    rig.leftElbow.rotation.z = 1.1;
    rig.rightArm.rotation.z = 0.72;
    rig.rightElbow.rotation.z = 0.95;
    rig.swordPivot.rotation.z = -1.1;
  } else if (act === 'fall') {
    rig.body.rotation.z = -0.14;
    rig.head.rotation.z = -0.12;
    rig.leftLeg.rotation.z = 0.48;
    rig.leftKnee.rotation.z = -0.62;
    rig.rightLeg.rotation.z = -0.32;
    rig.rightKnee.rotation.z = -0.82;
    rig.leftArm.rotation.z = 0.72;
    rig.leftElbow.rotation.z = 0.55;
    rig.rightArm.rotation.z = 0.92;
    rig.rightElbow.rotation.z = 0.55;
    rig.swordPivot.rotation.z = -0.85;
  } else if (act === 'slide') {
    rig.body.position.y = 0.39;
    rig.body.rotation.z = 1.02;
    rig.head.rotation.z = -0.45;
    rig.leftLeg.rotation.z = -1.18;
    rig.leftKnee.rotation.z = -0.1;
    rig.rightLeg.rotation.z = -0.18;
    rig.rightKnee.rotation.z = -1.52;
    rig.leftArm.rotation.z = 0.55;
    rig.leftElbow.rotation.z = 0.82;
    rig.rightArm.rotation.z = -0.95;
    rig.rightElbow.rotation.z = 0.32;
    rig.swordPivot.rotation.z = -1.45;
  } else if (act === 'vault') {
    const vt = Math.max(0, Math.min(1, p.vaultTimer / 0.34));
    rig.body.position.y = 1.08;
    rig.body.rotation.z = -(0.65 + (1 - vt) * Math.PI * 1.35);
    rig.leftLeg.rotation.z = -0.82;
    rig.leftKnee.rotation.z = -1.28;
    rig.rightLeg.rotation.z = -0.45;
    rig.rightKnee.rotation.z = -0.95;
    rig.leftArm.rotation.z = 1.15;
    rig.leftElbow.rotation.z = 0.25;
    rig.rightArm.rotation.z = 0.88;
    rig.rightElbow.rotation.z = 0.28;
    rig.swordPivot.rotation.z = -1.55;
  } else if (act === 'wall_slide') {
    rig.contactShadow.visible = false;
    rig.body.position.y = 0.88;
    rig.body.rotation.z = 0.14;
    rig.body.rotation.y = 0.25;
    rig.head.rotation.z = -0.15;
    rig.leftArm.rotation.z = 1.92;
    rig.leftElbow.rotation.z = 0.72;
    rig.rightArm.rotation.z = -0.88;
    rig.rightElbow.rotation.z = 0.58;
    rig.leftLeg.rotation.z = 1.15;
    rig.leftKnee.rotation.z = -1.35;
    rig.rightLeg.rotation.z = -0.22;
    rig.rightKnee.rotation.z = -0.55;
    rig.swordPivot.rotation.z = -1.35;
  } else if (act === 'ledge_mantle') {
    const mt = 1 - Math.max(0, Math.min(1, p.mantleTimer / 0.18));
    rig.body.position.y = 0.72 + mt * 0.24;
    rig.body.rotation.z = -0.45 - mt * 0.28;
    rig.leftArm.rotation.z = 1.85 - mt * 1.55;
    rig.leftElbow.rotation.z = 0.65;
    rig.rightArm.rotation.z = 1.75 - mt * 1.45;
    rig.rightElbow.rotation.z = 0.65;
    rig.leftLeg.rotation.z = 0.98 * mt + 0.4;
    rig.leftKnee.rotation.z = -1.32;
    rig.rightLeg.rotation.z = -0.4 + mt * 0.65;
    rig.rightKnee.rotation.z = -0.68;
    rig.swordPivot.rotation.z = -1.6;
  } else if (act === 'climb') {
    const s = Math.sin(p.runCycle * 1.4);
    rig.body.rotation.z = -0.08;
    rig.leftLeg.rotation.z = 0.5 + s * 0.52;
    rig.leftKnee.rotation.z = -(0.95 - s * 0.35);
    rig.rightLeg.rotation.z = 0.5 - s * 0.52;
    rig.rightKnee.rotation.z = -(0.95 + s * 0.35);
    rig.leftArm.rotation.z = 1.45 + s * 0.55;
    rig.leftElbow.rotation.z = 0.62;
    rig.rightArm.rotation.z = 1.45 - s * 0.55;
    rig.rightElbow.rotation.z = 0.62;
    rig.swordPivot.rotation.z = -1.65;
  } else if (act === 'dive_slash') {
    rig.body.position.y = 0.94;
    rig.body.rotation.z = -0.85;
    rig.head.rotation.z = 0.22;
    rig.rightArm.rotation.z = -1.28;
    rig.rightElbow.rotation.z = 0.14;
    rig.leftArm.rotation.z = -1.05;
    rig.leftElbow.rotation.z = 0.25;
    rig.leftLeg.rotation.z = 0.92;
    rig.leftKnee.rotation.z = -0.95;
    rig.rightLeg.rotation.z = 0.42;
    rig.rightKnee.rotation.z = -1.05;
    rig.swordPivot.rotation.z = -1.52;
    rig.capeSeg1.rotation.z = 0.85;
    rig.capeSeg2.rotation.z = 0.55;
  } else if (act === 'parry') {
    rig.body.position.y = 0.84;
    rig.body.rotation.z = 0.08;
    rig.body.rotation.y = 0.35;
    rig.rightArm.rotation.set(0.38, 0.25, 1.05);
    rig.rightElbow.rotation.z = 0.78;
    rig.leftArm.rotation.set(-0.28, 0, 0.88);
    rig.leftElbow.rotation.z = 0.92;
    rig.swordPivot.rotation.set(0.35, 0, 0.72);
    rig.leftLeg.rotation.z = 0.62;
    rig.leftKnee.rotation.z = -0.52;
    rig.rightLeg.rotation.z = -0.55;
    rig.rightKnee.rotation.z = -0.35;
  } else if (act === 'clash') {
    const tremor = Math.sin(time * 55) * 0.06;
    rig.body.position.y = 0.82;
    rig.body.rotation.z = 0.26 + tremor;
    rig.body.rotation.y = -0.35;
    rig.rightArm.rotation.set(0.25, 0, 1.25 + tremor);
    rig.rightElbow.rotation.z = 0.62;
    rig.leftArm.rotation.z = 0.95;
    rig.leftElbow.rotation.z = 0.75;
    rig.swordPivot.rotation.set(0.2, 0, 0.55);
    rig.leftLeg.rotation.z = 0.68;
    rig.leftKnee.rotation.z = -0.58;
    rig.rightLeg.rotation.z = -0.62;
    rig.rightKnee.rotation.z = -0.38;
  } else if (act === 'kick') {
    const kt = 1 - Math.max(0, Math.min(1, p.slashTimer / 0.24));
    rig.body.position.y = 1.02;
    rig.body.rotation.y = kt * Math.PI * 2;
    rig.body.rotation.z = 0.32;
    rig.leftLeg.rotation.z = 1.56;
    rig.leftKnee.rotation.z = -0.06;
    rig.rightLeg.rotation.z = -0.58;
    rig.rightKnee.rotation.z = -0.45;
    rig.leftArm.rotation.z = -0.95;
    rig.leftElbow.rotation.z = 0.85;
    rig.rightArm.rotation.z = 0.95;
    rig.rightElbow.rotation.z = 0.95;
    rig.swordPivot.rotation.z = -1.6;
  } else if (act === 'slash' || act === 'slash_up') {
    const isUpper = p.slashCombo === 1;
    const isKick = p.slashCombo === 2;
    const t = Math.max(0, Math.min(1, p.slashTimer / (isKick ? 0.24 : 0.19)));
    rig.body.position.y = 0.86 + Math.sin(t * Math.PI) * 0.05;
    rig.body.rotation.z = -0.42 + t * 0.28;
    rig.body.rotation.y = (0.5 - t) * 1.45 * (isUpper ? -1 : 1);
    rig.rightArm.rotation.z = 1.65 - t * 2.85;
    rig.rightArm.rotation.x = isUpper ? 0.52 : -0.28;
    rig.rightElbow.rotation.z = 0.08 + t * 0.35;
    rig.swordPivot.rotation.z = isUpper ? 1.65 - t * 2.1 : 0.45 - t * 3.15;
    rig.leftArm.rotation.z = -0.85 + t * 0.3;
    rig.leftElbow.rotation.z = 0.55;
    rig.leftLeg.rotation.z = 0.82;
    rig.leftKnee.rotation.z = -0.72;
    rig.rightLeg.rotation.z = -0.72;
    rig.rightKnee.rotation.z = -0.18;
  } else if (act === 'throw') {
    rig.body.rotation.z = -0.25;
    rig.body.rotation.y = -0.4;
    rig.rightArm.rotation.z = 1.42;
    rig.rightElbow.rotation.z = 0.12;
    rig.leftArm.rotation.z = -0.65;
    rig.leftElbow.rotation.z = 0.55;
    rig.leftLeg.rotation.z = 0.58;
    rig.leftKnee.rotation.z = -0.44;
    rig.rightLeg.rotation.z = -0.48;
    rig.rightKnee.rotation.z = -0.24;
  } else if (act === 'swim') {
    const hSpeed = Math.hypot(p.vx, p.vz);
    const moveFactor = Math.min(1, (hSpeed + Math.abs(p.vy) * 0.6) / 140);
    const stroke = time * (3.6 + moveFactor * 4.2);
    const divePitch = Math.max(-0.55, Math.min(0.55, p.vy * 0.0022));
    rig.body.position.y = 0.08 + Math.sin(time * 3.4) * 0.06;
    rig.body.rotation.z = -(0.35 + moveFactor * 1.08 + divePitch);
    rig.body.rotation.x = Math.sin(stroke) * (0.06 + moveFactor * 0.14);
    rig.head.rotation.z = 0.25 + moveFactor * 0.68;
    rig.leftArm.rotation.z = 0.55 + moveFactor * 0.75 + Math.sin(stroke) * (0.45 + moveFactor * 0.75);
    rig.leftElbow.rotation.z = 0.38 + Math.max(0, Math.cos(stroke)) * 0.55;
    rig.rightArm.rotation.z = 0.55 + moveFactor * 0.75 - Math.sin(stroke) * (0.45 + moveFactor * 0.75);
    rig.rightElbow.rotation.z = 0.38 + Math.max(0, -Math.cos(stroke)) * 0.55;
    rig.leftLeg.rotation.z = Math.sin(stroke * 1.55) * (0.2 + moveFactor * 0.28);
    rig.leftKnee.rotation.z = -0.28;
    rig.rightLeg.rotation.z = -Math.sin(stroke * 1.55) * (0.2 + moveFactor * 0.28);
    rig.rightKnee.rotation.z = -0.28;
    rig.swordPivot.rotation.z = -1.9;
    rig.capeSeg1.rotation.z = -0.18 + Math.sin(time * 6) * 0.12;
    rig.capeSeg2.rotation.z = -0.12 + Math.cos(time * 6) * 0.14;
    rig.contactShadow.visible = false;
  } else {
    rig.contactShadow.visible = true;
    const b = Math.sin(time * 3.1) * 0.035;
    rig.body.position.y = 0.88 + b;
    rig.leftLeg.rotation.z = 0.34;
    rig.leftKnee.rotation.z = -0.38;
    rig.rightLeg.rotation.z = -0.32;
    rig.rightKnee.rotation.z = -0.28;
    rig.leftArm.rotation.z = 0.26 + b * 1.5;
    rig.leftElbow.rotation.z = 0.88;
    rig.rightArm.rotation.z = -0.24 - b * 1.5;
    rig.rightElbow.rotation.z = 0.72;
    rig.swordPivot.rotation.z = -0.88;
  }
}

export function poseEnemyRig(
  rig: CharacterRig3D,
  e: EnemyNinja,
  wx: number,
  wy: number,
  wz: number,
  time: number,
  showSkeleton: boolean
): void {
  rig.root.position.set(wx, wy, wz);
  rig.root.rotation.y = -e.yaw;
  setSkeletonVisibility(rig, showSkeleton);
  rig.root.visible = e.state !== 'dead' || e.deathTimer > 0;

  rig.body.position.set(0, 0.86, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0.25);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0.25);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  rig.swordPivot.rotation.set(0, 0, -0.35);

  if (e.state === 'dead') {
    rig.body.rotation.z = 1.45;
    rig.body.position.y = 0.25;
    rig.leftKnee.rotation.z = -0.45;
    rig.rightKnee.rotation.z = -0.25;
    return;
  }

  const speedNorm = Math.min(1, Math.hypot(e.vx, e.vz) / 350);
  rig.capeSeg1.rotation.z = -(0.22 + speedNorm * 0.78 + Math.sin(time * 12 + e.id) * 0.15);
  rig.capeSeg2.rotation.z = -(0.16 + speedNorm * 0.36);

  if (e.stunTimer > 0) {
    rig.body.rotation.z = 0.45;
    rig.head.rotation.z = 0.25;
    rig.leftArm.rotation.z = 0.95;
    rig.leftElbow.rotation.z = 0.65;
    rig.rightArm.rotation.z = -0.65;
    rig.leftLeg.rotation.z = 0.42;
    rig.leftKnee.rotation.z = -0.48;
    rig.rightLeg.rotation.z = -0.45;
    rig.rightKnee.rotation.z = -0.32;
    rig.swordPivot.rotation.z = -0.2;
  } else if (e.onLadderId !== null) {
    const s = Math.sin(e.runCycle * 1.3);
    rig.body.rotation.z = -0.08;
    rig.leftLeg.rotation.z = 0.45 + s * 0.52;
    rig.leftKnee.rotation.z = -(0.88 - s * 0.3);
    rig.rightLeg.rotation.z = 0.45 - s * 0.52;
    rig.rightKnee.rotation.z = -(0.88 + s * 0.3);
    rig.leftArm.rotation.z = 1.4 + s * 0.5;
    rig.leftElbow.rotation.z = 0.55;
    rig.rightArm.rotation.z = 1.4 - s * 0.5;
    rig.rightElbow.rotation.z = 0.55;
    rig.swordPivot.rotation.z = -1.6;
  } else if (!e.onGround) {
    if (e.vaultTimer > 0) {
      rig.body.position.y = 0.95;
      rig.body.rotation.z = -((time * 16 + e.id) % (Math.PI * 2));
      rig.leftLeg.rotation.z = 1.22;
      rig.leftKnee.rotation.z = -1.45;
      rig.rightLeg.rotation.z = 0.95;
      rig.rightKnee.rotation.z = -1.32;
      rig.leftArm.rotation.z = 0.95;
      rig.leftElbow.rotation.z = 0.88;
      rig.rightArm.rotation.z = -0.75;
    } else {
      rig.body.rotation.z = -0.24;
      rig.leftLeg.rotation.z = 0.98;
      rig.leftKnee.rotation.z = -1.25;
      rig.rightLeg.rotation.z = -0.48;
      rig.rightKnee.rotation.z = -0.72;
      rig.leftArm.rotation.z = 0.72;
      rig.rightArm.rotation.z = -0.78;
      rig.swordPivot.rotation.z = -1.4;
    }
  } else if (e.state === 'telegraph') {
    rig.body.rotation.z = 0.12;
    rig.rightArm.rotation.z = 2.05;
    rig.rightElbow.rotation.z = 0.35;
    rig.swordPivot.rotation.z = 0.8;
    rig.leftLeg.rotation.z = 0.44;
    rig.leftKnee.rotation.z = -0.42;
    rig.rightLeg.rotation.z = -0.34;
    rig.rightKnee.rotation.z = -0.24;
  } else if (e.state === 'attack') {
    rig.body.rotation.z = -0.38;
    rig.rightArm.rotation.z = 0.15;
    rig.rightElbow.rotation.z = 0.14;
    rig.swordPivot.rotation.z = -0.5;
    rig.leftLeg.rotation.z = 0.65;
    rig.leftKnee.rotation.z = -0.52;
    rig.rightLeg.rotation.z = -0.55;
    rig.rightKnee.rotation.z = -0.2;
  } else {
    rig.body.rotation.z = -0.24 * speedNorm;
    const s = Math.sin(e.runCycle) * (0.3 + speedNorm * 0.65);
    const c = Math.cos(e.runCycle);
    rig.leftLeg.rotation.z = s;
    rig.leftKnee.rotation.z = -Math.max(0.15, (c + 0.5) * 0.9 * speedNorm);
    rig.rightLeg.rotation.z = -s;
    rig.rightKnee.rotation.z = -Math.max(0.15, (-c + 0.5) * 0.9 * speedNorm);
    rig.leftArm.rotation.z = -s * 0.65;
    rig.leftElbow.rotation.z = 0.72;
    rig.rightArm.rotation.z = s * 0.45 - 0.42;
    rig.swordPivot.rotation.z = -1.25;
  }
}

export function poseBossRig(
  rig: CharacterRig3D,
  b: SamuraiBoss,
  wx: number,
  wy: number,
  wz: number,
  time: number,
  showSkeleton: boolean
): void {
  rig.root.position.set(wx, wy, wz);
  rig.root.rotation.y = -b.yaw;
  setSkeletonVisibility(rig, showSkeleton);
  rig.body.position.y = 1.24;
  rig.body.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0.35);
  rig.rightElbow.rotation.set(0, 0, 0.35);
  rig.leftKnee.rotation.set(0, 0, -0.25);
  rig.rightKnee.rotation.set(0, 0, -0.25);
  rig.capeSeg1.rotation.z = -(0.28 + Math.sin(time * 8) * 0.14);
  rig.capeSeg2.rotation.z = -(0.18 + Math.sin(time * 9.5) * 0.18);

  if (b.state === 'telegraph') {
    rig.body.rotation.z = 0.18;
    rig.rightArm.rotation.z = 2.35;
    rig.rightElbow.rotation.z = 0.45;
    rig.swordPivot.rotation.z = 0.72;
    rig.leftArm.rotation.z = 1.1;
    rig.leftLeg.rotation.z = 0.38;
    rig.leftKnee.rotation.z = -0.35;
    rig.rightLeg.rotation.z = -0.28;
  } else if (b.state === 'slash' || b.state === 'heavy_slash') {
    rig.body.rotation.z = -0.4;
    rig.rightArm.rotation.z = 0.05;
    rig.rightElbow.rotation.z = 0.14;
    rig.swordPivot.rotation.z = -0.55;
    rig.leftLeg.rotation.z = 0.65;
    rig.leftKnee.rotation.z = -0.48;
    rig.rightLeg.rotation.z = -0.52;
  } else if (b.state === 'clash' || b.state === 'stun') {
    rig.body.rotation.z = 0.32;
    rig.rightArm.rotation.z = 1.5;
    rig.rightElbow.rotation.z = 0.65;
    rig.swordPivot.rotation.z = 1.0;
    rig.leftKnee.rotation.z = -0.48;
  } else {
    const moving = Math.hypot(b.vx, b.vz) > 25 ? 0.75 : 0.06;
    const s = Math.sin(b.runCycle * 0.9) * moving;
    rig.body.rotation.z = -moving * 0.14;
    rig.leftLeg.rotation.z = s;
    rig.leftKnee.rotation.z = -Math.max(0.18, s * 0.6 + 0.25);
    rig.rightLeg.rotation.z = -s;
    rig.rightKnee.rotation.z = -Math.max(0.18, -s * 0.6 + 0.25);
    rig.leftArm.rotation.z = -s * 0.4 + 0.25;
    rig.rightArm.rotation.z = s * 0.3 - 0.35;
    rig.swordPivot.rotation.z = -0.95;
  }
}
