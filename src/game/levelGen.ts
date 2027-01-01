import type {
  Cable,
  CrownState,
  DestructibleKind,
  DestructibleObject,
  Ladder,
  OverheadBeam,
  Pickup,
  Platform,
  PlatformWindow,
  RiverZone,
  VaultObstacle,
} from './types';

function makeWindows(w: number, h: number, style: Platform['style']): PlatformWindow[] {
  const wins: PlatformWindow[] = [];
  if (style === 'bridge_stone') return wins;

  const cols = Math.floor((w - 48) / 56);
  const rows = Math.min(4, Math.floor((h - 60) / 58));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const litRoll = Math.sin(c * 13.7 + r * 29.1 + w * 0.13) * 0.5 + 0.5;
      const lit = style === 'palace_stone' || style === 'palace_floor'
        ? litRoll > 0.32 ? 0.55 + (litRoll - 0.32) * 0.6 : 0
        : litRoll > 0.56 ? 0.4 + (litRoll - 0.56) * 1.1 : 0;
      const hue: PlatformWindow['hue'] =
        style === 'palace_stone' || style === 'palace_floor'
          ? 'amber'
          : litRoll > 0.85
            ? 'vermilion'
            : litRoll > 0.7
              ? 'amber'
              : 'warm';
      wins.push({
        rx: 28 + c * 56,
        ry: 42 + r * 58,
        w: style === 'palace_stone' ? 28 : 18,
        h: style === 'palace_stone' ? 36 : 26,
        lit,
        hue,
      });
    }
  }
  return wins;
}

export class LevelGenerator {
  public platforms: Platform[] = [];
  public ladders: Ladder[] = [];
  public vaults: VaultObstacle[] = [];
  public beams: OverheadBeam[] = [];
  public pickups: Pickup[] = [];
  public cables: Cable[] = [];
  public destructibles: DestructibleObject[] = [];
  public crown!: CrownState;
  public gorgeRiver!: RiverZone;
  public river!: RiverZone;

  public palaceStartX = 3060;
  public arenaLeft = 3540;
  public arenaRight = 4450;
  public arenaFloorY = 468;
  public finishX = 4870;

  private nextId = 1;

  public reset(baseY = 470): void {
    this.platforms = [];
    this.ladders = [];
    this.vaults = [];
    this.beams = [];
    this.pickups = [];
    this.cables = [];
    this.destructibles = [];
    this.nextId = 1;

    this.arenaFloorY = baseY - 2;

    const addPlat = (
      x: number,
      y: number,
      w: number,
      h: number,
      style: Platform['style'],
      opts: Partial<Platform> = {}
    ): Platform => {
      const p: Platform = {
        id: this.nextId++,
        x,
        y,
        w,
        h,
        style,
        hasEaves: opts.hasEaves ?? (style === 'slate_pagoda' || style === 'palace_stone' || style === 'palace_floor'),
        isOneWay: opts.isOneWay ?? false,
        isBrokenSpan: opts.isBrokenSpan ?? false,
        isPalace: opts.isPalace ?? false,
        windows: opts.isOneWay ? [] : makeWindows(w, h, style),
        puddles: opts.puddles ?? [],
        lanterns: opts.lanterns ?? [],
        vents: opts.vents ?? [],
        props: opts.props ?? [],
      };
      this.platforms.push(p);
      return p;
    };

    const addDestr = (kind: DestructibleKind, x: number, floorY: number): void => {
      const dims: Record<DestructibleKind, { w: number; h: number; hp: number }> = {
        table: { w: 72, h: 36, hp: 1 },
        chair: { w: 30, h: 42, hp: 1 },
        glass_pane: { w: 22, h: 98, hp: 1 },
        crate: { w: 42, h: 42, hp: 1 },
        vase: { w: 24, h: 44, hp: 1 },
      };
      const d = dims[kind];
      this.destructibles.push({
        id: this.nextId++,
        kind,
        x,
        y: floorY,
        w: d.w,
        h: d.h,
        hp: d.hp,
        broken: false,
        hitShake: 0,
        surfaceY: floorY,
      });
    };

    // =========================================================================
    // ACT I — MOONLIT CITY ROOFTOPS (x: -220 .. 1860)
    // =========================================================================
    const r1 = addPlat(-220, baseY, 860, 560, 'concrete', {
      puddles: [{ rx: 220, w: 150 }, { rx: 560, w: 140 }],
      lanterns: [
        { x: 180, y: baseY - 122, ropeLen: 16, color: 'vermilion', phase: 0.4, size: 11 },
        { x: 540, y: baseY - 118, ropeLen: 14, color: 'amber', phase: 1.8, size: 10 },
      ],
      vents: [{ x: 350, y: baseY, phase: 0.2, strength: 1.0 }],
      props: [
        { kind: 'torii', rx: 240, w: 132, h: 128, phase: 0 },
        { kind: 'water_tank', rx: 720, w: 78, h: 114, phase: 0 },
        { kind: 'banner', rx: 540, w: 22, h: 96, phase: 0.9 },
      ],
    });
    // Elevated balcony with bamboo ladder on starting building
    addPlat(410, baseY - 142, 230, 18, 'timber_deck', { isOneWay: true });
    this.ladders.push({ id: this.nextId++, x: 446, topY: baseY - 142, bottomY: baseY, style: 'bamboo', width: 28 });
    this.vaults.push({ id: this.nextId++, x: 310, y: baseY, w: 54, h: 36, kind: 'crate', vaulted: false });
    this.pickups.push({ id: this.nextId++, x: 545, y: baseY - 178, kind: 'shuriken_pack', collected: false, phase: 0.3 });

    // Rooftop 2 — Industrial neon/lantern roof with slide beam & steel ladder
    const r2 = addPlat(755, baseY - 18, 460, 580, 'industrial', {
      puddles: [{ rx: 90, w: 130 }],
      lanterns: [{ x: 960, y: baseY - 140, ropeLen: 16, color: 'amber', phase: 2.1, size: 11 }],
      vents: [{ x: 1060, y: baseY - 18, phase: 0.65, strength: 1.15 }],
      props: [
        { kind: 'antenna', rx: 140, w: 26, h: 146, phase: 1.2 },
        { kind: 'shrine_post', rx: 380, w: 20, h: 64, phase: 0 },
      ],
    });
    this.beams.push({ id: this.nextId++, x: 790, bottomY: baseY - 58, topY: baseY - 118, w: 108, kind: 'sign' });
    this.vaults.push({ id: this.nextId++, x: 1090, y: baseY - 18, w: 58, h: 40, kind: 'ac_unit', vaulted: false });
    addDestr('crate', 1020, baseY - 18);
    addDestr('vase', 1175, baseY - 18);
    // High watchtower balcony above Rooftop 2 — reachable via real steel ladder, Grapple Hook (Q), or Sky Leap (C)!
    addPlat(912, baseY - 216, 225, 18, 'timber_deck', { isOneWay: true });
    this.ladders.push({ id: this.nextId++, x: 938, topY: baseY - 216, bottomY: baseY - 18, style: 'steel', width: 28 });
    this.pickups.push({ id: this.nextId++, x: 1025, y: baseY - 252, kind: 'shuriken_pack', collected: false, phase: 1.4 });

    // Rooftop 3 — Slate pagoda gateway leading to the Broken Bridge
    const r3 = addPlat(1330, baseY + 8, 530, 560, 'slate_pagoda', {
      puddles: [{ rx: 170, w: 160 }],
      lanterns: [
        { x: 1460, y: baseY - 112, ropeLen: 16, color: 'vermilion', phase: 0.8, size: 11 },
        { x: 1790, y: baseY - 108, ropeLen: 14, color: 'vermilion', phase: 2.4, size: 11 },
      ],
      props: [
        { kind: 'torii', rx: 340, w: 136, h: 134, phase: 0 },
        { kind: 'banner', rx: 95, w: 22, h: 100, phase: 1.4 },
      ],
    });
    addDestr('table', 1490, baseY + 8);
    addDestr('chair', 1575, baseY + 8);
    addDestr('glass_pane', 1660, baseY + 8);
    this.pickups.push({ id: this.nextId++, x: 1740, y: baseY - 34, kind: 'vitality', collected: false, phase: 1.1 });

    // Overhead cables across Act I
    this.cables.push(
      { x1: r1.x + r1.w - 30, y1: r1.y - 68, x2: r2.x + 28, y2: r2.y - 68, sag: 34 },
      { x1: r2.x + r2.w - 28, y1: r2.y - 72, x2: r3.x + 32, y2: r3.y - 68, sag: 38 }
    );

    // =========================================================================
    // ACT II — THE BROKEN BRIDGE OVER THE MISTY GORGE (x: 1960 .. 2965)
    // =========================================================================
    const b1 = addPlat(1960, baseY + 2, 275, 58, 'bridge_stone', {
      isBrokenSpan: true,
      lanterns: [{ x: 2010, y: baseY - 108, ropeLen: 16, color: 'amber', phase: 0.5, size: 10 }],
      props: [{ kind: 'shrine_post', rx: 40, w: 20, h: 64, phase: 0 }],
    });
    addDestr('crate', 2135, baseY + 2);

    // Gap 1 = 155px across shattered bridge gorge
    const b2 = addPlat(2390, baseY - 10, 215, 56, 'bridge_stone', {
      isBrokenSpan: true,
      lanterns: [{ x: 2498, y: baseY - 118, ropeLen: 18, color: 'vermilion', phase: 1.7, size: 11 }],
      props: [{ kind: 'banner', rx: 105, w: 22, h: 98, phase: 0.4 }],
    });
    this.vaults.push({ id: this.nextId++, x: 2465, y: baseY - 10, w: 50, h: 34, kind: 'crate', vaulted: false });
    this.pickups.push({ id: this.nextId++, x: 2498, y: baseY - 82, kind: 'shuriken_pack', collected: false, phase: 2.2 });

    // Gap 2 = 160px across shattered bridge gorge
    const b3 = addPlat(2765, baseY + 4, 210, 58, 'bridge_stone', {
      isBrokenSpan: true,
      lanterns: [{ x: 2925, y: baseY - 108, ropeLen: 15, color: 'vermilion', phase: 2.9, size: 11 }],
      props: [{ kind: 'shrine_post', rx: 150, w: 20, h: 64, phase: 0 }],
    });
    addDestr('vase', 2845, baseY + 4);

    // Moonlit Swimmable Gorge River beneath the Broken Bridge (x: 1855 .. 3075)
    this.gorgeRiver = {
      startX: 1855,
      endX: 3075,
      waterY: baseY + 148,
    };
    // Timber river docks & tall cliffside ladders so the shinobi can dive in, swim under the bridge & climb back up
    addPlat(1865, baseY + 132, 92, 16, 'timber_deck', { isOneWay: true });
    this.ladders.push({ id: this.nextId++, x: 1874, topY: baseY + 8, bottomY: baseY + 132, style: 'bamboo', width: 28 });

    addPlat(2955, baseY + 132, 102, 16, 'timber_deck', { isOneWay: true });
    this.ladders.push({ id: this.nextId++, x: 3044, topY: baseY - 2, bottomY: baseY + 132, style: 'steel', width: 28 });

    // Floating aquatic river treasures waiting under the Broken Bridge!
    this.pickups.push({ id: this.nextId++, x: 2305, y: baseY + 114, kind: 'shuriken_pack', collected: false, phase: 0.9 });
    this.pickups.push({ id: this.nextId++, x: 2685, y: baseY + 114, kind: 'vitality', collected: false, phase: 2.1 });

    // Hanging severed suspension cables framing the Broken Bridge
    this.cables.push(
      { x1: r3.x + r3.w - 15, y1: r3.y - 84, x2: b1.x + 25, y2: b1.y - 86, sag: 28 },
      { x1: b1.x + b1.w - 18, y1: b1.y - 90, x2: b2.x + 18, y2: b2.y - 88, sag: 52 },
      { x1: b2.x + b2.w - 16, y1: b2.y - 88, x2: b3.x + 18, y2: b3.y - 86, sag: 56 }
    );

    // =========================================================================
    // ACT III — THE ENEMY IMPERIAL PALACE & SAMURAI BOSS (x: 3060 .. 4460)
    // =========================================================================
    this.palaceStartX = 3060;
    addPlat(3060, baseY - 2, 480, 620, 'palace_stone', {
      isPalace: true,
      hasEaves: true,
      lanterns: [
        { x: 3250, y: baseY - 120, ropeLen: 16, color: 'vermilion', phase: 0.6, size: 12 },
        { x: 3395, y: baseY - 120, ropeLen: 16, color: 'vermilion', phase: 2.0, size: 12 },
      ],
      props: [
        { kind: 'torii', rx: 80, w: 146, h: 142, phase: 0 },
        { kind: 'banner', rx: 320, w: 22, h: 112, phase: 1.1 },
      ],
    });
    // Palace entrance destructibles — slice through glass panes & tables entering the keep!
    addDestr('glass_pane', 3210, this.arenaFloorY);
    addDestr('table', 3280, this.arenaFloorY);
    addDestr('chair', 3365, this.arenaFloorY);
    addDestr('vase', 3435, this.arenaFloorY);
    this.pickups.push({ id: this.nextId++, x: 3485, y: this.arenaFloorY - 38, kind: 'vitality', collected: false, phase: 0.7 });

    // Grand Throne Courtyard & Boss Arena (x: 3540 .. 4460)
    addPlat(3540, this.arenaFloorY, 920, 620, 'palace_floor', {
      isPalace: true,
      hasEaves: true,
      lanterns: [
        { x: 3640, y: this.arenaFloorY - 165, ropeLen: 22, color: 'vermilion', phase: 0.2, size: 12 },
        { x: 3880, y: this.arenaFloorY - 168, ropeLen: 22, color: 'amber', phase: 1.4, size: 12 },
        { x: 4120, y: this.arenaFloorY - 168, ropeLen: 22, color: 'amber', phase: 2.6, size: 12 },
        { x: 4340, y: this.arenaFloorY - 165, ropeLen: 22, color: 'vermilion', phase: 0.9, size: 12 },
      ],
      props: [
        { kind: 'banner', rx: 85, w: 22, h: 128, phase: 0.3 },
        { kind: 'banner', rx: 800, w: 22, h: 128, phase: 1.5 },
      ],
    });
    // Upper balcony walkway inside throne room (adds verticality to the samurai duel!)
    addPlat(3760, this.arenaFloorY - 132, 240, 18, 'timber_deck', { isOneWay: true });
    this.ladders.push({ id: this.nextId++, x: 3790, topY: this.arenaFloorY - 132, bottomY: this.arenaFloorY, style: 'bamboo', width: 28 });
    this.pickups.push({ id: this.nextId++, x: 3880, y: this.arenaFloorY - 168, kind: 'shuriken_pack', collected: false, phase: 1.5 });
    // High Imperial Rafters balcony overlooking the Samurai Captain & Crown
    addPlat(4055, this.arenaFloorY - 216, 215, 18, 'timber_deck', { isOneWay: true });
    this.ladders.push({ id: this.nextId++, x: 4082, topY: this.arenaFloorY - 216, bottomY: this.arenaFloorY, style: 'bamboo', width: 28 });
    this.pickups.push({ id: this.nextId++, x: 4162, y: this.arenaFloorY - 252, kind: 'vitality', collected: false, phase: 2.3 });

    // Richly placed DESTRUCTIBLE PALACE PROPS for real physics smashing during the Samurai duel!
    addDestr('chair', 3620, this.arenaFloorY);
    addDestr('table', 3665, this.arenaFloorY);
    addDestr('vase', 3765, this.arenaFloorY);
    addDestr('glass_pane', 3855, this.arenaFloorY);
    addDestr('table', 3975, this.arenaFloorY);
    addDestr('chair', 4065, this.arenaFloorY);
    addDestr('vase', 4155, this.arenaFloorY);
    addDestr('glass_pane', 4220, this.arenaFloorY);

    // The Golden Imperial Crown resting on its royal lacquer pedestal beside the Samurai Boss
    this.crown = {
      x: 4335,
      y: this.arenaFloorY - 46,
      pedestalBottomY: this.arenaFloorY,
      claimed: false,
      unlocked: false,
      bobPhase: 0,
    };

    // =========================================================================
    // ACT IV — PALACE ROOF ESCAPE & FINAL MOONLIT RIVER DIVE (x: 4450 .. 5600)
    // =========================================================================
    // Stepped lower eave cantilevered cleanly off the Palace Escape wall into the courtyard
    addPlat(4355, this.arenaFloorY - 76, 105, 18, 'timber_deck', { isOneWay: true });

    // High Palace Cliff Roof overlooking the moonlit canyon river
    addPlat(4460, this.arenaFloorY - 154, 410, 774, 'slate_pagoda', {
      isPalace: true,
      hasEaves: true,
      lanterns: [
        { x: 4540, y: this.arenaFloorY - 268, ropeLen: 16, color: 'vermilion', phase: 0.4, size: 12 },
        { x: 4780, y: this.arenaFloorY - 268, ropeLen: 16, color: 'amber', phase: 1.9, size: 12 },
      ],
      props: [{ kind: 'banner', rx: 350, w: 22, h: 110, phase: 2.2 }],
    });
    // Bamboo ladder mounted to Palace Escape retaining wall ascending from Throne Courtyard
    this.ladders.push({
      id: this.nextId++,
      x: 4442,
      topY: this.arenaFloorY - 154,
      bottomY: this.arenaFloorY,
      style: 'bamboo',
      width: 30,
    });
    // Dramatic glass pane to shatter as you sprint toward the cliff leap!
    addDestr('glass_pane', 4665, this.arenaFloorY - 154);
    addDestr('vase', 4740, this.arenaFloorY - 154);

    // Final Moonlit River Canyon directly below the Palace Cliff Edge + cliff ladder if swimming without the crown
    this.finishX = 4870;
    this.river = {
      startX: 4840,
      endX: 6050,
      waterY: baseY + 170,
    };
    addPlat(4850, baseY + 150, 74, 16, 'timber_deck', { isOneWay: true });
    this.ladders.push({
      id: this.nextId++,
      x: 4882,
      topY: this.arenaFloorY - 154,
      bottomY: baseY + 150,
      style: 'bamboo',
      width: 28,
    });

    // Bridge cable joining b3 into Palace Gate
    this.cables.push({
      x1: b3.x + b3.w - 15,
      y1: b3.y - 84,
      x2: 3090,
      y2: baseY - 92,
      sag: 30,
    });
  }
}
