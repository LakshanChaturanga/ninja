export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export type GraphicsQuality = 'high' | 'ultra';

export type ActId = 'city' | 'bridge' | 'palace' | 'escape';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ScarfNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface PlatformWindow {
  rx: number;
  ry: number;
  w: number;
  h: number;
  lit: number; // 0 = dark, 0..1 = warm tungsten brightness
  hue: 'amber' | 'warm' | 'vermilion';
}

export interface Puddle {
  rx: number;
  w: number;
}

export interface Lantern {
  x: number;
  y: number;
  ropeLen: number;
  color: 'amber' | 'vermilion';
  phase: number;
  size: number;
}

export interface SteamVent {
  x: number;
  y: number;
  phase: number;
  strength: number;
}

export interface BuildingProp {
  kind: 'water_tank' | 'antenna' | 'torii' | 'banner' | 'chimney' | 'shrine_post';
  rx: number;
  w: number;
  h: number;
  phase: number;
}

export interface Platform {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  style: 'concrete' | 'slate_pagoda' | 'timber_deck' | 'industrial' | 'bridge_stone' | 'palace_stone' | 'palace_floor';
  hasEaves: boolean;
  isOneWay: boolean;
  isBrokenSpan?: boolean;
  isPalace?: boolean;
  windows: PlatformWindow[];
  puddles: Puddle[];
  lanterns: Lantern[];
  vents: SteamVent[];
  props: BuildingProp[];
}

export interface Ladder {
  id: number;
  x: number;
  topY: number;
  bottomY: number;
  style: 'steel' | 'bamboo';
  width: number;
}

export interface VaultObstacle {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ac_unit' | 'crate' | 'vent_box';
  vaulted: boolean;
}

export interface OverheadBeam {
  id: number;
  x: number;
  bottomY: number;
  topY: number;
  w: number;
  kind: 'sign' | 'scaffold' | 'torii_beam';
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  kind: 'shuriken_pack' | 'vitality';
  collected: boolean;
  phase: number;
}

export interface Cable {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sag: number;
}

export type DestructibleKind = 'table' | 'chair' | 'glass_pane' | 'crate' | 'vase';

export interface DestructibleObject {
  id: number;
  kind: DestructibleKind;
  x: number; // left edge
  y: number; // bottom resting on floor
  w: number;
  h: number;
  hp: number;
  broken: boolean;
  hitShake: number;
  surfaceY: number;
}

export interface DebrisPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
  accent: string;
  kind: 'wood' | 'glass' | 'ceramic';
  life: number;
  maxLife: number;
  bounces: number;
}

export interface CrownState {
  x: number;
  y: number; // pedestal resting top center
  pedestalBottomY: number;
  claimed: boolean;
  unlocked: boolean;
  bobPhase: number;
}

export interface RiverZone {
  startX: number;
  endX: number;
  waterY: number;
}

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'jump'
  | 'double_jump'
  | 'fall'
  | 'climb'
  | 'wall_slide'
  | 'ledge_mantle'
  | 'slide'
  | 'vault'
  | 'backflip'
  | 'dash'
  | 'slash'
  | 'slash_up'
  | 'kick'
  | 'dive_slash'
  | 'parry'
  | 'clash'
  | 'throw'
  | 'swim';

export interface Player {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  w: number;
  h: number;
  facing: 1 | -1;
  yaw: number;
  onGround: boolean;
  onPlatformId: number | null;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  wallSlideDir: -1 | 0 | 1;
  onLadderId: number | null;
  ladderTopLock: number;
  mantleTimer: number;
  mantleStart: Vec2;
  mantleTarget: Vec2;
  slideTimer: number;
  vaultTimer: number;
  backflipTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDir: 1 | -1;
  slashTimer: number;
  slashCooldown: number;
  slashCombo: 0 | 1 | 2;
  slashAngle: number;
  diveSlashActive: boolean;
  parryTimer: number;
  parryCooldown: number;
  clashTimer: number;
  throwTimer: number;
  throwCooldown: number;
  shurikens: number;
  maxShurikens: number;
  shurikenRegenTimer: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  runCycle: number;
  footstepToggle: boolean;
  hurtFlash: number;
  action: PlayerAction;
  hasCrown: boolean;
  scarf: ScarfNode[]; // warrior cape primary flowing edge
  capeLower: ScarfNode[]; // second lower hem ribbon for broad warrior cloak silhouette
  afterimages: Afterimage[];
}

export interface Afterimage {
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  yaw: number;
  action: PlayerAction;
  runCycle: number;
  life: number;
  maxLife: number;
  tint: string;
}

export type EnemyArchetype = 'hunter' | 'acrobat' | 'stalker';

export interface EnemyNinja {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  w: number;
  h: number;
  facing: 1 | -1;
  yaw: number;
  onGround: boolean;
  onLadderId: number | null;
  hp: number;
  maxHp: number;
  speedBase: number;
  jumpPower: number;
  throwCooldown: number;
  telegraphTimer: number;
  attackTimer: number;
  attackCooldown: number;
  clashTimer: number;
  vaultTimer: number;
  stunTimer: number;
  runCycle: number;
  state: 'chase' | 'ambush' | 'climb' | 'telegraph' | 'attack' | 'dead';
  scarf: ScarfNode[];
  deathTimer: number;
  spawnAlpha: number;
}

export interface SamuraiBoss {
  active: boolean;
  defeated: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  yaw: number;
  onGround: boolean;
  hp: number;
  maxHp: number;
  arenaLeft: number;
  arenaRight: number;
  arenaFloorY: number;
  state: 'guard' | 'approach' | 'telegraph' | 'slash' | 'heavy_slash' | 'clash' | 'stun' | 'retreat' | 'dead';
  stateTimer: number;
  attackCooldown: number;
  slashHitApplied: boolean;
  clashFlash: number;
  runCycle: number;
  hurtFlash: number;
  scarf: ScarfNode[];
}

export interface Shuriken {
  id: number;
  owner: 'player' | 'enemy';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  deflected: boolean;
  life: number;
  trail: Vec2[];
}

export interface SlashArc {
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  yaw: number;
  angle: number;
  combo: 0 | 1 | 2;
  life: number;
  maxLife: number;
  radius: number;
  color: 'player' | 'enemy' | 'parry' | 'boss';
}

export interface Particle {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'splash' | 'dust' | 'ember' | 'ring' | 'leaf';
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  depth: number;
}

export interface BestStats {
  bestDistance: number;
  bestScore: number;
  bestDefeats: number;
}

export interface HudSnapshot {
  state: GameState;
  act: ActId;
  progress: number; // 0..1 across full journey
  hp: number;
  maxHp: number;
  shurikens: number;
  maxShurikens: number;
  dashReady: number;
  grappleReady: number;
  skyLeapReady: number;
  canGrapple: boolean;
  distance: number;
  score: number;
  combo: number;
  comboTimer: number;
  defeats: number;
  deflects: number;
  clashes: number;
  objectsBroken: number;
  pursuers: number;
  nearestPursuerDist: number;
  hasCrown: boolean;
  isSwimming?: boolean;
  bossActive: boolean;
  bossDefeated: boolean;
  bossHp: number;
  bossMaxHp: number;
  isOnLadder: boolean;
  nearLadder: boolean;
  bestDistance: number;
  bestScore: number;
  bestDefeats: number;
  muted: boolean;
  musicMuted: boolean;
  quality: GraphicsQuality;
  cameraMode?: 'sekiro' | 'angled' | 'side';
  lockedTarget?: { x: number; y: number; active: boolean; isBoss: boolean } | null;
  pointerLocked?: boolean;
  showSkeleton: boolean;
  isNewBest: boolean;
  runTimeSec: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  crouch: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  slashPressed: boolean;
  throwPressed: boolean;
  aimWorldX: number | null;
  aimWorldY: number | null;
}
