/**
 * 墨見立 SUMI-MITATE — Brush Stroke, Checkpoint Cache & FX Engine
 * Handles Sumi, Usuzumi, Gold, White Correction Fluid, and Self-Line Eraser
 * with trig-free normal vectors, batched bristle paths, and checkpointed Undo/Redo.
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
   * Spatial coordinate waves that depend strictly on canvas (x, y).
   * Because adjacent spline segments share the exact midpoint coordinates (m2.x, m2.y),
   * evaluating left/right edge waves at m2 produces 100% identical boundary vertices
   * on both sides of every segment join — giving organic, splatter-like liquid contours
   * with zero seams and zero circular cap beading.
   */
  function sumiWaveLeft(x, y) {
    return (
      Math.sin(x * 0.039 + y * 0.033) * 0.16 +
      Math.cos(x * 0.108 - y * 0.089 + 1.1) * 0.11 +
      Math.sin(x * 0.245 - y * 0.212 + 2.4) * 0.06
    );
  }

  function sumiWaveRight(x, y) {
    return (
      Math.cos(x * 0.042 - y * 0.047 + 0.7) * 0.16 +
      Math.sin(x * 0.116 + y * 0.084 + 2.1) * 0.11 +
      Math.cos(x * 0.236 + y * 0.194 - 0.9) * 0.06
    );
  }

  function detCoordHash(x, y, salt) {
    const v = Math.sin(x * 12.9898 + y * 78.233 + salt * 37.719) * 43758.5453;
    return v - Math.floor(v);
  }

  /**
   * Draws an organic, multi-lobed splashed ink drop (matching splat-engine.js's
   * smooth closed midpoint quadratic Bezier silhouette) for initial brush contact ("起筆")
   * and single-tap ink blotches.
   */
  function drawOrganicInkDrop(ctx, cx, cy, baseRadius, fillStyle, phaseSeed = 0) {
    if (baseRadius <= 0.25) return;
    const lobes = 12;
    const pts = [];
    const wobbleAmp = baseRadius < 2.8 ? 0.08 : 0.18;
    for (let i = 0; i < lobes; i++) {
      const ang = (i / lobes) * Math.PI * 2;
      const h = detCoordHash(cx + i * 3.1, cy - i * 2.7, phaseSeed + i);
      const wave = 1 + (h - 0.5) * 2 * wobbleAmp + Math.sin(ang * 3 + cx * 0.07 + phaseSeed) * (wobbleAmp * 0.45);
      const r = Math.max(0.35, baseRadius * wave);
      pts.push({
        x: cx + Math.cos(ang) * r,
        y: cy + Math.sin(ang) * r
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
   * Draws a curved, razor-tipped ink teardrop / bristle spike matching splat-engine.js's
   * `drawDirectionalTeardropWithNijimi` silhouette (wide wet base at `x, y`, sharp curved tip
   * extending `length` pixels in `tipAngle` direction).
   */
  function drawSplatSpike(ctx, baseX, baseY, baseRadius, length, tipAngle, bend, fillStyle, haloCtx = null, haloFillStyle = null) {
    if (baseRadius <= 0.25 || length <= 0.8) return;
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
      const ctrlLx = baseX + cos * (len * 0.42) + nx * (r * 0.58 + bend * 0.45);
      const ctrlLy = baseY + sin * (len * 0.42) + ny * (r * 0.58 + bend * 0.45);
      const ctrlRx = baseX + cos * (len * 0.42) - nx * (r * 0.58 - bend * 0.45);
      const ctrlRy = baseY + sin * (len * 0.42) - ny * (r * 0.58 - bend * 0.45);

      target.beginPath();
      target.moveTo(sideLx, sideLy);
      target.quadraticCurveTo(ctrlLx, ctrlLy, tipX, tipY);
      target.quadraticCurveTo(ctrlRx, ctrlRy, sideRx, sideRy);
      target.quadraticCurveTo(backX, backY, sideLx, sideLy);
      target.closePath();
      target.fill();
    };

    if (haloCtx && haloFillStyle && baseRadius >= 0.9) {
      haloCtx.fillStyle = haloFillStyle;
      trace(haloCtx, 1.32, 1.10);
    }
    ctx.fillStyle = fillStyle;
    trace(ctx, 1.0, 1.0);
  }

  /**
   * Fills a C1-continuous, miter-corrected quadratic Bezier ribbon between p1 and p2.
   * Uses pure vertex-local widths so shared midpoints match 100% identically across segments.
   */
  function fillOrganicRibbon(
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
    rL1,
    rR1,
    rLc,
    rRc,
    rL2,
    rR2,
    fillStyle,
    seamPad = 0.8,
    capEnd = false
  ) {
    // Forward unit tangent at p2 (perpendicular to unit normal n2 = (-dy/d, dx/d) => tangent = (n2y, -n2x))
    const tx = n2y;
    const ty = -n2x;
    const endExtend = capEnd ? 0 : seamPad;
    const ex2 = p2.x + tx * endExtend;
    const ey2 = p2.y + ty * endExtend;

    const l1x = p1.x - n1x * rL1;
    const l1y = p1.y - n1y * rL1;
    const lcx = cx - ncx * rLc;
    const lcy = cy - ncy * rLc;
    const l2x = ex2 - n2x * rL2;
    const l2y = ey2 - n2y * rL2;

    const r2x = ex2 + n2x * rR2;
    const r2y = ey2 + n2y * rR2;
    const rcx = cx + ncx * rRc;
    const rcy = cy + ncy * rRc;
    const r1x = p1.x + n1x * rR1;
    const r1y = p1.y + n1y * rR1;

    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(l1x, l1y);
    if (hasCtrl) {
      ctx.quadraticCurveTo(lcx, lcy, l2x, l2y);
    } else {
      ctx.lineTo(l2x, l2y);
    }

    if (capEnd && (rL2 + rR2) > 0.9) {
      const capReach = (rL2 + rR2) * 0.46;
      ctx.quadraticCurveTo(p2.x + tx * capReach, p2.y + ty * capReach, r2x, r2y);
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
   * spline segment (p1 -> pCtrl -> p2) with splatter-assimilated Sumi & Usuzumi ink physics.
   * When `dualBuf` (`{ haloCtx, coreCtx }`) is provided by BrushEngine, draws 100% opaque
   * silhouettes onto the stroke's halo & core layers so stroke-wide compositing eliminates
   * ALL segment overlap banding and half-moon caps.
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
    dualBuf = null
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
      const pat = brightWashiPattern || washiPattern || '#faf8f2';
      ctx.strokeStyle = pat;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = width * 1.14;
      ctx.beginPath();
      tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.lineWidth = width;
      ctx.beginPath();
      tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
      ctx.stroke();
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
      ctx.strokeStyle = 'rgba(184, 138, 36, 0.35)';
      ctx.lineWidth = width * 1.24;
      ctx.beginPath();
      tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
      ctx.stroke();

      ctx.strokeStyle = '#d8b038';
      ctx.lineWidth = width * 0.85;
      ctx.beginPath();
      tracePathOrQuad(ctx, p1.x, p1.y, p2.x, p2.y, cx, cy, hasCtrl);
      ctx.stroke();

      const highlightOffset = width * 0.16;
      ctx.strokeStyle = '#fff0a8';
      ctx.lineWidth = Math.max(1.2, width * 0.32);
      ctx.beginPath();
      tracePathOrQuad(
        ctx,
        p1.x + n1x * highlightOffset,
        p1.y + n1y * highlightOffset,
        p2.x + n2x * highlightOffset,
        p2.y + n2y * highlightOffset,
        cx + ncx * highlightOffset,
        cy + ncy * highlightOffset,
        hasCtrl
      );
      ctx.stroke();

      const hash = Math.abs(Math.sin(p1.x * 0.19 + p1.y * 0.31));
      if (hash > 0.35) {
        const gx = p2.x + (hash - 0.5) * width * 1.2;
        const gy = p2.y + ((hash * 7) % 1 - 0.5) * width * 1.2;
        ctx.fillStyle = hash > 0.68 ? '#fff9d2' : '#cfa32b';
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(1.0, width * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      return;
    }

    // Continuous per-vertex widths for silky brush tapering across segment midpoints
    const w1 = (p1 && typeof p1.w === 'number') ? p1.w : width;
    const w2 = (p2 && typeof p2.w === 'number') ? p2.w : width;
    const wCtrl = (pCtrl && typeof pCtrl.w === 'number') ? pCtrl.w : (w1 + w2) * 0.5;
    const wAvg = (w1 + w2) * 0.5;
    const capEnd = Boolean(p2 && p2.capEnd);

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
    const seamPad = dualBuf || !isUsuzumi ? 0.85 : 0.06;

    // 1. Stationary Contact ("起筆" / Single-Tap Blotch): organic splashed ink drop + spikes
    if (dist < 0.75) {
      const r0 = Math.max(0.85, w1 * 0.54);
      const haloScale = isUsuzumi ? 1.32 : 1.22;
      drawOrganicInkDrop(haloCtx, p1.x, p1.y, r0 * haloScale, haloColor, 2.3);
      drawOrganicInkDrop(coreCtx, p1.x, p1.y, r0 * 1.04, coreColor, 0.5);

      if (w1 >= 7.0) {
        const spikeN = w1 >= 16 ? 3 : 2;
        for (let s = 0; s < spikeN; s++) {
          const hSat = detCoordHash(p1.x + s * 11.3, p1.y - s * 7.9, 9.1 + s);
          if (hSat > 0.28) {
            const ang = hSat * Math.PI * 2;
            const anchorR = r0 * 0.55;
            const spikeLen = r0 * (0.95 + ((hSat * 7) % 1) * 1.15);
            const bend = (((hSat * 13) % 1) - 0.5) * r0 * 0.55;
            drawSplatSpike(
              coreCtx,
              p1.x + Math.cos(ang) * anchorR,
              p1.y + Math.sin(ang) * anchorR,
              Math.max(0.75, r0 * 0.28),
              spikeLen,
              ang,
              bend,
              coreColor,
              haloCtx,
              haloColor
            );
          }
        }
      }
      ctx.restore();
      return;
    }

    // Spatial organic edge modulation (100% seamless across shared midpoints because
    // both width and wave evaluate strictly at the shared vertex coordinates!)
    const amp1 = Math.min(1.0, Math.max(0.32, w1 / 9.5));
    const ampc = Math.min(1.0, Math.max(0.32, wCtrl / 9.5));
    const amp2 = Math.min(1.0, Math.max(0.32, w2 / 9.5));

    const wl1 = 1 + sumiWaveLeft(p1.x, p1.y) * amp1;
    const wr1 = 1 + sumiWaveRight(p1.x, p1.y) * amp1;
    const wlc = 1 + sumiWaveLeft(cx, cy) * ampc;
    const wrc = 1 + sumiWaveRight(cx, cy) * ampc;
    const wl2 = 1 + sumiWaveLeft(p2.x, p2.y) * amp2;
    const wr2 = 1 + sumiWaveRight(p2.x, p2.y) * amp2;

    // Miter-corrected control-point radius prevents outer-curve pinching on tight turns
    const miter = hasCtrl ? Math.min(1.38, 2 / Math.max(1.45, ncLen)) : 1.0;

    const r1 = Math.max(0.42, w1 * 0.5);
    const rc = Math.max(0.42, wCtrl * 0.5) * miter;
    const r2 = Math.max(0.32, w2 * 0.5);

    const speedFactor = Math.min(1, Math.max(0, (dist - 10) / 26));
    const fwdAngle = Math.atan2(-n2x, n2y);

    // A. Outer wet nijimi bleed ribbon (wider on diluted usuzumi water wash)
    const nijimiScale = isUsuzumi ? 1.32 : 1.20;
    fillOrganicRibbon(
      haloCtx, p1, p2, cx, cy, hasCtrl, n1x, n1y, ncx, ncy, n2x, n2y,
      r1 * wl1 * nijimiScale, r1 * wr1 * nijimiScale,
      rc * wlc * nijimiScale, rc * wrc * nijimiScale,
      r2 * wl2 * nijimiScale, r2 * wr2 * nijimiScale,
      haloColor,
      dualBuf ? 0.9 : 0.04,
      capEnd
    );

    // B. Primary organic liquid ink core ribbon (100% vertex-continuous — zero segment notches!)
    fillOrganicRibbon(
      coreCtx, p1, p2, cx, cy, hasCtrl, n1x, n1y, ncx, ncy, n2x, n2y,
      r1 * wl1, r1 * wr1,
      rc * wlc, rc * wrc,
      r2 * wl2, r2 * wr2,
      coreColor,
      seamPad,
      capEnd
    );

    // C. Continuous wandering bristle filament (purely coordinate-driven offset so adjacent
    //    segments connect seamlessly while adding authentic hand-brushed asymmetry)
    if (wAvg >= 4.8) {
      const filSwell1 = Math.sin(p1.x * 0.071 - p1.y * 0.063) * 1.18;
      const filSwellC = Math.sin(cx * 0.071 - cy * 0.063) * 1.18;
      const filSwell2 = Math.sin(p2.x * 0.071 - p2.y * 0.063) * 1.18;
      const fHalf1 = r1 * 0.24;
      const fHalfC = rc * 0.24;
      const fHalf2 = r2 * 0.24;
      fillOrganicRibbon(
        coreCtx, p1, p2, cx, cy, hasCtrl, n1x, n1y, ncx, ncy, n2x, n2y,
        fHalf1 - r1 * filSwell1 * 0.65, fHalf1 + r1 * filSwell1 * 0.65,
        fHalfC - rc * filSwellC * 0.65, fHalfC + rc * filSwellC * 0.65,
        fHalf2 - r2 * filSwell2 * 0.65, fHalf2 + r2 * filSwell2 * 0.65,
        coreColor,
        seamPad,
        false
      );
    }

    // D. Splatter-Assimilated Texture ("バーンってやった墨のテイスト"):
    //    Irregular liquid ink blotch swells + curved razor-sharp directional bristle spikes
    //    + flying satellite ink teardrops (suppressed on size 3 fine detail brush!)
    if (wAvg >= 5.2 && dist > 2.2) {
      const texHash = detCoordHash(p1.x * 1.17 + p2.x * 0.83, p1.y * 0.91 + p2.y * 1.09, 17.3);

      // D1. Irregular pooled liquid ink blob fused off-center along medium/thick strokes
      if (wAvg >= 8.0 && texHash > 0.44) {
        const bSide = ((texHash * 11) % 1) > 0.5 ? 1 : -1;
        const bOff = (rc * (0.28 + ((texHash * 7) % 1) * 0.48)) * bSide;
        const bRad = rc * (0.58 + ((texHash * 19) % 1) * 0.46);
        const bx = cx + ncx * bOff;
        const by = cy + ncy * bOff;
        drawOrganicInkDrop(haloCtx, bx, by, bRad * (isUsuzumi ? 1.28 : 1.18), haloColor, texHash * 10);
        drawOrganicInkDrop(coreCtx, bx, by, bRad, coreColor, texHash * 6.3);
      }

      // D2. Attached splat-engine bristle spikes flaring outward along brush momentum
      const spikeDensity = Math.max(1, Math.min(3, Math.ceil(dist / 9.5)));
      for (let k = 0; k < spikeDensity; k++) {
        const kh = detCoordHash(p1.x + k * 19.7, p2.y - k * 13.1, 29.4 + k);
        const spikeThresh = wAvg >= 10 ? 0.30 : 0.52;
        if (kh > spikeThresh) {
          const u = (k + 0.35 + ((kh * 5) % 1) * 0.3) / spikeDensity;
          const mt = 1 - u;
          const bx = hasCtrl
            ? (mt * mt * p1.x + 2 * mt * u * cx + u * u * p2.x)
            : (p1.x + (p2.x - p1.x) * u);
          const by = hasCtrl
            ? (mt * mt * p1.y + 2 * mt * u * cy + u * u * p2.y)
            : (p1.y + (p2.y - p1.y) * u);
          const side = ((kh * 17) % 1) > 0.5 ? 1 : -1;
          const localR = r1 * (1 - u) + r2 * u;
          const anchorDist = localR * (0.48 + ((kh * 13) % 1) * 0.36);
          const flareAngle = fwdAngle + side * (0.14 + ((kh * 23) % 1) * 0.52);
          const spikeLen = (3.5 + wAvg * (0.48 + ((kh * 31) % 1) * 0.78)) * (0.82 + speedFactor * 0.55);
          const spikeBaseR = Math.max(0.75, Math.min(3.6, localR * (0.22 + ((kh * 19) % 1) * 0.22)));
          const bend = ((((kh * 37) % 1) - 0.5) * 2) * (spikeLen * 0.22);

          drawSplatSpike(
            coreCtx,
            bx + ncx * (side * anchorDist),
            by + ncy * (side * anchorDist),
            spikeBaseR,
            spikeLen,
            flareAngle,
            bend,
            coreColor,
            haloCtx,
            haloColor
          );
        }
      }

      // D3. Flying satellite ink teardrops & fine sumi mist specks outside the stroke edge
      const flyHash = detCoordHash(p2.x * 1.41 - p1.y * 0.73, p1.x * 0.67 + p2.y * 1.29, 43.9);
      const flyThresh = wAvg >= 10 ? (dist > 10 ? 0.36 : 0.50) : 0.64;
      if (flyHash > flyThresh) {
        const side = ((flyHash * 19) % 1) > 0.5 ? 1 : -1;
        const edgeR = side > 0 ? (rc * wrc) : (rc * wlc);
        const radialGap = edgeR + 2.2 + ((flyHash * 29) % 1) * (wAvg * 0.85 + speedFactor * 9.5);
        const sx = cx + ncx * (side * radialGap);
        const sy = cy + ncy * (side * radialGap);
        const dropR = Math.max(0.7, Math.min(2.7, wAvg * (0.07 + ((flyHash * 31) % 1) * 0.09)));
        const dropLen = dropR * (2.2 + ((flyHash * 13) % 1) * 2.4 + speedFactor * 1.6);
        const dropAng = fwdAngle + side * (0.10 + ((flyHash * 17) % 1) * 0.48);

        drawSplatSpike(
          coreCtx,
          sx,
          sy,
          dropR,
          dropLen,
          dropAng,
          (((flyHash * 23) % 1) - 0.5) * 2.5,
          coreColor,
          dropR >= 1.3 ? haloCtx : null,
          haloColor
        );

        // Extra tiny round sumi mist speck for medium/thick brushes
        if (wAvg >= 9 && ((flyHash * 41) % 1) > 0.42) {
          const speckDist = radialGap + 3.5 + ((flyHash * 47) % 1) * (wAvg * 0.65);
          const mx = p2.x + n2x * (side * speckDist);
          const my = p2.y + n2y * (side * speckDist);
          const mr = Math.max(0.65, Math.min(1.65, wAvg * 0.065));
          coreCtx.fillStyle = coreColor;
          coreCtx.beginPath();
          coreCtx.arc(mx, my, mr, 0, Math.PI * 2);
          coreCtx.fill();
        }
      }
    }

    ctx.restore();
  }

  /**
   * Converts raw stroke points into C1-continuous midpoint quadratic Bezier segments
   * for silky-smooth curves without polygonal corners or bristle gaps.
   */
  function buildSplineSegments(stroke) {
    const pts = stroke && stroke.points;
    if (!pts || pts.length === 0) return [];
    const tool = stroke.tool || 'sumi';
    const startPt0 = { x: pts[0].x, y: pts[0].y, w: pts[0].w, strokeStart: true, capEnd: pts.length === 1 };

    if (pts.length === 1) {
      return [{ tool, p1: startPt0, p2: startPt0, w: pts[0].w, pCtrl: null, nStart: null, nEnd: null }];
    }
    if (pts.length === 2) {
      const n = computeUnitNormal(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
      const endPt = { x: pts[1].x, y: pts[1].y, w: pts[1].w, capEnd: true };
      return [
        { tool, p1: startPt0, p2: startPt0, w: pts[0].w, pCtrl: null, nStart: null, nEnd: null },
        { tool, p1: pts[0], p2: endPt, w: pts[1].w, pCtrl: null, nStart: n, nEnd: n }
      ];
    }

    const segments = [
      // Preserve initial brush contact dot ("起筆") identically to live pointerdown
      { tool, p1: startPt0, p2: startPt0, w: pts[0].w, pCtrl: null, nStart: null, nEnd: null }
    ];
    const normals = [];
    for (let i = 0; i < pts.length - 1; i++) {
      normals.push(computeUnitNormal(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y));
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
      nEnd: normals[0]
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
        nEnd: normals[i]
      });
    }

    // Final half-segment: midpoint(last-1, last) -> pts[last] (with smooth rounded end cap)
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
      nEnd: normals[lastIdx - 1]
    });

    return segments;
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

      // Dedicated offscreen stroke buffers for seamless stroke-wide Sumi & Usuzumi compositing
      // (eliminates 100% of segment-overlap stripes, nijimi double-darkening, and half-moon caps)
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

      this.activeBufferedTool = null;

      // Sparse checkpoints: Map<strokeCount, HTMLCanvasElement>
      this.checkpoints = new Map();
    }

    clearAll() {
      this.drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.committedCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeBaseCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeHaloCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.strokeCoreCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.activeBufferedTool = null;
      this.committedCount = 0;
      this.checkpoints.clear();
    }

    compositeBufferedInkTo(targetCtx, tool, baseCanvas = null) {
      if (baseCanvas) {
        targetCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        targetCtx.drawImage(baseCanvas, 0, 0);
      }
      targetCtx.save();
      if (tool === 'usuzumi') {
        targetCtx.globalAlpha = 0.105;
        targetCtx.drawImage(this.strokeHaloCanvas, 0, 0);
        targetCtx.globalAlpha = 0.275;
        targetCtx.drawImage(this.strokeCoreCanvas, 0, 0);
      } else {
        targetCtx.globalAlpha = 0.22;
        targetCtx.drawImage(this.strokeHaloCanvas, 0, 0);
        targetCtx.globalAlpha = 1.0;
        targetCtx.drawImage(this.strokeCoreCanvas, 0, 0);
      }
      targetCtx.restore();
    }

    renderSegment(p1, p2, tool, width, targetCtx = this.drawCtx, pCtrl = null, nStart = null, nEnd = null) {
      const canDualBuffer =
        targetCtx === this.drawCtx &&
        (tool === 'sumi' || tool === 'usuzumi' || tool === 'shu') &&
        this.strokeHaloCtx &&
        typeof this.strokeHaloCtx.drawImage === 'function';

      if (canDualBuffer) {
        const isStart = Boolean(p1 && p1.strokeStart) || this.activeBufferedTool !== tool;
        if (isStart) {
          this.strokeBaseCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          this.strokeBaseCtx.drawImage(this.drawCanvas, 0, 0);
          this.strokeHaloCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          this.strokeCoreCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          this.activeBufferedTool = tool;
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
          { haloCtx: this.strokeHaloCtx, coreCtx: this.strokeCoreCtx }
        );

        this.compositeBufferedInkTo(this.drawCtx, tool, this.strokeBaseCanvas);

        if (p2 && p2.capEnd) {
          this.activeBufferedTool = null;
        }
        return;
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
        null
      );
    }

    /**
     * Incrementally renders the latest C1-continuous midpoint quadratic Bezier spline segment
     * during live pointer movement.
     */
    renderLiveSplineStep(pts, tool, targetCtx = this.drawCtx) {
      const len = pts ? pts.length : 0;
      if (len === 0) return;
      if (len === 1) {
        const startPt = { x: pts[0].x, y: pts[0].y, w: pts[0].w, strokeStart: true };
        this.renderSegment(startPt, startPt, tool, pts[0].w, targetCtx);
        return;
      }
      if (len === 2) {
        const n0 = computeUnitNormal(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
        const mid = {
          x: (pts[0].x + pts[1].x) * 0.5,
          y: (pts[0].y + pts[1].y) * 0.5,
          w: (pts[0].w + pts[1].w) * 0.5
        };
        this.renderSegment(pts[0], mid, tool, mid.w, targetCtx, null, n0, n0);
        return;
      }

      const pA = pts[len - 3];
      const pB = pts[len - 2];
      const pC = pts[len - 1];
      const m1 = { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5, w: (pA.w + pB.w) * 0.5 };
      const m2 = { x: (pB.x + pC.x) * 0.5, y: (pB.y + pC.y) * 0.5, w: (pB.w + pC.w) * 0.5 };
      const n1 = computeUnitNormal(pA.x, pA.y, pB.x, pB.y);
      const n2 = computeUnitNormal(pB.x, pB.y, pC.x, pC.y);
      this.renderSegment(m1, m2, tool, pB.w, targetCtx, pB, n1, n2);
    }

    /**
     * Renders the closing half-segment from the last midpoint to the final point of a stroke.
     */
    renderLiveSplineTail(pts, tool, targetCtx = this.drawCtx) {
      const len = pts ? pts.length : 0;
      if (len === 1) {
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
      this.renderSegment(lastMid, finalPt, tool, pLast.w, targetCtx, null, nLast, nLast);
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
            dualBuf
          );
        }

        this.compositeBufferedInkTo(targetCtx, tool, null);
        return;
      }

      for (let i = 0; i < splineSegs.length; i++) {
        const seg = splineSegs[i];
        this.renderSegment(seg.p1, seg.p2, seg.tool, seg.w, targetCtx, seg.pCtrl, seg.nStart, seg.nEnd);
      }
    }

    /**
     * Syncs the newly completed stroke into the offscreen committed buffer
     * and saves periodic checkpoints for fast Undo.
     */
    syncCommittedFromDrawCanvas(strokeCount) {
      this.activeBufferedTool = null;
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

      // Base resting angle (-62 deg) tilted dynamically by stroke movement vector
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
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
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

      // Draw tapered calligraphy bristle cone ("穂先") + bamboo handle ("筆軸")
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

      // Bristle cone from tip (x,y) to ferrule (fx,fy)
      fxCtx.fillStyle = seg.tool === 'gold'
        ? 'rgba(216, 176, 56, 0.9)'
        : (seg.tool === 'shu'
          ? 'rgba(202, 46, 26, 0.92)'
          : (seg.tool === 'white' ? 'rgba(248, 245, 238, 0.92)' : 'rgba(18, 18, 24, 0.88)'));
      fxCtx.beginPath();
      fxCtx.moveTo(x, y);
      fxCtx.lineTo(fx + nx * 4.5, fy + ny * 4.5);
      fxCtx.lineTo(fx - nx * 4.5, fy - ny * 4.5);
      fxCtx.closePath();
      fxCtx.fill();

      // Bamboo brush shaft
      fxCtx.strokeStyle = 'rgba(58, 36, 20, 0.82)';
      fxCtx.lineWidth = 6.5;
      fxCtx.lineCap = 'round';
      fxCtx.beginPath();
      fxCtx.moveTo(fx, fy);
      fxCtx.lineTo(hx, hy);
      fxCtx.stroke();

      // Vermilion lacquer ring at ferrule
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
      this.fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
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
          fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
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
