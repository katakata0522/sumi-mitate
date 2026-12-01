/**
 * 墨見立 SUMI-MITATE — Authentic Seal (Rakkan) & Custom Signature Engine
 * Renders Shubun/Hakubun vermilion seals and custom signature images with
 * cached white-background auto-knockout and localStorage persistence.
 */
(function (exports) {
  'use strict';

  const baseConfig = (!exports.createSeededRandom && typeof require === 'function')
    ? require('./config.js')
    : exports;
  const createSeededRandom = baseConfig.createSeededRandom;
  const getStampCharLayout = baseConfig.getStampCharLayout;
  const STORAGE_KEY = 'sumi_mitate_sig_prefs';

  let _cachedImgSource = null;
  let _cachedKnockoutState = null;
  let _cachedProcessedCanvas = null;

  function traceRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function renderAuthenticSealToCanvas(targetCanvas, rawText, styleMode) {
    const size = targetCanvas.width;
    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const text = (rawText || '').trim();
    if (!text) return false;

    const pad = size * 0.08;
    const boxW = size - pad * 2;
    const cornerR = size * 0.07;
    const vermilion = '#c92a18';
    const vermilionDark = '#a31e0f';

    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-0.045);
    ctx.translate(-size / 2, -size / 2);

    const isHakubun = styleMode === 'hakubun';

    if (isHakubun) {
      traceRoundedRect(ctx, pad, pad, boxW, boxW, cornerR);
      const grad = ctx.createLinearGradient(pad, pad, pad + boxW, pad + boxW);
      grad.addColorStop(0, vermilion);
      grad.addColorStop(1, vermilionDark);
      ctx.fillStyle = grad;
      ctx.fill();
    } else {
      traceRoundedRect(ctx, pad, pad, boxW, boxW, cornerR);
      ctx.fillStyle = 'rgba(246, 243, 236, 0.84)';
      ctx.fill();
      ctx.lineWidth = Math.max(3, size * 0.055);
      ctx.strokeStyle = vermilion;
      ctx.stroke();

      const innerPad = pad + size * 0.045;
      const innerW = size - innerPad * 2;
      traceRoundedRect(ctx, innerPad, innerPad, innerW, innerW, cornerR * 0.6);
      ctx.lineWidth = Math.max(1, size * 0.012);
      ctx.strokeStyle = 'rgba(201, 42, 24, 0.55)';
      ctx.stroke();
    }

    const layout = getStampCharLayout(text);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isHakubun) {
      ctx.globalCompositeOperation = 'destination-out';
    }

    for (const item of layout) {
      const fontPx = Math.round(boxW * item.scale);
      ctx.font = `900 ${fontPx}px "Yuji Syuku", "Shippori Mincho", "Noto Serif JP", serif`;
      const tx = pad + boxW * item.cx;
      const ty = pad + boxW * item.cy;

      if (isHakubun) {
        ctx.fillStyle = '#000000';
        ctx.lineWidth = Math.max(1.5, fontPx * 0.06);
        ctx.strokeStyle = '#000000';
        ctx.strokeText(item.ch, tx, ty);
        ctx.fillText(item.ch, tx, ty);
      } else {
        ctx.fillStyle = vermilion;
        ctx.lineWidth = Math.max(1, fontPx * 0.04);
        ctx.strokeStyle = vermilionDark;
        ctx.strokeText(item.ch, tx, ty);
        ctx.fillText(item.ch, tx, ty);
      }
    }

    // Batched speckle path for weathered seal texture
    ctx.globalCompositeOperation = 'destination-out';
    const rand = createSeededRandom(text.charCodeAt(0) * 97 + size);
    const speckCount = 42;
    ctx.beginPath();
    for (let i = 0; i < speckCount; i++) {
      const sx = pad + rand() * boxW;
      const sy = pad + rand() * boxW;
      const sr = (0.5 + rand() * 1.6) * (size / 160);
      ctx.moveTo(sx + sr, sy);
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.restore();
    return true;
  }

  function getProcessedCustomImageCanvas(img, knockoutWhite) {
    if (!img) return null;
    if (
      _cachedImgSource === img &&
      _cachedKnockoutState === knockoutWhite &&
      _cachedProcessedCanvas
    ) {
      return _cachedProcessedCanvas;
    }

    const workSize = 240;
    if (!_cachedProcessedCanvas) {
      _cachedProcessedCanvas = document.createElement('canvas');
      _cachedProcessedCanvas.width = workSize;
      _cachedProcessedCanvas.height = workSize;
    }
    const ctx = _cachedProcessedCanvas.getContext('2d');
    ctx.clearRect(0, 0, workSize, workSize);

    const scale = Math.min((workSize * 0.92) / img.width, (workSize * 0.92) / img.height);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const dx = Math.round((workSize - w) / 2);
    const dy = Math.round((workSize - h) / 2);

    ctx.drawImage(img, dx, dy, w, h);

    if (knockoutWhite) {
      try {
        const imgData = ctx.getImageData(0, 0, workSize, workSize);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const brightness = (r + g + b) / 3;
          if (brightness > 238 && Math.abs(r - g) < 18 && Math.abs(g - b) < 18) {
            data[i + 3] = 0;
          } else if (brightness > 200 && Math.abs(r - g) < 20 && Math.abs(g - b) < 20) {
            const factor = (238 - brightness) / 38;
            data[i + 3] = Math.round(data[i + 3] * factor);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } catch (_) {}
    }

    _cachedImgSource = img;
    _cachedKnockoutState = knockoutWhite;
    return _cachedProcessedCanvas;
  }

  function renderCustomImageToCanvas(targetCanvas, img, knockoutWhite) {
    const size = targetCanvas.width;
    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    if (!img) return false;

    const processed = getProcessedCustomImageCanvas(img, knockoutWhite);
    if (!processed) return false;
    ctx.drawImage(processed, 0, 0, size, size);
    return true;
  }

  function saveSignaturePrefsToStorage(state) {
    try {
      const prefs = {
        signatureMode: state.signatureMode,
        signaturePos: state.signaturePos,
        stampText: state.stampText,
        stampStyle: state.stampStyle,
        autoKnockoutWhite: state.autoKnockoutWhite
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function loadSignaturePrefsFromStorage(state) {
    state.signatureMode = 'none';
    state.signaturePos = 'right';
    state.stampText = '';
    state.stampStyle = 'shubun';
    state.autoKnockoutWhite = false;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const prefs = JSON.parse(raw);
        if (prefs.signatureMode === 'stamp' || prefs.signatureMode === 'none') {
          state.signatureMode = prefs.signatureMode;
        } else if (prefs.signatureMode === 'image' && state.customSignImage) {
          state.signatureMode = 'image';
        }
        if (prefs.signaturePos === 'left' || prefs.signaturePos === 'right') {
          state.signaturePos = prefs.signaturePos;
        }
        if (typeof prefs.stampText === 'string') {
          state.stampText = prefs.stampText;
        }
        if (prefs.stampStyle === 'hakubun' || prefs.stampStyle === 'shubun') {
          state.stampStyle = prefs.stampStyle;
        }
        if (typeof prefs.autoKnockoutWhite === 'boolean') {
          state.autoKnockoutWhite = prefs.autoKnockoutWhite;
        }
      }
    } catch (_) {}
  }

  exports.renderAuthenticSealToCanvas = renderAuthenticSealToCanvas;
  exports.renderCustomImageToCanvas = renderCustomImageToCanvas;
  exports.saveSignaturePrefsToStorage = saveSignaturePrefsToStorage;
  exports.loadSignaturePrefsFromStorage = loadSignaturePrefsFromStorage;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
