import { SoundEngine } from './audio';
import { LevelGenerator } from './levelGen';
import { fbm1D } from './noise';
import { GameRenderer3D, type CameraMode3D } from './renderer3d';
import type {
  ActId,
  BestStats,
  DebrisPiece,
  DestructibleObject,
  EnemyArchetype,
  EnemyNinja,
  FloatingCallout,
  GameState,
  GraphicsQuality,
  HudSnapshot,
  InputState,
  Ladder,
  Particle,
  Platform,
  Player,
  RainDrop,
  SamuraiBoss,
  ScarfNode,
  Shuriken,
  SlashArc,
} from './types';

const STORAGE_KEY = 'kage_pursuit_best_v1';

const GRAVITY = 1580;
const MAX_FALL = 960;
const MOVE_SPEED = 395;
const SPRINT_BOOST = 470;
const GROUND_ACCEL = 3200;
const GROUND_DECEL = 2900;
const AIR_ACCEL = 2300;
const JUMP_VEL = -595;
const DOUBLE_JUMP_VEL = -545;
const WALL_SLIDE_MAX = 155;
const CLIMB_SPEED = 245;
const DASH_SPEED = 860;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 0.72;
const GRAPPLE_COOLDOWN = 1.45;
const GRAPPLE_DURATION = 0.24;
const SKY_LEAP_COOLDOWN = 2.1;
const SKY_LEAP_VEL = -790;
const SLIDE_DURATION = 0.42;
const BASE_Y = 470;

function createScarf(x: number, y: number, count: number): ScarfNode[] {
  const nodes: ScarfNode[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({ x: x - i * 6, y, px: x - i * 6, py: y });
  }
  return nodes;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: GameRenderer3D;
  private softwareTimeoutId: number | null = null;
  private cameraMode: CameraMode3D = 'sekiro';
  private camYaw = 0;
  private camPitch = 0.2;
  private lockedTargetId: number | 'boss' | null = null;
  private pointerLocked = false;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private camOrbitInput = { left: false, right: false, up: false, down: false };
  private level: LevelGenerator;
  private sound: SoundEngine;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;
  private time = 0;
  private hudEmitTimer = 0;

  private width = 1280;
  private height = 720;
  private dpr = 1;

  private state: GameState = 'TITLE_MENU';
  private quality: GraphicsQuality = 'ultra';
  private showSkeleton = false;
  private best: BestStats = { bestDistance: 0, bestScore: 0, bestDefeats: 0 };
  private isNewBest = false;
  private lastAttackTime = -10;

  private player!: Player;
  private enemies: EnemyNinja[] = [];
  private shurikens: Shuriken[] = [];
  private slashes: SlashArc[] = [];
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private debris: DebrisPiece[] = [];
  private rain: RainDrop[] = [];
  private boss: SamuraiBoss | null = null;

  private nextEnemyId = 1;
  private nextShurikenId = 1;
  private spawnTimer = 2.4;

  private camX = 0;
  private camY = 0;
  private titleCamDir = 1;
  private zoom = 1;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitstopTimer = 0;
  private flashAlpha = 0;

  private startX = 120;
  private maxReachedX = 120;
  private distance = 0;
  private bonusScore = 0;
  private combo = 1;
  private comboTimer = 0;
  private readonly comboDuration = 4.2;
  private defeats = 0;
  private deflects = 0;
  private clashes = 0;
  private objectsBroken = 0;
  private runTimeSec = 0;
  private inWater = false;
  private activeRiver: { startX: number; endX: number; waterY: number } | null = null;
  private victorySwimStarted = false;
  private swimStrokeTimer = 0;
  private riverSplashTime = 0;
  private escapeWaveSpawned = false;
  private palaceTauntPlayed = false;
  private introEnemyTauntPlayed = false;
  private nearLadderId: number | null = null;
  private grappleActive = false;
  private grappleTimer = 0;
  private grappleCooldown = 0;
  private grappleAnchor: { x: number; y: number } | null = null;
  private grappleStart = { x: 0, y: 0 };
  private grapplePressed = false;
  private skyLeapCooldown = 0;
  private skyLeapPressed = false;
  private parryPressed = false;
  private bossStepToggle = false;
  private enemyStepTimer = 0;

  private input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    crouch: false,
    jumpHeld: false,
    jumpPressed: false,
    dashPressed: false,
    slashPressed: false,
    throwPressed: false,
    aimWorldX: null,
    aimWorldY: null,
  };

  private keyDownBound: (e: KeyboardEvent) => void;
  private keyUpBound: (e: KeyboardEvent) => void;
  private mouseDownBound: (e: MouseEvent) => void;
  private mouseUpBound: (e: MouseEvent) => void;
  private mouseMoveBound: (e: MouseEvent) => void;
  private pointerLockChangeBound: () => void;
  private contextMenuBound: (e: MouseEvent) => void;
  private resizeBound: () => void;
  private unlockGestureBound: () => void;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;

    this.renderer = new GameRenderer3D(canvas);
    this.renderer.precompile();
    this.level = new LevelGenerator();
    this.sound = new SoundEngine(false);
    this.best = this.loadBest();

    this.keyDownBound = this.handleKeyDown.bind(this);
    this.keyUpBound = this.handleKeyUp.bind(this);
    this.mouseDownBound = this.handleMouseDown.bind(this);
    this.mouseUpBound = this.handleMouseUp.bind(this);
    this.mouseMoveBound = this.handleMouseMove.bind(this);
    this.pointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.contextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.resizeBound = this.handleResize.bind(this);
    this.unlockGestureBound = () => {
      this.sound.unlock();
      if (this.state === 'TITLE_MENU') {
        this.sound.setMusicMood('idle');
      }
    };

    this.handleResize();
    this.resetWorld();
    this.initRain();
    this.attachEvents();
    this.sound.unlock();
    this.sound.setMusicMood('idle');
    this.emitHud();
    this.startLoop();
  }

  private loadBest(): BestStats {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { bestDistance: 0, bestScore: 0, bestDefeats: 0 };
      const parsed = JSON.parse(raw) as Partial<BestStats>;
      return {
        bestDistance: Number(parsed.bestDistance) || 0,
        bestScore: Number(parsed.bestScore) || 0,
        bestDefeats: Number(parsed.bestDefeats) || 0,
      };
    } catch {
      return { bestDistance: 0, bestScore: 0, bestDefeats: 0 };
    }
  }

  private saveBest(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.best));
    } catch {
      // ignore storage errors
    }
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.keyDownBound);
    window.addEventListener('keyup', this.keyUpBound);
    window.addEventListener('mouseup', this.mouseUpBound);
    window.addEventListener('resize', this.resizeBound);
    window.addEventListener('pointerdown', this.unlockGestureBound);
    document.addEventListener('pointerlockchange', this.pointerLockChangeBound);
    this.canvas.addEventListener('mousedown', this.mouseDownBound);
    this.canvas.addEventListener('mousemove', this.mouseMoveBound);
    this.canvas.addEventListener('contextmenu', this.contextMenuBound);
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.softwareTimeoutId !== null) window.clearTimeout(this.softwareTimeoutId);
    this.releasePointerLock();
    window.removeEventListener('keydown', this.keyDownBound);
    window.removeEventListener('keyup', this.keyUpBound);
    window.removeEventListener('mouseup', this.mouseUpBound);
    window.removeEventListener('resize', this.resizeBound);
    window.removeEventListener('pointerdown', this.unlockGestureBound);
    document.removeEventListener('pointerlockchange', this.pointerLockChangeBound);
    this.canvas.removeEventListener('mousedown', this.mouseDownBound);
    this.canvas.removeEventListener('mousemove', this.mouseMoveBound);
    this.canvas.removeEventListener('contextmenu', this.contextMenuBound);
    this.renderer.dispose();
    this.sound.dispose();
  }

  private handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'ultra' ? 2 : 1.5);
    this.renderer.setSize(this.width, this.height);
  }

  private initRain(): void {
    const targetCount = this.quality === 'ultra' ? 190 : 105;
    this.rain = [];
    for (let i = 0; i < targetCount; i++) {
      const depth = Math.random();
      this.rain.push({
        x: Math.random() * (this.width + 240) - 60,
        y: Math.random() * this.height,
        len: 14 + depth * 28,
        speed: 620 + depth * 540,
        alpha: 0.1 + depth * 0.24,
        depth,
      });
    }
  }

  public startGame(): void {
    this.sound.unlock();
    this.sound.playStartGong();
    this.sound.setRainIntensity(true);
    this.sound.setMusicMood('chase');
    this.resetWorld();
    this.state = 'PLAYING';
    this.isNewBest = false;
    this.sound.playPlayerVoice(true, 0.36);
    this.emitHud();
  }

  private releasePointerLock(): void {
    this.isDraggingCamera = false;
    try {
      if (typeof document !== 'undefined' && document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private handlePointerLockChange(): void {
    this.pointerLocked =
      typeof document !== 'undefined' && document.pointerLockElement === this.canvas;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.releasePointerLock();
      this.sound.stopVoices();
      this.sound.setRainIntensity(false);
      this.sound.setMusicMood('idle');
      this.emitHud();
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.sound.setRainIntensity(true);
      this.sound.setMusicMood(this.boss?.active && !this.boss.defeated ? 'boss' : 'chase');
      this.lastTimestamp = performance.now();
      this.emitHud();
    }
  }

  public goToTitle(): void {
    this.state = 'TITLE_MENU';
    this.releasePointerLock();
    this.sound.stopVoices();
    this.sound.setRainIntensity(false);
    this.sound.setMusicMood('idle');
    this.resetWorld();
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    this.emitHud();
    return muted;
  }

  public toggleMusicMute(): boolean {
    this.sound.unlock();
    const muted = this.sound.toggleMusicMute();
    this.emitHud();
    return muted;
  }

  public toggleQuality(): GraphicsQuality {
    this.quality = this.quality === 'ultra' ? 'high' : 'ultra';
    this.handleResize();
    this.initRain();
    this.emitHud();
    return this.quality;
  }

  public toggleSkeleton(): boolean {
    this.showSkeleton = !this.showSkeleton;
    this.emitHud();
    return this.showSkeleton;
  }

  public cycleCameraMode(): CameraMode3D {
    this.cameraMode = this.renderer.cycleCameraMode();
    this.emitHud();
    return this.cameraMode;
  }

  public setTouchInput(
    control: 'left' | 'right' | 'up' | 'down' | 'jump' | 'dash' | 'slash' | 'throw' | 'grapple' | 'skyleap',
    active: boolean
  ): void {
    this.sound.unlock();
    if (control === 'left') this.input.left = active;
    else if (control === 'right') this.input.right = active;
    else if (control === 'up') {
      this.input.up = active;
    } else if (control === 'down') {
      this.input.down = active;
    } else if (control === 'jump') {
      if (active && !this.input.jumpHeld) this.input.jumpPressed = true;
      this.input.jumpHeld = active;
    } else if (control === 'dash' && active) {
      this.input.dashPressed = true;
    } else if (control === 'slash' && active) {
      this.input.slashPressed = true;
    } else if (control === 'throw' && active) {
      this.input.aimWorldX = null;
      this.input.aimWorldY = null;
      this.input.throwPressed = true;
    } else if (control === 'grapple' && active) {
      this.grapplePressed = true;
    } else if (control === 'skyleap' && active) {
      this.skyLeapPressed = true;
    }
  }

  private resetWorld(): void {
    this.level.reset(BASE_Y);
    this.camYaw = 0;
    this.camPitch = 0.2;
    this.lockedTargetId = null;
    this.player = {
      x: this.startX,
      y: BASE_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      w: 24,
      h: 56,
      facing: 1,
      yaw: 0,
      onGround: true,
      onPlatformId: null,
      jumpsLeft: 2,
      coyoteTimer: 0.12,
      jumpBufferTimer: 0,
      wallSlideDir: 0,
      onLadderId: null,
      ladderTopLock: 0,
      mantleTimer: 0,
      mantleStart: { x: 0, y: 0 },
      mantleTarget: { x: 0, y: 0 },
      slideTimer: 0,
      vaultTimer: 0,
      backflipTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: 1,
      slashTimer: 0,
      slashCooldown: 0,
      slashCombo: 0,
      slashAngle: 0,
      diveSlashActive: false,
      parryTimer: 0,
      parryCooldown: 0,
      clashTimer: 0,
      throwTimer: 0,
      throwCooldown: 0,
      shurikens: 6,
      maxShurikens: 6,
      shurikenRegenTimer: 0,
      hp: 4,
      maxHp: 4,
      invulnTimer: 0,
      runCycle: 0,
      footstepToggle: false,
      hurtFlash: 0,
      action: 'idle',
      hasCrown: false,
      scarf: createScarf(this.startX, BASE_Y - 48, 10),
      capeLower: createScarf(this.startX, BASE_Y - 31, 11),
      afterimages: [],
    };

    this.enemies = [];
    this.shurikens = [];
    this.slashes = [];
    this.particles = [];
    this.callouts = [];
    this.debris = [];
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.flashAlpha = 0;

    this.maxReachedX = this.startX;
    this.distance = 0;
    this.bonusScore = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.defeats = 0;
    this.deflects = 0;
    this.clashes = 0;
    this.objectsBroken = 0;
    this.runTimeSec = 0;
    this.inWater = false;
    this.activeRiver = null;
    this.victorySwimStarted = false;
    this.swimStrokeTimer = 0;
    this.riverSplashTime = 0;
    this.escapeWaveSpawned = false;
    this.palaceTauntPlayed = false;
    this.introEnemyTauntPlayed = false;
    this.nearLadderId = null;
    this.grappleActive = false;
    this.grappleTimer = 0;
    this.grappleCooldown = 0;
    this.grappleAnchor = null;
    this.grapplePressed = false;
    this.skyLeapCooldown = 0;
    this.skyLeapPressed = false;
    this.parryPressed = false;
    this.bossStepToggle = false;
    this.enemyStepTimer = 0;
    this.spawnTimer = 3.2;
    this.lastAttackTime = -10;

    this.boss = {
      active: false,
      defeated: false,
      x: 4095,
      y: this.level.arenaFloorY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: -1,
      yaw: Math.PI,
      onGround: true,
      hp: 16,
      maxHp: 16,
      arenaLeft: this.level.arenaLeft,
      arenaRight: this.level.arenaRight,
      arenaFloorY: this.level.arenaFloorY,
      state: 'guard',
      stateTimer: 0.7,
      attackCooldown: 1.0,
      slashHitApplied: false,
      clashFlash: 0,
      runCycle: 0,
      hurtFlash: 0,
      scarf: createScarf(4095, this.level.arenaFloorY - 56, 11),
    };

    this.camX = this.player.x - this.width * 0.34;
    this.camY = this.player.y - this.height * 0.6;
    this.zoom = 1;

    // Act I chase pack visibly pursuing behind the shinobi prince
    this.spawnEnemy('hunter', -40, BASE_Y, 'chase');
    this.spawnEnemy('acrobat', -155, BASE_Y, 'chase');
    this.spawnEnemy('hunter', 590, BASE_Y - 148, 'ambush');
    // Act II broken bridge sentinel & Act III palace gate guard
    this.spawnEnemy('acrobat', 2480, BASE_Y - 12, 'ambush');
    this.spawnEnemy('stalker', 3255, this.level.arenaFloorY, 'ambush');
  }

  private normalizeAngle(a: number): number {
    let r = (a + Math.PI) % (Math.PI * 2);
    if (r < 0) r += Math.PI * 2;
    return r - Math.PI;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    return this.normalizeAngle(a + this.normalizeAngle(b - a) * t);
  }

  private getPlatformHalfZ(plat: Platform): number {
    return plat.isOneWay ? 62 : plat.isBrokenSpan ? 84 : 162;
  }

  private getLockTargetObj(): { x: number; y: number; z: number; isBoss: boolean } | null {
    if (this.lockedTargetId === null) return null;
    const p = this.player;
    if (this.lockedTargetId === 'boss') {
      if (this.boss && this.boss.active && !this.boss.defeated) {
        const d = Math.hypot(this.boss.x - p.x, this.boss.y - p.y, this.boss.z - p.z);
        if (d < 980) return { x: this.boss.x, y: this.boss.y, z: this.boss.z, isBoss: true };
      }
      this.lockedTargetId = null;
      return null;
    }
    const en = this.enemies.find((e) => e.id === this.lockedTargetId && e.state !== 'dead');
    if (en) {
      const d = Math.hypot(en.x - p.x, en.y - p.y, en.z - p.z);
      if (d < 950) return { x: en.x, y: en.y, z: en.z, isBoss: false };
    }
    this.lockedTargetId = null;
    return null;
  }

  private toggleLockOn(): void {
    if (this.lockedTargetId !== null) {
      this.lockedTargetId = null;
      this.emitHud();
      return;
    }
    const p = this.player;
    const cfX = Math.cos(this.camYaw);
    const cfZ = Math.sin(this.camYaw);
    let bestId: number | 'boss' | null = null;
    let bestScore = Infinity;

    if (this.boss && this.boss.active && !this.boss.defeated) {
      const dx = this.boss.x - p.x;
      const dy = this.boss.y - p.y;
      const dz = this.boss.z - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 850) {
        const dot = (dx * cfX + dz * cfZ) / Math.max(1, Math.hypot(dx, dz));
        bestScore = d * (1.25 - dot * 0.4);
        bestId = 'boss';
      }
    }
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dz = e.z - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 820) {
        const dot = (dx * cfX + dz * cfZ) / Math.max(1, Math.hypot(dx, dz));
        const sc = d * (1.25 - dot * 0.4);
        if (sc < bestScore) {
          bestScore = sc;
          bestId = e.id;
        }
      }
    }
    this.lockedTargetId = bestId;
    if (bestId !== null) {
      this.sound.playPickup();
    }
    this.emitHud();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === 'PLAYING' || this.state === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    if (this.state === 'TITLE_MENU' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }
    if ((this.state === 'GAME_OVER' || this.state === 'VICTORY') && (code === 'Enter' || code === 'Space' || code === 'KeyR')) {
      this.startGame();
      return;
    }

    if (this.state !== 'PLAYING') return;
    this.sound.unlock();

    const isSekiro = this.cameraMode === 'sekiro';

    if (code === 'KeyA') this.input.left = true;
    if (code === 'KeyD') this.input.right = true;
    if (code === 'KeyW') this.input.up = true;
    if (code === 'KeyS') this.input.down = true;
    if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyX') {
      this.input.crouch = true;
    }

    if (code === 'ArrowLeft') {
      if (isSekiro) this.camOrbitInput.left = true;
      else this.input.left = true;
    }
    if (code === 'ArrowRight') {
      if (isSekiro) this.camOrbitInput.right = true;
      else this.input.right = true;
    }
    if (code === 'ArrowUp') {
      if (isSekiro) this.camOrbitInput.up = true;
      else this.input.up = true;
    }
    if (code === 'ArrowDown') {
      if (isSekiro) this.camOrbitInput.down = true;
      else this.input.down = true;
    }

    if (code === 'Space' || (!isSekiro && (code === 'KeyW' || code === 'ArrowUp'))) {
      const isUpKey = code === 'KeyW' || code === 'ArrowUp';
      if (!isUpKey || !this.findGrabbableLadder()) {
        if (!this.input.jumpHeld) this.input.jumpPressed = true;
        this.input.jumpHeld = true;
      }
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') {
      this.input.dashPressed = true;
    }
    if (code === 'KeyJ' || code === 'KeyZ') {
      this.input.slashPressed = true;
    }
    if (code === 'KeyF') {
      this.parryPressed = true;
    }
    if (code === 'KeyK' || code === 'KeyE') {
      this.input.aimWorldX = null;
      this.input.aimWorldY = null;
      this.input.throwPressed = true;
    }
    if (code === 'Tab' || code === 'KeyR') {
      this.toggleLockOn();
    }
    if (code === 'KeyQ' || code === 'KeyG') {
      this.grapplePressed = true;
    }
    if (code === 'KeyC' || code === 'KeyU') {
      this.skyLeapPressed = true;
    }
    if (code === 'KeyM') this.toggleMute();
    if (code === 'KeyN') this.toggleMusicMute();
    if (code === 'KeyV') this.toggleSkeleton();
    if (code === 'KeyT') this.cycleCameraMode();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'KeyA') this.input.left = false;
    if (code === 'KeyD') this.input.right = false;
    if (code === 'KeyW') this.input.up = false;
    if (code === 'KeyS') this.input.down = false;
    if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyX') {
      this.input.crouch = false;
    }
    if (code === 'ArrowLeft') {
      this.camOrbitInput.left = false;
      this.input.left = false;
    }
    if (code === 'ArrowRight') {
      this.camOrbitInput.right = false;
      this.input.right = false;
    }
    if (code === 'ArrowUp') {
      this.camOrbitInput.up = false;
      this.input.up = false;
      if (this.cameraMode !== 'sekiro') this.input.jumpHeld = false;
    }
    if (code === 'ArrowDown') {
      this.camOrbitInput.down = false;
      this.input.down = false;
    }
    if (code === 'Space' || (this.cameraMode !== 'sekiro' && code === 'KeyW')) {
      this.input.jumpHeld = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    this.input.aimWorldX = (sx - this.width * 0.5) / this.zoom + this.camX + this.width * 0.5;
    this.input.aimWorldY = (sy - this.height * 0.5) / this.zoom + this.camY + this.height * 0.5;

    if (this.state === 'PLAYING' && this.cameraMode === 'sekiro') {
      if (this.pointerLocked) {
        this.camYaw = this.normalizeAngle(this.camYaw + e.movementX * 0.003);
        this.camPitch = Math.max(-0.32, Math.min(0.76, this.camPitch + e.movementY * 0.0024));
      } else if (this.isDraggingCamera || (e.buttons & 7) !== 0) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.camYaw = this.normalizeAngle(this.camYaw + dx * 0.0052);
        this.camPitch = Math.max(-0.32, Math.min(0.76, this.camPitch + dy * 0.004));
      }
    }
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.state !== 'PLAYING') return;
    this.sound.unlock();
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.isDraggingCamera = true;
    this.handleMouseMove(e);

    if (this.cameraMode === 'sekiro' && !this.pointerLocked && e.button === 0) {
      try {
        this.canvas.requestPointerLock?.();
      } catch {
        // Fallback drag / arrow orbit handles sandboxed iframes seamlessly
      }
    }

    if (e.button === 0) {
      this.input.slashPressed = true;
    } else if (e.button === 1) {
      e.preventDefault();
      this.toggleLockOn();
    } else if (e.button === 2) {
      this.input.throwPressed = true;
    }
  }

  private handleMouseUp(): void {
    this.isDraggingCamera = false;
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const clampedDt = Math.min(rawDt, 0.05);

      this.accumulator += clampedDt;
      while (this.accumulator >= this.fixedDt) {
        this.step(this.fixedDt);
        this.accumulator -= this.fixedDt;
      }

      this.renderFrame();
      if (this.state === 'PLAYING' && this.lockedTargetId !== null) {
        this.emitHud();
      }
      if (this.renderer.isSoftwareGl) {
        const gl = this.renderer.getGlContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (st === gl.UNSIGNALED) {
              this.softwareTimeoutId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              this.softwareTimeoutId = window.setTimeout(() => tick(performance.now()), 80);
            }
          };
          this.softwareTimeoutId = window.setTimeout(poll, 5);
        } else {
          this.softwareTimeoutId = window.setTimeout(() => tick(performance.now()), 80);
        }
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private step(dt: number): void {
    this.time += dt;
    this.updateRain(dt);

    if (this.state !== 'PLAYING') {
      // Scenic gentle camera drift across rooftops, broken bridge, and palace on title screen
      if (this.state === 'TITLE_MENU') {
        this.camX += dt * 42 * this.titleCamDir;
        if (this.camX > 3650) this.titleCamDir = -1;
        else if (this.camX < -120) this.titleCamDir = 1;
      }
      if (this.state === 'VICTORY') {
        this.updateSlashesAndVfx(dt);
        this.updateDebris(dt);
      }
      return;
    }

    // Decay river dive splash crown fountain timer naturally
    if (this.riverSplashTime > 0) {
      this.riverSplashTime += dt;
      if (this.riverSplashTime > 1.85) this.riverSplashTime = 0;
    }

    this.runTimeSec += dt;

    // Trigger first pursuing enemy taunt once the rooftop chase gets underway
    if (!this.introEnemyTauntPlayed && this.runTimeSec > 4.2 && this.enemies.length > 0) {
      this.introEnemyTauntPlayed = true;
      this.sound.playEnemyVoice(-0.45, 0, true);
    }

    // Palace gate confrontation taunt ("stop — won't let you enter the palace!")
    if (!this.palaceTauntPlayed && this.player.x >= this.level.palaceStartX - 180) {
      this.palaceTauntPlayed = true;
      this.sound.playEnemyVoice(0.42, 1, true);
    }

    // Impact hitstop freeze frames for ultra-tactile sword combat & clashes
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateShake(dt);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
      return;
    }

    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);

    // Decay combo timer
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Update destructible hit shakes
    for (const d of this.level.destructibles) {
      if (d.hitShake > 0) d.hitShake = Math.max(0, d.hitShake - dt * 4);
    }

    // Update entities
    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateShurikens(dt);
    this.updatePickups();
    this.updateDebris(dt);
    this.updateCrownAndRiver(dt);
    this.updateSlashesAndVfx(dt);
    const p = this.player;
    this.updateScarf(
      p.scarf,
      p.x - Math.cos(p.yaw) * 4,
      p.y - 48,
      p.vx,
      p.vy,
      dt,
      6.2,
      120
    );
    this.updateScarf(
      p.capeLower,
      p.x - Math.cos(p.yaw) * 7,
      p.y - 31,
      p.vx * 1.15,
      p.vy,
      dt,
      6.8,
      165
    );
    this.updateCamera(dt);
    this.updateShake(dt);

    // Spawn pursuing reinforcements during rooftop/bridge chase & escape (not inside the boss duel!)
    const inBossZone = this.player.x > this.level.arenaLeft - 240 && !this.boss?.defeated;
    if (!inBossZone && !this.player.hasCrown) {
      const activePursuers = this.enemies.filter((e) => e.state !== 'dead').length;
      const desiredCount = this.player.x < this.level.palaceStartX ? 4 : 3;
      this.spawnTimer -= dt;
      if (activePursuers < desiredCount && this.spawnTimer <= 0) {
        this.spawnReinforcement();
        this.spawnTimer = 3.2;
      }
    }

    // Update distance
    if (this.player.x > this.maxReachedX) {
      this.maxReachedX = this.player.x;
      this.distance = Math.floor((this.maxReachedX - this.startX) / 28);
    }

    // Consume one-shot inputs
    this.input.jumpPressed = false;
    this.input.dashPressed = false;
    this.input.slashPressed = false;
    this.input.throwPressed = false;

    // Emit throttled HUD snapshot to React (~15Hz)
    this.hudEmitTimer -= dt;
    if (this.hudEmitTimer <= 0) {
      this.hudEmitTimer = 0.065;
      this.emitHud();
    }
  }

  private getScore(): number {
    return this.distance * 10 + this.bonusScore;
  }

  private findGrabbableLadder(): Ladder | null {
    const p = this.player;
    for (const l of this.level.ladders) {
      const dx = Math.abs(p.x - l.x);
      if (dx < 32 && Math.abs(p.z) < 68 && p.y >= l.topY - 8 && p.y <= l.bottomY + 18) {
        return l;
      }
    }
    return null;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    p.slashTimer = Math.max(0, p.slashTimer - dt);
    p.clashTimer = Math.max(0, p.clashTimer - dt);
    p.throwCooldown = Math.max(0, p.throwCooldown - dt);
    p.throwTimer = Math.max(0, p.throwTimer - dt);
    p.vaultTimer = Math.max(0, p.vaultTimer - dt);
    p.backflipTimer = Math.max(0, p.backflipTimer - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    p.ladderTopLock = Math.max(0, p.ladderTopLock - dt);
    this.grappleCooldown = Math.max(0, this.grappleCooldown - dt);
    this.skyLeapCooldown = Math.max(0, this.skyLeapCooldown - dt);

    // Passive slow shuriken refill so player always has tactical ranged option
    if (p.shurikens < p.maxShurikens) {
      p.shurikenRegenTimer += dt;
      if (p.shurikenRegenTimer >= 3.2) {
        p.shurikens++;
        p.shurikenRegenTimer = 0;
      }
    } else {
      p.shurikenRegenTimer = 0;
    }

    // Update ghost afterimages
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].life -= dt;
      if (p.afterimages[i].life <= 0) p.afterimages.splice(i, 1);
    }

    // Jump buffer
    if (this.input.jumpPressed) p.jumpBufferTimer = 0.13;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    // Near ladder detection for crisp diegetic signifier
    const grabLadder = this.findGrabbableLadder();
    this.nearLadderId = grabLadder ? grabLadder.id : null;

    // Active Grapple Hook reel animation straight to the high ledge!
    if (this.grappleActive && this.grappleAnchor) {
      this.grappleTimer -= dt;
      const t = 1 - Math.max(0, this.grappleTimer / GRAPPLE_DURATION);
      const ease = 1 - Math.pow(1 - t, 3);
      p.x = this.grappleStart.x + (this.grappleAnchor.x - this.grappleStart.x) * ease;
      p.y = this.grappleStart.y + (this.grappleAnchor.y - this.grappleStart.y) * ease;
      p.z *= 1 - ease * 0.45;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.onGround = false;
      p.action = 'vault';
      p.afterimages.push({
        x: p.x,
        y: p.y,
        z: p.z,
        facing: p.facing,
        yaw: p.yaw,
        action: 'vault',
        runCycle: p.runCycle,
        life: 0.18,
        maxLife: 0.18,
        tint: '#f5d28f',
      });
      if (this.grappleTimer <= 0) {
        this.grappleActive = false;
        p.y = this.grappleAnchor.y;
        p.vy = -210;
        p.vx = Math.cos(p.yaw) * 200;
        p.vz = Math.sin(p.yaw) * 200;
        p.jumpsLeft = 2;
        this.spawnBurst(p.x, p.y, 10, '#ffe49e', 'spark', 180);
        this.sound.playVault();
      }
      return;
    }

    // Update reachable high-ledge Grapple Anchor target indicator
    this.grappleAnchor = this.grappleCooldown <= 0 ? this.findGrappleAnchor() : null;

    // Trigger Grapple Hook skill (Q / G) to zip cleanly onto high rooftops & rafters!
    if (this.grapplePressed) {
      this.grapplePressed = false;
      if (this.grappleCooldown <= 0 && this.grappleAnchor) {
        this.grappleActive = true;
        this.grappleTimer = GRAPPLE_DURATION;
        this.grappleCooldown = GRAPPLE_COOLDOWN;
        this.grappleStart = { x: p.x, y: p.y };
        p.yaw = Math.atan2(0 - p.z, this.grappleAnchor.x - p.x);
        p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
        p.onLadderId = null;
        p.slideTimer = 0;
        p.invulnTimer = Math.max(p.invulnTimer, GRAPPLE_DURATION + 0.08);
        this.sound.playGrappleHook();
        this.spawnBurst(this.grappleAnchor.x, this.grappleAnchor.y, 10, '#ffe29a', 'spark', 170);
        this.addCallout(this.grappleAnchor.x, this.grappleAnchor.y - 22, 'GRAPPLE!', '#ffe29a');
        return;
      }
    }

    // Compute 3D camera-relative directional intent vector
    const isSekiro = this.cameraMode === 'sekiro';
    let wishX = 0;
    let wishZ = 0;
    let fwdInput = 0;
    if (isSekiro) {
      fwdInput = (this.input.up ? 1 : 0) - (this.input.down ? 1 : 0);
      const strafeInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      const cfX = Math.cos(this.camYaw);
      const cfZ = Math.sin(this.camYaw);
      const crX = -Math.sin(this.camYaw);
      const crZ = Math.cos(this.camYaw);
      wishX = cfX * fwdInput + crX * strafeInput;
      wishZ = cfZ * fwdInput + crZ * strafeInput;
      const wLen = Math.hypot(wishX, wishZ);
      if (wLen > 1) {
        wishX /= wLen;
        wishZ /= wLen;
      }
    } else {
      wishX = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      wishZ = 0;
    }
    const wishMag = Math.hypot(wishX, wishZ);
    const wantCrouch = this.input.crouch || (!isSekiro && this.input.down);

    // Trigger Sky Leap / Rising Wind Vault (C / U) for massive vertical elevation!
    if (this.skyLeapPressed) {
      this.skyLeapPressed = false;
      if (this.skyLeapCooldown <= 0) {
        this.skyLeapCooldown = SKY_LEAP_COOLDOWN;
        p.onLadderId = null;
        p.onGround = false;
        p.slideTimer = 0;
        p.vy = SKY_LEAP_VEL;
        const fx = Math.cos(p.yaw);
        const fz = Math.sin(p.yaw);
        const spd = Math.max(Math.hypot(p.vx, p.vz), 210);
        p.vx = fx * spd;
        p.vz = isSekiro ? fz * spd : 0;
        p.jumpsLeft = 1;
        this.sound.playSkyLeap();
        this.spawnBurst(p.x, p.y - 4, 14, '#cce6ff', 'dust', 220);
        this.particles.push({
          x: p.x,
          y: p.y - 8,
          z: p.z,
          vx: 0,
          vy: 24,
          size: 24,
          life: 0.34,
          maxLife: 0.34,
          color: '#bfe3ff',
          alpha: 0.85,
          gravity: 0,
          kind: 'ring',
        });
        this.addCallout(p.x, p.y - 62, 'SKY LEAP!', '#bfe3ff');
      }
    }

    // Ledge mantle animation
    if (p.mantleTimer > 0) {
      p.mantleTimer -= dt;
      const t = 1 - Math.max(0, p.mantleTimer / 0.18);
      const ease = 1 - Math.pow(1 - t, 3);
      p.x = p.mantleStart.x + (p.mantleTarget.x - p.mantleStart.x) * ease;
      p.y = p.mantleStart.y + (p.mantleTarget.y - p.mantleStart.y) * ease;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.action = 'ledge_mantle';
      if (p.mantleTimer <= 0) {
        p.onGround = true;
        p.jumpsLeft = 2;
        p.vx = p.facing * 200;
      }
      return;
    }

    // Trigger Blade Parry & Smoke Counter stance (F)
    if (this.parryPressed) {
      this.parryPressed = false;
      if (p.parryCooldown <= 0 && !this.inWater && p.onLadderId === null) {
        p.parryTimer = 0.32;
        p.parryCooldown = 0.72;
        p.slideTimer = 0;
        p.diveSlashActive = false;
        p.invulnTimer = Math.max(p.invulnTimer, 0.28);
        if (p.onGround) {
          p.vx *= 0.35;
          p.vz *= 0.35;
        }
        this.sound.playSlash(1);
        const fx = Math.cos(p.yaw);
        const fz = Math.sin(p.yaw);
        this.spawnBurst(p.x + fx * 14, p.y - 34, 8, '#ffe28a', 'spark', 150);
        this.spawnBurst(p.x, p.y - 24, 9, '#a7bed8', 'smoke', 95);
        this.slashes.push({
          x: p.x + fx * 12,
          y: p.y - 34,
          z: p.z + fz * 12,
          facing: p.facing,
          yaw: p.yaw,
          angle: 0.35,
          combo: 1,
          life: 0.22,
          maxLife: 0.22,
          radius: 44,
          color: 'parry',
        });
      }
    }

    // Trigger shadow step dash OR evasive shinobi backflip
    if (this.input.dashPressed && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      const lockObj = this.getLockTargetObj();
      const wantBackflip =
        p.onLadderId === null &&
        !this.inWater &&
        ((isSekiro && wantCrouch && p.onGround) ||
          (isSekiro && !lockObj && fwdInput < -0.5 && p.onGround) ||
          (!isSekiro && ((wishX !== 0 && Math.sign(wishX) === -p.facing) || (this.input.down && wishX === 0 && p.onGround))));

      if (wantBackflip) {
        p.backflipTimer = 0.32;
        p.dashCooldown = DASH_COOLDOWN * 0.82;
        p.onLadderId = null;
        p.onGround = false;
        p.slideTimer = 0;
        p.diveSlashActive = false;
        const bx = -Math.cos(p.yaw);
        const bz = isSekiro ? -Math.sin(p.yaw) : 0;
        p.vx = bx * 430;
        p.vz = bz * 430;
        p.vy = -445;
        p.invulnTimer = Math.max(p.invulnTimer, 0.34);
        this.sound.playJump(true);
        this.spawnBurst(p.x, p.y - 16, 10, '#bcd8f5', 'smoke', 120);
        this.addCallout(p.x, p.y - 58, 'BACKFLIP', '#bfe3ff');
      } else {
        p.dashTimer = DASH_DURATION;
        p.dashCooldown = DASH_COOLDOWN;
        p.onLadderId = null;
        p.slideTimer = 0;
        p.diveSlashActive = false;
        let dx = Math.cos(p.yaw);
        let dz = isSekiro ? Math.sin(p.yaw) : 0;
        if (wishMag > 0.1) {
          dx = wishX / wishMag;
          dz = wishZ / wishMag;
          if (!lockObj) {
            p.yaw = Math.atan2(dz, dx);
            p.facing = dx >= 0 ? 1 : -1;
          }
        }
        p.dashDir = dx >= 0 ? 1 : -1;
        p.vy = 0;
        p.vx = dx * DASH_SPEED;
        p.vz = dz * DASH_SPEED;
        p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.06);
        this.sound.playDash();
        this.spawnBurst(p.x, p.y - 26, 9, '#c8dff5', 'dust', 160);
      }
    }

    // Trigger katana slash or aerial plunging helm-breaker
    if (this.input.slashPressed && p.slashCooldown <= 0) {
      if (!p.onGround && !this.inWater && p.onLadderId === null && wantCrouch && !p.diveSlashActive) {
        this.performDiveSlash();
      } else {
        this.performKatanaSlash();
      }
    }

    // Trigger shuriken throw
    if (this.input.throwPressed && p.throwCooldown <= 0 && p.shurikens > 0) {
      this.performShurikenThrow();
    }

    // Active dash state
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vy = 0;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.action = 'dash';
      p.afterimages.push({
        x: p.x,
        y: p.y,
        z: p.z,
        facing: p.facing,
        yaw: p.yaw,
        action: 'dash',
        runCycle: p.runCycle,
        life: 0.22,
        maxLife: 0.22,
        tint: '#9ec4e8',
      });
      // Shatter fragile glass panes or vases while dashing straight through them!
      for (const obj of this.level.destructibles) {
        if (obj.broken || (obj.kind !== 'glass_pane' && obj.kind !== 'vase')) continue;
        if (p.x + 22 > obj.x && p.x - 22 < obj.x + obj.w && Math.abs(p.z) < 42 && p.y > obj.y - obj.h && p.y - p.h < obj.y) {
          this.smashDestructible(obj, p.dashDir, 1.3);
        }
      }
      this.checkHorizontalBounds();
      return;
    }

    // Climbing ladder state
    if (p.onLadderId !== null) {
      const lad = this.level.ladders.find((l) => l.id === p.onLadderId);
      if (!lad) {
        p.onLadderId = null;
      } else {
        p.x += (lad.x - p.x) * Math.min(1, dt * 16);
        p.z += (0 - p.z) * Math.min(1, dt * 14);
        p.vx = 0;
        p.vz = 0;
        let climbDir = 0;
        if (this.input.up) climbDir = -1;
        else if (this.input.down || wantCrouch) climbDir = 1;

        p.vy = climbDir * CLIMB_SPEED;
        p.y += p.vy * dt;
        p.action = 'climb';
        p.jumpsLeft = 2;

        if (climbDir !== 0) {
          p.runCycle += dt * 10;
          const toggle = Math.sin(p.runCycle * 0.9) > 0;
          if (toggle !== p.footstepToggle) {
            p.footstepToggle = toggle;
            this.sound.playLadderRung(lad.style);
          }
        }

        // Smooth top dismount onto rooftop!
        if (p.y <= lad.topY + 4 && climbDir <= 0) {
          p.y = lad.topY;
          p.onLadderId = null;
          p.onGround = true;
          p.vy = -120;
          p.vx = 180;
          p.yaw = 0;
          p.facing = 1;
          p.ladderTopLock = 0.22;
          this.sound.playJump(false);
          return;
        }

        // Bottom dismount
        if (p.y >= lad.bottomY + 10 && climbDir > 0) {
          p.onLadderId = null;
          p.vy = 60;
        }

        // Jump off ladder cleanly!
        if (this.input.jumpPressed && !this.input.up) {
          p.onLadderId = null;
          p.vx = wishMag > 0.1 ? wishX * 320 : p.facing * 320;
          p.vz = isSekiro ? wishZ * 320 : 0;
          p.vy = JUMP_VEL * 0.92;
          p.jumpsLeft = 1;
          this.sound.playJump(false);
        }
        return;
      }
    } else if (grabLadder && p.ladderTopLock <= 0) {
      if (this.input.up && p.y > grabLadder.topY + 12) {
        p.onLadderId = grabLadder.id;
        p.onGround = false;
        p.slideTimer = 0;
        this.inWater = false;
        this.activeRiver = null;
        p.vy = -CLIMB_SPEED;
        this.sound.playLadderRung(grabLadder.style);
        return;
      }
      if ((wantCrouch || (!isSekiro && this.input.down)) && p.y <= grabLadder.topY + 26) {
        p.onLadderId = grabLadder.id;
        p.onGround = false;
        this.inWater = false;
        this.activeRiver = null;
        p.y = grabLadder.topY + 20;
        p.vy = CLIMB_SPEED;
        this.sound.playLadderRung(grabLadder.style);
        return;
      }
    }

    // Check interactive river swimming physics (Gorge River under Broken Bridge & Escape River)
    const hitRiver =
      this.getRiverAt(p.x, p.y, p.z) ??
      (this.inWater && this.activeRiver && p.x >= this.activeRiver.startX && p.x <= this.activeRiver.endX && p.y >= this.activeRiver.waterY - 6
        ? this.activeRiver
        : null);

    if (hitRiver) {
      const wasInWater = this.inWater;
      this.inWater = true;
      this.activeRiver = hitRiver;
      p.onGround = false;
      p.onPlatformId = null;
      p.wallSlideDir = 0;
      p.slideTimer = 0;
      p.jumpsLeft = 2;

      if (!wasInWater) {
        const plungeSpeed = p.vy;
        this.swimStrokeTimer = 0.22;
        p.vy = Math.min(240, Math.max(-60, p.vy * 0.28));
        p.vx *= 0.68;
        p.vz *= 0.68;

        if (plungeSpeed > 235) {
          this.sound.playRiverDive();
          this.riverSplashTime = 0.01;
          this.addShake(9);
          this.flashAlpha = Math.max(this.flashAlpha, 0.2);
          this.spawnBurst(p.x, hitRiver.waterY, 26, '#d9f0ff', 'splash', 310);
        } else {
          this.sound.playSwimStroke();
          this.spawnBurst(p.x, hitRiver.waterY, 12, '#d9f0ff', 'splash', 165);
        }
        this.particles.push({
          x: p.x,
          y: hitRiver.waterY,
          z: p.z,
          vx: 0,
          vy: -12,
          size: 30,
          life: 0.5,
          maxLife: 0.5,
          color: '#e5f5ff',
          alpha: 0.9,
          gravity: 0,
          kind: 'ring',
        });

        if (hitRiver === this.level.river && p.hasCrown) {
          if (!this.victorySwimStarted) {
            this.victorySwimStarted = true;
            this.sound.setMusicMood('victory');
            this.addCallout(p.x, hitRiver.waterY - 58, 'SWIM TO THE TREES →', '#d8f1ff');
          }
        } else if (hitRiver === this.level.river) {
          this.addCallout(p.x, hitRiver.waterY - 54, 'SWIMMING · CLIMB LADDER ←', '#d8f1ff');
        } else {
          this.addCallout(p.x, hitRiver.waterY - 54, 'SWIM · CTRL DIVE · SPACE BREACH', '#d8f1ff');
        }
        this.emitHud();
      }

      // Dolphin breach jump when pressing Space near the surface!
      if ((p.jumpBufferTimer > 0 || this.input.jumpPressed) && p.y <= hitRiver.waterY + 36) {
        p.jumpBufferTimer = 0;
        this.input.jumpPressed = false;
        this.inWater = false;
        this.activeRiver = null;
        p.y = hitRiver.waterY - 10;
        p.vy = JUMP_VEL * 0.96;
        p.vx += Math.cos(p.yaw) * 95;
        p.vz += isSekiro ? Math.sin(p.yaw) * 95 : 0;
        p.jumpsLeft = 1;
        this.sound.playSwimStroke();
        this.sound.playJump(false);
        this.spawnBurst(p.x, hitRiver.waterY, 16, '#d9f0ff', 'splash', 225);
        p.action = 'jump';
        this.emitHud();
      } else {
        if (p.jumpBufferTimer > 0 || this.input.jumpPressed) {
          p.jumpBufferTimer = 0;
          this.input.jumpPressed = false;
          p.vy = -340;
          this.sound.playSwimStroke();
          this.spawnBurst(p.x, p.y - 12, 7, '#bfe8ff', 'splash', 120);
        }

        if (wishMag > 0.08 && p.slashTimer <= 0.05) {
          p.yaw = this.lerpAngle(p.yaw, Math.atan2(wishZ, wishX), Math.min(1, dt * 10));
          p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
        }
        const targetVx = wishX * 260;
        const targetVz = wishZ * 260;
        p.vx += (targetVx - p.vx) * Math.min(1, dt * 6.5);
        p.vz += (targetVz - p.vz) * Math.min(1, dt * 6.5);

        const surfaceY = hitRiver.waterY + 11 + Math.sin(this.time * 4.2) * 4;
        const targetVy = wantCrouch
          ? 215
          : (!isSekiro && this.input.up)
            ? -220
            : (surfaceY - p.y) * 5.2;
        p.vy += (targetVy - p.vy) * Math.min(1, dt * 7.8);

        const prevX = p.x;
        const prevY = p.y;
        const prevZ = p.z;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        this.resolvePlayerWalls(prevX, prevY, prevZ, dt);
        p.x = Math.max(hitRiver.startX + 12, Math.min(hitRiver.endX - 24, p.x));
        p.z = Math.max(-720, Math.min(720, p.z));
        p.y = Math.min(hitRiver.waterY + 124, p.y);
        const swimHoriz = Math.hypot(p.vx, p.vz);
        p.runCycle += Math.max(0.8, swimHoriz * 0.045) * dt;

        this.swimStrokeTimer -= dt;
        if (this.swimStrokeTimer <= 0 && (swimHoriz > 32 || Math.abs(p.vy) > 32 || wantCrouch)) {
          this.swimStrokeTimer = swimHoriz > 180 ? 0.34 : 0.54;
          this.sound.playSwimStroke();
          if (p.y > hitRiver.waterY + 26) {
            this.spawnBurst(p.x + Math.cos(p.yaw) * 6, p.y - 18, 5, '#bfe8ff', 'splash', 95);
          } else {
            this.spawnBurst(p.x - Math.cos(p.yaw) * 10, hitRiver.waterY, 6, '#d9f0ff', 'splash', 110);
            this.particles.push({
              x: p.x - Math.cos(p.yaw) * 14,
              y: hitRiver.waterY,
              z: p.z - Math.sin(p.yaw) * 14,
              vx: -Math.cos(p.yaw) * 20,
              vy: -4,
              size: 18,
              life: 0.45,
              maxLife: 0.45,
              color: '#e5f5ff',
              alpha: 0.72,
              gravity: 0,
              kind: 'ring',
            });
          }
        }

        if (p.slashTimer > 0) {
          p.action = p.slashCombo === 2 ? 'kick' : p.slashCombo === 1 ? 'slash_up' : 'slash';
        } else if (p.throwTimer > 0) {
          p.action = 'throw';
        } else {
          p.action = 'swim';
        }

        // Victory triggers once the shinobi with the crown swims onto the lush pine-tree shore!
        if (hitRiver === this.level.river && p.hasCrown && p.x >= this.level.river.endX - 240) {
          this.addCallout(p.x, hitRiver.waterY - 64, 'SAFE!', '#ffe17d');
          this.triggerVictory();
        }
        return;
      }
    } else if (this.inWater) {
      this.inWater = false;
      this.activeRiver = null;
      this.emitHud();
    }

    // 3D Character Yaw orientation (faces locked enemy in lock-on, else movement direction)
    const lockObj = this.getLockTargetObj();
    if (p.slashTimer <= 0.05) {
      if (lockObj && isSekiro) {
        p.yaw = this.lerpAngle(p.yaw, Math.atan2(lockObj.z - p.z, lockObj.x - p.x), Math.min(1, dt * 16));
      } else if (wishMag > 0.05) {
        p.yaw = this.lerpAngle(p.yaw, Math.atan2(wishZ, wishX), Math.min(1, dt * 15));
      }
      p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
    }

    if (!isSekiro) {
      p.z *= 1 - Math.min(1, dt * 8);
    }

    // Check overhead beam to prevent standing up inside beam while sliding
    const underBeam = this.level.beams.some(
      (b) => p.x + 8 > b.x && p.x - 8 < b.x + b.w && Math.abs(p.z) < 40 && p.y > b.bottomY && p.y - 54 < b.bottomY
    );

    const horizSpeed = Math.hypot(p.vx, p.vz);

    // Parkour slide on ground
    if (p.onGround && wantCrouch && p.slideTimer <= 0 && horizSpeed > 150) {
      p.slideTimer = SLIDE_DURATION;
      const slideSpd = Math.max(horizSpeed, 460);
      p.vx = Math.cos(p.yaw) * slideSpd;
      p.vz = isSekiro ? Math.sin(p.yaw) * slideSpd : 0;
      this.sound.playSlide();
      this.spawnBurst(p.x - Math.cos(p.yaw) * 8, p.y - 4, 6, '#9cb8d4', 'dust', 90);
    }

    if (p.slideTimer > 0) {
      p.slideTimer -= dt;
      if (underBeam && p.slideTimer < 0.08) p.slideTimer = 0.08;
      p.vx *= 1 - dt * 1.1;
      p.vz *= 1 - dt * 1.1;
      if (Math.hypot(p.vx, p.vz) < 220 && !underBeam) p.slideTimer = 0;
    } else {
      const topSpeed = this.combo >= 3 ? SPRINT_BOOST : MOVE_SPEED;
      const targetVx = wishX * topSpeed;
      const targetVz = wishZ * topSpeed;
      const accel = p.onGround ? (wishMag > 0.05 ? GROUND_ACCEL : GROUND_DECEL) : AIR_ACCEL;
      const dvx = targetVx - p.vx;
      const dvz = targetVz - p.vz;
      const dMag = Math.hypot(dvx, dvz);
      if (dMag > 0.001) {
        const step = Math.min(dMag, accel * dt);
        p.vx += (dvx / dMag) * step;
        p.vz += (dvz / dMag) * step;
      }
    }

    // Coyote timer
    if (p.onGround) {
      p.coyoteTimer = 0.12;
      p.jumpsLeft = 2;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Jump / Slide-Vault / Wall-Jump / Double-Jump execution
    if (p.jumpBufferTimer > 0) {
      if (p.slideTimer > 0 && !underBeam) {
        p.vy = JUMP_VEL * 1.05;
        const vaultSpd = Math.max(Math.hypot(p.vx, p.vz), 515);
        p.vx = Math.cos(p.yaw) * vaultSpd;
        p.vz = isSekiro ? Math.sin(p.yaw) * vaultSpd : 0;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
        p.slideTimer = 0;
        p.vaultTimer = 0.34;
        this.addComboPoints(30);
        this.sound.playVault();
        this.spawnBurst(p.x, p.y - 8, 9, '#cce4ff', 'dust', 150);
        this.addCallout(p.x, p.y - 54, 'SLIDE VAULT +30', '#cde6ff');
      } else if (p.coyoteTimer > 0) {
        p.vy = JUMP_VEL;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
        p.slideTimer = 0;
        this.sound.playJump(false);
        this.spawnBurst(p.x, p.y - 2, 7, '#a8c6e2', 'dust', 110);
      } else if (p.wallSlideDir !== 0) {
        p.vy = JUMP_VEL * 0.96;
        p.vx = -p.wallSlideDir * 410;
        p.facing = (-p.wallSlideDir) as 1 | -1;
        p.yaw = p.facing === 1 ? 0 : Math.PI;
        p.wallSlideDir = 0;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
        this.sound.playJump(false);
        this.spawnBurst(p.x, p.y - 20, 8, '#ffd285', 'spark', 180);
        this.addCallout(p.x, p.y - 54, 'WALL KICK', '#f5d28f');
      } else if (p.jumpsLeft > 0) {
        p.vy = DOUBLE_JUMP_VEL;
        p.jumpsLeft--;
        p.jumpBufferTimer = 0;
        p.diveSlashActive = false;
        this.sound.playJump(true);
        this.particles.push({
          x: p.x,
          y: p.y - 8,
          z: p.z,
          vx: 0,
          vy: 20,
          size: 16,
          life: 0.28,
          maxLife: 0.28,
          color: '#c8e0f5',
          alpha: 0.72,
          gravity: 0,
          kind: 'ring',
        });
      }
    }

    // Variable jump height cut when releasing jump early
    if (!this.input.jumpHeld && p.vy < -210 && p.backflipTimer <= 0 && p.vaultTimer <= 0) {
      p.vy *= 0.86;
    }

    // Drop through one-way upper decks when pressing Crouch/Down + Jump
    let dropThroughOneWay = false;
    if (p.onGround && wantCrouch && this.input.jumpHeld) {
      dropThroughOneWay = true;
    }

    // Gravity + fast fall + plunge momentum
    if (p.diveSlashActive) {
      p.vy = 860;
      p.vx = Math.cos(p.yaw) * 235;
      p.vz = isSekiro ? Math.sin(p.yaw) * 235 : 0;
      p.afterimages.push({
        x: p.x,
        y: p.y,
        z: p.z,
        facing: p.facing,
        yaw: p.yaw,
        action: 'dive_slash',
        runCycle: p.runCycle,
        life: 0.2,
        maxLife: 0.2,
        tint: '#ffe18c',
      });
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        if (Math.abs(e.x - p.x) < 46 && Math.abs(e.z - p.z) < 46 && Math.abs(e.y - 24 - p.y) < 44) {
          this.hitEnemy(e, 3, Math.cos(p.yaw) * 260, 220, true, Math.sin(p.yaw) * 260);
        }
      }
      for (const obj of this.level.destructibles) {
        if (!obj.broken && p.x + 24 > obj.x && p.x - 24 < obj.x + obj.w && Math.abs(p.z) < 46 && p.y > obj.y - obj.h - 10 && p.y - p.h < obj.y) {
          this.smashDestructible(obj, p.facing, 1.45);
        }
      }
    } else {
      if (p.backflipTimer > 0 || p.vaultTimer > 0) {
        p.afterimages.push({
          x: p.x,
          y: p.y,
          z: p.z,
          facing: p.facing,
          yaw: p.yaw,
          action: p.backflipTimer > 0 ? 'backflip' : 'vault',
          runCycle: p.runCycle,
          life: 0.17,
          maxLife: 0.17,
          tint: p.backflipTimer > 0 ? '#a8d5ff' : '#d5ecff',
        });
      }
      const gravMult = !p.onGround && wantCrouch && p.vy > 0 ? 1.48 : 1;
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * gravMult * dt);
    }

    // Move X/Z & check wall collisions / ledge mantle
    const prevY = p.y;
    const prevX = p.x;
    const prevZ = p.z;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.wallSlideDir = 0;
    this.resolvePlayerWalls(prevX, prevY, prevZ, dt);
    this.resolveSolidObjectsAndProps(prevX, prevZ);

    // Move Y & check 3D rooftop/bridge/courtyard collisions
    p.y += p.vy * dt;
    const wasOnGround = p.onGround;
    p.onGround = false;
    p.onPlatformId = null;

    for (const plat of this.level.platforms) {
      if (p.x + 10 <= plat.x || p.x - 10 >= plat.x + plat.w) continue;
      if (Math.abs(p.z) > this.getPlatformHalfZ(plat)) continue;
      if (plat.isOneWay && dropThroughOneWay) continue;
      if (p.vy >= 0 && prevY <= plat.y + 12 && p.y >= plat.y) {
        if (!wasOnGround && p.vy > 220) {
          const inPuddle = plat.puddles.some((pd) => p.x > plat.x + pd.rx && p.x < plat.x + pd.rx + pd.w);
          this.sound.playLand(p.vy > 560, inPuddle, plat.style);
          this.spawnBurst(p.x, plat.y - 1, inPuddle ? 10 : 6, inPuddle ? '#b8daf5' : '#94a8bf', inPuddle ? 'splash' : 'dust', 140);
          if (p.vy > 640) this.addShake(4);
        }
        p.y = plat.y;
        p.vy = 0;
        p.onGround = true;
        p.onPlatformId = plat.id;
        if (p.diveSlashActive) {
          p.diveSlashActive = false;
          this.performDiveImpact(plat.y);
        }
        break;
      }
    }

    // Vault over AC units / crates with crisp speed boost!
    for (const v of this.level.vaults) {
      if (v.vaulted) continue;
      const inX = p.x + 12 > v.x && p.x - 12 < v.x + v.w;
      const nearTop = p.y <= v.y + 6 && p.y >= v.y - v.h - 24;
      if (inX && nearTop && Math.abs(p.z) < 42 && Math.hypot(p.vx, p.vz) > 130) {
        v.vaulted = true;
        p.vaultTimer = 0.24;
        p.vy = Math.min(p.vy, -370);
        const vSpd = Math.max(Math.hypot(p.vx, p.vz), 495);
        p.vx = Math.cos(p.yaw) * vSpd;
        p.vz = isSekiro ? Math.sin(p.yaw) * vSpd : 0;
        p.jumpsLeft = 2;
        this.addComboPoints(45);
        this.sound.playVault();
        this.spawnBurst(v.x + v.w * 0.5, v.y - v.h, 8, '#ffd17a', 'spark', 190);
        this.addCallout(v.x + v.w * 0.5, v.y - v.h - 22, 'VAULT +45', '#ffd285');
      }
    }

    // Overhead beam head bump if standing
    if (p.slideTimer <= 0) {
      for (const b of this.level.beams) {
        if (p.x + 8 > b.x && p.x - 8 < b.x + b.w && Math.abs(p.z) < 36) {
          if (p.y > b.bottomY && p.y - 54 < b.bottomY && p.y - 54 > b.topY) {
            if (Math.hypot(p.vx, p.vz) > 220 && p.onGround) {
              p.slideTimer = 0.28;
              this.sound.playSlide();
            } else {
              p.x = prevX;
              p.z = prevZ;
              p.vx *= -0.2;
              p.vz *= -0.2;
            }
          }
        }
      }
    }

    // Crisp walking & sprinting rooftop footsteps across all materials + wet puddles
    const moveMag = Math.hypot(p.vx, p.vz);
    if (p.onGround && moveMag > 42 && p.slideTimer <= 0) {
      p.runCycle += dt * (moveMag / 34 + 1.1);
      const toggle = Math.sin(p.runCycle) > 0;
      if (toggle !== p.footstepToggle) {
        p.footstepToggle = toggle;
        const plat = this.level.platforms.find((pl) => pl.id === p.onPlatformId);
        const wet = Boolean(plat?.puddles.some((pd) => p.x > plat.x + pd.rx && p.x < plat.x + pd.rx + pd.w));
        const volScale = Math.max(0.65, Math.min(1.18, moveMag / 340));
        this.sound.playFootstep(wet, plat?.style ?? 'concrete', 0, volScale);
        if (wet) {
          this.spawnBurst(p.x - Math.cos(p.yaw) * 6, p.y - 1, 4, '#c2dff8', 'splash', 110);
        }
      }
    } else if (!p.onGround) {
      p.runCycle += dt * 7;
    }

    // Keep player inside the handcrafted world left edge
    if (p.x < -190) {
      p.x = -190;
      p.vx = Math.max(0, p.vx);
    }

    // Fall into misty chasm outside any river -> grapple recovery (-1 HP) or game over
    const inRiverSpan =
      (this.level.gorgeRiver && p.x >= this.level.gorgeRiver.startX && p.x <= this.level.gorgeRiver.endX) ||
      (p.x >= this.level.river.startX && p.x <= this.level.river.endX);
    const fallLimit = BASE_Y + 460;
    if (p.y > fallLimit && !inRiverSpan) {
      this.damagePlayer(1, p.facing * 120);
      if (this.state === 'PLAYING') {
        const rescue =
          this.level.platforms
            .filter((pl) => !pl.isOneWay && pl.x + pl.w > p.x - 180)
            .sort((a, b) => Math.abs(a.x + 60 - p.x) - Math.abs(b.x + 60 - p.x))[0] ||
          this.level.platforms[0];
        if (rescue) {
          p.x = Math.max(rescue.x + 48, Math.min(rescue.x + rescue.w - 48, p.x));
          p.y = rescue.y - 24;
          p.z = 0;
          p.vx = 140;
          p.vy = -340;
          p.vz = 0;
          p.jumpsLeft = 2;
          p.invulnTimer = 1.4;
          this.spawnBurst(p.x, p.y, 14, '#c8dff5', 'smoke', 120);
          this.addCallout(p.x, p.y - 44, 'RECOVERED', '#cbd5e1');
        }
      }
    }

    // Determine rendered action state
    if (p.clashTimer > 0) p.action = 'clash';
    else if (p.diveSlashActive) p.action = 'dive_slash';
    else if (p.parryTimer > 0) p.action = 'parry';
    else if (p.backflipTimer > 0) p.action = 'backflip';
    else if (p.slashTimer > 0) {
      p.action = p.slashCombo === 2 ? 'kick' : p.slashCombo === 1 ? 'slash_up' : 'slash';
    } else if (p.throwTimer > 0) p.action = 'throw';
    else if (p.slideTimer > 0) p.action = 'slide';
    else if (p.vaultTimer > 0) p.action = 'vault';
    else if (p.wallSlideDir !== 0) p.action = 'wall_slide';
    else if (!p.onGround) p.action = p.vy < 0 ? (p.jumpsLeft === 0 ? 'double_jump' : 'jump') : 'fall';
    else if (moveMag > 28) p.action = 'run';
    else p.action = 'idle';
  }

  private getRiverAt(x: number, y: number, z = 0): { startX: number; endX: number; waterY: number } | null {
    const gr = this.level.gorgeRiver;
    if (gr && x >= gr.startX + 4 && x <= gr.endX - 4 && Math.abs(z) <= 740 && y >= gr.waterY - 4) {
      return gr;
    }
    const r = this.level.river;
    if (r && x >= r.startX + 4 && x <= r.endX - 4 && Math.abs(z) <= 740 && y >= r.waterY - 4) {
      return r;
    }
    return null;
  }

  private resolveSolidObjectsAndProps(prevX: number, prevZ: number): void {
    const p = this.player;
    const halfW = 12;

    // 1. Unbroken destructibles (tables, chairs, crates, vases, unbroken glass panes)
    for (const obj of this.level.destructibles) {
      if (obj.broken) continue;
      const objLeft = obj.x;
      const objRight = obj.x + obj.w;
      const objTop = obj.y - obj.h;
      const objBot = obj.y;

      if (
        p.x + halfW > objLeft &&
        p.x - halfW < objRight &&
        p.y > objTop &&
        p.y - 54 < objBot &&
        Math.abs(p.z) < 46
      ) {
        const overlapLeft = (p.x + halfW) - objLeft;
        const overlapRight = objRight - (p.x - halfW);
        if (overlapLeft < overlapRight) {
          p.x = objLeft - halfW;
        } else {
          p.x = objRight + halfW;
        }
        p.vx = 0;
        p.vz = 0;
      }
    }

    // 2. All platform building props (torii gates, water tanks, antennas, shrine posts, banners, chimneys)
    for (const plat of this.level.platforms) {
      for (const pr of plat.props) {
        const propLeft = plat.x + pr.rx;
        const propRight = plat.x + pr.rx + pr.w;
        const propTop = plat.y - pr.h;
        const propBot = plat.y;

        if (
          p.x + halfW > propLeft &&
          p.x - halfW < propRight &&
          p.y > propTop &&
          p.y - 54 < propBot &&
          Math.abs(p.z) < 52
        ) {
          const overlapLeft = (p.x + halfW) - propLeft;
          const overlapRight = propRight - (p.x - halfW);
          if (overlapLeft < overlapRight) {
            p.x = propLeft - halfW;
          } else {
            p.x = propRight + halfW;
          }
          p.vx = 0;
          p.vz = 0;
        }
      }
    }
  }

  private resolvePlayerWalls(prevX: number, prevY: number, prevZ: number, dt: number): void {
    const p = this.player;
    const halfW = 11;

    for (const plat of this.level.platforms) {
      if (plat.isOneWay) continue;
      const inVert = p.y > plat.y + 10 && p.y - 52 < plat.y + plat.h;
      if (!inVert) continue;
      const halfZ = this.getPlatformHalfZ(plat);
      if (Math.abs(p.z) > halfZ) continue;

      // Hitting left wall face of building
      if (prevX + halfW <= plat.x + 6 && p.x + halfW > plat.x) {
        if (p.y > plat.y + 6 && p.y <= plat.y + 62 && p.vy > -180) {
          p.mantleTimer = 0.16;
          p.mantleStart = { x: plat.x - 10, y: p.y };
          p.mantleTarget = { x: plat.x + 26, y: p.y };
          p.facing = 1;
          p.yaw = 0;
          this.sound.playVault();
          this.spawnBurst(plat.x, plat.y + 4, 5, '#b8d0e8', 'dust', 90);
          return;
        }
        p.x = plat.x - halfW;
        p.vx = 0;
        if (!p.onGround && p.vy > 0 && (this.input.right || p.facing === 1)) {
          p.wallSlideDir = 1;
          p.vy = Math.min(p.vy, WALL_SLIDE_MAX);
          if (Math.random() < dt * 20) this.spawnBurst(plat.x, p.y - 16, 1, '#b8d0e8', 'dust', 40);
        }
      }
      // Hitting right wall face
      else if (prevX - halfW >= plat.x + plat.w - 6 && p.x - halfW < plat.x + plat.w) {
        if (p.y > plat.y + 6 && p.y <= plat.y + 62 && p.vy > -180) {
          p.mantleTimer = 0.16;
          p.mantleStart = { x: plat.x + plat.w + 10, y: p.y };
          p.mantleTarget = { x: plat.x + plat.w - 26, y: p.y };
          p.facing = -1;
          p.yaw = Math.PI;
          this.sound.playVault();
          return;
        }
        p.x = plat.x + plat.w + halfW;
        p.vx = 0;
        if (!p.onGround && p.vy > 0 && (this.input.left || p.facing === -1)) {
          p.wallSlideDir = -1;
          p.vy = Math.min(p.vy, WALL_SLIDE_MAX);
        }
      }
      // Hitting front/back Z faces of solid building while airborne or swimming
      else if (Math.abs(prevZ) > halfZ - 6 && p.x + halfW > plat.x + 8 && p.x - halfW < plat.x + plat.w - 8) {
        if (p.y > plat.y + 6 && p.y <= plat.y + 62 && p.vy > -180) {
          p.mantleTimer = 0.16;
          p.mantleStart = { x: p.x, y: p.y };
          p.mantleTarget = { x: p.x, y: plat.y };
          p.z = Math.sign(prevZ || 1) * (halfZ - 26);
          this.sound.playVault();
          return;
        }
        p.z = Math.sign(prevZ || 1) * (halfZ + 2);
        p.vz = 0;
      }
    }
  }

  private checkHorizontalBounds(): void {
    const p = this.player;
    for (const plat of this.level.platforms) {
      if (plat.isOneWay) continue;
      if (p.y > plat.y + 10 && Math.abs(p.z) <= this.getPlatformHalfZ(plat) && p.x + 11 > plat.x && p.x - 11 < plat.x + plat.w) {
        if (p.dashDir > 0 && p.x - plat.x < 34) p.x = plat.x - 11;
        else if (p.dashDir < 0 && plat.x + plat.w - p.x < 34) p.x = plat.x + plat.w + 11;
      }
    }
  }

  private performDiveSlash(): void {
    const p = this.player;
    p.diveSlashActive = true;
    p.slashCooldown = 0.34;
    p.slideTimer = 0;
    p.backflipTimer = 0;
    p.vy = 860;
    const fx = Math.cos(p.yaw);
    const fz = Math.sin(p.yaw);
    p.vx = fx * 235;
    p.vz = this.cameraMode === 'sekiro' ? fz * 235 : 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.28);
    this.sound.playSlash(2);
    this.spawnBurst(p.x, p.y - 24, 9, '#ffe28a', 'spark', 190, p.z);
    this.slashes.push({
      x: p.x + fx * 8,
      y: p.y - 10,
      z: p.z + fz * 8,
      facing: p.facing,
      yaw: p.yaw,
      angle: 1.25,
      combo: 2,
      life: 0.24,
      maxLife: 0.24,
      radius: 62,
      color: 'player',
    });
  }

  private performDiveImpact(floorY: number): void {
    const p = this.player;
    this.sound.playLand(true, false, 'slate_pagoda');
    this.sound.playSwordClash(0);
    this.hitstopTimer = 0.065;
    this.flashAlpha = Math.max(this.flashAlpha, 0.22);
    this.addShake(11);
    this.slashes.push({
      x: p.x,
      y: floorY - 18,
      z: p.z,
      facing: p.facing,
      yaw: p.yaw,
      angle: 0,
      combo: 2,
      life: 0.24,
      maxLife: 0.24,
      radius: 96,
      color: 'parry',
    });
    this.particles.push({
      x: p.x,
      y: floorY - 4,
      z: p.z,
      vx: 0,
      vy: 0,
      size: 28,
      life: 0.36,
      maxLife: 0.36,
      color: '#ffe28a',
      alpha: 0.92,
      gravity: 0,
      kind: 'ring',
    });
    this.spawnBurst(p.x, floorY - 6, 22, '#ffe28a', 'spark', 320, p.z);
    this.spawnBurst(p.x, floorY - 4, 14, '#c4ddf5', 'dust', 220, p.z);

    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const distXZ = Math.hypot(e.x - p.x, e.z - p.z);
      if (distXZ < 112 && Math.abs(e.y - floorY) < 64) {
        const ang = Math.atan2(e.z - p.z, e.x - p.x);
        this.hitEnemy(e, 3, Math.cos(ang) * 340, -340, true, Math.sin(ang) * 340);
        hitAny = true;
      }
    }
    const b = this.boss;
    if (b && b.active && !b.defeated && Math.hypot(b.x - p.x, b.z - p.z) < 120 && Math.abs(b.y - floorY) < 76) {
      this.hitBoss(2, (b.x >= p.x ? 1 : -1) * 240, true);
      b.state = 'clash';
      b.stateTimer = 0.28;
      hitAny = true;
    }
    for (const obj of this.level.destructibles) {
      if (!obj.broken && Math.abs(obj.x + obj.w * 0.5 - p.x) < 108 && Math.abs(p.z) < 105 && Math.abs(obj.y - floorY) < 48) {
        this.smashDestructible(obj, obj.x + obj.w * 0.5 >= p.x ? 1 : -1, 1.5);
        hitAny = true;
      }
    }
    if (hitAny) {
      this.addComboPoints(90);
      this.addCallout(p.x, floorY - 66, 'HELM BREAKER +90', '#ffe28a');
    } else {
      this.addCallout(p.x, floorY - 56, 'HELM BREAKER', '#cfe8ff');
    }
  }

  private performKatanaSlash(): void {
    const p = this.player;
    const withinCombo = this.time - this.lastAttackTime <= 0.78;
    const nextCombo: 0 | 1 | 2 = withinCombo
      ? p.slashCombo === 0
        ? 1
        : p.slashCombo === 1
          ? 2
          : 0
      : 0;
    p.slashCombo = nextCombo;
    this.lastAttackTime = this.time;

    // Auto-orient toward locked enemy or follow Sekiro camera yaw when attacking cleanly
    const lockObj = this.getLockTargetObj();
    if (lockObj) {
      p.yaw = Math.atan2(lockObj.z - p.z, lockObj.x - p.x);
      p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
    } else if (this.cameraMode === 'sekiro') {
      const fwd = (this.input.up ? 1 : 0) - (this.input.down ? 1 : 0);
      const str = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      if (fwd !== 0 || str !== 0) {
        const ax = Math.cos(this.camYaw) * fwd - Math.sin(this.camYaw) * str;
        const az = Math.sin(this.camYaw) * fwd + Math.cos(this.camYaw) * str;
        p.yaw = Math.atan2(az, ax);
        p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
      } else {
        p.yaw = this.camYaw;
        p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
      }
    }

    const fx = Math.cos(p.yaw);
    const fz = Math.sin(p.yaw);
    const isKick = nextCombo === 2;
    const isUpper = nextCombo === 1;

    p.slashTimer = isKick ? 0.24 : 0.19;
    p.slashCooldown = isKick ? 0.3 : 0.23;

    const slashX = p.x + fx * (isKick ? 30 : 26);
    const slashY = p.y - (isKick ? 34 : isUpper ? 36 : 30);
    const slashZ = p.z + fz * (isKick ? 30 : 26);
    const radius = isKick ? 74 : isUpper ? 66 : 64;

    // Kinetic 3D lunge forward for martial-arts feel
    if (p.onGround) {
      const lungeSpd = Math.max(Math.hypot(p.vx, p.vz), isKick ? 390 : 320);
      p.vx = fx * lungeSpd;
      p.vz = this.cameraMode === 'sekiro' ? fz * lungeSpd : 0;
    }

    this.sound.playSlash(nextCombo);
    this.slashes.push({
      x: p.x + fx * (isKick ? 14 : 12),
      y: slashY,
      z: p.z + fz * (isKick ? 14 : 12),
      facing: p.facing,
      yaw: p.yaw,
      angle: isKick ? -0.28 : isUpper ? -0.45 : -0.15,
      combo: nextCombo,
      life: isKick ? 0.22 : 0.18,
      maxLife: isKick ? 0.22 : 0.18,
      radius,
      color: 'player',
    });

    if (isKick) {
      this.particles.push({
        x: p.x + fx * 26,
        y: p.y - 34,
        z: p.z + fz * 26,
        vx: fx * 70,
        vy: -10,
        vz: fz * 70,
        size: 14,
        life: 0.24,
        maxLife: 0.24,
        color: '#f5b85c',
        alpha: 0.8,
        gravity: 0,
        kind: 'ring',
      });
      this.spawnBurst(p.x + fx * 32, p.y - 34, 8, '#f5c26b', 'spark', 220, p.z + fz * 32);
    }

    // 1. Deflect incoming enemy shurikens right back in 3D!
    let parried = false;
    for (const sh of this.shurikens) {
      if (sh.owner === 'enemy' && !sh.deflected) {
        const d = Math.hypot(sh.x - slashX, sh.y - slashY, sh.z - slashZ);
        if (d < radius + 28) {
          sh.deflected = true;
          sh.owner = 'player';
          const target = this.findNearestEnemy(sh.x, sh.y, sh.z, 720);
          if (target) {
            const tx = target.x - sh.x;
            const ty = target.y - 30 - sh.y;
            const tz = target.z - sh.z;
            const tLen = Math.hypot(tx, ty, tz) || 1;
            sh.vx = (tx / tLen) * 980;
            sh.vy = (ty / tLen) * 980;
            sh.vz = (tz / tLen) * 980;
          } else {
            sh.vx = -sh.vx * 1.45;
            sh.vy = -sh.vy * 0.4;
            sh.vz = -sh.vz * 1.45;
          }
          sh.life = 2.0;
          parried = true;
          this.deflects++;
          this.pRefillShuriken(1);
          this.addComboPoints(120);
          const parryPan = Math.max(-0.9, Math.min(0.9, (sh.x - p.x) / 420));
          this.sound.playParry(parryPan);
          this.hitstopTimer = 0.055;
          this.flashAlpha = 0.22;
          this.addShake(8);
          this.spawnBurst(sh.x, sh.y, 16, '#ffd166', 'spark', 320, sh.z);
          this.addCallout(sh.x, sh.y - 24, 'DEFLECT +120', '#ffd166');
        }
      }
    }

    // 2. Smash destructible wooden tables, chairs, glass panes, crates, and ceramic vases!
    for (const obj of this.level.destructibles) {
      if (obj.broken) continue;
      const cx = obj.x + obj.w * 0.5;
      const cy = obj.y - obj.h * 0.5;
      const dx = cx - p.x;
      const dy = cy - slashY;
      const dz = 0 - p.z;
      const fwdDot = dx * fx + dz * fz;
      if ((fwdDot >= -22 || Math.hypot(dx, dz) < 42) && Math.hypot(dx - fx * 20, dy, dz - fz * 20) < radius + obj.w * 0.48) {
        this.smashDestructible(obj, Math.sign(dx) || p.facing, isKick ? 1.35 : 1.0);
      }
    }

    // 3. Strike or CLASH steel-on-steel with enemy ninjas within 3D blade reach
    const dmg = isKick ? 3 : 2;
    const kSpd = isKick ? 560 : isUpper ? 260 : 340;
    const kx = fx * kSpd;
    const kz = fz * kSpd;
    const ky = isKick ? -260 : isUpper ? -340 : -140;

    let hitAny = false;
    let clashed = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - p.x;
      const dy = e.y - 28 - slashY;
      const dz = e.z - p.z;
      const fwdDot = dx * fx + dz * fz;
      if (fwdDot >= -22 || Math.hypot(dx, dz) < 40) {
        if (Math.hypot(dx - fx * 18, dy, dz - fz * 18) < radius + 20) {
          if (!isKick && e.attackTimer > 0) {
            clashed = true;
            this.clashes++;
            const mx = (p.x + e.x) * 0.5;
            const my = p.y - 34;
            const mz = (p.z + e.z) * 0.5;
            const pan = Math.max(-0.9, Math.min(0.9, (mx - p.x) / 420));
            this.sound.playSwordClash(pan);
            p.clashTimer = 0.22;
            p.vx = -fx * 240;
            p.vz = -fz * 240;
            p.invulnTimer = Math.max(p.invulnTimer, 0.34);
            e.clashTimer = 0.28;
            e.attackTimer = 0;
            e.stunTimer = 0.36;
            e.vx = -Math.cos(e.yaw) * 320;
            e.vz = -Math.sin(e.yaw) * 320;
            this.triggerClashVfx(mx, my, 'CLASH!', mz);
          } else {
            this.hitEnemy(e, dmg, kx, ky, true, kz);
            hitAny = true;
          }
        }
      }
    }

    // 4. Strike or CLASH steel-on-steel with the Samurai Boss!
    const b = this.boss;
    if (b && b.active && !b.defeated) {
      const dx = b.x - p.x;
      const dy = b.y - 38 - slashY;
      const dz = b.z - p.z;
      const fwdDot = dx * fx + dz * fz;
      if ((fwdDot >= -28 || Math.hypot(dx, dz) < 48) && Math.hypot(dx - fx * 22, dy, dz - fz * 22) < radius + 36) {
        const bossSwinging =
          b.state === 'slash' ||
          b.state === 'heavy_slash' ||
          (b.state === 'telegraph' && b.stateTimer < 0.22);
        if (!isKick && bossSwinging) {
          clashed = true;
          this.clashes++;
          const mx = (p.x + b.x) * 0.5;
          const my = b.y - 44;
          const mz = (p.z + b.z) * 0.5;
          const pan = Math.max(-0.9, Math.min(0.9, (mx - p.x) / 420));
          this.sound.playSwordClash(pan);
          p.clashTimer = 0.24;
          p.vx = -fx * 290;
          p.vz = -fz * 290;
          p.invulnTimer = Math.max(p.invulnTimer, 0.42);
          b.state = 'clash';
          b.stateTimer = 0.36;
          b.clashFlash = 1.0;
          b.vx = -Math.cos(b.yaw) * 220;
          b.vz = -Math.sin(b.yaw) * 220;
          b.hp = Math.max(1, b.hp - 1);
          this.addComboPoints(140);
          this.triggerClashVfx(mx, my, 'STEEL CLASH +140', mz);
        } else {
          this.hitBoss(dmg, fx * 180, true);
          hitAny = true;
        }
      }
    }

    if (hitAny && !parried && !clashed) {
      this.hitstopTimer = isKick ? 0.068 : 0.045;
      this.addShake(isKick ? 9.5 : 6.5);
      if (isKick) {
        this.addCallout(p.x + fx * 42, p.y - 68, 'ROUNDHOUSE', '#f5c26b');
      }
    }
  }

  private triggerClashVfx(mx: number, my: number, label: string, mz = this.player.z): void {
    this.hitstopTimer = 0.075;
    this.flashAlpha = 0.24;
    this.addShake(10);
    this.slashes.push({
      x: mx,
      y: my,
      z: mz,
      facing: this.player.facing,
      yaw: this.player.yaw,
      angle: 0,
      combo: 0,
      life: 0.2,
      maxLife: 0.2,
      radius: 56,
      color: 'parry',
    });
    this.particles.push({
      x: mx,
      y: my,
      z: mz,
      vx: 0,
      vy: 0,
      size: 20,
      life: 0.26,
      maxLife: 0.26,
      color: '#fff4cf',
      alpha: 0.9,
      gravity: 0,
      kind: 'ring',
    });
    this.spawnBurst(mx, my, 20, '#ffe394', 'spark', 360, mz);
    this.spawnBurst(mx, my, 10, '#ffffff', 'spark', 280, mz);
    this.addCallout(mx, my - 30, label, '#ffe394');
    this.sound.playPlayerVoice(false);
  }

  private performShurikenThrow(): void {
    const p = this.player;
    p.shurikens--;
    p.throwTimer = 0.14;
    p.throwCooldown = 0.22;

    const lockObj = this.getLockTargetObj();
    if (lockObj) {
      p.yaw = Math.atan2(lockObj.z - p.z, lockObj.x - p.x);
      p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
    } else if (this.cameraMode === 'sekiro') {
      p.yaw = this.camYaw;
      p.facing = Math.cos(p.yaw) >= 0 ? 1 : -1;
    }

    const ox = p.x + Math.cos(p.yaw) * 14;
    const oy = p.y - 36;
    const oz = p.z + Math.sin(p.yaw) * 14;
    const spd = 920;
    let vx = Math.cos(p.yaw) * spd;
    let vy = 0;
    let vz = Math.sin(p.yaw) * spd;

    if (lockObj) {
      const dx = lockObj.x - ox;
      const dy = lockObj.y - 32 - oy;
      const dz = lockObj.z - oz;
      const len = Math.hypot(dx, dy, dz) || 1;
      vx = (dx / len) * spd;
      vy = (dy / len) * spd;
      vz = (dz / len) * spd;
    } else if (this.cameraMode === 'sekiro') {
      const cp = Math.cos(this.camPitch);
      vx = Math.cos(this.camYaw) * cp * spd;
      vy = Math.sin(this.camPitch) * spd;
      vz = Math.sin(this.camYaw) * cp * spd;
    } else if (this.input.aimWorldX !== null && this.input.aimWorldY !== null) {
      const ang = Math.atan2(this.input.aimWorldY - oy, this.input.aimWorldX - ox);
      vx = Math.cos(ang) * spd;
      vy = Math.sin(ang) * spd;
      vz = 0;
      p.yaw = vx >= 0 ? 0 : Math.PI;
      p.facing = vx >= 0 ? 1 : -1;
    } else {
      const target = this.enemies
        .filter((e) => e.state !== 'dead' && Math.sign(e.x - ox) === p.facing && Math.abs(e.x - ox) < 620)
        .sort((a, b) => Math.abs(a.x - ox) - Math.abs(b.x - ox))[0];
      if (target) {
        const dx = target.x - ox;
        const dy = target.y - 32 - oy;
        const dz = target.z - oz;
        const len = Math.hypot(dx, dy, dz) || 1;
        vx = (dx / len) * spd;
        vy = (dy / len) * spd;
        vz = (dz / len) * spd;
      }
    }

    this.shurikens.push({
      id: this.nextShurikenId++,
      owner: 'player',
      x: ox,
      y: oy,
      z: oz,
      vx,
      vy,
      vz,
      rot: 0,
      deflected: false,
      life: 1.5,
      trail: [{ x: ox, y: oy }],
    });
    this.sound.playShurikenThrow();
  }

  private pRefillShuriken(amount: number): void {
    this.player.shurikens = Math.min(this.player.maxShurikens, this.player.shurikens + amount);
  }

  private findNearestEnemy(x: number, y: number, z: number, maxDist: number): EnemyNinja | null {
    let best: EnemyNinja | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - x, e.y - 28 - y, e.z - z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private hitEnemy(e: EnemyNinja, damage: number, kx: number, ky: number, isSword: boolean, kz = 0): void {
    e.hp -= damage;
    e.stunTimer = 0.28;
    e.telegraphTimer = 0;
    e.vx = kx;
    e.vy = ky;
    e.vz = kz;
    e.onGround = false;

    this.spawnBurst(e.x, e.y - 30, isSword ? 14 : 9, isSword ? '#e6f2ff' : '#ffd17a', 'spark', 280, e.z);

    const pan = Math.max(-0.9, Math.min(0.9, (e.x - this.player.x) / 520));
    if (e.hp <= 0) {
      e.state = 'dead';
      e.deathTimer = 0.4;
      if (this.lockedTargetId === e.id) this.lockedTargetId = null;
      this.defeats++;
      this.pRefillShuriken(1);
      const pts = isSword ? 150 : 100;
      this.addComboPoints(pts);
      this.sound.playEnemyDefeat(pan);
      this.spawnBurst(e.x, e.y - 28, 18, '#1e2736', 'smoke', 140, e.z);
      this.spawnBurst(e.x, e.y - 28, 12, '#e04f3e', 'spark', 240, e.z);
      this.addCallout(e.x, e.y - 54, isSword ? `SLASH +${pts}` : `TAKEDOWN +${pts}`, '#f8fafc');
    } else {
      this.sound.playHit(isSword, pan);
    }
  }

  private addComboPoints(basePoints: number): void {
    this.combo = Math.min(8, this.combo + 1);
    this.comboTimer = this.comboDuration;
    this.bonusScore += basePoints * this.combo;
  }

  private damagePlayer(amount: number, knockVx: number, knockVz = 0): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.state !== 'PLAYING') return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 1.15;
    p.hurtFlash = 1.0;
    p.vx = knockVx;
    p.vz = knockVz;
    p.vy = -260;
    this.combo = 1;
    this.comboTimer = 0;
    this.addShake(11);
    this.flashAlpha = 0.2;
    this.sound.playHurt();
    this.spawnBurst(p.x, p.y - 30, 14, '#e04f3e', 'spark', 240, p.z);

    if (p.hp <= 0) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    this.state = 'GAME_OVER';
    this.lockedTargetId = null;
    this.releasePointerLock();
    this.sound.setRainIntensity(false);
    this.sound.playGameOver();

    const finalScore = this.getScore();
    if (finalScore > this.best.bestScore || this.distance > this.best.bestDistance) {
      this.isNewBest = true;
      this.best.bestScore = Math.max(this.best.bestScore, finalScore);
      this.best.bestDistance = Math.max(this.best.bestDistance, this.distance);
      this.best.bestDefeats = Math.max(this.best.bestDefeats, this.defeats);
      this.saveBest();
    }
    this.emitHud();
  }

  private spawnEnemy(archetype: EnemyArchetype, x: number, y: number, mode: 'chase' | 'ambush'): void {
    const hp = archetype === 'stalker' ? 2 : 1;
    const speedBase = archetype === 'acrobat' ? 408 : archetype === 'stalker' ? 355 : 378;
    const enemy: EnemyNinja = {
      id: this.nextEnemyId++,
      archetype,
      x,
      y,
      z: (Math.random() - 0.5) * 44,
      vx: 0,
      vy: 0,
      vz: 0,
      w: 24,
      h: 54,
      facing: 1,
      yaw: 0,
      onGround: false,
      onLadderId: null,
      hp,
      maxHp: hp,
      speedBase,
      jumpPower: archetype === 'acrobat' ? -630 : -595,
      throwCooldown: 1.4 + Math.random() * 1.4,
      telegraphTimer: 0,
      attackTimer: 0,
      attackCooldown: 0.7,
      clashTimer: 0,
      vaultTimer: 0,
      stunTimer: 0,
      runCycle: Math.random() * 6,
      state: mode,
      scarf: createScarf(x, y - 42, 6),
      deathTimer: 0,
      spawnAlpha: 0,
    };
    this.enemies.push(enemy);
    this.spawnBurst(x, y - 26, 10, '#222d40', 'smoke', 110, enemy.z);
  }

  private spawnReinforcement(): void {
    const p = this.player;
    const fromAhead = Math.random() < 0.34;
    const targetX = fromAhead ? p.x + 640 + Math.random() * 240 : p.x - 420 - Math.random() * 180;

    // Snap onto nearest rooftop surface
    const plat = this.level.platforms
      .filter((pl) => pl.x < targetX + 180 && pl.x + pl.w > targetX - 180)
      .sort((a, b) => Math.abs(a.x + a.w * 0.5 - targetX) - Math.abs(b.x + b.w * 0.5 - targetX))[0];

    const sx = plat ? Math.max(plat.x + 30, Math.min(plat.x + plat.w - 30, targetX)) : targetX;
    const sy = plat ? plat.y - 6 : p.y - 90;

    const r = Math.random();
    const arch: EnemyArchetype = r < 0.3 ? 'acrobat' : r < 0.55 && this.distance > 120 ? 'stalker' : 'hunter';
    this.spawnEnemy(arch, sx, sy, fromAhead ? 'ambush' : 'chase');
    if (this.runTimeSec > 9 && Math.random() < 0.45) {
      const pan = Math.max(-0.85, Math.min(0.85, (sx - p.x) / 520));
      this.sound.playEnemyVoice(pan);
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const isSekiro = this.cameraMode === 'sekiro';

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.state === 'dead') {
        if (this.lockedTargetId === e.id) this.lockedTargetId = null;
        this.enemies.splice(i, 1);
        continue;
      }

      e.spawnAlpha = Math.min(1, e.spawnAlpha + dt * 3.5);
      e.throwCooldown = Math.max(0, e.throwCooldown - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.attackTimer = Math.max(0, e.attackTimer - dt);
      e.clashTimer = Math.max(0, e.clashTimer - dt);
      e.vaultTimer = Math.max(0, e.vaultTimer - dt);
      e.stunTimer = Math.max(0, e.stunTimer - dt);

      // Respawn if enemy fell far behind the chase
      if (e.x < this.camX - 680 || e.y > BASE_Y + 460) {
        if (this.lockedTargetId === e.id) this.lockedTargetId = null;
        this.enemies.splice(i, 1);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dz = p.z - e.z;
      const distXZ = Math.hypot(dx, dz) || 0.001;
      const dist = Math.hypot(dx, dy, dz);
      const aimYaw = isSekiro ? Math.atan2(dz, dx) : dx >= 0 ? 0 : Math.PI;

      if (e.stunTimer > 0) {
        e.vx *= 0.92;
        e.vz *= 0.92;
      } else if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        e.vx *= 0.85;
        e.vz *= 0.85;
        e.yaw = aimYaw;
        e.facing = dx >= 0 ? 1 : -1;
        e.state = 'telegraph';
        if (e.telegraphTimer <= 0) {
          // Throw gleaming shuriken toward player in 3D!
          const fx = Math.cos(e.yaw);
          const fz = Math.sin(e.yaw);
          const ox = e.x + fx * 14;
          const oy = e.y - 34;
          const oz = e.z + fz * 14;
          const tx = p.x - ox;
          const ty = p.y - 30 - oy;
          const tz = p.z - oz;
          const tLen = Math.hypot(tx, ty, tz) || 1;
          const spd = e.archetype === 'stalker' ? 590 : 515;
          this.shurikens.push({
            id: this.nextShurikenId++,
            owner: 'enemy',
            x: ox,
            y: oy,
            z: oz,
            vx: (tx / tLen) * spd,
            vy: (ty / tLen) * spd,
            vz: (tz / tLen) * spd,
            rot: 0,
            deflected: false,
            life: 2.2,
            trail: [{ x: ox, y: oy }],
          });
          const enemyPan = Math.max(-0.9, Math.min(0.9, (e.x - p.x) / 560));
          this.sound.playShurikenThrow(enemyPan);
          e.throwCooldown = e.archetype === 'stalker' ? 1.85 : 2.35 + Math.random() * 0.9;
          e.state = 'chase';
        }
      } else if (e.attackTimer > 0) {
        e.state = 'attack';
        e.vx = Math.cos(e.yaw) * 260;
        e.vz = isSekiro ? Math.sin(e.yaw) * 260 : 0;
      } else {
        e.yaw = aimYaw;
        e.facing = dx >= 0 ? 1 : -1;
        e.state = 'chase';

        const catchupBoost = dist > 380 ? 1.18 : dist < 120 ? 0.95 : 1.02;
        const targetVx = (dx / distXZ) * e.speedBase * catchupBoost;
        const targetVz = isSekiro ? (dz / distXZ) * e.speedBase * catchupBoost : 0;
        e.vx += (targetVx - e.vx) * Math.min(1, dt * 8);
        e.vz += (targetVz - e.vz) * Math.min(1, dt * 8);

        // Enemy ladder climbing when player is higher!
        if (e.onLadderId !== null) {
          const lad = this.level.ladders.find((l) => l.id === e.onLadderId);
          if (!lad || e.y <= lad.topY + 4) {
            e.onLadderId = null;
            e.vy = -160;
            e.onGround = false;
          } else {
            e.x += (lad.x - e.x) * Math.min(1, dt * 12);
            e.z += (0 - e.z) * Math.min(1, dt * 12);
            e.vx = 0;
            e.vz = 0;
            e.vy = -215;
            e.y += e.vy * dt;
            e.runCycle += dt * 9;
            this.updateScarf(e.scarf, e.x - Math.cos(e.yaw) * 4, e.y - 42, e.vx, e.vy, dt);
            continue;
          }
        } else if (dy < -75) {
          const nearbyLad = this.level.ladders.find(
            (l) => Math.abs(e.x - l.x) < 28 && Math.abs(e.z) < 62 && e.y > l.topY + 20 && e.y <= l.bottomY + 18
          );
          if (nearbyLad) {
            e.onLadderId = nearbyLad.id;
            continue;
          }
        }

        // Melee sword strike if close in 3D
        if (distXZ < 70 && Math.abs(dy) < 42 && e.attackCooldown <= 0) {
          e.attackTimer = 0.2;
          e.attackCooldown = 0.95;
          const fx = Math.cos(e.yaw);
          const fz = Math.sin(e.yaw);
          this.slashes.push({
            x: e.x + fx * 12,
            y: e.y - 28,
            z: e.z + fz * 12,
            facing: e.facing,
            yaw: e.yaw,
            angle: -0.1,
            combo: 0,
            life: 0.16,
            maxLife: 0.16,
            radius: 52,
            color: 'enemy',
          });
          const slashPan = Math.max(-0.9, Math.min(0.9, (e.x - p.x) / 480));
          this.sound.playSlash(1, slashPan);
          for (const obj of this.level.destructibles) {
            if (!obj.broken && Math.abs(obj.x + obj.w * 0.5 - (e.x + fx * 26)) < 48 && Math.abs(e.z) < 58 && Math.abs(obj.y - e.y) < 36) {
              this.smashDestructible(obj, e.facing, 0.9);
            }
          }
          if (Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z) < 68) {
            if (p.parryTimer > 0) {
              this.clashes++;
              this.addComboPoints(160);
              const mx = (p.x + e.x) * 0.5;
              const my = p.y - 34;
              const mz = (p.z + e.z) * 0.5;
              this.sound.playSwordClash(Math.max(-0.9, Math.min(0.9, (mx - p.x) / 420)));
              p.clashTimer = 0.22;
              p.parryTimer = 0;
              p.parryCooldown = 0.25;
              p.invulnTimer = Math.max(p.invulnTimer, 0.42);
              e.stunTimer = 0.95;
              e.attackTimer = 0;
              e.vx = -fx * 380;
              e.vz = -fz * 380;
              e.vy = -190;
              this.triggerClashVfx(mx, my, 'SHADOW PARRY +160', mz);
            } else if (p.slashTimer <= 0) {
              this.damagePlayer(1, fx * 320, fz * 320);
            }
          }
        } else if (dist > 175 && dist < 560 && e.throwCooldown <= 0 && e.onGround && Math.abs(dy) < 200) {
          e.telegraphTimer = 0.44;
        }

        // Smart rooftop gap & obstacle jumping
        if (e.onGround) {
          const lookX = e.x + Math.cos(e.yaw) * 44;
          const lookZ = e.z + Math.sin(e.yaw) * 44;
          const hasFloorAhead = this.level.platforms.some(
            (pl) =>
              lookX > pl.x &&
              lookX < pl.x + pl.w &&
              Math.abs(lookZ) <= this.getPlatformHalfZ(pl) &&
              Math.abs(pl.y - e.y) < 24
          );
          if (!hasFloorAhead) {
            e.vy = e.jumpPower;
            e.onGround = false;
          } else {
            const vaultAhead = this.level.vaults.some(
              (v) => Math.abs(v.x + v.w * 0.5 - (e.x + Math.cos(e.yaw) * 26)) < 28 && Math.abs(e.z) < 42 && Math.abs(v.y - e.y) < 16
            );
            if (vaultAhead) {
              e.vy = -420;
              e.vaultTimer = 0.24;
              e.onGround = false;
            }
          }
        }
      }

      // Gravity + integrate
      const prevY = e.y;
      e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.z += e.vz * dt;
      if (!isSekiro) e.z *= 0.88;

      // Solid rooftop collision (with platform Z depth)
      e.onGround = false;
      for (const plat of this.level.platforms) {
        if (e.x + 8 <= plat.x || e.x - 8 >= plat.x + plat.w) continue;
        const halfZ = this.getPlatformHalfZ(plat);
        if (Math.abs(e.z) > halfZ + 6) continue;
        if (e.vy >= 0 && prevY <= plat.y + 14 && e.y >= plat.y) {
          e.y = plat.y;
          e.vy = 0;
          e.onGround = true;
          e.z = Math.max(-halfZ, Math.min(halfZ, e.z));
          break;
        }
      }

      // Wall bounce / climb impulse if hitting higher building wall
      for (const plat of this.level.platforms) {
        if (plat.isOneWay) continue;
        if (e.y > plat.y + 14 && Math.abs(e.z) <= this.getPlatformHalfZ(plat) && e.x + 12 > plat.x && e.x - 12 < plat.x + plat.w) {
          if (e.x - plat.x < 28) {
            e.x = plat.x - 12;
            if (e.y - plat.y < 140) e.vy = e.jumpPower;
          } else if (plat.x + plat.w - e.x < 28) {
            e.x = plat.x + plat.w + 12;
            if (e.y - plat.y < 140) e.vy = e.jumpPower;
          }
        }
      }

      const horizSpeed = Math.hypot(e.vx, e.vz);
      e.runCycle += dt * (horizSpeed / 38 + 2);
      this.updateScarf(e.scarf, e.x - Math.cos(e.yaw) * 4, e.y - 42, e.vx, e.vy, dt);
    }

    // Subtle spatial footsteps from the closest running pursuing ninja
    this.enemyStepTimer -= dt;
    if (this.enemyStepTimer <= 0) {
      const closest = this.enemies
        .filter((en) => en.state !== 'dead' && en.onGround && Math.hypot(en.vx, en.vz) > 120)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (closest) {
        const dist = Math.hypot(closest.x - p.x, closest.z - p.z);
        if (dist < 420) {
          const pan = Math.max(-0.85, Math.min(0.85, (closest.x - p.x) / 420));
          const vol = Math.max(0.28, (1 - dist / 420) * 0.58);
          this.sound.playFootstep(false, 'slate_pagoda', pan, vol);
        }
      }
      this.enemyStepTimer = 0.34;
    }
  }

  private findGrappleAnchor(): { x: number; y: number } | null {
    const p = this.player;
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;

    for (const pl of this.level.platforms) {
      const dy = pl.y - p.y;
      if (dy > -64 || dy < -340) continue;

      const clampedX = Math.max(pl.x + 24, Math.min(pl.x + pl.w - 24, p.x + Math.cos(p.yaw) * 85));
      const dx = clampedX - p.x;
      if (Math.abs(dx) > 325) continue;

      const dist = Math.hypot(dx, dy, p.z * 0.5);
      if (dist < bestScore) {
        bestScore = dist;
        best = { x: clampedX, y: pl.y };
      }
    }
    return best;
  }

  private updateShurikens(dt: number): void {
    const p = this.player;

    for (let i = this.shurikens.length - 1; i >= 0; i--) {
      const sh = this.shurikens[i];
      sh.life -= dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.z += sh.vz * dt;
      sh.rot += dt * (sh.deflected ? 34 : 26);

      sh.trail.push({ x: sh.x, y: sh.y });
      if (sh.trail.length > 7) sh.trail.shift();

      let remove = sh.life <= 0;

      // Smash fragile glass panes / ceramic vases hit by spinning shurikens!
      if (!remove) {
        for (const obj of this.level.destructibles) {
          if (obj.broken || (obj.kind !== 'glass_pane' && obj.kind !== 'vase')) continue;
          if (sh.x > obj.x - 4 && sh.x < obj.x + obj.w + 4 && Math.abs(sh.z) < 46 && sh.y > obj.y - obj.h && sh.y < obj.y) {
            this.smashDestructible(obj, Math.sign(sh.vx) || 1, 0.85);
            if (obj.kind === 'vase') {
              remove = true;
              break;
            }
          }
        }
      }

      // Hit checks in 3D
      if (!remove && sh.owner === 'player') {
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          if (Math.hypot(sh.x - e.x, sh.y - (e.y - 28), sh.z - e.z) < 30) {
            const sLen = Math.hypot(sh.vx, sh.vz) || 1;
            this.hitEnemy(e, sh.deflected ? 3 : 1, (sh.vx / sLen) * 280, -140, false, (sh.vz / sLen) * 280);
            remove = true;
            break;
          }
        }
        // Hit Samurai Boss with shurikens
        if (!remove && this.boss && this.boss.active && !this.boss.defeated) {
          if (Math.hypot(sh.x - this.boss.x, sh.y - (this.boss.y - 38), sh.z - this.boss.z) < 36) {
            this.hitBoss(sh.deflected ? 2 : 1, Math.sign(sh.vx) * 90, false);
            remove = true;
          }
        }
      } else if (!remove && sh.owner === 'enemy') {
        const playerCenterY = p.slideTimer > 0 ? p.y - 16 : p.y - 30;
        const dSh = Math.hypot(sh.x - p.x, sh.y - playerCenterY, sh.z - p.z);
        if (p.parryTimer > 0 && dSh < 48) {
          sh.deflected = true;
          sh.owner = 'player';
          const target = this.findNearestEnemy(sh.x, sh.y, sh.z, 720);
          if (target) {
            const tx = target.x - sh.x;
            const ty = target.y - 30 - sh.y;
            const tz = target.z - sh.z;
            const tLen = Math.hypot(tx, ty, tz) || 1;
            sh.vx = (tx / tLen) * 980;
            sh.vy = (ty / tLen) * 980;
            sh.vz = (tz / tLen) * 980;
          } else {
            sh.vx = -sh.vx * 1.45;
            sh.vy = -sh.vy * 0.4;
            sh.vz = -sh.vz * 1.45;
          }
          sh.life = 2.0;
          this.deflects++;
          this.pRefillShuriken(1);
          this.addComboPoints(140);
          this.sound.playParry(Math.max(-0.9, Math.min(0.9, (sh.x - p.x) / 420)));
          this.hitstopTimer = 0.055;
          this.flashAlpha = 0.22;
          this.spawnBurst(sh.x, sh.y, 16, '#ffd166', 'spark', 320, sh.z);
          this.addCallout(sh.x, sh.y - 24, 'PARRY DEFLECT +140', '#ffd166');
        } else if (dSh < (p.slideTimer > 0 ? 17 : 23)) {
          const sLen = Math.hypot(sh.vx, sh.vz) || 1;
          this.damagePlayer(1, (sh.vx / sLen) * 220, (sh.vz / sLen) * 220);
          remove = true;
        }
      }

      if (remove) {
        this.shurikens.splice(i, 1);
      }
    }
  }

  private smashDestructible(obj: DestructibleObject, dir: number, power = 1): void {
    if (obj.broken) return;
    obj.broken = true;
    obj.hitShake = 1;
    this.objectsBroken++;
    this.addComboPoints(35);

    const cx = obj.x + obj.w * 0.5;
    const cy = obj.y - obj.h * 0.5;
    const pan = Math.max(-0.9, Math.min(0.9, (cx - this.player.x) / 520));

    if (obj.kind === 'glass_pane' || obj.kind === 'vase') {
      this.sound.playGlassBreak(pan);
    } else {
      this.sound.playWoodBreak(pan);
    }

    const pieceKind: DebrisPiece['kind'] =
      obj.kind === 'glass_pane' ? 'glass' : obj.kind === 'vase' ? 'ceramic' : 'wood';

    const count = obj.kind === 'table' ? 12 : obj.kind === 'glass_pane' ? 14 : 9;
    const palette =
      pieceKind === 'glass'
        ? ['#bfe2f7', '#e8f6ff', '#8fb8d6']
        : pieceKind === 'ceramic'
          ? ['#3f5574', '#86a2c4', '#c9d7e6']
          : ['#5c3b23', '#754b2c', '#3d2616'];

    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const w =
        pieceKind === 'wood'
          ? 10 + Math.random() * 18
          : pieceKind === 'glass'
            ? 5 + Math.random() * 11
            : 6 + Math.random() * 9;
      const h =
        pieceKind === 'wood'
          ? 4 + Math.random() * 6
          : pieceKind === 'glass'
            ? 4 + Math.random() * 9
            : 4 + Math.random() * 7;

      this.debris.push({
        x: cx + (Math.random() - 0.5) * obj.w * 0.75,
        y: cy + (Math.random() - 0.5) * obj.h * 0.75,
        vx: (dir * (120 + Math.random() * 240) + (Math.random() - 0.5) * 160) * power,
        vy: (-170 - Math.random() * 260) * power,
        w,
        h,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        color: col,
        accent: pieceKind === 'glass' ? '#ffffff' : '#1f1208',
        kind: pieceKind,
        life: 3.2 + Math.random() * 1.4,
        maxLife: 4.5,
        bounces: 0,
      });
    }

    this.spawnBurst(
      cx,
      cy,
      pieceKind === 'glass' ? 12 : 9,
      pieceKind === 'glass' ? '#dff2ff' : pieceKind === 'ceramic' ? '#a5c0de' : '#8c5d3a',
      pieceKind === 'glass' ? 'spark' : 'dust',
      240,
      0
    );
    this.addShake(Math.max(3, 4.5 * power));
  }

  private updateDebris(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0 || d.y > BASE_Y + 600) {
        this.debris.splice(i, 1);
        continue;
      }

      const prevY = d.y;
      d.vy = Math.min(920, d.vy + 1380 * dt);
      d.vx *= 1 - dt * 0.35;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vrot * dt;

      for (const plat of this.level.platforms) {
        if (d.x < plat.x || d.x > plat.x + plat.w) continue;
        if (d.vy > 0 && prevY <= plat.y + 8 && d.y >= plat.y - d.h * 0.5) {
          d.y = plat.y - d.h * 0.5;
          const impactVy = Math.abs(d.vy);
          const restitution = d.kind === 'glass' ? 0.28 : 0.42;
          d.vy = -d.vy * restitution;
          d.vx *= 0.72;
          d.vrot *= 0.68;
          if (Math.abs(d.vy) < 42) {
            d.vy = 0;
            d.vrot *= 0.3;
          }
          if (d.bounces < 2 && impactVy > 95) {
            const pan = Math.max(-0.9, Math.min(0.9, (d.x - this.player.x) / 560));
            this.sound.playDebrisBounce(d.kind, pan);
          }
          d.bounces++;
          break;
        }
      }
    }
  }

  private hitBoss(damage: number, kx: number, isSword: boolean): void {
    const b = this.boss;
    if (!b || b.defeated) return;
    b.hp = Math.max(0, b.hp - damage);
    b.hurtFlash = 1.0;
    const dx = b.x - this.player.x;
    const dz = b.z - this.player.z;
    const len = Math.hypot(dx, dz) || 1;
    const kMag = Math.abs(kx) * 0.55;
    b.vx += (dx / len) * kMag;
    b.vz += (dz / len) * kMag;
    const pan = Math.max(-0.9, Math.min(0.9, (b.x - this.player.x) / 480));
    this.spawnBurst(b.x, b.y - 40, isSword ? 16 : 9, isSword ? '#ffe099' : '#f5d28f', 'spark', 280, b.z);

    if (b.hp <= 0) {
      b.defeated = true;
      b.active = false;
      b.state = 'dead';
      if (this.lockedTargetId === -999) this.lockedTargetId = null;
      this.defeats++;
      this.bonusScore += 800;
      this.level.crown.unlocked = true;
      this.sound.playEnemyDefeat(pan);
      this.sound.playCrownClaim();
      this.sound.setMusicMood('chase');
      this.hitstopTimer = 0.09;
      this.flashAlpha = 0.32;
      this.addShake(13);
      this.spawnBurst(b.x, b.y - 42, 26, '#1f2838', 'smoke', 180, b.z);
      this.spawnBurst(b.x, b.y - 42, 22, '#f2c879', 'spark', 320, b.z);
      this.addCallout(b.x, b.y - 84, 'SAMURAI DEFEATED · CROWN UNLOCKED!', '#ffe082');
      this.sound.playPlayerVoice(true, 0.25);
    } else {
      this.sound.playHit(isSword, pan);
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b || b.defeated) return;
    const p = this.player;
    const isSekiro = this.cameraMode === 'sekiro';

    b.hurtFlash = Math.max(0, b.hurtFlash - dt * 3.8);
    b.clashFlash = Math.max(0, b.clashFlash - dt * 3.5);
    b.attackCooldown = Math.max(0, b.attackCooldown - dt);

    if (!b.active) {
      if (p.x > b.arenaLeft - 140) {
        b.active = true;
        b.state = 'approach';
        b.stateTimer = 0.8;
        this.sound.setMusicMood('boss');
        this.sound.playEnemyVoice(0.45, 0, true, 0.9);
        this.addCallout(b.x, b.y - 98, 'PALACE SAMURAI', '#f28272');
      }
      this.updateScarf(b.scarf, b.x - Math.cos(b.yaw) * 6, b.y - 56, 0, 0, dt, 6.4, 130);
      return;
    }

    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const dir = dx >= 0 ? 1 : -1;
    const aimYaw = isSekiro ? Math.atan2(dz, dx) : dir > 0 ? 0 : Math.PI;

    b.stateTimer -= dt;

    if (b.state === 'clash') {
      b.vx *= 1 - dt * 6;
      b.vz *= 1 - dt * 6;
      if (b.stateTimer <= 0) {
        b.state = 'retreat';
        b.stateTimer = 0.35;
      }
    } else if (b.state === 'telegraph') {
      b.yaw = aimYaw;
      b.facing = dir as 1 | -1;
      b.vx *= 1 - dt * 8;
      b.vz *= 1 - dt * 8;
      if (b.stateTimer <= 0) {
        const isHeavy = Math.random() < 0.45;
        b.state = isHeavy ? 'heavy_slash' : 'slash';
        b.stateTimer = isHeavy ? 0.32 : 0.24;
        b.slashHitApplied = false;
        const fx = Math.cos(b.yaw);
        const fz = Math.sin(b.yaw);
        b.vx = fx * (isHeavy ? 420 : 340);
        b.vz = isSekiro ? fz * (isHeavy ? 420 : 340) : 0;
        const pan = Math.max(-0.9, Math.min(0.9, (b.x - p.x) / 480));
        this.sound.playSlash(isHeavy ? 2 : 0, pan);
        this.slashes.push({
          x: b.x + fx * 20,
          y: b.y - 38,
          z: b.z + fz * 20,
          facing: b.facing,
          yaw: b.yaw,
          angle: isHeavy ? -0.35 : -0.14,
          combo: isHeavy ? 2 : 0,
          life: 0.24,
          maxLife: 0.24,
          radius: isHeavy ? 96 : 78,
          color: 'boss',
        });
      }
    } else if (b.state === 'slash' || b.state === 'heavy_slash') {
      b.vx *= 1 - dt * 4.5;
      b.vz *= 1 - dt * 4.5;
      const fx = Math.cos(b.yaw);
      const fz = Math.sin(b.yaw);
      const reach = b.state === 'heavy_slash' ? 102 : 84;
      for (const obj of this.level.destructibles) {
        if (obj.broken) continue;
        const cx = obj.x + obj.w * 0.5;
        if (Math.abs(cx - (b.x + fx * 32)) < reach * 0.72 && Math.abs(b.z) < 62 && Math.abs(obj.y - b.y) < 42) {
          this.smashDestructible(obj, b.facing, 1.45);
        }
      }
      if (!b.slashHitApplied && dist < reach && Math.abs(p.y - b.y) < 68) {
        if (p.parryTimer > 0) {
          b.slashHitApplied = true;
          this.clashes++;
          this.addComboPoints(200);
          const mx = (p.x + b.x) * 0.5;
          const my = b.y - 44;
          const mz = (p.z + b.z) * 0.5;
          this.sound.playSwordClash(Math.max(-0.9, Math.min(0.9, (mx - p.x) / 420)));
          p.clashTimer = 0.24;
          p.parryTimer = 0;
          p.parryCooldown = 0.25;
          p.vx = -Math.cos(p.yaw) * 240;
          p.vz = -Math.sin(p.yaw) * 240;
          p.invulnTimer = Math.max(p.invulnTimer, 0.45);
          b.state = 'clash';
          b.stateTimer = 0.5;
          b.clashFlash = 1.0;
          b.vx = -fx * 260;
          b.vz = -fz * 260;
          b.hp = Math.max(1, b.hp - 2);
          this.triggerClashVfx(mx, my, 'GRAND PARRY +200', mz);
        } else if (p.clashTimer <= 0) {
          b.slashHitApplied = true;
          this.damagePlayer(1, fx * 410, fz * 410);
        }
      }
      if (b.stateTimer <= 0) {
        const wasHeavy = b.state === 'heavy_slash';
        b.state = 'approach';
        b.attackCooldown = wasHeavy ? 1.15 : 0.88;
      }
    } else if (b.state === 'retreat') {
      b.yaw = aimYaw;
      b.facing = dir as 1 | -1;
      b.vx = -Math.cos(b.yaw) * 200;
      b.vz = isSekiro ? -Math.sin(b.yaw) * 200 : 0;
      if (b.stateTimer <= 0) {
        b.state = 'approach';
      }
    } else {
      b.yaw = aimYaw;
      b.facing = dir as 1 | -1;
      const moveSpd = dist > 180 ? 235 : 175;
      b.vx += ((dx / dist) * moveSpd - b.vx) * Math.min(1, dt * 7);
      b.vz += ((isSekiro ? (dz / dist) * moveSpd : 0) - b.vz) * Math.min(1, dt * 7);
      if (dist < 118 && b.attackCooldown <= 0) {
        b.state = 'telegraph';
        b.stateTimer = 0.48;
      }
    }

    b.x += b.vx * dt;
    b.z += b.vz * dt;
    if (!isSekiro) b.z *= 0.88;
    b.x = Math.max(b.arenaLeft + 44, Math.min(b.arenaRight - 44, b.x));
    b.z = Math.max(-132, Math.min(132, b.z));
    b.y = b.arenaFloorY;
    const bossSpd = Math.hypot(b.vx, b.vz);
    b.runCycle += dt * (bossSpd / 36 + 1.2);
    if (bossSpd > 65) {
      const toggle = Math.sin(b.runCycle * 0.9) > 0;
      if (toggle !== this.bossStepToggle) {
        this.bossStepToggle = toggle;
        const pan = Math.max(-0.85, Math.min(0.85, (b.x - p.x) / 480));
        this.sound.playHeavyStep(pan);
      }
    }
    this.updateScarf(b.scarf, b.x - Math.cos(b.yaw) * 6, b.y - 56, b.vx, b.vy, dt, 6.4, 130);
  }

  private updateCrownAndRiver(dt: number): void {
    const crown = this.level.crown;
    crown.bobPhase += dt * 2.6;
    const p = this.player;

    if (crown.unlocked && !crown.claimed) {
      if (Math.hypot(p.x - crown.x, p.y - 28 - crown.y, p.z) < 62) {
        crown.claimed = true;
        p.hasCrown = true;
        this.bonusScore += 1000;
        this.sound.playCrownClaim();
        this.flashAlpha = 0.28;
        this.addShake(7);
        this.spawnBurst(crown.x, crown.y, 24, '#ffe17d', 'spark', 280, 0);
        this.particles.push({
          x: crown.x,
          y: crown.y,
          z: 0,
          vx: 0,
          vy: 0,
          size: 24,
          life: 0.45,
          maxLife: 0.45,
          color: '#ffe17d',
          alpha: 0.9,
          gravity: 0,
          kind: 'ring',
        });
        this.addCallout(crown.x, crown.y - 42, 'CROWN RECLAIMED · LEAP TO RIVER!', '#ffe17d');
        this.sound.playPlayerVoice(true, 0.22);
        if (!this.escapeWaveSpawned) {
          this.escapeWaveSpawned = true;
          this.spawnEnemy('acrobat', this.level.arenaLeft + 140, this.level.arenaFloorY, 'chase');
          this.spawnEnemy('hunter', this.level.arenaLeft + 40, this.level.arenaFloorY, 'chase');
        }
      }
    }
  }

  private triggerVictory(): void {
    this.state = 'VICTORY';
    this.lockedTargetId = null;
    this.releasePointerLock();
    this.sound.setRainIntensity(false);
    const finalScore = this.getScore();
    if (finalScore > this.best.bestScore || this.distance > this.best.bestDistance) {
      this.isNewBest = true;
      this.best.bestScore = Math.max(this.best.bestScore, finalScore);
      this.best.bestDistance = Math.max(this.best.bestDistance, this.distance);
      this.best.bestDefeats = Math.max(this.best.bestDefeats, this.defeats);
      this.saveBest();
    }
    this.emitHud();
  }

  private updatePickups(): void {
    const p = this.player;
    for (const pk of this.level.pickups) {
      if (pk.collected) continue;
      if (Math.hypot(pk.x - p.x, pk.y - (p.y - 28), p.z) < 42) {
        pk.collected = true;
        this.sound.playPickup();
        if (pk.kind === 'vitality') {
          if (p.hp < p.maxHp) {
            p.hp++;
            this.addCallout(pk.x, pk.y - 18, '+1 VITALITY', '#f28272');
          } else {
            this.addComboPoints(100);
            this.addCallout(pk.x, pk.y - 18, 'BONUS +100', '#f5d28f');
          }
          this.spawnBurst(pk.x, pk.y, 12, '#f28272', 'spark', 160, 0);
        } else {
          this.pRefillShuriken(3);
          this.addComboPoints(50);
          this.spawnBurst(pk.x, pk.y, 10, '#f5d28f', 'spark', 150, 0);
          this.addCallout(pk.x, pk.y - 18, '+3 SHURIKEN', '#f5d28f');
        }
      }
    }
  }

  private updateSlashesAndVfx(dt: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.z !== undefined && pt.vz !== undefined) {
        pt.z += pt.vz * dt;
      }
      if (pt.kind === 'smoke' || pt.kind === 'dust') {
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        if (pt.vz !== undefined) pt.vz *= 0.94;
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y += c.vy * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  private updateScarf(
    nodes: ScarfNode[],
    ax: number,
    ay: number,
    vx: number,
    vy: number,
    dt: number,
    segLen = 5.5,
    gravityPull = 110
  ): void {
    if (nodes.length === 0) return;
    nodes[0].x = ax;
    nodes[0].y = ay;

    const gust = fbm1D(this.time * 0.55 + ax * 0.002, 3);
    const windX = -vx * 0.14 - (55 + gust * 70);
    const windY = -vy * 0.06 + (fbm1D(this.time * 3.1 + ax * 0.01, 2) - 0.5) * 110;

    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = (n.x - n.px) * 0.88;
      const dy = (n.y - n.py) * 0.88;
      n.px = n.x;
      n.py = n.y;
      n.x += dx + windX * dt * dt * 16;
      n.y += dy + (windY + gravityPull) * dt * dt * 10;
    }

    for (let iter = 0; iter < 3; iter++) {
      nodes[0].x = ax;
      nodes[0].y = ay;
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        const ddx = b.x - a.x;
        const ddy = b.y - a.y;
        const d = Math.hypot(ddx, ddy) || 0.001;
        const diff = (d - segLen) / d;
        if (i === 0) {
          b.x -= ddx * diff;
          b.y -= ddy * diff;
        } else {
          a.x += ddx * diff * 0.5;
          a.y += ddy * diff * 0.5;
          b.x -= ddx * diff * 0.5;
          b.y -= ddy * diff * 0.5;
        }
      }
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;

    // Arrow key camera orbit + lock-on soft camera tracking in Sekiro third-person view
    if (this.cameraMode === 'sekiro') {
      const orbitYawSpeed = 2.35;
      const orbitPitchSpeed = 1.65;
      if (this.camOrbitInput.left) this.camYaw = this.normalizeAngle(this.camYaw - orbitYawSpeed * dt);
      if (this.camOrbitInput.right) this.camYaw = this.normalizeAngle(this.camYaw + orbitYawSpeed * dt);
      if (this.camOrbitInput.up) this.camPitch = Math.max(-0.32, this.camPitch - orbitPitchSpeed * dt);
      if (this.camOrbitInput.down) this.camPitch = Math.min(0.76, this.camPitch + orbitPitchSpeed * dt);

      const lockObj = this.getLockTargetObj();
      if (lockObj) {
        const desiredYaw = Math.atan2(lockObj.z - p.z, lockObj.x - p.x);
        this.camYaw = this.lerpAngle(this.camYaw, desiredYaw, Math.min(1, dt * 8.5));
        const distXZ = Math.hypot(lockObj.x - p.x, lockObj.z - p.z) || 1;
        const desiredPitch = Math.max(-0.18, Math.min(0.55, 0.22 + (lockObj.y - p.y) / (distXZ * 1.4)));
        this.camPitch += (desiredPitch - this.camPitch) * Math.min(1, dt * 5.5);
      }
    }

    const lookAheadX = Math.cos(p.yaw) * 115 + p.vx * 0.16;
    const targetX = p.x - this.width * 0.42 + lookAheadX;
    const targetY = p.y - this.height * 0.62 + Math.min(45, p.vy * 0.06);

    this.camX += (targetX - this.camX) * Math.min(1, dt * 6.5);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 4.8);

    // Subtle dynamic cinematic zoom out on high-speed dashes/sprints
    const speedNorm = Math.min(1, Math.hypot(p.vx, p.vz) / 700);
    const targetZoom = 1.02 - speedNorm * 0.065;
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dt * 3.5);
  }

  private addShake(mag: number): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private updateShake(dt: number): void {
    if (this.shakeMag > 0.2) {
      this.shakeX = (Math.random() * 2 - 1) * this.shakeMag;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeMag;
      this.shakeMag *= Math.pow(0.001, dt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  private updateRain(dt: number): void {
    const gust = fbm1D(this.time * 0.36, 3);
    this.sound.setWindGust(gust);
    const gustWind = (gust - 0.35) * 140;
    const camWind = (this.state === 'PLAYING' ? this.player.vx * 0.16 : 60) + gustWind;
    for (const r of this.rain) {
      r.y += r.speed * dt;
      r.x -= (r.speed * 0.24 + camWind * (0.3 + r.depth * 0.7)) * dt;
      if (r.y > this.height + 30) {
        r.y = -30 - Math.random() * 60;
        r.x = Math.random() * (this.width + 260);
      }
      if (r.x < -80) r.x += this.width + 280;
      else if (r.x > this.width + 260) r.x -= this.width + 280;
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    kind: Particle['kind'],
    speed: number,
    z = 0
  ): void {
    const mult = this.quality === 'ultra' ? 1 : 0.6;
    const total = Math.max(2, Math.round(count * mult));
    for (let i = 0; i < total; i++) {
      const ang = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.85;
      const spd = speed * (0.3 + Math.random() * 0.85);
      const horiz = Math.cos(phi) * spd;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * horiz,
        vy: Math.sin(phi) * spd - (kind === 'splash' ? 90 : kind === 'smoke' ? 25 : 0),
        vz: Math.sin(ang) * horiz,
        size: kind === 'smoke' ? 8 + Math.random() * 8 : 2.2 + Math.random() * 2.8,
        life: kind === 'smoke' ? 0.55 + Math.random() * 0.25 : 0.26 + Math.random() * 0.22,
        maxLife: kind === 'smoke' ? 0.7 : 0.45,
        color,
        alpha: kind === 'smoke' ? 0.55 : 0.9,
        gravity: kind === 'splash' ? 560 : kind === 'spark' ? 320 : kind === 'smoke' ? -40 : 120,
        kind,
      });
    }
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({
      x,
      y,
      vy: -56,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  private getCurrentAct(): ActId {
    const x = this.player.x;
    if (this.player.hasCrown || x >= 4445) return 'escape';
    if (x >= this.level.palaceStartX) return 'palace';
    if (x >= 1920) return 'bridge';
    return 'city';
  }

  private emitHud(): void {
    const active = this.enemies.filter((e) => e.state !== 'dead');
    const nearest = active.reduce(
      (min, e) => Math.min(min, Math.hypot(e.x - this.player.x, e.z - this.player.z)),
      9999
    );
    const dashReady = Math.max(0, Math.min(1, 1 - this.player.dashCooldown / DASH_COOLDOWN));
    const grappleReady = Math.max(0, Math.min(1, 1 - this.grappleCooldown / GRAPPLE_COOLDOWN));
    const skyLeapReady = Math.max(0, Math.min(1, 1 - this.skyLeapCooldown / SKY_LEAP_COOLDOWN));
    const progress = Math.max(
      0,
      Math.min(1, (this.player.x - this.startX) / (this.level.finishX - this.startX))
    );
    const lockObj = this.getLockTargetObj();
    const lockProj = lockObj ? this.renderer.getProjectedLock() : null;

    this.onHudUpdate({
      state: this.state,
      act: this.getCurrentAct(),
      progress,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      shurikens: this.player.shurikens,
      maxShurikens: this.player.maxShurikens,
      dashReady,
      grappleReady,
      skyLeapReady,
      canGrapple: Boolean(this.grappleAnchor),
      distance: this.distance,
      score: this.getScore(),
      combo: this.combo,
      comboTimer: Math.max(0, Math.min(1, this.comboTimer / this.comboDuration)),
      defeats: this.defeats,
      deflects: this.deflects,
      clashes: this.clashes,
      objectsBroken: this.objectsBroken,
      pursuers: active.length,
      nearestPursuerDist: Math.round(nearest),
      hasCrown: this.player.hasCrown,
      isSwimming: this.inWater,
      bossActive: Boolean(this.boss?.active),
      bossDefeated: Boolean(this.boss?.defeated),
      bossHp: this.boss?.hp ?? 0,
      bossMaxHp: this.boss?.maxHp ?? 16,
      isOnLadder: this.player.onLadderId !== null,
      nearLadder: this.nearLadderId !== null,
      bestDistance: this.best.bestDistance,
      bestScore: this.best.bestScore,
      bestDefeats: this.best.bestDefeats,
      muted: this.sound.isMuted(),
      musicMuted: this.sound.isMusicMuted(),
      quality: this.quality,
      cameraMode: this.cameraMode,
      showSkeleton: this.showSkeleton,
      isNewBest: this.isNewBest,
      runTimeSec: this.runTimeSec,
      lockedTarget:
        lockObj && lockProj && lockProj.visible
          ? { x: lockProj.x, y: lockProj.y, active: true, isBoss: lockObj.isBoss }
          : null,
      pointerLocked: this.pointerLocked,
    });
  }

  private renderFrame(): void {
    const lockObj = this.getLockTargetObj();
    this.renderer.render({
      width: this.width,
      height: this.height,
      time: this.time,
      camX: this.camX,
      camY: this.camY,
      camYaw: this.camYaw,
      camPitch: this.camPitch,
      lockTargetPos: lockObj ? { x: lockObj.x, y: lockObj.y, z: lockObj.z } : null,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      zoom: this.zoom,
      quality: this.quality,
      platforms: this.level.platforms,
      ladders: this.level.ladders,
      vaults: this.level.vaults,
      beams: this.level.beams,
      pickups: this.level.pickups,
      cables: this.level.cables,
      player: this.player,
      enemies: this.enemies,
      shurikens: this.shurikens,
      slashes: this.slashes,
      particles: this.particles,
      callouts: this.callouts,
      rain: this.rain,
      destructibles: this.level.destructibles,
      debris: this.debris,
      crown: this.level.crown,
      gorgeRiver: this.level.gorgeRiver,
      river: this.level.river,
      boss: this.boss,
      arenaLeft: this.level.arenaLeft,
      arenaRight: this.level.arenaRight,
      arenaFloorY: this.level.arenaFloorY,
      nearLadderId: this.nearLadderId,
      grappleAnchor: this.grappleAnchor,
      grappleActive: this.grappleActive,
      riverSplashTime: this.riverSplashTime,
      speedRatio: Math.min(1, Math.hypot(this.player.vx, this.player.vz) / 620),
      flashAlpha: this.flashAlpha,
      showSkeleton: this.showSkeleton,
    });
  }
}
