/**
 * 墨見立 SUMI-MITATE — Authentic Multi-Bristle Sumi-e Brush, Kasure & Washi-Tooth Engine
 * Renders Sumi, Usuzumi, Shu, Gold, White Correction Fluid, and Self-Line Eraser
 * using multi-bristle hair bundles, speed/depletion kasure (飛白), split-hair harai flicks,
 * splatter-matched ink shards, and Echizen Washi paper-tooth compositing.
 */
(function (exports) {
  'use strict';

  const baseConfig = (!exports.createSeededRandom && typeof require === 'function')
    ? require('./config.js')
    : exports;
  const CANVAS_SIZE = baseConfig.CANVAS_SIZE || 900;
  const createSeededRandom = baseConfig.createSeededRandom;
  const CHECKPOINT_STEP = 6;
  const MAX_CHECKPOINTS = 5;

  function computeUnitNormal(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return { nx: 0, ny: 1, dist: 0 };
    return { nx: -dy / d, ny: dx / d, dist: d };
  }

  function tracePathOrQuad(ctx, x1, y1, x2, y2, cx, cy, hasCtrl) {
    ctx.moveTo(x1, y1);
    if (hasCtrl) {
      ctx.quadraticCurveTo(cx, cy, x2, y2);
    } else {
      ctx.lineTo(x2, y2);
    }
  }

  /**
   * Multi-octave spatial paper-fiber edge modulation evaluated strictly from canvas (x, y).
   * Guarantees 100% seamless joins across shared spline midpoints while producing ragged,
   * handmade-paper ink contours instead of smooth vector curves.
   */
  function sumiWaveLeft(x, y) {
    return (
      Math.sin(x * 0.037 + y * 0.031) * 0.15 +
      Math.cos(x * 0.112 - y * 0.094 + 1.1) * 0.13 +
      Math.sin(x * 0.265 - y * 0.228 + 2.4) * 0.09 +
      Math.cos(x * 0.490 + y * 0.370 + 0.5) * 0.05
    );
  }

  function sumiWaveRight(x, y) {
    return (
      Math.cos(x * 0.041 - y * 0.045 + 0.7) * 0.15 +
      Math.sin(x * 0.119 + y * 0.088 + 2.1) * 0.13 +
      Math.cos(x * 0.252 + y * 0.207 - 0.9) * 0.09 +
      Math.sin(x * 0.470 - y * 0.410 + 1.8) * 0.05
    );
  }

  function detCoordHash(x, y, salt) {
    const v = Math.sin(x * 12.9898 + y * 78.233 + salt * 37.719) * 43758.5453;
    return v - Math.floor(v);
  }

  /**
   * Draws an organic, tilted irregular ink blob matching splat-engine.js's
   * `type: 'blob'` primitive (10-point midpoint quadratic Bezier silhouette with
   * radial jitter) so ink pools look identical to the initial splatter rather
   * than circular dots or smooth vector tubes.
   */
  function drawOrganicInkBlob(ctx, cx, cy, rx, ry, rotation, fillStyle, phaseSeed = 0, jitterAmp = 0.30) {
    if (rx <= 0.22 || ry <= 0.22) return;
    const lobes = 10;
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    const pts = [];
    for (let i = 0; i < lobes; i++) {
      const ang = (i / lobes) * Math.PI * 2;
      const h = detCoordHash(cx * 0.71 + i * 3.17, cy * 0.67 - i * 2.83, phaseSeed + i * 1.3);
      const jitter = 1 + (h - 0.5) * 2 * jitterAmp;
      const lx = Math.cos(ang) * rx * jitter;
      const ly = Math.sin(ang) * ry * jitter;
      pts.push({
        x: cx + lx * cosR - ly * sinR,
        y: cy + lx * sinR + ly * cosR
      });
    }

    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    const firstMidX = (pts[0].x + pts[1].x) * 0.5;
    const firstMidY = (pts[0].y + pts[1].y) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 1; i <= lobes; i++) {
      const curr = pts[i % lobes];
      const next = pts[(i + 1) % lobes];
      ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Draws a curved, razor-tipped ink shard / bristle flick matching splat-engine.js's
   * `drawDirectionalTeardropWithNijimi` visual DNA (wide wet anchor, razor curved tip).
   */
  function drawSplatSpike(ctx, baseX, baseY, baseRadius, length, tipAngle, bend, fillStyle, haloCtx = null, haloFillStyle = null) {
    if (baseRadius <= 0.22 || length <= 0.8) return;
    const cos = Math.cos(tipAngle);
    const sin = Math.sin(tipAngle);
    const nx = -sin;
    const ny = cos;

    const trace = (target, scaleR, scaleL) => {
      const r = baseRadius * scaleR;
      const len = length * scaleL;
      const tipX = baseX + cos * len + nx * bend;
      const tipY = baseY + sin * len + ny * bend;
      const backX = baseX - cos * (r * 0.85);
      const backY = baseY - sin * (r * 0.85);
      const sideLx = baseX + nx * r;
      const sideLy = baseY + ny * r;
      const sideRx = baseX - nx * r;
      const sideRy = baseY - ny * r;
      const ctrlLx = baseX + cos * (len * 0.42) + nx * (r * 0.56 + bend * 0.45);
      const ctrlLy = baseY + sin * (len * 0.42) + ny * (r * 0.56 + bend * 0.45);
      const ctrlRx = baseX + cos * (len * 0.42) - nx * (r * 0.56 - bend * 0.45);
      const ctrlRy = baseY + sin * (len * 0.42) - ny * (r * 0.56 - bend * 0.45);

      target.beginPath();
      target.moveTo(sideLx, sideLy);
      target.quadraticCurveTo(ctrlLx, ctrlLy, tipX, tipY);
      target.quadraticCurveTo(ctrlRx, ctrlRy, sideRx, sideRy);
      target.quadraticCurveTo(backX, backY, sideLx, sideLy);
      target.closePath();
      target.fill();
    };

    if (haloCtx && haloFillStyle && baseRadius >= 0.85) {
      haloCtx.fillStyle = haloFillStyle;
      trace(haloCtx, 1.32, 1.09);
    }
    ctx.fillStyle = fillStyle;
    trace(ctx, 1.0, 1.0);
  }

  /**
   * Fills a C1-continuous, offset quadratic Bezier ribbon (used for both central wet core
   * and individual hair-bristle filaments across the brush width).
   */
  function fillOffsetRibbon(
    ctx,
    p1,
    p2,
    cx,
    cy,
    hasCtrl,
    n1x,
    n1y,
    ncx,
    ncy,
    n2x,
    n2y,
    off1,
    offC,
    off2,
    rL1,
    rR1,
    rLc,
    rRc,
    rL2,
    rR2,
    fillStyle,
    seamPad = 0.75,
    capEnd = false
  ) {
    if (rL1 + rR1 <= 0.14 && rLc + rRc <= 0.14 && rL2 + rR2 <= 0.14) return;

    const tx = n2y;
    const ty = -n2x;
    const endExtend = capEnd ? 0 : seamPad;
    const ex2 = p2.x + tx * endExtend;
    const ey2 = p2.y + ty * endExtend;

    const c1x = p1.x + n1x * off1;
    const c1y = p1.y + n1y * off1;
    const ccx = cx + ncx * offC;
    const ccy = cy + ncy * offC;
    const c2x = ex2 + n2x * off2;
    const c2y = ey2 + n2y * off2;

    const l1x = c1x - n1x * rL1;
    const l1y = c1y - n1y * rL1;
    const lcx = ccx - ncx * rLc;
    const lcy = ccy - ncy * rLc;
    const l2x = c2x - n2x * rL2;
    const l2y = c2y - n2y * rL2;

    const r2x = c2x + n2x * rR2;
    const r2y = c2y + n2y * rR2;
    const rcx = ccx + ncx * rRc;
    const rcy = ccy + ncy * rRc;
    const r1x = c1x + n1x * rR1;
    const r1y = c1y + n1y * rR1;

    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(l1x, l1y);
    if (hasCtrl) {
      ctx.quadraticCurveTo(lcx, lcy, l2x, l2y);
    } else {
      ctx.lineTo(l2x, l2y);
    }

    if (capEnd && (rL2 + rR2) > 0.7) {
      const capReach = (rL2 + rR2) * 0.58;
      ctx.quadraticCurveTo(c2x + tx * capReach, c2y + ty * capReach, r2x, r2y);
    } else {
      ctx.lineTo(r2x, r2y);
    }

    if (hasCtrl) {
      ctx.quadraticCurveTo(rcx, rcy, r1x, r1y);
    } else {
      ctx.lineTo(r1x, r1y);
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Renders either a straight segment (p1 -> p2) or a C1-continuous quadratic Bezier
   * spline segment (p1 -> pCtrl -> p2) with authentic multi-bristle Sumi/Usuzumi/Shu physics.
   * When `dualBuf` (`{ haloCtx, coreCtx }`) is provided by BrushEngine, draws 100% opaque
   * silhouettes onto the stroke's halo & core layers so stroke-wide Washi-tooth compositing
   * eliminates ALL segment overlap banding while preserving real paper grain.
   */
  function renderStrokeSegment(
    ctx,
    tool,
    p1,
    p2,
    width,
    brightWashiPattern,
    washiPattern,
    pCtrl = null,
    nStart = null,
    nEnd = null,
    dualBuf = null,
    arcLen = 0
  ) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const hasCtrl = Boolean(pCtrl);
    const cx = hasCtrl ? pCtrl.x : (p1.x + p2.x) * 0.5;
    const cy = hasCtrl ? pCtrl.y : (p1.y + p2.y) * 0.5;

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = width * 1.15;
      ctx.strokeStyle = 'rgba(0, 0, 0, 1)';
      ctx.beginPath();
      tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (tool === 'white') {
      // Exact 1:1 untouched Echizen Washi pattern so strokes match blank paper pixel-for-pixel
      const pat = washiPattern || brightWashiPattern || '#f1e9d9';
      const isDot = !hasCtrl && Math.hypot(p2.x - p1.x, p2.y - p1.y) < 0.05;
      if (isDot) {
        const r = Math.max(0.5, width * 0.5);
        ctx.fillStyle = pat;
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, r * 1.08, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = pat;
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = width * 1.08;
        ctx.beginPath();
        tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.lineWidth = width;
        ctx.beginPath();
        tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const chord = computeUnitNormal(p1.x, p1.y, p2.x, p2.y);
    const dist = hasCtrl
      ? Math.hypot(cx - p1.x, cy - p1.y) + Math.hypot(p2.x - cx, p2.y - cy)
      : chord.dist;

    const n1x = nStart ? nStart.nx : chord.nx;
    const n1y = nStart ? nStart.ny : chord.ny;
    const n2x = nEnd ? nEnd.nx : chord.nx;
    const n2y = nEnd ? nEnd.ny : chord.ny;

    // Bisector normal at control point for C1-continuous offset bristle curves
    let ncx = n1x + n2x;
    let ncy = n1y + n2y;
    const ncLen = Math.hypot(ncx, ncy);
    if (ncLen > 0.001) {
      ncx /= ncLen;
      ncy /= ncLen;
    } else {
      ncx = chord.nx;
      ncy = chord.ny;
    }

    if (tool === 'gold') {
      const w1g = (p1 && typeof p1.w === 'number') ? p1.w : width;
      const w2g = (p2 && typeof p2.w === 'number') ? p2.w : width;
      const wCg = (pCtrl && typeof pCtrl.w === 'number') ? pCtrl.w : (w1g + w2g) * 0.5;
      const r1g = Math.max(0.5, w1g * 0.5);
      const rCg = Math.max(0.5, wCg * 0.5);
      const r2g = Math.max(0.4, w2g * 0.5);
      const capG = Boolean(p2 && p2.capEnd);

      // Soft warm gold halo
      fillOffsetRibbon(
        ctx, p1, p2, cx, cy, hasCtrl, n1x, n1y, ncx, ncy, n2x, n2y,
        0, 0, 0,
        r1g * 1.24, r1g * 1.24, rCg * 1.24, rCg * 1.24, r2g * 1.24, r2g * 1.24,
        'rgba(184, 138, 36, 0.32)', 0.7, capG
      );
      // Organic metallic gold body
      fillOffsetRibbon(
        ctx, p1, p2, cx, cy, hasCtrl, n1x, n1y, ncx, ncy, n2x, n2y,
        0, 0, 0,
        r1g * (0.9 + sumiWaveLeft(p1.x, p1.y) * 0.45), r1g * (0.9 + sumiWaveRight(p1.x, p1.y) * 0.45),
        rCg * (0.9 + sumiWaveLeft(cx, cy) * 0.45), rCg * (0.9 + sumiWaveRight(cx, cy) * 0.45),
        r2g * (0.9 + sumiWaveLeft(p2.x, p2.y) * 0.45), r2g * (0.9 + sumiWaveRight(p2.x, p2.y) * 0.45),
        '#d8b038', 0.7, capG
      );
      // Shimmering brushed gold-leaf highlight filament
      const hiOff = width * 0.16;
      fillOffsetRibbon(
        ctx, p1, p2, cx, cy, hasCtrl, n1x, n1y, ncx, ncy, n2x, n2y,
        hiOff, hiOff, hiOff,
        Math.max(0.6, r1g * 0.28), Math.max(0.6, r1g * 0.28),
        Math.max(0.6, rCg * 0.28), Math.max(0.6, rCg * 0.28),
        Math.max(0.5, r2g * 0.24), Math.max(0.5, r2g * 0.24),
        '#fff0a8', 0.6, capG
      );

      // Gold leaf flecks
      const hash = detCoordHash(p1.x * 0.73, p2.y * 0.91, 5.2);
      if (hash > 0.30) {
        const gx = cx + ncx * ((hash - 0.5) * width * 1.45);
        const gy = cy + ncy * ((hash - 0.5) * width * 1.45);
        ctx.fillStyle = hash > 0.65 ? '#fff9d2' : '#cfa32b';
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(0.9, width * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      return;
    }

    // Continuous per-vertex widths (steady at selected size during live draw,
    // while preserving stored point widths on legacy samples & V2 shared strokes)
    const w1 = (p1 && typeof p1.w === 'number') ? p1.w : width;
    const w2 = (p2 && typeof p2.w === 'number') ? p2.w : width;
    const wCtrl = (pCtrl && typeof pCtrl.w === 'number') ? pCtrl.w : (w1 + w2) * 0.5;
    const wAvg = Math.max(1.2, (w1 + w2) * 0.5);

    const haloCtx = dualBuf ? dualBuf.haloCtx : ctx;
    const coreCtx = dualBuf ? dualBuf.coreCtx : ctx;
    const isUsuzumi = tool === 'usuzumi';
    const isShu = tool === 'shu';
    const haloColor = dualBuf
      ? (isShu ? '#9c1c0e' : '#181820')
      : (isShu ? 'rgba(188, 36, 18, 0.22)' : (isUsuzumi ? 'rgba(24, 24, 32, 0.09)' : 'rgba(24, 24, 32, 0.22)'));
    const coreColor = dualBuf
      ? (isShu ? '#c82e1a' : '#0c0c10')
      : (isShu ? '#c82e1a' : (isUsuzumi ? 'rgba(16, 16, 22, 0.24)' : '#0c0c10'));

    /**
     * Stamps a single high-density Splatter-DNA ink cluster at (sx, sy) with radius r
     * oriented along tangent angle `ang`:
     * - Organic irregular ink-blob core (dense & uninterrupted so every size draws cleanly)
     * - Layered directional teardrop ink shards (exact visual DNA of splat-engine.js)
     * - Subtle nearby micro-flecks so the stroke edge fuses seamlessly into the initial splatter
     */
    const stampSplatterCluster = (sx, sy, localW, ang, nx, ny, seedVal, isCap = false) => {
      const r = Math.max(0.8, localW * 0.5);
      const hBase = detCoordHash(sx * 0.89 + seedVal * 1.73, sy * 0.97 - seedVal * 1.31, 11.4);
      const h2 = detCoordHash(sx * 1.13 - seedVal * 0.61, sy * 0.79 + seedVal * 1.49, 23.7);

      // 1. Dense irregular organic ink-blob spine:
      //    Fine/small sizes stay continuously packed; medium/thick sizes modulate blob rhythm
      //    slightly so layered splatter shards & tiny Echizen Washi crevices breathe naturally
      //    inside the stroke (matching splat-engine's dense clusters instead of a solid marker bar!).
      const isFine = localW < 4.6;
      const isMedium = localW >= 4.6 && localW < 10.0;
      const isThick = localW >= 18.0;

      const organicBreath = 1 + (sumiWaveLeft(sx, sy) + sumiWaveRight(sx, sy)) * (isFine ? 0.14 : 0.34);
      const effR = r * organicBreath;

      const cosAng = Math.cos(ang);
      const sinAng = Math.sin(ang);

      const placeCoreBlob = isFine || isMedium || hBase > 0.24 || isCap;
      if (placeCoreBlob) {
        const bh = detCoordHash(sx + 17.3, sy - 13.7, seedVal * 0.37 + 5.1);
        const lateralShift = (bh - 0.5) * effR * (isFine ? 0.14 : (isThick ? 0.42 : 0.30));
        const fwdShift = (((bh * 7) % 1) - 0.5) * effR * 0.32;
        const bx = sx + nx * lateralShift + cosAng * fwdShift;
        const by = sy + ny * lateralShift + sinAng * fwdShift;

        const rxScale = isFine ? (0.94 + bh * 0.24) : (isThick ? (0.56 + bh * 0.32) : (0.68 + bh * 0.28));
        const ryScale = isFine ? (0.76 + ((bh * 11) % 1) * 0.22) : (isThick ? (0.36 + ((bh * 11) % 1) * 0.24) : (0.48 + ((bh * 11) % 1) * 0.22));
        const bRot = ang + (bh - 0.5) * (isFine ? 0.45 : 0.85);
        const jitter = isFine ? 0.22 : (isMedium ? 0.30 : 0.38);

        const rx = Math.max(0.75, effR * rxScale);
        const ry = Math.max(0.55, effR * ryScale);
        const haloScale = isUsuzumi ? 1.24 : 1.18;

        drawOrganicInkBlob(haloCtx, bx, by, rx * haloScale, ry * haloScale, bRot, haloColor, seedVal + 2.9, jitter);
        drawOrganicInkBlob(coreCtx, bx, by, rx, ry, bRot, coreColor, seedVal + 4.3, jitter);
      }

      // 2. Densely layered directional teardrop ink shards (exact splat-engine.js visual DNA!)
      //    Scales shard count & grain proportionally across all 4 sizes so 極細〜太筆 share one ink world.
      const shardCount = isFine ? 2 : (isMedium ? 3 : (isThick ? 6 : 5));
      const spreadFrac = isFine ? 0.56 : (isMedium ? 0.78 : (isThick ? 0.98 : 0.90));
      const angleSpread = isFine ? 0.20 : (isMedium ? 0.28 : (isThick ? 0.38 : 0.32));

      for (let k = 0; k < shardCount; k++) {
        const kh = detCoordHash(sx * 1.27 + k * 23.1, sy * 0.83 - k * 19.7, seedVal * 0.53 + k * 7.3);
        const kh2 = detCoordHash(sx * 0.77 - k * 11.9, sy * 1.19 + k * 17.3, seedVal * 0.41 + k * 3.9);

        // On thick strokes, skip ~14% of outer edge shards so crisp organic Washi notches appear
        // exactly like the edge of the initial splatter (while inner shards keep the line 100% solid!)
        const lane = shardCount === 1 ? 0 : ((k / (shardCount - 1)) * 2 - 1);
        if (isThick && Math.abs(lane) > 0.7 && kh < 0.16) continue;

        const latOff = (lane * spreadFrac + (kh - 0.5) * 0.38) * effR;
        const alongOff = (kh2 - 0.5) * effR * (isCap ? 0.45 : 0.85);

        const px = sx + nx * latOff + cosAng * alongOff;
        const py = sy + ny * latOff + sinAng * alongOff;

        // Mix forward & occasional reverse shards just like flung ink streaks
        const flipDir = !isFine && ((kh * 13) % 1) > 0.76 ? Math.PI : 0;
        const sAngle = ang + flipDir + (kh2 - 0.5) * 2 * angleSpread;

        const headR = isFine
          ? Math.max(0.55, r * (0.42 + kh * 0.32))
          : (isMedium
            ? Math.max(0.85, r * (0.28 + kh * 0.26))
            : Math.max(1.1, Math.min(3.9, r * (0.15 + kh * 0.17))));
        const sLen = isFine
          ? Math.max(2.2, headR * (2.6 + kh2 * 1.8))
          : Math.min(25.0, Math.max(4.0, headR * (3.4 + kh2 * 2.8)));
        const bend = (((kh * 19) % 1) - 0.5) * Math.min(4.8, sLen * 0.24);

        drawSplatSpike(
          coreCtx,
          px,
          py,
          headR,
          sLen,
          sAngle,
          bend,
          coreColor,
          headR >= 1.75 ? haloCtx : null,
          haloColor
        );
      }

      // 3. Subtle splatter-assimilated micro-flecks hugging the outer silhouette
      if (!isFine && hBase > (isMedium ? 0.58 : 0.34)) {
        const side = h2 > 0.5 ? 1 : -1;
        const gap = effR * (1.02 + ((hBase * 17) % 1) * (isThick ? 0.72 : 0.52));
        const fx = sx + nx * (side * gap) + cosAng * ((h2 - 0.5) * effR * 0.7);
        const fy = sy + ny * (side * gap) + sinAng * ((h2 - 0.5) * effR * 0.7);
        const fleckR = Math.max(0.55, Math.min(2.0, r * (0.10 + ((hBase * 29) % 1) * 0.11)));
        const fleckLen = Math.min(12.0, fleckR * (2.6 + ((h2 * 13) % 1) * 2.6));
        const fleckAng = ang + side * (0.04 + ((hBase * 23) % 1) * 0.28);

        drawSplatSpike(
          coreCtx,
          fx,
          fy,
          fleckR,
          fleckLen,
          fleckAng,
          (((h2 * 31) % 1) - 0.5) * 1.6,
          coreColor,
          null,
          null
        );

        if (localW >= 10 && ((hBase * 37) % 1) > 0.42) {
          const speckGap = gap + 1.8 + ((h2 * 41) % 1) * (r * 0.52);
          const mx = sx + nx * (side * speckGap);
          const my = sy + ny * (side * speckGap);
          const mr = Math.max(0.5, Math.min(1.4, r * 0.088));
          coreCtx.fillStyle = coreColor;
          coreCtx.beginPath();
          coreCtx.arc(mx, my, mr, 0, Math.PI * 2);
          coreCtx.fill();
        }
      }
    };

    // 1. Touch-Down / Single Tap: stamp one organic Splatter-DNA cluster (no artificial starburst spikes!)
    if (dist < 0.75) {
      const tapAng = detCoordHash(p1.x, p1.y, 1.7) * Math.PI * 2;
      const tnx = -Math.sin(tapAng);
      const tny = Math.cos(tapAng);
      stampSplatterCluster(p1.x, p1.y, w1, tapAng, tnx, tny, 0.5, true);
      ctx.restore();
      return;
    }

    // 2. March tightly along the quadratic Bezier spline stamping dense overlapping Splatter-DNA clusters
    const stepPx = Math.max(1.35, Math.min(4.2, wAvg * 0.24));
    const steps = Math.min(48, Math.max(1, Math.ceil(dist / stepPx)));
    const capEnd = Boolean(p2 && p2.capEnd);

    for (let i = 0; i < steps; i++) {
      const u = (i + 0.5) / steps;
      const mt = 1 - u;

      let sx;
      let sy;
      let tx;
      let ty;
      let localW;

      if (hasCtrl) {
        sx = mt * mt * p1.x + 2 * mt * u * cx + u * u * p2.x;
        sy = mt * mt * p1.y + 2 * mt * u * cy + u * u * p2.y;
        tx = 2 * mt * (cx - p1.x) + 2 * u * (p2.x - cx);
        ty = 2 * mt * (cy - p1.y) + 2 * u * (p2.y - cy);
        localW = mt * mt * w1 + 2 * mt * u * wCtrl + u * u * w2;
      } else {
        sx = p1.x + (p2.x - p1.x) * u;
        sy = p1.y + (p2.y - p1.y) * u;
        tx = p2.x - p1.x;
        ty = p2.y - p1.y;
        localW = w1 + (w2 - w1) * u;
      }

      const tLen = Math.hypot(tx, ty);
      let ang;
      let nx;
      let ny;
      if (tLen > 0.001) {
        ang = Math.atan2(ty, tx);
        nx = -ty / tLen;
        ny = tx / tLen;
      } else {
        ang = Math.atan2(-n2x, n2y);
        nx = n2x;
        ny = n2y;
      }

      const sDist = arcLen + u * dist;
      const stampIdx = Math.floor(sDist / stepPx);
      stampSplatterCluster(sx, sy, localW, ang, nx, ny, stampIdx * 1.13 + i * 0.17, capEnd && i === steps - 1);
    }

    ctx.restore();
  }

  /**
   * Converts raw stroke points into C1-continuous midpoint quadratic Bezier segments
   * with cumulative arc-length (`arcLen`) so live draw, undo/redo, timelapse replay,
   * and quiz playback produce 100% identical kasure ink depletion.
   */
  function buildSplineSegments(stroke) {
    const pts = stroke && stroke.points;
    if (!pts || pts.length === 0) return [];
    const tool = stroke.tool || 'sumi';
    const startPt0 = { x: pts[0].x, y: pts[0].y, w: pts[0].w, strokeStart: true, capEnd: pts.length === 1 };

    if (pts.length === 1) {
      return [{ tool, p1: startPt0, p2: startPt0, w: pts[0].w, pCtrl: null, nStart: null, nEnd: null, arcLen: 0 }];
    }
    if (pts.length === 2) {
      const n = computeUnitNormal(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
      const endPt = { x: pts[1].x, y: pts[1].y, w: pts[1].w, capEnd: true };
      return [
        { tool, p1: startPt0, p2: startPt0, w: pts[0].w, pCtrl: null, nStart: null, nEnd: null, arcLen: 0 },
        { tool, p1: pts[0], p2: endPt, w: pts[1].w, pCtrl: null, nStart: n, nEnd: n, arcLen: n.dist }
      ];
    }

    const segments = [
      // Preserve initial brush contact press ("起筆") identically to live pointerdown
      { tool, p1: startPt0, p2: startPt0, w: pts[0].w, pCtrl: null, nStart: null, nEnd: null, arcLen: 0 }
    ];
    const normals = [];
    const cumDists = [0];
    let runningDist = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const n = computeUnitNormal(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      normals.push(n);
      runningDist += n.dist;
      cumDists.push(runningDist);
    }

    // First half-segment: pts[0] -> midpoint(pts[0], pts[1])
    const firstMid = {
      x: (pts[0].x + pts[1].x) * 0.5,
      y: (pts[0].y + pts[1].y) * 0.5,
      w: (pts[0].w + pts[1].w) * 0.5
    };
    segments.push({
      tool,
      p1: pts[0],
      p2: firstMid,
      w: firstMid.w,
      pCtrl: null,
      nStart: normals[0],
      nEnd: normals[0],
      arcLen: cumDists[1] * 0.5
    });

    // Middle quadratic Bezier segments: mid(i-1, i) -> ctrl(pts[i]) -> mid(i, i+1)
    for (let i = 1; i < pts.length - 1; i++) {
      const m1 = {
        x: (pts[i - 1].x + pts[i].x) * 0.5,
        y: (pts[i - 1].y + pts[i].y) * 0.5,
        w: (pts[i - 1].w + pts[i].w) * 0.5
      };
      const m2 = {
        x: (pts[i].x + pts[i + 1].x) * 0.5,
        y: (pts[i].y + pts[i + 1].y) * 0.5,
        w: (pts[i].w + pts[i + 1].w) * 0.5
      };
      segments.push({
        tool,
        p1: m1,
        p2: m2,
        w: pts[i].w,
        pCtrl: pts[i],
        nStart: normals[i - 1],
        nEnd: normals[i],
        arcLen: cumDists[i]
      });
    }

    // Final half-segment: midpoint(last-1, last) -> pts[last] (with split-hair harai cap)
    const lastIdx = pts.length - 1;
    const lastMid = {
      x: (pts[lastIdx - 1].x + pts[lastIdx].x) * 0.5,
      y: (pts[lastIdx - 1].y + pts[lastIdx].y) * 0.5,
      w: (pts[lastIdx - 1].w + pts[lastIdx].w) * 0.5
    };
    const finalPt = {
      x: pts[lastIdx].x,
      y: pts[lastIdx].y,
      w: pts[lastIdx].w,
      capEnd: true
    };
    segments.push({
      tool,
      p1: lastMid,
      p2: finalPt,
      w: pts[lastIdx].w,
      pCtrl: null,
      nStart: normals[lastIdx - 1],
      nEnd: normals[lastIdx - 1],
      arcLen: cumDists[lastIdx]
    });

    return segments;
  }

  /**
   * Generates a deterministic seamless 256×256 Echizen Washi paper-tooth alpha mask.
   * When lightly subtracted (`destination-out`) from a stroke's masked core layer,
   * handmade bamboo laid lines & mulberry fibers subtly peek through the ink so drawn
   * strokes soak into the paper rather than sitting on top like flat digital vectors.
   */
  function buildWashiToothPattern(targetCtx) {
    if (typeof document === 'undefined' || !targetCtx || typeof targetCtx.createPattern !== 'function') {
      return null;
    }
    const tile = document.createElement('canvas');
    const tileSize = 256;
    tile.width = tileSize;
    tile.height = tileSize;
    const tCtx = tile.getContext('2d');
    const rand = createSeededRandom(808081);

    // Subtle horizontal sugeta (bamboo screen) laid ridges (period 6px matching splat-engine)
    tCtx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
    tCtx.lineWidth = 1;
    tCtx.beginPath();
    for (let y = 0; y < tileSize; y += 6) {
      tCtx.moveTo(0, y + 0.5);
      tCtx.lineTo(tileSize, y + 0.5);
    }
    tCtx.stroke();

    // Fine organic kozo mulberry pulp fibers (wrapped across tile edges for seamless tiling)
    tCtx.lineCap = 'round';
    for (let i = 0; i < 360; i++) {
      const x = rand() * tileSize;
      const y = rand() * tileSize;
      const len = 3 + rand() * 14;
      const ang = (rand() - 0.5) * 0.9 + (rand() > 0.7 ? Math.PI * 0.5 : 0);
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;
      tCtx.strokeStyle = `rgba(0, 0, 0, ${(0.16 + rand() * 0.42).toFixed(3)})`;
      tCtx.lineWidth = 0.55 + rand() * 0.85;
      tCtx.beginPath();
      tCtx.moveTo(x, y);
      tCtx.lineTo(ex, ey);
      tCtx.stroke();
    }

    // Microscopic dry-paper pulp tooth pores
    for (let p = 0; p < 240; p++) {
      const px = rand() * tileSize;
      const py = rand() * tileSize;
      const pr = 0.45 + rand() * 1.15;
      tCtx.fillStyle = `rgba(0, 0, 0, ${(0.18 + rand() * 0.46).toFixed(3)})`;
      tCtx.beginPath();
      tCtx.arc(px, py, pr, 0, Math.PI * 2);
      tCtx.fill();
    }

    return targetCtx.createPattern(tile, 'repeat');
  }

  class BrushEngine {
    constructor(drawCanvas, fxCanvas, splatEngine) {
      this.drawCanvas = drawCanvas;
      this.drawCtx = drawCanvas.getContext('2d');
      this.fxCanvas = fxCanvas;
      this.fxCtx = fxCanvas.getContext('2d');
      this.splatEngine = splatEngine;
      this.goldFxRafId = null;

      // Offscreen committed canvas for O(1) live-stroke cancellation & checkpointing
      this.committedCanvas = document.createElement('canvas');
      this.committedCanvas.width = CANVAS_SIZE;
      this.committedCanvas.height = CANVAS_SIZE;
      this.committedCtx = this.committedCanvas.getContext('2d');
      this.committedCount = 0;

      // Dedicated offscreen stroke buffers for seamless stroke-wide Sumi/Usuzumi/Shu compositing
      this.strokeBaseCanvas = document.createElement('canvas');
      this.strokeBaseCanvas.width = CANVAS_SIZE;
      this.strokeBaseCanvas.height = CANVAS_SIZE;
      this.strokeBaseCtx = this.strokeBaseCanvas.getContext('2d');

      this.strokeHaloCanvas = document.createElement('canvas');
      this.strokeHaloCanvas.width = CANVAS_SIZE;
      this.strokeHaloCanvas.height = CANVAS_SIZE;
      this.strokeHaloCtx = this.strokeHaloCanvas.getContext('2d');

      this.strokeCoreCanvas = document.createElement('canvas');
      this.strokeCoreCanvas.width = CANVAS_SIZE;
      this.strokeCoreCanvas.height = CANVAS_SIZE;
      this.strokeCoreCtx = this.strokeCoreCanvas.getContext('2d');

      // Reusable non-destructive Washi-tooth compositing scratch buffer
      // (prevents cumulative over-erasing across live pointer frames!)
      this.strokeMaskedCanvas = document.createElement('canvas');
      this.strokeMaskedCanvas.width = CANVAS_SIZE;
      this.strokeMaskedCanvas.height = CANVAS_SIZE;
      this.strokeMaskedCtx = this.strokeMaskedCanvas.getContext('2d');
      this.washiToothPattern = buildWashiToothPattern(this.strokeMaskedCtx);

      this.activeBufferedTool = null;
      this.bufferedInkDirty = false;

      // Sparse checkpoints: Map<strokeCount, HTMLCanvasElement>
      this.checkpoints = new Map();
    }

    clearFxCanvas() {
      this.fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      if (this.fxCanvas && typeof this.fxCanvas.width === 'number') {
        // Force GPU Canvas2D resource reallocation so Chromium Skia never retains a stale frame after clearRect
        this.fxCanvas.width = 1;
        this.fxCanvas.width = CANVAS_SIZE;
      }
    }

    clearAll() {
      this.drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      if (this.drawCanvas && typeof this.drawCanvas.width === 'number') {
        this.drawCanvas.width = 1;
        this.drawCanvas.width = CANVAS_SIZE;
      }
      this.clearFxCanvas();
      this.committedCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeBaseCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeHaloCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeCoreCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeMaskedCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.activeBufferedTool = null;
      this.bufferedInkDirty = false;
      this.committedCount = 0;
      this.checkpoints.clear();
    }

    flushBufferedInk(targetCtx = this.drawCtx) {
      if (!this.bufferedInkDirty || !this.activeBufferedTool) return false;
      this.compositeBufferedInkTo(targetCtx, this.activeBufferedTool, this.strokeBaseCanvas);
      this.bufferedInkDirty = false;
      return true;
    }

    compositeBufferedInkTo(targetCtx, tool, baseCanvas = null) {
      if (baseCanvas) {
        targetCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        targetCtx.drawImage(baseCanvas, 0, 0);
      }

      // Non-destructively apply Echizen Washi paper-tooth micro-grain ONCE onto masked buffer
      let coreSource = this.strokeCoreCanvas;
      if (this.washiToothPattern && this.strokeMaskedCtx) {
        const mCtx = this.strokeMaskedCtx;
        mCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        mCtx.globalCompositeOperation = 'source-over';
        mCtx.globalAlpha = 1.0;
        mCtx.drawImage(this.strokeCoreCanvas, 0, 0);
        mCtx.save();
        mCtx.globalCompositeOperation = 'destination-out';
        mCtx.globalAlpha = tool === 'usuzumi' ? 0.20 : 0.32;
        mCtx.fillStyle = this.washiToothPattern;
        mCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        mCtx.restore();
        coreSource = this.strokeMaskedCanvas;
      }

      targetCtx.save();
      if (tool === 'usuzumi') {
        targetCtx.globalAlpha = 0.11;
        targetCtx.drawImage(this.strokeHaloCanvas, 0, 0);
        targetCtx.globalAlpha = 0.29;
        targetCtx.drawImage(coreSource, 0, 0);
      } else {
        targetCtx.globalAlpha = 0.22;
        targetCtx.drawImage(this.strokeHaloCanvas, 0, 0);
        targetCtx.globalAlpha = 1.0;
        targetCtx.drawImage(coreSource, 0, 0);
      }
      targetCtx.restore();
    }

    renderSegment(p1, p2, tool, width, targetCtx = this.drawCtx, pCtrl = null, nStart = null, nEnd = null, arcLen = 0, deferComposite = false) {
      const canDualBuffer =
        targetCtx === this.drawCtx &&
        (tool === 'sumi' || tool === 'usuzumi' || tool === 'shu') &&
        this.strokeHaloCtx &&
        typeof this.strokeHaloCtx.drawImage === 'function';

      if (canDualBuffer) {
        const isStart = Boolean(p1 && p1.strokeStart) || this.activeBufferedTool !== tool;
        if (isStart) {
          if (this.bufferedInkDirty) {
            this.flushBufferedInk(this.drawCtx);
          }
          this.strokeBaseCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          this.strokeBaseCtx.drawImage(this.drawCanvas, 0, 0);
          this.strokeHaloCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          this.strokeCoreCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          this.activeBufferedTool = tool;
          this.bufferedInkDirty = false;
        }

        renderStrokeSegment(
          targetCtx,
          tool,
          p1,
          p2,
          width,
          this.splatEngine ? this.splatEngine.brightWashiPattern : null,
          this.splatEngine ? this.splatEngine.washiPattern : null,
          pCtrl,
          nStart,
          nEnd,
          { haloCtx: this.strokeHaloCtx, coreCtx: this.strokeCoreCtx },
          arcLen
        );

        const isCapEnd = Boolean(p2 && p2.capEnd);
        if (deferComposite && !isCapEnd) {
          this.bufferedInkDirty = true;
        } else {
          this.compositeBufferedInkTo(this.drawCtx, tool, this.strokeBaseCanvas);
          this.bufferedInkDirty = false;
        }

        if (isCapEnd) {
          this.activeBufferedTool = null;
        }
        return;
      }

      if (this.bufferedInkDirty && targetCtx === this.drawCtx) {
        this.flushBufferedInk(this.drawCtx);
      }
      this.activeBufferedTool = null;
      renderStrokeSegment(
        targetCtx,
        tool,
        p1,
        p2,
        width,
        this.splatEngine ? this.splatEngine.brightWashiPattern : null,
        this.splatEngine ? this.splatEngine.washiPattern : null,
        pCtrl,
        nStart,
        nEnd,
        null,
        arcLen
      );
    }

    /**
     * Incrementally renders the latest C1-continuous midpoint quadratic Bezier spline segment
     * during live pointer movement.
     */
    renderLiveSplineStep(pts, tool, targetCtx = this.drawCtx, arcLen = 0, deferComposite = false) {
      const len = pts ? pts.length : 0;
      if (len === 0) return;
      if (len === 1) {
        const startPt = { x: pts[0].x, y: pts[0].y, w: pts[0].w, strokeStart: true };
        this.renderSegment(startPt, startPt, tool, pts[0].w, targetCtx, null, null, null, 0, deferComposite);
        return;
      }
      if (len === 2) {
        const n0 = computeUnitNormal(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
        const mid = {
          x: (pts[0].x + pts[1].x) * 0.5,
          y: (pts[0].y + pts[1].y) * 0.5,
          w: (pts[0].w + pts[1].w) * 0.5
        };
        this.renderSegment(pts[0], mid, tool, mid.w, targetCtx, null, n0, n0, arcLen * 0.5, deferComposite);
        return;
      }

      const pA = pts[len - 3];
      const pB = pts[len - 2];
      const pC = pts[len - 1];
      const m1 = { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5, w: (pA.w + pB.w) * 0.5 };
      const m2 = { x: (pB.x + pC.x) * 0.5, y: (pB.y + pC.y) * 0.5, w: (pB.w + pC.w) * 0.5 };
      const n1 = computeUnitNormal(pA.x, pA.y, pB.x, pB.y);
      const n2 = computeUnitNormal(pB.x, pB.y, pC.x, pC.y);
      this.renderSegment(m1, m2, tool, pB.w, targetCtx, pB, n1, n2, Math.max(0, arcLen - n2.dist), deferComposite);
    }

    /**
     * Renders the closing half-segment from the last midpoint to the final point of a stroke.
     */
    renderLiveSplineTail(pts, tool, targetCtx = this.drawCtx, arcLen = 0) {
      const len = pts ? pts.length : 0;
      if (len === 1) {
        if (targetCtx === this.drawCtx) this.flushBufferedInk(this.drawCtx);
        this.activeBufferedTool = null;
        return;
      }
      if (len < 2) return;
      const pPrev = pts[len - 2];
      const pLast = pts[len - 1];
      const lastMid = {
        x: (pPrev.x + pLast.x) * 0.5,
        y: (pPrev.y + pLast.y) * 0.5,
        w: (pPrev.w + pLast.w) * 0.5
      };
      const finalPt = { x: pLast.x, y: pLast.y, w: pLast.w, capEnd: true };
      const nLast = computeUnitNormal(pPrev.x, pPrev.y, pLast.x, pLast.y);
      this.renderSegment(lastMid, finalPt, tool, pLast.w, targetCtx, null, nLast, nLast, arcLen, false);
    }

    renderWholeStroke(stroke, targetCtx = this.drawCtx) {
      const splineSegs = buildSplineSegments(stroke);
      if (splineSegs.length === 0) return;

      const tool = stroke.tool || 'sumi';
      if (
        (tool === 'sumi' || tool === 'usuzumi' || tool === 'shu') &&
        this.strokeHaloCtx &&
        typeof targetCtx.drawImage === 'function'
      ) {
        this.activeBufferedTool = null;
        this.strokeHaloCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        this.strokeCoreCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        const brightPat = this.splatEngine ? this.splatEngine.brightWashiPattern : null;
        const washiPat = this.splatEngine ? this.splatEngine.washiPattern : null;
        const dualBuf = { haloCtx: this.strokeHaloCtx, coreCtx: this.strokeCoreCtx };

        for (let i = 0; i < splineSegs.length; i++) {
          const seg = splineSegs[i];
          renderStrokeSegment(
            targetCtx,
            seg.tool,
            seg.p1,
            seg.p2,
            seg.w,
            brightPat,
            washiPat,
            seg.pCtrl,
            seg.nStart,
            seg.nEnd,
            dualBuf,
            seg.arcLen || 0
          );
        }

        this.compositeBufferedInkTo(targetCtx, tool, null);
        return;
      }

      for (let i = 0; i < splineSegs.length; i++) {
        const seg = splineSegs[i];
        this.renderSegment(seg.p1, seg.p2, seg.tool, seg.w, targetCtx, seg.pCtrl, seg.nStart, seg.nEnd, seg.arcLen || 0);
      }
    }

    /**
     * Syncs the newly completed stroke into the offscreen committed buffer
     * and saves periodic checkpoints for fast Undo.
     */
    syncCommittedFromDrawCanvas(strokeCount) {
      this.flushBufferedInk(this.drawCtx);
      this.activeBufferedTool = null;
      this.bufferedInkDirty = false;
      this.committedCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.committedCtx.drawImage(this.drawCanvas, 0, 0);
      this.committedCount = strokeCount;

      if (strokeCount > 0 && strokeCount % CHECKPOINT_STEP === 0) {
        let cpCanvas = this.checkpoints.get(strokeCount);
        if (!cpCanvas) {
          if (this.checkpoints.size >= MAX_CHECKPOINTS) {
            const oldestKey = this.checkpoints.keys().next().value;
            cpCanvas = this.checkpoints.get(oldestKey);
            this.checkpoints.delete(oldestKey);
          } else {
            cpCanvas = document.createElement('canvas');
            cpCanvas.width = CANVAS_SIZE;
            cpCanvas.height = CANVAS_SIZE;
          }
        }
        const cpCtx = cpCanvas.getContext('2d');
        cpCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        cpCtx.drawImage(this.drawCanvas, 0, 0);
        this.checkpoints.set(strokeCount, cpCanvas);
      }
    }

    /**
     * Restores drawCanvas from the nearest checkpoint (or committed buffer if count matches),
     * replaying only the remaining strokes.
     */
    redrawAllStrokes(strokes, forceFullReplay = false) {
      this.activeBufferedTool = null;
      this.bufferedInkDirty = false;
      const targetLen = strokes.length;

      if (targetLen === 0) {
        this.drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        this.committedCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        this.committedCount = 0;
        return;
      }

      if (!forceFullReplay && targetLen === this.committedCount) {
        this.drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        this.drawCtx.drawImage(this.committedCanvas, 0, 0);
        return;
      }

      // Prune any checkpoints beyond targetLen
      for (const k of Array.from(this.checkpoints.keys())) {
        if (k > targetLen) {
          this.checkpoints.delete(k);
        }
      }

      let startIdx = 0;
      this.drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      if (!forceFullReplay) {
        let bestCheckpointCount = 0;
        for (const k of this.checkpoints.keys()) {
          if (k <= targetLen && k > bestCheckpointCount) {
            bestCheckpointCount = k;
          }
        }
        if (bestCheckpointCount > 0) {
          const cpCanvas = this.checkpoints.get(bestCheckpointCount);
          this.drawCtx.drawImage(cpCanvas, 0, 0);
          startIdx = bestCheckpointCount;
        }
      } else {
        this.checkpoints.clear();
      }

      for (let i = startIdx; i < targetLen; i++) {
        this.renderWholeStroke(strokes[i], this.drawCtx);
      }

      this.syncCommittedFromDrawCanvas(targetLen);
    }

    renderDualBrushCursorFx(seg) {
      const fxCtx = this.fxCtx;
      fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      if (!seg) return;

      const x = seg.p2.x;
      const y = seg.p2.y;
      const dx = seg.p2.x - seg.p1.x;
      const dy = seg.p2.y - seg.p1.y;
      const moveDist = Math.hypot(dx, dy);

      let targetAngle = -Math.PI * 0.34;
      if (moveDist > 0.8) {
        const leanX = Math.max(-0.35, Math.min(0.35, -dx * 0.018));
        const leanY = Math.max(-0.22, Math.min(0.22, -dy * 0.014));
        targetAngle = -Math.PI * 0.34 + leanX + leanY;
      }
      if (typeof this._lastBrushHandleAngle !== 'number') {
        this._lastBrushHandleAngle = targetAngle;
      } else {
        this._lastBrushHandleAngle = this._lastBrushHandleAngle * 0.72 + targetAngle * 0.28;
      }
      const handleAngle = this._lastBrushHandleAngle;

      fxCtx.save();
      const rad = Math.max(11, (seg.w || 10) * 1.55);
      const grad = fxCtx.createRadialGradient(x, y, 1, x, y, rad);
      if (seg.tool === 'gold') {
        grad.addColorStop(0, 'rgba(255, 242, 166, 0.92)');
        grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
      } else if (seg.tool === 'shu') {
        grad.addColorStop(0, 'rgba(224, 54, 30, 0.88)');
        grad.addColorStop(1, 'rgba(186, 36, 18, 0)');
      } else if (seg.tool === 'white') {
        grad.addColorStop(0, 'rgba(246, 239, 224, 0.90)');
        grad.addColorStop(1, 'rgba(241, 233, 217, 0)');
      } else if (seg.tool === 'usuzumi') {
        grad.addColorStop(0, 'rgba(38, 36, 44, 0.56)');
        grad.addColorStop(1, 'rgba(24, 24, 32, 0)');
      } else {
        grad.addColorStop(0, 'rgba(217, 56, 30, 0.68)');
        grad.addColorStop(1, 'rgba(12, 12, 16, 0)');
      }
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.arc(x, y, rad, 0, Math.PI * 2);
      fxCtx.fill();

      const ux = Math.cos(handleAngle);
      const uy = Math.sin(handleAngle);
      const nx = -uy;
      const ny = ux;
      const ferruleDist = 18;
      const handleLen = 74;
      const fx = x + ux * ferruleDist;
      const fy = y + uy * ferruleDist;
      const hx = x + ux * handleLen;
      const hy = y + uy * handleLen;

      fxCtx.fillStyle = seg.tool === 'gold'
        ? 'rgba(216, 176, 56, 0.9)'
        : (seg.tool === 'shu'
          ? 'rgba(202, 46, 26, 0.92)'
          : (seg.tool === 'white' ? 'rgba(244, 237, 222, 0.94)' : 'rgba(18, 18, 24, 0.88)'));
      fxCtx.beginPath();
      fxCtx.moveTo(x, y);
      fxCtx.lineTo(fx + nx * 4.5, fy + ny * 4.5);
      fxCtx.lineTo(fx - nx * 4.5, fy - ny * 4.5);
      fxCtx.closePath();
      fxCtx.fill();

      fxCtx.strokeStyle = 'rgba(58, 36, 20, 0.82)';
      fxCtx.lineWidth = 6.5;
      fxCtx.lineCap = 'round';
      fxCtx.beginPath();
      fxCtx.moveTo(fx, fy);
      fxCtx.lineTo(hx, hy);
      fxCtx.stroke();

      fxCtx.strokeStyle = 'rgba(217, 56, 30, 0.9)';
      fxCtx.lineWidth = 3;
      fxCtx.beginPath();
      fxCtx.moveTo(fx + nx * 4, fy + ny * 4);
      fxCtx.lineTo(fx - nx * 4, fy - ny * 4);
      fxCtx.stroke();

      fxCtx.restore();
    }

    cancelGoldFx() {
      if (this.goldFxRafId !== null) {
        cancelAnimationFrame(this.goldFxRafId);
        this.goldFxRafId = null;
      }
      this.clearFxCanvas();
    }

    runGoldPowderShowerAnimation(seed, soundEngine) {
      this.cancelGoldFx();
      const fxCtx = this.fxCtx;

      const particles = [];
      const rand = createSeededRandom(seed + 333);
      for (let i = 0; i < 95; i++) {
        particles.push({
          x: rand() * CANVAS_SIZE,
          y: -20 - rand() * CANVAS_SIZE * 0.6,
          vx: (rand() - 0.5) * 2.5,
          vy: 14 + rand() * 14,
          r: 1.8 + rand() * 3.6,
          bright: rand() > 0.45
        });
      }

      if (soundEngine) {
        soundEngine.playGoldShimmerSound();
      }
      const start = performance.now();
      const duration = 680;

      const step = (now) => {
        const p = Math.min(1, (now - start) / duration);
        fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        const alpha = p < 0.7 ? 0.9 : (1 - p) / 0.3;
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          pt.x += pt.vx;
          pt.y += pt.vy;
          fxCtx.fillStyle = pt.bright
            ? `rgba(255, 246, 190, ${alpha})`
            : `rgba(212, 175, 55, ${alpha})`;
          fxCtx.beginPath();
          fxCtx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          fxCtx.fill();
        }

        if (p < 1) {
          this.goldFxRafId = requestAnimationFrame(step);
        } else {
          this.clearFxCanvas();
          this.goldFxRafId = null;
        }
      };

      this.goldFxRafId = requestAnimationFrame(step);
    }
  }

  exports.renderStrokeSegment = renderStrokeSegment;
  exports.buildSplineSegments = buildSplineSegments;
  exports.BrushEngine = BrushEngine;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
