/**
 * 墨見立 SUMI-MITATE — 3D Gold Frame Compositor, PNG, Timelapse Video & SNS Share Exporter
 * Caches the static 3D bevel frame and brass plaque layer so 30fps MediaRecorder
 * video export, side-by-side comparison exports, and Web Share API run with zero redundant overhead.
 */
(function (exports) {
  'use strict';

  const baseConfig = (!exports.CANVAS_SIZE && typeof require === 'function')
    ? require('./config.js')
    : exports;
  const CANVAS_SIZE = baseConfig.CANVAS_SIZE || 900;
  const formatPlaqueText = baseConfig.formatPlaqueText || ((t) => `「見えたんよ、${t || '龍'}が。」`);
  const evaluateMitateStyle = baseConfig.evaluateMitateStyle || ((strokes) => ({
    strokeCount: Array.isArray(strokes) ? strokes.length : 0,
    rankTitle: '粋な見立て'
  }));

  function fillBevelPolygon(ctx, pts, fillStyle) {
    ctx.save();
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  class ArtworkExporter {
    constructor(options) {
      this.splatCanvas = options.splatCanvas;
      this.drawCanvas = options.drawCanvas;
      this.fxCanvas = options.fxCanvas;
      this.signatureOverlayCanvas = options.signatureOverlayCanvas;
      this.signatureOverlayBox = options.signatureOverlayBox;
      this.saveVideoBtn = options.saveVideoBtn;
      this.getState = options.getState;
      this.hasActiveSignature = options.hasActiveSignature;
      this.refreshSignature = options.refreshSignature;
      this.cancelTimelapse = options.cancelTimelapse;
      this.redrawAllStrokes = options.redrawAllStrokes;
      this.finishShowcaseVisuals = options.finishShowcaseVisuals;
      this.playTimelapseAnimation = options.playTimelapseAnimation;
      this.showToast = options.showToast;
      this.buildQuizShareUrl = options.buildQuizShareUrl;
      this.soundEngine = options.soundEngine || null;
      this.onRecordingStateChange = options.onRecordingStateChange || null;

      this._cachedFrameKey = '';
      this._cachedFrameCanvas = null;
    }

    getMaskedDisplayTitle(state) {
      const raw = state.artworkTitle || '龍';
      if (state.quizHiddenMode && !state.quizSolved) {
        const chars = Array.from(raw);
        const hintCount = state.quizHintCount || 0;
        return `【 ${chars.map((ch, idx) => (idx < hintCount ? ch : '〇')).join(' ')} 】`;
      }
      return raw;
    }

    getEffectivePlaqueText(state) {
      if (state.quizHiddenMode && !state.quizSolved) {
        return `「見えたんよ、${this.getMaskedDisplayTitle(state)}が。」`;
      }
      return formatPlaqueText(state.artworkTitle || '龍');
    }

    drawRotatedArtworkToContext(ctx, dx, dy, size, rotation, includeDrawingLayer = true, includeFxLayer = false) {
      ctx.save();
      ctx.translate(dx + size * 0.5, dy + size * 0.5);
      if (rotation) {
        ctx.rotate((rotation * Math.PI) / 180);
      }
      ctx.drawImage(this.splatCanvas, -size * 0.5, -size * 0.5, size, size);
      if (includeDrawingLayer) {
        ctx.drawImage(this.drawCanvas, -size * 0.5, -size * 0.5, size, size);
      }
      if (includeFxLayer && this.fxCanvas) {
        ctx.drawImage(this.fxCanvas, -size * 0.5, -size * 0.5, size, size);
      }
      ctx.restore();
    }

    getStaticFrameBaseCanvas(width, height, titleText) {
      const cacheKey = `${width}x${height}:${titleText}`;
      if (this._cachedFrameKey === cacheKey && this._cachedFrameCanvas) {
        return this._cachedFrameCanvas;
      }

      if (!this._cachedFrameCanvas) {
        this._cachedFrameCanvas = document.createElement('canvas');
      }
      this._cachedFrameCanvas.width = width;
      this._cachedFrameCanvas.height = height;
      const targetCtx = this._cachedFrameCanvas.getContext('2d');

      const scale = width / 1060;
      const bevelW = Math.round(50 * scale);
      const pad = Math.round(80 * scale);
      const artSize = Math.round(CANVAS_SIZE * scale);

      // Fill entire backing with opaque museum espresso velvet mat (zero transparent gaps)
      const matGrad = targetCtx.createRadialGradient(
        width * 0.5, height * 0.45, artSize * 0.15,
        width * 0.5, height * 0.5, width * 0.72
      );
      matGrad.addColorStop(0, '#221c15');
      matGrad.addColorStop(1, '#120e0a');
      targetCtx.fillStyle = matGrad;
      targetCtx.fillRect(0, 0, width, height);

      // Uniform 45-degree mitered outer gold molding on all 4 sides
      const topGrad = targetCtx.createLinearGradient(0, 0, 0, bevelW);
      topGrad.addColorStop(0, '#a67c28');
      topGrad.addColorStop(0.28, '#fff1b5');
      topGrad.addColorStop(0.64, '#c89b3c');
      topGrad.addColorStop(1, '#593e0e');
      fillBevelPolygon(targetCtx, [[0, 0], [width, 0], [width - bevelW, bevelW], [bevelW, bevelW]], topGrad);

      const leftGrad = targetCtx.createLinearGradient(0, 0, bevelW, 0);
      leftGrad.addColorStop(0, '#966f22');
      leftGrad.addColorStop(0.32, '#f3d882');
      leftGrad.addColorStop(0.68, '#b3872c');
      leftGrad.addColorStop(1, '#4a330a');
      fillBevelPolygon(targetCtx, [[0, 0], [bevelW, bevelW], [bevelW, height - bevelW], [0, height]], leftGrad);

      const bottomGrad = targetCtx.createLinearGradient(0, height - bevelW, 0, height);
      bottomGrad.addColorStop(0, '#3d2907');
      bottomGrad.addColorStop(0.38, '#8f6920');
      bottomGrad.addColorStop(0.75, '#cfa649');
      bottomGrad.addColorStop(1, '#4f370d');
      fillBevelPolygon(targetCtx, [[bevelW, height - bevelW], [width - bevelW, height - bevelW], [width, height], [0, height]], bottomGrad);

      const rightGrad = targetCtx.createLinearGradient(width - bevelW, 0, width, 0);
      rightGrad.addColorStop(0, '#3a2707');
      rightGrad.addColorStop(0.42, '#825f1c');
      rightGrad.addColorStop(0.78, '#c2993d');
      rightGrad.addColorStop(1, '#47310b');
      fillBevelPolygon(targetCtx, [[width - bevelW, bevelW], [width, 0], [width, height], [width - bevelW, height - bevelW]], rightGrad);

      // Exact 45-degree corner miter joints
      targetCtx.save();
      targetCtx.strokeStyle = 'rgba(30, 19, 4, 0.76)';
      targetCtx.lineWidth = Math.max(1.5, 2.4 * scale);
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0); targetCtx.lineTo(bevelW, bevelW);
      targetCtx.moveTo(width, 0); targetCtx.lineTo(width - bevelW, bevelW);
      targetCtx.moveTo(0, height); targetCtx.lineTo(bevelW, height - bevelW);
      targetCtx.moveTo(width, height); targetCtx.lineTo(width - bevelW, height - bevelW);
      targetCtx.stroke();
      targetCtx.restore();

      // Outer sculpted highlight & groove lines
      targetCtx.strokeStyle = '#fff3be';
      targetCtx.lineWidth = Math.max(2, 3.5 * scale);
      targetCtx.strokeRect(
        Math.round(6 * scale),
        Math.round(6 * scale),
        width - Math.round(12 * scale),
        height - Math.round(12 * scale)
      );

      targetCtx.strokeStyle = '#4a330a';
      targetCtx.lineWidth = Math.max(1.5, 2.5 * scale);
      targetCtx.strokeRect(
        Math.round(25 * scale),
        Math.round(25 * scale),
        width - Math.round(50 * scale),
        height - Math.round(50 * scale)
      );

      // Inner gold fillet around the entire dark mat (meeting all 4 miter joints seamlessly)
      targetCtx.strokeStyle = '#fae194';
      targetCtx.lineWidth = Math.max(2, 3 * scale);
      targetCtx.strokeRect(bevelW, bevelW, width - bevelW * 2, height - bevelW * 2);

      // Gold rabbet lip framing the square Washi canvas
      targetCtx.strokeStyle = '#f5da82';
      targetCtx.lineWidth = Math.max(2, 4 * scale);
      targetCtx.strokeRect(pad - 3, pad - 3, artSize + 6, artSize + 6);

      // Brushed brass plaque centered vertically in the lower dark mat shelf
      const shelfTop = pad + artSize;
      const shelfBottom = height - bevelW;
      const shelfH = Math.max(Math.round(36 * scale), shelfBottom - shelfTop);
      const plaqueW = Math.round(680 * scale);
      const plaqueH = Math.min(Math.round(44 * scale), Math.round(shelfH * 0.72));
      const plaqueX = Math.round((width - plaqueW) / 2);
      const plaqueY = Math.round(shelfTop + (shelfH - plaqueH) * 0.5);

      const pGrad = targetCtx.createLinearGradient(plaqueX, plaqueY, plaqueX + plaqueW, plaqueY);
      pGrad.addColorStop(0, '#8c6927');
      pGrad.addColorStop(0.24, '#f0d37a');
      pGrad.addColorStop(0.5, '#b89038');
      pGrad.addColorStop(0.76, '#fae094');
      pGrad.addColorStop(1, '#856220');

      targetCtx.save();
      targetCtx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      targetCtx.shadowBlur = Math.round(8 * scale);
      targetCtx.shadowOffsetY = Math.round(3 * scale);
      targetCtx.fillStyle = pGrad;
      targetCtx.fillRect(plaqueX, plaqueY, plaqueW, plaqueH);
      targetCtx.restore();

      targetCtx.strokeStyle = '#2b1d04';
      targetCtx.lineWidth = Math.max(1, 2 * scale);
      targetCtx.strokeRect(plaqueX, plaqueY, plaqueW, plaqueH);

      targetCtx.strokeStyle = 'rgba(255, 250, 224, 0.65)';
      targetCtx.lineWidth = Math.max(1, 1.2 * scale);
      targetCtx.strokeRect(plaqueX + 1.5, plaqueY + 1.5, plaqueW - 3, plaqueH - 3);

      // Brass plaque rivets
      const rivetR = Math.max(2, 3.2 * scale);
      const rivetOffset = Math.round(16 * scale);
      for (const rx of [plaqueX + rivetOffset, plaqueX + plaqueW - rivetOffset]) {
        const ry = plaqueY + plaqueH * 0.5;
        const rGrad = targetCtx.createRadialGradient(rx - rivetR * 0.3, ry - rivetR * 0.3, 0.5, rx, ry, rivetR);
        rGrad.addColorStop(0, '#fff9e2');
        rGrad.addColorStop(0.6, '#9c7528');
        rGrad.addColorStop(1, '#3b2906');
        targetCtx.fillStyle = rGrad;
        targetCtx.beginPath();
        targetCtx.arc(rx, ry, rivetR, 0, Math.PI * 2);
        targetCtx.fill();
      }

      targetCtx.fillStyle = '#1c1305';
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';

      let fontSize = Math.round(23 * scale);
      const maxTextWidth = plaqueW - Math.round(56 * scale);
      do {
        targetCtx.font = `900 ${fontSize}px "Shippori Mincho", "Noto Serif JP", serif`;
        if (targetCtx.measureText(titleText).width <= maxTextWidth) break;
        fontSize -= 1;
      } while (fontSize > 10);

      targetCtx.fillText(titleText, width / 2, plaqueY + plaqueH / 2);

      // Subtle engraved museum attribution on bottom-right gold bevel
      targetCtx.save();
      targetCtx.fillStyle = 'rgba(255, 245, 200, 0.55)';
      targetCtx.font = `700 ${Math.max(10, Math.round(12.5 * scale))}px "Shippori Mincho", "Noto Serif JP", serif`;
      targetCtx.textAlign = 'right';
      targetCtx.textBaseline = 'bottom';
      targetCtx.fillText('#墨見立 SUMI-MITATE', width - Math.round(32 * scale), height - Math.round(10 * scale));
      targetCtx.restore();

      this._cachedFrameKey = cacheKey;
      return this._cachedFrameCanvas;
    }

    renderCompositeFramedCanvas(targetCtx, width, height, includeFinalStamp, includeDrawing = true, customPlaqueText = null, refreshStampBeforeDraw = true) {
      const state = this.getState();
      const scale = width / 1060;
      const pad = Math.round(80 * scale);
      const artSize = Math.round(CANVAS_SIZE * scale);
      const titleText = customPlaqueText || this.getEffectivePlaqueText(state);

      const baseFrame = this.getStaticFrameBaseCanvas(width, height, titleText);
      targetCtx.drawImage(baseFrame, 0, 0);

      // Rotate splatCanvas, drawCanvas, AND fxCanvas together so timelapse brush & gold shower align at 90°/180°/270°
      this.drawRotatedArtworkToContext(targetCtx, pad, pad, artSize, state.rotation, includeDrawing, includeDrawing);

      if (includeFinalStamp && includeDrawing && this.hasActiveSignature()) {
        if (refreshStampBeforeDraw) {
          this.refreshSignature();
        }
        const sigBoxSize = Math.round(108 * scale);
        const margin = Math.round(26 * scale);
        const stampX = state.signaturePos === 'left'
          ? pad + margin
          : pad + artSize - sigBoxSize - margin;
        const stampY = pad + artSize - sigBoxSize - margin;
        targetCtx.drawImage(this.signatureOverlayCanvas, stampX, stampY, sigBoxSize, sigBoxSize);
      }
    }

    buildGalleryThumbnailDataUrl() {
      try {
        const state = this.getState();
        const thumbSize = 220;
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = thumbSize;
        thumbCanvas.height = thumbSize;
        const tCtx = thumbCanvas.getContext('2d');
        this.drawRotatedArtworkToContext(tCtx, 0, 0, thumbSize, state.rotation, true);

        if (this.hasActiveSignature && this.hasActiveSignature() && this.signatureOverlayCanvas) {
          if (this.refreshSignature) {
            this.refreshSignature();
          }
          const sigSize = Math.round(thumbSize * 0.125);
          const margin = Math.round(thumbSize * 0.032);
          const stampX = state.signaturePos === 'left'
            ? margin
            : thumbSize - sigSize - margin;
          const stampY = thumbSize - sigSize - margin;
          tCtx.drawImage(this.signatureOverlayCanvas, stampX, stampY, sigSize, sigSize);
        }

        return thumbCanvas.toDataURL('image/jpeg', 0.85);
      } catch (_) {
        return '';
      }
    }

    buildFramedCanvasElement() {
      this.cancelTimelapse();
      this.redrawAllStrokes();
      this.finishShowcaseVisuals(false);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = 1060;
      outCanvas.height = 1100;
      const ctx = outCanvas.getContext('2d');
      this.renderCompositeFramedCanvas(ctx, outCanvas.width, outCanvas.height, true, true);
      return outCanvas;
    }

    buildCompareCanvasElement() {
      const state = this.getState();
      this.cancelTimelapse();
      this.redrawAllStrokes();
      this.finishShowcaseVisuals(false);

      const displayTitle = this.getMaskedDisplayTitle(state);

      const panelW = 740;
      const panelH = 768;
      const gap = 36;
      const padOuter = 32;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = padOuter * 2 + panelW * 2 + gap;
      outCanvas.height = padOuter * 2 + panelH + 46;
      const ctx = outCanvas.getContext('2d');

      const bgGrad = ctx.createRadialGradient(
        outCanvas.width * 0.5, outCanvas.height * 0.5, 50,
        outCanvas.width * 0.5, outCanvas.height * 0.5, outCanvas.width * 0.65
      );
      bgGrad.addColorStop(0, '#1b1922');
      bgGrad.addColorStop(1, '#09090d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

      const leftCanvas = document.createElement('canvas');
      leftCanvas.width = panelW;
      leftCanvas.height = panelH;
      this.renderCompositeFramedCanvas(
        leftCanvas.getContext('2d'),
        panelW,
        panelH,
        false,
        false,
        `BEFORE：無作為の墨（#${state.seed}）`
      );

      const rightCanvas = document.createElement('canvas');
      rightCanvas.width = panelW;
      rightCanvas.height = panelH;
      this.renderCompositeFramedCanvas(
        rightCanvas.getContext('2d'),
        panelW,
        panelH,
        true,
        true,
        `AFTER：「見えたんよ、${displayTitle}が。」`
      );

      ctx.drawImage(leftCanvas, padOuter, padOuter + 36);
      ctx.drawImage(rightCanvas, padOuter + panelW + gap, padOuter + 36);

      ctx.fillStyle = '#f5da82';
      ctx.font = '900 22px "Shippori Mincho", "Noto Serif JP", serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `墨見立 SUMI-MITATE  —  「見えたんよ、${displayTitle}が。」`,
        outCanvas.width * 0.5,
        padOuter + 18
      );

      return outCanvas;
    }

    exportFramedImage() {
      const state = this.getState();
      const outCanvas = this.buildFramedCanvasElement();

      const link = document.createElement('a');
      link.download = `sumi-mitate-${state.seed}.png`;
      link.href = outCanvas.toDataURL('image/png');
      link.click();
      this.showToast('額装作品（PNG）をダウンロードしました');
    }

    exportCompareImage() {
      const state = this.getState();
      const outCanvas = this.buildCompareCanvasElement();

      const link = document.createElement('a');
      link.download = `sumi-mitate-compare-${state.seed}.png`;
      link.href = outCanvas.toDataURL('image/png');
      link.click();
      this.showToast('Before / After 比較画像をダウンロードしました');
    }

    /**
     * Shares a specific rendered canvas ('framed' or 'compare') via native OS Share Sheet
     * so mobile users can tap "Save Image" directly into their Camera Roll / Photos app.
     */
    async shareCanvasForPhotoSave(kind = 'framed') {
      const state = this.getState();
      const outCanvas = kind === 'compare'
        ? this.buildCompareCanvasElement()
        : this.buildFramedCanvasElement();
      const fileName = kind === 'compare'
        ? `sumi-mitate-compare-${state.seed}.png`
        : `sumi-mitate-${state.seed}.png`;

      if (navigator.share) {
        try {
          const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/png'));
          if (blob && typeof File !== 'undefined') {
            const file = new File([blob], fileName, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({
                files: [file],
                title: '墨見立 SUMI-MITATE'
              });
              this.showToast('共有メニューを開きました（「画像を保存」で写真に入ります）');
              return true;
            }
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return false;
        }
      }

      // Fallback on desktop / unsupported browsers: trigger download
      if (kind === 'compare') {
        this.exportCompareImage();
      } else {
        this.exportFramedImage();
      }
      return true;
    }

    /**
     * Shares the framed artwork image + quiz/ink URL via Web Share API on mobile,
     * or opens X (Twitter) share window on desktop. Masks title if quiz is unsolved.
     */
    async shareToSns() {
      const state = this.getState();
      const displayTitle = this.getMaskedDisplayTitle(state);
      const shareUrl = this.buildQuizShareUrl ? await this.buildQuizShareUrl() : window.location.href;
      const shareText = `「見えたんよ、${displayTitle}が。」\n墨の飛沫から何が見えるか当ててみて！ #墨見立 #SUMIMITATE`;

      const outCanvas = this.buildFramedCanvasElement();

      if (navigator.share) {
        try {
          const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/png'));
          if (blob && typeof File !== 'undefined') {
            const file = new File([blob], `sumi-mitate-${state.seed}.png`, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({
                title: '墨見立 SUMI-MITATE',
                text: shareText,
                url: shareUrl,
                files: [file]
              });
              this.showToast('作品画像とクイズURLを共有しました');
              return;
            }
          }
          await navigator.share({
            title: '墨見立 SUMI-MITATE',
            text: shareText,
            url: shareUrl
          });
          this.showToast('作品URLを共有しました');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      // Desktop / iframe fallback: copy post text & URL cleanly without relying on blocked popups
      const fullSharePayload = `${shareText}\n${shareUrl}`;
      let copied = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(fullSharePayload);
          copied = true;
        } catch (_) {}
      }
      if (!copied) {
        try {
          const textarea = document.createElement('textarea');
          textarea.value = fullSharePayload;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.top = '-9999px';
          textarea.style.left = '-9999px';
          document.body.appendChild(textarea);
          textarea.select();
          copied = Boolean(document.execCommand('copy'));
          document.body.removeChild(textarea);
        } catch (_) {}
      }
      this.showToast(
        copied
          ? '共有テキストとURLをコピーしました（SNSやLINEに貼り付けて投稿できます）'
          : 'お使いのブラウザでは共有メニューを開けませんでした'
      );
    }

    exportTimelapseVideo() {
      const state = this.getState();
      if (state.isRecordingVideo) return;
      if (typeof MediaRecorder === 'undefined') {
        this.showToast('お使いのブラウザは動画保存に未対応のため、額装画像を保存します');
        this.exportFramedImage();
        return;
      }

      const recCanvas = document.createElement('canvas');
      recCanvas.width = 720;
      recCanvas.height = 748;
      const recCtx = recCanvas.getContext('2d');

      let stream = null;
      try {
        stream = recCanvas.captureStream(30);
        // Attach Web Audio API recording tracks (BGM + gold shimmer + stamp sound)
        if (this.soundEngine && typeof this.soundEngine.getRecordingAudioTracks === 'function') {
          const audioTracks = this.soundEngine.getRecordingAudioTracks();
          for (const track of audioTracks) {
            stream.addTrack(track);
          }
        }
      } catch (_) {
        this.exportFramedImage();
        return;
      }

      const mimeCandidates = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp9',
        'video/webm'
      ];
      let chosenMime = '';
      for (const m of mimeCandidates) {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) {
          chosenMime = m;
          break;
        }
      }

      let recorder = null;
      try {
        recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      } catch (_) {
        try {
          recorder = new MediaRecorder(recCanvas.captureStream(30));
        } catch (__) {
          this.exportFramedImage();
          return;
        }
      }

      const origVideoNodes = this.saveVideoBtn
        ? Array.from(this.saveVideoBtn.childNodes).map((n) => n.cloneNode(true))
        : [];
      state.isRecordingVideo = true;
      if (this.saveVideoBtn) {
        this.saveVideoBtn.disabled = true;
        this.saveVideoBtn.textContent = '録画中…';
      }
      if (typeof this.onRecordingStateChange === 'function') {
        this.onRecordingStateChange(true);
      }
      this.showToast('音声つきタイムラプス動画を書き出し中です…');
      this.refreshSignature();

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      let syncRafId = null;
      let stopHoldTimer = null;
      let recordingCleanedUp = false;

      const cleanupRecordingState = () => {
        if (recordingCleanedUp) return;
        recordingCleanedUp = true;
        if (syncRafId !== null) {
          cancelAnimationFrame(syncRafId);
          syncRafId = null;
        }
        if (stopHoldTimer !== null) {
          clearTimeout(stopHoldTimer);
          stopHoldTimer = null;
        }
        state.isRecordingVideo = false;
        if (this.saveVideoBtn) {
          this.saveVideoBtn.disabled = false;
          if (origVideoNodes.length > 0) {
            this.saveVideoBtn.replaceChildren(...origVideoNodes.map((n) => n.cloneNode(true)));
          } else {
            this.saveVideoBtn.textContent = '動画保存';
          }
        }
        if (typeof this.onRecordingStateChange === 'function') {
          this.onRecordingStateChange(false);
        }
      };

      const syncFrame = () => {
        const showStamp = this.signatureOverlayBox.classList.contains('visible');
        this.renderCompositeFramedCanvas(recCtx, recCanvas.width, recCanvas.height, showStamp, true, null, false);
        if (state.isRecordingVideo) {
          syncRafId = requestAnimationFrame(syncFrame);
        }
      };

      recorder.onerror = () => {
        this.cancelTimelapse();
        cleanupRecordingState();
        this.showToast('動画書き出しに失敗しました（静止画保存をお試しください）');
      };

      recorder.onstop = () => {
        cleanupRecordingState();
        if (chunks.length === 0) {
          this.showToast('動画データの生成に失敗しました');
          return;
        }

        const blob = new Blob(chunks, { type: chosenMime || 'video/webm' });
        const ext = (chosenMime && chosenMime.includes('mp4')) ? 'mp4' : 'webm';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const safeSeed = Math.max(0, Math.floor(Number(state.seed) || 0));
        a.download = `sumi-mitate-${safeSeed}.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        this.showToast('音声つきタイムラプス動画を保存しました');
      };

      try {
        recorder.start();
      } catch (_) {
        cleanupRecordingState();
        this.exportFramedImage();
        return;
      }
      syncFrame();

      this.playTimelapseAnimation(() => {
        // Hold for 1800ms after timelapse completion so gold shower, stamp & finished artwork linger
        stopHoldTimer = setTimeout(() => {
          stopHoldTimer = null;
          if (recorder && recorder.state === 'recording') {
            recorder.stop();
          }
        }, 1800);
      });
    }
  }

  exports.ArtworkExporter = ArtworkExporter;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
