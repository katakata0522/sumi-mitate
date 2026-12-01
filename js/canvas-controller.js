/**
 * 墨見立 SUMI-MITATE — Canvas Viewport, Zoom/Pan, Rotation, Charge/Swipe Physics & Pointer Drawing Controller
 */
(function (exports) {
  'use strict';

  const baseConfig = (!exports.CANVAS_SIZE && typeof require === 'function')
    ? require('./config.js')
    : exports;

  const CANVAS_SIZE = baseConfig.CANVAS_SIZE || 900;
  const MAX_WHITE_INK_DISTANCE = baseConfig.MAX_WHITE_INK_DISTANCE || 7800;
  const mapNormalizedToCanvasPoint = baseConfig.mapNormalizedToCanvasPoint;

  /**
   * Maps charge hold duration (ms) to physical splatter power tier (0: light, 1: normal, 2: fierce).
   */
  function computeChargePower(durationMs) {
    const ms = Math.max(0, Number(durationMs) || 0);
    if (ms >= 760) return 2;
    if (ms >= 280) return 1;
    return 0;
  }

  /**
   * Maps swipe delta (dx, dy) in viewport pixels to splatter direction code:
   * 0 = center, 1 = right, 2 = left, 3 = up, 4 = down.
   */
  function computeSwipeDirection(dx, dy, threshold = 24) {
    const dist = Math.hypot(dx, dy);
    if (dist < threshold) return 0;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx > 0 ? 1 : 2;
    }
    return dy < 0 ? 3 : 4;
  }

  function getChargePowerLabel(power) {
    if (power >= 2) return '溜め：豪快・最大！ 離して放つ';
    if (power === 1) return '溜め：標準 そのまま離すかさらに溜める';
    return '溜め：軽やか（もう少し長押しで勢いUP）';
  }

  function createCanvasController(deps) {
    const {
      state,
      dom,
      soundEngine,
      brushEngine,
      showToast,
      scheduleDraftSave,
      onSlamTriggered,
      onStrokesChanged
    } = deps;

    const {
      arenaMiddle,
      canvasHousing,
      canvasZoomStage,
      canvasRotateStage,
      drawCanvas,
      touchBrushCursor,
      rotationIndicatorPill,
      rotationIndicatorLabel,
      rotateBtnLabel,
      zoomNavOverlay,
      zoomGrid3x3,
      zoomGridToggleBtn,
      zoomCloseBtn,
      zoomPanDragBtn,
      zoomCellBtns,
      zoomToggleBtn,
      zoomBtnLabel,
      whiteMiniFill,
      undoBtn,
      redoBtn,
      prevInkBtn,
      slamBtn,
      slamSubHint
    } = dom;

    const defaultSlamHintText = slamSubHint ? slamSubHint.textContent : '';

    let cachedHousingRect = null;
    let lastAppliedSquareSize = 0;
    let lastAppliedColW = 0;
    let fitRafId = null;
    let rotatePulseTimer = null;

    // Charge-hold timer & metadata
    let buttonChargeStartAt = 0;
    let buttonChargeRafId = null;
    let buttonHandledViaPointer = false;

    function invalidateHousingRect() {
      cachedHousingRect = null;
    }

    function getHousingRect(forceRefresh = false) {
      if (forceRefresh || !cachedHousingRect) {
        cachedHousingRect = canvasHousing.getBoundingClientRect();
      }
      return cachedHousingRect;
    }

    function fitCanvasToAvailableArena() {
      fitRafId = null;
      const rect = arenaMiddle.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const isTitle = state.phase === 'idle';
      const isFramed = state.phase === 'showcase';
      const isDrawing = state.phase === 'drawing';
      let maxW = rect.width;
      let maxH = rect.height;
      let capSize = isFramed ? 470 : 660;

      if (isTitle) {
        const titlePanel = dom.titleEditorialPanel;
        const isDesktop = window.innerWidth >= 860;
        const measuredPanelH = titlePanel ? Math.ceil(titlePanel.getBoundingClientRect().height) : 108;
        const panelH = Math.max(96, measuredPanelH);
        maxW = rect.width - (isDesktop ? 32 : 8);
        maxH = rect.height - panelH - (isDesktop ? 34 : 24);
        capSize = isDesktop ? 590 : 420;
      } else if (isDrawing) {
        const stageBarH = dom.paperStageBar && !dom.paperStageBar.classList.contains('hidden')
          ? Math.max(32, Math.ceil(dom.paperStageBar.getBoundingClientRect().height)) + 10
          : 44;
        maxW = rect.width - 8;
        maxH = rect.height - stageBarH - 6;
      } else {
        const frameWidthOverhead = 58;
        const frameHeightOverhead = 108;
        maxW = rect.width - frameWidthOverhead;
        maxH = rect.height - frameHeightOverhead;
      }

      const squareSize = Math.floor(Math.max(168, Math.min(maxW, maxH, capSize)));
      const colW = window.innerWidth >= 860 ? Math.max(squareSize, 520) : squareSize;

      if (squareSize !== lastAppliedSquareSize) {
        lastAppliedSquareSize = squareSize;
        const pxStr = `${squareSize}px`;
        canvasHousing.style.width = pxStr;
        canvasHousing.style.height = pxStr;
        document.documentElement.style.setProperty('--canvas-w', pxStr);
      }
      if (colW !== lastAppliedColW) {
        lastAppliedColW = colW;
        document.documentElement.style.setProperty('--atelier-col-w', `${colW}px`);
      }
      invalidateHousingRect();
    }

    function scheduleFitCanvas() {
      if (fitRafId === null) {
        fitRafId = requestAnimationFrame(fitCanvasToAvailableArena);
      }
    }

    if (typeof ResizeObserver !== 'undefined' && arenaMiddle) {
      const ro = new ResizeObserver(scheduleFitCanvas);
      ro.observe(arenaMiddle);
    }
    window.addEventListener('resize', scheduleFitCanvas);

    // Inline White Ink Meter UI (no floating canvas-covering overlay)
    function updateWhiteCylinderUI() {
      const pct = Math.max(0, Math.min(100, state.whiteRemaining));
      if (whiteMiniFill) {
        whiteMiniFill.style.width = `${pct}%`;
        whiteMiniFill.classList.remove('warning', 'danger');
      }
      if (dom.toolWhiteBtn) {
        dom.toolWhiteBtn.setAttribute('aria-label', `白修正 残量${Math.ceil(pct)}%`);
      }

      if (pct <= 0) {
        if (whiteMiniFill) whiteMiniFill.classList.add('danger');
      } else if (pct <= 25) {
        if (whiteMiniFill) whiteMiniFill.classList.add('warning');
      }
    }

    function updateUndoRedoButtons() {
      if (undoBtn) undoBtn.disabled = state.strokes.length === 0;
      if (redoBtn) redoBtn.disabled = state.redoStack.length === 0;
      if (prevInkBtn) prevInkBtn.disabled = state.seedHistory.length === 0;
      if (dom.openRevealBtn) {
        dom.openRevealBtn.classList.toggle('is-standby', state.strokes.length === 0);
      }
      if (typeof onStrokesChanged === 'function') {
        onStrokesChanged(state.strokes.length);
      }
    }

    function redrawAllStrokes(forceFullReplay = false) {
      brushEngine.redrawAllStrokes(state.strokes, forceFullReplay);
    }

    // Zoom & Rotation
    function updateZoomCellActiveUI() {
      zoomCellBtns.forEach((btn) => {
        const gx = Number(btn.dataset.gx);
        const gy = Number(btn.dataset.gy);
        const isMatch = Math.abs(gx - state.zoomPanX) < 0.16 && Math.abs(gy - state.zoomPanY) < 0.16;
        btn.classList.toggle('active', isMatch);
      });
    }

    function applyZoomTransform() {
      invalidateHousingRect();
      if (!state.zoomActive || state.zoomScale <= 1.02 || state.phase !== 'drawing') {
        state.zoomActive = false;
        state.zoomScale = 1.0;
        canvasZoomStage.style.transform = 'scale(1) translate(0%, 0%)';
        zoomNavOverlay.classList.remove('visible', 'drawing-active');
        if (zoomToggleBtn) zoomToggleBtn.classList.remove('active-toggle');
        if (zoomBtnLabel) zoomBtnLabel.textContent = '拡大';
        state.zoomDragMode = false;
        if (zoomPanDragBtn) zoomPanDragBtn.classList.remove('active');
        drawCanvas.classList.remove('pan-cursor');
        return;
      }

      const s = Math.max(1.15, Math.min(3.5, state.zoomScale));
      state.zoomScale = s;
      zoomNavOverlay.classList.add('visible');
      if (zoomToggleBtn) zoomToggleBtn.classList.add('active-toggle');
      if (zoomBtnLabel) zoomBtnLabel.textContent = `${s.toFixed(1)}x`;

      const clampedX = Math.max(0, Math.min(1, state.zoomPanX));
      const clampedY = Math.max(0, Math.min(1, state.zoomPanY));
      state.zoomPanX = clampedX;
      state.zoomPanY = clampedY;

      const panSpanPct = (1 - 1 / s) * 100;
      const txPct = -clampedX * panSpanPct;
      const tyPct = -clampedY * panSpanPct;
      canvasZoomStage.style.transform = `scale(${s.toFixed(3)}) translate(${txPct.toFixed(2)}%, ${tyPct.toFixed(2)}%)`;
      updateZoomCellActiveUI();
    }

    function setCanvasRotation(deg, showPulse = true) {
      const norm = ((Number(deg) % 360) + 360) % 360;
      state.rotation = [0, 90, 180, 270].includes(norm) ? norm : 0;

      canvasRotateStage.style.transform = `rotate(${state.rotation}deg)`;
      if (rotateBtnLabel) rotateBtnLabel.textContent = `${state.rotation}°`;
      if (rotationIndicatorLabel) rotationIndicatorLabel.textContent = `${state.rotation}°`;
      if (rotationIndicatorPill) {
        rotationIndicatorPill.classList.toggle('visible', state.rotation !== 0 || showPulse);
        if (showPulse) {
          rotationIndicatorPill.classList.remove('pulse');
          void rotationIndicatorPill.offsetWidth;
          rotationIndicatorPill.classList.add('pulse');
          if (rotatePulseTimer) clearTimeout(rotatePulseTimer);
          rotatePulseTimer = setTimeout(() => {
            rotationIndicatorPill.classList.remove('pulse');
            if (state.rotation === 0) {
              rotationIndicatorPill.classList.remove('visible');
            }
          }, 900);
        }
      }

      if (state.seed > 0) {
        try {
          const url = new URL(window.location.href);
          if (state.rotation > 0) url.searchParams.set('r', String(state.rotation));
          else url.searchParams.delete('r');
          window.history.replaceState({}, '', url.toString());
        } catch (_) {}
      }

      if (state.phase === 'drawing') {
        scheduleDraftSave();
      }
    }

    function rotateCanvasBy90() {
      if (state.isRecordingVideo) return;
      if (state.phase !== 'drawing' && state.phase !== 'showcase') return;
      const nextDeg = (state.rotation + 90) % 360;
      setCanvasRotation(nextDeg, true);
    }

    function getCanvasPoint(evt, rect) {
      const r = rect || getHousingRect();
      const u = (evt.clientX - r.left) / Math.max(1, r.width);
      const v = (evt.clientY - r.top) / Math.max(1, r.height);
      const activeScale = (state.zoomActive && state.phase === 'drawing') ? state.zoomScale : 1.0;
      return mapNormalizedToCanvasPoint(
        u,
        v,
        activeScale,
        state.zoomPanX,
        state.zoomPanY,
        state.rotation
      );
    }

    function updateTouchCursorOverlay(evt, rect) {
      if (state.phase !== 'drawing' || state.zoomDragMode) {
        touchBrushCursor.classList.remove('active');
        return;
      }
      const housingRect = rect || getHousingRect();
      const localX = evt.clientX - housingRect.left;
      const localY = evt.clientY - housingRect.top;
      const scaleRatio = (housingRect.width / CANVAS_SIZE) * (state.zoomActive ? state.zoomScale : 1);
      const visualDiameter = Math.max(8, state.brushSize * scaleRatio);

      touchBrushCursor.dataset.tool = state.tool;
      touchBrushCursor.style.width = `${visualDiameter}px`;
      touchBrushCursor.style.height = `${visualDiameter}px`;
      touchBrushCursor.style.left = `${localX}px`;
      touchBrushCursor.style.top = `${localY}px`;
      touchBrushCursor.classList.add('active');
    }

    // Charge-hold visual loop
    function stopButtonChargeLoop() {
      if (buttonChargeRafId !== null) {
        cancelAnimationFrame(buttonChargeRafId);
        buttonChargeRafId = null;
      }
    }

    function clearSlamChargeState() {
      stopButtonChargeLoop();
      buttonChargeStartAt = 0;
      canvasHousing.classList.remove('charging', 'charge-tier-1', 'charge-tier-2');
      if (slamBtn) slamBtn.classList.remove('charging-hold');
      if (slamSubHint) {
        slamSubHint.textContent = defaultSlamHintText;
        slamSubHint.classList.remove('charge-active');
      }
      soundEngine.stopChargeSound();
    }

    function startChargeVisualFeedback(startedAt) {
      canvasHousing.classList.add('charging');
      if (slamSubHint) slamSubHint.classList.add('charge-active');
      soundEngine.startChargeSound();

      const updateLoop = () => {
        if (!canvasHousing.classList.contains('charging')) return;
        const elapsed = performance.now() - startedAt;
        const power = computeChargePower(elapsed);
        canvasHousing.classList.toggle('charge-tier-1', power === 1);
        canvasHousing.classList.toggle('charge-tier-2', power >= 2);
        if (slamSubHint) {
          slamSubHint.textContent = getChargePowerLabel(power);
        }
        buttonChargeRafId = requestAnimationFrame(updateLoop);
      };
      stopButtonChargeLoop();
      buttonChargeRafId = requestAnimationFrame(updateLoop);
    }

    function finalizeCurrentStroke() {
      touchBrushCursor.classList.remove('active');
      canvasZoomStage.classList.remove('dragging-pan');
      zoomNavOverlay.classList.remove('drawing-active');

      const lastSpeed = state.currentStroke ? state.currentStroke.lastSpeed : 0;
      soundEngine.endBrushStroke(lastSpeed);

      if (state.currentStroke && state.currentStroke.points.length > 0) {
        const pts = state.currentStroke.points;
        const activeTool = state.currentStroke.tool;

        if (
          activeTool !== 'white' &&
          activeTool !== 'eraser' &&
          pts.length >= 2 &&
          state.currentStroke.lastSpeed > 3.2
        ) {
          const pLast = pts[pts.length - 1];
          const pPrev = pts[pts.length - 2];
          const dx = pLast.x - pPrev.x;
          const dy = pLast.y - pPrev.y;
          const len = Math.hypot(dx, dy);
          if (len > 0.8) {
            const ux = dx / len;
            const uy = dy / len;
            const taperDist = Math.min(28, Math.max(4.5, state.currentStroke.lastSpeed * 1.15));
            const midPt1 = {
              x: pLast.x + ux * (taperDist * 0.36),
              y: pLast.y + uy * (taperDist * 0.36),
              w: Math.max(1.1, pLast.w * 0.56)
            };
            const midPt2 = {
              x: pLast.x + ux * (taperDist * 0.72),
              y: pLast.y + uy * (taperDist * 0.72),
              w: Math.max(0.7, pLast.w * 0.25)
            };
            const tipPt = {
              x: pLast.x + ux * taperDist,
              y: pLast.y + uy * taperDist,
              w: Math.max(0.45, pLast.w * 0.08)
            };
            pts.push(midPt1);
            brushEngine.renderLiveSplineStep(pts, activeTool);
            pts.push(midPt2);
            brushEngine.renderLiveSplineStep(pts, activeTool);
            pts.push(tipPt);
            brushEngine.renderLiveSplineStep(pts, activeTool);
          }
        }

        brushEngine.renderLiveSplineTail(pts, activeTool);

        state.currentStroke.whiteAfter = state.whiteRemaining;
        state.strokes.push(state.currentStroke);
        brushEngine.syncCommittedFromDrawCanvas(state.strokes.length);
        updateUndoRedoButtons();
        scheduleDraftSave();
      }
      state.currentStroke = null;
      state.isPointerDown = false;
      state.isPanningDrag = false;
      state.activePointerId = null;
    }

    // Pointer Interaction Handlers
    function handlePointerDown(evt) {
      if (evt.pointerType === 'touch') {
        state.lastTouchTime = performance.now();
        state.activeTouchPointers.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
      }

      if (state.phase === 'idle') {
        const now = performance.now();
        state.idleSwipeStart = {
          x: evt.clientX,
          y: evt.clientY,
          pointerId: evt.pointerId,
          startedAt: now
        };
        startChargeVisualFeedback(now);
        return;
      }

      if (state.phase !== 'drawing') return;
      if (evt.button !== undefined && evt.button !== 0) return;

      const rect = getHousingRect(true);

      // 2-finger pinch & pan: cancel accidental 1-finger start dot & refund white ink
      if (state.activeTouchPointers.size >= 2) {
        if (state.isPointerDown) {
          soundEngine.stopBrushNodesImmediate();
          if (state.currentStroke && typeof state.currentStroke.whiteBefore === 'number') {
            state.whiteRemaining = state.currentStroke.whiteBefore;
            updateWhiteCylinderUI();
          }
          zoomNavOverlay.classList.remove('drawing-active');
          state.currentStroke = null;
          state.isPointerDown = false;
          redrawAllStrokes();
        }
        const pts = Array.from(state.activeTouchPointers.values());
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const span = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        state.twoFingerMidStart = {
          x: midX,
          y: midY,
          span: Math.max(12, span),
          panX: state.zoomPanX,
          panY: state.zoomPanY,
          startScale: state.zoomActive ? state.zoomScale : 1.0
        };
        canvasZoomStage.classList.add('dragging-pan');
        return;
      }

      if (state.zoomActive && state.zoomDragMode) {
        evt.preventDefault();
        try {
          drawCanvas.setPointerCapture(evt.pointerId);
        } catch (_) {}
        state.isPanningDrag = true;
        state.activePointerId = evt.pointerId;
        state.panStartClientX = evt.clientX;
        state.panStartClientY = evt.clientY;
        state.panStartOriginX = state.zoomPanX;
        state.panStartOriginY = state.zoomPanY;
        canvasZoomStage.classList.add('dragging-pan');
        return;
      }

      if (state.tool === 'white' && state.whiteRemaining <= 0) {
        showToast('修正液が空です（他の筆に切り替えるか1画戻してください）');
        return;
      }

      evt.preventDefault();
      try {
        drawCanvas.setPointerCapture(evt.pointerId);
      } catch (_) {}

      state.isPointerDown = true;
      state.activePointerId = evt.pointerId;
      state.redoStack = [];
      zoomNavOverlay.classList.add('drawing-active');

      const whiteBefore = state.whiteRemaining;
      const pt = getCanvasPoint(evt, rect);
      const startPoint = { x: pt.x, y: pt.y, w: state.brushSize };

      if (state.tool === 'white') {
        const tapCost = Math.max(0.02, (state.brushSize / 13) * 0.11);
        state.whiteRemaining = Math.max(0, state.whiteRemaining - tapCost);
        updateWhiteCylinderUI();
      }

      state.currentStroke = {
        tool: state.tool,
        size: state.brushSize,
        points: [startPoint],
        whiteBefore,
        whiteAfter: state.whiteRemaining,
        lastSpeed: 0
      };

      soundEngine.startBrushStroke(state.tool, state.brushSize);
      updateTouchCursorOverlay(evt, rect);
      brushEngine.renderLiveSplineStep(state.currentStroke.points, state.tool);
      updateUndoRedoButtons();
    }

    function handlePointerMove(evt) {
      if (state.activeTouchPointers.has(evt.pointerId)) {
        state.activeTouchPointers.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
      }

      if (state.phase === 'idle' && state.idleSwipeStart && state.idleSwipeStart.pointerId === evt.pointerId) {
        const dx = evt.clientX - state.idleSwipeStart.x;
        const dy = evt.clientY - state.idleSwipeStart.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 34) {
          const duration = performance.now() - state.idleSwipeStart.startedAt;
          // Fast whip swipe feels energetic (minimum power 1), long hold + swipe reaches power 2
          const power = Math.max(1, computeChargePower(duration));
          const dir = computeSwipeDirection(dx, dy, 24);
          state.idleSwipeStart = null;
          clearSlamChargeState();
          onSlamTriggered({ power, dir });
        }
        return;
      }

      const rect = getHousingRect();

      if (state.phase === 'drawing' && !state.isPointerDown && !state.isPanningDrag && evt.pointerType === 'mouse') {
        updateTouchCursorOverlay(evt, rect);
      }

      // Continuous 2-finger pinch-to-zoom (1.0x – 3.5x) & simultaneous pan
      if (state.activeTouchPointers.size >= 2 && state.twoFingerMidStart) {
        const pts = Array.from(state.activeTouchPointers.values());
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const span = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const scaleRatio = span / state.twoFingerMidStart.span;
        const nextScale = Math.max(1.0, Math.min(3.5, state.twoFingerMidStart.startScale * scaleRatio));

        if (!state.zoomActive && nextScale > 1.12) {
          state.zoomActive = true;
          state.zoomScale = nextScale;
          state.zoomPanX = Math.max(0, Math.min(1, (midX - rect.left) / Math.max(1, rect.width)));
          state.zoomPanY = Math.max(0, Math.min(1, (midY - rect.top) / Math.max(1, rect.height)));
          state.twoFingerMidStart.panX = state.zoomPanX;
          state.twoFingerMidStart.panY = state.zoomPanY;
          state.twoFingerMidStart.x = midX;
          state.twoFingerMidStart.y = midY;
          applyZoomTransform();
          return;
        }

        if (state.zoomActive) {
          if (nextScale <= 1.06) {
            state.zoomActive = false;
            state.zoomScale = 1.0;
            applyZoomTransform();
            return;
          }
          state.zoomScale = nextScale;
          const dxNorm = (midX - state.twoFingerMidStart.x) / Math.max(1, rect.width);
          const dyNorm = (midY - state.twoFingerMidStart.y) / Math.max(1, rect.height);
          state.zoomPanX = Math.max(0, Math.min(1, state.twoFingerMidStart.panX - dxNorm));
          state.zoomPanY = Math.max(0, Math.min(1, state.twoFingerMidStart.panY - dyNorm));
          applyZoomTransform();
        }
        return;
      }

      if (state.isPanningDrag && state.activePointerId === evt.pointerId) {
        const dxNorm = (evt.clientX - state.panStartClientX) / Math.max(1, rect.width);
        const dyNorm = (evt.clientY - state.panStartClientY) / Math.max(1, rect.height);
        state.zoomPanX = Math.max(0, Math.min(1, state.panStartOriginX - dxNorm));
        state.zoomPanY = Math.max(0, Math.min(1, state.panStartOriginY - dyNorm));
        applyZoomTransform();
        return;
      }

      if (!state.isPointerDown || state.phase !== 'drawing') return;
      if (state.activePointerId !== null && evt.pointerId !== state.activePointerId) return;
      if (!state.currentStroke) return;

      updateTouchCursorOverlay(evt, rect);

      const coalesced = typeof evt.getCoalescedEvents === 'function' ? evt.getCoalescedEvents() : null;
      const sampleEvents = coalesced && coalesced.length > 0 ? coalesced : [evt];

      for (let i = 0; i < sampleEvents.length; i++) {
        if (!state.currentStroke) break;
        const subEvt = sampleEvents[i];
        const pt = getCanvasPoint(subEvt, rect);
        const pts = state.currentStroke.points;
        const prev = pts[pts.length - 1];
        const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);

        if (dist < 1.8) continue;

        state.currentStroke.lastSpeed = dist;
        if (i === sampleEvents.length - 1) {
          soundEngine.updateBrushStroke(dist, state.currentStroke.size, state.currentStroke.tool);
        }

        const speedFactor = Math.max(0.36, Math.min(1.26, 1.2 - dist * 0.014));
        const rawTargetW = Math.max(1.8, state.currentStroke.size * speedFactor);
        const prevW = typeof prev.w === 'number' ? prev.w : state.currentStroke.size;
        const dynamicW = Math.max(1.6, prevW * 0.62 + rawTargetW * 0.38);

        if (state.currentStroke.tool === 'white') {
          if (state.whiteRemaining <= 0) {
            finalizeCurrentStroke();
            showToast('修正液が尽きました');
            return;
          }

          const thicknessMultiplier = Math.max(0.15, state.currentStroke.size / 13);
          const neededPct = (dist / MAX_WHITE_INK_DISTANCE) * 100 * thicknessMultiplier;

          if (neededPct >= state.whiteRemaining) {
            const ratio = state.whiteRemaining / neededPct;
            const clampX = prev.x + (pt.x - prev.x) * ratio;
            const clampY = prev.y + (pt.y - prev.y) * ratio;
            const endPt = { x: clampX, y: clampY, w: dynamicW * 0.55 };

            pts.push(endPt);
            brushEngine.renderLiveSplineStep(pts, 'white');
            brushEngine.renderLiveSplineTail(pts, 'white');

            state.whiteRemaining = 0;
            state.currentStroke.whiteAfter = 0;
            updateWhiteCylinderUI();
            finalizeCurrentStroke();
            showToast('修正液を使いきりました');
            return;
          } else {
            state.whiteRemaining = Math.max(0, state.whiteRemaining - neededPct);
            state.currentStroke.whiteAfter = state.whiteRemaining;
            updateWhiteCylinderUI();
          }
        }

        const nextPt = { x: pt.x, y: pt.y, w: dynamicW };
        pts.push(nextPt);
        brushEngine.renderLiveSplineStep(pts, state.currentStroke.tool);
      }
    }

    function handlePointerUpOrCancel(evt) {
      if (evt && evt.pointerId !== undefined) {
        state.activeTouchPointers.delete(evt.pointerId);
      } else {
        state.activeTouchPointers.clear();
      }
      if (state.activeTouchPointers.size < 2) {
        state.twoFingerMidStart = null;
      }

      if ((!evt || evt.type === 'blur' || evt.type === 'pointercancel') && buttonChargeStartAt > 0) {
        clearSlamChargeState();
      }

      if (state.idleSwipeStart && (!evt || evt.pointerId === undefined || evt.pointerId === state.idleSwipeStart.pointerId)) {
        const swipeInfo = state.idleSwipeStart;
        state.idleSwipeStart = null;
        const duration = performance.now() - swipeInfo.startedAt;
        const dx = evt && typeof evt.clientX === 'number' ? evt.clientX - swipeInfo.x : 0;
        const dy = evt && typeof evt.clientY === 'number' ? evt.clientY - swipeInfo.y : 0;
        clearSlamChargeState();
        if (evt && evt.type === 'pointerup' && state.phase === 'idle') {
          onSlamTriggered({
            power: computeChargePower(duration),
            dir: computeSwipeDirection(dx, dy, 20)
          });
        }
        return;
      }

      if (state.isPanningDrag && (!evt || evt.pointerId === undefined || evt.pointerId === state.activePointerId)) {
        state.isPanningDrag = false;
        state.activePointerId = null;
        canvasZoomStage.classList.remove('dragging-pan');
        return;
      }

      if (!state.isPointerDown) return;
      if (state.activePointerId !== null && evt && evt.pointerId !== undefined && evt.pointerId !== state.activePointerId) return;
      finalizeCurrentStroke();
    }

    function performUndo() {
      if (state.phase !== 'drawing' || state.strokes.length === 0) return;
      const popped = state.strokes.pop();
      state.redoStack.push(popped);
      state.whiteRemaining = popped.whiteBefore;
      updateWhiteCylinderUI();
      redrawAllStrokes();
      updateUndoRedoButtons();
      scheduleDraftSave();
    }

    function performRedo() {
      if (state.phase !== 'drawing' || state.redoStack.length === 0) return;
      const restored = state.redoStack.pop();
      state.strokes.push(restored);
      state.whiteRemaining = restored.whiteAfter;
      updateWhiteCylinderUI();
      brushEngine.renderWholeStroke(restored);
      brushEngine.syncCommittedFromDrawCanvas(state.strokes.length);
      updateUndoRedoButtons();
      scheduleDraftSave();
    }

    // Bind Canvas & Slam Button Events
    drawCanvas.addEventListener('pointerdown', handlePointerDown);
    drawCanvas.addEventListener('pointermove', handlePointerMove);
    drawCanvas.addEventListener('pointerleave', () => {
      touchBrushCursor.classList.remove('active');
    });
    window.addEventListener('pointerup', handlePointerUpOrCancel);
    window.addEventListener('pointercancel', handlePointerUpOrCancel);
    window.addEventListener('blur', handlePointerUpOrCancel);

    canvasHousing.addEventListener('wheel', (evt) => {
      if (state.phase !== 'drawing') return;
      evt.preventDefault();
      const rect = getHousingRect();
      const step = evt.deltaY < 0 ? 0.25 : -0.25;
      const nextScale = Math.max(1.0, Math.min(3.5, (state.zoomActive ? state.zoomScale : 1.0) + step));
      if (nextScale > 1.05) {
        if (!state.zoomActive) {
          state.zoomPanX = Math.max(0, Math.min(1, (evt.clientX - rect.left) / Math.max(1, rect.width)));
          state.zoomPanY = Math.max(0, Math.min(1, (evt.clientY - rect.top) / Math.max(1, rect.height)));
        }
        state.zoomActive = true;
        state.zoomScale = nextScale;
      } else {
        state.zoomActive = false;
        state.zoomScale = 1.0;
      }
      applyZoomTransform();
    }, { passive: false });

    if (slamBtn) {
      slamBtn.addEventListener('pointerdown', () => {
        if (state.phase !== 'idle') return;
        buttonHandledViaPointer = false;
        buttonChargeStartAt = performance.now();
        slamBtn.classList.add('charging-hold');
        startChargeVisualFeedback(buttonChargeStartAt);
      });
      slamBtn.addEventListener('pointerup', () => {
        if (state.phase !== 'idle' || buttonChargeStartAt <= 0) return;
        const duration = performance.now() - buttonChargeStartAt;
        buttonHandledViaPointer = true;
        clearSlamChargeState();
        onSlamTriggered({ power: computeChargePower(duration), dir: 0 });
      });
      slamBtn.addEventListener('pointerleave', clearSlamChargeState);
      slamBtn.addEventListener('pointercancel', clearSlamChargeState);
      slamBtn.addEventListener('click', () => {
        if (buttonHandledViaPointer) {
          buttonHandledViaPointer = false;
          return;
        }
        clearSlamChargeState();
        onSlamTriggered({ power: 1, dir: 0 });
      });
    }

    if (zoomToggleBtn) {
      zoomToggleBtn.addEventListener('click', () => {
        if (!state.zoomActive) {
          state.zoomActive = true;
          state.zoomScale = 2.0;
          applyZoomTransform();
          showToast('ズーム中：2本指ピンチで無段階拡大・ドラッグ移動できます');
        } else {
          state.zoomActive = false;
          state.zoomScale = 1.0;
          applyZoomTransform();
        }
      });
    }

    if (zoomGridToggleBtn && zoomGrid3x3) {
      zoomGridToggleBtn.addEventListener('click', () => {
        const isCollapsed = zoomGrid3x3.classList.toggle('collapsed');
        zoomGridToggleBtn.classList.toggle('active', !isCollapsed);
      });
    }

    zoomCellBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.zoomPanX = Number(btn.dataset.gx);
        state.zoomPanY = Number(btn.dataset.gy);
        applyZoomTransform();
      });
    });

    if (zoomPanDragBtn) {
      zoomPanDragBtn.addEventListener('click', () => {
        state.zoomDragMode = !state.zoomDragMode;
        zoomPanDragBtn.classList.toggle('active', state.zoomDragMode);
        drawCanvas.classList.toggle('pan-cursor', state.zoomDragMode);
        showToast(state.zoomDragMode ? '移動モード ON（和紙をなぞって表示位置を移動）' : '描画モードに戻りました');
      });
    }

    if (zoomCloseBtn) {
      zoomCloseBtn.addEventListener('click', () => {
        state.zoomActive = false;
        state.zoomScale = 1.0;
        applyZoomTransform();
      });
    }

    if (undoBtn) undoBtn.addEventListener('click', performUndo);
    if (redoBtn) redoBtn.addEventListener('click', performRedo);

    return {
      fitCanvasToAvailableArena,
      scheduleFitCanvas,
      invalidateHousingRect,
      updateWhiteCylinderUI,
      updateUndoRedoButtons,
      redrawAllStrokes,
      applyZoomTransform,
      setCanvasRotation,
      rotateCanvasBy90,
      finalizeCurrentStroke,
      clearSlamChargeState,
      performUndo,
      performRedo
    };
  }

  exports.computeChargePower = computeChargePower;
  exports.computeSwipeDirection = computeSwipeDirection;
  exports.createCanvasController = createCanvasController;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
