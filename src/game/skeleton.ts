import type { SurfaceMaterials2D } from './materials2d';
import type { PlayerAction } from './types';

export type CharacterRole = 'player' | 'enemy' | 'samurai_boss';

export interface SkeletonPose {
  hipX: number;
  hipY: number;
  lean: number; // torso forward lean (radians)
  headTilt: number;
  spin: number;
  fThigh: number;
  fKnee: number;
  fAnkle: number;
  bThigh: number;
  bKnee: number;
  bAnkle: number;
  fShoulder: number;
  fElbow: number;
  bShoulder: number;
  bElbow: number;
  swordAngle: number;
  swordHeld: number; // 0..1
}

export interface JointPoint {
  x: number;
  y: number;
}

const DEFAULT_POSE: SkeletonPose = {
  hipX: 0,
  hipY: -31,
  lean: 0.14,
  headTilt: 0,
  spin: 0,
  fThigh: 0.35,
  fKnee: 0.3,
  fAnkle: 0.1,
  bThigh: -0.35,
  bKnee: 0.32,
  bAnkle: 0.1,
  fShoulder: 0.45,
  fElbow: 0.85,
  bShoulder: -0.5,
  bElbow: 0.65,
  swordAngle: -2.2,
  swordHeld: 1,
};

export function getTargetPose(
  action: PlayerAction,
  runCycle: number,
  holdsSword: boolean,
  time: number
): SkeletonPose {
  const s = Math.sin(runCycle);
  const c = Math.cos(runCycle);

  switch (action) {
    case 'idle': {
      // Athletic 25yo warrior Kamae guard — grounded, poised, blade angled low-ready
      const b = Math.sin(time * 2.9);
      return {
        hipX: -1,
        hipY: -30 + b * 1.1,
        lean: 0.18 + b * 0.025,
        headTilt: -0.14,
        spin: 0,
        fThigh: 0.48,
        fKnee: 0.48,
        fAnkle: -0.04,
        bThigh: -0.44,
        bKnee: 0.38,
        bAnkle: 0.16,
        fShoulder: 0.88 + b * 0.06,
        fElbow: 0.92,
        bShoulder: -0.55 - b * 0.04,
        bElbow: 0.72,
        swordAngle: -0.55 + b * 0.04,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'run': {
      // Dynamic leaning warrior sprint — katana swept stylishly back to catch moonlight
      return {
        hipX: 3,
        hipY: -30 - Math.abs(s) * 4.5,
        lean: 0.48,
        headTilt: -0.32,
        spin: 0,
        fThigh: s * 0.96 + 0.1,
        fKnee: Math.max(0.16, (c + 0.55) * 1.04),
        fAnkle: 0.14,
        bThigh: -s * 0.96 + 0.1,
        bKnee: Math.max(0.16, (-c + 0.55) * 1.04),
        bAnkle: 0.14,
        fShoulder: -0.82 + s * 0.2,
        fElbow: 0.26,
        bShoulder: -1.18 - s * 0.22,
        bElbow: 0.32,
        swordAngle: -2.42,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'dash': {
      return {
        hipX: 5,
        hipY: -26,
        lean: 0.78,
        headTilt: -0.52,
        spin: 0,
        fThigh: 0.86,
        fKnee: 0.58,
        fAnkle: 0.2,
        bThigh: -0.92,
        bKnee: 0.32,
        bAnkle: 0.34,
        fShoulder: -1.05,
        fElbow: 0.14,
        bShoulder: -1.35,
        bElbow: 0.14,
        swordAngle: -2.68,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'jump': {
      return {
        hipX: 0,
        hipY: -33,
        lean: 0.28,
        headTilt: -0.18,
        spin: 0,
        fThigh: 0.9,
        fKnee: 1.32,
        fAnkle: 0.32,
        bThigh: -0.45,
        bKnee: 0.84,
        bAnkle: 0.42,
        fShoulder: 0.65,
        fElbow: 0.82,
        bShoulder: -1.42,
        bElbow: 0.35,
        swordAngle: -2.48,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'double_jump': {
      return {
        hipX: 0,
        hipY: -32,
        lean: 0.68,
        headTilt: -0.32,
        spin: (runCycle * 3.4) % (Math.PI * 2),
        fThigh: 1.32,
        fKnee: 1.72,
        fAnkle: 0.42,
        bThigh: 1.12,
        bKnee: 1.65,
        bAnkle: 0.42,
        fShoulder: 1.2,
        fElbow: 1.1,
        bShoulder: -1.05,
        bElbow: 0.9,
        swordAngle: -2.65,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'fall': {
      return {
        hipX: 0,
        hipY: -32,
        lean: 0.1,
        headTilt: 0.08,
        spin: 0,
        fThigh: 0.42,
        fKnee: 0.62,
        fAnkle: 0.22,
        bThigh: -0.45,
        bKnee: 0.86,
        bAnkle: 0.32,
        fShoulder: -1.85,
        fElbow: 0.42,
        bShoulder: -2.28,
        bElbow: 0.48,
        swordAngle: -2.75,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'slide': {
      return {
        hipX: -6,
        hipY: -13,
        lean: -0.92,
        headTilt: 0.5,
        spin: 0,
        fThigh: 1.54,
        fKnee: 0.12,
        fAnkle: 0.2,
        bThigh: 0.64,
        bKnee: 1.48,
        bAnkle: 0.32,
        fShoulder: -0.45,
        fElbow: 0.82,
        bShoulder: 1.12,
        bElbow: 0.25,
        swordAngle: -2.85,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'vault': {
      return {
        hipX: 2,
        hipY: -35,
        lean: 1.0,
        headTilt: -0.52,
        spin: 0,
        fThigh: 1.18,
        fKnee: 1.42,
        fAnkle: 0.38,
        bThigh: -0.84,
        bKnee: 0.92,
        bAnkle: 0.42,
        fShoulder: 0.95,
        fElbow: 0.18,
        bShoulder: -1.32,
        bElbow: 0.32,
        swordAngle: -2.25,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'backflip': {
      return {
        hipX: -2,
        hipY: -33,
        lean: -0.64,
        headTilt: 0.28,
        spin: -((runCycle * 3.6) % (Math.PI * 2)),
        fThigh: 1.24,
        fKnee: 1.65,
        fAnkle: 0.35,
        bThigh: 0.96,
        bKnee: 1.52,
        bAnkle: 0.35,
        fShoulder: 1.12,
        fElbow: 0.9,
        bShoulder: 0.82,
        bElbow: 0.85,
        swordAngle: -1.65,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'climb': {
      const k = Math.sin(runCycle * 0.9);
      return {
        hipX: 0,
        hipY: -31,
        lean: 0.08,
        headTilt: -0.22,
        spin: 0,
        fThigh: 0.48 + k * 0.5,
        fKnee: 0.94 - k * 0.34,
        fAnkle: 0.1,
        bThigh: 0.48 - k * 0.5,
        bKnee: 0.94 + k * 0.34,
        bAnkle: 0.1,
        fShoulder: 2.15 + k * 0.56,
        fElbow: 0.52,
        bShoulder: 2.15 - k * 0.56,
        bElbow: 0.52,
        swordAngle: -2.4,
        swordHeld: 0,
      };
    }

    case 'wall_slide': {
      return {
        hipX: -2,
        hipY: -31,
        lean: -0.16,
        headTilt: 0.08,
        spin: 0,
        fThigh: 0.68,
        fKnee: 1.2,
        fAnkle: 0.18,
        bThigh: -0.26,
        bKnee: 0.68,
        bAnkle: 0.22,
        fShoulder: 1.9,
        fElbow: 0.62,
        bShoulder: -0.62,
        bElbow: 0.48,
        swordAngle: -2.4,
        swordHeld: 0,
      };
    }

    case 'ledge_mantle': {
      return {
        hipX: 1,
        hipY: -26,
        lean: 0.62,
        headTilt: -0.32,
        spin: 0,
        fThigh: 0.95,
        fKnee: 1.32,
        fAnkle: 0.2,
        bThigh: -0.32,
        bKnee: 0.74,
        bAnkle: 0.2,
        fShoulder: 1.85,
        fElbow: 0.5,
        bShoulder: 1.65,
        bElbow: 0.44,
        swordAngle: -2.5,
        swordHeld: 0,
      };
    }

    case 'slash': {
      // Sweeping full-body Iaido lunge slash — blade fully extended forward-low
      return {
        hipX: 5,
        hipY: -27,
        lean: 0.64,
        headTilt: -0.36,
        spin: 0,
        fThigh: 0.92,
        fKnee: 0.68,
        fAnkle: -0.12,
        bThigh: -0.88,
        bKnee: 0.22,
        bAnkle: 0.26,
        fShoulder: 1.48,
        fElbow: 0.12,
        bShoulder: -1.48,
        bElbow: 0.48,
        swordAngle: -0.06,
        swordHeld: 1,
      };
    }

    case 'slash_up': {
      // Rising Dragon uppercut cut lifting blade high across the arc
      return {
        hipX: 3,
        hipY: -31,
        lean: 0.16,
        headTilt: -0.16,
        spin: 0,
        fThigh: 0.64,
        fKnee: 0.34,
        fAnkle: 0.04,
        bThigh: -0.58,
        bKnee: 0.28,
        bAnkle: 0.22,
        fShoulder: 2.48,
        fElbow: 0.18,
        bShoulder: -0.96,
        bElbow: 0.78,
        swordAngle: -1.24,
        swordHeld: 1,
      };
    }

    case 'kick': {
      // High whipping Mawashi-Geri roundhouse crescent kick
      return {
        hipX: 2,
        hipY: -33,
        lean: -0.52,
        headTilt: 0.36,
        spin: 0,
        fThigh: 2.02,
        fKnee: 0.08,
        fAnkle: 0.44,
        bThigh: -0.18,
        bKnee: 0.22,
        bAnkle: 0.05,
        fShoulder: -0.68,
        fElbow: 0.9,
        bShoulder: 0.58,
        bElbow: 1.12,
        swordAngle: -2.62,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'dive_slash': {
      return {
        hipX: 4,
        hipY: -32,
        lean: 0.92,
        headTilt: -0.42,
        spin: 0,
        fThigh: 0.72,
        fKnee: 0.85,
        fAnkle: 0.25,
        bThigh: 0.25,
        bKnee: 0.95,
        bAnkle: 0.35,
        fShoulder: -0.35,
        fElbow: 0.12,
        bShoulder: -0.65,
        bElbow: 0.22,
        swordAngle: 1.48,
        swordHeld: 1,
      };
    }

    case 'parry': {
      return {
        hipX: -2,
        hipY: -29,
        lean: -0.06,
        headTilt: 0.04,
        spin: 0,
        fThigh: 0.62,
        fKnee: 0.52,
        fAnkle: 0.0,
        bThigh: -0.66,
        bKnee: 0.38,
        bAnkle: 0.22,
        fShoulder: 1.68,
        fElbow: 0.72,
        bShoulder: 1.38,
        bElbow: 0.84,
        swordAngle: -1.12,
        swordHeld: 1,
      };
    }

    case 'clash': {
      // Braced steel-on-steel sword clash lock recoil stance!
      return {
        hipX: -4,
        hipY: -28,
        lean: -0.18,
        headTilt: 0.12,
        spin: 0,
        fThigh: 0.72,
        fKnee: 0.56,
        fAnkle: 0.0,
        bThigh: -0.78,
        bKnee: 0.38,
        bAnkle: 0.25,
        fShoulder: 1.98,
        fElbow: 0.54,
        bShoulder: 1.65,
        bElbow: 0.68,
        swordAngle: -0.95,
        swordHeld: 1,
      };
    }

    case 'throw': {
      return {
        hipX: 3,
        hipY: -29,
        lean: 0.42,
        headTilt: -0.24,
        spin: 0,
        fThigh: 0.68,
        fKnee: 0.44,
        fAnkle: 0.0,
        bThigh: -0.62,
        bKnee: 0.24,
        bAnkle: 0.24,
        fShoulder: 1.58,
        fElbow: 0.1,
        bShoulder: -1.3,
        bElbow: 0.52,
        swordAngle: -2.35,
        swordHeld: holdsSword ? 1 : 0,
      };
    }

    case 'swim': {
      const s = Math.sin(time * 6.5);
      return {
        hipX: 0,
        hipY: -8,
        lean: 1.38,
        headTilt: -0.9,
        spin: 0,
        fThigh: s * 0.4,
        fKnee: 0.25,
        fAnkle: 0.15,
        bThigh: -s * 0.4,
        bKnee: 0.25,
        bAnkle: 0.15,
        fShoulder: -0.9 + s * 1.1,
        fElbow: 0.35,
        bShoulder: -0.9 - s * 1.1,
        bElbow: 0.35,
        swordAngle: -2.6,
        swordHeld: holdsSword ? 1 : 0,
      };
    }
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class SkeletonPoseCache {
  private poses = new Map<string, SkeletonPose>();

  public sample(
    actorKey: string,
    action: PlayerAction,
    runCycle: number,
    holdsSword: boolean,
    time: number
  ): SkeletonPose {
    const target = getTargetPose(action, runCycle, holdsSword, time);
    let cur = this.poses.get(actorKey);
    if (!cur) {
      cur = { ...DEFAULT_POSE, ...target };
      this.poses.set(actorKey, cur);
      return cur;
    }

    const rate =
      action === 'slash' ||
      action === 'slash_up' ||
      action === 'kick' ||
      action === 'dive_slash' ||
      action === 'parry' ||
      action === 'backflip' ||
      action === 'clash' ||
      action === 'dash'
        ? 0.48
        : 0.26;

    cur.hipX += (target.hipX - cur.hipX) * rate;
    cur.hipY += (target.hipY - cur.hipY) * rate;
    cur.lean = lerpAngle(cur.lean, target.lean, rate);
    cur.headTilt = lerpAngle(cur.headTilt, target.headTilt, rate);
    cur.spin = action === 'double_jump' || action === 'backflip' ? target.spin : lerpAngle(cur.spin, 0, 0.35);
    cur.fThigh = lerpAngle(cur.fThigh, target.fThigh, rate);
    cur.fKnee = lerpAngle(cur.fKnee, target.fKnee, rate);
    cur.fAnkle = lerpAngle(cur.fAnkle, target.fAnkle, rate);
    cur.bThigh = lerpAngle(cur.bThigh, target.bThigh, rate);
    cur.bKnee = lerpAngle(cur.bKnee, target.bKnee, rate);
    cur.bAnkle = lerpAngle(cur.bAnkle, target.bAnkle, rate);
    cur.fShoulder = lerpAngle(cur.fShoulder, target.fShoulder, rate);
    cur.fElbow = lerpAngle(cur.fElbow, target.fElbow, rate);
    cur.bShoulder = lerpAngle(cur.bShoulder, target.bShoulder, rate);
    cur.bElbow = lerpAngle(cur.bElbow, target.bElbow, rate);
    cur.swordAngle = lerpAngle(cur.swordAngle, target.swordAngle, rate);
    cur.swordHeld = target.swordHeld;
    return cur;
  }

  public prune(aliveKeys: Set<string>): void {
    for (const k of this.poses.keys()) {
      if (!aliveKeys.has(k)) this.poses.delete(k);
    }
  }
}

// Sculpted anatomical tapered human limb polygon
function drawTaperedCapsule(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rStart: number,
  rEnd: number,
  fill: string | CanvasGradient | CanvasPattern,
  rimColor: string | null = null
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 0.001;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(ax + nx * rStart, ay + ny * rStart);
  ctx.lineTo(bx + nx * rEnd, by + ny * rEnd);
  ctx.arc(bx, by, rEnd, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(ax - nx * rStart, ay - ny * rStart);
  ctx.arc(ax, ay, rStart, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  ctx.closePath();
  ctx.fill();

  if (rimColor) {
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(ax + nx * rStart, ay + ny * rStart);
    ctx.lineTo(bx + nx * rEnd, by + ny * rEnd);
    ctx.stroke();
  }
}

export function drawArticulatedMartialArtist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 1 | -1,
  pose: SkeletonPose,
  role: CharacterRole | boolean,
  suitColor: string,
  accentColor: string | null,
  materials: SurfaceMaterials2D | null,
  flash: number,
  showSkeleton: boolean,
  hasCrown = false,
  time = 0
): void {
  const resolvedRole: CharacterRole =
    typeof role === 'boolean' ? (role ? 'player' : 'enemy') : role;
  const isPlayer = resolvedRole === 'player';
  const isBoss = resolvedRole === 'samurai_boss';

  const scale = isBoss ? 1.24 : isPlayer ? 1.08 : 1.02;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);

  if (pose.spin !== 0) {
    ctx.translate(0, -32);
    ctx.rotate(pose.spin);
    ctx.translate(0, 32);
  }

  const bodyFill = flash > 0.2 ? '#e2e8f0' : suitColor;
  const backLimbFill =
    flash > 0.2 ? '#cbd5e1' : isBoss ? '#120d12' : isPlayer ? '#0d1322' : '#0b0f17';
  const rimCol = isBoss
    ? 'rgba(248, 186, 128, 0.45)'
    : isPlayer
      ? 'rgba(204, 228, 252, 0.58)'
      : 'rgba(156, 182, 212, 0.34)';

  // 25-year-old adult human anatomical segment proportions
  const torsoLen = isBoss ? 24 : 23;
  const thighLen = 16.5;
  const shinLen = 16;
  const upperArmLen = 12.8;
  const foreArmLen = 12.2;

  const hip: JointPoint = { x: pose.hipX, y: pose.hipY };
  const shoulder: JointPoint = {
    x: hip.x + Math.sin(pose.lean) * torsoLen,
    y: hip.y - Math.cos(pose.lean) * torsoLen,
  };
  const neck: JointPoint = {
    x: shoulder.x + Math.sin(pose.lean + pose.headTilt * 0.4) * 5.2,
    y: shoulder.y - Math.cos(pose.lean + pose.headTilt * 0.4) * 5.2,
  };
  const head: JointPoint = {
    x: neck.x + Math.sin(pose.lean + pose.headTilt) * 6.8,
    y: neck.y - Math.cos(pose.lean + pose.headTilt) * 6.8,
  };

  const calcLeg = (thighA: number, kneeBend: number, ankleBend: number) => {
    const knee: JointPoint = {
      x: hip.x + Math.sin(thighA) * thighLen,
      y: hip.y + Math.cos(thighA) * thighLen,
    };
    const shinA = thighA - kneeBend;
    const ankle: JointPoint = {
      x: knee.x + Math.sin(shinA) * shinLen,
      y: knee.y + Math.cos(shinA) * shinLen,
    };
    const footA = shinA + Math.PI * 0.48 + ankleBend;
    const toe: JointPoint = {
      x: ankle.x + Math.sin(footA) * 8.2,
      y: ankle.y + Math.cos(footA) * 8.2,
    };
    return { knee, ankle, toe };
  };

  const calcArm = (shoulderA: number, elbowBend: number) => {
    const elbow: JointPoint = {
      x: shoulder.x + Math.sin(shoulderA) * upperArmLen,
      y: shoulder.y + Math.cos(shoulderA) * upperArmLen,
    };
    const foreA = shoulderA + elbowBend;
    const hand: JointPoint = {
      x: elbow.x + Math.sin(foreA) * foreArmLen,
      y: elbow.y + Math.cos(foreA) * foreArmLen,
    };
    return { elbow, hand };
  };

  const bLeg = calcLeg(pose.bThigh, pose.bKnee, pose.bAnkle);
  const fLeg = calcLeg(pose.fThigh, pose.fKnee, pose.fAnkle);
  const bArm = calcArm(pose.bShoulder, pose.bElbow);
  const fArm = calcArm(pose.fShoulder, pose.fElbow);

  // Scabbard strapped diagonally across back (for player) or waist sash (for Samurai Boss)
  ctx.save();
  if (isBoss) {
    ctx.translate(hip.x - 4, hip.y + 1);
    ctx.rotate(-0.42);
    ctx.strokeStyle = '#241418';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
    ctx.strokeStyle = '#d4a652';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-26, -2.5, 4, 5);
  } else {
    ctx.translate(hip.x + Math.sin(pose.lean) * 12, hip.y - Math.cos(pose.lean) * 12);
    ctx.rotate(-0.82 + pose.lean * 0.35);
    ctx.strokeStyle = '#241e20';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-19, -15);
    ctx.lineTo(15, 11);
    ctx.stroke();
    if (pose.swordHeld < 0.5) {
      ctx.strokeStyle = accentColor || '#a83630';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-19, -15);
      ctx.lineTo(-28, -22);
      ctx.stroke();
    }
  }
  ctx.restore();

  // --- 1. Back limbs ---
  drawTaperedCapsule(ctx, shoulder.x, shoulder.y + 1, bArm.elbow.x, bArm.elbow.y, isBoss ? 4.4 : 3.8, 2.9, backLimbFill);
  drawTaperedCapsule(ctx, bArm.elbow.x, bArm.elbow.y, bArm.hand.x, bArm.hand.y, 2.8, 2.2, backLimbFill);

  drawTaperedCapsule(ctx, hip.x, hip.y, bLeg.knee.x, bLeg.knee.y, isBoss ? 6.4 : 5.5, 3.8, backLimbFill);
  drawTaperedCapsule(ctx, bLeg.knee.x, bLeg.knee.y, bLeg.ankle.x, bLeg.ankle.y, 3.8, 2.4, backLimbFill);
  drawTaperedCapsule(ctx, bLeg.ankle.x, bLeg.ankle.y, bLeg.toe.x, bLeg.toe.y, 2.4, 1.9, backLimbFill);

  // --- 2. Athletic Human Torso (broad shoulders -> defined waist -> armored hakama skirt) ---
  const torsoAngle = Math.atan2(shoulder.y - hip.y, shoulder.x - hip.x);
  const perpX = -Math.sin(torsoAngle);
  const perpY = Math.cos(torsoAngle);
  const shW = isBoss ? 9.8 : isPlayer ? 8.2 : 7.0;
  const waW = isBoss ? 6.4 : 4.9;

  ctx.fillStyle = flash > 0.2 ? bodyFill : (materials?.fabric ?? bodyFill);
  ctx.beginPath();
  ctx.moveTo(shoulder.x + perpX * shW, shoulder.y + perpY * shW);
  ctx.lineTo(shoulder.x - perpX * (shW - 0.8), shoulder.y - perpY * (shW - 0.8));
  ctx.lineTo(hip.x - perpX * (waW - 0.3), hip.y - perpY * (waW - 0.3));
  ctx.lineTo(hip.x + perpX * (waW + 0.4), hip.y + perpY * (waW + 0.4));
  ctx.closePath();
  ctx.fill();

  if (flash < 0.2) {
    // Sculpted layered chest armor / haori lapels
    if (isBoss) {
      // Crimson-and-gold Samurai O-Yoroi cuirass plates
      ctx.fillStyle = '#5c1816';
      ctx.beginPath();
      ctx.moveTo(shoulder.x + perpX * 8.2, shoulder.y + perpY * 8.2);
      ctx.lineTo(shoulder.x - perpX * 7.2, shoulder.y - perpY * 7.2);
      ctx.lineTo(hip.x - perpX * 5.6, hip.y - perpY * 5.6);
      ctx.lineTo(hip.x + perpX * 6.0, hip.y + perpY * 6.0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d4a652';
      ctx.lineWidth = 1.4;
      for (let t = 0.25; t <= 0.85; t += 0.25) {
        const px = hip.x + (shoulder.x - hip.x) * t;
        const py = hip.y + (shoulder.y - hip.y) * t;
        ctx.beginPath();
        ctx.moveTo(px - perpX * 5.8, py - perpY * 5.8);
        ctx.lineTo(px + perpX * 6.6, py + perpY * 6.6);
        ctx.stroke();
      }
      // Kusazuri tasset armor skirts hanging around thighs
      ctx.fillStyle = '#241418';
      ctx.strokeStyle = '#c89b46';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(hip.x - 6, hip.y + 1);
      ctx.lineTo(hip.x + 7, hip.y + 1);
      ctx.lineTo(hip.x + 10, hip.y + 11);
      ctx.lineTo(hip.x - 9, hip.y + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (isPlayer) {
      // Young 25yo prince layered dark indigo warrior haori + subtle chest plate gleam
      ctx.strokeStyle = 'rgba(148, 184, 224, 0.34)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(hip.x + perpX * 2.2, hip.y + perpY * 2.2);
      ctx.lineTo(shoulder.x + perpX * 3.0, shoulder.y + perpY * 3.0);
      ctx.stroke();
      // Diagonal crimson cape clasp strap across chest
      ctx.strokeStyle = '#cc2f2b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(shoulder.x + perpX * 5.2, shoulder.y + perpY * 5.2);
      ctx.lineTo(hip.x - perpX * 3.5, hip.y - perpY * 3.5);
      ctx.stroke();
      // Golden cape medallion clasp at shoulder
      ctx.fillStyle = '#f2c879';
      ctx.beginPath();
      ctx.arc(shoulder.x + perpX * 3.6, shoulder.y + perpY * 3.6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(130, 162, 198, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(hip.x + perpX * 1.6, hip.y + perpY * 1.6);
      ctx.lineTo(shoulder.x + perpX * 2.0, shoulder.y + perpY * 2.0);
      ctx.stroke();
    }

    // Accent Obi waist sash
    if (accentColor) {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = isBoss ? 4.4 : 3.6;
      ctx.beginPath();
      ctx.moveTo(hip.x - perpX * waW, hip.y - perpY * waW);
      ctx.lineTo(hip.x + perpX * (waW + 0.6), hip.y + perpY * (waW + 0.6));
      ctx.stroke();
    }
  }
  ctx.strokeStyle = rimCol;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(hip.x + perpX * (waW + 0.4), hip.y + perpY * (waW + 0.4));
  ctx.lineTo(shoulder.x + perpX * shW, shoulder.y + perpY * shW);
  ctx.stroke();

  // --- 3. Front Leg (human thigh + calf muscle contour + tabi boot) ---
  drawTaperedCapsule(ctx, hip.x, hip.y, fLeg.knee.x, fLeg.knee.y, isBoss ? 6.6 : 5.8, 3.9, bodyFill, rimCol);
  drawTaperedCapsule(ctx, fLeg.knee.x, fLeg.knee.y, fLeg.ankle.x, fLeg.ankle.y, 4.1, 2.5, bodyFill, isBoss ? 'rgba(224,180,96,0.5)' : 'rgba(196, 224, 248, 0.44)');
  drawTaperedCapsule(ctx, fLeg.ankle.x, fLeg.ankle.y, fLeg.toe.x, fLeg.toe.y, 2.6, 2.0, bodyFill, rimCol);

  // --- 4. Neck + Sculpted Human Head / Hair / Kabuto Helmet / Crown ---
  drawTaperedCapsule(ctx, shoulder.x, shoulder.y, neck.x, neck.y, 2.9, 2.5, isPlayer ? '#d8b49c' : bodyFill);

  if (isBoss) {
    // Tall menacing armored Samurai Kabuto helmet with sweeping golden crescent horns (kuwagata)
    ctx.fillStyle = '#18131a';
    ctx.beginPath();
    ctx.arc(head.x, head.y, 8.2, 0, Math.PI * 2);
    ctx.fill();
    // Flared kabuto neck guard (shikoro)
    ctx.fillStyle = '#471516';
    ctx.beginPath();
    ctx.moveTo(head.x - 10.5, head.y + 5.5);
    ctx.lineTo(head.x - 6, head.y - 2);
    ctx.lineTo(head.x + 5, head.y - 2);
    ctx.lineTo(head.x + 8.5, head.y + 4.5);
    ctx.closePath();
    ctx.fill();
    // Sweeping gold crescent horns
    ctx.strokeStyle = '#f2c879';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(head.x + 3, head.y - 5.5);
    ctx.quadraticCurveTo(head.x + 12, head.y - 12, head.x + 15, head.y - 20);
    ctx.moveTo(head.x + 1, head.y - 5.5);
    ctx.quadraticCurveTo(head.x - 4, head.y - 13, head.x - 10, head.y - 18);
    ctx.stroke();
    // Golden center crest disc
    ctx.fillStyle = '#f5d28f';
    ctx.beginPath();
    ctx.arc(head.x + 2, head.y - 6.2, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Fierce crimson samurai mask visor eyes
    ctx.fillStyle = '#ff543d';
    ctx.fillRect(head.x + 2.8, head.y - 0.8, 4.4, 1.9);
  } else if (isPlayer) {
    // 25-year-old handsome young shinobi warrior face, jawline, dark spiky hair & flowing ponytail!
    const hairSway = Math.sin(time * 9) * 2.2;
    // Flowing dark hair ponytail behind head
    ctx.fillStyle = '#0e1422';
    ctx.beginPath();
    ctx.moveTo(head.x - 4, head.y - 3);
    ctx.quadraticCurveTo(head.x - 13, head.y - 1 + hairSway, head.x - 17, head.y + 6 + hairSway);
    ctx.lineTo(head.x - 12, head.y + 6 + hairSway * 0.6);
    ctx.quadraticCurveTo(head.x - 8, head.y + 2, head.x - 3, head.y + 1);
    ctx.closePath();
    ctx.fill();

    // Human face / warm moonlit skin silhouette + jawline
    ctx.fillStyle = flash > 0.2 ? '#f8fafc' : '#d8b49e';
    ctx.beginPath();
    ctx.ellipse(head.x + 0.8, head.y + 0.5, 6.2, 7.0, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Lower ninja mouth mask cloth
    ctx.fillStyle = '#111829';
    ctx.beginPath();
    ctx.moveTo(head.x - 3.5, head.y + 1.8);
    ctx.lineTo(head.x + 6.9, head.y + 1.2);
    ctx.lineTo(head.x + 5.8, head.y + 6.8);
    ctx.lineTo(head.x - 3.5, head.y + 6.5);
    ctx.closePath();
    ctx.fill();

    // Thick swept-back dark warrior hair cap
    ctx.fillStyle = '#0d1320';
    ctx.beginPath();
    ctx.arc(head.x - 0.6, head.y - 1.8, 7.2, Math.PI * 0.88, Math.PI * 2.15);
    ctx.lineTo(head.x + 6.8, head.y - 1.5);
    ctx.lineTo(head.x - 7.4, head.y - 1.2);
    ctx.closePath();
    ctx.fill();

    // Sharp determined brow + bright eye glint
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(head.x + 2.2, head.y - 1.9, 4.2, 0.9);
    ctx.fillStyle = '#eef6ff';
    ctx.fillRect(head.x + 3.0, head.y - 0.7, 2.8, 1.4);

    // Crimson hachimaki headband & forehead steel crest
    ctx.strokeStyle = '#cc2f2b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(head.x - 6.8, head.y - 2.6);
    ctx.lineTo(head.x + 7.2, head.y - 2.6);
    ctx.stroke();
    ctx.fillStyle = '#d8e6f5';
    ctx.fillRect(head.x + 2.4, head.y - 4.1, 4.2, 2.5);

    // Gleaming reclaimed GOLDEN IMPERIAL CROWN resting heroically on his head!
    if (hasCrown) {
      ctx.save();
      ctx.translate(head.x + 0.5, head.y - 7.2);
      ctx.fillStyle = '#f5c24b';
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(-6.5, -5.8);
      ctx.lineTo(-2.5, -2.5);
      ctx.lineTo(0, -8.2);
      ctx.lineTo(2.5, -2.5);
      ctx.lineTo(6.5, -5.8);
      ctx.lineTo(6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e04238';
      ctx.beginPath();
      ctx.arc(0, -2.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Realistic human enemy ninja silhouette with distinct hooded head & jaw contour
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(head.x, head.y + 0.4, 6.4, 7.2, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (accentColor && flash < 0.2) {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(head.x - 6.4, head.y - 2.3);
      ctx.lineTo(head.x + 6.8, head.y - 2.3);
      ctx.stroke();
    }
    ctx.fillStyle = '#f5a855';
    ctx.fillRect(head.x + 2.4, head.y - 0.9, 3.6, 1.6);
  }

  // Samurai Boss broad shoulder sode armor plate (on front shoulder)
  if (isBoss && flash < 0.2) {
    ctx.fillStyle = '#681b18';
    ctx.strokeStyle = '#e2b85c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(shoulder.x - 7.5, shoulder.y - 5.5, 13, 9.5, 2);
    ctx.fill();
    ctx.stroke();
  }

  // --- 5. Front Arm (bicep + armored kote bracer) ---
  drawTaperedCapsule(ctx, shoulder.x, shoulder.y + 1, fArm.elbow.x, fArm.elbow.y, isBoss ? 4.6 : 4.1, 3.1, bodyFill, rimCol);
  drawTaperedCapsule(ctx, fArm.elbow.x, fArm.elbow.y, fArm.hand.x, fArm.hand.y, 3.0, 2.3, bodyFill, isBoss ? 'rgba(242,196,108,0.5)' : 'rgba(198, 226, 250, 0.46)');

  // Drawn gleaming Katana / Boss Odachi
  if (pose.swordHeld >= 0.5) {
    ctx.save();
    ctx.translate(fArm.hand.x, fArm.hand.y);
    ctx.rotate(pose.swordAngle);
    const bladeLen = isBoss ? 56 : 46;
    ctx.fillStyle = '#e6be6c';
    ctx.fillRect(0, -3.8, 2.8, 7.6);
    ctx.fillStyle = isBoss ? '#8c2222' : accentColor || '#a83630';
    ctx.fillRect(-11, -1.7, 11, 3.4);
    ctx.fillStyle = '#241818';
    for (let hx = -9.5; hx < -1; hx += 3) {
      ctx.fillRect(hx, -1.7, 1.1, 3.4);
    }
    const bg = ctx.createLinearGradient(2, 0, bladeLen, -6);
    if (isBoss) {
      bg.addColorStop(0, '#c29090');
      bg.addColorStop(0.55, '#ffe8e6');
      bg.addColorStop(1, '#ffffff');
    } else {
      bg.addColorStop(0, '#a8c0d8');
      bg.addColorStop(0.55, '#e8f3ff');
      bg.addColorStop(1, '#ffffff');
    }
    ctx.strokeStyle = bg;
    ctx.lineWidth = isBoss ? 3.2 : 2.7;
    ctx.beginPath();
    ctx.moveTo(2.8, 0);
    ctx.quadraticCurveTo(bladeLen * 0.5, -1.8, bladeLen, -5.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(4, -0.7);
    ctx.quadraticCurveTo(bladeLen * 0.5, -2.5, bladeLen, -5.6);
    ctx.stroke();
    ctx.restore();
  }

  // --- 6. OPTIONAL LIVE ANATOMICAL SKELETON / BONE RIG OVERLAY ---
  if (showSkeleton) {
    ctx.save();
    const boneCol = isBoss
      ? 'rgba(255, 198, 128, 0.92)'
      : isPlayer
        ? 'rgba(252, 232, 186, 0.92)'
        : 'rgba(255, 168, 128, 0.85)';
    const jointCol = isBoss ? '#ff6448' : isPlayer ? '#f2c879' : '#f26a4b';

    const drawBone = (a: JointPoint, b: JointPoint) => {
      ctx.strokeStyle = boneCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    const drawJoint = (pt: JointPoint, r = 2.0) => {
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = jointCol;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    drawBone(hip, shoulder);
    drawBone(shoulder, neck);
    drawBone(neck, head);
    drawBone(shoulder, bArm.elbow);
    drawBone(bArm.elbow, bArm.hand);
    drawBone(hip, bLeg.knee);
    drawBone(bLeg.knee, bLeg.ankle);
    drawBone(bLeg.ankle, bLeg.toe);
    drawBone(shoulder, fArm.elbow);
    drawBone(fArm.elbow, fArm.hand);
    drawBone(hip, fLeg.knee);
    drawBone(fLeg.knee, fLeg.ankle);
    drawBone(fLeg.ankle, fLeg.toe);

    for (const j of [
      hip,
      shoulder,
      neck,
      bArm.elbow,
      bArm.hand,
      fArm.elbow,
      fArm.hand,
      bLeg.knee,
      bLeg.ankle,
      fLeg.knee,
      fLeg.ankle,
    ]) {
      drawJoint(j, j === hip || j === shoulder ? 2.4 : 1.9);
    }
    ctx.restore();
  }

  ctx.restore();
}
