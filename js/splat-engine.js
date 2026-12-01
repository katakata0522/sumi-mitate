/**
 * 墨見立 SUMI-MITATE — Washi Texture & Procedural Sumi Splatter Engine
 * Generates deterministic, organic ink splatters (blobs, directional teardrops,
 * nijimi bleed, and gravity drips) with command memoization and zero-allocation blob drawing.
 */
(function (exports) {
  'use strict';

  const baseConfig = (!exports.createSeededRandom && typeof require === 'function')
    ? require('./config.js')
    : exports;
  const CANVAS_SIZE = baseConfig.CANVAS_SIZE || 900;
  const createSeededRandom = baseConfig.createSeededRandom;

  let _cachedCmdKey = '';
  let _cachedCommands = null;

  function getCubicBezierPoint(t, p0, p1, p2, p3) {
    const inv = 1 - t;
    const inv2 = inv * inv;
    const t2 = t * t;

    const b0 = inv2 * inv;
    const b1 = 3 * inv2 * t;
    const b2 = 3 * inv * t2;
    const b3 = t2 * t;
    const x = b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x;
    const y = b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y;

    const d0 = -3 * inv2;
    const d1 = 3 * inv2 - 6 * inv * t;
    const d2 = 6 * inv * t - 3 * t2;
    const d3 = 3 * t2;
    const dx = d0 * p0.x + d1 * p1.x + d2 * p2.x + d3 * p3.x;
    const dy = d0 * p0.y + d1 * p1.y + d2 * p2.y + d3 * p3.y;
    return { x, y, angle: Math.atan2(dy, dx) };
  }

  function buildSplatterDrawCommands(seed, includePink = false) {
    const cacheKey = `${seed}:${includePink ? 1 : 0}`;
    if (_cachedCmdKey === cacheKey && _cachedCommands) {
      return _cachedCommands;
    }

    const rand = createSeededRandom(seed);
    const commands = [];
    const streams = [];

    // 【絶対仕様・変更禁止】
    // 元動画の作風（上部〜中段に墨が飛び散り、その下の余白や周囲へ描き足して見立てる構成）に合わせ、
    // 飛沫の出現Y座標は必ずキャンバス上部 3%〜64% の範囲とすること（詳細は SPECIFICATIONS.md 参照）。
    const MIN_X = CANVAS_SIZE * 0.02;
    const MAX_X = CANVAS_SIZE * 0.98;
    const MIN_Y = CANVAS_SIZE * 0.03;
    const MAX_Y = CANVAS_SIZE * 0.64;

    const streamCount = 4 + Math.floor(rand() * 3);
    const xZones = [
      [0.02, 0.24],
      [0.20, 0.48],
      [0.44, 0.72],
      [0.68, 0.98],
      [0.04, 0.96],
      [0.10, 0.90]
    ];

    for (let i = xZones.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = xZones[i];
      xZones[i] = xZones[j];
      xZones[j] = tmp;
    }

    for (let s = 0; s < streamCount; s++) {
      const startZone = xZones[s % xZones.length];
      const endZone = xZones[(s + 2 + Math.floor(rand() * 3)) % xZones.length];

      const x0 = CANVAS_SIZE * (startZone[0] + rand() * (startZone[1] - startZone[0]));
      const y0 = CANVAS_SIZE * (0.14 + rand() * 0.48);

      const x3 = CANVAS_SIZE * (endZone[0] + rand() * (endZone[1] - endZone[0]));
      const y3 = CANVAS_SIZE * (0.04 + rand() * 0.54);

      const x1 = CANVAS_SIZE * (0.02 + rand() * 0.96);
      const y1 = CANVAS_SIZE * (0.03 + rand() * 0.58);
      const x2 = CANVAS_SIZE * (0.02 + rand() * 0.96);
      const y2 = CANVAS_SIZE * (0.03 + rand() * 0.58);

      streams.push({
        p0: { x: x0, y: y0 },
        p1: { x: x1, y: y1 },
        p2: { x: x2, y: y2 },
        p3: { x: x3, y: y3 },
        shapeScale: 0.42 + rand() * 0.22,
        inkType: 'black',
        timeOffset: s * 0.04
      });
    }

    if (includePink) {
      const pRand = createSeededRandom(seed + 7919);
      const pinkCount = 2 + Math.floor(pRand() * 2);
      for (let p = 0; p < pinkCount; p++) {
        const goRight = p % 2 === 0;
        streams.push({
          p0: {
            x: CANVAS_SIZE * (goRight ? (0.04 + pRand() * 0.35) : (0.60 + pRand() * 0.36)),
            y: CANVAS_SIZE * (0.20 + pRand() * 0.40)
          },
          p1: {
            x: CANVAS_SIZE * (0.10 + pRand() * 0.80),
            y: CANVAS_SIZE * (0.05 + pRand() * 0.45)
          },
          p2: {
            x: CANVAS_SIZE * (0.10 + pRand() * 0.80),
            y: CANVAS_SIZE * (0.05 + pRand() * 0.45)
          },
          p3: {
            x: CANVAS_SIZE * (goRight ? (0.62 + pRand() * 0.36) : (0.03 + pRand() * 0.35)),
            y: CANVAS_SIZE * (0.04 + pRand() * 0.42)
          },
          shapeScale: 0.38 + pRand() * 0.18,
          inkType: 'pink',
          timeOffset: 0.18 + p * 0.05
        });
      }
    }

    const dripCandidates = [];

    for (const st of streams) {
      const isPink = st.inkType === 'pink';
      const sc = st.shapeScale;

      const strandCount = isPink ? 7 : (11 + Math.floor(rand() * 7));
      for (let b = 0; b < strandCount; b++) {
        const spreadWidth = (rand() - 0.5) * 115;
        const tStart = rand() * 0.15;
        const tEnd = 0.65 + rand() * 0.35;
        const steps = isPink ? 20 : 28;

        for (let s = 0; s < steps; s++) {
          const t = tStart + (tEnd - tStart) * (s / steps);
          const pt = getCubicBezierPoint(t, st.p0, st.p1, st.p2, st.p3);
          const nx = -Math.sin(pt.angle);
          const ny = Math.cos(pt.angle);

          const wave = Math.sin(t * Math.PI * (2.5 + rand() * 3.5) + b) * 22;
          const px = pt.x + nx * (spreadWidth * (0.4 + t * 0.7) + wave);
          const py = pt.y + ny * (spreadWidth * (0.4 + t * 0.7) + wave * 0.7);

          if (px < MIN_X || px > MAX_X || py < MIN_Y || py > MAX_Y) continue;

          if (rand() > 0.22) {
            const len = (14 + rand() * 26) * (1 - t * 0.35) * sc * 1.4;
            const rad = (2.2 + rand() * 5.8) * Math.pow(1 - t * 0.45, 1.1) * sc;
            commands.push({
              type: 'teardrop',
              inkType: st.inkType,
              orderT: st.timeOffset + t * 0.48,
              x: px,
              y: py,
              angle: pt.angle + (rand() - 0.5) * 0.45,
              length: len,
              headRadius: Math.max(1.1, rad),
              bend: (rand() - 0.5) * 8,
              hasNijimi: rad > 3.6,
              alpha: t > 0.78 ? 0.82 : 0.98
            });
          }
        }
      }

      const clusterCount = isPink ? 4 : (6 + Math.floor(rand() * 5));
      for (let c = 0; c < clusterCount; c++) {
        const t = rand() * 0.92;
        const pt = getCubicBezierPoint(t, st.p0, st.p1, st.p2, st.p3);
        const spread = (rand() - 0.5) * 85;
        const cx = pt.x - Math.sin(pt.angle) * spread;
        const cy = pt.y + Math.cos(pt.angle) * spread * 0.75;

        if (cx < MIN_X || cx > MAX_X || cy < MIN_Y || cy > MAX_Y) continue;

        const rx = (9 + rand() * 14) * (0.7 + sc * 0.6);
        const ry = (4 + rand() * 8) * (0.7 + sc * 0.6);
        const rotation = pt.angle + (rand() - 0.5) * 0.8;
        const cosR = Math.cos(rotation);
        const sinR = Math.sin(rotation);

        const numPoints = 10;
        const pts = [];
        for (let i = 0; i < numPoints; i++) {
          const theta = (i / numPoints) * Math.PI * 2;
          const jitter = 0.55 + rand() * 0.85;
          const lx = Math.cos(theta) * rx * jitter;
          const ly = Math.sin(theta) * ry * jitter;
          const wx = cx + lx * cosR - ly * sinR;
          const wy = cy + lx * sinR + ly * cosR;
          pts.push({ x: wx, y: wy });
        }

        commands.push({
          type: 'blob',
          inkType: st.inkType,
          orderT: st.timeOffset + t * 0.45,
          pts,
          cx,
          cy
        });

        const spikeCount = 2 + Math.floor(rand() * 4);
        for (let sp = 0; sp < spikeCount; sp++) {
          const spAngle = pt.angle + (rand() - 0.5) * 2.2;
          const spDist = rx * (0.5 + rand() * 1.1);
          commands.push({
            type: 'teardrop',
            inkType: st.inkType,
            orderT: st.timeOffset + t * 0.46,
            x: cx + Math.cos(spAngle) * spDist,
            y: cy + Math.sin(spAngle) * spDist,
            angle: spAngle + Math.PI,
            length: (12 + rand() * 24) * sc * 1.3,
            headRadius: Math.max(1.0, (1.6 + rand() * 3.2) * sc),
            bend: (rand() - 0.5) * 7,
            hasNijimi: false,
            alpha: 0.95
          });
        }

        if (!isPink && rand() > 0.65 && dripCandidates.length < 5) {
          dripCandidates.push({ x: cx, y: cy + ry * 0.5 });
        }
      }

      const splashCount = isPink ? 50 : (95 + Math.floor(rand() * 45));
      for (let i = 0; i < splashCount; i++) {
        const t = rand();
        const pt = getCubicBezierPoint(t, st.p0, st.p1, st.p2, st.p3);

        const fanAngle = pt.angle + (rand() - 0.5) * 2.4;
        const dist = 6 + Math.pow(rand(), 1.2) * 190;
        const sx = pt.x + Math.cos(fanAngle) * dist;
        const sy = pt.y + Math.sin(fanAngle) * dist * 0.75;

        if (sx < MIN_X || sx > MAX_X || sy < MIN_Y || sy > MAX_Y) continue;

        const dropRadius = Math.max(0.9, (1 - Math.min(dist / 220, 0.85)) * (1.2 + rand() * 4.2) * sc * 1.25);
        if (rand() > 0.38) {
          commands.push({
            type: 'teardrop',
            inkType: st.inkType,
            orderT: st.timeOffset + 0.04 + t * 0.48,
            x: sx,
            y: sy,
            angle: fanAngle,
            length: dropRadius * (2.4 + rand() * 4.2),
            headRadius: dropRadius,
            bend: (rand() - 0.5) * 4,
            hasNijimi: dropRadius > 3.2,
            alpha: dist > 130 ? 0.76 : 0.96
          });
        } else {
          commands.push({
            type: 'dot',
            inkType: st.inkType,
            orderT: st.timeOffset + 0.04 + t * 0.48,
            x: sx,
            y: sy,
            r: dropRadius * 0.78,
            alpha: dist > 120 ? 0.72 : 0.95
          });
        }
      }
    }

    const maxDrips = Math.min(4, dripCandidates.length);
    for (let d = 0; d < maxDrips; d++) {
      const origin = dripCandidates[d];
      const dripLen = 24 + rand() * 48;
      const segments = 12;
      let curX = origin.x;
      let curY = origin.y;

      for (let s = 0; s < segments; s++) {
        const ratio = s / segments;
        const nextX = curX + (rand() - 0.5) * 1.2;
        const nextY = curY + dripLen / segments;
        commands.push({
          type: 'dripSeg',
          inkType: 'black',
          orderT: 0.55 + ratio * 0.44,
          x1: curX,
          y1: curY,
          x2: nextX,
          y2: nextY,
          w: Math.max(0.8, 1.8 * (1 - ratio * 0.65))
        });
        curX = nextX;
        curY = nextY;
      }
      commands.push({
        type: 'dot',
        inkType: 'black',
        orderT: 0.99,
        x: curX,
        y: curY,
        r: 1.3 + rand() * 1.0,
        alpha: 0.92
      });
    }

    commands.sort((a, b) => a.orderT - b.orderT);
    _cachedCmdKey = cacheKey;
    _cachedCommands = commands;
    return commands;
  }

  function drawSmoothLiquidBlobPts(ctx, pts, scaleMultiplier, fillStyle) {
    const n = pts.length;
    if (n < 3) return;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      cx += pts[i].x;
      cy += pts[i].y;
    }
    cx /= n;
    cy /= n;

    ctx.save();
    ctx.fillStyle = fillStyle;
    ctx.beginPath();

    const pLast = pts[n - 1];
    const pFirst = pts[0];
    const lastX = cx + (pLast.x - cx) * scaleMultiplier;
    const lastY = cy + (pLast.y - cy) * scaleMultiplier;
    const firstX = cx + (pFirst.x - cx) * scaleMultiplier;
    const firstY = cy + (pFirst.y - cy) * scaleMultiplier;

    ctx.moveTo((lastX + firstX) * 0.5, (lastY + firstY) * 0.5);

    let curX = firstX;
    let curY = firstY;
    for (let i = 0; i < n; i++) {
      const pNext = pts[(i + 1) % n];
      const nextX = cx + (pNext.x - cx) * scaleMultiplier;
      const nextY = cy + (pNext.y - cy) * scaleMultiplier;
      ctx.quadraticCurveTo(curX, curY, (curX + nextX) * 0.5, (curY + nextY) * 0.5);
      curX = nextX;
      curY = nextY;
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDirectionalTeardropWithNijimi(ctx, item) {
    const isPink = item.inkType === 'pink';
    const bleedColor = isPink ? 'rgba(255, 22, 117, 0.25)' : 'rgba(26, 26, 32, 0.22)';
    const coreHex = isPink ? '#ff1675' : '#0c0c10';
    const coreRgb = isPink ? '255, 22, 117' : '12, 12, 16';

    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);

    if (item.hasNijimi) {
      ctx.fillStyle = bleedColor;
      const nr = item.headRadius * 1.26;
      const nl = item.length * 1.12;
      ctx.beginPath();
      ctx.moveTo(nr, 0);
      ctx.bezierCurveTo(nr, nr * 1.2, -nl * 0.35, nr * 0.9 + item.bend * 0.4, -nl, item.bend);
      ctx.bezierCurveTo(-nl * 0.35, -nr * 0.9 + item.bend * 0.4, nr, -nr * 1.2, nr, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = item.alpha < 0.96 ? `rgba(${coreRgb}, ${item.alpha})` : coreHex;
    const r = item.headRadius;
    const l = item.length;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.bezierCurveTo(r, r * 1.1, -l * 0.3, r * 0.75 + item.bend * 0.35, -l, item.bend);
    ctx.bezierCurveTo(-l * 0.3, -r * 0.75 + item.bend * 0.35, r, -r * 1.1, r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function executeSplatterCommand(ctx, cmd) {
    const isPink = cmd.inkType === 'pink';
    if (cmd.type === 'blob') {
      drawSmoothLiquidBlobPts(
        ctx,
        cmd.pts,
        1.13,
        isPink ? 'rgba(255, 22, 117, 0.26)' : 'rgba(24, 24, 32, 0.24)'
      );
      drawSmoothLiquidBlobPts(
        ctx,
        cmd.pts,
        1.0,
        isPink ? '#ff1675' : '#0c0c10'
      );
    } else if (cmd.type === 'teardrop') {
      drawDirectionalTeardropWithNijimi(ctx, cmd);
    } else if (cmd.type === 'dot') {
      ctx.save();
      ctx.fillStyle = isPink
        ? `rgba(255, 22, 117, ${cmd.alpha})`
        : `rgba(12, 12, 16, ${cmd.alpha})`;
      ctx.beginPath();
      ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (cmd.type === 'dripSeg') {
      ctx.save();
      ctx.strokeStyle = 'rgba(14, 14, 20, 0.9)';
      ctx.lineCap = 'round';
      ctx.lineWidth = cmd.w;
      ctx.beginPath();
      ctx.moveTo(cmd.x1, cmd.y1);
      ctx.lineTo(cmd.x2, cmd.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  class SplatEngine {
    constructor(splatCtx, drawCtx) {
      this.splatCtx = splatCtx;
      this.drawCtx = drawCtx;
      this.splatAnimRafId = null;

      this.washiOffscreen = document.createElement('canvas');
      this.washiOffscreen.width = CANVAS_SIZE;
      this.washiOffscreen.height = CANVAS_SIZE;
      this.washiOffCtx = this.washiOffscreen.getContext('2d');
      this.washiPattern = null;

      this.brightWashiOffscreen = document.createElement('canvas');
      this.brightWashiOffscreen.width = CANVAS_SIZE;
      this.brightWashiOffscreen.height = CANVAS_SIZE;
      this.brightWashiOffCtx = this.brightWashiOffscreen.getContext('2d');
      this.brightWashiPattern = null;

      this._cachedBlackSeed = 0;
      this._cachedBlackCanvas = document.createElement('canvas');
      this._cachedBlackCanvas.width = CANVAS_SIZE;
      this._cachedBlackCanvas.height = CANVAS_SIZE;
      this._cachedBlackCtx = this._cachedBlackCanvas.getContext('2d');
    }

    initWashiBaseAndPattern() {
      const ctx = this.washiOffCtx;
      ctx.save();
      const grad = ctx.createRadialGradient(
        CANVAS_SIZE * 0.5, CANVAS_SIZE * 0.5, CANVAS_SIZE * 0.1,
        CANVAS_SIZE * 0.5, CANVAS_SIZE * 0.5, CANVAS_SIZE * 0.75
      );
      grad.addColorStop(0, '#f8f5ef');
      grad.addColorStop(1, '#ece6d8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      ctx.strokeStyle = 'rgba(130, 115, 95, 0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 140; i++) {
        const x = (i * 97) % CANVAS_SIZE;
        const y = (i * 53) % CANVAS_SIZE;
        ctx.moveTo(x, y);
        ctx.lineTo(x + ((i % 3) - 1) * 18, y + 12);
      }
      ctx.stroke();
      ctx.restore();
      this.washiPattern = this.drawCtx.createPattern(this.washiOffscreen, 'no-repeat');

      const bCtx = this.brightWashiOffCtx;
      bCtx.save();
      bCtx.fillStyle = '#f8f5ee';
      bCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      bCtx.strokeStyle = 'rgba(140, 128, 108, 0.04)';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      for (let i = 0; i < 100; i++) {
        const x = (i * 89) % CANVAS_SIZE;
        const y = (i * 61) % CANVAS_SIZE;
        bCtx.moveTo(x, y);
        bCtx.lineTo(x + ((i % 3) - 1) * 14, y + 10);
      }
      bCtx.stroke();
      bCtx.restore();
      this.brightWashiPattern = this.drawCtx.createPattern(this.brightWashiOffscreen, 'no-repeat');
    }

    drawWashiBackground(ctx = this.splatCtx) {
      ctx.drawImage(this.washiOffscreen, 0, 0);
    }

    cancelAnimation() {
      if (this.splatAnimRafId !== null) {
        cancelAnimationFrame(this.splatAnimRafId);
        this.splatAnimRafId = null;
      }
    }

    animateSumiSplatter(seed, includePink = false, instant = false) {
      this.cancelAnimation();

      if (instant && !includePink && this._cachedBlackSeed === seed) {
        this.splatCtx.drawImage(this._cachedBlackCanvas, 0, 0);
        return;
      }

      // 既存の黒墨キャッシュがある状態で「🌸紅」を追加した場合は、黒墨を消さずに上から紅飛沫のみをアニメーション合成する
      if (!instant && includePink && this._cachedBlackSeed === seed) {
        this.splatCtx.drawImage(this._cachedBlackCanvas, 0, 0);
        const allCommands = buildSplatterDrawCommands(seed, true);
        const pinkCommands = allCommands.filter((c) => c.inkType === 'pink');
        if (pinkCommands.length === 0) return;

        let pIdx = 0;
        const minT = pinkCommands[0].orderT;
        const maxT = Math.max(minT + 0.01, pinkCommands[pinkCommands.length - 1].orderT);
        const pinkDuration = 220;
        const pStart = performance.now();

        const pinkStep = (now) => {
          const rawP = Math.min(1, (now - pStart) / pinkDuration);
          const eased = 1 - Math.pow(1 - rawP, 2.0);
          const targetT = minT + (maxT - minT) * eased;

          while (pIdx < pinkCommands.length && pinkCommands[pIdx].orderT <= targetT) {
            executeSplatterCommand(this.splatCtx, pinkCommands[pIdx]);
            pIdx++;
          }
          if (rawP < 1) {
            this.splatAnimRafId = requestAnimationFrame(pinkStep);
          } else {
            while (pIdx < pinkCommands.length) {
              executeSplatterCommand(this.splatCtx, pinkCommands[pIdx]);
              pIdx++;
            }
            this.splatAnimRafId = null;
          }
        };

        this.splatAnimRafId = requestAnimationFrame(pinkStep);
        return;
      }

      this.drawWashiBackground(this.splatCtx);
      const commands = buildSplatterDrawCommands(seed, includePink);

      if (instant) {
        for (let i = 0; i < commands.length; i++) {
          executeSplatterCommand(this.splatCtx, commands[i]);
        }
        if (!includePink) {
          this._cachedBlackCtx.drawImage(this.splatCtx.canvas, 0, 0);
          this._cachedBlackSeed = seed;
        }
        return;
      }

      let idx = 0;
      while (idx < commands.length && commands[idx].orderT <= 0.14) {
        executeSplatterCommand(this.splatCtx, commands[idx]);
        idx++;
      }

      const totalDuration = 280;
      const startTime = performance.now();

      const step = (now) => {
        const rawP = Math.min(1, (now - startTime) / totalDuration);
        const progress = 1 - Math.pow(1 - rawP, 2.2);

        while (idx < commands.length && commands[idx].orderT <= progress) {
          executeSplatterCommand(this.splatCtx, commands[idx]);
          idx++;
        }
        if (rawP < 1) {
          this.splatAnimRafId = requestAnimationFrame(step);
        } else {
          while (idx < commands.length) {
            executeSplatterCommand(this.splatCtx, commands[idx]);
            idx++;
          }
          if (!includePink) {
            this._cachedBlackCtx.drawImage(this.splatCtx.canvas, 0, 0);
            this._cachedBlackSeed = seed;
          }
          this.splatAnimRafId = null;
        }
      };

      this.splatAnimRafId = requestAnimationFrame(step);
    }
  }

  exports.getCubicBezierPoint = getCubicBezierPoint;
  exports.buildSplatterDrawCommands = buildSplatterDrawCommands;
  exports.executeSplatterCommand = executeSplatterCommand;
  exports.SplatEngine = SplatEngine;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
