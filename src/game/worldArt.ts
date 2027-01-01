import type { SurfaceMaterials2D } from './materials2d';
import { fbm1D } from './noise';
import type {
  CrownState,
  DebrisPiece,
  DestructibleObject,
  Platform,
  RiverZone,
  ScarfNode,
} from './types';

// Draw a broad flowing two-ribbon Verlet warrior cape behind the shinobi or Samurai Boss
export function drawWarriorCape(
  ctx: CanvasRenderingContext2D,
  upper: ScarfNode[],
  lower: ScarfNode[],
  outerColor: string,
  liningColor: string,
  trimColor: string
): void {
  if (upper.length < 3 || lower.length < 3) return;
  const n = Math.min(upper.length, lower.length);

  ctx.save();
  // Dark outer shadow edge
  ctx.fillStyle = outerColor;
  ctx.beginPath();
  ctx.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(upper[i].x, upper[i].y);
  }
  for (let i = n - 1; i >= 0; i--) {
    ctx.lineTo(lower[i].x, lower[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // Warm crimson inner lining visible along lower trailing hem
  ctx.fillStyle = liningColor;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(upper[0].x, upper[0].y + 2);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(
      upper[i].x * 0.45 + lower[i].x * 0.55,
      upper[i].y * 0.45 + lower[i].y * 0.55
    );
  }
  for (let i = n - 1; i >= 0; i--) {
    ctx.lineTo(lower[i].x, lower[i].y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Crisp gold/moonlit shoulder-to-hem rim edge along top of billowing cape
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(upper[i].x, upper[i].y);
  }
  ctx.stroke();

  // Secondary crimson cloth fold highlight
  ctx.strokeStyle = 'rgba(255, 224, 198, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(upper[0].x, upper[0].y + 5);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(
      upper[i].x * 0.6 + lower[i].x * 0.4,
      upper[i].y * 0.6 + lower[i].y * 0.4
    );
  }
  ctx.stroke();

  ctx.restore();
}

// Accurate Multi-Tier Japanese Imperial Castle / Palace Backdrop (Tenshukaku + Throne Gallery)
export function drawPalaceBackdrop(
  ctx: CanvasRenderingContext2D,
  arenaLeft: number,
  arenaRight: number,
  floorY: number,
  time: number,
  materials: SurfaceMaterials2D | null
): void {
  const cx = (arenaLeft + arenaRight) * 0.5;
  ctx.save();

  // 1. Towering distant multi-tier Japanese castle keep rising behind the throne courtyard
  const drawRoofTier = (rx: number, ry: number, w: number, h: number, flare: number) => {
    // Swept concave Kawara roof silhouette
    ctx.fillStyle = '#121926';
    ctx.beginPath();
    ctx.moveTo(rx - w * 0.5 - flare, ry + h);
    ctx.quadraticCurveTo(rx - w * 0.34, ry + h * 0.65, rx - w * 0.3, ry);
    ctx.lineTo(rx + w * 0.3, ry);
    ctx.quadraticCurveTo(rx + w * 0.34, ry + h * 0.65, rx + w * 0.5 + flare, ry + h);
    ctx.quadraticCurveTo(rx, ry + h - 8, rx - w * 0.5 - flare, ry + h);
    ctx.closePath();
    ctx.fill();

    // Moonlit top ridge sheen
    ctx.strokeStyle = 'rgba(186, 214, 245, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx - w * 0.5 - flare, ry + h - 1);
    ctx.quadraticCurveTo(rx - w * 0.34, ry + h * 0.65, rx - w * 0.3, ry);
    ctx.lineTo(rx + w * 0.3, ry);
    ctx.quadraticCurveTo(rx + w * 0.34, ry + h * 0.65, rx + w * 0.5 + flare, ry + h - 1);
    ctx.stroke();

    // Golden ridge beam & upturned shachihoko finials on upper tier
    ctx.fillStyle = '#d9ae54';
    ctx.fillRect(rx - w * 0.3, ry - 4, w * 0.6, 4);
    if (w < 460) {
      ctx.beginPath();
      ctx.moveTo(rx - w * 0.3, ry - 2);
      ctx.lineTo(rx - w * 0.33, ry - 22);
      ctx.lineTo(rx - w * 0.27, ry - 12);
      ctx.closePath();
      ctx.moveTo(rx + w * 0.3, ry - 2);
      ctx.lineTo(rx + w * 0.33, ry - 22);
      ctx.lineTo(rx + w * 0.27, ry - 12);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Tiered plastered castle walls rising directly behind the courtyard
  const tiers = [
    { w: 720, h: 118, y: floorY - 118, rw: 760, rh: 44, flare: 58 },
    { w: 500, h: 102, y: floorY - 246, rw: 560, rh: 40, flare: 52 },
    { w: 310, h: 92, y: floorY - 364, rw: 360, rh: 38, flare: 46 },
  ];

  for (const t of tiers) {
    // Dark cedar & textured white shikkui plaster facade tinted softly by moonlit blue
    ctx.fillStyle = materials?.shikkuiPlaster ?? '#232c3d';
    ctx.fillRect(cx - t.w * 0.5, t.y, t.w, t.h);
    const wallG = ctx.createLinearGradient(0, t.y, 0, t.y + t.h);
    wallG.addColorStop(0, 'rgba(54, 68, 92, 0.24)');
    wallG.addColorStop(1, 'rgba(14, 20, 32, 0.58)');
    ctx.fillStyle = wallG;
    ctx.fillRect(cx - t.w * 0.5, t.y, t.w, t.h);

    // Timber structural posts & lattice grid
    ctx.strokeStyle = '#0f1420';
    ctx.lineWidth = 4;
    const cols = Math.floor(t.w / 62);
    for (let i = 0; i <= cols; i++) {
      const px = cx - t.w * 0.5 + (i / cols) * t.w;
      ctx.beginPath();
      ctx.moveTo(px, t.y);
      ctx.lineTo(px, t.y + t.h);
      ctx.stroke();
    }

    // Warm glowing interior shoji paper windows across castle tier
    const flicker = 0.85 + fbm1D(time * 2.2 + t.y * 0.01, 2) * 0.25;
    for (let i = 0; i < cols; i++) {
      const wx = cx - t.w * 0.5 + (i / cols) * t.w + 14;
      const ww = t.w / cols - 28;
      if (ww < 10) continue;
      const wy = t.y + 24;
      const wh = t.h - 42;
      ctx.fillStyle = `rgba(244, 168, 72, ${0.28 * flicker})`;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = 'rgba(255, 224, 152, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(wx, wy, ww, wh);
      // Shoji lattice crossbars
      ctx.strokeStyle = 'rgba(18, 22, 32, 0.72)';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.5);
      ctx.lineTo(wx + ww, wy + wh * 0.5);
      ctx.stroke();
    }

    // Sweeping upturned Kawara gable roof capping each tier
    drawRoofTier(cx, t.y - t.rh + 6, t.rw, t.rh, t.flare);
  }

  // 2. Grand Inner Throne Hall Vermilion Colonade right behind the boss floor!
  const pillarCount = 6;
  for (let i = 0; i < pillarCount; i++) {
    const px = arenaLeft + 55 + i * ((arenaRight - arenaLeft - 110) / (pillarCount - 1));
    // Vermilion lacquered pillar
    const pg = ctx.createLinearGradient(px - 10, 0, px + 10, 0);
    pg.addColorStop(0, '#3a1210');
    pg.addColorStop(0.35, '#8c2822');
    pg.addColorStop(0.65, '#681c18');
    pg.addColorStop(1, '#280b0a');
    ctx.fillStyle = pg;
    ctx.fillRect(px - 10, floorY - 196, 20, 196);
    // Gold brass collar trim
    ctx.fillStyle = '#d9ae54';
    ctx.fillRect(px - 11, floorY - 14, 22, 5);
    ctx.fillRect(px - 11, floorY - 182, 22, 5);
  }

  // Ornate upper throne lintel beam with crimson-and-gold royal valance curtains
  ctx.fillStyle = '#241418';
  ctx.fillRect(arenaLeft + 10, floorY - 210, arenaRight - arenaLeft - 20, 22);
  ctx.fillStyle = '#d9ae54';
  ctx.fillRect(arenaLeft + 10, floorY - 190, arenaRight - arenaLeft - 20, 3);

  // Lacquered cedar palace floor trim sheen line
  if (materials?.lacqueredWood ?? materials?.wood) {
    ctx.fillStyle = materials?.lacqueredWood ?? materials?.wood ?? '#4c1816';
    ctx.globalAlpha = 0.42;
    ctx.fillRect(arenaLeft, floorY - 11, arenaRight - arenaLeft, 11);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

// Draw shattered arched stone bridge span over the misty gorge
export function drawBrokenBridgeSpan(
  ctx: CanvasRenderingContext2D,
  p: Platform,
  materials: SurfaceMaterials2D | null
): void {
  ctx.save();
  // Massive deep ashlar masonry piers descending into gorge mist
  ctx.fillStyle = materials?.ashlarStone ?? '#0e141f';
  ctx.fillRect(p.x + 16, p.y + p.h - 10, 34, 420);
  ctx.fillRect(p.x + p.w - 50, p.y + p.h - 10, 34, 420);
  ctx.fillStyle = 'rgba(6, 10, 18, 0.48)';
  ctx.fillRect(p.x + 16, p.y + p.h - 10, 34, 420);
  ctx.fillRect(p.x + p.w - 50, p.y + p.h - 10, 34, 420);

  // Curved chiseled masonry arch underside
  ctx.fillStyle = materials?.ashlarStone ?? materials?.concrete ?? '#1b2434';
  ctx.beginPath();
  ctx.moveTo(p.x - 10, p.y);
  ctx.lineTo(p.x + p.w + 10, p.y);
  ctx.lineTo(p.x + p.w + 2, p.y + p.h * 0.45);
  // Jagged broken right edge
  ctx.lineTo(p.x + p.w - 14, p.y + p.h * 0.65);
  ctx.lineTo(p.x + p.w - 4, p.y + p.h);
  ctx.quadraticCurveTo(p.x + p.w * 0.5, p.y + p.h - 24, p.x + 4, p.y + p.h);
  // Jagged broken left edge
  ctx.lineTo(p.x + 14, p.y + p.h * 0.62);
  ctx.lineTo(p.x - 4, p.y + p.h * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(176, 206, 236, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Shattered timber beams dangling out from each broken gap edge
  ctx.strokeStyle = '#3b281c';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(p.x + p.w - 8, p.y + 12);
  ctx.lineTo(p.x + p.w + 24, p.y + 22);
  ctx.moveTo(p.x + 6, p.y + 14);
  ctx.lineTo(p.x - 20, p.y + 28);
  ctx.stroke();

  // Ornate wooden bridge parapet posts along span
  ctx.fillStyle = '#5c1f1a';
  for (let px = p.x + 24; px < p.x + p.w - 22; px += 64) {
    ctx.fillRect(px - 4, p.y - 26, 8, 26);
    ctx.fillStyle = '#d9ae54';
    ctx.fillRect(px - 5, p.y - 29, 10, 4);
    ctx.fillStyle = '#5c1f1a';
  }
  ctx.fillStyle = 'rgba(138, 42, 34, 0.72)';
  ctx.fillRect(p.x + 14, p.y - 16, p.w - 28, 5);

  // Crisp moonlit wet stone walkway rim
  ctx.fillStyle = '#a8c6e6';
  ctx.fillRect(p.x - 6, p.y, p.w + 12, 2.5);
  ctx.restore();
}

// Draw interactive destructible wooden tables, chairs, glass panes, crates & palace vases
export function drawDestructible(
  ctx: CanvasRenderingContext2D,
  obj: DestructibleObject,
  materials: SurfaceMaterials2D | null
): void {
  if (obj.broken) return;
  const shake = obj.hitShake > 0 ? Math.sin(obj.hitShake * 65) * 3 : 0;
  const x = obj.x + shake;
  const top = obj.y - obj.h;

  ctx.save();
  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x + obj.w * 0.5, obj.y + 1, obj.w * 0.52, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (obj.kind === 'table') {
    // Low lacquered cedar Japanese banquet table + small porcelain sake cup
    ctx.fillStyle = '#3d281c';
    ctx.fillRect(x + 6, top + 10, 8, obj.h - 10);
    ctx.fillRect(x + obj.w - 14, top + 10, 8, obj.h - 10);
    ctx.fillStyle = '#241610';
    ctx.fillRect(x + 8, top + obj.h - 14, obj.w - 16, 4);
    // Tabletop with lacquered palace cedar texture
    ctx.fillStyle = materials?.lacqueredWood ?? materials?.wood ?? '#4e3322';
    ctx.fillRect(x - 2, top, obj.w + 4, 11);
    ctx.fillStyle = '#c89e68';
    ctx.fillRect(x - 2, top, obj.w + 4, 2);
    // Tiny ceramic tea cup & bottle silhouette on top
    ctx.fillStyle = '#c8dff2';
    ctx.fillRect(x + 18, top - 11, 8, 11);
    ctx.fillStyle = '#e6c27a';
    ctx.fillRect(x + 42, top - 7, 7, 7);
  } else if (obj.kind === 'chair') {
    // Slatted lacquered hardwood chair
    ctx.fillStyle = materials?.lacqueredWood ?? '#382319';
    ctx.fillRect(x + 2, top, 6, obj.h); // backrest post
    ctx.fillRect(x + 2, top + 4, obj.w - 4, 5);
    ctx.fillRect(x + 2, top + 13, obj.w - 4, 4);
    ctx.fillRect(x + 2, top + 22, obj.w - 2, 6); // seat
    ctx.fillRect(x + obj.w - 7, top + 22, 6, obj.h - 22); // front leg
    ctx.fillStyle = '#b68a5c';
    ctx.fillRect(x + 2, top + 22, obj.w - 2, 1.5);
  } else if (obj.kind === 'glass_pane') {
    // Tall timber shoji/glass gallery partition panel with reflective moonlit panes!
    const g = ctx.createLinearGradient(x, top, x + obj.w, obj.y);
    g.addColorStop(0, 'rgba(186, 224, 255, 0.36)');
    g.addColorStop(0.5, 'rgba(130, 182, 232, 0.22)');
    g.addColorStop(1, 'rgba(202, 234, 255, 0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(x + 3, top + 4, obj.w - 6, obj.h - 8);
    // Diagonal sparkling moonlit reflection streak
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 4, top + 18);
    ctx.lineTo(x + obj.w - 4, top + 42);
    ctx.moveTo(x + 4, top + 58);
    ctx.lineTo(x + obj.w - 4, top + 78);
    ctx.stroke();
    // Dark wooden perimeter frame & muntins
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(x + 1, top + 1, obj.w - 2, obj.h - 2);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, top + obj.h * 0.33);
    ctx.lineTo(x + obj.w, top + obj.h * 0.33);
    ctx.moveTo(x, top + obj.h * 0.66);
    ctx.lineTo(x + obj.w, top + obj.h * 0.66);
    ctx.stroke();
  } else if (obj.kind === 'vase') {
    // Glazed indigo & gold palace ceramic urn
    const cx = x + obj.w * 0.5;
    ctx.fillStyle = '#203b5c';
    ctx.strokeStyle = '#e5be6a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 6, obj.y);
    ctx.quadraticCurveTo(cx - 14, top + obj.h * 0.55, cx - 5, top + 12);
    ctx.lineTo(cx - 7, top);
    ctx.lineTo(cx + 7, top);
    ctx.lineTo(cx + 5, top + 12);
    ctx.quadraticCurveTo(cx + 14, top + obj.h * 0.55, cx + 6, obj.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Moonlit ceramic glaze highlight
    ctx.strokeStyle = 'rgba(218, 240, 255, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 5, top + 16);
    ctx.quadraticCurveTo(cx - 8, top + obj.h * 0.52, cx - 3, obj.y - 6);
    ctx.stroke();
  } else {
    // Wooden crate
    ctx.fillStyle = materials?.wood ?? '#3d2c20';
    ctx.fillRect(x, top, obj.w, obj.h);
    ctx.strokeStyle = '#140d09';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x, top, obj.w, obj.h);
    ctx.strokeStyle = 'rgba(218, 178, 136, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + 4, top + 4);
    ctx.lineTo(x + obj.w - 4, obj.y - 4);
    ctx.moveTo(x + obj.w - 4, top + 4);
    ctx.lineTo(x + 4, obj.y - 4);
    ctx.stroke();
  }

  ctx.restore();
}

// Render real physics-simulated flying splintered wood, glass shards & ceramic debris
export function drawDebris(ctx: CanvasRenderingContext2D, debris: DebrisPiece[]): void {
  ctx.save();
  for (const d of debris) {
    const a = Math.min(1, (d.life / d.maxLife) * 1.8);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);

    if (d.kind === 'glass') {
      // Sparkling triangular shard catching moonlight
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(-d.w * 0.5, d.h * 0.5);
      ctx.lineTo(0, -d.h * 0.65);
      ctx.lineTo(d.w * 0.55, d.h * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
      ctx.fillStyle = d.accent;
      ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, Math.max(1, d.h * 0.3));
    }
    ctx.restore();
  }
  ctx.restore();
}

// Ornate lacquer pedestal & glowing Golden Imperial Crown
export function drawCrownPedestal(
  ctx: CanvasRenderingContext2D,
  crown: CrownState,
  time: number
): void {
  ctx.save();
  // Carved crimson & gold lacquer pedestal
  const px = crown.x;
  const py = crown.pedestalBottomY;
  ctx.fillStyle = '#381214';
  ctx.fillRect(px - 22, py - 34, 44, 34);
  ctx.fillStyle = '#5c1816';
  ctx.fillRect(px - 26, py - 40, 52, 8);
  ctx.fillStyle = '#d9ae54';
  ctx.fillRect(px - 24, py - 40, 48, 2);
  ctx.fillRect(px - 22, py - 6, 44, 6);

  if (crown.claimed) {
    ctx.restore();
    return;
  }

  const bob = Math.sin(time * 3.4) * 5;
  const cy = crown.y - 16 + bob;

  // Aura glow (crimson sealed while Boss lives, radiant gold once unlocked!)
  const rad = crown.unlocked ? 74 : 44;
  const g = ctx.createRadialGradient(px, cy, 4, px, cy, rad);
  if (crown.unlocked) {
    g.addColorStop(0, 'rgba(255, 224, 128, 0.72)');
    g.addColorStop(0.45, 'rgba(245, 184, 64, 0.25)');
    g.addColorStop(1, 'rgba(245, 184, 64, 0)');
  } else {
    g.addColorStop(0, 'rgba(235, 86, 68, 0.42)');
    g.addColorStop(1, 'rgba(235, 86, 68, 0)');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(px, cy, rad, 0, Math.PI * 2);
  ctx.fill();

  // Golden Imperial Crown silhouette
  ctx.save();
  ctx.translate(px, cy);
  ctx.fillStyle = '#f5c24b';
  ctx.strokeStyle = '#fff5cc';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16, 10);
  ctx.lineTo(-18, -8);
  ctx.lineTo(-7, 2);
  ctx.lineTo(0, -14);
  ctx.lineTo(7, 2);
  ctx.lineTo(18, -8);
  ctx.lineTo(16, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Royal ruby & sapphire jewels
  ctx.fillStyle = '#e04238';
  ctx.beginPath();
  ctx.arc(0, 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6ec8f5';
  ctx.beginPath();
  ctx.arc(-9, 5, 2, 0, Math.PI * 2);
  ctx.arc(9, 5, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Protective faint seal ring while Samurai Captain still guards it
  if (!crown.unlocked) {
    ctx.strokeStyle = 'rgba(235, 92, 68, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, cy, 26 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe29a';
    ctx.fillText('CLAIM CROWN', px, cy - 30);
  }

  ctx.restore();
}

// Finalized moonlit canyon river directly beneath the Palace Cliff Roof
export function drawRiver(
  ctx: CanvasRenderingContext2D,
  river: RiverZone,
  time: number,
  hasCrown: boolean,
  splashTime = 0,
  materials: SurfaceMaterials2D | null = null
): void {
  const { startX, endX, waterY } = river;
  const w = endX - startX;

  ctx.save();

  // Distant misty canyon bank & silhouetted pines/boulders across the river
  ctx.fillStyle = '#070f1a';
  ctx.beginPath();
  ctx.moveTo(startX + 420, waterY + 6);
  ctx.quadraticCurveTo(startX + 580, waterY - 82, startX + 740, waterY - 48);
  ctx.quadraticCurveTo(startX + 920, waterY - 115, endX, waterY - 62);
  ctx.lineTo(endX, waterY + 10);
  ctx.closePath();
  ctx.fill();

  // Distant cliffside pines along far shore
  ctx.fillStyle = '#050b14';
  for (let i = 0; i < 8; i++) {
    const tx = startX + 520 + i * 74;
    const ty = waterY - 26 - (i % 3) * 18;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 42);
    ctx.lineTo(tx - 16, ty);
    ctx.lineTo(tx + 16, ty);
    ctx.closePath();
    ctx.fill();
  }

  // Towering wet stratified basalt Palace Cliff Wall with cascading moonlit waterfall pouring into the river
  ctx.fillStyle = materials?.basaltRock ?? '#0b121d';
  ctx.fillRect(startX - 28, waterY - 210, 48, 224);
  const cliffGrad = ctx.createLinearGradient(startX - 28, waterY - 220, startX + 42, waterY + 12);
  cliffGrad.addColorStop(0, 'rgba(18, 28, 44, 0.35)');
  cliffGrad.addColorStop(0.55, 'rgba(10, 16, 26, 0.42)');
  cliffGrad.addColorStop(1, 'rgba(5, 10, 18, 0.72)');
  ctx.fillStyle = cliffGrad;
  ctx.fillRect(startX - 28, waterY - 210, 48, 224);

  // Shimmering waterfall ribbon spilling off the lower palace cliff ledge
  const wfX = startX + 8;
  const wfW = 24;
  const wfGrad = ctx.createLinearGradient(wfX, waterY - 170, wfX, waterY + 4);
  wfGrad.addColorStop(0, 'rgba(182, 222, 250, 0.08)');
  wfGrad.addColorStop(0.25, 'rgba(182, 226, 255, 0.32)');
  wfGrad.addColorStop(0.85, 'rgba(218, 242, 255, 0.56)');
  wfGrad.addColorStop(1, 'rgba(240, 250, 255, 0.85)');
  ctx.fillStyle = wfGrad;
  ctx.fillRect(wfX, waterY - 170, wfW, 174);

  // Animated vertical waterfall streaks
  ctx.strokeStyle = 'rgba(232, 246, 255, 0.45)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const sx = wfX + 3 + i * 3.8;
    const off = ((time * 185 + i * 37) % 170);
    const len = 18 + (i % 3) * 14;
    ctx.beginPath();
    ctx.moveTo(sx, waterY - 170 + off);
    ctx.lineTo(sx, Math.min(waterY, waterY - 170 + off + len));
    ctx.stroke();
  }

  // Waterfall plunge foam mist cloud at cliff base
  const mistGrad = ctx.createRadialGradient(wfX + wfW * 0.5, waterY, 4, wfX + wfW * 0.5, waterY, 72);
  mistGrad.addColorStop(0, 'rgba(220, 242, 255, 0.52)');
  mistGrad.addColorStop(0.5, 'rgba(130, 186, 228, 0.2)');
  mistGrad.addColorStop(1, 'rgba(130, 186, 228, 0)');
  ctx.fillStyle = mistGrad;
  ctx.beginPath();
  ctx.arc(wfX + wfW * 0.5, waterY, 72, Math.PI, Math.PI * 2);
  ctx.fill();

  // Deep dark indigo-emerald canyon river water
  const wg = ctx.createLinearGradient(0, waterY, 0, waterY + 340);
  wg.addColorStop(0, '#18425e');
  wg.addColorStop(0.14, '#0f2b42');
  wg.addColorStop(0.48, '#081827');
  wg.addColorStop(1, '#03070d');
  ctx.fillStyle = wg;
  ctx.fillRect(startX, waterY, w, 360);

  // Shimmering vertical moonlight reflection column on the river surface
  const moonColX = startX + 275;
  const moonColGrad = ctx.createLinearGradient(moonColX, waterY, moonColX, waterY + 145);
  moonColGrad.addColorStop(0, 'rgba(224, 242, 255, 0.44)');
  moonColGrad.addColorStop(0.45, 'rgba(176, 214, 246, 0.16)');
  moonColGrad.addColorStop(1, 'rgba(176, 214, 246, 0)');
  ctx.fillStyle = moonColGrad;
  for (let row = 0; row < 12; row++) {
    const ry = waterY + 4 + row * 11;
    const wobble = (fbm1D(time * 1.9 + row * 1.3, 2) - 0.5) * 28;
    const rw = 108 - row * 4.5 + fbm1D(time * 2.5 + row * 0.9, 2) * 34;
    ctx.globalAlpha = 0.52 - row * 0.035;
    ctx.fillRect(moonColX - rw * 0.5 + wobble, ry, rw, 5);
  }
  ctx.globalAlpha = 1;

  // Warm palace lantern glow reflected lightly near the cliff bank
  const lantRef = ctx.createRadialGradient(startX + 46, waterY + 16, 4, startX + 46, waterY + 16, 90);
  lantRef.addColorStop(0, 'rgba(244, 174, 86, 0.24)');
  lantRef.addColorStop(1, 'rgba(244, 174, 86, 0)');
  ctx.fillStyle = lantRef;
  ctx.fillRect(startX, waterY, 150, 110);

  // Foreground dark wet river boulders jutting along shore edge
  ctx.fillStyle = '#09111c';
  ctx.beginPath();
  ctx.moveTo(startX + 18, waterY + 14);
  ctx.quadraticCurveTo(startX + 52, waterY - 14, startX + 86, waterY + 14);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(startX + 390, waterY + 16);
  ctx.quadraticCurveTo(startX + 432, waterY - 12, startX + 478, waterY + 16);
  ctx.closePath();
  ctx.fill();

  // Flowing whitewater rapids & moonlight ripple ribbons
  ctx.strokeStyle = 'rgba(208, 236, 255, 0.48)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 28; i++) {
    const flow = (time * (28 + (i % 4) * 14) + i * 54) % (w - 40);
    const rx = startX + 18 + flow;
    const ry = waterY + 6 + (i % 6) * 14;
    const rw = 16 + fbm1D(time * 2.1 + i * 1.7, 2) * 38;
    ctx.globalAlpha = 0.16 + (1 - (i % 6) / 6) * 0.46;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + rw, ry);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Crisp rolling foaming waterline crest
  ctx.strokeStyle = 'rgba(218, 242, 255, 0.8)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(startX, waterY);
  for (let x = startX; x <= endX; x += 22) {
    const wave = (fbm1D(time * 2.8 + x * 0.025, 2) - 0.5) * 8;
    ctx.lineTo(x, waterY + wave);
  }
  ctx.stroke();

  // Subtle surface mist hovering above the moonlit river
  const fogGrad = ctx.createLinearGradient(0, waterY - 48, 0, waterY + 12);
  fogGrad.addColorStop(0, 'rgba(130, 174, 214, 0)');
  fogGrad.addColorStop(1, 'rgba(164, 206, 240, 0.18)');
  ctx.fillStyle = fogGrad;
  ctx.fillRect(startX, waterY - 48, w, 60);

  // Dramatic river dive splash crown fountain during the Victory ending plunge!
  if (splashTime > 0) {
    const p = Math.min(1, splashTime / 0.9);
    const spX = startX + 145;
    const colH = Math.sin(Math.min(1, p * 1.35) * Math.PI) * 148;
    const spread = 26 + p * 135;

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p * 0.65);
    // Central white foaming geyser plume
    const pg = ctx.createLinearGradient(spX, waterY - colH, spX, waterY);
    pg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    pg.addColorStop(0.55, 'rgba(196, 232, 255, 0.68)');
    pg.addColorStop(1, 'rgba(146, 204, 242, 0.25)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(spX - 18 - p * 16, waterY + 4);
    ctx.quadraticCurveTo(spX - 8, waterY - colH, spX, waterY - colH - 12);
    ctx.quadraticCurveTo(spX + 8, waterY - colH, spX + 18 + p * 16, waterY + 4);
    ctx.closePath();
    ctx.fill();

    // Expanding surface ripple ellipses
    ctx.strokeStyle = '#e5f5ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(spX, waterY + 3, spread, 9 + p * 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(182, 224, 255, 0.6)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(spX, waterY + 5, spread * 1.35, 12 + p * 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Gentle beckoning arrow hint at the palace cliff edge once the Crown is reclaimed!
  if (hasCrown && splashTime <= 0) {
    const pulse = Math.sin(time * 6) * 6;
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe59c';
    ctx.fillText('LEAP TO RIVER ↓', startX + 125, waterY - 220 + pulse);
    ctx.strokeStyle = 'rgba(255, 229, 156, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX + 125, waterY - 208 + pulse);
    ctx.lineTo(startX + 125, waterY - 178 + pulse);
    ctx.moveTo(startX + 117, waterY - 186 + pulse);
    ctx.lineTo(startX + 125, waterY - 178 + pulse);
    ctx.lineTo(startX + 133, waterY - 186 + pulse);
    ctx.stroke();
  }

  ctx.restore();
}

// Draw grappling-hook steel chain, kunai latch, and subtle reachable high-ledge anchor glint
export function drawGrappleVisuals(
  ctx: CanvasRenderingContext2D,
  playerX: number,
  playerY: number,
  facing: 1 | -1,
  anchor: { x: number; y: number } | null,
  active: boolean,
  time: number
): void {
  if (!anchor) return;
  ctx.save();

  if (active) {
    const handX = playerX + facing * 10;
    const handY = playerY - 36;

    // Taut steel grapple cable glow + dark braided core
    ctx.strokeStyle = 'rgba(218, 240, 255, 0.45)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(anchor.x, anchor.y);
    ctx.stroke();

    ctx.strokeStyle = '#dcebfa';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(anchor.x, anchor.y);
    ctx.stroke();

    // Small gleaming hook kunai embedded into ledge
    ctx.fillStyle = '#f5d28f';
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Subtle diegetic diamond glint showing reachable high ledge for Grapple Hook (Q)
    const pulse = 0.72 + Math.sin(time * 6) * 0.25;
    const r = 7 + Math.sin(time * 6) * 1.5;
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#f5d28f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y - r);
    ctx.lineTo(anchor.x + r, anchor.y);
    ctx.lineTo(anchor.x, anchor.y + r);
    ctx.lineTo(anchor.x - r, anchor.y);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#ffeab8';
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffeab8';
    ctx.fillText('Q', anchor.x, anchor.y - r - 5);
  }

  ctx.restore();
}
