/**
 * 墨見立 SUMI-MITATE — Main Application Controller
 * Orchestrates game phases, pointer/touch drawing, 2-finger pinch zoom & pan,
 * real-time brush-on-washi audio, 90° rotation, challenge timer, timelapse, and quiz mode.
 */
(function (exports) {
  'use strict';

  const {
    CANVAS_SIZE,
    MAX_WHITE_INK_DISTANCE,
    CHALLENGE_TIME_SEC,
    CHALLENGE_WORDS,
    formatPlaqueText,
    createSeededRandom,
    generateRandomSeed,
    encodeQuizPayload,
    decodeQuizPayload,
    checkQuizAnswerMatch,
    mapNormalizedToCanvasPoint,
    loadGalleryFromStorage,
    saveArtworkToGallery,
    deleteArtworkFromGallery,
    saveDraftToStorage,
    loadDraftFromStorage,
    clearDraftFromStorage,
    isSafeImageDataUrl,
    buildSplineSegments,
    SoundEngine,
    SplatEngine,
    BrushEngine,
    renderAuthenticSealToCanvas,
    renderCustomImageToCanvas,
    saveSignaturePrefsToStorage,
    loadSignaturePrefsFromStorage,
    ArtworkExporter
  } = exports;

  function initSumiMitateApp() {
    const state = {
      phase: 'idle',
      mode: 'free',
      seed: 0,
      seedHistory: [],
      rotation: 0,
      hasSharedUrlSeed: false,
      pinkSplashed: false,
      challengeWord: '龍',
      artworkTitle: '',
      quizHiddenMode: false,
      quizSolved: false,
      quizHintCount: 0,
      tool: 'sumi',
      brushSize: 13,
      zoomActive: false,
      zoomScale: 1.0,
      zoomPanX: 0.5,
      zoomPanY: 0.5,
      zoomDragMode: false,
      isPanningDrag: false,
      panStartClientX: 0,
      panStartClientY: 0,
      panStartOriginX: 0.5,
      panStartOriginY: 0.5,
      whiteRemaining: 100,
      strokes: [],
      redoStack: [],
      currentStroke: null,
      isPointerDown: false,
      activePointerId: null,
      activeTouchPointers: new Map(),
      twoFingerMidStart: null,
      idleSwipeStart: null,
      soundEnabled: true,
      timerRemaining: CHALLENGE_TIME_SEC,
      timerIntervalId: null,
      timelapseRafId: null,
      isRecordingVideo: false,

      signatureMode: 'none',
      signaturePos: 'right',
      stampText: '',
      stampStyle: 'shubun',
      customSignImage: null,
      customSignDataUrl: '',
      autoKnockoutWhite: false,
      lastTouchTime: 0
    };

    // DOM Elements
    const splatCanvas = document.getElementById('splatCanvas');
    const drawCanvas = document.getElementById('drawCanvas');
    const fxCanvas = document.getElementById('fxCanvas');
    const splatCtx = splatCanvas.getContext('2d');
    const drawCtx = drawCanvas.getContext('2d');
    const fxCtx = fxCanvas.getContext('2d');

    const canvasZoomStage = document.getElementById('canvasZoomStage');
    const canvasRotateStage = document.getElementById('canvasRotateStage');
    const slamImpactFlash = document.getElementById('slamImpactFlash');
    const touchBrushCursor = document.getElementById('touchBrushCursor');
    const rotationIndicatorPill = document.getElementById('rotationIndicatorPill');
    const rotationIndicatorLabel = document.getElementById('rotationIndicatorLabel');

    const arenaMiddle = document.getElementById('arenaMiddle');
    const artworkFrameUnit = document.getElementById('artworkFrameUnit');
    const canvasHousing = document.getElementById('canvasHousing');
    const zoomNavOverlay = document.getElementById('zoomNavOverlay');
    const zoomGrid3x3 = document.getElementById('zoomGrid3x3');
    const zoomGridToggleBtn = document.getElementById('zoomGridToggleBtn');
    const zoomCloseBtn = document.getElementById('zoomCloseBtn');
    const zoomPanDragBtn = document.getElementById('zoomPanDragBtn');
    const zoomCellBtns = document.querySelectorAll('.zoom-cell-btn[data-gx]');

    const idleWatermark = document.getElementById('idleWatermark');
    const idleSeedNotice = document.getElementById('idleSeedNotice');
    const idleModeCards = document.querySelectorAll('.idle-mode-card[data-selectmode]');
    const paperStageBar = document.getElementById('paperStageBar');
    const extraMenuAnchor = document.getElementById('extraMenuAnchor');
    const extraToolsBtn = document.getElementById('extraToolsBtn');
    const extraToolsPopover = document.getElementById('extraToolsPopover');
    const extraActiveDot = document.getElementById('extraActiveDot');
    const pinkStatusBadge = document.getElementById('pinkStatusBadge');
    const whiteMiniFill = document.getElementById('whiteMiniFill');
    const stampZoneGuide = document.getElementById('stampZoneGuide');
    const whiteCylinderHud = document.getElementById('whiteCylinderHud');
    const cylinderFill = document.getElementById('cylinderFill');
    const cylinderPct = document.getElementById('cylinderPct');

    const modeFreeBtn = document.getElementById('modeFreeBtn');
    const modeChallengeBtn = document.getElementById('modeChallengeBtn');
    const promptBadge = document.getElementById('promptBadge');
    const promptLabel = document.getElementById('promptLabel');
    const promptWord = document.getElementById('promptWord');
    const passChallengeBtn = document.getElementById('passChallengeBtn');
    const timerChip = document.getElementById('timerChip');

    const openGalleryBtn = document.getElementById('openGalleryBtn');
    const galleryCountBadge = document.getElementById('galleryCountBadge');
    const seedShareBtn = document.getElementById('seedShareBtn');
    const seedLabel = document.getElementById('seedLabel');
    const openHelpBtn = document.getElementById('openHelpBtn');
    const soundToggleBtn = document.getElementById('soundToggleBtn');
    const soundIconUse = document.getElementById('soundIconUse');

    const deckPhase1 = document.getElementById('deckPhase1');
    const deckPhase2 = document.getElementById('deckPhase2');
    const deckPhase3 = document.getElementById('deckPhase3');
    const showcaseDeck = document.getElementById('showcaseDeck');

    const slamBtn = document.getElementById('slamBtn');
    const toolSumiBtn = document.getElementById('toolSumiBtn');
    const toolUsuzumiBtn = document.getElementById('toolUsuzumiBtn');
    const toolGoldBtn = document.getElementById('toolGoldBtn');
    const toolWhiteBtn = document.getElementById('toolWhiteBtn');
    const toolEraserBtn = document.getElementById('toolEraserBtn');
    const sizeBtns = document.querySelectorAll('.size-btn');
    const zoomToggleBtn = document.getElementById('zoomToggleBtn');
    const zoomBtnLabel = document.getElementById('zoomBtnLabel');
    const undoBtn = document.getElementById('undoBtn');
    const redoBtn = document.getElementById('redoBtn');
    const rotateCanvasBtn = document.getElementById('rotateCanvasBtn');
    const rotateBtnLabel = document.getElementById('rotateBtnLabel');
    const pinkSplashBtn = document.getElementById('pinkSplashBtn');
    const compareDrawBtn = document.getElementById('compareDrawBtn');
    const prevInkBtn = document.getElementById('prevInkBtn');
    const resplatBtn = document.getElementById('resplatBtn');
    const openRevealBtn = document.getElementById('openRevealBtn');

    const revelationModal = document.getElementById('revelationModal');
    const artworkTitleInput = document.getElementById('artworkTitleInput');
    const challengeLockNotice = document.getElementById('challengeLockNotice');
    const cancelRevealBtn = document.getElementById('cancelRevealBtn');
    const confirmRevealBtn = document.getElementById('confirmRevealBtn');

    const shareActionModal = document.getElementById('shareActionModal');
    const openShareModalBtn = document.getElementById('openShareModalBtn');
    const closeShareModalBtn = document.getElementById('closeShareModalBtn');

    const saveActionModal = document.getElementById('saveActionModal');
    const openSaveModalBtn = document.getElementById('openSaveModalBtn');
    const closeSaveModalBtn = document.getElementById('closeSaveModalBtn');
    const savePreviewImg = document.getElementById('savePreviewImg');
    const saveViaShareBtn = document.getElementById('saveViaShareBtn');
    const saveKindTabBtns = document.querySelectorAll('.sig-tab-btn[data-savekind]');

    const helpGuideModal = document.getElementById('helpGuideModal');
    const closeHelpBtn = document.getElementById('closeHelpBtn');

    const galleryModal = document.getElementById('galleryModal');
    const closeGalleryBtn = document.getElementById('closeGalleryBtn');
    const galleryGrid = document.getElementById('galleryGrid');

    const confirmActionModal = document.getElementById('confirmActionModal');
    const confirmModalMessage = document.getElementById('confirmModalMessage');
    const confirmCancelBtn = document.getElementById('confirmCancelBtn');
    const confirmProceedBtn = document.getElementById('confirmProceedBtn');

    const sigTabBtns = document.querySelectorAll('.sig-tab-btn[data-sigmode]');
    const sigPosBtns = document.querySelectorAll('.sig-mini-chip[data-sigpos]');
    const sigSealStyleBtns = document.querySelectorAll('.sig-mini-chip[data-sealstyle]');
    const sigBodyStamp = document.getElementById('sigBodyStamp');
    const sigBodyImage = document.getElementById('sigBodyImage');
    const sigStampTextInput = document.getElementById('sigStampTextInput');
    const sigImageFileInput = document.getElementById('sigImageFileInput');
    const sigAutoKnockoutBtn = document.getElementById('sigAutoKnockoutBtn');
    const sigKnockoutLabel = document.getElementById('sigKnockoutLabel');
    const sigPreviewCanvasStamp = document.getElementById('sigPreviewCanvasStamp');
    const sigPreviewCanvasImage = document.getElementById('sigPreviewCanvasImage');

    const signatureOverlayBox = document.getElementById('signatureOverlayBox');
    const signatureOverlayCanvas = document.getElementById('signatureOverlayCanvas');

    const framePlaque = document.getElementById('framePlaque');

    const quizGuessPanel = document.getElementById('quizGuessPanel');
    const quizStatusText = document.getElementById('quizStatusText');
    const quizGuessInput = document.getElementById('quizGuessInput');
    const quizSubmitBtn = document.getElementById('quizSubmitBtn');
    const quizHintBtn = document.getElementById('quizHintBtn');
    const quizRevealBtn = document.getElementById('quizRevealBtn');
    const quizDrawSameInkBtn = document.getElementById('quizDrawSameInkBtn');

    const replayTimelapseBtn = document.getElementById('replayTimelapseBtn');
    const compareShowcaseBtn = document.getElementById('compareShowcaseBtn');
    const editStampShowcaseBtn = document.getElementById('editStampShowcaseBtn');
    const saveImageBtn = document.getElementById('saveImageBtn');
    const saveCompareImageBtn = document.getElementById('saveCompareImageBtn');
    const saveVideoBtn = document.getElementById('saveVideoBtn');
    const rotateShowcaseBtn = document.getElementById('rotateShowcaseBtn');
    const shareSnsBtn = document.getElementById('shareSnsBtn');
    const shareQuizUrlBtn = document.getElementById('shareQuizUrlBtn');
    const shareSameInkBtn = document.getElementById('shareSameInkBtn');
    const nextGameBtn = document.getElementById('nextGameBtn');
    const toastMsg = document.getElementById('toastMsg');

    let activeSaveKind = 'framed';

    // Engines
    const soundEngine = new SoundEngine({
      getState: () => state
    });
    const splatEngine = new SplatEngine(splatCtx, drawCtx);
    const brushEngine = new BrushEngine(drawCanvas, fxCanvas, splatEngine);

    // Cached bounding rect to prevent layout thrashing on high-frequency pointermove
    let cachedHousingRect = null;
    let lastAppliedSquareSize = 0;
    let fitRafId = null;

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

      const isFramed = state.phase === 'showcase';

      const frameWidthOverhead = isFramed ? 58 : 8;
      const frameHeightOverhead = isFramed ? 94 : 8;

      const maxW = rect.width - frameWidthOverhead;
      const maxH = rect.height - frameHeightOverhead;
      const squareSize = Math.floor(Math.max(170, Math.min(maxW, maxH, isFramed ? 450 : 540)));

      if (squareSize !== lastAppliedSquareSize) {
        lastAppliedSquareSize = squareSize;
        const pxStr = `${squareSize}px`;
        canvasHousing.style.width = pxStr;
        canvasHousing.style.height = pxStr;
        whiteCylinderHud.style.height = `${Math.min(Math.round(squareSize * 0.54), 184)}px`;
      }
      invalidateHousingRect();
    }

    function scheduleFitCanvas() {
      if (fitRafId === null) {
        fitRafId = requestAnimationFrame(fitCanvasToAvailableArena);
      }
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleFitCanvas);
      ro.observe(arenaMiddle);
    }
    window.addEventListener('resize', scheduleFitCanvas);

    // Toast notification
    let toastTimer = null;
    function showToast(message) {
      toastMsg.textContent = message;
      toastMsg.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastMsg.classList.remove('show');
      }, 2500);
    }

    // Debounced Draft Auto-Save to prevent main-thread stalls during rapid dot-tapping
    let draftSaveTimer = null;
    function scheduleDraftSave(immediate = false) {
      if (draftSaveTimer !== null) {
        clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
      }
      if (immediate) {
        saveDraftToStorage(state);
        return;
      }
      draftSaveTimer = setTimeout(() => {
        draftSaveTimer = null;
        saveDraftToStorage(state);
      }, 220);
    }

    function cancelScheduledDraftSave() {
      if (draftSaveTimer !== null) {
        clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
      }
    }

    // Signature & Seal helpers
    function hasActiveSignature() {
      if (state.signatureMode === 'stamp') {
        return Boolean((state.stampText || '').trim());
      }
      if (state.signatureMode === 'image') {
        return Boolean(state.customSignImage);
      }
      return false;
    }

    function refreshSignaturePreviewsAndOverlay() {
      renderAuthenticSealToCanvas(
        sigPreviewCanvasStamp,
        state.stampText || '魂',
        state.stampStyle
      );
      renderCustomImageToCanvas(
        sigPreviewCanvasImage,
        state.customSignImage,
        state.autoKnockoutWhite
      );

      signatureOverlayBox.classList.toggle('pos-left', state.signaturePos === 'left');
      signatureOverlayBox.classList.toggle('pos-right', state.signaturePos !== 'left');
      if (stampZoneGuide) {
        stampZoneGuide.classList.toggle('pos-left', state.signaturePos === 'left');
        stampZoneGuide.classList.toggle('pos-right', state.signaturePos !== 'left');
        stampZoneGuide.textContent = state.signaturePos === 'left' ? '印:左' : '印:右';
      }

      const overCtx = signatureOverlayCanvas.getContext('2d');
      overCtx.clearRect(0, 0, signatureOverlayCanvas.width, signatureOverlayCanvas.height);

      if (state.signatureMode === 'stamp' && (state.stampText || '').trim()) {
        renderAuthenticSealToCanvas(signatureOverlayCanvas, state.stampText, state.stampStyle);
      } else if (state.signatureMode === 'image' && state.customSignImage) {
        renderCustomImageToCanvas(signatureOverlayCanvas, state.customSignImage, state.autoKnockoutWhite);
      }

      if (state.phase === 'showcase' && hasActiveSignature()) {
        signatureOverlayBox.classList.add('visible');
      } else {
        signatureOverlayBox.classList.remove('visible');
      }
    }

    function setSignatureModeUI(mode, save = true) {
      state.signatureMode = mode;
      sigTabBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.sigmode === mode);
      });
      sigBodyStamp.classList.toggle('active', mode === 'stamp');
      sigBodyImage.classList.toggle('active', mode === 'image');
      refreshSignaturePreviewsAndOverlay();
      if (save) saveSignaturePrefsToStorage(state);
    }

    function initSignatureUI() {
      loadSignaturePrefsFromStorage(state);
      sigStampTextInput.value = state.stampText || '';
      sigPosBtns.forEach((b) => b.classList.toggle('active', b.dataset.sigpos === state.signaturePos));
      sigSealStyleBtns.forEach((b) => b.classList.toggle('active', b.dataset.sealstyle === state.stampStyle));
      sigAutoKnockoutBtn.classList.toggle('active', state.autoKnockoutWhite);
      if (sigKnockoutLabel) {
        sigKnockoutLabel.textContent = `白背景を自動透過: ${state.autoKnockoutWhite ? 'ON' : 'OFF'}`;
      }
      setSignatureModeUI(state.signatureMode, false);
    }

    // White ink gauge, Popover & Mode Sync UI helpers
    function syncWhiteCylinderVisibility() {
      const showPill = state.phase === 'drawing' && state.tool === 'white';
      whiteCylinderHud.classList.toggle('inactive', !showPill);
    }

    function syncModeSelectionUI() {
      const isFree = state.mode === 'free';
      modeFreeBtn.classList.toggle('active', isFree);
      modeFreeBtn.setAttribute('aria-selected', isFree ? 'true' : 'false');
      modeChallengeBtn.classList.toggle('active', !isFree);
      modeChallengeBtn.setAttribute('aria-selected', !isFree ? 'true' : 'false');
      idleModeCards.forEach((card) => {
        const active = card.dataset.selectmode === state.mode;
        card.classList.toggle('active', active);
        card.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function syncPinkSplashUI() {
      pinkSplashBtn.classList.toggle('pink-active', state.pinkSplashed);
      if (pinkStatusBadge) {
        pinkStatusBadge.textContent = state.pinkSplashed ? 'ON' : 'OFF';
      }
      if (extraActiveDot) {
        extraActiveDot.classList.toggle('hidden', !state.pinkSplashed);
      }
    }

    function closeExtraToolsPopover() {
      if (!extraToolsPopover) return;
      extraToolsPopover.classList.add('hidden');
      if (extraToolsBtn) {
        extraToolsBtn.setAttribute('aria-expanded', 'false');
        extraToolsBtn.classList.remove('active-toggle');
      }
    }

    function updateWhiteCylinderUI() {
      const pct = Math.max(0, Math.min(100, state.whiteRemaining));
      cylinderFill.style.height = `${pct}%`;
      cylinderPct.textContent = `${Math.ceil(pct)}%`;
      if (whiteMiniFill) {
        whiteMiniFill.style.width = `${pct}%`;
        whiteMiniFill.classList.remove('warning', 'danger');
      }

      cylinderFill.classList.remove('warning', 'danger');
      whiteCylinderHud.classList.remove('low-warning', 'empty-danger');

      if (pct <= 0) {
        cylinderFill.classList.add('danger');
        whiteCylinderHud.classList.add('empty-danger');
        if (whiteMiniFill) whiteMiniFill.classList.add('danger');
      } else if (pct <= 25) {
        cylinderFill.classList.add('warning');
        whiteCylinderHud.classList.add('low-warning');
        if (whiteMiniFill) whiteMiniFill.classList.add('warning');
      }
    }

    function updateUndoRedoButtons() {
      undoBtn.disabled = state.strokes.length === 0;
      redoBtn.disabled = state.redoStack.length === 0;
      prevInkBtn.disabled = state.seedHistory.length === 0;
    }

    function redrawAllStrokes(forceFullReplay = false) {
      brushEngine.redrawAllStrokes(state.strokes, forceFullReplay);
    }

    // Zoom & Rotation (Continuous 1.0x – 3.5x zoom)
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
        zoomToggleBtn.classList.remove('active-toggle');
        if (zoomBtnLabel) zoomBtnLabel.textContent = '拡大';
        state.zoomDragMode = false;
        zoomPanDragBtn.classList.remove('active');
        drawCanvas.classList.remove('pan-cursor');
        return;
      }

      const s = Math.max(1.15, Math.min(3.5, state.zoomScale));
      state.zoomScale = s;
      zoomNavOverlay.classList.add('visible');
      zoomToggleBtn.classList.add('active-toggle');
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

    function setCanvasRotation(deg, showNotification = true) {
      const norm = ((Number(deg) % 360) + 360) % 360;
      state.rotation = [0, 90, 180, 270].includes(norm) ? norm : 0;

      canvasRotateStage.style.transform = `rotate(${state.rotation}deg)`;
      if (rotateBtnLabel) rotateBtnLabel.textContent = `${state.rotation}°`;
      if (rotationIndicatorLabel) rotationIndicatorLabel.textContent = `${state.rotation}°`;
      rotationIndicatorPill.classList.toggle('visible', state.rotation !== 0);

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

      if (showNotification) {
        showToast(`キャンバスを ${state.rotation}° に回転しました`);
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

    // Pointer Interaction Handlers (with Continuous 2-finger Pinch-to-Zoom + Pan + Brush Audio)
    function handlePointerDown(evt) {
      if (evt.pointerType === 'touch') {
        state.lastTouchTime = performance.now();
        state.activeTouchPointers.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
      }

      if (state.phase === 'idle') {
        state.idleSwipeStart = { x: evt.clientX, y: evt.clientY, pointerId: evt.pointerId };
        canvasHousing.classList.add('charging');
        soundEngine.startChargeSound();
        return;
      }

      if (state.phase !== 'drawing') return;
      if (evt.button !== undefined && evt.button !== 0) return;

      const rect = getHousingRect(true);

      // 2-finger touch: cancel accidental 1-finger start dot & refund any white ink consumed!
      if (state.activeTouchPointers.size >= 2) {
        if (state.isPointerDown) {
          soundEngine.stopBrushNodesImmediate();
          if (state.currentStroke && typeof state.currentStroke.whiteBefore === 'number') {
            state.whiteRemaining = state.currentStroke.whiteBefore;
            updateWhiteCylinderUI();
          }
          whiteCylinderHud.classList.remove('consuming');
          zoomNavOverlay.classList.remove('drawing-active');
          if (stampZoneGuide) stampZoneGuide.classList.remove('drawing-active');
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
        showToast('修正液が空です！（他の筆に切り替えるか1画戻してください）');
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
      if (stampZoneGuide) stampZoneGuide.classList.add('drawing-active');

      const whiteBefore = state.whiteRemaining;
      const pt = getCanvasPoint(evt, rect);
      const startPoint = { x: pt.x, y: pt.y, w: state.brushSize };

      if (state.tool === 'white') {
        const tapCost = Math.max(0.02, (state.brushSize / 13) * 0.11);
        state.whiteRemaining = Math.max(0, state.whiteRemaining - tapCost);
        whiteCylinderHud.classList.add('consuming');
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
        const dist = Math.hypot(evt.clientX - state.idleSwipeStart.x, evt.clientY - state.idleSwipeStart.y);
        if (dist > 28) {
          state.idleSwipeStart = null;
          canvasHousing.classList.remove('charging');
          triggerSlamSplatter(state.hasSharedUrlSeed ? state.seed : generateRandomSeed());
          state.hasSharedUrlSeed = false;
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

      // Process high-frequency coalesced events (120Hz/240Hz touch & stylus) for ultra-smooth curves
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

        // Smooth dynamic brush width via EMA against previous point to prevent sausage-like oscillations
        const speedFactor = Math.max(0.36, Math.min(1.26, 1.2 - dist * 0.014));
        const rawTargetW = Math.max(1.8, state.currentStroke.size * speedFactor);
        const prevW = typeof prev.w === 'number' ? prev.w : state.currentStroke.size;
        const dynamicW = Math.max(1.6, prevW * 0.62 + rawTargetW * 0.38);

        if (state.currentStroke.tool === 'white') {
          if (state.whiteRemaining <= 0) {
            finalizeCurrentStroke();
            showToast('修正液が尽きました！');
            return;
          }

          // 修正液の消費率は筆の太さ（基準中筆: size 13）に完全比例。
          // 極細(3)は中筆の約4.3倍長持ちし、太筆(26)は面積相応にゲージが減る納得感のある比率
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
            showToast('修正液を使いきりました！');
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

    function finalizeCurrentStroke() {
      whiteCylinderHud.classList.remove('consuming');
      touchBrushCursor.classList.remove('active');
      canvasZoomStage.classList.remove('dragging-pan');
      zoomNavOverlay.classList.remove('drawing-active');
      if (stampZoneGuide) stampZoneGuide.classList.remove('drawing-active');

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

    function handlePointerUpOrCancel(evt) {
      if (evt && evt.pointerId !== undefined) {
        state.activeTouchPointers.delete(evt.pointerId);
      } else {
        state.activeTouchPointers.clear();
      }
      if (state.activeTouchPointers.size < 2) {
        state.twoFingerMidStart = null;
      }

      if (state.idleSwipeStart && (!evt || evt.pointerId === undefined || evt.pointerId === state.idleSwipeStart.pointerId)) {
        state.idleSwipeStart = null;
        canvasHousing.classList.remove('charging');
        soundEngine.stopChargeSound();
        if (evt && evt.type === 'pointerup' && state.phase === 'idle') {
          triggerSlamSplatter(state.hasSharedUrlSeed ? state.seed : generateRandomSeed());
          state.hasSharedUrlSeed = false;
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

    // Desktop Mouse Wheel Continuous Zoom support (1.0x – 3.5x)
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

    // Confirmation Modal for Accidental Erase Prevention
    let pendingConfirmCallback = null;
    function requestConfirmIfDrawing(message, actionCallback) {
      if (state.phase === 'drawing' && state.strokes.length > 0) {
        finalizeCurrentStroke();
        confirmModalMessage.textContent = message;
        pendingConfirmCallback = actionCallback;
        confirmActionModal.classList.add('open');
      } else {
        actionCallback();
      }
    }

    confirmCancelBtn.addEventListener('click', () => {
      pendingConfirmCallback = null;
      confirmActionModal.classList.remove('open');
    });

    confirmProceedBtn.addEventListener('click', () => {
      const cb = pendingConfirmCallback;
      pendingConfirmCallback = null;
      confirmActionModal.classList.remove('open');
      if (typeof cb === 'function') cb();
    });

    // Gallery Badge & Modal Helpers
    function updateGalleryCountBadge() {
      if (!galleryCountBadge) return;
      const items = loadGalleryFromStorage();
      galleryCountBadge.textContent = String(items.length);
      galleryCountBadge.classList.toggle('empty', items.length === 0);
    }

    function restoreArtworkFromGalleryEntry(entry) {
      if (state.isRecordingVideo) return;
      if (!entry || !entry.payload) return;
      const decoded = decodeQuizPayload(entry.payload);
      if (!decoded) return;
      galleryModal.classList.remove('open');

      state.seed = entry.seed;
      seedLabel.textContent = `#${state.seed}`;
      state.mode = entry.mode || 'free';
      syncModeSelectionUI();
      state.pinkSplashed = Boolean(decoded.pink);
      syncPinkSplashUI();
      setCanvasRotation(decoded.rotation || entry.rotation || 0, false);
      state.strokes = decoded.strokes || [];
      state.redoStack = [];
      brushEngine.redrawAllStrokes(state.strokes, true);
      updateUndoRedoButtons();

      const resolvedStampText = decoded.stampText || entry.stampText || '';
      const resolvedSigMode = entry.signatureMode || (resolvedStampText ? 'stamp' : 'none');
      state.signaturePos = decoded.signaturePos || entry.signaturePos || state.signaturePos;
      sigPosBtns.forEach((b) => b.classList.toggle('active', b.dataset.sigpos === state.signaturePos));

      if (resolvedSigMode === 'stamp' && resolvedStampText) {
        state.signatureMode = 'stamp';
        state.stampText = resolvedStampText;
        state.stampStyle = decoded.stampStyle || entry.stampStyle || 'shubun';
        sigStampTextInput.value = resolvedStampText;
        sigSealStyleBtns.forEach((b) => b.classList.toggle('active', b.dataset.sealstyle === state.stampStyle));
        setSignatureModeUI('stamp', false);
      } else if (resolvedSigMode === 'image' && state.customSignImage) {
        setSignatureModeUI('image', false);
      } else {
        setSignatureModeUI('none', false);
      }

      idleWatermark.classList.add('hidden');
      splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, true);
      proceedToShowcase(decoded.title || entry.title || '龍', false);
      showToast(`マイ画廊から『${decoded.title || entry.title}』を復元しました`);
    }

    function renderGalleryModalList() {
      if (!galleryGrid) return;
      const items = loadGalleryFromStorage();
      updateGalleryCountBadge();
      galleryGrid.innerHTML = '';

      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'gallery-empty-msg';
        empty.textContent = 'まだ完成した作品がありません。「バーンってやる」から見立て作品を完成させると自動的にここへ収蔵されます。';
        galleryGrid.appendChild(empty);
        return;
      }

      for (const item of items) {
        const card = document.createElement('div');
        card.className = 'gallery-card';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'gallery-thumb-wrap';
        thumbWrap.title = 'タップしてこの作品を鑑賞・再共有';
        if (item.thumb && isSafeImageDataUrl(item.thumb)) {
          const img = document.createElement('img');
          img.src = item.thumb;
          img.alt = item.title;
          thumbWrap.appendChild(img);
        }
        thumbWrap.addEventListener('click', () => restoreArtworkFromGalleryEntry(item));

        const titleEl = document.createElement('div');
        titleEl.className = 'gallery-card-title';
        titleEl.textContent = `『${item.title}』`;

        const metaEl = document.createElement('div');
        metaEl.className = 'gallery-card-meta';
        metaEl.textContent = `#${item.seed} (${item.rotation || 0}°)`;

        const actions = document.createElement('div');
        actions.className = 'gallery-card-actions';

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'gallery-card-btn primary';
        openBtn.textContent = '鑑賞・共有';
        openBtn.addEventListener('click', () => restoreArtworkFromGalleryEntry(item));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'gallery-card-btn';
        delBtn.textContent = '削除';
        delBtn.addEventListener('click', () => {
          deleteArtworkFromGallery(item.id);
          renderGalleryModalList();
          showToast('作品を画廊から削除しました');
        });

        actions.appendChild(openBtn);
        actions.appendChild(delBtn);

        card.appendChild(thumbWrap);
        card.appendChild(titleEl);
        card.appendChild(metaEl);
        card.appendChild(actions);
        galleryGrid.appendChild(card);
      }
    }

    if (openGalleryBtn) {
      openGalleryBtn.addEventListener('click', () => {
        renderGalleryModalList();
        galleryModal.classList.add('open');
      });
    }
    if (closeGalleryBtn) {
      closeGalleryBtn.addEventListener('click', () => {
        galleryModal.classList.remove('open');
      });
    }

    // Phase, Challenge Timer & Timelapse Orchestration
    function setComparingOriginal(isComparing) {
      drawCanvas.classList.toggle('comparing-hide', isComparing);
      compareDrawBtn.classList.toggle('holding', isComparing);
      compareShowcaseBtn.classList.toggle('holding', isComparing);
    }

    function setDeckPhase(phaseName) {
      state.phase = phaseName;
      deckPhase1.classList.toggle('active', phaseName === 'idle');
      deckPhase2.classList.toggle('active', phaseName === 'drawing');
      deckPhase3.classList.toggle('active', phaseName === 'showcase');

      if (paperStageBar) {
        paperStageBar.classList.toggle('hidden', phaseName !== 'drawing');
      }
      closeExtraToolsPopover();
      syncWhiteCylinderVisibility();
      artworkFrameUnit.classList.toggle('framed', phaseName === 'showcase');
      if (stampZoneGuide) {
        stampZoneGuide.classList.toggle('visible', phaseName === 'drawing');
        stampZoneGuide.classList.remove('drawing-active');
      }

      if (passChallengeBtn) {
        passChallengeBtn.style.display = (phaseName === 'drawing' && state.mode === 'challenge')
          ? 'inline-block'
          : 'none';
      }

      if (phaseName !== 'drawing') {
        soundEngine.stopBrushNodesImmediate();
        state.zoomActive = false;
        state.zoomScale = 1.0;
        applyZoomTransform();
      }

      if (phaseName !== 'showcase') {
        signatureOverlayBox.classList.remove('visible');
        quizGuessPanel.classList.remove('visible');
        if (showcaseDeck) showcaseDeck.classList.remove('quiz-solving-compact');
        if (shareActionModal) shareActionModal.classList.remove('open');
        if (saveActionModal) saveActionModal.classList.remove('open');
        fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      }

      setComparingOriginal(false);
      scheduleFitCanvas();
    }

    function stopChallengeTimer() {
      if (state.timerIntervalId !== null) {
        clearInterval(state.timerIntervalId);
        state.timerIntervalId = null;
      }
    }

    function updateTimerChipUI() {
      timerChip.textContent = `${state.timerRemaining}s`;
      timerChip.classList.remove('warning', 'danger');
      if (state.timerRemaining <= 10) {
        timerChip.classList.add('danger');
      } else if (state.timerRemaining <= 20) {
        timerChip.classList.add('warning');
      }
    }

    function pickDifferentChallengeWord(currentWord) {
      if (CHALLENGE_WORDS.length <= 1) return currentWord;
      let next = currentWord;
      for (let attempt = 0; attempt < 12; attempt++) {
        const candidate = CHALLENGE_WORDS[Math.floor(Math.random() * CHALLENGE_WORDS.length)];
        if (candidate !== currentWord) {
          next = candidate;
          break;
        }
      }
      return next;
    }

    function startChallengeTimer(initialSeconds = CHALLENGE_TIME_SEC) {
      stopChallengeTimer();
      state.timerRemaining = Math.max(1, Math.min(CHALLENGE_TIME_SEC, Math.round(initialSeconds)));
      updateTimerChipUI();
      timerChip.style.display = 'inline-block';
      if (passChallengeBtn) passChallengeBtn.style.display = 'inline-block';

      state.timerIntervalId = window.setInterval(() => {
        if (state.phase !== 'drawing') {
          stopChallengeTimer();
          return;
        }
        if (
          revelationModal.classList.contains('open') ||
          confirmActionModal.classList.contains('open') ||
          (helpGuideModal && helpGuideModal.classList.contains('open'))
        ) {
          return;
        }
        state.timerRemaining--;
        updateTimerChipUI();
        if (state.timerRemaining % 3 === 0) {
          scheduleDraftSave();
        }

        if (state.timerRemaining <= 0) {
          stopChallengeTimer();
          finalizeCurrentStroke();
          if (state.strokes.length === 0) {
            state.challengeWord = pickDifferentChallengeWord(state.challengeWord);
            promptWord.textContent = `「${state.challengeWord}」に見立てろ`;
            showToast(`1画も描かれなかったため、新お題「${state.challengeWord}」で再スタートします`);
            startChallengeTimer(CHALLENGE_TIME_SEC);
            return;
          }
          showToast('制限時間終了！額装へ進みます');
          proceedToShowcase(state.challengeWord);
        }
      }, 1000);
    }

    if (passChallengeBtn) {
      passChallengeBtn.addEventListener('click', () => {
        if (state.phase !== 'drawing' || state.mode !== 'challenge') return;
        if (state.timerRemaining <= 10) {
          showToast('残り10秒以下のためパスできません');
          return;
        }
        state.timerRemaining = Math.max(1, state.timerRemaining - 10);
        updateTimerChipUI();
        state.challengeWord = pickDifferentChallengeWord(state.challengeWord);
        promptWord.textContent = `「${state.challengeWord}」に見立てろ`;
        scheduleDraftSave(true);
        showToast(`残り時間 -10秒：新しいお題は「${state.challengeWord}」です`);
      });
    }

    function cancelTimelapse() {
      if (state.timelapseRafId !== null) {
        cancelAnimationFrame(state.timelapseRafId);
        state.timelapseRafId = null;
      }
      brushEngine.cancelGoldFx();
      soundEngine.stopPathetiqueBgm();
    }

    function hasGoldStrokes() {
      return state.strokes.some((st) => st.tool === 'gold' && st.points && st.points.length > 0);
    }

    function finishShowcaseVisuals(playAudio = true) {
      fxCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      if (hasGoldStrokes() && playAudio) {
        brushEngine.runGoldPowderShowerAnimation(state.seed, soundEngine);
      }

      refreshSignaturePreviewsAndOverlay();
      if (hasActiveSignature()) {
        signatureOverlayBox.classList.add('visible');
        if (playAudio) soundEngine.playStampSound();
      }
    }

    function playTimelapseAnimation(onFinishCallback) {
      cancelTimelapse();
      signatureOverlayBox.classList.remove('visible');
      setComparingOriginal(false);

      const segments = [];
      for (const stroke of state.strokes) {
        const splineSegs = buildSplineSegments(stroke);
        for (let i = 0; i < splineSegs.length; i++) {
          segments.push(splineSegs[i]);
        }
      }

      if (segments.length === 0) {
        drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        soundEngine.stopPathetiqueBgm();
        finishShowcaseVisuals();
        if (onFinishCallback) onFinishCallback();
        return;
      }

      drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      soundEngine.startPathetiqueBgm();

      const drawDurationMs = Math.min(3900, Math.max(1600, segments.length * 14));
      const startTime = performance.now();
      let renderedCount = 0;

      function step(now) {
        const drawElapsed = now - startTime;
        const progress = Math.min(1, drawElapsed / drawDurationMs);
        const eased = 1 - Math.pow(1 - progress, 1.55);
        const targetIndex = Math.floor(eased * segments.length);

        let advancedInFrame = false;
        while (renderedCount < targetIndex) {
          const seg = segments[renderedCount];
          brushEngine.renderSegment(seg.p1, seg.p2, seg.tool, seg.w, drawCtx, seg.pCtrl, seg.nStart, seg.nEnd);
          renderedCount++;
          advancedInFrame = true;
        }

        const currentSeg = segments[Math.max(0, targetIndex - 1)];
        brushEngine.renderDualBrushCursorFx(currentSeg);
        if (advancedInFrame && currentSeg) {
          const segSpeed = Math.hypot(currentSeg.p2.x - currentSeg.p1.x, currentSeg.p2.y - currentSeg.p1.y);
          soundEngine.playTimelapseBrushPulse(currentSeg.tool, currentSeg.w || 13, segSpeed);
        }

        if (progress < 1) {
          state.timelapseRafId = requestAnimationFrame(step);
        } else {
          state.timelapseRafId = null;
          soundEngine.stopPathetiqueBgm();
          finishShowcaseVisuals();
          if (onFinishCallback) onFinishCallback();
        }
      }

      state.timelapseRafId = requestAnimationFrame(step);
    }

    function getQuizMaskedDisplay() {
      const chars = Array.from(state.artworkTitle || '？');
      return chars.map((ch, idx) => (idx < state.quizHintCount ? ch : '〇')).join(' ');
    }

    function applyPlaqueTextWithFit(text) {
      framePlaque.textContent = text;
      const len = Array.from(text).length;
      if (len > 22) {
        framePlaque.style.fontSize = '0.64rem';
      } else if (len > 16) {
        framePlaque.style.fontSize = '0.7rem';
      } else {
        framePlaque.style.fontSize = '';
      }
    }

    function updatePlaqueAndHeaderForQuizState() {
      const cleanTitle = state.artworkTitle || '龍';
      if (state.quizHiddenMode && !state.quizSolved) {
        const masked = getQuizMaskedDisplay();
        applyPlaqueTextWithFit(`「見えたんよ、【 ${masked} 】が。」`);
        promptLabel.textContent = '挑戦状';
        promptWord.textContent = `全${Array.from(cleanTitle).length}文字：${masked}`;
        quizStatusText.textContent = '何が見えた？';
        quizGuessPanel.classList.add('visible');
        if (showcaseDeck) showcaseDeck.classList.add('quiz-solving-compact');
        if (quizDrawSameInkBtn) quizDrawSameInkBtn.classList.remove('pulse-highlight');
      } else {
        applyPlaqueTextWithFit(formatPlaqueText(cleanTitle));
        promptLabel.textContent = '完成作品';
        promptWord.textContent = `『${cleanTitle}』`;
        if (showcaseDeck) showcaseDeck.classList.remove('quiz-solving-compact');
        if (!state.quizHiddenMode) {
          quizGuessPanel.classList.remove('visible');
        }
        if (quizDrawSameInkBtn && state.quizHiddenMode) {
          quizDrawSameInkBtn.classList.add('pulse-highlight');
        }
      }
      scheduleFitCanvas();
    }

    function proceedToShowcase(rawTitle, asQuizHidden = false) {
      stopChallengeTimer();
      cancelScheduledDraftSave();
      revelationModal.classList.remove('open');
      clearDraftFromStorage();

      const cleanTitle = state.mode === 'challenge' && state.phase === 'drawing'
        ? state.challengeWord
        : ((rawTitle || '').trim() || (state.mode === 'challenge' ? state.challengeWord : '龍'));
      state.artworkTitle = cleanTitle;
      state.quizHiddenMode = asQuizHidden;
      state.quizSolved = !asQuizHidden;
      state.quizHintCount = 0;

      timerChip.style.display = 'none';
      if (passChallengeBtn) passChallengeBtn.style.display = 'none';
      promptBadge.classList.remove('hidden');
      updatePlaqueAndHeaderForQuizState();

      setDeckPhase('showcase');

      // Save to My Gallery if not an unsolved incoming quiz
      if (!asQuizHidden && state.strokes.length > 0) {
        redrawAllStrokes(false);
        const thumb = exporter.buildGalleryThumbnailDataUrl();
        saveArtworkToGallery(state, thumb);
        updateGalleryCountBadge();
      }

      playTimelapseAnimation();
    }

    function triggerSlamSplatter(customSeed, isRestoringHistory = false, restoredEntry = null) {
      if (state.isRecordingVideo) return;
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      toastMsg.classList.remove('show');
      cancelTimelapse();
      stopChallengeTimer();
      cancelScheduledDraftSave();
      clearDraftFromStorage();

      if (!isRestoringHistory && state.seed > 0 && state.phase === 'drawing') {
        state.seedHistory.push({
          seed: state.seed,
          rotation: state.rotation,
          mode: state.mode,
          challengeWord: state.challengeWord,
          timerRemaining: state.timerRemaining,
          pinkSplashed: state.pinkSplashed,
          whiteRemaining: state.whiteRemaining,
          strokes: state.strokes.slice()
        });
        if (state.seedHistory.length > 20) state.seedHistory.shift();
      }

      state.seed = customSeed || generateRandomSeed();
      seedLabel.textContent = `#${state.seed}`;
      state.quizHiddenMode = false;
      state.quizSolved = false;
      state.quizHintCount = 0;
      state.pinkSplashed = restoredEntry ? Boolean(restoredEntry.pinkSplashed) : false;
      syncPinkSplashUI();

      if (!isRestoringHistory) {
        setCanvasRotation(0, false);
      }

      try {
        const url = new URL(window.location.href);
        url.searchParams.set('ink', String(state.seed));
        url.searchParams.delete('art');
        url.searchParams.delete('q');
        if (state.rotation > 0) url.searchParams.set('r', String(state.rotation));
        else url.searchParams.delete('r');
        window.history.replaceState({}, '', url.toString());
      } catch (_) {}

      state.strokes = restoredEntry && restoredEntry.strokes ? restoredEntry.strokes.slice() : [];
      state.redoStack = [];
      state.currentStroke = null;
      state.whiteRemaining = restoredEntry && typeof restoredEntry.whiteRemaining === 'number'
        ? restoredEntry.whiteRemaining
        : 100;
      brushEngine.clearAll();
      if (state.strokes.length > 0) {
        brushEngine.redrawAllStrokes(state.strokes, true);
      }
      updateUndoRedoButtons();
      updateWhiteCylinderUI();

      if (state.mode === 'challenge') {
        if (restoredEntry && restoredEntry.challengeWord) {
          state.challengeWord = restoredEntry.challengeWord;
        } else {
          const rand = createSeededRandom(state.seed + 77);
          state.challengeWord = CHALLENGE_WORDS[Math.floor(rand() * CHALLENGE_WORDS.length)];
        }
        promptLabel.textContent = 'お題';
        promptWord.textContent = `「${state.challengeWord}」に見立てろ`;
        promptBadge.classList.remove('hidden');
        const initialTimer = restoredEntry && typeof restoredEntry.timerRemaining === 'number'
          ? restoredEntry.timerRemaining
          : CHALLENGE_TIME_SEC;
        startChallengeTimer(initialTimer);
      } else {
        timerChip.style.display = 'none';
        if (passChallengeBtn) passChallengeBtn.style.display = 'none';
        promptBadge.classList.add('hidden');
      }

      idleWatermark.classList.add('hidden');
      if (idleSeedNotice) idleSeedNotice.classList.add('hidden');
      canvasHousing.classList.remove('shake', 'charging');
      void canvasHousing.offsetWidth;
      canvasHousing.classList.add('shake');

      if (slamImpactFlash) {
        slamImpactFlash.classList.remove('flash-bang');
        void slamImpactFlash.offsetWidth;
        slamImpactFlash.classList.add('flash-bang');
      }

      soundEngine.playSlamSound(false);
      setDeckPhase('drawing');
      splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, Boolean(restoredEntry));
      if (state.strokes.length > 0 || (state.mode === 'challenge' && state.timerRemaining < CHALLENGE_TIME_SEC)) {
        scheduleDraftSave(true);
      }
    }

    // Share URL builders
    function buildSameInkShareUrl() {
      const url = new URL(window.location.href);
      url.searchParams.set('ink', String(state.seed));
      if (state.rotation > 0) url.searchParams.set('r', String(state.rotation));
      else url.searchParams.delete('r');
      url.searchParams.delete('art');
      url.searchParams.delete('q');
      return url.toString();
    }

    function buildQuizShareUrl() {
      const url = new URL(window.location.href);
      url.searchParams.set('ink', String(state.seed));
      if (state.rotation > 0) url.searchParams.set('r', String(state.rotation));
      else url.searchParams.delete('r');
      url.searchParams.set('art', encodeQuizPayload(state));
      url.searchParams.set('q', '1');
      return url.toString();
    }

    function fallbackCopyText(text) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        return Boolean(copied);
      } catch (_) {
        return false;
      }
    }

    function copyTextToClipboard(text, successMsg) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          showToast(successMsg);
        }).catch(() => {
          if (fallbackCopyText(text)) {
            showToast(successMsg);
          } else {
            showToast('コピーに失敗しました。ブラウザのアドレスバーから共有してください');
          }
        });
      } else if (fallbackCopyText(text)) {
        showToast(successMsg);
      } else {
        showToast('コピーに失敗しました。ブラウザのアドレスバーから共有してください');
      }
    }

    function copySameInkShareUrl() {
      copyTextToClipboard(
        buildSameInkShareUrl(),
        `墨ID #${state.seed}（${state.rotation}°）の同じ墨URLをコピーしました`
      );
    }

    function copyQuizChallengeUrl() {
      copyTextToClipboard(
        buildQuizShareUrl(),
        '「何が見えた？」クイズ出題URLをコピーしました'
      );
    }

    // Exporter instance (with soundEngine for audio-enabled video export)
    const exporter = new ArtworkExporter({
      splatCanvas,
      drawCanvas,
      fxCanvas,
      signatureOverlayCanvas,
      signatureOverlayBox,
      saveVideoBtn,
      soundEngine,
      getState: () => state,
      hasActiveSignature,
      refreshSignature: refreshSignaturePreviewsAndOverlay,
      cancelTimelapse,
      redrawAllStrokes: () => redrawAllStrokes(false),
      finishShowcaseVisuals,
      playTimelapseAnimation,
      showToast,
      buildQuizShareUrl,
      onRecordingStateChange: (isRec) => {
        const lockTargets = [
          replayTimelapseBtn,
          editStampShowcaseBtn,
          rotateShowcaseBtn,
          openShareModalBtn,
          openSaveModalBtn,
          nextGameBtn,
          openGalleryBtn,
          modeFreeBtn,
          modeChallengeBtn
        ];
        lockTargets.forEach((btn) => {
          if (btn) btn.disabled = Boolean(isRec);
        });
      }
    });

    // Tool & Mode Selection
    function selectBrushTool(newTool) {
      state.tool = newTool;
      if (touchBrushCursor) {
        touchBrushCursor.dataset.tool = newTool;
      }
      toolSumiBtn.classList.toggle('active', newTool === 'sumi');
      toolUsuzumiBtn.classList.toggle('active', newTool === 'usuzumi');
      toolGoldBtn.classList.toggle('active', newTool === 'gold');
      toolWhiteBtn.classList.toggle('active', newTool === 'white');
      toolEraserBtn.classList.toggle('active', newTool === 'eraser');
      syncWhiteCylinderVisibility();

      if (state.zoomActive && state.zoomDragMode) {
        state.zoomDragMode = false;
        zoomPanDragBtn.classList.remove('active');
        drawCanvas.classList.remove('pan-cursor');
      }
    }

    function switchGameMode(newMode) {
      if (state.isRecordingVideo) return;
      if (state.mode === newMode) return;
      requestConfirmIfDrawing(
        '現在描いている途中の線を切り替えて、モードを変更しますか？（※「仕掛け → 1つ前の墨に戻す」から復元できます）',
        () => {
          state.mode = newMode;
          syncModeSelectionUI();

          if (state.phase === 'drawing') {
            triggerSlamSplatter(generateRandomSeed());
          }
        }
      );
    }

    // Event Bindings
    modeFreeBtn.addEventListener('click', () => switchGameMode('free'));
    modeChallengeBtn.addEventListener('click', () => switchGameMode('challenge'));
    idleModeCards.forEach((card) => {
      card.addEventListener('pointerdown', (evt) => evt.stopPropagation());
      card.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const targetMode = card.dataset.selectmode === 'challenge' ? 'challenge' : 'free';
        switchGameMode(targetMode);
      });
    });

    if (extraToolsBtn && extraToolsPopover) {
      extraToolsBtn.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const willOpen = extraToolsPopover.classList.contains('hidden');
        extraToolsPopover.classList.toggle('hidden', !willOpen);
        extraToolsBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        extraToolsBtn.classList.toggle('active-toggle', willOpen);
      });

      window.addEventListener('pointerdown', (evt) => {
        if (extraToolsPopover.classList.contains('hidden')) return;
        if (extraMenuAnchor && extraMenuAnchor.contains(evt.target)) return;
        closeExtraToolsPopover();
      });
    }

    soundToggleBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
    soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      soundToggleBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
      if (soundIconUse) {
        soundIconUse.setAttribute('href', state.soundEnabled ? '#icon-volume-on' : '#icon-volume-off');
      }
      if (!state.soundEnabled) {
        soundEngine.stopBrushNodesImmediate();
        soundEngine.stopPathetiqueBgm();
      }
      showToast(state.soundEnabled ? 'サウンド ON（運筆音・BGM）' : 'サウンド OFF');
    });

    if (openHelpBtn && helpGuideModal) {
      openHelpBtn.addEventListener('click', () => {
        finalizeCurrentStroke();
        helpGuideModal.classList.add('open');
      });
    }
    if (closeHelpBtn && helpGuideModal) {
      closeHelpBtn.addEventListener('click', () => {
        helpGuideModal.classList.remove('open');
      });
    }

    function refreshSaveModalPreview(kind) {
      activeSaveKind = kind === 'compare' ? 'compare' : 'framed';
      saveKindTabBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.savekind === activeSaveKind);
      });
      if (!savePreviewImg) return;
      const previewCanvas = activeSaveKind === 'compare'
        ? exporter.buildCompareCanvasElement()
        : exporter.buildFramedCanvasElement();
      savePreviewImg.src = previewCanvas.toDataURL('image/png');
    }

    if (openShareModalBtn && shareActionModal) {
      openShareModalBtn.addEventListener('click', () => {
        if (state.isRecordingVideo) return;
        shareActionModal.classList.add('open');
      });
    }
    if (closeShareModalBtn && shareActionModal) {
      closeShareModalBtn.addEventListener('click', () => {
        shareActionModal.classList.remove('open');
      });
    }

    if (openSaveModalBtn && saveActionModal) {
      openSaveModalBtn.addEventListener('click', () => {
        if (state.isRecordingVideo) return;
        refreshSaveModalPreview(activeSaveKind);
        saveActionModal.classList.add('open');
      });
    }
    if (closeSaveModalBtn && saveActionModal) {
      closeSaveModalBtn.addEventListener('click', () => {
        saveActionModal.classList.remove('open');
      });
    }

    saveKindTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        refreshSaveModalPreview(btn.dataset.savekind);
      });
    });

    if (saveViaShareBtn) {
      saveViaShareBtn.addEventListener('click', () => {
        exporter.shareCanvasForPhotoSave(activeSaveKind);
      });
    }

    // Close helper sheets when tapping backdrop outside the dialog card
    [galleryModal, shareActionModal, saveActionModal, helpGuideModal].forEach((modalEl) => {
      if (!modalEl) return;
      modalEl.addEventListener('click', (evt) => {
        if (evt.target === modalEl) {
          modalEl.classList.remove('open');
        }
      });
    });

    function clearSlamChargeState() {
      canvasHousing.classList.remove('charging');
      slamBtn.classList.remove('charging-hold');
      soundEngine.stopChargeSound();
    }

    slamBtn.addEventListener('pointerdown', () => {
      canvasHousing.classList.add('charging');
      slamBtn.classList.add('charging-hold');
      soundEngine.startChargeSound();
    });
    slamBtn.addEventListener('pointerup', () => {
      canvasHousing.classList.remove('charging');
      slamBtn.classList.remove('charging-hold');
    });
    slamBtn.addEventListener('pointerleave', clearSlamChargeState);
    slamBtn.addEventListener('pointercancel', clearSlamChargeState);
    slamBtn.addEventListener('click', () => {
      clearSlamChargeState();
      const nextSeed = state.hasSharedUrlSeed ? state.seed : generateRandomSeed();
      state.hasSharedUrlSeed = false;
      triggerSlamSplatter(nextSeed);
    });

    toolSumiBtn.addEventListener('click', () => selectBrushTool('sumi'));
    toolUsuzumiBtn.addEventListener('click', () => selectBrushTool('usuzumi'));
    toolGoldBtn.addEventListener('click', () => selectBrushTool('gold'));
    toolWhiteBtn.addEventListener('click', () => selectBrushTool('white'));
    toolEraserBtn.addEventListener('click', () => selectBrushTool('eraser'));

    sizeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        sizeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.brushSize = Number(btn.dataset.size) || 13;
      });
    });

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

    zoomPanDragBtn.addEventListener('click', () => {
      state.zoomDragMode = !state.zoomDragMode;
      zoomPanDragBtn.classList.toggle('active', state.zoomDragMode);
      drawCanvas.classList.toggle('pan-cursor', state.zoomDragMode);
      showToast(state.zoomDragMode ? '移動モード ON（和紙をなぞって表示位置を移動）' : '描画モードに戻りました');
    });

    zoomCloseBtn.addEventListener('click', () => {
      state.zoomActive = false;
      state.zoomScale = 1.0;
      applyZoomTransform();
    });

    rotateCanvasBtn.addEventListener('click', rotateCanvasBy90);
    if (rotateShowcaseBtn) {
      rotateShowcaseBtn.addEventListener('click', rotateCanvasBy90);
    }

    pinkSplashBtn.addEventListener('click', () => {
      if (state.phase !== 'drawing') return;
      state.pinkSplashed = !state.pinkSplashed;
      syncPinkSplashUI();
      closeExtraToolsPopover();

      if (state.pinkSplashed) {
        canvasHousing.classList.remove('shake');
        void canvasHousing.offsetWidth;
        canvasHousing.classList.add('shake');
        soundEngine.playSlamSound(true);
        splatEngine.animateSumiSplatter(state.seed, true, false);
        showToast('既存の黒墨の上に、鮮やかな紅しぶきを重ねました');
      } else {
        splatEngine.animateSumiSplatter(state.seed, false, true);
        showToast('墨一色に戻しました');
      }
      scheduleDraftSave();
    });

    prevInkBtn.addEventListener('click', () => {
      closeExtraToolsPopover();
      if (state.seedHistory.length === 0) return;
      requestConfirmIfDrawing(
        '現在描いている線を破棄して、1つ前の墨（と当時の線）に戻しますか？',
        () => {
          const prev = state.seedHistory.pop();
          setCanvasRotation(prev.rotation || 0, false);
          triggerSlamSplatter(prev.seed, true, prev);
          showToast(`1つ前の墨 #${prev.seed} に戻しました`);
        }
      );
    });

    function bindCompareHoldButton(btn) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        setComparingOriginal(true);
      });
      btn.addEventListener('pointerup', () => setComparingOriginal(false));
      btn.addEventListener('pointerleave', () => setComparingOriginal(false));
      btn.addEventListener('pointercancel', () => setComparingOriginal(false));
    }
    bindCompareHoldButton(compareDrawBtn);
    bindCompareHoldButton(compareShowcaseBtn);

    undoBtn.addEventListener('click', performUndo);
    redoBtn.addEventListener('click', performRedo);

    window.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape' && extraToolsPopover && !extraToolsPopover.classList.contains('hidden')) {
        closeExtraToolsPopover();
        return;
      }
      if (
        revelationModal.classList.contains('open') ||
        galleryModal.classList.contains('open') ||
        confirmActionModal.classList.contains('open') ||
        (shareActionModal && shareActionModal.classList.contains('open')) ||
        (saveActionModal && saveActionModal.classList.contains('open')) ||
        (helpGuideModal && helpGuideModal.classList.contains('open'))
      ) {
        if (evt.key === 'Escape') {
          revelationModal.classList.remove('open');
          galleryModal.classList.remove('open');
          confirmActionModal.classList.remove('open');
          if (shareActionModal) shareActionModal.classList.remove('open');
          if (saveActionModal) saveActionModal.classList.remove('open');
          if (helpGuideModal) helpGuideModal.classList.remove('open');
        }
        return;
      }
      if (document.activeElement === quizGuessInput) return;

      if (evt.code === 'Space' && (state.phase === 'drawing' || state.phase === 'showcase') && !evt.repeat) {
        evt.preventDefault();
        setComparingOriginal(true);
        return;
      }

      if (evt.key.toLowerCase() === 'r' && !evt.ctrlKey && !evt.metaKey && (state.phase === 'drawing' || state.phase === 'showcase')) {
        evt.preventDefault();
        rotateCanvasBy90();
        return;
      }

      if (state.phase !== 'drawing') return;
      const isMod = evt.ctrlKey || evt.metaKey;
      if (!isMod) return;

      if (evt.key.toLowerCase() === 'z' && !evt.shiftKey) {
        evt.preventDefault();
        performUndo();
      } else if (evt.key.toLowerCase() === 'y' || (evt.key.toLowerCase() === 'z' && evt.shiftKey)) {
        evt.preventDefault();
        performRedo();
      }
    });

    window.addEventListener('keyup', (evt) => {
      if (evt.code === 'Space') {
        setComparingOriginal(false);
      }
    });

    resplatBtn.addEventListener('click', () => {
      requestConfirmIfDrawing(
        '現在描いている途中の線を切り替えて、別の新しい墨を飛ばしますか？（※「仕掛け → 1つ前の墨に戻す」から復元できます）',
        () => {
          triggerSlamSplatter(generateRandomSeed());
        }
      );
    });

    // Modal & Signature Events
    sigTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setSignatureModeUI(btn.dataset.sigmode, true);
      });
    });

    sigPosBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.signaturePos = btn.dataset.sigpos === 'left' ? 'left' : 'right';
        sigPosBtns.forEach((b) => b.classList.toggle('active', b === btn));
        refreshSignaturePreviewsAndOverlay();
        saveSignaturePrefsToStorage(state);
      });
    });

    if (stampZoneGuide) {
      stampZoneGuide.addEventListener('click', (evt) => {
        evt.stopPropagation();
        state.signaturePos = state.signaturePos === 'left' ? 'right' : 'left';
        sigPosBtns.forEach((b) => {
          b.classList.toggle('active', b.dataset.sigpos === state.signaturePos);
        });
        refreshSignaturePreviewsAndOverlay();
        saveSignaturePrefsToStorage(state);
        showToast(
          state.signaturePos === 'left'
            ? '落款印の予定位置を「左下」に切り替えました'
            : '落款印の予定位置を「右下」に切り替えました'
        );
      });
    }

    sigSealStyleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.stampStyle = btn.dataset.sealstyle === 'hakubun' ? 'hakubun' : 'shubun';
        sigSealStyleBtns.forEach((b) => b.classList.toggle('active', b === btn));
        refreshSignaturePreviewsAndOverlay();
        saveSignaturePrefsToStorage(state);
      });
    });

    sigStampTextInput.addEventListener('input', () => {
      state.stampText = sigStampTextInput.value;
      refreshSignaturePreviewsAndOverlay();
      saveSignaturePrefsToStorage(state);
    });

    sigImageFileInput.addEventListener('change', (evt) => {
      const file = evt.target.files && evt.target.files[0];
      evt.target.value = '';
      if (!file) return;
      if (!file.type || !file.type.startsWith('image/')) {
        showToast('画像ファイル（PNG / WebP / JPEG など）を選択してください');
        return;
      }
      const maxBytes = 5 * 1024 * 1024;
      if (file.size > maxBytes) {
        showToast('画像サイズは 5MB 以下にしてください');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target && typeof e.target.result === 'string' ? e.target.result : '';
        if (!result.startsWith('data:image/')) {
          showToast('画像の読み込みに失敗しました');
          return;
        }
        const img = new Image();
        img.onload = () => {
          state.customSignImage = img;
          setSignatureModeUI('image', true);
          refreshSignaturePreviewsAndOverlay();
          showToast('サイン画像を読み込みました');
        };
        img.onerror = () => {
          showToast('この画像ファイルは読み込めませんでした');
        };
        img.src = result;
      };
      reader.onerror = () => {
        showToast('ファイルの読み込みに失敗しました');
      };
      reader.readAsDataURL(file);
    });

    sigAutoKnockoutBtn.addEventListener('click', () => {
      state.autoKnockoutWhite = !state.autoKnockoutWhite;
      sigAutoKnockoutBtn.classList.toggle('active', state.autoKnockoutWhite);
      if (sigKnockoutLabel) {
        sigKnockoutLabel.textContent = `白背景を自動透過: ${state.autoKnockoutWhite ? 'ON' : 'OFF'}`;
      }
      refreshSignaturePreviewsAndOverlay();
      saveSignaturePrefsToStorage(state);
    });

    function openRevelationAndSignatureModal() {
      finalizeCurrentStroke();
      const isChallengeLocked = state.mode === 'challenge';
      if (isChallengeLocked) {
        artworkTitleInput.value = state.challengeWord;
        artworkTitleInput.readOnly = true;
        if (challengeLockNotice) challengeLockNotice.classList.remove('hidden');
      } else {
        artworkTitleInput.readOnly = false;
        if (challengeLockNotice) challengeLockNotice.classList.add('hidden');
        if (state.phase === 'showcase' && state.artworkTitle) {
          artworkTitleInput.value = state.artworkTitle;
        }
      }

      refreshSignaturePreviewsAndOverlay();
      revelationModal.classList.add('open');
      const isTouchRecent = performance.now() - state.lastTouchTime < 1200;
      if (!isTouchRecent && state.phase === 'drawing' && !isChallengeLocked) {
        setTimeout(() => artworkTitleInput.focus(), 80);
      }
    }

    openRevealBtn.addEventListener('click', openRevelationAndSignatureModal);
    editStampShowcaseBtn.addEventListener('click', openRevelationAndSignatureModal);

    cancelRevealBtn.addEventListener('click', () => {
      revelationModal.classList.remove('open');
    });

    confirmRevealBtn.addEventListener('click', () => {
      const wasAlreadyShowcase = state.phase === 'showcase';
      if (wasAlreadyShowcase) {
        revelationModal.classList.remove('open');
        const cleanTitle = state.mode === 'challenge'
          ? state.challengeWord
          : ((artworkTitleInput.value || '').trim() || state.artworkTitle || '龍');
        state.artworkTitle = cleanTitle;
        updatePlaqueAndHeaderForQuizState();
        finishShowcaseVisuals();
        if (!state.quizHiddenMode && state.strokes.length > 0) {
          saveArtworkToGallery(state, exporter.buildGalleryThumbnailDataUrl());
          updateGalleryCountBadge();
        }
        showToast('額装と落款・サインを更新しました');
      } else {
        proceedToShowcase(artworkTitleInput.value, false);
      }
    });

    artworkTitleInput.addEventListener('keydown', (evt) => {
      if (evt.key === 'Enter') {
        evt.preventDefault();
        confirmRevealBtn.click();
      } else if (evt.key === 'Escape') {
        revelationModal.classList.remove('open');
      }
    });

    // Quiz Answer Actions & Counter-Challenge (Draw on Same Ink)
    function checkQuizGuess() {
      const guess = (quizGuessInput.value || '').trim();
      if (!guess) return;

      if (checkQuizAnswerMatch(guess, state.artworkTitle)) {
        state.quizSolved = true;
        quizStatusText.textContent = `正解：『${state.artworkTitle}』`;
        updatePlaqueAndHeaderForQuizState();
        soundEngine.playGoldShimmerSound();
        showToast(`正解！作者が見たのは『${state.artworkTitle}』でした`);
      } else {
        showToast(`惜しい！「${guess}」ではありません（「ヒント」も使えます）`);
      }
    }

    quizSubmitBtn.addEventListener('click', checkQuizGuess);
    quizGuessInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        checkQuizGuess();
      }
    });

    quizHintBtn.addEventListener('click', () => {
      const len = Array.from(state.artworkTitle || '').length;
      if (state.quizHintCount < len - 1) {
        state.quizHintCount++;
        updatePlaqueAndHeaderForQuizState();
        showToast(`ヒントを開けました：${getQuizMaskedDisplay()}`);
      } else {
        showToast('これ以上開けると全ての文字が見えてしまいます');
      }
    });

    quizRevealBtn.addEventListener('click', () => {
      state.quizSolved = true;
      quizStatusText.textContent = `正解：『${state.artworkTitle}』`;
      updatePlaqueAndHeaderForQuizState();
    });

    if (quizDrawSameInkBtn) {
      quizDrawSameInkBtn.addEventListener('click', () => {
        const sameSeed = state.seed;
        const sameRot = state.rotation;
        artworkTitleInput.value = '';
        quizGuessInput.value = '';
        state.mode = 'free';
        syncModeSelectionUI();
        setCanvasRotation(sameRot, false);
        triggerSlamSplatter(sameSeed, true);
        showToast(`墨ID #${sameSeed}（${sameRot}°）であなたの見立てを描いてください`);
      });
    }

    replayTimelapseBtn.addEventListener('click', () => {
      if (state.isRecordingVideo) return;
      playTimelapseAnimation();
    });
    saveImageBtn.addEventListener('click', () => exporter.exportFramedImage());
    saveCompareImageBtn.addEventListener('click', () => exporter.exportCompareImage());
    saveVideoBtn.addEventListener('click', () => {
      if (saveActionModal) saveActionModal.classList.remove('open');
      exporter.exportTimelapseVideo();
    });
    if (shareSnsBtn) {
      shareSnsBtn.addEventListener('click', () => {
        if (shareActionModal) shareActionModal.classList.remove('open');
        exporter.shareToSns();
      });
    }

    seedShareBtn.addEventListener('click', () => {
      closeExtraToolsPopover();
      copySameInkShareUrl();
    });
    shareSameInkBtn.addEventListener('click', () => {
      if (shareActionModal) shareActionModal.classList.remove('open');
      copySameInkShareUrl();
    });
    shareQuizUrlBtn.addEventListener('click', () => {
      if (shareActionModal) shareActionModal.classList.remove('open');
      copyQuizChallengeUrl();
    });

    nextGameBtn.addEventListener('click', () => {
      if (state.isRecordingVideo) return;
      artworkTitleInput.value = '';
      quizGuessInput.value = '';
      triggerSlamSplatter(generateRandomSeed());
    });

    drawCanvas.addEventListener('pointerdown', handlePointerDown);
    drawCanvas.addEventListener('pointermove', handlePointerMove);
    drawCanvas.addEventListener('pointerleave', () => {
      touchBrushCursor.classList.remove('active');
    });
    window.addEventListener('pointerup', handlePointerUpOrCancel);
    window.addEventListener('pointercancel', handlePointerUpOrCancel);
    window.addEventListener('blur', handlePointerUpOrCancel);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (state.phase === 'drawing') {
          scheduleDraftSave(true);
        }
        soundEngine.stopBrushNodesImmediate();
        soundEngine.stopPathetiqueBgm();
      }
    });

    // Bootstrap & URL / Draft State Restoration (?ink=XXXXXX & ?r=90 & ?art=...&q=1)
    splatEngine.initWashiBaseAndPattern();
    splatEngine.drawWashiBackground(splatCtx);
    initSignatureUI();
    fitCanvasToAvailableArena();
    refreshSignaturePreviewsAndOverlay();
    updateGalleryCountBadge();
    syncModeSelectionUI();

    try {
      const params = new URLSearchParams(window.location.search);
      const inkParam = Number(params.get('ink'));
      const rotParam = Number(params.get('r'));
      const artParam = params.get('art');
      const isQuiz = params.get('q') === '1';

      if (inkParam && Number.isFinite(inkParam) && inkParam > 0) {
        state.seed = Math.floor(inkParam);
        state.hasSharedUrlSeed = true;
        seedLabel.textContent = `#${state.seed}`;

        if ([90, 180, 270].includes(rotParam)) {
          setCanvasRotation(rotParam, false);
        }

        if (artParam) {
          const decoded = decodeQuizPayload(artParam);
          if (decoded) {
            state.pinkSplashed = decoded.pink;
            syncPinkSplashUI();
            setCanvasRotation(decoded.rotation || rotParam || 0, false);
            state.strokes = decoded.strokes;
            brushEngine.redrawAllStrokes(state.strokes, true);
            if (decoded.stampText) {
              state.signatureMode = 'stamp';
              state.stampText = decoded.stampText;
              state.stampStyle = decoded.stampStyle;
              state.signaturePos = decoded.signaturePos;
              sigStampTextInput.value = decoded.stampText;
              setSignatureModeUI('stamp', false);
            }
            idleWatermark.classList.add('hidden');
            splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, true);
            proceedToShowcase(decoded.title, isQuiz);
            showToast(isQuiz ? '友達からの「何が見えた？」挑戦状が届きました' : '作品を復元しました');
            return;
          }
        }

        // Check if sessionStorage has an active draft matching this ink seed
        const savedDraft = loadDraftFromStorage();
        if (savedDraft && savedDraft.seed === state.seed) {
          state.mode = savedDraft.mode || 'free';
          syncModeSelectionUI();
          setCanvasRotation(savedDraft.rotation || 0, false);
          triggerSlamSplatter(savedDraft.seed, true, savedDraft);
          showToast('描いていた途中の下書きを自動復元しました');
          return;
        }

        if (idleSeedNotice) {
          idleSeedNotice.textContent = `挑戦状の墨 #${state.seed} セット完了`;
          idleSeedNotice.classList.remove('hidden');
        }
        showToast(`挑戦状の墨ID #${state.seed} をセットしました（「バーンってやる」で開始）`);
      } else {
        const savedDraft = loadDraftFromStorage();
        if (savedDraft) {
          state.mode = savedDraft.mode || 'free';
          syncModeSelectionUI();
          setCanvasRotation(savedDraft.rotation || 0, false);
          triggerSlamSplatter(savedDraft.seed, true, savedDraft);
          showToast('描いていた途中の下書きを自動復元しました');
          return;
        }
        state.seed = generateRandomSeed();
        state.hasSharedUrlSeed = false;
        seedLabel.textContent = `#${state.seed}`;
      }
    } catch (_) {
      state.seed = generateRandomSeed();
      state.hasSharedUrlSeed = false;
      seedLabel.textContent = `#${state.seed}`;
    }
  }

  exports.initSumiMitateApp = initSumiMitateApp;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
