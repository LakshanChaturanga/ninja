import { tileableFbm2D } from './noise';

export interface SurfaceMaterials2D {
  concrete: CanvasPattern | null;
  industrial: CanvasPattern | null;
  slateTile: CanvasPattern | null;
  wood: CanvasPattern | null;
  lacqueredWood: CanvasPattern | null;
  ashlarStone: CanvasPattern | null;
  shikkuiPlaster: CanvasPattern | null;
  basaltRock: CanvasPattern | null;
  fabric: CanvasPattern | null;
  brushedSteel: CanvasPattern | null;
}

function makeOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createSurfaceMaterials2D(targetCtx: CanvasRenderingContext2D): SurfaceMaterials2D {
  // 1. Weathered wet architectural concrete (aggregate grit + fBm mottling + rain runoff + hairline cracks)
  const [concC, cc] = makeOffscreen(160, 160);
  {
    const img = cc.createImageData(160, 160);
    const d = img.data;
    for (let y = 0; y < 160; y++) {
      const v = y / 160;
      for (let x = 0; x < 160; x++) {
        const u = x / 160;
        const base = tileableFbm2D(u, v, 4, 4, 4, 11);
        const fine = tileableFbm2D(u, v, 20, 20, 2, 23);
        const grit = (((x * 374761393 + y * 668265263) ^ ((x * y) << 3)) & 255) / 255 - 0.5;
        // Vertically stretched fBm for organic wet rain runoff stains
        const streak = tileableFbm2D(u, v, 14, 2, 3, 37);
        const stain = Math.max(0, streak - 0.52) * 1.48;
        // Subtle damp moss tint near lower panel seams
        const seamDist = Math.abs((y % 80) - 76);
        const mossMask = seamDist < 12 ? (1 - seamDist / 12) * Math.max(0, base - 0.42) : 0;
        const lum = 0.72 + base * 0.46 + (fine - 0.5) * 0.28 + grit * 0.08 - stain * 0.48;
        const idx = (y * 160 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(18 * lum - mossMask * 3)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(27 * lum + mossMask * 16)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(41 * lum + mossMask * 4)));
        d[idx + 3] = 255;
      }
    }
    cc.putImageData(img, 0, 0);

    // Subtle tonal formwork panels
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        cc.fillStyle = (row + col) % 2 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.08)';
        cc.fillRect(col * 80, row * 80, 80, 80);
      }
    }
    // Hairline concrete weathering cracks
    cc.strokeStyle = 'rgba(4, 7, 13, 0.48)';
    cc.lineWidth = 0.9;
    cc.beginPath();
    cc.moveTo(26, 18);
    cc.lineTo(31, 34);
    cc.lineTo(28, 49);
    cc.lineTo(36, 62);
    cc.moveTo(118, 86);
    cc.lineTo(124, 102);
    cc.lineTo(119, 121);
    cc.stroke();
    // Faint crack catchlight rim
    cc.strokeStyle = 'rgba(168, 198, 232, 0.12)';
    cc.beginPath();
    cc.moveTo(27, 18);
    cc.lineTo(32, 34);
    cc.stroke();

    // Formwork panel seams
    cc.fillStyle = 'rgba(4, 7, 14, 0.68)';
    cc.fillRect(0, 79, 160, 2);
    cc.fillRect(0, 159, 160, 1);
    cc.fillRect(79, 0, 2, 160);
    // Catchlight along upper edges
    cc.fillStyle = 'rgba(182, 212, 242, 0.13)';
    cc.fillRect(0, 0, 160, 1);
    cc.fillRect(0, 81, 160, 1);
    // Form-tie bolt holes with recessed rim
    for (const bx of [14, 66, 94, 146]) {
      for (const by of [14, 66, 94, 146]) {
        cc.fillStyle = 'rgba(4, 7, 14, 0.82)';
        cc.beginPath();
        cc.arc(bx, by, 1.8, 0, Math.PI * 2);
        cc.fill();
        cc.fillStyle = 'rgba(182, 212, 242, 0.18)';
        cc.beginPath();
        cc.arc(bx, by + 1.1, 1.1, 0, Math.PI);
        cc.fill();
      }
    }
  }

  // 2. Industrial corrugated riveted steel cladding (fluted metal speculars + oxidation patina + micro scratches)
  const [indC, ic] = makeOffscreen(96, 128);
  {
    const img = ic.createImageData(96, 128);
    const d = img.data;
    for (let y = 0; y < 128; y++) {
      const v = y / 128;
      for (let x = 0; x < 96; x++) {
        const u = x / 96;
        // Corrugated rib wave across 8 flutes with crisp specular peak
        const rib = 0.5 + 0.5 * Math.sin(u * Math.PI * 16);
        const ribSpec = Math.pow(rib, 2.2) * 0.34;
        const patina = tileableFbm2D(u, v, 5, 5, 3, 51);
        const fine = tileableFbm2D(u, v, 18, 12, 2, 79);
        const streak = tileableFbm2D(u, v, 12, 2, 2, 67);
        const rust = Math.max(0, patina - 0.58) * 1.95;
        const spec = 0.64 + rib * 0.54 + ribSpec - (streak - 0.5) * 0.18 + (fine - 0.5) * 0.1;
        const idx = (y * 96 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(16 * spec + rust * 46)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(24 * spec + rust * 20)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(37 * spec - rust * 4)));
        d[idx + 3] = 255;
      }
    }
    ic.putImageData(img, 0, 0);

    // Subtle vertical rain wear scratches
    ic.strokeStyle = 'rgba(196, 224, 250, 0.1)';
    ic.lineWidth = 0.8;
    for (const sx of [11, 29, 43, 68, 83]) {
      ic.beginPath();
      ic.moveTo(sx, (sx * 3) % 48);
      ic.lineTo(sx + 0.5, ((sx * 3) % 48) + 34);
      ic.stroke();
    }

    // Horizontal riveted seam bar
    ic.fillStyle = '#0a1019';
    ic.fillRect(0, 62, 96, 4.5);
    ic.fillStyle = 'rgba(192, 220, 248, 0.22)';
    ic.fillRect(0, 66.5, 96, 1.2);
    for (let x = 6; x < 96; x += 12) {
      ic.fillStyle = 'rgba(6, 10, 16, 0.72)';
      ic.beginPath();
      ic.arc(x, 60.5, 1.6, 0, Math.PI * 2);
      ic.arc(x, 69, 1.6, 0, Math.PI * 2);
      ic.fill();
      ic.fillStyle = 'rgba(216, 236, 255, 0.38)';
      ic.beginPath();
      ic.arc(x - 0.3, 59.8, 1.0, 0, Math.PI * 2);
      ic.arc(x - 0.3, 68.3, 1.0, 0, Math.PI * 2);
      ic.fill();
    }
  }

  // 3. Traditional Japanese Kawara slate roof tiles (curved overlapping scallops + damp sheen + subtle moss)
  const [slateC, sc] = makeOffscreen(96, 64);
  {
    sc.fillStyle = '#090d16';
    sc.fillRect(0, 0, 96, 64);
    const rowH = 16;
    const colW = 24;
    for (let r = 0; r < 4; r++) {
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let x = -colW; x < 96 + colW; x += colW) {
        const tx = x + offset;
        const ty = r * rowH;
        const n = tileableFbm2D((tx + 48) / 96, ty / 64, 4, 4, 3, 89);
        const topLum = Math.round(38 + n * 28);
        const midLum = Math.round(22 + n * 18);
        const tg = sc.createLinearGradient(tx, ty, tx, ty + rowH);
        tg.addColorStop(0, `rgb(${topLum}, ${topLum + 13}, ${topLum + 34})`);
        tg.addColorStop(0.36, `rgb(${midLum}, ${midLum + 11}, ${midLum + 28})`);
        tg.addColorStop(0.86, '#101622');
        tg.addColorStop(1, '#060910');
        sc.fillStyle = tg;
        sc.beginPath();
        sc.moveTo(tx + 1, ty + 1);
        sc.lineTo(tx + colW - 1, ty + 1);
        sc.lineTo(tx + colW - 1, ty + rowH - 4);
        sc.quadraticCurveTo(tx + colW * 0.5, ty + rowH + 1, tx + 1, ty + rowH - 4);
        sc.closePath();
        sc.fill();
        // Wet moonlit upper bevel ridge
        sc.fillStyle = `rgba(196, 224, 252, ${0.14 + n * 0.14})`;
        sc.fillRect(tx + 2, ty + 1, colW - 4, 1.3);
        // Subtle moss fleck in random joints
        if (n > 0.62) {
          sc.fillStyle = `rgba(54, 92, 68, ${(n - 0.6) * 0.55})`;
          sc.fillRect(tx + 2, ty + rowH - 4, colW * 0.45, 2.2);
        }
      }
    }
    // Subtle fBm damp weathering glaze across the tiles
    const img = sc.getImageData(0, 0, 96, 64);
    const d = img.data;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 96; x++) {
        const grain = (tileableFbm2D(x / 96, y / 64, 14, 10, 2, 101) - 0.5) * 18;
        const idx = (y * 96 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, d[idx] + grain));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + grain));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + grain * 1.15));
      }
    }
    sc.putImageData(img, 0, 0);
  }

  // 4. Aged dark cedar wood planks (domain-warped fBm wood rings + organic knots + plank bevels)
  const [woodC, wc] = makeOffscreen(128, 64);
  {
    const img = wc.createImageData(128, 64);
    const d = img.data;
    for (let y = 0; y < 64; y++) {
      const plankIdx = Math.floor(y / 16);
      const localY = y % 16;
      const v = y / 64;
      for (let x = 0; x < 128; x++) {
        const u = x / 128;
        const warp = tileableFbm2D(u, v, 3, 6, 3, 127 + plankIdx * 19);
        // Subtle organic wood knot swirl per plank
        const knotX = (plankIdx * 39 + 34) % 110 + 9;
        const dx = x - knotX;
        const dy = (localY - 8) * 2.2;
        const kDist = Math.sqrt(dx * dx + dy * dy);
        const knotWarp = Math.exp(-kDist * 0.14) * 5.2;
        const knotDark = Math.exp(-kDist * 0.24) * 0.42;

        const rings = 0.5 + 0.5 * Math.sin((localY * 0.85 + warp * 9.5 + knotWarp) * 1.35);
        const fine = tileableFbm2D(u, v, 28, 3, 2, 151);
        const plankTone = [1.08, 0.86, 1.0, 0.92][plankIdx % 4];
        const shade = (0.7 + rings * 0.36 + (fine - 0.5) * 0.2 - knotDark) * plankTone;
        const idx = (y * 128 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(52 * shade)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(35 * shade)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(26 * shade)));
        d[idx + 3] = 255;
      }
    }
    wc.putImageData(img, 0, 0);

    for (let py = 0; py < 64; py += 16) {
      wc.fillStyle = 'rgba(5, 3, 2, 0.82)';
      wc.fillRect(0, py, 128, 1.6);
      wc.fillStyle = 'rgba(224, 182, 138, 0.11)';
      wc.fillRect(0, py + 1.6, 128, 1);
      // Staggered cross butt joint seam
      const jx = (py / 16) % 2 === 0 ? 58 : 102;
      wc.fillStyle = 'rgba(5, 3, 2, 0.72)';
      wc.fillRect(jx, py, 1.4, 16);
      // Iron nail heads with glint
      for (const nx of [6, 118, jx - 5, jx + 5]) {
        wc.fillStyle = 'rgba(182, 198, 218, 0.34)';
        wc.fillRect(nx, py + 4, 2, 2);
        wc.fillRect(nx, py + 10, 2, 2);
      }
    }
  }

  // 5. Royal crimson-mahogany lacquered palace cedar wood (for throne floor, colonnade & banquet tables)
  const [lacC, lc] = makeOffscreen(128, 64);
  {
    const img = lc.createImageData(128, 64);
    const d = img.data;
    for (let y = 0; y < 64; y++) {
      const v = y / 64;
      const plankIdx = Math.floor(y / 16);
      for (let x = 0; x < 128; x++) {
        const u = x / 128;
        const warp = tileableFbm2D(u, v, 3, 5, 3, 307 + plankIdx * 11);
        const grain = 0.5 + 0.5 * Math.sin((y % 16) * 0.9 + warp * 8.2);
        const sheen = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 + v * 2);
        const shade = (0.76 + grain * 0.28 + sheen * 0.1) * (plankIdx % 2 === 0 ? 1.04 : 0.93);
        const idx = (y * 128 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(92 * shade)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(30 * shade)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(24 * shade)));
        d[idx + 3] = 255;
      }
    }
    lc.putImageData(img, 0, 0);
    for (let py = 0; py < 64; py += 16) {
      lc.fillStyle = 'rgba(22, 6, 5, 0.72)';
      lc.fillRect(0, py, 128, 1.4);
      lc.fillStyle = 'rgba(235, 190, 124, 0.14)';
      lc.fillRect(0, py + 1.4, 128, 0.9);
    }
  }

  // 6. Chiseled mossy Ashlar stone masonry (Imperial Palace foundations, bridge spans & deep gorge piers)
  const [stoneC, stoc] = makeOffscreen(128, 96);
  {
    stoc.fillStyle = '#080c14';
    stoc.fillRect(0, 0, 128, 96);
    const rows = 4;
    const rowH = 24;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const offset = r % 2 === 0 ? 0 : 18;
      let x = -offset;
      let bi = 0;
      while (x < 128) {
        const bw = 30 + ((r * 13 + bi * 19) % 18);
        const n = tileableFbm2D((x + 64) / 128, y / 96, 5, 4, 3, 251 + r * 7 + bi);
        const baseLum = 30 + n * 24;
        const sg = stoc.createLinearGradient(x, y, x, y + rowH);
        sg.addColorStop(0, `rgb(${Math.round(baseLum + 10)}, ${Math.round(baseLum + 18)}, ${Math.round(baseLum + 32)})`);
        sg.addColorStop(0.5, `rgb(${Math.round(baseLum)}, ${Math.round(baseLum + 7)}, ${Math.round(baseLum + 20)})`);
        sg.addColorStop(1, `rgb(${Math.round(baseLum * 0.6)}, ${Math.round(baseLum * 0.68)}, ${Math.round(baseLum * 0.88)})`);
        stoc.fillStyle = sg;
        stoc.fillRect(x + 1.5, y + 1.5, bw - 3, rowH - 3);
        // Chiseled upper bevel catchlight
        stoc.fillStyle = `rgba(196, 222, 248, ${0.14 + n * 0.14})`;
        stoc.fillRect(x + 2, y + 1.5, bw - 4, 1.5);
        stoc.fillRect(x + 1.5, y + 2, 1.2, rowH - 5);
        // Damp mossy seam creeping along lower edge
        if (n > 0.56) {
          stoc.fillStyle = `rgba(48, 86, 66, ${(n - 0.54) * 0.52})`;
          stoc.fillRect(x + 2, y + rowH - 5, bw * 0.65, 3.2);
        }
        x += bw;
        bi++;
      }
    }
    // Granite micro-speckle noise glaze
    const img = stoc.getImageData(0, 0, 128, 96);
    const d = img.data;
    for (let y = 0; y < 96; y++) {
      for (let x = 0; x < 128; x++) {
        const sp = (tileableFbm2D(x / 128, y / 96, 18, 14, 2, 277) - 0.5) * 20;
        const idx = (y * 128 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, d[idx] + sp));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + sp));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + sp * 1.12));
      }
    }
    stoc.putImageData(img, 0, 0);
  }

  // 7. Japanese Shikkui castle lime plaster (subtle trowel swirl texture + rain runoff streaks)
  const [plasC, pc] = makeOffscreen(128, 128);
  {
    const img = pc.createImageData(128, 128);
    const d = img.data;
    for (let y = 0; y < 128; y++) {
      const v = y / 128;
      for (let x = 0; x < 128; x++) {
        const u = x / 128;
        const trowel = tileableFbm2D(u, v, 6, 4, 3, 331);
        const micro = tileableFbm2D(u, v, 18, 18, 2, 353);
        const drip = tileableFbm2D(u, v, 10, 2, 2, 367);
        const damp = Math.max(0, drip - 0.58) * 0.45;
        const lum = 0.8 + trowel * 0.28 + (micro - 0.5) * 0.14 - damp;
        const idx = (y * 128 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(54 * lum)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(64 * lum)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(86 * lum)));
        d[idx + 3] = 255;
      }
    }
    pc.putImageData(img, 0, 0);
  }

  // 8. Wet stratified canyon basalt rock (columnar vertical fractures + wet specular rims)
  const [basC, bc] = makeOffscreen(96, 128);
  {
    const img = bc.createImageData(96, 128);
    const d = img.data;
    for (let y = 0; y < 128; y++) {
      const v = y / 128;
      for (let x = 0; x < 96; x++) {
        const u = x / 96;
        const colWave = Math.sin(u * Math.PI * 10 + tileableFbm2D(u, v, 3, 6, 2, 401) * 1.6);
        const strata = tileableFbm2D(u, v, 10, 4, 3, 419);
        const fine = tileableFbm2D(u, v, 20, 14, 2, 433);
        const crack = Math.abs(colWave) < 0.08 ? -0.35 : 0;
        const wetEdge = colWave > 0.78 ? 0.22 : 0;
        const lum = 0.68 + strata * 0.4 + (fine - 0.5) * 0.22 + crack + wetEdge;
        const idx = (y * 96 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(16 * lum)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(25 * lum)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(40 * lum)));
        d[idx + 3] = 255;
      }
    }
    bc.putImageData(img, 0, 0);
  }

  // 9. Woven shinobi cloth twill pattern with organic fBm micro-shading
  const [fabC, fc] = makeOffscreen(48, 48);
  {
    const img = fc.createImageData(48, 48);
    const d = img.data;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const warp = tileableFbm2D(x / 48, y / 48, 6, 6, 2, 173);
        const diag = (x + y) % 4 === 0 ? 1.18 : (x + y) % 4 === 2 ? 0.92 : 1;
        const cross = (x - y + 48) % 4 === 0 ? 0.94 : 1.04;
        const weave = diag * cross * (0.84 + warp * 0.36);
        const idx = (y * 48 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(17 * weave)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(24 * weave)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(39 * weave)));
        d[idx + 3] = 255;
      }
    }
    fc.putImageData(img, 0, 0);
  }

  // 10. Brushed gunmetal steel sheen (horizontally stretched fBm streaks + fine micro-hairlines)
  const [stC, stx] = makeOffscreen(96, 64);
  {
    const img = stx.createImageData(96, 64);
    const d = img.data;
    for (let y = 0; y < 64; y++) {
      const v = y / 64;
      for (let x = 0; x < 96; x++) {
        const u = x / 96;
        const brush = tileableFbm2D(u, v, 2, 28, 3, 211);
        const mottle = tileableFbm2D(u, v, 4, 4, 2, 229);
        const hair = ((y * 31 + x * 3) % 17 === 0) ? 0.08 : 0;
        const lum = 0.76 + brush * 0.42 + (mottle - 0.5) * 0.2 + hair;
        const idx = (y * 96 + x) * 4;
        d[idx] = Math.max(0, Math.min(255, Math.round(38 * lum)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(52 * lum)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(72 * lum)));
        d[idx + 3] = 255;
      }
    }
    stx.putImageData(img, 0, 0);
  }

  return {
    concrete: targetCtx.createPattern(concC, 'repeat'),
    industrial: targetCtx.createPattern(indC, 'repeat'),
    slateTile: targetCtx.createPattern(slateC, 'repeat'),
    wood: targetCtx.createPattern(woodC, 'repeat'),
    lacqueredWood: targetCtx.createPattern(lacC, 'repeat'),
    ashlarStone: targetCtx.createPattern(stoneC, 'repeat'),
    shikkuiPlaster: targetCtx.createPattern(plasC, 'repeat'),
    basaltRock: targetCtx.createPattern(basC, 'repeat'),
    fabric: targetCtx.createPattern(fabC, 'repeat'),
    brushedSteel: targetCtx.createPattern(stC, 'repeat'),
  };
}
