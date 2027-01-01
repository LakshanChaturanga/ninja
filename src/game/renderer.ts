import { createSurfaceMaterials2D, type SurfaceMaterials2D } from './materials2d';
import { createFilmGrainCanvas, createMistNoiseCanvas, fbm1D } from './noise';
import {
  SkeletonPoseCache,
  drawArticulatedMartialArtist,
  getTargetPose,
} from './skeleton';
import {
  drawBrokenBridgeSpan,
  drawCrownPedestal,
  drawDebris,
  drawDestructible,
  drawGrappleVisuals,
  drawPalaceBackdrop,
  drawRiver,
  drawWarriorCape,
} from './worldArt';
import type {
  BuildingProp,
  Cable,
  CrownState,
  DebrisPiece,
  DestructibleObject,
  EnemyNinja,
  FloatingCallout,
  GraphicsQuality,
  Ladder,
  OverheadBeam,
  Particle,
  Pickup,
  Platform,
  Player,
  PlayerAction,
  RainDrop,
  RiverZone,
  SamuraiBoss,
  ScarfNode,
  Shuriken,
  SlashArc,
  VaultObstacle,
} from './types';

export interface RenderScene {
  width: number;
  height: number;
  time: number;
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  zoom: number;
  quality: GraphicsQuality;
  platforms: Platform[];
  ladders: Ladder[];
  vaults: VaultObstacle[];
  beams: OverheadBeam[];
  pickups: Pickup[];
  cables: Cable[];
  player: Player;
  enemies: EnemyNinja[];
  shurikens: Shuriken[];
  slashes: SlashArc[];
  particles: Particle[];
  callouts: FloatingCallout[];
  rain: RainDrop[];
  destructibles: DestructibleObject[];
  debris: DebrisPiece[];
  crown: CrownState;
  gorgeRiver: RiverZone;
  river: RiverZone;
  boss: SamuraiBoss | null;
  arenaLeft: number;
  arenaRight: number;
  arenaFloorY: number;
  nearLadderId: number | null;
  grappleAnchor: { x: number; y: number } | null;
  grappleActive: boolean;
  riverSplashTime: number;
  speedRatio: number;
  flashAlpha: number;
  showSkeleton: boolean;
  camYaw: number;
  camPitch: number;
  lockTargetPos: { x: number; y: number; z: number } | null;
}

const FAR_IMG_SRC = '/src/assets/images/city_skyline_far_1798724333632.jpg';
const MID_IMG_SRC = '/src/assets/images/city_midground_rooftops_1798724335760.jpg';

export class GameRenderer {
  private farImg: HTMLImageElement;
  private midImg: HTMLImageElement;
  private farLoaded = false;
  private midLoaded = false;
  private materials: SurfaceMaterials2D | null = null;
  private poseCache = new SkeletonPoseCache();
  private cloudCanvas: HTMLCanvasElement | null = null;
  private mistCanvas: HTMLCanvasElement | null = null;
  private abyssMistCanvas: HTMLCanvasElement | null = null;
  private filmGrainCanvas: HTMLCanvasElement | null = null;

  constructor() {
    this.farImg = new Image();
    this.farImg.referrerPolicy = 'no-referrer';
    this.farImg.onload = () => {
      this.farLoaded = true;
    };
    this.farImg.src = FAR_IMG_SRC;

    this.midImg = new Image();
    this.midImg.referrerPolicy = 'no-referrer';
    this.midImg.onload = () => {
      this.midLoaded = true;
    };
    this.midImg.src = MID_IMG_SRC;
  }

  public render(ctx: CanvasRenderingContext2D, s: RenderScene): void {
    const { width: w, height: h, time, quality } = s;

    if (!this.materials) {
      this.materials = createSurfaceMaterials2D(ctx);
      this.cloudCanvas = createMistNoiseCanvas(280, 128, [118, 144, 186], 7, 3, 2, 1.45);
      this.mistCanvas = createMistNoiseCanvas(280, 128, [64, 92, 134], 29, 4, 2, 1.55);
      this.abyssMistCanvas = createMistNoiseCanvas(256, 96, [24, 38, 62], 53, 3, 2, 1.7);
      this.filmGrainCanvas = createFilmGrainCanvas(160);
    }

    ctx.save();

    // 1. Deep nocturnal indigo twilight sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#070b14');
    skyGrad.addColorStop(0.38, '#0f1728');
    skyGrad.addColorStop(0.75, '#131d30');
    skyGrad.addColorStop(1, '#090e18');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Seamless mirrored parallax far skyline (with hazy full moon)
    this.drawParallaxLayer(ctx, this.farImg, this.farLoaded, w, h, s.camX * 0.055, s.camY * 0.03, 0.9, 1.08, -24);

    // Drifting procedural fBm storm clouds across upper twilight sky
    if (this.cloudCanvas) {
      this.drawVolumetricNoiseBand(
        ctx,
        this.cloudCanvas,
        w,
        h * 0.14,
        h * 0.42,
        s.camX * 0.04 + time * 14,
        quality === 'ultra' ? 0.24 : 0.16
      );
    }

    // Soft atmospheric volumetric moonlight god-rays drifting across storm clouds
    this.drawMoonShafts(ctx, w, h, time, s.camX, quality);

    // 3. Drifting procedural fBm valley mist between far & mid city
    if (this.mistCanvas) {
      this.drawVolumetricNoiseBand(
        ctx,
        this.mistCanvas,
        w,
        h * 0.62,
        h * 0.4,
        s.camX * 0.12 + time * 20,
        quality === 'ultra' ? 0.36 : 0.24
      );
    }

    // 4. Seamless mirrored parallax midground dense rooftops & lanterns
    ctx.save();
    ctx.globalAlpha = 0.62;
    this.drawParallaxLayer(ctx, this.midImg, this.midLoaded, w, h, s.camX * 0.18, s.camY * 0.07, 1.0, 0.92, h * 0.12);
    ctx.restore();

    // Cool atmospheric depth fog over midground so foreground rooftops pop cleanly
    const fogGrad = ctx.createLinearGradient(0, h * 0.22, 0, h);
    fogGrad.addColorStop(0, 'rgba(10, 16, 28, 0.28)');
    fogGrad.addColorStop(0.55, 'rgba(11, 18, 32, 0.42)');
    fogGrad.addColorStop(1, 'rgba(8, 12, 22, 0.88)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, w, h);

    // Back rain layer (before world)
    this.drawRain(ctx, s.rain, 0, 0.55, w, h);

    // 5. WORLD SPACE (camera + shake + subtle dynamic zoom)
    ctx.save();
    ctx.translate(w * 0.5 + s.shakeX, h * 0.5 + s.shakeY);
    ctx.scale(s.zoom, s.zoom);
    ctx.translate(-s.camX - w * 0.5, -s.camY - h * 0.5);

    const viewLeft = s.camX - 180;
    const viewRight = s.camX + w / s.zoom + 180;

    // Overhead sagging cables connecting rooftops & broken bridge
    this.drawCables(ctx, s.cables, viewLeft, viewRight, time);

    // Accurate Multi-Tier Japanese Imperial Palace rising behind the throne courtyard!
    if (viewRight > s.arenaLeft - 420 && viewLeft < s.arenaRight + 420) {
      drawPalaceBackdrop(ctx, s.arenaLeft, s.arenaRight, s.arenaFloorY, time, this.materials);
    }

    // Moonlit river canyon directly beneath the Palace Escape Roof
    if (viewRight > s.river.startX - 180) {
      drawRiver(ctx, s.river, time, s.player.hasCrown, s.riverSplashTime, this.materials);
    }

    // Building & broken-bridge architecture
    for (const p of s.platforms) {
      if (p.x + p.w < viewLeft || p.x > viewRight) continue;
      if (p.isBrokenSpan) {
        drawBrokenBridgeSpan(ctx, p, this.materials);
      } else {
        this.drawPlatform(ctx, p, time, quality);
      }
    }

    // Ladders (mounted cleanly on walls / decks)
    for (const l of s.ladders) {
      if (l.x + 60 < viewLeft || l.x - 60 > viewRight) continue;
      this.drawLadder(ctx, l, l.id === s.nearLadderId || s.player.onLadderId === l.id, time);
    }

    // Vaultable obstacles (AC units / crates / vent boxes)
    for (const v of s.vaults) {
      if (v.x + v.w + 40 < viewLeft || v.x - 40 > viewRight) continue;
      this.drawVaultObstacle(ctx, v);
    }

    // Overhead slide beams (torii beam / scaffold / sign)
    for (const b of s.beams) {
      if (b.x + b.w + 40 < viewLeft || b.x - 40 > viewRight) continue;
      this.drawOverheadBeam(ctx, b);
    }

    // Destructible palace tables, chairs, glass panes, crates & ceramic vases
    for (const obj of s.destructibles) {
      if (obj.broken || obj.x + obj.w + 40 < viewLeft || obj.x - 40 > viewRight) continue;
      drawDestructible(ctx, obj, this.materials);
    }

    // Glowing Golden Imperial Crown on royal pedestal
    if (s.crown.x + 120 > viewLeft && s.crown.x - 120 < viewRight) {
      drawCrownPedestal(ctx, s.crown, time);
    }

    // Pickups (shuriken bundles & vitality charms)
    for (const pk of s.pickups) {
      if (pk.collected || pk.x + 40 < viewLeft || pk.x - 40 > viewRight) continue;
      this.drawPickup(ctx, pk, time);
    }

    // Lantern ambient glow pools & swinging paper lanterns
    for (const p of s.platforms) {
      if (p.x + p.w + 160 < viewLeft || p.x - 160 > viewRight) continue;
      this.drawLanternsAndVents(ctx, p, time, quality);
    }

    // Prune skeletal pose cache to alive characters
    const aliveKeys = new Set<string>(['player']);
    for (const e of s.enemies) {
      if (e.state !== 'dead') aliveKeys.add(`enemy_${e.id}`);
    }
    if (s.boss && !s.boss.defeated) aliveKeys.add('samurai_boss');
    this.poseCache.prune(aliveKeys);

    // Player dash afterimages
    for (const ai of s.player.afterimages) {
      const a = (ai.life / ai.maxLife) * 0.48;
      ctx.save();
      ctx.globalAlpha = a;
      const aiPose = getTargetPose(ai.action, ai.runCycle, false, time);
      drawArticulatedMartialArtist(
        ctx,
        ai.x,
        ai.y,
        ai.facing,
        aiPose,
        'enemy',
        ai.tint,
        null,
        this.materials,
        0,
        false,
        false,
        time
      );
      ctx.restore();
    }

    // Pursuing enemy ninjas
    for (const e of s.enemies) {
      if (e.x + 120 < viewLeft || e.x - 120 > viewRight) continue;
      this.drawEnemy(ctx, e, time, s.showSkeleton);
    }

    // Towering Armored Samurai Boss guarding the Crown
    if (s.boss && !s.boss.defeated && s.boss.x + 140 > viewLeft && s.boss.x - 140 < viewRight) {
      this.drawSamuraiBoss(ctx, s.boss, time, s.showSkeleton);
    }

    // Grapple Hook cable / reachable high-ledge anchor glint
    drawGrappleVisuals(
      ctx,
      s.player.x,
      s.player.y,
      s.player.facing,
      s.grappleAnchor,
      s.grappleActive,
      time
    );

    // Main 25-year-old Shinobi Prince with warrior cape
    this.drawPlayer(ctx, s.player, time, s.showSkeleton);

    // Real physics-simulated wood planks, glass shards & ceramic debris
    drawDebris(ctx, s.debris);

    // Katana slash arcs (incandescent motion-blur ribbons)
    for (const sl of s.slashes) {
      this.drawSlashArc(ctx, sl);
    }

    // Spinning shurikens & streaks
    for (const sh of s.shurikens) {
      this.drawShuriken(ctx, sh);
    }

    // Dynamic sparks, splashes, smoke puffs, embers, rings
    this.drawParticles(ctx, s.particles);

    // Floating combat callouts (PARRY, CLASH, VAULT, etc.)
    this.drawCallouts(ctx, s.callouts);

    // Foreground rain splashes right on roof edges
    this.drawRoofRainRipples(ctx, s.platforms, viewLeft, viewRight, time, quality);

    // Volumetric world-space light cones, Palace shoji rays, Crown pillar & River moonbeams
    this.drawWorldVolumetricLights(ctx, s, viewLeft, viewRight, time, quality);

    ctx.restore(); // END WORLD SPACE

    // 6. Lower chasm abyss mist using seamless procedural fBm noise sheet
    if (this.abyssMistCanvas) {
      this.drawVolumetricNoiseBand(
        ctx,
        this.abyssMistCanvas,
        w,
        h * 0.88,
        h * 0.26,
        s.camX * 0.55 + time * 32,
        0.62
      );
    }

    // 7. Foreground fast diagonal rain streaks
    this.drawRain(ctx, s.rain, 0.55, 1.01, w, h);

    // 7b. Subtle screen-space volumetric rain-scatter haze veil
    this.drawForegroundLightVeil(ctx, w, h, time, s.camX, quality);

    // 8. Speed lines at high parkour momentum
    if (s.speedRatio > 0.35) {
      this.drawSpeedLines(ctx, w, h, s.speedRatio, time);
    }

    // 9. Off-screen pursuer directional alerts
    this.drawPursuerIndicators(ctx, s);

    // 10. Subtle dark cinematic vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4,7,14,0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 11. Subtle animated cinema film-grain noise pass (prevents gradient banding)
    if (this.filmGrainCanvas) {
      this.drawFilmGrain(ctx, w, h, time, quality === 'ultra' ? 0.052 : 0.03);
    }

    // Impact / parry micro flash
    if (s.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(248, 250, 252, ${Math.min(0.28, s.flashAlpha)})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawParallaxLayer(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    loaded: boolean,
    vw: number,
    vh: number,
    scrollX: number,
    scrollY: number,
    alpha: number,
    scaleFactor: number,
    yOffset: number
  ): void {
    if (!loaded || img.naturalWidth === 0) return;

    const aspect = img.naturalWidth / img.naturalHeight;
    const drawH = vh * scaleFactor;
    const drawW = Math.max(drawH * aspect, vw * 1.05);
    const period = drawW * 2; // normal + mirrored for mathematically seamless loop!

    let offset = -(scrollX % period);
    if (offset > 0) offset -= period;

    const y = Math.min(0, Math.max(vh - drawH - 20, yOffset - scrollY));

    ctx.save();
    ctx.globalAlpha = alpha;

    for (let x = offset - period; x < vw + drawW; x += drawW) {
      const tileIndex = Math.round((x - offset) / drawW);
      const flipped = Math.abs(tileIndex) % 2 === 1;
      if (flipped) {
        ctx.save();
        ctx.translate(x + drawW, y);
        ctx.scale(-1, 1);
        ctx.drawImage(img, 0, 0, drawW + 1, drawH);
        ctx.restore();
      } else {
        ctx.drawImage(img, x, y, drawW + 1, drawH);
      }
    }
    ctx.restore();
  }

  private drawMoonShafts(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    camX: number,
    quality: GraphicsQuality
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Subtle atmospheric bloom around the upper-right hazy moon source
    const moonParallax = (camX * 0.018) % (w * 0.45);
    const moonX = w * 0.72 - moonParallax * 0.28;
    const moonY = h * 0.14;
    const moonPulse = 0.85 + fbm1D(time * 0.24, 2) * 0.3;
    const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, Math.max(w, h) * 0.42);
    halo.addColorStop(0, `rgba(216, 232, 255, ${(quality === 'ultra' ? 0.15 : 0.11) * moonPulse})`);
    halo.addColorStop(0.32, `rgba(154, 188, 232, ${(quality === 'ultra' ? 0.075 : 0.05) * moonPulse})`);
    halo.addColorStop(1, 'rgba(110, 148, 204, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h * 0.85);

    // Diagonal crepuscular god-rays fanning down-left through storm clouds
    const rayCount = quality === 'ultra' ? 6 : 4;
    for (let i = 0; i < rayCount; i++) {
      const drift = (fbm1D(time * 0.15 + i * 7.3, 3) - 0.5) * 78;
      const intensity = (0.62 + fbm1D(time * 0.29 + i * 4.1, 2) * 0.65) * (quality === 'ultra' ? 1 : 0.78);
      const t = i / Math.max(1, rayCount - 1);
      const topX = moonX - 180 + t * 300 + drift;
      const topW = i % 2 === 0 ? 44 : 26;
      const spread = 165 + t * 95;
      const botX = topX - (260 + (1 - t) * 190);
      const g = ctx.createLinearGradient(topX, 0, botX, h * 0.96);
      g.addColorStop(0, `rgba(214, 230, 252, ${0.072 * intensity})`);
      g.addColorStop(0.45, `rgba(176, 204, 240, ${0.036 * intensity})`);
      g.addColorStop(1, 'rgba(150, 182, 224, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(topX - topW, -10);
      ctx.lineTo(topX + topW, -10);
      ctx.lineTo(botX + spread * 0.62, h);
      ctx.lineTo(botX - spread * 0.52, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWorldVolumetricLights(
    ctx: CanvasRenderingContext2D,
    s: RenderScene,
    viewLeft: number,
    viewRight: number,
    time: number,
    quality: GraphicsQuality
  ): void {
    const isUltra = quality === 'ultra';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Imperial Palace Throne Hall diagonal shoji volumetric shafts
    if (viewRight > s.arenaLeft - 360 && viewLeft < s.arenaRight + 320) {
      const spanW = s.arenaRight - s.arenaLeft;
      const beamCount = isUltra ? 5 : 3;
      const floorY = s.arenaFloorY;
      for (let i = 0; i < beamCount; i++) {
        const frac = i / (beamCount - 1);
        const srcX = s.arenaLeft + 115 + frac * (spanW - 210);
        const srcY = floorY - 315;
        const flicker = 0.78 + fbm1D(time * 0.95 + i * 3.7, 2) * 0.36;
        const topW = isUltra ? 36 : 42;
        const botW = isUltra ? 92 : 104;
        const shiftX = -118;

        const pg = ctx.createLinearGradient(srcX, srcY, srcX + shiftX, floorY + 12);
        pg.addColorStop(0, `rgba(255, 206, 118, ${(isUltra ? 0.14 : 0.1) * flicker})`);
        pg.addColorStop(0.5, `rgba(244, 174, 82, ${(isUltra ? 0.068 : 0.048) * flicker})`);
        pg.addColorStop(0.92, `rgba(235, 152, 64, ${(isUltra ? 0.032 : 0.02) * flicker})`);
        pg.addColorStop(1, 'rgba(235, 152, 64, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(srcX - topW * 0.5, srcY);
        ctx.lineTo(srcX + topW * 0.5, srcY);
        ctx.lineTo(srcX + shiftX + botW * 0.55, floorY + 8);
        ctx.lineTo(srcX + shiftX - botW * 0.45, floorY + 8);
        ctx.closePath();
        ctx.fill();

        // Soft warm pool bounce where volumetric shaft kisses the palace floor
        const gx = srcX + shiftX + 4;
        const pool = ctx.createRadialGradient(gx, floorY - 2, 4, gx, floorY - 2, botW * 0.72);
        pool.addColorStop(0, `rgba(255, 198, 108, ${(isUltra ? 0.12 : 0.08) * flicker})`);
        pool.addColorStop(1, 'rgba(255, 176, 78, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(gx, floorY - 2, botW * 0.72, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Imperial Crown volumetric heaven-beam pillar (crimson seal -> golden pillar when unlocked)
    if (!s.crown.claimed && s.crown.x + 220 > viewLeft && s.crown.x - 220 < viewRight) {
      const cx = s.crown.x;
      const cy = s.crown.y - 12;
      const pulse = 0.85 + Math.sin(time * 2.8) * 0.15 + fbm1D(time * 1.4, 2) * 0.18;
      const unlocked = s.crown.unlocked;
      const beamH = unlocked ? 540 : 320;
      const baseW = unlocked ? 128 : 66;
      const topW = unlocked ? 48 : 26;

      const cg = ctx.createLinearGradient(cx, cy + 24, cx, cy - beamH);
      if (unlocked) {
        cg.addColorStop(0, `rgba(255, 232, 146, ${0.34 * pulse})`);
        cg.addColorStop(0.28, `rgba(252, 198, 86, ${0.18 * pulse})`);
        cg.addColorStop(0.7, `rgba(245, 176, 72, ${0.068 * pulse})`);
        cg.addColorStop(1, 'rgba(245, 176, 72, 0)');
      } else {
        cg.addColorStop(0, `rgba(235, 92, 68, ${0.2 * pulse})`);
        cg.addColorStop(0.42, `rgba(218, 72, 54, ${0.075 * pulse})`);
        cg.addColorStop(1, 'rgba(218, 72, 54, 0)');
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(cx - baseW * 0.5, cy + 26);
      ctx.lineTo(cx + baseW * 0.5, cy + 26);
      ctx.lineTo(cx + topW * 0.5, cy - beamH);
      ctx.lineTo(cx - topW * 0.5, cy - beamH);
      ctx.closePath();
      ctx.fill();

      // Tight intense inner core filament shaft for unlocked crown
      if (unlocked) {
        const innerG = ctx.createLinearGradient(cx, cy + 16, cx, cy - beamH * 0.78);
        innerG.addColorStop(0, `rgba(255, 248, 214, ${0.32 * pulse})`);
        innerG.addColorStop(0.4, `rgba(255, 218, 126, ${0.12 * pulse})`);
        innerG.addColorStop(1, 'rgba(255, 218, 126, 0)');
        ctx.fillStyle = innerG;
        ctx.beginPath();
        ctx.moveTo(cx - 26, cy + 16);
        ctx.lineTo(cx + 26, cy + 16);
        ctx.lineTo(cx + 9, cy - beamH * 0.78);
        ctx.lineTo(cx - 9, cy - beamH * 0.78);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. Waterfall plunge & moonlit canyon river ethereal silver-cyan beams
    if (viewRight > s.river.startX - 180) {
      const { startX, waterY } = s.river;
      const riverBeams = isUltra
        ? [
            { targetX: startX + 26, topOffX: 115, w: 94, a: 0.115 },
            { targetX: startX + 275, topOffX: 165, w: 170, a: 0.15 },
          ]
        : [{ targetX: startX + 275, topOffX: 165, w: 160, a: 0.11 }];

      for (let i = 0; i < riverBeams.length; i++) {
        const rb = riverBeams[i];
        const shimmer = 0.8 + fbm1D(time * 0.42 + i * 5.2, 2) * 0.35;
        const rg = ctx.createLinearGradient(rb.targetX + rb.topOffX, waterY - 520, rb.targetX, waterY + 24);
        rg.addColorStop(0, 'rgba(196, 228, 255, 0)');
        rg.addColorStop(0.28, `rgba(182, 222, 255, ${rb.a * 0.65 * shimmer})`);
        rg.addColorStop(0.84, `rgba(212, 240, 255, ${rb.a * shimmer})`);
        rg.addColorStop(1, 'rgba(212, 240, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(rb.targetX + rb.topOffX - rb.w * 0.24, waterY - 520);
        ctx.lineTo(rb.targetX + rb.topOffX + rb.w * 0.24, waterY - 520);
        ctx.lineTo(rb.targetX + rb.w * 0.58, waterY + 18);
        ctx.lineTo(rb.targetX - rb.w * 0.58, waterY + 18);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 4. Hanging Lantern volumetric rain cones & lit window misty spill beams
    let windowBeamsDrawn = 0;
    const maxWindowBeams = isUltra ? 18 : 8;
    for (const p of s.platforms) {
      if (p.x + p.w + 180 < viewLeft || p.x - 180 > viewRight) continue;

      // Lantern rain cones synced to the exact fBm sway & flame flicker
      for (const l of p.lanterns) {
        const sway = (fbm1D(time * 1.15 + l.phase * 4.3, 3) - 0.5) * 0.42;
        const lx = l.x + Math.sin(sway) * l.ropeLen;
        const ly = l.y + Math.cos(sway) * l.ropeLen;
        const flicker = 0.8 + fbm1D(time * 5.2 + l.phase * 7.1, 3) * 0.34;
        const coneH = l.size * (isUltra ? 13.5 : 10.5);
        const coneW = l.size * 7.2;
        const swaySpread = -Math.sin(sway) * 42 - 12;

        const lg = ctx.createLinearGradient(lx, ly, lx + swaySpread, ly + coneH);
        if (l.color === 'vermilion') {
          lg.addColorStop(0, `rgba(248, 108, 72, ${(isUltra ? 0.24 : 0.17) * flicker})`);
          lg.addColorStop(0.42, `rgba(224, 78, 48, ${(isUltra ? 0.095 : 0.065) * flicker})`);
          lg.addColorStop(1, 'rgba(224, 78, 48, 0)');
        } else {
          lg.addColorStop(0, `rgba(255, 206, 108, ${(isUltra ? 0.23 : 0.16) * flicker})`);
          lg.addColorStop(0.42, `rgba(242, 166, 62, ${(isUltra ? 0.09 : 0.06) * flicker})`);
          lg.addColorStop(1, 'rgba(242, 166, 62, 0)');
        }
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(lx - l.size * 0.55, ly + l.size * 0.3);
        ctx.lineTo(lx + l.size * 0.55, ly + l.size * 0.3);
        ctx.lineTo(lx + swaySpread + coneW * 0.5, ly + coneH);
        ctx.lineTo(lx + swaySpread - coneW * 0.5, ly + coneH);
        ctx.closePath();
        ctx.fill();
      }

      // Soft angled spill beams streaming from the brightest building windows
      if (!p.isBrokenSpan && windowBeamsDrawn < maxWindowBeams) {
        for (const win of p.windows) {
          if (windowBeamsDrawn >= maxWindowBeams) break;
          if (win.lit < 0.56) continue;
          const wx = p.x + win.rx;
          const wy = p.y + win.ry;
          if (wx + win.w < viewLeft || wx > viewRight) continue;
          windowBeamsDrawn++;

          const spillLen = win.h * 2.55;
          const wg = ctx.createLinearGradient(wx + win.w * 0.5, wy + win.h * 0.3, wx - 28, wy + spillLen);
          if (win.hue === 'vermilion') {
            wg.addColorStop(0, `rgba(235, 92, 58, ${win.lit * 0.095})`);
            wg.addColorStop(1, 'rgba(235, 92, 58, 0)');
          } else {
            wg.addColorStop(0, `rgba(248, 186, 88, ${win.lit * 0.09})`);
            wg.addColorStop(1, 'rgba(248, 186, 88, 0)');
          }
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.moveTo(wx, wy + win.h * 0.15);
          ctx.lineTo(wx + win.w, wy + win.h * 0.15);
          ctx.lineTo(wx + win.w - 18, wy + spillLen);
          ctx.lineTo(wx - 42, wy + spillLen);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // 5. Grapple anchor ethereal cyan atmospheric flare
    if (s.grappleAnchor) {
      const { x: ax, y: ay } = s.grappleAnchor;
      const gp = 0.78 + Math.sin(time * 6.5) * 0.22;
      const ag = ctx.createRadialGradient(ax, ay, 2, ax, ay, 54);
      ag.addColorStop(0, `rgba(176, 232, 255, ${0.28 * gp})`);
      ag.addColorStop(0.5, `rgba(110, 194, 240, ${0.1 * gp})`);
      ag.addColorStop(1, 'rgba(110, 194, 240, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(ax, ay, 54, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawForegroundLightVeil(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    camX: number,
    quality: GraphicsQuality
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const count = quality === 'ultra' ? 3 : 2;
    const shift = ((camX * 0.14) % (w * 0.9));
    for (let i = 0; i < count; i++) {
      const sway = (fbm1D(time * 0.18 + i * 6.4, 2) - 0.5) * 65;
      const bx = ((w * (0.28 + i * 0.36) - shift + w * 2) % (w * 1.45)) - w * 0.15 + sway;
      const pulse = 0.75 + fbm1D(time * 0.35 + i * 3.1, 2) * 0.4;
      const alpha = (quality === 'ultra' ? 0.044 : 0.028) * pulse;
      const vg = ctx.createLinearGradient(bx, 0, bx - 260, h);
      vg.addColorStop(0, `rgba(198, 224, 252, ${alpha})`);
      vg.addColorStop(0.45, `rgba(174, 206, 240, ${alpha * 0.58})`);
      vg.addColorStop(1, 'rgba(150, 186, 228, 0)');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(bx - 52, -10);
      ctx.lineTo(bx + 68, -10);
      ctx.lineTo(bx - 190, h + 10);
      ctx.lineTo(bx - 365, h + 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawVolumetricNoiseBand(
    ctx: CanvasRenderingContext2D,
    noiseCanvas: HTMLCanvasElement,
    vw: number,
    centerY: number,
    bandH: number,
    scrollX: number,
    alpha: number
  ): void {
    const tileW = bandH * (noiseCanvas.width / noiseCanvas.height) * 1.4;
    let offset = -(scrollX % tileW);
    if (offset > 0) offset -= tileW;
    const topY = centerY - bandH * 0.5;

    ctx.save();
    ctx.globalAlpha = alpha;
    for (let x = offset - tileW; x < vw + tileW; x += tileW) {
      ctx.drawImage(noiseCanvas, x, topY, tileW + 1, bandH);
    }
    ctx.restore();
  }

  private drawFilmGrain(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    time: number,
    alpha: number
  ): void {
    const tile = this.filmGrainCanvas;
    if (!tile) return;
    const sz = tile.width;
    // Step grain subtly at ~24fps so it feels authentically photographic
    const frame = Math.floor(time * 24);
    const ox = -Math.floor(((frame * 73) % sz + sz) % sz);
    const oy = -Math.floor(((frame * 137) % sz + sz) % sz);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'soft-light';
    for (let y = oy; y < vh; y += sz) {
      for (let x = ox; x < vw; x += sz) {
        ctx.drawImage(tile, x, y);
      }
    }
    ctx.restore();
  }

  private drawCables(ctx: CanvasRenderingContext2D, cables: Cable[], left: number, right: number, time: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(18, 25, 38, 0.9)';
    ctx.lineWidth = 1.6;
    for (const c of cables) {
      if (Math.max(c.x1, c.x2) < left || Math.min(c.x1, c.x2) > right) continue;
      const sway = (fbm1D(time * 0.9 + c.x1 * 0.015, 3) - 0.5) * 10;
      const mx = (c.x1 + c.x2) * 0.5;
      const my = (c.y1 + c.y2) * 0.5 + c.sag + sway;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.quadraticCurveTo(mx, my, c.x2, c.y2);
      ctx.stroke();

      // Subtle moonlit edge sheen on cables
      ctx.strokeStyle = 'rgba(148, 178, 214, 0.22)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(18, 25, 38, 0.9)';
      ctx.lineWidth = 1.6;
    }
    ctx.restore();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, p: Platform, time: number, quality: GraphicsQuality): void {
    // Draw rooftop props behind the lip first
    for (const prop of p.props) {
      this.drawProp(ctx, p, prop, time);
    }

    if (p.isOneWay) {
      // Elevated timber/steel balcony deck with support brackets
      ctx.fillStyle = p.style === 'timber_deck' ? '#1c181a' : '#16202e';
      ctx.fillRect(p.x, p.y, p.w, 16);

      // Diagonal underside braces
      ctx.strokeStyle = '#0e131c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + 12, p.y + 16);
      ctx.lineTo(p.x + 34, p.y + 38);
      ctx.moveTo(p.x + p.w - 12, p.y + 16);
      ctx.lineTo(p.x + p.w - 34, p.y + 38);
      ctx.stroke();

      // Timber slats or brushed steel edge
      ctx.fillStyle =
        p.style === 'timber_deck'
          ? (this.materials?.wood ?? '#2c2222')
          : (this.materials?.brushedSteel ?? '#243247');
      ctx.fillRect(p.x - 4, p.y, p.w + 8, 8);

      // Wet moonlit top rim highlight for unmistakable gameplay clarity
      ctx.fillStyle = '#a8c6e6';
      ctx.fillRect(p.x - 4, p.y, p.w + 8, 2);
      return;
    }

    // Main building body filled with rich procedural surface material
    const bodyPattern =
      p.style === 'slate_pagoda'
        ? this.materials?.slateTile
        : p.style === 'industrial'
          ? this.materials?.industrial
          : p.style === 'bridge_stone' || p.style === 'palace_stone' || p.style === 'palace_floor'
            ? this.materials?.ashlarStone
            : p.style === 'timber_deck'
              ? this.materials?.wood
              : this.materials?.concrete;

    if (bodyPattern) {
      ctx.fillStyle = bodyPattern;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }

    // Vertical atmospheric depth shading overlay over the surface texture
    const bGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + 420);
    if (p.style === 'slate_pagoda') {
      bGrad.addColorStop(0, 'rgba(18, 26, 40, 0.25)');
      bGrad.addColorStop(0.55, 'rgba(10, 14, 24, 0.58)');
      bGrad.addColorStop(1, 'rgba(6, 9, 16, 0.92)');
    } else if (p.style === 'industrial') {
      bGrad.addColorStop(0, 'rgba(20, 30, 44, 0.2)');
      bGrad.addColorStop(0.55, 'rgba(11, 17, 26, 0.58)');
      bGrad.addColorStop(1, 'rgba(6, 9, 16, 0.92)');
    } else {
      bGrad.addColorStop(0, 'rgba(18, 26, 40, 0.2)');
      bGrad.addColorStop(0.55, 'rgba(10, 14, 24, 0.56)');
      bGrad.addColorStop(1, 'rgba(6, 9, 16, 0.92)');
    }
    ctx.fillStyle = bGrad;
    ctx.fillRect(p.x, p.y, p.w, p.h);

    // Horizontal structural cornice bands with top catchlight bevel
    ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
    ctx.fillRect(p.x, p.y + 16, p.w, 6);
    ctx.fillRect(p.x, p.y + 92, p.w, 5);
    ctx.fillRect(p.x, p.y + 216, p.w, 5);
    ctx.fillStyle = 'rgba(166, 198, 232, 0.14)';
    ctx.fillRect(p.x, p.y + 91, p.w, 1.2);
    ctx.fillRect(p.x, p.y + 215, p.w, 1.2);

    // Windows with warm tungsten interior illumination
    for (const win of p.windows) {
      const wx = p.x + win.rx;
      const wy = p.y + win.ry;
      if (win.lit > 0.02) {
        if (quality === 'ultra' && win.lit > 0.45) {
          const glowColor =
            win.hue === 'vermilion'
              ? `rgba(220, 82, 54, ${win.lit * 0.22})`
              : `rgba(245, 166, 62, ${win.lit * 0.19})`;
          const g = ctx.createRadialGradient(
            wx + win.w * 0.5,
            wy + win.h * 0.5,
            2,
            wx + win.w * 0.5,
            wy + win.h * 0.5,
            win.w * 1.45
          );
          g.addColorStop(0, glowColor);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(wx - 22, wy - 22, win.w + 44, win.h + 44);
        }

        ctx.fillStyle =
          win.hue === 'vermilion'
            ? `rgba(225, 86, 52, ${win.lit * 0.78})`
            : win.hue === 'amber'
              ? `rgba(244, 174, 72, ${win.lit * 0.78})`
              : `rgba(240, 212, 152, ${win.lit * 0.65})`;
        ctx.fillRect(wx, wy, win.w, win.h);
      } else {
        ctx.fillStyle = 'rgba(20, 30, 46, 0.72)';
        ctx.fillRect(wx, wy, win.w, win.h);
      }

      // Window mullions (shoji / apartment crossbars)
      ctx.strokeStyle = '#0c111b';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(wx, wy, win.w, win.h);
      ctx.beginPath();
      ctx.moveTo(wx + win.w * 0.5, wy);
      ctx.lineTo(wx + win.w * 0.5, wy + win.h);
      if (p.style === 'slate_pagoda') {
        ctx.moveTo(wx, wy + win.h * 0.5);
        ctx.lineTo(wx + win.w, wy + win.h * 0.5);
      }
      ctx.stroke();
    }

    // Left / right building rim light
    ctx.fillStyle = 'rgba(154, 184, 216, 0.2)';
    ctx.fillRect(p.x, p.y, 2.2, 420);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
    ctx.fillRect(p.x + p.w - 3, p.y, 3, 420);

    // Traditional curved kawara roof eaves vs modern concrete parapet
    if (p.hasEaves) {
      // Swept curved eaves on left and right corners
      ctx.fillStyle = '#1f293b';
      ctx.beginPath();
      ctx.moveTo(p.x - 16, p.y + 4);
      ctx.quadraticCurveTo(p.x - 4, p.y + 12, p.x + 12, p.y + 12);
      ctx.lineTo(p.x + p.w - 12, p.y + 12);
      ctx.quadraticCurveTo(p.x + p.w + 4, p.y + 12, p.x + p.w + 16, p.y + 4);
      ctx.lineTo(p.x + p.w + 12, p.y - 2);
      ctx.lineTo(p.x - 12, p.y - 2);
      ctx.closePath();
      ctx.fill();

      // Tile ridge scallops
      ctx.fillStyle = '#2d3b52';
      for (let tx = p.x - 6; tx < p.x + p.w + 6; tx += 18) {
        ctx.fillRect(tx, p.y, 12, 6);
      }

      // Vermilion fascia trim under the eaves
      ctx.fillStyle = '#7e2a24';
      ctx.fillRect(p.x + 2, p.y + 12, p.w - 4, 4);
    } else {
      ctx.fillStyle = '#222d3f';
      ctx.fillRect(p.x - 4, p.y, p.w + 8, 14);
      ctx.fillStyle = '#141c29';
      ctx.fillRect(p.x - 4, p.y + 14, p.w + 8, 5);
    }

    // Crisp moonlit specular edge highlight across walkable rooftop surface
    const rimGrad = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y);
    rimGrad.addColorStop(0, 'rgba(196, 220, 246, 0.88)');
    rimGrad.addColorStop(0.15, 'rgba(148, 178, 214, 0.62)');
    rimGrad.addColorStop(0.85, 'rgba(148, 178, 214, 0.58)');
    rimGrad.addColorStop(1, 'rgba(196, 220, 246, 0.85)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(p.x - (p.hasEaves ? 10 : 3), p.y - (p.hasEaves ? 1.5 : 0), p.w + (p.hasEaves ? 20 : 6), 2.5);

    // Reflective rooftop puddles (subtle moonlight shimmer + lantern warmth)
    for (const pud of p.puddles) {
      const px = p.x + pud.rx;
      const shimmer = 0.55 + Math.sin(time * 5 + px * 0.05) * 0.15;
      const pg = ctx.createLinearGradient(px, p.y, px + pud.w, p.y);
      pg.addColorStop(0, 'rgba(140, 182, 228, 0)');
      pg.addColorStop(0.3, `rgba(176, 210, 245, ${0.42 * shimmer})`);
      pg.addColorStop(0.7, `rgba(240, 178, 108, ${0.32 * shimmer})`);
      pg.addColorStop(1, 'rgba(140, 182, 228, 0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px, p.y - 0.5, pud.w, 3);
    }
  }

  private drawProp(ctx: CanvasRenderingContext2D, p: Platform, prop: BuildingProp, time: number): void {
    const px = p.x + prop.rx;
    const py = p.y;

    ctx.save();
    if (prop.kind === 'water_tank') {
      // Legs
      ctx.strokeStyle = '#182130';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(px + 8, py);
      ctx.lineTo(px + 14, py - 28);
      ctx.moveTo(px + prop.w - 8, py);
      ctx.lineTo(px + prop.w - 14, py - 28);
      ctx.moveTo(px + prop.w * 0.5, py);
      ctx.lineTo(px + prop.w * 0.5, py - 28);
      ctx.stroke();
      // Cylindrical tank
      const tg = ctx.createLinearGradient(px, py - prop.h, px + prop.w, py - prop.h);
      tg.addColorStop(0, '#2a384c');
      tg.addColorStop(0.45, '#192332');
      tg.addColorStop(1, '#0f1621');
      ctx.fillStyle = tg;
      ctx.fillRect(px + 6, py - prop.h + 14, prop.w - 12, prop.h - 40);
      // Conical roof
      ctx.beginPath();
      ctx.moveTo(px + 2, py - prop.h + 14);
      ctx.lineTo(px + prop.w * 0.5, py - prop.h);
      ctx.lineTo(px + prop.w - 2, py - prop.h + 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(170, 200, 232, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 6, py - prop.h + 14);
      ctx.lineTo(px + 6, py - 26);
      ctx.stroke();
    } else if (prop.kind === 'antenna') {
      const cx = px;
      ctx.strokeStyle = '#1f2b3d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, py);
      ctx.lineTo(cx, py - prop.h);
      ctx.lineTo(cx + 10, py);
      ctx.moveTo(cx - 7, py - prop.h * 0.3);
      ctx.lineTo(cx + 7, py - prop.h * 0.3);
      ctx.moveTo(cx - 4, py - prop.h * 0.62);
      ctx.lineTo(cx + 4, py - prop.h * 0.62);
      ctx.stroke();
      // Soft aviation warning beacon
      const blink = Math.sin(time * 2.8 + prop.phase) > 0.35 ? 1 : 0.25;
      ctx.fillStyle = `rgba(235, 76, 52, ${blink})`;
      ctx.beginPath();
      ctx.arc(cx, py - prop.h, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (blink > 0.6) {
        const bg = ctx.createRadialGradient(cx, py - prop.h, 1, cx, py - prop.h, 18);
        bg.addColorStop(0, 'rgba(235, 76, 52, 0.45)');
        bg.addColorStop(1, 'rgba(235, 76, 52, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, py - prop.h, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (prop.kind === 'torii') {
      // Iconic vermilion rooftop shrine gate in atmospheric silhouette
      const x1 = px + 18;
      const x2 = px + prop.w - 18;
      const top = py - prop.h;
      ctx.fillStyle = '#5c1e1a';
      ctx.fillRect(x1, top + 20, 11, prop.h - 20);
      ctx.fillRect(x2 - 11, top + 20, 11, prop.h - 20);
      // Lower tie beam (nuki)
      ctx.fillRect(px + 6, top + 40, prop.w - 12, 9);
      // Curved upper lintel (kasagi)
      ctx.fillStyle = '#7b2822';
      ctx.beginPath();
      ctx.moveTo(px - 10, top + 10);
      ctx.quadraticCurveTo(px + prop.w * 0.5, top + 20, px + prop.w + 10, top + 10);
      ctx.lineTo(px + prop.w + 6, top + 24);
      ctx.quadraticCurveTo(px + prop.w * 0.5, top + 30, px - 6, top + 24);
      ctx.closePath();
      ctx.fill();
      // Dark stone cap
      ctx.fillStyle = '#141b26';
      ctx.beginPath();
      ctx.moveTo(px - 12, top + 7);
      ctx.quadraticCurveTo(px + prop.w * 0.5, top + 17, px + prop.w + 12, top + 7);
      ctx.lineTo(px + prop.w + 10, top + 12);
      ctx.quadraticCurveTo(px + prop.w * 0.5, top + 21, px - 10, top + 12);
      ctx.closePath();
      ctx.fill();
      // Moonlit highlight on upper arch
      ctx.strokeStyle = 'rgba(202, 222, 242, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px - 10, top + 8);
      ctx.quadraticCurveTo(px + prop.w * 0.5, top + 18, px + prop.w + 10, top + 8);
      ctx.stroke();
    } else if (prop.kind === 'banner') {
      ctx.strokeStyle = '#2c2220';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - prop.h);
      ctx.moveTo(px, py - prop.h + 4);
      ctx.lineTo(px + 22, py - prop.h + 4);
      ctx.stroke();
      const wave = (fbm1D(time * 2.4 + prop.phase * 3, 3) - 0.5) * 14;
      ctx.fillStyle = 'rgba(138, 38, 36, 0.85)';
      ctx.beginPath();
      ctx.moveTo(px + 2, py - prop.h + 6);
      ctx.lineTo(px + 20, py - prop.h + 6);
      ctx.quadraticCurveTo(px + 22 + wave, py - prop.h + 26, px + 14 + wave * 1.35, py - prop.h + 46);
      ctx.lineTo(px + 2 + wave * 0.75, py - prop.h + 42);
      ctx.closePath();
      ctx.fill();
    } else if (prop.kind === 'shrine_post') {
      // Small standing lantern post (tōrō)
      ctx.fillStyle = '#222b38';
      ctx.fillRect(px + 3, py - 42, 6, 42);
      ctx.fillRect(px - 2, py - 46, 16, 5);
      ctx.fillStyle = '#f2a442';
      ctx.fillRect(px + 2, py - 56, 8, 10);
      ctx.fillStyle = '#18202c';
      ctx.beginPath();
      ctx.moveTo(px - 4, py - 56);
      ctx.lineTo(px + 6, py - 64);
      ctx.lineTo(px + 16, py - 56);
      ctx.closePath();
      ctx.fill();
      const lg = ctx.createRadialGradient(px + 6, py - 51, 2, px + 6, py - 51, 40);
      lg.addColorStop(0, 'rgba(245, 168, 66, 0.32)');
      lg.addColorStop(1, 'rgba(245, 168, 66, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(px + 6, py - 51, 40, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLanternsAndVents(ctx: CanvasRenderingContext2D, p: Platform, time: number, quality: GraphicsQuality): void {
    // Rising atmospheric steam vents
    for (const v of p.vents) {
      ctx.save();
      const count = quality === 'ultra' ? 4 : 2;
      for (let i = 0; i < count; i++) {
        const cycle = (time * 0.55 + v.phase + i / count) % 1;
        const turb = (fbm1D(time * 1.35 + v.phase * 5 + i * 2.7, 3) - 0.5) * 34;
        const sx = v.x + turb * cycle - cycle * 26;
        const sy = v.y - cycle * 80 * v.strength;
        const sr = 8 + cycle * 24;
        const alpha = Math.sin(cycle * Math.PI) * 0.145;
        const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
        sg.addColorStop(0, `rgba(190, 210, 232, ${alpha})`);
        sg.addColorStop(1, 'rgba(190, 210, 232, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Swinging glowing paper lanterns driven by organic fBm wind gusts & flame flicker
    for (const l of p.lanterns) {
      const sway = (fbm1D(time * 1.15 + l.phase * 4.3, 3) - 0.5) * 0.42;
      const lx = l.x + Math.sin(sway) * l.ropeLen;
      const ly = l.y + Math.cos(sway) * l.ropeLen;
      const flicker = 0.8 + fbm1D(time * 5.2 + l.phase * 7.1, 3) * 0.34;

      ctx.save();
      // Rope
      ctx.strokeStyle = 'rgba(20, 24, 34, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y - 4);
      ctx.lineTo(lx, ly - l.size * 0.8);
      ctx.stroke();

      // Warm radial light halo
      const rad = quality === 'ultra' ? l.size * 6.5 : l.size * 4.5;
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
      if (l.color === 'vermilion') {
        glow.addColorStop(0, `rgba(235, 92, 54, ${0.42 * flicker})`);
        glow.addColorStop(0.5, `rgba(210, 68, 42, ${0.14 * flicker})`);
        glow.addColorStop(1, 'rgba(210, 68, 42, 0)');
      } else {
        glow.addColorStop(0, `rgba(248, 180, 74, ${0.4 * flicker})`);
        glow.addColorStop(0.5, `rgba(232, 146, 48, ${0.13 * flicker})`);
        glow.addColorStop(1, 'rgba(232, 146, 48, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();

      // Lantern paper body
      ctx.translate(lx, ly);
      ctx.rotate(-sway * 0.8);
      ctx.fillStyle = l.color === 'vermilion' ? '#e65a38' : '#f2aa48';
      ctx.beginPath();
      ctx.ellipse(0, 0, l.size * 0.72, l.size, 0, 0, Math.PI * 2);
      ctx.fill();

      // Inner bright filament core
      ctx.fillStyle = 'rgba(255, 240, 198, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 0, l.size * 0.36, l.size * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Caps & ribs
      ctx.fillStyle = '#181416';
      ctx.fillRect(-l.size * 0.42, -l.size - 1.5, l.size * 0.84, 3);
      ctx.fillRect(-l.size * 0.42, l.size - 1.5, l.size * 0.84, 3);
      ctx.strokeStyle = 'rgba(40, 16, 14, 0.45)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-l.size * 0.68, -l.size * 0.32);
      ctx.lineTo(l.size * 0.68, -l.size * 0.32);
      ctx.moveTo(-l.size * 0.68, l.size * 0.32);
      ctx.lineTo(l.size * 0.68, l.size * 0.32);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawLadder(ctx: CanvasRenderingContext2D, l: Ladder, highlighted: boolean, time: number): void {
    const hw = l.width * 0.5;
    const x1 = l.x - hw;
    const x2 = l.x + hw;

    ctx.save();
    // Subtle dark backing shadow for separation
    ctx.strokeStyle = 'rgba(4, 7, 14, 0.75)';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(x1, l.topY);
    ctx.lineTo(x1, l.bottomY);
    ctx.moveTo(x2, l.topY);
    ctx.lineTo(x2, l.bottomY);
    ctx.stroke();

    // Rungs
    const rungStep = 21;
    ctx.strokeStyle = highlighted ? '#f2c16b' : l.style === 'bamboo' ? '#7a5838' : '#64768d';
    ctx.lineWidth = highlighted ? 3.2 : 2.6;
    for (let y = l.topY + 12; y < l.bottomY - 6; y += rungStep) {
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    }

    // Side rails
    ctx.strokeStyle = highlighted ? '#f5d28f' : l.style === 'bamboo' ? '#8c6540' : '#7b90ab';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(x1, l.topY - 2);
    ctx.lineTo(x1, l.bottomY);
    ctx.moveTo(x2, l.topY - 2);
    ctx.lineTo(x2, l.bottomY);
    ctx.stroke();

    // Left rail moonlit rim highlight
    ctx.strokeStyle = highlighted ? 'rgba(255, 240, 198, 0.9)' : 'rgba(205, 224, 245, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1 - 1, l.topY - 2);
    ctx.lineTo(x1 - 1, l.bottomY);
    ctx.stroke();

    // Minimal diegetic climb chevron hint ONLY when player is near ladder
    if (highlighted) {
      const bob = Math.sin(time * 7) * 3;
      const ay = l.topY - 16 + bob;
      ctx.strokeStyle = 'rgba(248, 206, 120, 0.92)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(l.x - 6, ay + 4);
      ctx.lineTo(l.x, ay - 3);
      ctx.lineTo(l.x + 6, ay + 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawVaultObstacle(ctx: CanvasRenderingContext2D, v: VaultObstacle): void {
    const top = v.y - v.h;
    ctx.save();
    if (v.kind === 'ac_unit') {
      ctx.fillStyle = this.materials?.brushedSteel ?? '#253142';
      ctx.fillRect(v.x, top, v.w, v.h);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(v.x + 1, top + 1, v.w - 2, 6);
      ctx.strokeStyle = '#0e141f';
      ctx.lineWidth = 2;
      ctx.strokeRect(v.x, top, v.w, v.h);
      // Fan grille circle with metallic bezel
      const cx = v.x + v.w * 0.38;
      const cy = top + v.h * 0.52;
      const fr = Math.min(v.w, v.h) * 0.3;
      ctx.fillStyle = '#0b1018';
      ctx.beginPath();
      ctx.arc(cx, cy, fr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c728f';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - fr * 0.85, cy);
      ctx.lineTo(cx + fr * 0.85, cy);
      ctx.moveTo(cx, cy - fr * 0.85);
      ctx.lineTo(cx, cy + fr * 0.85);
      ctx.stroke();
      // Louvered side vents
      ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
      for (let ly = top + 8; ly < v.y - 6; ly += 5) {
        ctx.fillRect(v.x + v.w * 0.72, ly, v.w * 0.19, 2);
      }
    } else if (v.kind === 'crate') {
      ctx.fillStyle = this.materials?.wood ?? '#3b2c22';
      ctx.fillRect(v.x, top, v.w, v.h);
      ctx.strokeStyle = '#140d09';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(v.x, top, v.w, v.h);
      ctx.strokeStyle = 'rgba(218, 178, 136, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(v.x + 3, top + 3);
      ctx.lineTo(v.x + v.w - 3, v.y - 3);
      ctx.moveTo(v.x + v.w - 3, top + 3);
      ctx.lineTo(v.x + 3, v.y - 3);
      ctx.stroke();
      // Corner iron brackets
      ctx.fillStyle = '#475569';
      ctx.fillRect(v.x, top, 5, 5);
      ctx.fillRect(v.x + v.w - 5, top, 5, 5);
      ctx.fillRect(v.x, v.y - 5, 5, 5);
      ctx.fillRect(v.x + v.w - 5, v.y - 5, 5, 5);
    } else {
      ctx.fillStyle = this.materials?.industrial ?? '#202b3b';
      ctx.fillRect(v.x, top, v.w, v.h);
      ctx.strokeStyle = '#0e1520';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(v.x, top, v.w, v.h);
      ctx.strokeStyle = 'rgba(176, 204, 232, 0.28)';
      ctx.lineWidth = 1.5;
      for (let ly = top + 7; ly < v.y - 4; ly += 6) {
        ctx.beginPath();
        ctx.moveTo(v.x + 6, ly);
        ctx.lineTo(v.x + v.w - 6, ly);
        ctx.stroke();
      }
    }

    // Crisp moonlit vault lip cue
    ctx.fillStyle = v.vaulted ? 'rgba(245, 192, 92, 0.85)' : 'rgba(196, 224, 248, 0.8)';
    ctx.fillRect(v.x, top, v.w, 2.4);
    ctx.restore();
  }

  private drawOverheadBeam(ctx: CanvasRenderingContext2D, b: OverheadBeam): void {
    const h = b.bottomY - b.topY;
    ctx.save();
    // Support posts receding subtly behind the slide lane
    ctx.fillStyle = 'rgba(20, 26, 36, 0.75)';
    ctx.fillRect(b.x + 6, b.bottomY, 6, 44);
    ctx.fillRect(b.x + b.w - 12, b.bottomY, 6, 44);

    if (b.kind === 'torii_beam') {
      ctx.fillStyle = '#6f241f';
      ctx.fillRect(b.x, b.topY, b.w, h);
      ctx.fillStyle = '#181f2a';
      ctx.fillRect(b.x - 4, b.topY - 4, b.w + 8, 8);
      ctx.fillStyle = '#d98a4a';
      ctx.fillRect(b.x + 12, b.topY + h - 4, b.w - 24, 3);
    } else if (b.kind === 'sign') {
      ctx.fillStyle = '#1c2432';
      ctx.fillRect(b.x, b.topY, b.w, h);
      ctx.strokeStyle = '#d98e46';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x + 2, b.topY + 2, b.w - 4, h - 4);
      // Warm glowing interior panel slits
      ctx.fillStyle = 'rgba(242, 168, 72, 0.25)';
      ctx.fillRect(b.x + 10, b.topY + 12, b.w - 20, h - 24);
      ctx.strokeStyle = 'rgba(248, 204, 128, 0.55)';
      ctx.lineWidth = 1.6;
      for (let gx = b.x + 20; gx < b.x + b.w - 18; gx += 18) {
        ctx.beginPath();
        ctx.moveTo(gx, b.topY + 18);
        ctx.lineTo(gx, b.bottomY - 16);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#253142';
      ctx.fillRect(b.x, b.topY, b.w, h * 0.45);
      ctx.fillStyle = '#1b2432';
      ctx.fillRect(b.x, b.topY + h * 0.45, b.w, h * 0.55);
      ctx.strokeStyle = '#475a73';
      ctx.lineWidth = 1.6;
      for (let sx = b.x; sx < b.x + b.w - 16; sx += 22) {
        ctx.beginPath();
        ctx.moveTo(sx, b.topY);
        ctx.lineTo(sx + 20, b.bottomY);
        ctx.stroke();
      }
    }

    // Crisp bottom highlight edge showing the slide clearance
    ctx.fillStyle = 'rgba(242, 178, 92, 0.65)';
    ctx.fillRect(b.x, b.bottomY - 2, b.w, 2);
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, pk: Pickup, time: number): void {
    const bob = Math.sin(time * 4 + pk.phase) * 5;
    const x = pk.x;
    const y = pk.y + bob;

    ctx.save();
    ctx.translate(x, y);

    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
    if (pk.kind === 'vitality') {
      glow.addColorStop(0, 'rgba(232, 86, 68, 0.5)');
      glow.addColorStop(1, 'rgba(232, 86, 68, 0)');
    } else {
      glow.addColorStop(0, 'rgba(242, 198, 108, 0.45)');
      glow.addColorStop(1, 'rgba(242, 198, 108, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    if (pk.kind === 'vitality') {
      // Glowing vermilion charm diamond
      ctx.rotate(Math.sin(time * 2.5 + pk.phase) * 0.16);
      ctx.fillStyle = '#e04f3e';
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd5cc';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      // Gleaming spinning shuriken icon
      ctx.rotate(time * 3.4 + pk.phase);
      this.drawShurikenStar(ctx, 10, '#f3d184', '#fff7e0');
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: Player, time: number, showSkeleton: boolean): void {
    // Flicker subtly during post-hit invulnerability
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.dashTimer <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.52;
    } else {
      ctx.save();
    }

    // Ground contact shadow
    if (p.onGround) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, p.action === 'slide' ? 26 : 18, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing two-hem Verlet warrior cape (crimson-lined obsidian-indigo cloak!)
    drawWarriorCape(ctx, p.scarf, p.capeLower, '#101524', '#8f2422', 'rgba(220, 232, 248, 0.35)');

    const flash = p.hurtFlash > 0 ? p.hurtFlash : 0;
    const pose = this.poseCache.sample('player', p.action, p.runCycle, true, time);
    drawArticulatedMartialArtist(
      ctx,
      p.x,
      p.y,
      p.facing,
      pose,
      'player',
      '#111829',
      '#cc2f2b',
      this.materials,
      flash,
      showSkeleton,
      p.hasCrown,
      time
    );
    ctx.restore();
  }

  private drawSamuraiBoss(
    ctx: CanvasRenderingContext2D,
    b: SamuraiBoss,
    time: number,
    showSkeleton: boolean
  ): void {
    ctx.save();
    if (b.onGround) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 1, 24, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing crimson samurai battle cape
    this.drawScarf(ctx, b.scarf, '#7a1919', '#b8322a', 13);

    let act: PlayerAction = 'idle';
    if (b.state === 'approach' || b.state === 'retreat') act = 'run';
    else if (b.state === 'telegraph') act = 'slash_up';
    else if (b.state === 'slash') act = 'slash';
    else if (b.state === 'heavy_slash') act = 'slash_up';
    else if (b.state === 'clash' || b.state === 'stun') act = 'clash';

    const pose = this.poseCache.sample('samurai_boss', act, b.runCycle, true, time);
    drawArticulatedMartialArtist(
      ctx,
      b.x,
      b.y,
      b.facing,
      pose,
      'samurai_boss',
      '#1b1318',
      '#d4a652',
      this.materials,
      b.hurtFlash,
      showSkeleton,
      false,
      time
    );

    // Bright golden blade-glint warning during samurai wind-up telegraph!
    if (b.state === 'telegraph') {
      const gx = b.x + b.facing * 24;
      const gy = b.y - 68;
      const pulse = 1 + Math.sin(time * 42) * 0.28;
      ctx.strokeStyle = '#ffcf66';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(gx - 18 * pulse, gy);
      ctx.lineTo(gx + 18 * pulse, gy);
      ctx.moveTo(gx, gy - 18 * pulse);
      ctx.lineTo(gx, gy + 18 * pulse);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyNinja, time: number, showSkeleton: boolean): void {
    if (e.state === 'dead') return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, e.spawnAlpha);

    if (e.onGround) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 1, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const scarfCol =
      e.archetype === 'stalker' ? '#9e3a2e' : e.archetype === 'acrobat' ? '#4a5f7a' : '#7a5230';
    const scarfHi =
      e.archetype === 'stalker' ? '#cf5242' : e.archetype === 'acrobat' ? '#7b99bd' : '#a87444';
    this.drawScarf(ctx, e.scarf, scarfCol, scarfHi, 4.5);

    let act: PlayerAction = 'run';
    if (e.onLadderId !== null) act = 'climb';
    else if (e.state === 'attack') act = 'slash';
    else if (e.state === 'telegraph') act = 'throw';
    else if (e.vaultTimer > 0) act = 'vault';
    else if (!e.onGround) act = e.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(e.vx) < 25) act = 'idle';

    const bodyCol = e.archetype === 'stalker' ? '#1c1820' : '#141a24';
    const flash = e.stunTimer > 0 ? 0.55 : 0;
    const pose = this.poseCache.sample(`enemy_${e.id}`, act, e.runCycle, false, time);
    drawArticulatedMartialArtist(
      ctx,
      e.x,
      e.y,
      e.facing,
      pose,
      'enemy',
      bodyCol,
      scarfCol,
      this.materials,
      flash,
      showSkeleton,
      false,
      time
    );

    // Distinct telegraph glint when enemy winds up a shuriken or blade strike!
    if (e.state === 'telegraph') {
      const gx = e.x + e.facing * 12;
      const gy = e.y - 44;
      const pulse = 1 + Math.sin(time * 36) * 0.25;
      ctx.strokeStyle = '#ffbf69';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx - 11 * pulse, gy);
      ctx.lineTo(gx + 11 * pulse, gy);
      ctx.moveTo(gx, gy - 11 * pulse);
      ctx.lineTo(gx, gy + 11 * pulse);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawScarf(
    ctx: CanvasRenderingContext2D,
    nodes: ScarfNode[],
    baseColor: string,
    highlightColor: string,
    baseWidth: number
  ): void {
    if (nodes.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Dark cloth drop-shadow outline for woven material depth
    for (let i = 0; i < nodes.length - 1; i++) {
      const t = i / (nodes.length - 1);
      ctx.strokeStyle = 'rgba(12, 8, 12, 0.55)';
      ctx.lineWidth = Math.max(2.6, baseWidth * (1 - t * 0.7) + 2);
      ctx.beginPath();
      ctx.moveTo(nodes[i].x, nodes[i].y + 1);
      ctx.lineTo(nodes[i + 1].x, nodes[i + 1].y + 1);
      ctx.stroke();
    }

    // Rich shaded woven cloth body
    for (let i = 0; i < nodes.length - 1; i++) {
      const t = i / (nodes.length - 1);
      ctx.strokeStyle = i % 2 === 0 ? baseColor : highlightColor;
      ctx.lineWidth = Math.max(1.8, baseWidth * (1 - t * 0.72));
      ctx.beginPath();
      ctx.moveTo(nodes[i].x, nodes[i].y);
      ctx.lineTo(nodes[i + 1].x, nodes[i + 1].y);
      ctx.stroke();
    }

    // Subtle moonlit woven thread sheen along upper cloth edge
    ctx.strokeStyle = 'rgba(255, 224, 212, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y - 1.5);
    for (let i = 1; i < nodes.length; i++) {
      ctx.lineTo(nodes[i].x, nodes[i].y - 1.2 * (1 - i / nodes.length));
    }
    ctx.stroke();

    ctx.restore();
  }

  private drawSlashArc(ctx: CanvasRenderingContext2D, sl: SlashArc): void {
    const progress = 1 - sl.life / sl.maxLife;
    const alpha = Math.pow(1 - progress, 1.35);
    const isKick = sl.combo === 2;

    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.scale(sl.facing, sl.combo === 1 ? -1 : 1);
    ctx.rotate(sl.angle);

    const startA = isKick ? -1.9 + progress * 0.5 : -1.65 + progress * 0.45;
    const endA = isKick ? 1.45 + progress * 0.35 : 1.15 + progress * 0.3;

    // Outer crimson/amber wind wake
    ctx.strokeStyle = isKick
      ? `rgba(245, 168, 66, ${alpha * 0.82})`
      : sl.color === 'boss'
        ? `rgba(218, 48, 38, ${alpha * 0.82})`
        : sl.color === 'parry'
          ? `rgba(255, 214, 102, ${alpha * 0.85})`
          : sl.color === 'enemy'
            ? `rgba(235, 92, 64, ${alpha * 0.72})`
            : `rgba(218, 66, 54, ${alpha * 0.55})`;
    ctx.lineWidth = (1 - progress * 0.48) * (isKick ? 30 : sl.color === 'boss' ? 32 : 24);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius, startA, endA);
    ctx.stroke();

    // Steel blade / kinetic shockwave smear
    ctx.strokeStyle = isKick
      ? `rgba(255, 224, 152, ${alpha * 0.96})`
      : sl.color === 'boss'
        ? `rgba(255, 214, 138, ${alpha * 0.95})`
        : sl.color === 'parry'
          ? `rgba(255, 244, 196, ${alpha})`
          : `rgba(210, 232, 255, ${alpha * 0.92})`;
    ctx.lineWidth = (1 - progress * 0.62) * (isKick ? 15 : sl.color === 'boss' ? 16 : 12);
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius + 3, startA + 0.12, endA);
    ctx.stroke();

    // Pure white razor leading edge
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = (1 - progress * 0.65) * 4;
    ctx.beginPath();
    ctx.arc(0, 0, sl.radius + 6, startA + 0.25, endA + 0.04);
    ctx.stroke();

    ctx.restore();
  }

  private drawShuriken(ctx: CanvasRenderingContext2D, sh: Shuriken): void {
    ctx.save();
    // Motion trail ribbon
    if (sh.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 0; i < sh.trail.length - 1; i++) {
        const t = i / sh.trail.length;
        ctx.strokeStyle = sh.deflected
          ? `rgba(255, 212, 102, ${t * 0.8})`
          : sh.owner === 'player'
            ? `rgba(210, 230, 250, ${t * 0.6})`
            : `rgba(235, 112, 82, ${t * 0.65})`;
        ctx.lineWidth = t * (sh.deflected ? 5 : 3.2);
        ctx.beginPath();
        ctx.moveTo(sh.trail[i].x, sh.trail[i].y);
        ctx.lineTo(sh.trail[i + 1].x, sh.trail[i + 1].y);
        ctx.stroke();
      }
    }

    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rot);
    if (sh.deflected) {
      this.drawShurikenStar(ctx, 10.5, '#ffd166', '#ffffff');
    } else if (sh.owner === 'player') {
      this.drawShurikenStar(ctx, 9, '#c8d9eb', '#ffffff');
    } else {
      this.drawShurikenStar(ctx, 8.5, '#f07154', '#ffe5d9');
    }
    ctx.restore();
  }

  private drawShurikenStar(ctx: CanvasRenderingContext2D, r: number, color: string, core: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const aMid = a + Math.PI / 4;
      const xOuter = Math.cos(a) * r;
      const yOuter = Math.sin(a) * r;
      const xInner = Math.cos(aMid) * r * 0.34;
      const yInner = Math.sin(aMid) * r * 0.34;
      if (i === 0) ctx.moveTo(xOuter, yOuter);
      else ctx.lineTo(xOuter, yOuter);
      ctx.lineTo(xInner, yInner);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    ctx.save();
    for (const pt of particles) {
      const t = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pt.alpha * t;

      if (pt.kind === 'ring') {
        const radius = Math.max(0.5, pt.size * (1.8 - t * 1.1));
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, 3.2 * t);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'spark') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, pt.size * 0.65);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - pt.vx * 0.032, pt.y - pt.vy * 0.032);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        const radius = Math.max(0.5, pt.kind === 'smoke' ? pt.size * (1.9 - t * 0.9) : pt.size * (0.4 + 0.6 * t));
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
    ctx.save();
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const c of callouts) {
      const a = Math.min(1, (c.life / c.maxLife) * 1.4);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8, 12, 20, 0.72)';
      ctx.fillText(c.text, c.x + 1, c.y + 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
    }
    ctx.restore();
  }

  private drawRain(
    ctx: CanvasRenderingContext2D,
    rain: RainDrop[],
    minDepth: number,
    maxDepth: number,
    w: number,
    h: number
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (const r of rain) {
      if (r.depth < minDepth || r.depth >= maxDepth) continue;
      if (r.x < -60 || r.x > w + 60 || r.y < -60 || r.y > h + 60) continue;
      ctx.strokeStyle = `rgba(186, 210, 238, ${r.alpha})`;
      ctx.lineWidth = r.depth > 0.75 ? 1.45 : 0.95;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.len * 0.24, r.y + r.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawRoofRainRipples(
    ctx: CanvasRenderingContext2D,
    platforms: Platform[],
    left: number,
    right: number,
    time: number,
    quality: GraphicsQuality
  ): void {
    const step = quality === 'ultra' ? 70 : 120;
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 224, 248, 0.34)';
    ctx.lineWidth = 1;
    for (const p of platforms) {
      if (p.isOneWay || p.x + p.w < left || p.x > right) continue;
      for (let x = p.x + 28; x < p.x + p.w - 28; x += step) {
        const raw = (time * 3.8 + x * 0.13) % 1;
        const phase = raw < 0 ? raw + 1 : raw;
        if (phase > 0.01 && phase < 0.28) {
          const r = phase * 22;
          ctx.globalAlpha = (1 - phase / 0.28) * 0.5;
          ctx.beginPath();
          ctx.ellipse(x, p.y, r, r * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawSpeedLines(ctx: CanvasRenderingContext2D, w: number, h: number, speedRatio: number, time: number): void {
    ctx.save();
    const alpha = Math.min(0.18, (speedRatio - 0.35) * 0.28);
    ctx.strokeStyle = `rgba(210, 228, 248, ${alpha})`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const y = ((i * 173 + time * 190) % h);
      const x = w - ((time * 1800 + i * 317) % (w + 260));
      const len = 70 + (i % 3) * 48;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPursuerIndicators(ctx: CanvasRenderingContext2D, s: RenderScene): void {
    const { width: w, height: h, camX, camY, zoom } = s;
    ctx.save();
    for (const e of s.enemies) {
      if (e.state === 'dead') continue;
      const sx = (e.x - camX - w * 0.5) * zoom + w * 0.5;
      const sy = (e.y - 30 - camY - h * 0.5) * zoom + h * 0.5;
      if (sx < 14 || sx > w - 14) {
        const isLeft = sx < 14;
        const dist = Math.abs(e.x - s.player.x);
        if (dist > 780) continue;
        const ix = isLeft ? 22 : w - 22;
        const iy = Math.max(88, Math.min(h - 70, sy));
        const urgent = e.state === 'telegraph' || dist < 340;
        ctx.fillStyle = urgent ? 'rgba(235, 92, 62, 0.92)' : 'rgba(242, 174, 88, 0.68)';
        ctx.beginPath();
        if (isLeft) {
          ctx.moveTo(ix - 7, iy);
          ctx.lineTo(ix + 5, iy - 6);
          ctx.lineTo(ix + 5, iy + 6);
        } else {
          ctx.moveTo(ix + 7, iy);
          ctx.lineTo(ix - 5, iy - 6);
          ctx.lineTo(ix - 5, iy + 6);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
