import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createCharacterRig3D,
  createCrownGroup,
  poseBossRig,
  poseEnemyRig,
  posePlayerRig,
  type CharacterRig3D,
} from './actors3d';
import { createMaterials3D, type Materials3D } from './materials3d';
import {
  createArchedBridgeGeo,
  createBeveledSlabGeo,
  createCurvedPagodaRoofGeo,
  createGnarledBranchGeo,
  createWorldUvBoxGeo,
  createWorldUvCylinderGeo,
  disposeHiPolyGeo,
  getSharedExhaustHoodGeo,
  getSharedFoliageCloudGeo,
  getSharedGourdGeo,
  getSharedLanternOrbGeo,
  getSharedShurikenGeo,
  getSharedTeapotGeo,
  getSharedToroPostGeo,
  getSharedToroRoofGeo,
  getSharedVaseGeo,
} from './hiPolyGeo';
import { PlanarReflectorRig } from './planarReflect';
import { populateProceduralScatter } from './scatter3d';
import { populateWorldDetails } from './worldDetail3d';
import type { RenderScene } from './renderer';
import type { DestructibleObject, Platform } from './types';

export type CameraMode3D = 'sekiro' | 'angled' | 'side';

const SCALE = 0.025; // 40px = 1 meter
const BASE_Y_PX = 470;
const toWX = (x: number): number => x * SCALE;
const toWY = (y: number): number => (BASE_Y_PX - y) * SCALE;
const toWZ = (z: number): number => z * SCALE;

export function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _pColor = new THREE.Color();

function makeGlowConeMaterial(colorHex: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function makeVolumetricBeam(
  topR: number,
  botR: number,
  height: number,
  colorHex: number,
  opacity: number
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(topR, botR, height, 14, 1, true);
  // Shift geometry so pivot sits cleanly at top edge
  geo.translate(0, -height * 0.5, 0);
  const mesh = new THREE.Mesh(geo, makeGlowConeMaterial(colorHex, opacity));
  mesh.renderOrder = 4;
  return mesh;
}

export class GameRenderer3D {
  public readonly isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mats: Materials3D;
  private pmremEnvTex: THREE.Texture | null = null;

  private keyLight: THREE.DirectionalLight;
  private lanternLights: THREE.PointLight[] = [];
  private crownLight: THREE.PointLight;
  private skyMesh: THREE.Mesh;

  private worldGroup = new THREE.Group();
  private reflectiveGroup = new THREE.Group();
  private planarReflector: PlanarReflectorRig;
  private wetRoofMat: THREE.ShaderMaterial;
  private wetPuddleMat: THREE.ShaderMaterial;
  private gorgeRiverReflectMat: THREE.ShaderMaterial | null = null;
  private riverReflectMat: THREE.ShaderMaterial | null = null;
  private rainSplashMat: THREE.ShaderMaterial;
  private reflectiveRainMat: THREE.ShaderMaterial;
  private wetSurfaceZones: Array<{ x1: number; x2: number; y: number; halfZ: number }> = [];
  private visibleZonesCache: Array<{ x1: number; x2: number; y: number; halfZ: number }> = [];
  private smoothReflectY = 0;
  private levelBuiltKey = '';
  private lanternMeshes: Array<{ group: THREE.Group; x: number; y: number; phase: number; color: 'amber' | 'vermilion' }> = [];
  private bannerMeshes: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  private destructibleMeshes = new Map<number, THREE.Object3D>();
  private pickupMeshes = new Map<number, THREE.Object3D>();
  private crownPivot: THREE.Group | null = null;
  private crownBeamMesh: THREE.Mesh | null = null;
  private crownRingMesh: THREE.Mesh | null = null;
  private waterfallStreaks: THREE.Mesh | null = null;
  private splashGroup: THREE.Group | null = null;

  // Dynamic character rigs
  private playerRig: CharacterRig3D;
  private enemyRigs = new Map<number, CharacterRig3D>();
  private bossRig: CharacterRig3D;

  // Pooled dynamic objects
  private shurikenPool: THREE.Group[] = [];
  private slashPool: THREE.Mesh[] = [];
  private debrisPool: THREE.Mesh[] = [];
  private afterimagePool: Array<{ group: THREE.Group; body: THREE.Group; mat: THREE.MeshBasicMaterial }> = [];
  private afterimageGeos: THREE.BufferGeometry[] = [];
  private particleInstanced: THREE.InstancedMesh;
  private maxParticles = 240;

  // Planar-reflective falling 3D raindrops & rooftop/river raindrop splash rings
  private rainInstanced: THREE.InstancedMesh;
  private rainCount: number;
  private splashRingInstanced: THREE.InstancedMesh;
  private splashRingCount: number;
  private splashRingAges: THREE.InstancedBufferAttribute;

  // Grapple line & glowing anchor diamond
  private grappleLine: THREE.Line;
  private grappleAnchorMesh: THREE.Mesh;

  // Smooth third-person camera state
  public cameraMode: CameraMode3D = 'sekiro';
  private smoothCamPos = new THREE.Vector3(-4, 4.2, 11.5);
  private smoothLook = new THREE.Vector3(2, 1.4, 0);
  private smoothYawBias = 1;
  private camInitialized = false;
  private viewportW = 1280;
  private viewportH = 720;
  private projectedLock = { x: 0, y: 0, visible: false };

  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x091020);
    this.scene.fog = new THREE.FogExp2(0x0b1526, 0.0135);

    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.25, 220);

    // Procedural studio environment map for crisp metallic reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnvTex;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.mats = createMaterials3D(this.renderer, this.isSoftwareGl);
    this.planarReflector = new PlanarReflectorRig(this.renderer, this.isSoftwareGl);
    this.wetRoofMat = this.planarReflector.createWetRoofMaterial(false);
    this.wetPuddleMat = this.planarReflector.createWetRoofMaterial(true);
    this.rainSplashMat = this.planarReflector.createRainSplashRingMaterial();
    this.reflectiveRainMat = this.planarReflector.createReflectiveRainMaterial();

    // Sky dome gradient + glowing moon disc
    this.skyMesh = this.createSkyDome();
    this.scene.add(this.skyMesh);

    // Balanced nocturnal 3-point lighting rig
    const hemi = new THREE.HemisphereLight(0x6e9bd6, 0x1e2436, 0.92);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xc2dcff, 1.85);
    this.keyLight.position.set(16, 26, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 1.5;
    this.keyLight.shadow.camera.far = 75;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle cool back rim light so silhouettes pop cleanly against the dark night sky
    const rim = new THREE.DirectionalLight(0x7cb6f5, 0.72);
    rim.position.set(-14, 12, -22);
    this.scene.add(rim);

    // Pooled warm lantern point lights (only 3 closest activated around camera for speed)
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffa94d, 4.5, 16, 1.5);
      pl.position.set(0, -100, 0);
      this.scene.add(pl);
      this.lanternLights.push(pl);
    }

    // Dedicated Crown pedestal glow light
    this.crownLight = new THREE.PointLight(0xffd066, 6.0, 18, 1.5);
    this.crownLight.position.set(0, -100, 0);
    this.scene.add(this.crownLight);

    // Majestic far snow-capped mountains and realistic Japanese background architecture
    this.buildRealisticEnvironmentAndMountains();

    this.scene.add(this.worldGroup);
    this.scene.add(this.reflectiveGroup);

    // Hero & Boss rigs
    this.playerRig = createCharacterRig3D('player', this.mats);
    this.scene.add(this.playerRig.root);

    this.bossRig = createCharacterRig3D('samurai_boss', this.mats);
    this.bossRig.root.visible = false;
    this.scene.add(this.bossRig.root);

    // High-poly beveled 4-point throwing Shuriken pool
    const shBladeGeo = getSharedShurikenGeo();
    const shRingGeo = new THREE.TorusGeometry(0.04, 0.008, 8, 16);
    for (let i = 0; i < 20; i++) {
      const g = new THREE.Group();
      const star = new THREE.Mesh(shBladeGeo, this.mats.blade);
      const hub = new THREE.Mesh(shRingGeo, this.mats.gold);
      g.add(star, hub);
      g.visible = false;
      this.scene.add(g);
      this.shurikenPool.push(g);
    }

    // Katana slash crescent ribbon pool
    const slashGeo = new THREE.TorusGeometry(1.18, 0.095, 6, 18, Math.PI * 0.92);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: 0xe6f4ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(slashGeo, m);
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.slashPool.push(mesh);
    }

    // Real 3D tumbling debris pool
    const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 64; i++) {
      const dm = new THREE.Mesh(
        debrisGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.15 })
      );
      dm.visible = false;
      dm.castShadow = !this.isSoftwareGl;
      this.scene.add(dm);
      this.debrisPool.push(dm);
    }

    // Translucent 3D Shinobi Shadow Afterimage trail pool (dash, grapple, backflip, vault, dive slash)
    const ghostTorsoGeo = new THREE.CapsuleGeometry(0.18, 0.56, 4, 10);
    const ghostHeadGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const ghostCapeGeo = new THREE.BoxGeometry(0.08, 0.72, 0.36);
    const ghostBladeGeo = new THREE.BoxGeometry(0.85, 0.04, 0.04);
    this.afterimageGeos.push(ghostTorsoGeo, ghostHeadGeo, ghostCapeGeo, ghostBladeGeo);
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const body = new THREE.Group();
      body.position.y = 0.88;
      const mat = new THREE.MeshBasicMaterial({
        color: 0x9ec4e8,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const torso = new THREE.Mesh(ghostTorsoGeo, mat);
      const head = new THREE.Mesh(ghostHeadGeo, mat);
      head.position.y = 0.46;
      const cape = new THREE.Mesh(ghostCapeGeo, mat);
      cape.position.set(-0.28, -0.05, 0);
      cape.rotation.z = 0.62;
      const blade = new THREE.Mesh(ghostBladeGeo, mat);
      blade.position.set(0.32, 0.04, 0.12);
      blade.rotation.z = -0.35;
      body.add(torso, head, cape, blade);
      g.add(body);
      g.visible = false;
      g.renderOrder = 5;
      this.scene.add(g);
      this.afterimagePool.push({ group: g, body, mat });
    }

    // Instanced particle burst pool
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstanced.frustumCulled = false;
    this.particleInstanced.count = 0;
    this.scene.add(this.particleInstanced);

    // Planar-reflective falling 3D raindrops around camera & scene
    this.rainCount = this.isSoftwareGl ? 200 : 420;
    const dropGeo = new THREE.PlaneGeometry(0.036, 0.88);
    this.rainInstanced = new THREE.InstancedMesh(dropGeo, this.reflectiveRainMat, this.rainCount);
    this.rainInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rainInstanced.frustumCulled = false;
    this.rainInstanced.renderOrder = 5;
    this.reflectiveGroup.add(this.rainInstanced);

    // Planar-reflective concentric raindrop splash ripple rings on wet rooftops & river
    this.splashRingCount = this.isSoftwareGl ? 36 : 72;
    const ringGeo = new THREE.PlaneGeometry(0.95, 0.95);
    const ringAges = new Float32Array(this.splashRingCount);
    this.splashRingAges = new THREE.InstancedBufferAttribute(ringAges, 1);
    this.splashRingAges.setUsage(THREE.DynamicDrawUsage);
    ringGeo.setAttribute('aAge', this.splashRingAges);
    this.splashRingInstanced = new THREE.InstancedMesh(ringGeo, this.rainSplashMat, this.splashRingCount);
    this.splashRingInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashRingInstanced.frustumCulled = false;
    this.splashRingInstanced.renderOrder = 4;
    this.reflectiveGroup.add(this.splashRingInstanced);

    // Grapple cable + glowing diamond anchor
    const grappleGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.grappleLine = new THREE.Line(
      grappleGeo,
      new THREE.LineBasicMaterial({ color: 0xffe28a, linewidth: 2 })
    );
    this.grappleLine.visible = false;
    this.scene.add(this.grappleLine);

    this.grappleAnchorMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({
        color: 0xffe17d,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.grappleAnchorMesh.visible = false;
    this.scene.add(this.grappleAnchorMesh);
  }

  public cycleCameraMode(): CameraMode3D {
    const order: CameraMode3D[] = ['sekiro', 'angled', 'side'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.cameraMode;
  }

  public getProjectedLock(): { x: number; y: number; visible: boolean } {
    return this.projectedLock;
  }

  public setSize(width: number, height: number): void {
    this.viewportW = Math.max(320, width);
    this.viewportH = Math.max(240, height);
    this.camera.aspect = Math.max(0.5, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public getGlContext(): WebGL2RenderingContext | WebGLRenderingContext {
    return this.renderer.getContext();
  }

  public precompile(): void {
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private createSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(165, 32, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uMoonDir: { value: new THREE.Vector3(0.45, 0.36, -0.82).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uMoonDir;

        float rand(vec3 co){
          return fract(sin(dot(co, vec3(12.9898, 78.233, 54.53))) * 43758.5453);
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          
          // High Dynamic Range atmospheric nocturne gradient
          vec3 horizonCol = vec3(0.08, 0.13, 0.22);
          vec3 midCol = vec3(0.04, 0.07, 0.14);
          vec3 zenithCol = vec3(0.012, 0.022, 0.05);
          vec3 col = mix(horizonCol, midCol, smoothstep(0.25, 0.55, h));
          col = mix(col, zenithCol, smoothstep(0.5, 0.95, h));

          // Procedural Milky Way dust band
          float milkyWay = pow(abs(dot(dir, vec3(0.3, 0.8, -0.5))), 3.5) * 0.085;
          col += vec3(0.12, 0.16, 0.24) * milkyWay;

          // HDRI Twinkling Starfield
          float n = rand(floor(dir * 280.0));
          if (n > 0.982) {
            float starGlint = pow((n - 0.982) / 0.018, 2.0);
            col += vec3(0.85, 0.92, 1.0) * starGlint * (0.6 + 0.4 * sin(dir.x * 50.0));
          }

          // Glowing Moon & Atmospheric Halo
          float mDot = max(0.0, dot(dir, uMoonDir));
          float halo = pow(mDot, 16.0) * 0.42 + pow(mDot, 64.0) * 0.55;
          float disc = smoothstep(0.9972, 0.9988, mDot) * 1.35;
          col += vec3(0.82, 0.90, 1.0) * halo;
          col += vec3(0.96, 0.98, 1.0) * disc;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -10;
    return m;
  }

  private buildRealisticEnvironmentAndMountains(): void {
    // 1. Majestic Far Snow-Capped Mountain Ranges (Fuji-style peaks & rugged ridge ranges in far background z: -68 to -98)
    const mountainGeo = new THREE.ConeGeometry(38, 32, 5);
    const mountainMat = new THREE.MeshStandardMaterial({
      color: 0x0b1320,
      roughness: 0.92,
      metalness: 0.05,
    });
    const snowCapGeo = new THREE.ConeGeometry(12, 10, 5);
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xd8e8ff,
      roughness: 0.55,
      metalness: 0.15,
    });

    const mPeaks = [
      { x: -45, z: -82, s: 1.4 },
      { x: 12, z: -94, s: 1.85 }, // Central majestic snowy peak
      { x: 78, z: -88, s: 1.35 },
      { x: 145, z: -76, s: 1.5 },
      { x: 210, z: -85, s: 1.65 },
    ];

    for (const mp of mPeaks) {
      const peakMesh = new THREE.Mesh(mountainGeo, mountainMat);
      peakMesh.position.set(mp.x, -24 + 16 * mp.s, mp.z);
      peakMesh.scale.set(mp.s * 1.5, mp.s, mp.s * 0.9);
      this.scene.add(peakMesh);

      // Glowing moonlit snow cap
      const snow = new THREE.Mesh(snowCapGeo, snowCapMat);
      snow.position.set(mp.x, -24 + 16 * mp.s + 8 * mp.s, mp.z);
      snow.scale.set(mp.s * 0.9, mp.s * 0.8, mp.s * 0.6);
      this.scene.add(snow);
    }

    // 2. Realistic Traditional Japanese Imperial Architecture & Background Pagodas
    const pagodaBaseGeo = new THREE.BoxGeometry(1, 1, 1);
    const pagodaMat = new THREE.MeshStandardMaterial({
      color: 0x141e2f,
      roughness: 0.75,
      metalness: 0.2,
    });
    const roofGeo = createCurvedPagodaRoofGeo(6.5, 1.2, 5.5);

    const pagodas = [
      { x: -28, z: -38, scale: 1.1 },
      { x: 44, z: -42, scale: 1.4 },
      { x: 115, z: -48, scale: 1.25 },
    ];

    for (const pg of pagodas) {
      const pGroup = new THREE.Group();
      pGroup.position.set(pg.x, -16, pg.z);

      // 3 Tiers of Pagoda
      for (let t = 0; t < 3; t++) {
        const tw = (3.8 - t * 0.8) * pg.scale;
        const th = (2.6 - t * 0.4) * pg.scale;
        const ty = t * 2.8 * pg.scale;

        const body = new THREE.Mesh(pagodaBaseGeo, pagodaMat);
        body.position.set(0, ty + th * 0.5, 0);
        body.scale.set(tw, th, tw);
        pGroup.add(body);

        const roof = new THREE.Mesh(roofGeo, this.mats.slateTile);
        roof.position.set(0, ty + th, 0);
        roof.scale.set(pg.scale * (1.3 - t * 0.15), pg.scale, pg.scale * (1.3 - t * 0.15));
        pGroup.add(roof);
      }
      this.scene.add(pGroup);
    }

    // 3. Grounded valley floor & atmospheric lighting shafts
    const valleyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 140),
      new THREE.MeshStandardMaterial({ color: 0x060c16, roughness: 0.96, metalness: 0.04 })
    );
    valleyFloor.rotation.x = -Math.PI / 2;
    valleyFloor.position.set(70, -26, -14);
    this.scene.add(valleyFloor);

    // Volumetric moonlight god-rays slanting across the background mountains and temples
    for (let i = 0; i < 5; i++) {
      const beam = makeVolumetricBeam(1.4, 6.2, 42, 0xbcd8ff, 0.07);
      beam.position.set(-10 + i * 42, 28, -22);
      beam.rotation.z = -0.28;
      this.scene.add(beam);
    }
  }

  private clearWorldGroup(): void {
    const clearGroup = (group: THREE.Group, keepRainAndSplashes: boolean) => {
      for (let i = group.children.length - 1; i >= 0; i--) {
        const obj = group.children[i];
        if (keepRainAndSplashes && (obj === this.rainInstanced || obj === this.splashRingInstanced)) {
          continue;
        }
        group.remove(obj);
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const geo = (child as THREE.Mesh).geometry;
            if (geo && !geo.userData?.shared) geo.dispose();
          }
        });
      }
    };
    clearGroup(this.worldGroup, false);
    clearGroup(this.reflectiveGroup, true);
    this.wetSurfaceZones = [];
    this.lanternMeshes = [];
    this.bannerMeshes = [];
    this.destructibleMeshes.clear();
    this.pickupMeshes.clear();
    this.crownPivot = null;
    this.crownBeamMesh = null;
    this.crownRingMesh = null;
    this.waterfallStreaks = null;
    this.splashGroup = null;
  }

  private findSupportFloorY(wx1: number, wx2: number, ceilingWY: number, s: RenderScene): number {
    let bestY = -Infinity;
    for (const p of s.platforms) {
      if (p.isOneWay) continue;
      const px1 = toWX(p.x);
      const px2 = toWX(p.x + p.w);
      if (px2 < wx1 || px1 > wx2) continue;
      const topY = toWY(p.y);
      if (topY <= ceilingWY + 0.08 && topY > bestY) {
        bestY = topY;
      }
    }
    if (bestY > -Infinity) return bestY;

    const midX = (wx1 + wx2) * 0.5;
    if (s.gorgeRiver && midX >= toWX(s.gorgeRiver.startX) && midX <= toWX(s.gorgeRiver.endX)) {
      return toWY(s.gorgeRiver.waterY) - 2.4;
    }
    if (midX >= toWX(s.river.startX) && midX <= toWX(s.river.endX)) {
      return toWY(s.river.waterY) - 2.4;
    }
    return toWY(BASE_Y_PX + 240);
  }

  private findAdjacentWallSide(
    wx: number,
    yBot: number,
    yTop: number,
    s: RenderScene,
    maxDist = 1.65
  ): { side: -1 | 1; wallX: number } | null {
    let best: { side: -1 | 1; wallX: number; dist: number } | null = null;
    for (const p of s.platforms) {
      if (p.isOneWay || p.isBrokenSpan) continue;
      const px1 = toWX(p.x);
      const px2 = toWX(p.x + p.w);
      const pTop = toWY(p.y);
      // Wall must span up near ladder top and extend below ladder bottom
      if (pTop < yTop - 0.35) continue;

      const dRight = wx - px2; // wall is to the LEFT (-1 side)
      if (dRight >= -0.2 && dRight <= maxDist && (!best || Math.abs(dRight) < best.dist)) {
        best = { side: -1, wallX: px2, dist: Math.abs(dRight) };
      }
      const dLeft = px1 - wx; // wall is to the RIGHT (+1 side)
      if (dLeft >= -0.2 && dLeft <= maxDist && (!best || Math.abs(dLeft) < best.dist)) {
        best = { side: 1, wallX: px1, dist: Math.abs(dLeft) };
      }
    }
    return best ? { side: best.side, wallX: best.wallX } : null;
  }

  private findOverheadDeckY(wx: number, ropeTopY: number, s: RenderScene): number | null {
    for (const p of s.platforms) {
      if (!p.isOneWay) continue;
      const px1 = toWX(p.x);
      const px2 = toWX(p.x + p.w);
      if (wx < px1 || wx > px2) continue;
      const deckBotY = toWY(p.y) - 0.34;
      const gap = deckBotY - ropeTopY;
      if (gap >= -0.15 && gap <= 1.25) {
        return deckBotY;
      }
    }
    return null;
  }

  private buildWorld(s: RenderScene): void {
    this.clearWorldGroup();

    // 0. Grounded rain-slicked Nocturnal City Alley Pavement beneath Act I rooftops
    const streetY = toWY(BASE_Y_PX + 240);
    const alleyFloor = new THREE.Mesh(
      createWorldUvBoxGeo(58, 1.4, 28, 0.32),
      this.mats.basaltRock
    );
    alleyFloor.position.set(18.5, streetY - 0.7, -2);
    alleyFloor.receiveShadow = true;
    this.worldGroup.add(alleyFloor);

    // 1. Buildings / Rooftops / Broken Bridge spans / Grounded One-Way Decks & Docks
    for (const p of s.platforms) {
      this.buildPlatformMesh(p, s);
    }

    // 2. Overhead sagging cables mounted to grounded rooftop utility masts & ceramic insulators
    const buildCablePole = (wx: number, cy: number, onBridge: boolean) => {
      const floorY = this.findSupportFloorY(wx - 0.3, wx + 0.3, cy, s);
      const h = Math.max(0.5, cy + 0.28 - floorY);
      const poleZ = onBridge ? -1.85 : -1.65;
      const pg = new THREE.Group();

      const plinth = new THREE.Mesh(
        createWorldUvBoxGeo(0.42, 0.22, 0.42, 0.5),
        onBridge ? this.mats.ashlarStone : this.mats.concrete
      );
      plinth.position.set(wx, floorY + 0.11, poleZ);
      pg.add(plinth);

      const mast = new THREE.Mesh(
        createWorldUvCylinderGeo(0.055, 0.085, h, 10, 0.6),
        onBridge ? this.mats.vermilion : this.mats.brushedSteel
      );
      mast.position.set(wx, floorY + h * 0.5, poleZ);
      mast.castShadow = true;
      pg.add(mast);

      // Horizontal steel crossarm reaching forward to the cable terminal line (z = -1.15)
      const armDepth = Math.abs(poleZ - -1.15) + 0.16;
      const arm = new THREE.Mesh(createWorldUvBoxGeo(0.1, 0.08, armDepth, 0.6), this.mats.brushedSteel);
      arm.position.set(wx, cy + 0.05, (poleZ + -1.15) * 0.5);
      pg.add(arm);

      // Glazed porcelain bell insulator cradling cable wire
      const ins = new THREE.Mesh(createWorldUvCylinderGeo(0.055, 0.072, 0.14, 10, 0.6), this.mats.ceramic);
      ins.position.set(wx, cy, -1.15);
      pg.add(ins);

      this.worldGroup.add(pg);
    };

    for (const c of s.cables) {
      const cx1 = toWX(c.x1);
      const cy1 = toWY(c.y1);
      const cx2 = toWX(c.x2);
      const cy2 = toWY(c.y2);
      const p1 = new THREE.Vector3(cx1, cy1, -1.15);
      const p2 = new THREE.Vector3(cx2, cy2, -1.15);
      const mid = new THREE.Vector3(
        (p1.x + p2.x) * 0.5,
        Math.min(p1.y, p2.y) - c.sag * SCALE,
        -1.15
      );
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const cableMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 14, 0.035, 5, false),
        this.mats.cable
      );
      this.worldGroup.add(cableMesh);

      const bridgeZone1 = c.x1 >= 1950 && c.x1 <= 2990;
      const bridgeZone2 = c.x2 >= 1950 && c.x2 <= 2990;
      buildCablePole(cx1, cy1, bridgeZone1);
      buildCablePole(cx2, cy2, bridgeZone2);
    }

    // 3. Realistic 3D Climbable Ladders (wall-mounted side brackets or deck-framed hatch braces)
    for (const l of s.ladders) {
      const x = toWX(l.x);
      const yTop = toWY(l.topY);
      const yBot = toWY(l.bottomY);
      const h = Math.max(0.4, yTop - yBot);
      const w = Math.max(0.72, l.width * SCALE * 1.15);
      const isBamboo = l.style === 'bamboo';
      const mat = isBamboo ? this.mats.wood : this.mats.brushedSteel;
      const bindingMat = isBamboo ? this.mats.hair : this.mats.gold;
      const railH = h + 0.62;
      const wallAdj = this.findAdjacentWallSide(x, yBot, yTop, s);
      const zFront = wallAdj ? 0.45 : 0.65;
      const lg = new THREE.Group();

      for (const side of [-1, 1]) {
        const rx = x + side * w * 0.48;
        const rail = new THREE.Mesh(
          createWorldUvCylinderGeo(isBamboo ? 0.048 : 0.042, isBamboo ? 0.056 : 0.042, railH, 8, 0.6),
          mat
        );
        rail.position.set(rx, yBot + railH * 0.5, zFront);
        rail.castShadow = true;
        lg.add(rail);

        // Top curved grab horn arching cleanly toward ledge or wall top
        const horn = new THREE.Mesh(
          createWorldUvCylinderGeo(0.036, 0.04, 0.48, 8, 0.6),
          mat
        );
        if (wallAdj) {
          horn.rotation.z = Math.PI * 0.5;
          horn.position.set(rx + wallAdj.side * 0.22, yTop + 0.62, zFront);
        } else {
          horn.rotation.x = Math.PI * 0.5;
          horn.position.set(rx, yTop + 0.62, zFront - 0.22);
        }
        lg.add(horn);

        // Bottom foot pad resting flush on floor/dock
        const foot = new THREE.Mesh(
          createWorldUvBoxGeo(0.16, 0.08, 0.2, 0.6),
          this.mats.brushedSteel
        );
        foot.position.set(rx, yBot + 0.04, zFront);
        lg.add(foot);

        // Wall mounting brackets or rear diagonal balcony-hatch tie struts
        const segCount = Math.max(2, Math.floor(h / 0.95));
        for (let k = 1; k <= segCount; k++) {
          const ky = yBot + (k / segCount) * h;
          if (isBamboo) {
            const node = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 5, 10), bindingMat);
            node.rotation.x = Math.PI / 2;
            node.position.set(rx, ky, zFront);
            lg.add(node);
          }
          if (wallAdj && side === wallAdj.side) {
            const span = Math.max(0.18, Math.abs(wallAdj.wallX - rx) + 0.08);
            const wallBracket = new THREE.Mesh(createWorldUvBoxGeo(span, 0.08, 0.14, 0.6), this.mats.brushedSteel);
            wallBracket.position.set((rx + wallAdj.wallX) * 0.5, ky, zFront);
            lg.add(wallBracket);
          } else if (!wallAdj && k === segCount) {
            // Tie the top of deck-access ladders cleanly into the deck fascia below yTop
            const tieStrut = new THREE.Mesh(createWorldUvBoxGeo(0.08, 0.09, 0.55, 0.6), this.mats.brushedSteel);
            tieStrut.position.set(rx, yTop - 0.18, zFront - 0.26);
            lg.add(tieStrut);
          }
        }
      }

      // If no wall nearby (climbing onto an elevated one-way deck), add a framed landing trim at yTop
      if (!wallAdj) {
        const hatchTrim = new THREE.Mesh(
          createWorldUvBoxGeo(w + 0.28, 0.1, 0.55, 0.6),
          isBamboo ? this.mats.lacqueredWood : this.mats.brushedSteel
        );
        hatchTrim.position.set(x, yTop - 0.06, zFront - 0.12);
        lg.add(hatchTrim);
      }

      // Non-slip ribbed rungs with end lashing/collar rings
      const rungs = Math.max(3, Math.floor(h / 0.38));
      for (let i = 0; i <= rungs; i++) {
        const ry = yBot + 0.2 + (i / rungs) * Math.max(0.1, h - 0.2);
        const rung = new THREE.Mesh(
          createWorldUvCylinderGeo(0.032, 0.032, w * 0.98, 8, 0.6),
          isBamboo ? this.mats.wood : this.mats.brushedSteel
        );
        rung.rotation.z = Math.PI / 2;
        rung.position.set(x, ry, zFront);
        rung.castShadow = true;
        lg.add(rung);

        for (const side of [-1, 1]) {
          const knot = new THREE.Mesh(
            createWorldUvCylinderGeo(0.046, 0.046, 0.075, 8, 0.6),
            bindingMat
          );
          knot.rotation.z = Math.PI / 2;
          knot.position.set(x + side * w * 0.45, ry, zFront);
          lg.add(knot);
        }
      }

      this.worldGroup.add(lg);
    }

    // 4. Vault obstacles (detailed multi-part HVAC units, braced supply crates & curved steel vents)
    for (const v of s.vaults) {
      const vw = v.w * SCALE;
      const vh = v.h * SCALE;
      const vz = Math.min(1.6, vw * 0.85);
      const vg = new THREE.Group();
      vg.position.set(toWX(v.x + v.w * 0.5), toWY(v.y), 0);

      if (v.kind === 'ac_unit') {
        const body = new THREE.Mesh(createBeveledSlabGeo(vw, vh - 0.1, vz, 0.05), this.mats.brushedSteel);
        body.position.y = 0.1;
        body.castShadow = true;
        body.receiveShadow = true;
        vg.add(body);
        // Rubber mounting feet
        for (const sx of [-1, 1]) {
          const skid = new THREE.Mesh(createWorldUvBoxGeo(0.18, 0.1, vz * 0.9, 0.6), this.mats.cable);
          skid.position.set(sx * vw * 0.36, 0.05, 0);
          vg.add(skid);
        }
        // Dark fan shroud & pitched turbine blades on front face
        const shroud = new THREE.Mesh(new THREE.TorusGeometry(Math.min(vw, vh) * 0.3, 0.035, 8, 18), this.mats.cable);
        shroud.position.set(-vw * 0.14, vh * 0.54, vz * 0.5 + 0.02);
        vg.add(shroud);
        const hub = new THREE.Mesh(createWorldUvCylinderGeo(0.06, 0.06, 0.06, 12, 0.6), this.mats.industrial);
        hub.rotation.x = Math.PI / 2;
        hub.position.set(-vw * 0.14, vh * 0.54, vz * 0.51);
        vg.add(hub);
        for (let f = 0; f < 4; f++) {
          const blade = new THREE.Mesh(createWorldUvBoxGeo(0.06, Math.min(vw, vh) * 0.25, 0.015, 0.6), this.mats.industrial);
          blade.position.set(-vw * 0.14, vh * 0.54, vz * 0.51);
          blade.rotation.z = (f / 4) * Math.PI * 2;
          vg.add(blade);
        }
        // Louvered side vents
        for (let lv = 0; lv < 3; lv++) {
          const fin = new THREE.Mesh(createWorldUvBoxGeo(vw * 0.28, 0.035, 0.04, 0.6), this.mats.cable);
          fin.position.set(vw * 0.26, vh * (0.35 + lv * 0.18), vz * 0.5 + 0.015);
          vg.add(fin);
        }
      } else if (v.kind === 'crate') {
        const box = new THREE.Mesh(createBeveledSlabGeo(vw, vh, vz, 0.04), this.mats.wood);
        box.castShadow = true;
        box.receiveShadow = true;
        vg.add(box);
        // Diagonal timber cross-brace + iron corner straps
        const diag = new THREE.Mesh(createWorldUvBoxGeo(Math.hypot(vw, vh) * 0.78, 0.075, vz + 0.04, 0.6), this.mats.lacqueredWood);
        diag.position.set(0, vh * 0.5, 0);
        diag.rotation.z = Math.atan2(vh, vw);
        vg.add(diag);
        for (const sy of [0.1, vh - 0.1]) {
          const strap = new THREE.Mesh(createWorldUvBoxGeo(vw + 0.04, 0.065, vz + 0.05, 0.6), this.mats.brushedSteel);
          strap.position.y = sy;
          vg.add(strap);
        }
      } else {
        // Curved sheet-metal industrial rooftop exhaust ventilator hood + flange base
        const baseFlange = new THREE.Mesh(createBeveledSlabGeo(vw, 0.14, vz, 0.04), this.mats.brushedSteel);
        baseFlange.castShadow = true;
        vg.add(baseFlange);
        const hood = new THREE.Mesh(getSharedExhaustHoodGeo(), this.mats.industrial);
        hood.scale.set(vw * 0.92, Math.max(0.5, vh - 0.1), vz * 0.95);
        hood.position.y = 0.12;
        hood.castShadow = true;
        vg.add(hood);
        const grille = new THREE.Mesh(createWorldUvBoxGeo(0.05, vh * 0.34, vz * 0.75, 0.6), this.mats.cable);
        grille.position.set(vw * 0.42, vh * 0.56, 0);
        vg.add(grille);
      }

      // Subtle rim highlight along vault crest so obstacle top remains readable in rain
      const lip = new THREE.Mesh(createWorldUvBoxGeo(vw * 0.88, 0.035, vz * 0.92, 0.6), this.mats.blade);
      lip.position.y = vh + 0.01;
      vg.add(lip);
      this.worldGroup.add(vg);
    }

    // 5. Overhead slide beams — real cantilevered steel/vermilion gantry grounded cleanly to roof
    for (const b of s.beams) {
      const bw = b.w * SCALE;
      const bh = Math.max(0.2, (b.bottomY - b.topY) * SCALE);
      const bx = toWX(b.x + b.w * 0.5);
      const beamTopY = toWY(b.topY);
      const beamBotY = toWY(b.bottomY);
      const floorY = this.findSupportFloorY(toWX(b.x), toWX(b.x + b.w), beamBotY, s);
      const postMat = b.kind === 'torii_beam' ? this.mats.vermilion : this.mats.brushedSteel;

      const beam = new THREE.Mesh(
        createWorldUvBoxGeo(bw, bh, 1.4, 0.5),
        b.kind === 'torii_beam' ? this.mats.vermilion : this.mats.brushedSteel
      );
      beam.position.set(bx, (beamTopY + beamBotY) * 0.5, 0);
      beam.castShadow = true;
      this.worldGroup.add(beam);

      // Steel sign housing ribs + subtle crimson/amber trim along overhead sign face
      const signTrim = new THREE.Mesh(
        createWorldUvBoxGeo(bw + 0.08, 0.09, 1.44, 0.6),
        b.kind === 'torii_beam' ? this.mats.gold : this.mats.lanternVermilion
      );
      signTrim.position.set(bx, beamBotY + 0.06, 0);
      this.worldGroup.add(signTrim);

      // Grounded rear portal columns at z = -1.15 reaching strictly down to roof + cantilever arms forward
      const colH = Math.max(0.5, beamTopY + 0.24 - floorY);
      for (const side of [-1, 1]) {
        const pxCol = bx + side * bw * 0.44;
        const post = new THREE.Mesh(createWorldUvCylinderGeo(0.085, 0.105, colH, 12, 0.6), postMat);
        post.position.set(pxCol, floorY + colH * 0.5, -1.15);
        post.castShadow = true;
        this.worldGroup.add(post);

        const basePlate = new THREE.Mesh(createWorldUvBoxGeo(0.34, 0.08, 0.34, 0.6), this.mats.cable);
        basePlate.position.set(pxCol, floorY + 0.04, -1.15);
        this.worldGroup.add(basePlate);

        // Horizontal cantilever cradle arm reaching forward over beam top (z = -1.15 .. +0.6)
        const arm = new THREE.Mesh(createWorldUvBoxGeo(0.14, 0.14, 1.85, 0.6), postMat);
        arm.position.set(pxCol, beamTopY + 0.09, -0.25);
        this.worldGroup.add(arm);

        // Diagonal steel gusset knee-brace connecting rear column into overhanging beam back
        const brace = new THREE.Mesh(createWorldUvBoxGeo(0.1, 0.1, 0.72, 0.6), postMat);
        brace.position.set(pxCol, beamBotY - 0.16, -0.92);
        brace.rotation.x = Math.PI * 0.25;
        this.worldGroup.add(brace);
      }
    }

    // 6. Monumental Enemy Imperial Palace (3-tier castle keep + vermilion colonnade)
    this.buildImperialPalace(s.arenaLeft, s.arenaRight, s.arenaFloorY);

    // 7. Destructible Palace furniture (tables, chairs, glass panes, crates, vases)
    for (const obj of s.destructibles) {
      const dGroup = this.buildDestructibleMesh(obj);
      this.destructibleMeshes.set(obj.id, dGroup);
      this.worldGroup.add(dGroup);
    }

    // 8. Real Modeled Pickups (Crimson Hyōtan Healing Gourd & Fanned Golden Shuriken Array)
    for (const pk of s.pickups) {
      const g = new THREE.Group();
      if (pk.kind === 'vitality') {
        const gourd = new THREE.Mesh(getSharedGourdGeo(), this.mats.ruby);
        gourd.scale.setScalar(1.15);
        g.add(gourd);
        const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), this.mats.gold);
        waistBelt.rotation.x = Math.PI / 2;
        waistBelt.position.y = 0.01;
        g.add(waistBelt);
        const cork = new THREE.Mesh(createWorldUvCylinderGeo(0.042, 0.032, 0.09, 12, 0.6), this.mats.wood);
        cork.position.y = 0.34;
        g.add(cork);
      } else {
        for (let k = -1; k <= 1; k++) {
          const star = new THREE.Mesh(getSharedShurikenGeo(), this.mats.gold);
          star.position.set(k * 0.08, Math.abs(k) * -0.03, k * 0.05);
          star.rotation.z = k * 0.42;
          star.scale.setScalar(1.15);
          g.add(star);
        }
      }
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 12, 10),
        makeGlowConeMaterial(pk.kind === 'vitality' ? 0xff5a4e : 0xffd270, 0.24)
      );
      g.add(glow);
      g.position.set(toWX(pk.x), toWY(pk.y), 0);
      this.pickupMeshes.set(pk.id, g);
      this.worldGroup.add(g);
    }

    // 9. Imperial Crown Pedestal & Heaven Beam
    this.buildCrownPedestal(s);

    // 10. Moonlit Canyon River & Cascading Waterfall
    this.buildRiverCanyon(s);

    // 11. Deterministic Biome-Aware Procedural Scattering (boulders, grass/reeds, tiles, wind-blown leaves, bamboo)
    populateProceduralScatter(this.worldGroup, s, this.mats, this.isSoftwareGl);

    // 12. Extra world dressing: townhouse districts, rooftop clutter, stone lanterns, gorge/palace/river props
    populateWorldDetails(this.worldGroup, s, this.mats, this.isSoftwareGl);
  }

  private buildPlatformMesh(p: Platform, s: RenderScene): void {
    const GROUND_DATUM_Y = -15.5;
    const pw = p.w * SCALE;
    const pyTop = toWY(p.y);
    const ph = p.isOneWay ? 0.35 : Math.max(8, pyTop - GROUND_DATUM_Y);
    const px = toWX(p.x + p.w * 0.5);
    const depth = p.isOneWay ? 3.2 : p.isBrokenSpan ? 4.4 : 8.5;

    if (p.isBrokenSpan) {
      // Sculpted vaulted stone bridge arch + full-depth bedrock-anchored stone piers & fractured rubble masonry
      const gwy = s.gorgeRiver ? toWY(s.gorgeRiver.waterY) : -3.7;
      const arch = new THREE.Mesh(createArchedBridgeGeo(pw, 2.3, depth), this.mats.ashlarStone);
      arch.position.set(px, pyTop, 0);
      arch.castShadow = true;
      arch.receiveShadow = true;
      this.worldGroup.add(arch);

      // Jagged collapsed stone blocks & snapped bridge timbers jutting from fractured left & right bridge ends
      for (const endSide of [-1, 1]) {
        const endX = px + endSide * (pw * 0.5);
        for (let r = 0; r < 3; r++) {
          const rw = 0.38 + r * 0.16;
          const rh = 0.42 - r * 0.08;
          const rz = (r - 1) * 1.15;
          const chunk = new THREE.Mesh(createWorldUvBoxGeo(rw, rh, 0.85, 0.6), this.mats.ashlarStone);
          chunk.position.set(endX + endSide * (rw * 0.32), pyTop - 0.35 - r * 0.58, rz);
          chunk.rotation.z = endSide * (0.14 - r * 0.07);
          chunk.castShadow = true;
          this.worldGroup.add(chunk);
        }
        // Exposed broken steel/iron girder stubs along fractured underside
        for (const sz of [-0.95, 0.95]) {
          const stub = new THREE.Mesh(createWorldUvBoxGeo(0.55, 0.12, 0.14, 0.6), this.mats.brushedSteel);
          stub.position.set(endX + endSide * 0.2, pyTop - 0.65, sz);
          stub.rotation.z = endSide * -0.18;
          this.worldGroup.add(stub);
        }
      }

      // Bridge piers reaching down from arch springline squarely into deep river bedrock + waterline cutwaters
      const pierBotY = gwy - 5.2;
      const pierTopY = pyTop - 1.05;
      const pierH = Math.max(4, pierTopY - pierBotY);
      for (const side of [-1, 1]) {
        const pierX = px + side * (pw * 0.5 - 1.1);
        for (const pz of [-1.62, 1.62]) {
          const pier = new THREE.Mesh(createWorldUvBoxGeo(0.95, pierH, 0.92, 0.45), this.mats.ashlarStone);
          pier.position.set(pierX, pierBotY + pierH * 0.5, pz);
          pier.receiveShadow = true;
          pier.castShadow = true;
          this.worldGroup.add(pier);

          // Flared stone cutwater collar resisting river current at the waterline
          const cutwater = new THREE.Mesh(createWorldUvBoxGeo(1.28, 1.15, 1.25, 0.45), this.mats.basaltRock);
          cutwater.position.set(pierX, gwy - 0.15, pz);
          cutwater.receiveShadow = true;
          this.worldGroup.add(cutwater);
        }
        // Transverse masonry pier diaphragm beam bracing left/right pier columns together
        const crossCap = new THREE.Mesh(createWorldUvBoxGeo(1.02, 0.68, 4.15, 0.45), this.mats.ashlarStone);
        crossCap.position.set(pierX, pyTop - 1.35, 0);
        this.worldGroup.add(crossCap);
      }

      // Ornate vermilion & turned giboshi gold finial balustrade posts along back and front edges
      const postCount = Math.max(2, Math.floor(pw / 1.8));
      for (let i = 0; i <= postCount; i++) {
        const bx = toWX(p.x) + 0.5 + (i / postCount) * (pw - 1.0);
        for (const pz of [-depth * 0.44, depth * 0.44]) {
          const post = new THREE.Mesh(createWorldUvCylinderGeo(0.085, 0.1, 0.78, 14, 0.6), this.mats.vermilion);
          post.position.set(bx, pyTop + 0.39, pz);
          this.worldGroup.add(post);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), this.mats.gold);
          cap.scale.set(1, 1.25, 1);
          cap.position.set(bx, pyTop + 0.84, pz);
          this.worldGroup.add(cap);
        }
      }
      // Curved horizontal railing behind lane
      const rail = new THREE.Mesh(createBeveledSlabGeo(pw - 0.6, 0.12, 0.16, 0.04), this.mats.vermilion);
      rail.position.set(px, pyTop + 0.52, -depth * 0.44);
      this.worldGroup.add(rail);

      // Wet rain film + standing puddles with live planar reflections on bridge stone deck
      const bridgeWet = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.5, depth * 0.72), this.wetRoofMat);
      bridgeWet.rotation.x = -Math.PI / 2;
      bridgeWet.position.set(px, pyTop + 0.022, 0);
      bridgeWet.renderOrder = 2;
      this.reflectiveGroup.add(bridgeWet);

      const bPud = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(3.4, pw * 0.42), 2.1), this.wetPuddleMat);
      bPud.rotation.x = -Math.PI / 2;
      bPud.position.set(px, pyTop + 0.036, 0.15);
      bPud.renderOrder = 3;
      this.reflectiveGroup.add(bPud);

      this.wetSurfaceZones.push({ x1: toWX(p.x), x2: toWX(p.x + p.w), y: pyTop, halfZ: depth * 0.38 });
    } else if (p.isOneWay) {
      const deckMat = p.style === 'timber_deck' ? this.mats.wood : this.mats.brushedSteel;
      const deck = new THREE.Mesh(
        createWorldUvBoxGeo(pw, 0.34, depth, 0.55),
        deckMat
      );
      deck.position.set(px, pyTop - 0.17, 0);
      deck.receiveShadow = true;
      deck.castShadow = true;
      this.worldGroup.add(deck);

      // Determine true physical foundation directly beneath this balcony or riverside dock
      const x1 = toWX(p.x);
      const x2 = toWX(p.x + p.w);
      const supportY = this.findSupportFloorY(x1 + 0.15, x2 - 0.15, pyTop - 0.2, s);
      const isDockOverRiver =
        (s.gorgeRiver && px >= toWX(s.gorgeRiver.startX) && px <= toWX(s.gorgeRiver.endX) && pyTop < toWY(s.gorgeRiver.waterY) + 1.4) ||
        (px >= toWX(s.river.startX) && px <= toWX(s.river.endX) && pyTop < toWY(s.river.waterY) + 1.4);

      const colH = Math.max(0.5, pyTop - 0.32 - supportY + (isDockOverRiver ? 1.1 : 0));
      const colBottom = isDockOverRiver ? supportY - 1.1 : supportY;
      const colMat = isDockOverRiver || p.style === 'timber_deck' ? this.mats.lacqueredWood : this.mats.brushedSteel;
      const colInsetX = Math.max(0.25, pw * 0.5 - 0.36);

      // 4 real vertical support columns/pilings flanking front & back outside player movement lane (z = ±1.28)
      for (const side of [-1, 1]) {
        const cx = px + side * colInsetX;
        for (const cz of [-1.28, 1.28]) {
          const col = new THREE.Mesh(
            createWorldUvCylinderGeo(isDockOverRiver ? 0.095 : 0.085, isDockOverRiver ? 0.115 : 0.095, colH, 10, 0.6),
            colMat
          );
          col.position.set(cx, colBottom + colH * 0.5, cz);
          col.castShadow = true;
          this.worldGroup.add(col);

          if (!isDockOverRiver) {
            // Structural footing pad flush on supporting roof/courtyard
            const pad = new THREE.Mesh(createWorldUvBoxGeo(0.28, 0.08, 0.28, 0.6), this.mats.cable);
            pad.position.set(cx, supportY + 0.04, cz);
            this.worldGroup.add(pad);
          } else {
            // Timber mooring bollard projecting above dock deck
            const bollard = new THREE.Mesh(createWorldUvCylinderGeo(0.08, 0.095, 0.34, 10, 0.6), this.mats.lacqueredWood);
            bollard.position.set(cx, pyTop + 0.17, cz);
            this.worldGroup.add(bollard);
          }

          // Top diagonal knee-brace connecting column top to deck underside
          const brace = new THREE.Mesh(createWorldUvBoxGeo(0.46, 0.09, 0.09, 0.6), this.mats.brushedSteel);
          brace.position.set(cx - side * 0.22, pyTop - 0.52, cz);
          brace.rotation.z = side * 0.62;
          this.worldGroup.add(brace);
        }

        // Cross-bracing tie beam linking front & back pilings/columns cleanly
        const tieBeam = new THREE.Mesh(createWorldUvBoxGeo(0.11, 0.12, 2.75, 0.6), colMat);
        tieBeam.position.set(cx, isDockOverRiver ? pyTop - 0.48 : supportY + Math.min(0.65, colH * 0.45), 0);
        this.worldGroup.add(tieBeam);
      }

      // If abutting a solid cliff/building wall on left or right, add horizontal ledger & wall anchor brackets
      const adjLeft = this.findAdjacentWallSide(x1, pyTop - 1.2, pyTop, s, 0.8);
      const adjRight = this.findAdjacentWallSide(x2, pyTop - 1.2, pyTop, s, 0.8);
      for (const adj of [adjLeft, adjRight]) {
        if (!adj) continue;
        const edgeX = adj.side < 0 ? x1 : x2;
        const spanW = Math.max(0.24, Math.abs(adj.wallX - edgeX) + 0.22);
        for (const cz of [-1.25, 1.25]) {
          const wallArm = new THREE.Mesh(createWorldUvBoxGeo(spanW, 0.14, 0.14, 0.6), this.mats.brushedSteel);
          wallArm.position.set((edgeX + adj.wallX) * 0.5, pyTop - 0.28, cz);
          this.worldGroup.add(wallArm);
        }
      }
    } else {
      const mat =
        p.style === 'slate_pagoda'
          ? this.mats.slateTile
          : p.style === 'industrial'
            ? this.mats.industrial
            : p.style === 'palace_stone' || p.style === 'palace_floor'
              ? this.mats.ashlarStone
              : this.mats.concrete;

      const body = new THREE.Mesh(createWorldUvBoxGeo(pw, ph, depth, 0.36), mat);
      body.position.set(px, pyTop - ph * 0.5, 0);
      body.receiveShadow = true;
      body.castShadow = true;
      this.worldGroup.add(body);

      // Decorative front rim / eaves cornice
      if (p.hasEaves) {
        const eave = new THREE.Mesh(createWorldUvBoxGeo(pw + 0.9, 0.32, depth + 0.8, 0.45), this.mats.slateTile);
        eave.position.set(px, pyTop - 0.06, 0);
        eave.receiveShadow = true;
        this.worldGroup.add(eave);
        const trim = new THREE.Mesh(createWorldUvBoxGeo(pw + 0.4, 0.14, depth + 0.5, 0.45), this.mats.vermilion);
        trim.position.set(px, pyTop - 0.28, 0);
        this.worldGroup.add(trim);
      } else {
        const cap = new THREE.Mesh(createWorldUvBoxGeo(pw + 0.24, 0.24, depth + 0.24, 0.4), this.mats.concrete);
        cap.position.set(px, pyTop - 0.08, 0);
        cap.receiveShadow = true;
        this.worldGroup.add(cap);
      }

      // Lacquered palace floor strip directly under player feet for rich specular depth
      if (p.style === 'palace_floor') {
        const floorRunner = new THREE.Mesh(
          createWorldUvBoxGeo(pw - 0.4, 0.06, 3.8, 0.55),
          this.mats.lacqueredWood
        );
        floorRunner.position.set(px, pyTop + 0.015, 0);
        floorRunner.receiveShadow = true;
        this.worldGroup.add(floorRunner);
      }

      // Glowing window panes facing front (+Z) so rooftops glow vividly in 3D chase view
      for (const win of p.windows) {
        const wMat =
          win.lit > 0.35
            ? win.hue === 'vermilion'
              ? this.mats.windowGlowVermilion
              : this.mats.windowGlowAmber
            : this.mats.windowDark;
        const wm = new THREE.Mesh(
          new THREE.PlaneGeometry(win.w * SCALE, win.h * SCALE),
          wMat
        );
        wm.position.set(
          toWX(p.x + win.rx + win.w * 0.5),
          toWY(p.y + win.ry + win.h * 0.5),
          depth * 0.5 + 0.04
        );
        this.worldGroup.add(wm);
      }

      // Rain-slicked wet film across top of every building / palace surface (live planar reflection + ripples)
      const wetCoat = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(1.2, pw - 0.25), depth * 0.8),
        this.wetRoofMat
      );
      wetCoat.rotation.x = -Math.PI / 2;
      wetCoat.position.set(px, pyTop + (p.style === 'palace_floor' ? 0.048 : 0.022), 0);
      wetCoat.renderOrder = 2;
      this.reflectiveGroup.add(wetCoat);

      // Deep wet reflective rooftop puddles with raindrop concentric ripples
      const puddleY = pyTop + (p.style === 'palace_floor' ? 0.056 : 0.036);
      if (p.puddles.length > 0) {
        for (const pud of p.puddles) {
          const pm = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.max(1.8, pud.w * SCALE * 1.18), 2.35),
            this.wetPuddleMat
          );
          pm.rotation.x = -Math.PI / 2;
          pm.position.set(toWX(p.x + pud.rx + pud.w * 0.5), puddleY, 0.12);
          pm.renderOrder = 3;
          this.reflectiveGroup.add(pm);
        }
      } else if (pw > 3.2) {
        const autoCount = pw > 12 ? 2 : 1;
        for (let k = 0; k < autoCount; k++) {
          const offset = autoCount === 1 ? 0 : (k === 0 ? -pw * 0.24 : pw * 0.24);
          const pm = new THREE.Mesh(
            new THREE.PlaneGeometry(Math.min(4.2, pw * 0.28), 2.45),
            this.wetPuddleMat
          );
          pm.rotation.x = -Math.PI / 2;
          pm.position.set(px + offset, puddleY, (k % 2 === 0 ? 0.25 : -0.35));
          pm.renderOrder = 3;
          this.reflectiveGroup.add(pm);
        }
      }

      this.wetSurfaceZones.push({ x1: toWX(p.x), x2: toWX(p.x + p.w), y: puddleY, halfZ: depth * 0.36 });
    }

    // Swinging ribbed Chōchin paper lanterns physically suspended from overhanging balcony brackets or stone-plinth cantilever posts
    const lanternOrbGeo = getSharedLanternOrbGeo();
    for (const l of p.lanterns) {
      const lg = new THREE.Group();
      const lx = toWX(l.x);
      const ly = toWY(l.y);
      const lSize = l.size * SCALE;
      const lanternZ = -1.6;

      // Grounded architectural bracket / post supporting the lantern rope top at (lx, ly, lanternZ)
      const overheadDeckY = this.findOverheadDeckY(lx, ly, s);
      if (overheadDeckY !== null) {
        // Suspend straight from forged iron hook bolted to overhanging balcony underside
        const dropH = Math.max(0.12, overheadDeckY - ly);
        const hanger = new THREE.Mesh(createWorldUvCylinderGeo(0.02, 0.025, dropH, 8, 0.6), this.mats.brushedSteel);
        hanger.position.set(lx, ly + dropH * 0.5, lanternZ);
        this.worldGroup.add(hanger);
        const plate = new THREE.Mesh(createWorldUvBoxGeo(0.16, 0.05, 0.16, 0.6), this.mats.brushedSteel);
        plate.position.set(lx, overheadDeckY - 0.02, lanternZ);
        this.worldGroup.add(plate);
      } else {
        // Dedicated stone-plinth cantilever timber post planted cleanly onto the supporting floor/bridge deck
        const floorY = this.findSupportFloorY(lx - 0.2, lx + 0.2, ly - 0.2, s);
        const postZ = -2.08;
        const postH = Math.max(0.6, ly + 0.16 - floorY);
        const plinth = new THREE.Mesh(
          createWorldUvBoxGeo(0.32, 0.22, 0.32, 0.5),
          p.isBrokenSpan ? this.mats.ashlarStone : this.mats.basaltRock
        );
        plinth.position.set(lx, floorY + 0.11, postZ);
        this.worldGroup.add(plinth);

        const stand = new THREE.Mesh(createWorldUvCylinderGeo(0.048, 0.068, postH, 10, 0.6), this.mats.lacqueredWood);
        stand.position.set(lx, floorY + postH * 0.5, postZ);
        stand.castShadow = true;
        this.worldGroup.add(stand);

        const boom = new THREE.Mesh(createWorldUvBoxGeo(0.09, 0.09, 0.62, 0.6), this.mats.lacqueredWood);
        boom.position.set(lx, ly + 0.06, -1.8);
        this.worldGroup.add(boom);

        const knee = new THREE.Mesh(createWorldUvBoxGeo(0.07, 0.07, 0.48, 0.6), this.mats.wood);
        knee.position.set(lx, ly - 0.12, -1.9);
        knee.rotation.x = Math.PI * 0.25;
        this.worldGroup.add(knee);

        const ironHook = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12), this.mats.brushedSteel);
        ironHook.position.set(lx, ly, lanternZ);
        this.worldGroup.add(ironHook);
      }

      const rope = new THREE.Mesh(
        createWorldUvCylinderGeo(0.016, 0.016, l.ropeLen * SCALE, 8, 0.6),
        this.mats.cable
      );
      rope.position.y = -l.ropeLen * SCALE * 0.5;
      lg.add(rope);

      const lanternBody = new THREE.Group();
      lanternBody.position.y = -l.ropeLen * SCALE;

      const orb = new THREE.Mesh(
        lanternOrbGeo,
        l.color === 'vermilion' ? this.mats.lanternVermilion : this.mats.lanternAmber
      );
      orb.scale.setScalar(lSize * 0.82);
      lanternBody.add(orb);

      for (const cy of [-0.95 * lSize, 0.95 * lSize]) {
        const cap = new THREE.Mesh(
          createWorldUvCylinderGeo(lSize * 0.46, lSize * 0.46, lSize * 0.16, 18, 0.6),
          this.mats.lacqueredWood
        );
        cap.position.y = cy;
        lanternBody.add(cap);
      }

      const cone = makeVolumetricBeam(
        lSize * 0.65,
        lSize * 4.2,
        lSize * 12,
        l.color === 'vermilion' ? 0xff6a45 : 0xffbe60,
        0.13
      );
      lanternBody.add(cone);

      lg.add(lanternBody);
      lg.position.set(lx, ly, lanternZ);
      this.worldGroup.add(lg);
      this.lanternMeshes.push({ group: lg, x: lx, y: ly, phase: l.phase, color: l.color });
    }

    // Architectural rooftop props positioned slightly back so the combat lane stays clear
    for (const prop of p.props) {
      const rx = toWX(p.x + prop.rx);
      const rz = prop.kind === 'torii' ? -2.2 : -2.6;
      const pwProp = prop.w * SCALE;
      const phProp = prop.h * SCALE;
      if (prop.kind === 'torii') {
        const g = new THREE.Group();
        for (const s of [-1, 1]) {
          const basePlinth = new THREE.Mesh(createWorldUvCylinderGeo(0.21, 0.24, 0.28, 16, 0.6), this.mats.basaltRock);
          basePlinth.position.set(s * pwProp * 0.36, 0.14, 0);
          g.add(basePlinth);
          const col = new THREE.Mesh(createWorldUvCylinderGeo(0.135, 0.165, phProp, 18, 0.6), this.mats.vermilion);
          col.position.set(s * pwProp * 0.36, phProp * 0.5, 0);
          col.castShadow = true;
          g.add(col);
        }
        // Swept upturned Kasagi beam
        const kasagi = new THREE.Mesh(
          createCurvedPagodaRoofGeo(pwProp * 1.32, 0.4, 0.26),
          this.mats.vermilion
        );
        kasagi.position.y = phProp - 0.02;
        g.add(kasagi);
        const cap = new THREE.Mesh(
          createCurvedPagodaRoofGeo(pwProp * 1.38, 0.46, 0.18),
          this.mats.hair
        );
        cap.position.y = phProp + 0.14;
        g.add(cap);
        const sub = new THREE.Mesh(createBeveledSlabGeo(pwProp * 0.96, 0.16, 0.24, 0.04), this.mats.vermilion);
        sub.position.y = phProp - 0.58;
        g.add(sub);
        // Central golden shrine plaque (gakuzuka)
        const plaque = new THREE.Mesh(createBeveledSlabGeo(0.36, 0.48, 0.16, 0.05), this.mats.gold);
        plaque.position.y = phProp - 0.32;
        g.add(plaque);
        g.position.set(rx, pyTop, rz);
        this.worldGroup.add(g);
      } else if (prop.kind === 'water_tank') {
        const g = new THREE.Group();
        const cyl = new THREE.Mesh(createWorldUvCylinderGeo(pwProp * 0.38, pwProp * 0.38, phProp * 0.62, 24, 0.6), this.mats.industrial);
        cyl.position.y = phProp * 0.55;
        cyl.castShadow = true;
        g.add(cyl);
        for (const ry of [0.36, 0.56, 0.76]) {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(pwProp * 0.385, 0.022, 8, 24), this.mats.brushedSteel);
          hoop.rotation.x = Math.PI / 2;
          hoop.position.y = phProp * ry;
          g.add(hoop);
        }
        const roof = new THREE.Mesh(new THREE.ConeGeometry(pwProp * 0.42, phProp * 0.22, 24), this.mats.brushedSteel);
        roof.position.y = phProp * 0.95;
        g.add(roof);
        const hatch = new THREE.Mesh(createWorldUvCylinderGeo(0.14, 0.14, 0.08, 12, 0.6), this.mats.brushedSteel);
        hatch.position.set(pwProp * 0.14, phProp * 0.98, 0);
        g.add(hatch);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const leg = new THREE.Mesh(createWorldUvCylinderGeo(0.05, 0.065, phProp * 0.3, 10, 0.6), this.mats.brushedSteel);
          leg.position.set(Math.cos(a) * pwProp * 0.28, phProp * 0.15, Math.sin(a) * pwProp * 0.28);
          g.add(leg);
        }
        // Exterior steel maintenance ladder mounted to right tank wall
        for (const sz of [-0.16, 0.16]) {
          const lRail = new THREE.Mesh(createWorldUvCylinderGeo(0.02, 0.02, phProp * 0.85, 8, 0.6), this.mats.brushedSteel);
          lRail.position.set(pwProp * 0.41, phProp * 0.44, sz);
          g.add(lRail);
        }
        for (let r = 0; r < 6; r++) {
          const lRung = new THREE.Mesh(createWorldUvCylinderGeo(0.015, 0.015, 0.34, 6, 0.6), this.mats.brushedSteel);
          lRung.rotation.x = Math.PI / 2;
          lRung.position.set(pwProp * 0.41, phProp * (0.1 + r * 0.13), 0);
          g.add(lRung);
        }
        g.position.set(rx, pyTop, rz);
        this.worldGroup.add(g);
      } else if (prop.kind === 'banner') {
        const stand = new THREE.Mesh(createWorldUvCylinderGeo(0.12, 0.16, 0.24, 12, 0.6), this.mats.ashlarStone);
        stand.position.set(rx, pyTop + 0.12, rz);
        this.worldGroup.add(stand);
        const pole = new THREE.Mesh(createWorldUvCylinderGeo(0.038, 0.05, phProp, 12, 0.6), this.mats.wood);
        pole.position.set(rx, pyTop + phProp * 0.5, rz);
        this.worldGroup.add(pole);
        const crossbar = new THREE.Mesh(createWorldUvCylinderGeo(0.022, 0.022, 0.62, 8, 0.6), this.mats.wood);
        crossbar.rotation.z = Math.PI / 2;
        crossbar.position.set(rx + 0.28, pyTop + phProp * 0.93, rz);
        this.worldGroup.add(crossbar);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), this.mats.gold);
        finial.position.set(rx, pyTop + phProp + 0.04, rz);
        this.worldGroup.add(finial);
        const cloth = new THREE.Mesh(createBeveledSlabGeo(0.56, phProp * 0.58, 0.035, 0.03), this.mats.vermilion);
        cloth.position.set(rx + 0.28, pyTop + phProp * 0.35, rz);
        this.worldGroup.add(cloth);
        this.bannerMeshes.push({ mesh: cloth, phase: prop.phase });
      } else if (prop.kind === 'antenna') {
        const baseFlange = new THREE.Mesh(createWorldUvBoxGeo(0.54, 0.14, 0.54, 0.6), this.mats.concrete);
        baseFlange.position.set(rx, pyTop + 0.07, rz);
        this.worldGroup.add(baseFlange);
        const mast = new THREE.Mesh(createWorldUvCylinderGeo(0.03, 0.13, phProp, 14, 0.6), this.mats.brushedSteel);
        mast.position.set(rx, pyTop + phProp * 0.5, rz);
        this.worldGroup.add(mast);
        const dish = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), this.mats.brushedSteel);
        dish.position.set(rx, pyTop + phProp * 0.72, rz);
        dish.rotation.x = 0.6;
        this.worldGroup.add(dish);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), this.mats.ruby);
        tip.position.set(rx, pyTop + phProp, rz);
        this.worldGroup.add(tip);
      } else if (prop.kind === 'shrine_post') {
        // Carved Japanese Stone Tōrō Lantern Shrine
        const tg = new THREE.Group();
        const post = new THREE.Mesh(getSharedToroPostGeo(), this.mats.ashlarStone);
        post.scale.setScalar(phProp * 0.68);
        tg.add(post);
        const chamber = new THREE.Mesh(createWorldUvCylinderGeo(0.19, 0.19, 0.32, 6, 0.6), this.mats.lanternAmber);
        chamber.position.y = phProp * 0.72;
        tg.add(chamber);
        const cap = new THREE.Mesh(getSharedToroRoofGeo(), this.mats.ashlarStone);
        cap.scale.setScalar(phProp * 0.68);
        cap.position.y = phProp * 0.88;
        tg.add(cap);
        tg.position.set(rx, pyTop, rz);
        this.worldGroup.add(tg);
      } else if (prop.kind === 'chimney') {
        const ch = new THREE.Mesh(createWorldUvCylinderGeo(0.28, 0.34, phProp, 16, 0.6), this.mats.concrete);
        ch.position.set(rx, pyTop + phProp * 0.5, rz);
        this.worldGroup.add(ch);
      }
    }
  }

  private buildImperialPalace(arenaLeft: number, arenaRight: number, floorY: number): void {
    const cx = toWX((arenaLeft + arenaRight) * 0.5);
    const fy = toWY(floorY);
    const spanW = (arenaRight - arenaLeft) * SCALE;
    const pg = new THREE.Group();

    // Grounded Ashlar Castle Citadel Foundation (Ishigaki) directly supporting all keep tiers down to bedrock
    const foundationH = Math.max(12, fy - -15.5);
    const citadelWall = new THREE.Mesh(
      createWorldUvBoxGeo(spanW * 0.96, foundationH, 3.8, 0.34),
      this.mats.ashlarStone
    );
    citadelWall.position.set(cx, fy - foundationH * 0.5, -5.55);
    citadelWall.receiveShadow = true;
    pg.add(citadelWall);

    // Towering 3-tier Japanese Castle Keep with curved upturned Irimoya Pagoda roofs & Shachihoko finials
    const tiers = [
      { w: spanW * 0.85, h: 3.6, y: 1.8, rw: spanW * 0.98, z: -5.4 },
      { w: spanW * 0.62, h: 3.1, y: 5.5, rw: spanW * 0.74, z: -5.6 },
      { w: spanW * 0.38, h: 2.8, y: 8.8, rw: spanW * 0.5, z: -5.8 },
    ];
    for (const t of tiers) {
      const wall = new THREE.Mesh(
        createWorldUvBoxGeo(t.w, t.h, 3.2, 0.38),
        this.mats.shikkuiPlaster
      );
      wall.position.set(cx, fy + t.y, t.z);
      wall.receiveShadow = true;
      wall.castShadow = true;
      pg.add(wall);

      // Swept concave upturned Kawara slate temple roof
      const roofTopY = fy + t.y + t.h * 0.5;
      const roof = new THREE.Mesh(
        createCurvedPagodaRoofGeo(t.rw, 4.1, 1.55),
        this.mats.slateTile
      );
      roof.position.set(cx, roofTopY - 0.1, t.z);
      pg.add(roof);

      // Golden imperial ridge beam + upturned Shachihoko dragon-fish end finials
      const ridgeW = t.w * 0.72;
      const ridge = new THREE.Mesh(createBeveledSlabGeo(ridgeW, 0.2, 0.24, 0.05), this.mats.gold);
      ridge.position.set(cx, roofTopY + 1.38, t.z);
      pg.add(ridge);

      for (const s of [-1, 1]) {
        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 12), this.mats.gold);
        finial.position.set(cx + s * (ridgeW * 0.5 + 0.06), roofTopY + 1.66, t.z);
        finial.rotation.z = s * -0.22;
        pg.add(finial);
      }

      // Glowing shoji paper window row framed with carved timber mullions
      const cols = Math.max(4, Math.floor(t.w / 2.2));
      for (let i = 0; i < cols; i++) {
        const wx = cx - t.w * 0.42 + (i / Math.max(1, cols - 1)) * (t.w * 0.84);
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(1.1, t.h * 0.52),
          this.mats.windowGlowAmber
        );
        win.position.set(wx, fy + t.y - 0.15, t.z + 1.63);
        pg.add(win);
        const sill = new THREE.Mesh(createBeveledSlabGeo(1.24, 0.1, 0.14, 0.03), this.mats.lacqueredWood);
        sill.position.set(wx, fy + t.y - 0.15 - t.h * 0.27, t.z + 1.65);
        pg.add(sill);
      }
    }

    // Grand vermilion colonnade flanking back of throne courtyard
    const pillarCount = 6;
    for (let i = 0; i < pillarCount; i++) {
      const px = toWX(arenaLeft + 55 + i * ((arenaRight - arenaLeft - 110) / (pillarCount - 1)));
      const p = new THREE.Mesh(createWorldUvCylinderGeo(0.28, 0.33, 5.4, 20, 0.6), this.mats.vermilion);
      p.position.set(px, fy + 2.7, -3.2);
      p.castShadow = true;
      pg.add(p);
      for (const cy of [0.22, 5.1]) {
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 10, 22), this.mats.gold);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(px, fy + cy, -3.2);
        pg.add(collar);
      }
    }

    // Ornate palace lintel beam + volumetric diagonal shoji god-rays
    const lintel = new THREE.Mesh(createBeveledSlabGeo(spanW - 0.5, 0.58, 0.72, 0.08), this.mats.lacqueredWood);
    lintel.position.set(cx, fy + 5.2, -3.2);
    pg.add(lintel);
    const goldTrim = new THREE.Mesh(createBeveledSlabGeo(spanW - 0.4, 0.1, 0.78, 0.03), this.mats.gold);
    goldTrim.position.set(cx, fy + 5.14, -3.2);
    pg.add(goldTrim);

    for (let i = 0; i < 4; i++) {
      const bx = cx - spanW * 0.32 + i * (spanW * 0.21);
      const beam = makeVolumetricBeam(0.75, 2.35, 8.8, 0xffd07d, 0.085);
      beam.position.set(bx, fy + 7.2, -3.0);
      beam.rotation.z = -0.34;
      beam.rotation.x = 0.26;
      pg.add(beam);
    }

    this.worldGroup.add(pg);
  }

  private buildDestructibleMesh(obj: DestructibleObject): THREE.Object3D {
    const g = new THREE.Group();
    const w = obj.w * SCALE;
    const h = obj.h * SCALE;
    g.position.set(toWX(obj.x + obj.w * 0.5), toWY(obj.y), 0);

    if (obj.kind === 'table') {
      // Chamfered beveled lacquered tabletop + 4 turned cabriole legs + turned porcelain teapot & cups!
      const top = new THREE.Mesh(createBeveledSlabGeo(w, 0.14, 0.96, 0.09), this.mats.lacqueredWood);
      top.position.y = h - 0.14;
      top.castShadow = true;
      g.add(top);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(createWorldUvCylinderGeo(0.065, 0.045, h - 0.14, 14, 0.6), this.mats.wood);
          leg.position.set(sx * (w * 0.36), (h - 0.14) * 0.5, sz * 0.32);
          leg.castShadow = true;
          g.add(leg);
        }
      }
      const teapot = new THREE.Mesh(getSharedTeapotGeo(), this.mats.ceramic);
      teapot.position.set(-0.22, h, 0.08);
      g.add(teapot);
      const cup = new THREE.Mesh(createWorldUvCylinderGeo(0.068, 0.048, 0.14, 16, 0.6), this.mats.ceramic);
      cup.position.set(0.16, h + 0.07, -0.08);
      g.add(cup);
    } else if (obj.kind === 'chair') {
      const seat = new THREE.Mesh(createBeveledSlabGeo(w, 0.1, 0.58, 0.07), this.mats.lacqueredWood);
      seat.position.y = h * 0.44;
      g.add(seat);
      // Curved turned backrest posts + horizontal rail
      for (const sz of [-0.24, 0.24]) {
        const stiles = new THREE.Mesh(createWorldUvCylinderGeo(0.042, 0.048, h * 0.58, 12, 0.6), this.mats.lacqueredWood);
        stiles.position.set(-w * 0.38, h * 0.74, sz);
        g.add(stiles);
      }
      const crest = new THREE.Mesh(createBeveledSlabGeo(0.09, 0.14, 0.62, 0.04), this.mats.lacqueredWood);
      crest.position.set(-w * 0.38, h * 0.88, 0);
      g.add(crest);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(createWorldUvCylinderGeo(0.045, 0.032, h * 0.46, 12, 0.6), this.mats.wood);
          leg.position.set(sx * w * 0.36, h * 0.23, sz * 0.22);
          g.add(leg);
        }
      }
    } else if (obj.kind === 'glass_pane') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.3), this.mats.glass);
      frame.position.y = h * 0.5;
      frame.renderOrder = 3;
      g.add(frame);
      const edgeL = new THREE.Mesh(createBeveledSlabGeo(0.08, h + 0.06, 1.36, 0.02), this.mats.wood);
      edgeL.position.set(-w * 0.5, 0, 0);
      const edgeR = edgeL.clone();
      edgeR.position.x = w * 0.5;
      g.add(edgeL, edgeR);
      // Kumiko wood lattice mullions across glass pane
      for (let m = 1; m <= 3; m++) {
        const bar = new THREE.Mesh(createWorldUvBoxGeo(w + 0.04, 0.04, 1.34, 0.6), this.mats.wood);
        bar.position.y = (m / 4) * h;
        g.add(bar);
      }
    } else if (obj.kind === 'vase') {
      const vaseMesh = new THREE.Mesh(getSharedVaseGeo(), this.mats.ceramic);
      vaseMesh.scale.setScalar(h);
      vaseMesh.castShadow = true;
      g.add(vaseMesh);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.32 * h, 0.028 * h, 10, 24), this.mats.gold);
      band.rotation.x = Math.PI / 2;
      band.position.y = h * 0.52;
      g.add(band);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.TorusGeometry(0.085 * h, 0.022 * h, 8, 16), this.mats.gold);
        ear.position.set(0, h * 0.72, s * 0.19 * h);
        g.add(ear);
      }
    } else {
      const crate = new THREE.Mesh(createBeveledSlabGeo(w, h, w, 0.06), this.mats.wood);
      crate.castShadow = true;
      g.add(crate);
    }
    return g;
  }

  private buildCrownPedestal(s: RenderScene): void {
    const cx = toWX(s.crown.x);
    const botY = toWY(s.crown.pedestalBottomY);
    const pg = new THREE.Group();

    const base = new THREE.Mesh(createBeveledSlabGeo(1.18, 0.88, 1.18, 0.12), this.mats.lacqueredWood);
    base.position.set(cx, botY, 0);
    base.castShadow = true;
    pg.add(base);

    const trim = new THREE.Mesh(createBeveledSlabGeo(1.32, 0.14, 1.32, 0.08), this.mats.gold);
    trim.position.set(cx, botY + 0.86, 0);
    pg.add(trim);

    this.crownPivot = createCrownGroup(this.mats, 1.35);
    this.crownPivot.position.set(cx, toWY(s.crown.y) + 0.42, 0);
    pg.add(this.crownPivot);

    // Towering volumetric heaven-beam rising straight into the night sky!
    this.crownBeamMesh = makeVolumetricBeam(0.75, 2.25, 16, 0xffd268, 0.22);
    this.crownBeamMesh.position.set(cx, toWY(s.crown.y) + 16, 0);
    pg.add(this.crownBeamMesh);

    this.crownRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.045, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xeb5c44, transparent: true, opacity: 0.78 })
    );
    this.crownRingMesh.position.set(cx, toWY(s.crown.y) + 0.48, 0);
    pg.add(this.crownRingMesh);

    this.worldGroup.add(pg);
  }

  private buildRiverCanyon(s: RenderScene): void {
    // Gorge River beneath the Broken Bridge (swimmable any time!)
    if (s.gorgeRiver) {
      const gx1 = toWX(s.gorgeRiver.startX);
      const gx2 = toWX(s.gorgeRiver.endX);
      const gwy = toWY(s.gorgeRiver.waterY);
      const gWidth = gx2 - gx1;

      if (this.gorgeRiverReflectMat) {
        this.gorgeRiverReflectMat.uniforms.uRiverBounds.value.set(gx1, gx2);
      } else {
        this.gorgeRiverReflectMat = this.planarReflector.createRiverReflectMaterial(gx1, gx2);
      }
      const gorgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(gWidth + 4, 52), this.gorgeRiverReflectMat);
      gorgeMesh.rotation.x = -Math.PI / 2;
      gorgeMesh.position.set(gx1 + gWidth * 0.5, gwy, 0);
      gorgeMesh.renderOrder = 1;
      this.reflectiveGroup.add(gorgeMesh);
      this.wetSurfaceZones.push({ x1: gx1 + 0.4, x2: gx2 - 0.4, y: gwy + 0.025, halfZ: 9.0 });

      // Deep submerged basalt gorge bedrock bed + sheer left/right gorge retaining cliffs & rear canyon face
      const gorgeBed = new THREE.Mesh(createWorldUvBoxGeo(gWidth + 6, 11, 56, 0.28), this.mats.basaltRock);
      gorgeBed.position.set(gx1 + gWidth * 0.5, gwy - 7.9, 0);
      this.worldGroup.add(gorgeBed);

      const leftGorgeWall = new THREE.Mesh(createWorldUvBoxGeo(2.8, 16, 56, 0.3), this.mats.basaltRock);
      leftGorgeWall.position.set(gx1 - 1.1, gwy - 2.6, 0);
      this.worldGroup.add(leftGorgeWall);

      const rightGorgeWall = new THREE.Mesh(createWorldUvBoxGeo(2.8, 16, 56, 0.3), this.mats.basaltRock);
      rightGorgeWall.position.set(gx2 + 1.1, gwy - 2.6, 0);
      this.worldGroup.add(rightGorgeWall);

      // Bridge stone approach buttresses jutting from gorge walls toward outer bridge spans
      const leftAbutment = new THREE.Mesh(createWorldUvBoxGeo(2.4, 14, 5.2, 0.38), this.mats.ashlarStone);
      leftAbutment.position.set(gx1 + 0.85, gwy - 3.6, 0);
      this.worldGroup.add(leftAbutment);
      const rightAbutment = new THREE.Mesh(createWorldUvBoxGeo(2.4, 14, 5.2, 0.38), this.mats.ashlarStone);
      rightAbutment.position.set(gx2 - 0.85, gwy - 3.6, 0);
      this.worldGroup.add(rightAbutment);

      // Distant basalt gorge cliff wall enclosing background canyon
      const rearGorgeWall = new THREE.Mesh(createWorldUvBoxGeo(gWidth + 10, 22, 6, 0.25), this.mats.basaltRock);
      rearGorgeWall.position.set(gx1 + gWidth * 0.5, gwy + 1.5, -26);
      this.worldGroup.add(rearGorgeWall);

      const gorgeBeam = makeVolumetricBeam(1.1, 4.4, 18, 0xbcdfff, 0.11);
      gorgeBeam.position.set((gx1 + gx2) * 0.5, gwy + 17.5, -1.2);
      gorgeBeam.rotation.z = -0.18;
      this.worldGroup.add(gorgeBeam);
    }

    const { startX, endX, waterY } = s.river;
    const x1 = toWX(startX);
    const x2 = toWX(endX);
    const wy = toWY(waterY);
    const width = x2 - x1;

    // Full-width wet basalt canyon cliff wall beneath palace escape roof + deep submerged river bedrock
    const cliff = new THREE.Mesh(createWorldUvBoxGeo(3.2, 22, 56, 0.3), this.mats.basaltRock);
    cliff.position.set(x1 - 1.2, wy - 1.5, 0);
    cliff.receiveShadow = true;
    this.worldGroup.add(cliff);

    const escapeRiverBed = new THREE.Mesh(createWorldUvBoxGeo(width + 12, 10, 56, 0.28), this.mats.basaltRock);
    escapeRiverBed.position.set(x1 + width * 0.5, wy - 7.4, 0);
    this.worldGroup.add(escapeRiverBed);

    // Wide moonlit river plane with true planar reflection & raindrop ripple distortion
    if (this.riverReflectMat) {
      this.riverReflectMat.uniforms.uRiverBounds.value.set(x1, x2);
    } else {
      this.riverReflectMat = this.planarReflector.createRiverReflectMaterial(x1, x2);
    }
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(width + 8, 56), this.riverReflectMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(x1 + width * 0.5, wy, 0);
    waterMesh.renderOrder = 1;
    this.reflectiveGroup.add(waterMesh);
    this.wetSurfaceZones.push({ x1: x1 + 0.6, x2: x2 - 4.0, y: wy + 0.025, halfZ: 9.0 });

    // Carved stone aqueduct spillway / sluice channel projecting from cliff top feeding the waterfall!
    const spillwayChannel = new THREE.Mesh(createWorldUvBoxGeo(1.15, 0.42, 1.85, 0.45), this.mats.ashlarStone);
    spillwayChannel.position.set(x1 + 0.35, wy + 5.75, -0.4);
    this.worldGroup.add(spillwayChannel);
    for (const sideZ of [-0.95, 0.15]) {
      const cheek = new THREE.Mesh(createWorldUvBoxGeo(1.22, 0.72, 0.26, 0.45), this.mats.basaltRock);
      cheek.position.set(x1 + 0.35, wy + 6.08, sideZ);
      this.worldGroup.add(cheek);
    }

    // Shimmering vertical waterfall ribbon pouring cleanly out of the stone spillway into the river
    const wfGeo = new THREE.PlaneGeometry(1.4, 6.2);
    const wfMat = new THREE.MeshBasicMaterial({
      color: 0xc2e6ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.waterfallStreaks = new THREE.Mesh(wfGeo, wfMat);
    this.waterfallStreaks.position.set(x1 + 0.68, wy + 2.8, -0.4);
    this.waterfallStreaks.rotation.y = Math.PI * 0.5;
    this.worldGroup.add(this.waterfallStreaks);

    // Ethereal silver-cyan river moonlight beam
    const riverBeam = makeVolumetricBeam(1.2, 4.2, 19, 0xc0e4ff, 0.14);
    riverBeam.position.set(x1 + 7.2, wy + 19, -0.5);
    riverBeam.rotation.z = -0.22;
    this.worldGroup.add(riverBeam);

    // Lush far canyon tree-lined shore bank (swimming goal!)
    const shoreX = x2 - 4.2;
    const bank = new THREE.Mesh(createWorldUvBoxGeo(16, 6.2, 56, 0.25), this.mats.basaltRock);
    bank.position.set(shoreX + 8.5, wy - 1.65, 0);
    bank.receiveShadow = true;
    this.worldGroup.add(bank);

    // Mossy earthen slope cleanly joining the waterline (shoreX, wy) to flat sanctuary terrace (shoreX + 4.8, wy + 1.45)
    const slope = new THREE.Mesh(createWorldUvBoxGeo(6.2, 1.6, 56, 0.35), this.mats.mossGrass);
    slope.position.set(shoreX + 2.15, wy - 0.186, 0);
    slope.rotation.z = 0.293;
    slope.receiveShadow = true;
    this.worldGroup.add(slope);

    // Warm guiding shore lantern shrine mounted on a stone plinth sunk into the riverbank slope
    const lanternSlopeY = wy + (1.4 / 4.8) * 1.45;
    const shorePlinth = new THREE.Mesh(createWorldUvBoxGeo(0.55, 0.85, 0.55, 0.45), this.mats.ashlarStone);
    shorePlinth.position.set(shoreX + 1.4, lanternSlopeY - 0.1, -1.8);
    this.worldGroup.add(shorePlinth);
    const shorePost = new THREE.Mesh(createWorldUvCylinderGeo(0.11, 0.14, 2.2, 12, 0.6), this.mats.wood);
    shorePost.position.set(shoreX + 1.4, lanternSlopeY + 1.25, -1.8);
    this.worldGroup.add(shorePost);
    const shoreLamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), this.mats.lanternAmber);
    shoreLamp.position.set(shoreX + 1.4, lanternSlopeY + 2.45, -1.8);
    this.worldGroup.add(shoreLamp);
    const shoreGlow = makeVolumetricBeam(0.55, 2.6, 8.5, 0xffd278, 0.18);
    shoreGlow.position.set(shoreX + 1.4, lanternSlopeY + 8.2, -1.8);
    this.worldGroup.add(shoreGlow);

    // Real Organic Japanese Black Pine (Kuromatsu) trees with gnarled winding trunks, limbs & sculpted foliage boughs
    const foliageGeo = getSharedFoliageCloudGeo();
    for (let i = 0; i < 18; i++) {
      const tx = shoreX + 2.4 + (i % 4) * 2.2 + Math.sin(i * 5.7) * 0.6;
      const tz = -15 + i * 1.85;
      const sc = 0.85 + (i % 4) * 0.22;
      const lean = Math.sin(i * 2.9) * 0.42;
      const twist = Math.cos(i * 3.7) * 0.32;
      const tg = new THREE.Group();

      // Organic curving gnarled trunk rising from flared root flare
      const trunkGeo = createGnarledBranchGeo(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(lean * 0.45 * sc, 1.45 * sc, twist * 0.35 * sc),
          new THREE.Vector3(-lean * 0.22 * sc, 3.0 * sc, -twist * 0.2 * sc),
          new THREE.Vector3(lean * 0.15 * sc, 4.45 * sc, twist * 0.18 * sc),
        ],
        0.24 * sc,
        0.075 * sc,
        14,
        10
      );
      const trunk = new THREE.Mesh(trunkGeo, this.mats.bark);
      trunk.castShadow = true;
      tg.add(trunk);

      // Spreading gnarled boughs & lush cloud-pruned organic needle clusters (zero cones!)
      const boughs: Array<{ h: number; ang: number; reach: number; padScale: number }> = [
        { h: 2.2, ang: i * 1.7, reach: 1.35, padScale: 1.15 },
        { h: 3.1, ang: i * 1.7 + 2.2, reach: 1.15, padScale: 1.05 },
        { h: 3.8, ang: i * 1.7 + 4.3, reach: 0.95, padScale: 0.95 },
        { h: 4.45, ang: 0, reach: 0.25, padScale: 1.1 },
      ];
      for (const b of boughs) {
        const bx = Math.cos(b.ang) * b.reach * sc;
        const bz = Math.sin(b.ang) * b.reach * sc;
        if (b.reach > 0.4) {
          const limbGeo = createGnarledBranchGeo(
            [
              new THREE.Vector3(0, b.h * sc, 0),
              new THREE.Vector3(bx * 0.55, (b.h + 0.15) * sc, bz * 0.55),
              new THREE.Vector3(bx, (b.h + 0.28) * sc, bz),
            ],
            0.095 * sc,
            0.032 * sc,
            8,
            7
          );
          const limb = new THREE.Mesh(limbGeo, this.mats.bark);
          tg.add(limb);
        }
        const pad = new THREE.Mesh(foliageGeo, this.mats.pineNeedle);
        pad.scale.set(1.22 * b.padScale * sc, 0.72 * b.padScale * sc, 1.14 * b.padScale * sc);
        pad.position.set(bx, (b.h + 0.34) * sc, bz);
        pad.rotation.y = b.ang;
        tg.add(pad);
      }

      tg.position.set(tx, wy + 1.25, tz);
      this.worldGroup.add(tg);
    }

    // Animated dive splash crown fountain
    this.splashGroup = new THREE.Group();
    this.splashGroup.visible = false;
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xe6f6ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.2, 5), splashMat);
      jet.position.set(Math.cos(a) * 0.65, 1.0, Math.sin(a) * 0.65);
      jet.rotation.z = -Math.cos(a) * 0.42;
      jet.rotation.x = Math.sin(a) * 0.42;
      this.splashGroup.add(jet);
    }
    this.splashGroup.position.set(x1 + 3.2, wy + 0.1, 0);
    this.worldGroup.add(this.splashGroup);
  }

  public render(s: RenderScene): void {
    if (this.disposed) return;

    const levelKey = `${s.platforms.length}_${s.destructibles.length}_${s.arenaRight}`;
    if (levelKey !== this.levelBuiltKey) {
      this.levelBuiltKey = levelKey;
      this.buildWorld(s);
    }

    const { time, player } = s;
    const pwx = toWX(player.x + player.w * 0.5);
    const pwy = toWY(player.y);
    const pwz = toWZ(player.z);

    // 1. Update animated water PBR wave normals & specular roughness ripples
    if (this.mats.water.normalMap) {
      this.mats.water.normalMap.offset.x = (time * 0.08) % 1;
      this.mats.water.normalMap.offset.y = (time * 0.04) % 1;
    }
    if (this.mats.water.roughnessMap) {
      this.mats.water.roughnessMap.offset.x = (time * 0.08) % 1;
      this.mats.water.roughnessMap.offset.y = (time * 0.04) % 1;
    }

    // 2. Sway lanterns & banners + assign closest 3 warm lantern PointLights
    for (const l of this.lanternMeshes) {
      l.group.rotation.z = Math.sin(time * 2.1 + l.phase) * 0.12;
    }
    for (const b of this.bannerMeshes) {
      b.mesh.rotation.y = Math.sin(time * 3.8 + b.phase) * 0.25;
    }
    const closest = [...this.lanternMeshes]
      .sort((a, b) => Math.abs(a.x - pwx) - Math.abs(b.x - pwx))
      .slice(0, 3);
    for (let i = 0; i < this.lanternLights.length; i++) {
      const pl = this.lanternLights[i];
      if (closest[i]) {
        pl.position.set(closest[i].x, closest[i].y - 0.5, 0.5);
        pl.color.setHex(closest[i].color === 'vermilion' ? 0xff6d48 : 0xffb454);
        pl.intensity = 4.2 + Math.sin(time * 6 + i * 2.1) * 0.45;
      } else {
        pl.intensity = 0;
      }
    }

    // 3. Destructibles & pickups visibility
    for (const obj of s.destructibles) {
      const m = this.destructibleMeshes.get(obj.id);
      if (!m) continue;
      m.visible = !obj.broken;
      if (!obj.broken && obj.hitShake > 0) {
        m.position.x = toWX(obj.x + obj.w * 0.5) + Math.sin(time * 60) * 0.08;
      }
    }
    for (const pk of s.pickups) {
      const m = this.pickupMeshes.get(pk.id);
      if (!m) continue;
      m.visible = !pk.collected;
      if (!pk.collected) {
        m.position.y = toWY(pk.y) + Math.sin(time * 3.8 + pk.phase) * 0.16;
        m.rotation.y = time * 2.4 + pk.phase;
      }
    }

    // 4. Imperial Crown & Heaven Beam state
    if (this.crownPivot && this.crownBeamMesh && this.crownRingMesh) {
      const show = !s.crown.claimed;
      this.crownPivot.visible = show;
      this.crownBeamMesh.visible = show;
      this.crownRingMesh.visible = show && !s.crown.unlocked;
      const cx = toWX(s.crown.x);
      const cy = toWY(s.crown.y);
      this.crownLight.position.set(cx, cy + 1.2, 0.8);
      this.crownLight.color.setHex(s.crown.unlocked ? 0xffd666 : 0xff5e45);
      this.crownLight.intensity = show ? (s.crown.unlocked ? 10 : 4.5) : 0;

      if (show) {
        this.crownPivot.position.y = cy + 0.46 + Math.sin(time * 3.2) * 0.14;
        this.crownPivot.rotation.y = time * 1.4;
        const bm = this.crownBeamMesh.material as THREE.MeshBasicMaterial;
        bm.color.setHex(s.crown.unlocked ? 0xffd86e : 0xe85a44);
        bm.opacity = s.crown.unlocked ? 0.24 + Math.sin(time * 3.5) * 0.06 : 0.09;
        this.crownRingMesh.rotation.z = time * 1.8;
        this.crownRingMesh.rotation.x = Math.sin(time * 2.0) * 0.3;
      }
    }

    // 5. Waterfall shimmer & river dive splash fountain
    if (this.waterfallStreaks) {
      const wm = this.waterfallStreaks.material as THREE.MeshBasicMaterial;
      wm.opacity = 0.48 + Math.sin(time * 8.5) * 0.12;
    }
    if (this.splashGroup) {
      this.splashGroup.visible = s.riverSplashTime > 0.02;
      if (s.riverSplashTime > 0.02) {
        const sc = 0.6 + Math.min(2.2, s.riverSplashTime * 2.6);
        this.splashGroup.scale.set(sc, sc * 0.9, sc);
        this.splashGroup.rotation.y = time * 1.4;
      }
    }

    // 6. Hero Shinobi Prince
    posePlayerRig(this.playerRig, player, pwx, pwy, pwz, time, s.showSkeleton);

    // 6b. 3D Shadow Clone Afterimage trails
    for (let i = 0; i < this.afterimagePool.length; i++) {
      const slot = this.afterimagePool[i];
      const ai = player.afterimages[i];
      if (!ai) {
        slot.group.visible = false;
        continue;
      }
      const frac = Math.max(0, ai.life / ai.maxLife);
      slot.group.visible = true;
      slot.group.position.set(toWX(ai.x), toWY(ai.y), toWZ(ai.z));
      slot.group.rotation.y = -ai.yaw;
      slot.mat.color.set(ai.tint);
      slot.mat.opacity = frac * 0.44;

      if (ai.action === 'dash') {
        slot.body.rotation.z = -0.68;
        slot.body.scale.set(1.18, 0.92, 0.95);
      } else if (ai.action === 'dive_slash') {
        slot.body.rotation.z = -0.88;
        slot.body.scale.set(1.05, 1.18, 0.95);
      } else if (ai.action === 'backflip') {
        slot.body.rotation.z = (1 - frac) * Math.PI * 1.4;
        slot.body.scale.setScalar(0.95);
      } else if (ai.action === 'vault') {
        slot.body.rotation.z = -(0.65 + (1 - frac) * Math.PI);
        slot.body.scale.setScalar(0.96);
      } else {
        slot.body.rotation.z = -0.25;
        slot.body.scale.setScalar(1.0);
      }
    }

    // 7. Enemy Ninjas (sync dynamic map)
    const activeEnemyIds = new Set<number>();
    for (const e of s.enemies) {
      if (e.state === 'dead' && e.deathTimer <= 0) continue;
      activeEnemyIds.add(e.id);
      let rig = this.enemyRigs.get(e.id);
      if (!rig) {
        rig = createCharacterRig3D('enemy', this.mats);
        this.enemyRigs.set(e.id, rig);
        this.scene.add(rig.root);
      }
      poseEnemyRig(rig, e, toWX(e.x + e.w * 0.5), toWY(e.y), toWZ(e.z), time, s.showSkeleton);
    }
    for (const [id, rig] of this.enemyRigs.entries()) {
      if (!activeEnemyIds.has(id)) {
        this.scene.remove(rig.root);
        this.enemyRigs.delete(id);
      }
    }

    // 8. Armored Samurai Boss
    if (s.boss && !s.boss.defeated) {
      this.bossRig.root.visible = true;
      poseBossRig(this.bossRig, s.boss, toWX(s.boss.x), toWY(s.boss.y), toWZ(s.boss.z), time, s.showSkeleton);
    } else {
      this.bossRig.root.visible = false;
    }

    // 9. Spinning Shurikens
    for (let i = 0; i < this.shurikenPool.length; i++) {
      const mesh = this.shurikenPool[i];
      const sh = s.shurikens[i];
      if (!sh) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(toWX(sh.x), toWY(sh.y), toWZ(sh.z));
      mesh.rotation.set(Math.PI * 0.42, 0, sh.rot);
    }

    // 10. Katana Slash Arcs
    for (let i = 0; i < this.slashPool.length; i++) {
      const mesh = this.slashPool[i];
      const sl = s.slashes[i];
      if (!sl) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const frac = sl.life / sl.maxLife;
      const radScale = (sl.radius * SCALE) / 1.18;
      mesh.position.set(toWX(sl.x), toWY(sl.y), toWZ(sl.z));
      mesh.scale.setScalar(radScale * (0.9 + (1 - frac) * 0.25));
      mesh.rotation.set(0, -sl.yaw, -sl.angle - Math.PI * 0.45);
      const sm = mesh.material as THREE.MeshBasicMaterial;
      sm.color.setHex(
        sl.color === 'parry'
          ? 0xffe484
          : sl.color === 'boss'
            ? 0xff5a3c
            : sl.color === 'enemy'
              ? 0xf4604c
              : 0xdff2ff
      );
      sm.opacity = Math.max(0, frac * 0.92);
    }

    // 11. Real physics-simulated tumbling 3D debris
    for (let i = 0; i < this.debrisPool.length; i++) {
      const mesh = this.debrisPool[i];
      const d = s.debris[i];
      if (!d) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(toWX(d.x), toWY(d.y), ((i % 5) - 2) * 0.18);
      mesh.scale.set(
        Math.max(0.08, d.w * SCALE),
        Math.max(0.08, d.h * SCALE),
        d.kind === 'glass' ? 0.04 : 0.18
      );
      mesh.rotation.set(d.rot * 0.7, d.rot * 0.5, d.rot);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.color.set(d.color);
      mat.opacity = Math.min(1, (d.life / d.maxLife) * 1.8);
      mat.transparent = mat.opacity < 0.99;
    }

    // 12. Dynamic sparks, smoke, splashes & embers
    const pCount = Math.min(this.maxParticles, s.particles.length);
    for (let i = 0; i < pCount; i++) {
      const pt = s.particles[i];
      const sc = Math.max(0.35, pt.size * 0.15);
      _dummy.position.set(toWX(pt.x), toWY(pt.y), toWZ(pt.z ?? 0) + ((i % 7) - 3) * 0.09);
      _dummy.scale.setScalar(sc * (pt.life / pt.maxLife));
      _dummy.rotation.set(time * 3 + i, time * 2, i);
      _dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, _dummy.matrix);
      _pColor.set(pt.color);
      this.particleInstanced.setColorAt(i, _pColor);
    }
    this.particleInstanced.count = pCount;
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) this.particleInstanced.instanceColor.needsUpdate = true;

    // 13. Grapple Hook cable & pulsing anchor glint
    if (s.grappleAnchor) {
      const ax = toWX(s.grappleAnchor.x);
      const ay = toWY(s.grappleAnchor.y);
      this.grappleAnchorMesh.visible = true;
      this.grappleAnchorMesh.position.set(ax, ay, 0.25);
      this.grappleAnchorMesh.rotation.y = time * 4;
      this.grappleAnchorMesh.scale.setScalar(0.85 + Math.sin(time * 7) * 0.22);

      if (s.grappleActive) {
        this.grappleLine.visible = true;
        _vA.set(pwx, pwy + 1.0, pwz);
        _vB.set(ax, ay, 0.25);
        this.grappleLine.geometry.setFromPoints([_vA, _vB]);
      } else {
        this.grappleLine.visible = false;
      }
    } else {
      this.grappleAnchorMesh.visible = false;
      this.grappleLine.visible = false;
    }

    // 14. Smooth Sekiro Third-Person Over-Shoulder & Orbit Camera
    const dt = 0.016;
    const isMenu = s.speedRatio === 0 && Math.abs(player.vx) < 1 && Math.abs(player.vz) < 1 && player.x < 100 && s.camX > 180;
    let camDamp = 7.4;
    let lookDamp = 9.5;
    let targetFov = 58;

    if (isMenu) {
      const flyX = toWX(s.camX + 420);
      _camTarget.set(flyX - 9.5, 5.6 + Math.sin(time * 0.35) * 0.65, 13.5);
      _lookTarget.set(flyX + 6.5, 1.5, -1.5);
      targetFov = 56;
    } else {
      const desiredBias = player.facing;
      this.smoothYawBias = THREE.MathUtils.damp(this.smoothYawBias, desiredBias, 3.2, dt);
      const shakeX = s.shakeX * SCALE * 0.55;
      const shakeY = -s.shakeY * SCALE * 0.55;
      const speedPull = s.speedRatio * 0.85;

      if (this.cameraMode === 'sekiro') {
        const cosP = Math.cos(s.camPitch);
        const sinP = Math.sin(s.camPitch);
        const cfX = Math.cos(s.camYaw) * cosP;
        const cfY = -sinP;
        const cfZ = Math.sin(s.camYaw) * cosP;
        const crX = -Math.sin(s.camYaw);
        const crZ = Math.cos(s.camYaw);

        const pivotX = pwx;
        const pivotY = pwy + (player.action === 'swim' ? 0.95 : player.slideTimer > 0 ? 0.98 : 1.48);
        const pivotZ = pwz;

        const shoulderOffset = s.lockTargetPos ? 0.72 : 0.58;
        let armDist = player.action === 'swim' ? 4.6 : s.lockTargetPos ? 4.7 : 4.15 + speedPull;

        // Prevent camera arm from clipping inside solid rooftop/wall geometry
        for (let step = 1; step <= 4; step++) {
          const frac = step * 0.25;
          const testD = armDist * frac;
          const tx = pivotX - cfX * testD + crX * shoulderOffset;
          const ty = pivotY - cfY * testD;
          const tz = pivotZ - cfZ * testD + crZ * shoulderOffset;
          let blocked = false;
          for (const plat of s.platforms) {
            if (plat.isOneWay) continue;
            const px1 = toWX(plat.x) - 0.15;
            const px2 = toWX(plat.x + plat.w) + 0.15;
            const halfZ = (plat.isBrokenSpan ? 2.2 : 4.25) + 0.15;
            const pTop = toWY(plat.y);
            if (tx >= px1 && tx <= px2 && Math.abs(tz) <= halfZ && ty < pTop + 0.36 && ty > pTop - 16) {
              blocked = true;
              break;
            }
          }
          if (blocked) {
            armDist = Math.max(1.65, testD * 0.88);
            break;
          }
        }

        let desiredCamY = pivotY - cfY * armDist + shakeY;
        const desiredCamX = pivotX - cfX * armDist + crX * shoulderOffset + shakeX;
        const desiredCamZ = pivotZ - cfZ * armDist + crZ * shoulderOffset;

        // Keep camera cleanly above surface / water directly beneath camera position
        for (const plat of s.platforms) {
          const px1 = toWX(plat.x) - 0.1;
          const px2 = toWX(plat.x + plat.w) + 0.1;
          const halfZ = (plat.isOneWay ? 1.6 : plat.isBrokenSpan ? 2.2 : 4.25) + 0.1;
          const pTop = toWY(plat.y);
          if (desiredCamX >= px1 && desiredCamX <= px2 && Math.abs(desiredCamZ) <= halfZ && desiredCamY < pTop + 0.45 && pivotY >= pTop - 0.6) {
            desiredCamY = pTop + 0.45;
          }
        }
        const riverMinY = Math.max(
          s.gorgeRiver && desiredCamX >= toWX(s.gorgeRiver.startX) && desiredCamX <= toWX(s.gorgeRiver.endX)
            ? toWY(s.gorgeRiver.waterY) + 0.52
            : -99,
          desiredCamX >= toWX(s.river.startX) && desiredCamX <= toWX(s.river.endX)
            ? toWY(s.river.waterY) + 0.52
            : -99
        );
        if (desiredCamY < riverMinY) desiredCamY = riverMinY;

        _camTarget.set(desiredCamX, desiredCamY, desiredCamZ);

        if (s.lockTargetPos) {
          const lx = toWX(s.lockTargetPos.x);
          const ly = toWY(s.lockTargetPos.y) + 1.15;
          const lz = toWZ(s.lockTargetPos.z);
          _lookTarget.set(
            THREE.MathUtils.lerp(pivotX + cfX * 3.2, lx, 0.72),
            THREE.MathUtils.lerp(pivotY + cfY * 2.2, ly, 0.72),
            THREE.MathUtils.lerp(pivotZ + cfZ * 3.2, lz, 0.72)
          );
        } else {
          _lookTarget.set(
            pivotX + cfX * 9.0 + crX * (shoulderOffset * 0.3),
            pivotY + cfY * 9.0 - 0.08,
            pivotZ + cfZ * 9.0 + crZ * (shoulderOffset * 0.3)
          );
        }

        camDamp = 14.5;
        lookDamp = 18.0;
        targetFov = 60 + s.speedRatio * 6.5;
      } else if (player.action === 'swim') {
        if (pwx >= toWX(s.river.startX) - 2 && player.hasCrown) {
          _camTarget.set(pwx - 6.8 + shakeX, pwy + 2.55 + shakeY, pwz + 5.2);
          _lookTarget.set(pwx + 8.5, pwy + 1.0, pwz - 0.8);
        } else {
          _camTarget.set(pwx - this.smoothYawBias * 4.4 + shakeX, pwy + 2.85 + shakeY, pwz + 8.6);
          _lookTarget.set(pwx + this.smoothYawBias * 4.2, pwy + 0.95, pwz - 0.8);
        }
      } else if (this.cameraMode === 'side') {
        _camTarget.set(pwx + this.smoothYawBias * 2.4 + shakeX, pwy + 2.6 + shakeY, pwz + 13.2 + speedPull);
        _lookTarget.set(pwx + this.smoothYawBias * 2.6, pwy + 1.35, pwz - 0.6);
      } else {
        _camTarget.set(
          pwx - this.smoothYawBias * (5.8 + speedPull * 0.8) + shakeX,
          pwy + 3.75 + shakeY,
          pwz + 9.4 + speedPull * 0.8
        );
        _lookTarget.set(pwx + this.smoothYawBias * 4.8, pwy + 1.35, pwz - 1.2);
      }
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7.5, dt);
      this.camera.updateProjectionMatrix();
    }

    if (!this.camInitialized) {
      this.smoothCamPos.copy(_camTarget);
      this.smoothLook.copy(_lookTarget);
      this.camInitialized = true;
    } else {
      this.smoothCamPos.x = THREE.MathUtils.damp(this.smoothCamPos.x, _camTarget.x, camDamp, dt);
      this.smoothCamPos.y = THREE.MathUtils.damp(this.smoothCamPos.y, _camTarget.y, camDamp * 0.92, dt);
      this.smoothCamPos.z = THREE.MathUtils.damp(this.smoothCamPos.z, _camTarget.z, camDamp, dt);
      this.smoothLook.x = THREE.MathUtils.damp(this.smoothLook.x, _lookTarget.x, lookDamp, dt);
      this.smoothLook.y = THREE.MathUtils.damp(this.smoothLook.y, _lookTarget.y, lookDamp * 0.92, dt);
      this.smoothLook.z = THREE.MathUtils.damp(this.smoothLook.z, _lookTarget.z, lookDamp, dt);
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLook);
    this.camera.updateMatrixWorld();

    // Project lock-on reticle into viewport coordinates for crisp HUD diamond
    if (s.lockTargetPos) {
      _projVec.set(
        toWX(s.lockTargetPos.x),
        toWY(s.lockTargetPos.y) + 1.15,
        toWZ(s.lockTargetPos.z)
      );
      _projVec.project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        this.projectedLock.x = (_projVec.x * 0.5 + 0.5) * this.viewportW;
        this.projectedLock.y = (-_projVec.y * 0.5 + 0.5) * this.viewportH;
        this.projectedLock.visible = true;
      } else {
        this.projectedLock.visible = false;
      }
    } else {
      this.projectedLock.visible = false;
    }

    // Keep sky dome & shadow key light centered smoothly around hero & camera
    this.skyMesh.position.copy(this.camera.position);
    this.keyLight.position.set(pwx + 12, pwy + 24, pwz + 16);
    this.keyLight.target.position.set(pwx, pwy, pwz);
    this.keyLight.target.updateMatrixWorld();

    // 15. Update planar-reflective falling 3D raindrops & rooftop/river raindrop splash rings
    const cx = this.smoothLook.x;
    const cy = this.smoothLook.y;
    const cz = this.smoothLook.z;
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;

    for (let i = 0; i < this.rainCount; i++) {
      const seed = i * 19.31;
      const rx = cx + (((Math.sin(seed) * 43758.5 + time * -6.5) % 28) + 28) % 28 - 14;
      const ry = cy + (((Math.cos(seed * 1.7) * 23456.1 - time * 24) % 16) + 16) % 16 - 4;
      const rz = cz + (((Math.sin(seed * 2.3) * 19123.7) % 18) + 18) % 18 - 9;
      const yawToCam = Math.atan2(camX - rx, camZ - rz);
      _dummy.position.set(rx, ry, rz);
      _dummy.rotation.set(0, yawToCam, -0.18);
      _dummy.scale.set(0.9 + (i % 3) * 0.25, 0.85 + (i % 4) * 0.2, 1);
      _dummy.updateMatrix();
      this.rainInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.rainInstanced.instanceMatrix.needsUpdate = true;

    // Position expanding planar-reflective raindrop splash rings across visible rooftops & river
    this.visibleZonesCache.length = 0;
    for (let i = 0; i < this.wetSurfaceZones.length; i++) {
      const z = this.wetSurfaceZones[i];
      if (z.x2 >= cx - 20 && z.x1 <= cx + 22) {
        this.visibleZonesCache.push(z);
      }
    }
    const zoneFallback = this.wetSurfaceZones[0];
    let activeSplashCount = 0;
    const ageArr = this.splashRingAges.array as Float32Array;
    if (this.visibleZonesCache.length > 0 || zoneFallback) {
      const pool = this.visibleZonesCache.length > 0 ? this.visibleZonesCache : [zoneFallback];
      for (let i = 0; i < this.splashRingCount; i++) {
        const z = pool[i % pool.length];
        const period = 0.55 + (i % 5) * 0.14;
        const tCycle = (time / period) + i * 0.371;
        const epoch = Math.floor(tCycle);
        const age = tCycle - epoch;
        const h1 = Math.abs(Math.sin(epoch * 12.9898 + i * 78.233) * 43758.5453) % 1;
        const h2 = Math.abs(Math.sin(epoch * 39.346 + i * 11.135) * 24634.6345) % 1;
        const sx = THREE.MathUtils.lerp(z.x1 + 0.3, Math.max(z.x1 + 0.4, z.x2 - 0.3), h1);
        const sz = (h2 * 2 - 1) * z.halfZ;
        const scale = 0.55 + (i % 4) * 0.22;

        _dummy.position.set(sx, z.y + 0.014, sz);
        _dummy.rotation.set(-Math.PI / 2, 0, 0);
        _dummy.scale.set(scale, scale, 1);
        _dummy.updateMatrix();
        this.splashRingInstanced.setMatrixAt(activeSplashCount, _dummy.matrix);
        ageArr[activeSplashCount] = age;
        activeSplashCount++;
      }
    }
    this.splashRingInstanced.count = activeSplashCount;
    this.splashRingInstanced.instanceMatrix.needsUpdate = true;
    this.splashRingAges.needsUpdate = true;

    // 16. Choose active planar reflection height (track river canyon or current rooftop/palace surface)
    let targetReflectY = toWY(s.river.waterY);
    const riverStartWX = toWX(s.river.startX);
    if (player.action === 'swim') {
      targetReflectY = pwx >= riverStartWX - 2 ? toWY(s.river.waterY) : toWY(s.gorgeRiver.waterY);
    } else if (pwx < riverStartWX - 7.5) {
      let bestY: number | null = null;
      let bestDist = Infinity;
      for (const z of this.wetSurfaceZones) {
        if (z.x1 <= pwx + 2.5 && z.x2 >= pwx - 2.5) {
          const d = Math.abs(z.y - pwy);
          if (d < bestDist) {
            bestDist = d;
            bestY = z.y;
          }
        }
      }
      targetReflectY = bestY !== null ? bestY : pwy;
    }
    this.smoothReflectY = THREE.MathUtils.damp(this.smoothReflectY, targetReflectY, 8.5, dt);
    const clampedReflectY = Math.min(this.smoothReflectY, this.camera.position.y - 0.35);

    this.planarReflector.updateReflection(
      this.renderer,
      this.scene,
      this.camera,
      clampedReflectY,
      this.reflectiveGroup,
      this.skyMesh,
      time
    );

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    this.clearWorldGroup();
    this.rainInstanced.geometry.dispose();
    this.splashRingInstanced.geometry.dispose();
    for (const g of this.afterimageGeos) g.dispose();
    for (const slot of this.afterimagePool) slot.mat.dispose();
    if (this.pmremEnvTex) this.pmremEnvTex.dispose();
    this.planarReflector.dispose();
    disposeHiPolyGeo();
    this.mats.dispose();
    this.renderer.dispose();
  }
}
