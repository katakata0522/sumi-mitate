/**
 * 墨見立 SUMI-MITATE — Main Application Orchestrator
 * Coordinates 3 game modes (Free / Daily Ink / 150s Challenge),
 * charge-and-swipe splatter physics, minimal-stroke mitate evaluation,
 * stroke-proportional timelapse, and enhanced 2-way viral quiz gameplay.
 */
(function (exports) {
  'use strict';

  const {
    CANVAS_SIZE,
    CHALLENGE_TIME_SEC,
    CHALLENGE_PASS_PENALTY_SEC,
    CHALLENGE_WORDS,
    resolveDrawingKeyboardShortcut,
    evaluateComparePointerRelease,
    TITLE_DEMO_ARTWORK,
    SAMPLE_ARTWORKS,
    MITATE_INSPIRATION_TIPS,
    formatPlaqueText,
    formatTimerDisplay,
    createSeededRandom,
    generateRandomSeed,
    getDailyInkInfo,
    normalizeSplatOpts,
    parseSplatOptsParam,
    formatSplatOptsParam,
    evaluateMitateStyle,
    formatShowcaseMediumLabel,
    computeTimelapseDurationMs,
    computeQuizTimelapseDurationMs,
    computeQuizBuzzRank,
    encodeQuizPayload,
    decodeQuizPayload,
    encodeQuizPayloadV3Async,
    decodeQuizPayloadAnyAsync,
    evaluateQuizGuess,
    saveDraftToStorage,
    loadDraftFromStorage,
    clearDraftFromStorage,
    sanitizeSeedParam,
    buildSplineSegments,
    SoundEngine,
    SplatEngine,
    BrushEngine,
    renderAuthenticSealToCanvas,
    renderCustomImageToCanvas,
    saveSignaturePrefsToStorage,
    loadSignaturePrefsFromStorage,
    ArtworkExporter,
    createCanvasController,
    createModalsController
  } = exports;

  function initSumiMitateApp() {
    const state = {
      phase: 'idle',
      mode: 'free', // 'free' | 'daily' | 'challenge'
      seed: 0,
      splatOpts: { power: 1, dir: 0 },
      seedHistory: [],
      rotation: 0,
      hasSharedUrlSeed: false,
      pinkSplashed: false,
      challengeWord: '龍',
      artworkTitle: '',
      quizAuthorHint: '',
      quizAuthorHintShown: false,
      quizHiddenMode: false,
      quizSolved: false,
      quizHintCount: 0,
      quizCurrentStroke: 0,
      quizTotalStrokes: 0,
      quizSolvedAtStroke: 0,
      quizSolvedByReveal: false,
      quizTimelapsePaused: false,
      quizTimelapseFinished: false,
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
      lastTouchTime: 0,
      lastSavedGalleryId: null,
      shownToolMicroHints: { white: false, eraser: false },
      inspirationTipIndex: 0,
      isCompareLocked: false
    };

    // DOM References
    const dom = {
      splatCanvas: document.getElementById('splatCanvas'),
      drawCanvas: document.getElementById('drawCanvas'),
      fxCanvas: document.getElementById('fxCanvas'),
      canvasZoomStage: document.getElementById('canvasZoomStage'),
      canvasRotateStage: document.getElementById('canvasRotateStage'),
      slamImpactFlash: document.getElementById('slamImpactFlash'),
      touchBrushCursor: document.getElementById('touchBrushCursor'),
      rotationIndicatorPill: document.getElementById('rotationIndicatorPill'),
      rotationIndicatorLabel: document.getElementById('rotationIndicatorLabel'),

      arenaMiddle: document.getElementById('arenaMiddle'),
      artworkFrameUnit: document.getElementById('artworkFrameUnit'),
      canvasHousing: document.getElementById('canvasHousing'),
      zoomNavOverlay: document.getElementById('zoomNavOverlay'),
      zoomGrid3x3: document.getElementById('zoomGrid3x3'),
      zoomGridToggleBtn: document.getElementById('zoomGridToggleBtn'),
      zoomCloseBtn: document.getElementById('zoomCloseBtn'),
      zoomPanDragBtn: document.getElementById('zoomPanDragBtn'),
      zoomCellBtns: document.querySelectorAll('.zoom-cell-btn[data-gx]'),

      idleWatermark: document.getElementById('idleWatermark'),
      idleSeedNotice: document.getElementById('idleSeedNotice'),
      titleDemoCaption: document.getElementById('titleDemoCaption'),
      titleEditorialPanel: document.getElementById('titleEditorialPanel'),
      idleModeCards: document.querySelectorAll('.idle-mode-card[data-selectmode]'),
      paperStageBar: document.getElementById('paperStageBar'),
      extraMenuAnchor: document.getElementById('extraMenuAnchor'),
      extraToolsBtn: document.getElementById('extraToolsBtn'),
      extraToolsPopover: document.getElementById('extraToolsPopover'),
      extraActiveDot: document.getElementById('extraActiveDot'),
      pinkStatusBadge: document.getElementById('pinkStatusBadge'),

      modeFreeBtn: document.getElementById('modeFreeBtn'),
      modeDailyBtn: document.getElementById('modeDailyBtn'),
      modeChallengeBtn: document.getElementById('modeChallengeBtn'),
      promptBadge: document.getElementById('promptBadge'),
      promptLabel: document.getElementById('promptLabel'),
      promptWord: document.getElementById('promptWord'),
      passChallengeBtn: document.getElementById('passChallengeBtn'),
      timerChip: document.getElementById('timerChip'),

      openGalleryBtn: document.getElementById('openGalleryBtn'),
      galleryCountBadge: document.getElementById('galleryCountBadge'),
      seedShareBtn: document.getElementById('seedShareBtn'),
      inspirationHintBtn: document.getElementById('inspirationHintBtn'),
      seedLabel: document.getElementById('seedLabel'),
      openHelpBtn: document.getElementById('openHelpBtn'),
      soundToggleBtn: document.getElementById('soundToggleBtn'),
      soundIconUse: document.getElementById('soundIconUse'),

      deckPhase1: document.getElementById('deckPhase1'),
      deckPhase2: document.getElementById('deckPhase2'),
      deckPhase3: document.getElementById('deckPhase3'),
      showcaseDeck: document.getElementById('showcaseDeck'),

      slamBtn: document.getElementById('slamBtn'),
      slamSubHint: document.getElementById('slamSubHint'),
      backToTitleBtn: document.getElementById('backToTitleBtn'),
      toolSumiBtn: document.getElementById('toolSumiBtn'),
      toolUsuzumiBtn: document.getElementById('toolUsuzumiBtn'),
      toolShuBtn: document.getElementById('toolShuBtn'),
      toolGoldBtn: document.getElementById('toolGoldBtn'),
      toolWhiteBtn: document.getElementById('toolWhiteBtn'),
      toolEraserBtn: document.getElementById('toolEraserBtn'),
      sizeBtns: document.querySelectorAll('.size-btn'),
      zoomToggleBtn: document.getElementById('zoomToggleBtn'),
      zoomBtnLabel: document.getElementById('zoomBtnLabel'),
      undoBtn: document.getElementById('undoBtn'),
      redoBtn: document.getElementById('redoBtn'),
      rotateCanvasBtn: document.getElementById('rotateCanvasBtn'),
      rotateBtnLabel: document.getElementById('rotateBtnLabel'),
      pinkSplashBtn: document.getElementById('pinkSplashBtn'),
      compareDrawBtn: document.getElementById('compareDrawBtn'),
      prevInkBtn: document.getElementById('prevInkBtn'),
      clearStrokesBtn: document.getElementById('clearStrokesBtn'),
      resplatBtn: document.getElementById('resplatBtn'),
      openRevealBtn: document.getElementById('openRevealBtn'),

      revelationModal: document.getElementById('revelationModal'),
      revealPreviewImg: document.getElementById('revealPreviewImg'),
      artworkTitleInput: document.getElementById('artworkTitleInput'),
      quizAuthorHintInput: document.getElementById('quizAuthorHintInput'),
      challengeLockNotice: document.getElementById('challengeLockNotice'),
      cancelRevealBtn: document.getElementById('cancelRevealBtn'),
      confirmRevealBtn: document.getElementById('confirmRevealBtn'),

      signatureModal: document.getElementById('signatureModal'),
      closeSignatureModalBtn: document.getElementById('closeSignatureModalBtn'),
      confirmSignatureBtn: document.getElementById('confirmSignatureBtn'),
      showcaseTitleInput: document.getElementById('showcaseTitleInput'),

      shareActionModal: document.getElementById('shareActionModal'),
      openShareModalBtn: document.getElementById('openShareModalBtn'),
      closeShareModalBtn: document.getElementById('closeShareModalBtn'),
      shareCustomSigNotice: document.getElementById('shareCustomSigNotice'),

      saveActionModal: document.getElementById('saveActionModal'),
      openSaveModalBtn: document.getElementById('openSaveModalBtn'),
      closeSaveModalBtn: document.getElementById('closeSaveModalBtn'),
      savePreviewImg: document.getElementById('savePreviewImg'),
      saveViaShareBtn: document.getElementById('saveViaShareBtn'),
      saveKindTabBtns: document.querySelectorAll('.sig-tab-btn[data-savekind]'),

      helpGuideModal: document.getElementById('helpGuideModal'),
      closeHelpBtn: document.getElementById('closeHelpBtn'),
      openSamplesFromHelpBtn: document.getElementById('openSamplesFromHelpBtn'),

      galleryModal: document.getElementById('galleryModal'),
      closeGalleryBtn: document.getElementById('closeGalleryBtn'),
      galleryGrid: document.getElementById('galleryGrid'),
      galleryTabBtns: document.querySelectorAll('.sig-tab-btn[data-gallerytab]'),

      confirmActionModal: document.getElementById('confirmActionModal'),
      confirmModalMessage: document.getElementById('confirmModalMessage'),
      confirmCancelBtn: document.getElementById('confirmCancelBtn'),
      confirmProceedBtn: document.getElementById('confirmProceedBtn'),

      sigTabBtns: document.querySelectorAll('.sig-tab-btn[data-sigmode]'),
      sigPosBtns: document.querySelectorAll('.sig-mini-chip[data-sigpos]'),
      sigSealStyleBtns: document.querySelectorAll('.sig-mini-chip[data-sealstyle]'),
      sigBodyStamp: document.getElementById('sigBodyStamp'),
      sigBodyImage: document.getElementById('sigBodyImage'),
      sigStampTextInput: document.getElementById('sigStampTextInput'),
      sigImageFileInput: document.getElementById('sigImageFileInput'),
      sigAutoKnockoutBtn: document.getElementById('sigAutoKnockoutBtn'),
      sigKnockoutLabel: document.getElementById('sigKnockoutLabel'),
      sigPreviewCanvasStamp: document.getElementById('sigPreviewCanvasStamp'),
      sigPreviewCanvasImage: document.getElementById('sigPreviewCanvasImage'),
      signatureOverlayBox: document.getElementById('signatureOverlayBox'),
      signatureOverlayCanvas: document.getElementById('signatureOverlayCanvas'),

      framePlaque: document.getElementById('framePlaque'),
      showcaseMitateMeta: document.getElementById('showcaseMitateMeta'),

      quizGuessPanel: document.getElementById('quizGuessPanel'),
      quizStatusText: document.getElementById('quizStatusText'),
      quizProgressRow: document.getElementById('quizProgressRow'),
      quizProgressText: document.getElementById('quizProgressText'),
      quizPlayPauseBtn: document.getElementById('quizPlayPauseBtn'),
      quizGuessInput: document.getElementById('quizGuessInput'),
      quizSubmitBtn: document.getElementById('quizSubmitBtn'),
      quizHintBtn: document.getElementById('quizHintBtn'),
      quizRevealBtn: document.getElementById('quizRevealBtn'),
      quizReplyCopyBtn: document.getElementById('quizReplyCopyBtn'),
      quizDrawSameInkBtn: document.getElementById('quizDrawSameInkBtn'),

      replayTimelapseBtn: document.getElementById('replayTimelapseBtn'),
      compareShowcaseBtn: document.getElementById('compareShowcaseBtn'),
      editStampShowcaseBtn: document.getElementById('editStampShowcaseBtn'),
      saveImageBtn: document.getElementById('saveImageBtn'),
      saveCompareImageBtn: document.getElementById('saveCompareImageBtn'),
      saveVideoBtn: document.getElementById('saveVideoBtn'),
      shareSnsBtn: document.getElementById('shareSnsBtn'),
      shareQuizUrlBtn: document.getElementById('shareQuizUrlBtn'),
      shareSameInkBtn: document.getElementById('shareSameInkBtn'),
      nextGameBtn: document.getElementById('nextGameBtn'),
      toastMsg: document.getElementById('toastMsg')
    };

    const splatCtx = dom.splatCanvas && dom.splatCanvas.getContext('2d');
    const drawCtx = dom.drawCanvas && dom.drawCanvas.getContext('2d');
    const fxCtx = dom.fxCanvas && dom.fxCanvas.getContext('2d');
    if (!splatCtx || !drawCtx || !fxCtx) {
      return;
    }

    // Core Engines
    const soundEngine = new SoundEngine({ getState: () => state });
    const splatEngine = new SplatEngine(splatCtx, drawCtx);
    const brushEngine = new BrushEngine(dom.drawCanvas, dom.fxCanvas, splatEngine);

    // Toast notification
    let toastTimer = null;
    function showToast(message, durationMs = 2600) {
      dom.toastMsg.textContent = message;
      dom.toastMsg.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        dom.toastMsg.classList.remove('show');
      }, durationMs);
    }

    // Debounced Draft Auto-Save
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

    // Canvas Controller (Viewport, Zoom/Pan, Rotation, Charge/Swipe Physics, Pointer Drawing)
    const canvasCtrl = createCanvasController({
      state,
      dom,
      soundEngine,
      brushEngine,
      showToast,
      scheduleDraftSave,
      onSlamTriggered: (splatOpts) => {
        let nextSeed;
        if (state.hasSharedUrlSeed) {
          nextSeed = state.seed;
          state.hasSharedUrlSeed = false;
        } else if (state.mode === 'daily') {
          nextSeed = getDailyInkInfo().seed;
        } else {
          nextSeed = generateRandomSeed();
        }
        triggerSlamSplatter(nextSeed, false, null, splatOpts);
      },
      onBeforeDrawStart: () => {
        if (state.isCompareLocked) {
          setComparingOriginal(false, true);
        }
      }
    });

    // Share URL Builders & Clipboard
    function buildSameInkShareUrl() {
      const url = new URL(window.location.href);
      url.searchParams.set('ink', String(state.seed));
      const spParam = formatSplatOptsParam(state.splatOpts);
      if (spParam) url.searchParams.set('sp', spParam);
      else url.searchParams.delete('sp');
      if (state.rotation > 0) url.searchParams.set('r', String(state.rotation));
      else url.searchParams.delete('r');
      url.searchParams.delete('art');
      url.searchParams.delete('q');
      url.searchParams.delete('autostart');
      return url.toString();
    }

    async function buildQuizShareUrlAsync() {
      const url = new URL(window.location.href);
      url.searchParams.set('ink', String(state.seed));
      const spParam = formatSplatOptsParam(state.splatOpts);
      if (spParam) url.searchParams.set('sp', spParam);
      else url.searchParams.delete('sp');
      if (state.rotation > 0) url.searchParams.set('r', String(state.rotation));
      else url.searchParams.delete('r');
      const compactPayload = typeof encodeQuizPayloadV3Async === 'function'
        ? await encodeQuizPayloadV3Async(state)
        : encodeQuizPayload(state);
      url.searchParams.set('art', compactPayload);
      url.searchParams.set('q', '1');
      url.searchParams.delete('autostart');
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
          showToast(fallbackCopyText(text) ? successMsg : 'コピーに失敗しました。アドレスバーから共有してください');
        });
      } else {
        showToast(fallbackCopyText(text) ? successMsg : 'コピーに失敗しました。アドレスバーから共有してください');
      }
    }

    // Exporter Instance
    let modalsCtrl = null;
    const exporter = new ArtworkExporter({
      splatCanvas: dom.splatCanvas,
      drawCanvas: dom.drawCanvas,
      fxCanvas: dom.fxCanvas,
      signatureOverlayCanvas: dom.signatureOverlayCanvas,
      signatureOverlayBox: dom.signatureOverlayBox,
      saveVideoBtn: dom.saveVideoBtn,
      soundEngine,
      getState: () => state,
      hasActiveSignature: () => (modalsCtrl ? modalsCtrl.hasActiveSignature() : false),
      refreshSignature: () => { if (modalsCtrl) modalsCtrl.refreshSignaturePreviewsAndOverlay(); },
      cancelTimelapse,
      redrawAllStrokes: () => canvasCtrl.redrawAllStrokes(false),
      finishShowcaseVisuals,
      playTimelapseAnimation,
      showToast,
      buildQuizShareUrl: buildQuizShareUrlAsync,
      copyTextToClipboard,
      onRecordingStateChange: (isRec) => {
        const lockTargets = [
          dom.replayTimelapseBtn,
          dom.editStampShowcaseBtn,
          dom.openShareModalBtn,
          dom.openSaveModalBtn,
          dom.nextGameBtn,
          dom.openGalleryBtn,
          dom.modeFreeBtn,
          dom.modeDailyBtn,
          dom.modeChallengeBtn
        ];
        lockTargets.forEach((btn) => {
          if (btn) btn.disabled = Boolean(isRec);
        });
      }
    });

    // Modals Controller (Gallery + Samples, Revelation + Author Hint, Signature, Share/Save/Help/Confirm)
    modalsCtrl = createModalsController({
      state,
      dom,
      exporter,
      samples: SAMPLE_ARTWORKS || [],
      splatEngineClass: SplatEngine,
      brushEngineClass: BrushEngine,
      renderAuthenticSealToCanvas,
      renderCustomImageToCanvas,
      saveSignaturePrefsToStorage,
      loadSignaturePrefsFromStorage,
      finalizeCurrentStroke: canvasCtrl.finalizeCurrentStroke,
      showToast,
      onRestoreGalleryEntry: restoreArtworkFromGalleryEntry,
      onOpenSampleShowcase: openSampleArtworkShowcase,
      onDrawSampleInk: drawOnSampleInk,
      onConfirmReveal: (rawTitle) => proceedToShowcase(rawTitle, false),
      onUpdateShowcaseStamp: (cleanTitle) => {
        cancelTimelapse();
        canvasCtrl.redrawAllStrokes(false);
        state.artworkTitle = cleanTitle;
        updatePlaqueAndHeaderForQuizState();
        finishShowcaseVisuals();
        if (!state.quizHiddenMode && state.strokes.length > 0) {
          modalsCtrl.saveCurrentArtworkToGallery(state.lastSavedGalleryId);
        }
        showToast('額装と落款・題名を更新しました');
      }
    });

    // Shared signature/seal hydration for gallery entries, samples, and shared URLs
    function applyArtworkSignatureState({ signatureMode = null, stampText = '', stampStyle = 'shubun', signaturePos = null }) {
      if (signaturePos === 'left' || signaturePos === 'right') {
        state.signaturePos = signaturePos;
      }
      dom.sigPosBtns.forEach((b) => b.classList.toggle('active', b.dataset.sigpos === state.signaturePos));

      const resolvedMode = signatureMode || (stampText ? 'stamp' : 'none');
      if (resolvedMode === 'stamp' && stampText) {
        state.signatureMode = 'stamp';
        state.stampText = stampText;
        state.stampStyle = stampStyle === 'hakubun' ? 'hakubun' : 'shubun';
        dom.sigStampTextInput.value = stampText;
        dom.sigSealStyleBtns.forEach((b) => b.classList.toggle('active', b.dataset.sealstyle === state.stampStyle));
        modalsCtrl.setSignatureModeUI('stamp', false);
      } else if (resolvedMode === 'image' && state.customSignImage) {
        modalsCtrl.setSignatureModeUI('image', false);
      } else {
        modalsCtrl.setSignatureModeUI('none', false);
      }
    }

    // ==================== Title Screen 1-Artwork Completion Live Demo ====================
    const titleDemoTimers = [];
    let titleDemoRafId = null;
    let titleDemoRunToken = 0;

    function hideTitleDemoCaption() {
      if (dom.titleDemoCaption) {
        dom.titleDemoCaption.classList.remove('visible');
        dom.titleDemoCaption.textContent = '';
      }
    }

    function stopTitleLiveDemo() {
      titleDemoRunToken++;
      while (titleDemoTimers.length > 0) {
        clearTimeout(titleDemoTimers.pop());
      }
      if (titleDemoRafId !== null) {
        cancelAnimationFrame(titleDemoRafId);
        titleDemoRafId = null;
      }
      splatEngine.cancelAnimation();
      if (dom.canvasHousing) {
        dom.canvasHousing.classList.remove('demo-slam-pulse');
      }
      brushEngine.cancelGoldFx();
      hideTitleDemoCaption();
      brushEngine.clearFxCanvas();
    }

    function scheduleTitleDemoTimeout(fn, delayMs) {
      const id = window.setTimeout(() => {
        const idx = titleDemoTimers.indexOf(id);
        if (idx >= 0) titleDemoTimers.splice(idx, 1);
        fn();
      }, delayMs);
      titleDemoTimers.push(id);
    }

    function stampTitleDemoSeal(demoArt) {
      if (!demoArt || !demoArt.stampText) return;
      const sealCanvas = document.createElement('canvas');
      sealCanvas.width = 140;
      sealCanvas.height = 140;
      if (!renderAuthenticSealToCanvas(sealCanvas, demoArt.stampText, demoArt.stampStyle || 'shubun')) {
        return;
      }
      drawCtx.save();
      drawCtx.globalCompositeOperation = 'source-over';
      drawCtx.globalAlpha = 0.92;
      drawCtx.drawImage(sealCanvas, 762, 742, 92, 92);
      drawCtx.restore();
    }

    function playTitleDemoDrawing(demoArt, onComplete) {
      const myToken = titleDemoRunToken;
      const segments = [];
      for (const stroke of demoArt.strokes || []) {
        const splineSegs = buildSplineSegments(stroke);
        for (let i = 0; i < splineSegs.length; i++) {
          segments.push(splineSegs[i]);
        }
      }
      if (segments.length === 0) {
        if (onComplete) onComplete();
        return;
      }

      drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      brushEngine.clearFxCanvas();
      brushEngine.activeBufferedTool = null;
      brushEngine.bufferedInkDirty = false;
      const durationMs = 4600;
      const startTs = performance.now();
      let rendered = 0;

      function step(now) {
        if (myToken !== titleDemoRunToken || state.phase !== 'idle' || state.hasSharedUrlSeed) {
          titleDemoRafId = null;
          brushEngine.clearFxCanvas();
          return;
        }
        const progress = Math.max(0, Math.min(1, (now - startTs) / durationMs));
        const eased = progress * 0.72 + (1 - Math.pow(1 - progress, 1.45)) * 0.28;
        const target = progress >= 1 ? segments.length : Math.floor(eased * segments.length);

        while (rendered < target) {
          const seg = segments[rendered];
          brushEngine.renderSegment(seg.p1, seg.p2, seg.tool, seg.w, drawCtx, seg.pCtrl, seg.nStart, seg.nEnd, seg.arcLen || 0, true);
          rendered++;
        }
        brushEngine.flushBufferedInk(drawCtx);

        const currentSeg = segments[Math.max(0, target - 1)];
        brushEngine.renderDualBrushCursorFx(currentSeg);

        if (progress < 1) {
          titleDemoRafId = requestAnimationFrame(step);
        } else {
          titleDemoRafId = null;
          brushEngine.clearFxCanvas();
          if (onComplete) onComplete();
        }
      }

      titleDemoRafId = requestAnimationFrame(step);
    }

    function runTitleDemoCycle() {
      if (state.phase !== 'idle' || state.hasSharedUrlSeed) return;
      const demoArt = TITLE_DEMO_ARTWORK || (SAMPLE_ARTWORKS && SAMPLE_ARTWORKS[0]);
      if (!demoArt) return;

      const demoSeed = demoArt.seed;
      const demoOpts = normalizeSplatOpts(demoArt.splatOpts);
      hideTitleDemoCaption();
      brushEngine.clearAll();

      // Beat 1 (t = 2.0s): Deliberate black ink splatter slams onto clean Washi
      dom.canvasHousing.classList.remove('demo-slam-pulse');
      void dom.canvasHousing.offsetWidth;
      dom.canvasHousing.classList.add('demo-slam-pulse');
      splatEngine.animateSumiSplatter(demoSeed, false, false, demoOpts);

      // Beat 2 (+2.0s): Vivid crimson splash bursts over the black splatter
      scheduleTitleDemoTimeout(() => {
        if (state.phase !== 'idle' || state.hasSharedUrlSeed) return;
        dom.canvasHousing.classList.remove('demo-slam-pulse');
        void dom.canvasHousing.offsetWidth;
        dom.canvasHousing.classList.add('demo-slam-pulse');
        splatEngine.animateSumiSplatter(demoSeed, Boolean(demoArt.pinkSplashed), false, demoOpts);

        // Beat 3 (+1.35s): Unhurried calligraphic brushstrokes complete "紅の鳥"
        scheduleTitleDemoTimeout(() => {
          if (state.phase !== 'idle' || state.hasSharedUrlSeed) return;
          playTitleDemoDrawing(demoArt, () => {
            if (state.phase !== 'idle' || state.hasSharedUrlSeed) return;
            // Beat 4a (+0.45s): Press the traditional 見立 seal & drift gentle silent gold shimmer
            scheduleTitleDemoTimeout(() => {
              if (state.phase !== 'idle' || state.hasSharedUrlSeed) return;
              stampTitleDemoSeal(demoArt);
              brushEngine.runGoldPowderShowerAnimation(demoSeed, null);

              // Beat 4b (+0.65s): Slowly, poetically fade in the title caption & keep the finished artwork on permanent display
              scheduleTitleDemoTimeout(() => {
                if (state.phase !== 'idle' || state.hasSharedUrlSeed) return;
                if (dom.titleDemoCaption) {
                  dom.titleDemoCaption.textContent = formatPlaqueText(demoArt.title);
                  void dom.titleDemoCaption.offsetWidth;
                  dom.titleDemoCaption.classList.add('visible');
                }
              }, 650);
            }, 450);
          });
        }, 1350);
      }, 2000);
    }

    function startTitleLiveDemo() {
      stopTitleLiveDemo();
      // Start on fresh, clean Echizen Washi while keeping CTA immediately clickable
      brushEngine.clearAll();
      splatEngine.drawWashiBackground(splatCtx);
      if (state.hasSharedUrlSeed) return;

      // 2.0s after landing on Title screen: trigger 1-artwork completion demo (黒墨→紅しぶき→紅の鳥)
      scheduleTitleDemoTimeout(() => {
        runTitleDemoCycle();
      }, 2000);
    }

    // ==================== Mode & Popover Sync ====================
    function syncModeSelectionUI() {
      const modeMap = [
        [dom.modeFreeBtn, 'free'],
        [dom.modeDailyBtn, 'daily'],
        [dom.modeChallengeBtn, 'challenge']
      ];
      for (const [btn, key] of modeMap) {
        if (!btn) continue;
        const active = state.mode === key;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      }
      dom.idleModeCards.forEach((card) => {
        const active = card.dataset.selectmode === state.mode;
        card.classList.toggle('active', active);
        card.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function syncPinkSplashUI() {
      dom.pinkSplashBtn.classList.toggle('pink-active', state.pinkSplashed);
      if (dom.pinkStatusBadge) dom.pinkStatusBadge.textContent = state.pinkSplashed ? 'ON' : 'OFF';
      if (dom.extraActiveDot) dom.extraActiveDot.classList.toggle('hidden', !state.pinkSplashed);
    }

    function closeExtraToolsPopover() {
      if (!dom.extraToolsPopover) return;
      dom.extraToolsPopover.classList.add('hidden');
      if (dom.extraToolsBtn) {
        dom.extraToolsBtn.setAttribute('aria-expanded', 'false');
        dom.extraToolsBtn.classList.remove('active-toggle');
      }
    }

    function setComparingOriginal(isComparing, unlock = false) {
      if (unlock) state.isCompareLocked = false;
      const active = Boolean(isComparing);
      dom.drawCanvas.classList.toggle('comparing-hide', active);
      dom.compareDrawBtn.classList.toggle('holding', active);
      dom.compareShowcaseBtn.classList.toggle('holding', active);
      dom.compareDrawBtn.setAttribute('aria-pressed', String(active));
      dom.compareShowcaseBtn.setAttribute('aria-pressed', String(active));
    }

    function setDeckPhase(phaseName) {
      setComparingOriginal(false, true);
      state.phase = phaseName;
      document.body.dataset.state = phaseName === 'idle' ? 'title' : (phaseName === 'drawing' ? 'playing' : 'showcase');

      dom.deckPhase1.classList.toggle('active', phaseName === 'idle');
      dom.deckPhase2.classList.toggle('active', phaseName === 'drawing');
      dom.deckPhase3.classList.toggle('active', phaseName === 'showcase');

      if (dom.paperStageBar) {
        dom.paperStageBar.classList.toggle('hidden', phaseName !== 'drawing');
      }
      closeExtraToolsPopover();
      dom.artworkFrameUnit.classList.toggle('framed', phaseName === 'showcase');

      if (dom.passChallengeBtn) {
        dom.passChallengeBtn.style.display = (phaseName === 'drawing' && state.mode === 'challenge')
          ? 'inline-block'
          : 'none';
      }

      if (phaseName !== 'drawing') {
        soundEngine.stopBrushNodesImmediate();
        state.zoomActive = false;
        state.zoomScale = 1.0;
        canvasCtrl.applyZoomTransform();
        if (dom.rotationIndicatorPill) {
          dom.rotationIndicatorPill.classList.remove('visible', 'pulse');
        }
        canvasCtrl.hideBrushCursor();
      }

      if (phaseName !== 'showcase') {
        dom.signatureOverlayBox.classList.remove('visible');
        dom.quizGuessPanel.classList.remove('visible');
        if (dom.showcaseDeck) dom.showcaseDeck.classList.remove('quiz-solving-compact');
        if (dom.showcaseMitateMeta) dom.showcaseMitateMeta.classList.add('hidden');
        if (dom.signatureModal) dom.signatureModal.classList.remove('open');
        if (dom.shareActionModal) dom.shareActionModal.classList.remove('open');
        if (dom.saveActionModal) dom.saveActionModal.classList.remove('open');
        brushEngine.clearFxCanvas();
      }

      setComparingOriginal(false);
      canvasCtrl.scheduleFitCanvas();
    }

    // ==================== 150-Second (2m30s) Challenge Timer ====================
    function stopChallengeTimer() {
      if (state.timerIntervalId !== null) {
        clearInterval(state.timerIntervalId);
        state.timerIntervalId = null;
      }
    }

    function updateTimerChipUI() {
      dom.timerChip.textContent = formatTimerDisplay(state.timerRemaining);
      dom.timerChip.classList.remove('warning', 'danger');
      if (state.timerRemaining <= 15) {
        dom.timerChip.classList.add('danger');
      } else if (state.timerRemaining <= 40) {
        dom.timerChip.classList.add('warning');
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
      dom.timerChip.style.display = 'inline-block';
      if (dom.passChallengeBtn) dom.passChallengeBtn.style.display = 'inline-block';

      state.timerIntervalId = window.setInterval(() => {
        if (state.phase !== 'drawing') {
          stopChallengeTimer();
          return;
        }
        if (modalsCtrl.hasAnyModalOpen()) return;

        state.timerRemaining--;
        updateTimerChipUI();
        if (state.timerRemaining % 5 === 0) {
          scheduleDraftSave();
        }

        if (state.timerRemaining <= 0) {
          stopChallengeTimer();
          canvasCtrl.finalizeCurrentStroke();
          if (state.strokes.length === 0) {
            state.challengeWord = pickDifferentChallengeWord(state.challengeWord);
            dom.promptWord.textContent = `「${state.challengeWord}」に見立てろ`;
            showToast(`1画も描かれなかったため、新お題「${state.challengeWord}」で再スタートします`);
            startChallengeTimer(CHALLENGE_TIME_SEC);
            return;
          }
          showToast('制限時間終了！額装へ進みます');
          proceedToShowcase(state.challengeWord);
        }
      }, 1000);
    }

    // ==================== Timelapse & Early-Buzz Quiz Playback ====================
    let activeTimelapseCtrl = null;
    let timelapseRunToken = 0;

    function updateQuizProgressUI() {
      if (!dom.quizProgressRow || !dom.quizProgressText || !dom.quizPlayPauseBtn) return;
      const showRow = state.phase === 'showcase' && state.quizHiddenMode && !state.quizSolved && state.quizTotalStrokes > 0;
      dom.quizProgressRow.classList.toggle('hidden', !showRow);
      if (!showRow) return;

      const total = state.quizTotalStrokes;
      const cur = Math.max(0, Math.min(total, state.quizCurrentStroke));
      if (state.quizTimelapseFinished) {
        dom.quizProgressText.textContent = `全${total}画 完了 · 何に見えた？（いつでも解答OK）`;
        dom.quizPlayPauseBtn.textContent = 'もう一度';
        dom.quizPlayPauseBtn.classList.remove('is-paused');
      } else if (state.quizTimelapsePaused) {
        const strokeDesc = cur > 0 ? `${cur} / ${total}画目で一時停止中` : '元の墨で一時停止中';
        dom.quizProgressText.textContent = `${strokeDesc}（そのまま解答OK）`;
        dom.quizPlayPauseBtn.textContent = '続きを見る';
        dom.quizPlayPauseBtn.classList.add('is-paused');
      } else if (cur === 0) {
        dom.quizProgressText.textContent = `元の墨を確認中…（全${total}画 · 早押しOK）`;
        dom.quizPlayPauseBtn.textContent = '一時停止';
        dom.quizPlayPauseBtn.classList.remove('is-paused');
      } else {
        dom.quizProgressText.textContent = `作画中 ${cur} / ${total}画 · 途中で早押しOK！`;
        dom.quizPlayPauseBtn.textContent = '一時停止';
        dom.quizPlayPauseBtn.classList.remove('is-paused');
      }
    }

    function cancelTimelapse() {
      timelapseRunToken++;
      if (state.timelapseRafId !== null) {
        cancelAnimationFrame(state.timelapseRafId);
        state.timelapseRafId = null;
      }
      activeTimelapseCtrl = null;
      state.quizTimelapsePaused = false;
      brushEngine.cancelGoldFx();
      soundEngine.stopPathetiqueBgm();
    }

    function hasGoldStrokes() {
      return state.strokes.some((st) => st.tool === 'gold' && st.points && st.points.length > 0);
    }

    function finishShowcaseVisuals(playAudio = true) {
      brushEngine.clearFxCanvas();
      if (hasGoldStrokes() && playAudio) {
        brushEngine.runGoldPowderShowerAnimation(state.seed, soundEngine);
      }
      modalsCtrl.refreshSignaturePreviewsAndOverlay();
      if (modalsCtrl.hasActiveSignature()) {
        dom.signatureOverlayBox.classList.add('visible');
        if (playAudio) soundEngine.playStampSound();
      }
    }

    function playTimelapseAnimation(onFinishCallback) {
      cancelTimelapse();
      const myToken = timelapseRunToken;
      dom.signatureOverlayBox.classList.remove('visible');
      setComparingOriginal(false);

      const isQuizPaced = state.quizHiddenMode && !state.quizSolved && !state.isRecordingVideo;
      const segments = [];
      let strokeOrder = 0;
      for (const stroke of state.strokes) {
        const splineSegs = buildSplineSegments(stroke);
        if (splineSegs.length === 0) continue;
        strokeOrder++;
        for (let i = 0; i < splineSegs.length; i++) {
          splineSegs[i].strokeNumber = strokeOrder;
          segments.push(splineSegs[i]);
        }
      }

      state.quizTotalStrokes = strokeOrder;
      state.quizCurrentStroke = 0;
      state.quizTimelapsePaused = false;
      state.quizTimelapseFinished = segments.length === 0;
      updateQuizProgressUI();

      if (segments.length === 0) {
        drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        dom.framePlaque.classList.remove('plaque-dimmed', 'plaque-reveal-pop');
        soundEngine.stopPathetiqueBgm();
        finishShowcaseVisuals();
        if (onFinishCallback) onFinishCallback();
        return;
      }

      // Beat 1 (Aha-moment buildup): Show raw splatter alone briefly while dimming the title plaque
      drawCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      dom.framePlaque.classList.remove('plaque-reveal-pop');
      dom.framePlaque.classList.add('plaque-dimmed');
      soundEngine.startPathetiqueBgm();

      const introHoldMs = isQuizPaced ? 760 : 620;
      const drawDurationMs = isQuizPaced
        ? computeQuizTimelapseDurationMs(strokeOrder)
        : computeTimelapseDurationMs(strokeOrder, segments.length);

      brushEngine.activeBufferedTool = null;
      brushEngine.bufferedInkDirty = false;
      const startTs = performance.now();
      let totalPausedMs = 0;
      let pauseStartedTs = 0;
      let renderedCount = 0;
      let paused = false;

      function step(now) {
        if (paused || myToken !== timelapseRunToken || state.phase !== 'showcase') {
          state.timelapseRafId = null;
          if (myToken !== timelapseRunToken || state.phase !== 'showcase') {
            brushEngine.clearFxCanvas();
          }
          return;
        }
        const elapsedMs = Math.max(0, (now - startTs) - totalPausedMs);

        if (elapsedMs < introHoldMs) {
          state.timelapseRafId = requestAnimationFrame(step);
          return;
        }

        const drawElapsed = elapsedMs - introHoldMs;
        const progress = Math.max(0, Math.min(1, drawDurationMs > 0 ? (drawElapsed / drawDurationMs) : 1));
        const eased = isQuizPaced
          ? (progress * 0.88 + (1 - Math.pow(1 - progress, 1.35)) * 0.12)
          : (1 - Math.pow(1 - progress, 1.55));
        const targetIndex = progress >= 1 ? segments.length : Math.floor(eased * segments.length);

        let advancedInFrame = false;
        let strokeChanged = false;
        while (renderedCount < targetIndex) {
          const seg = segments[renderedCount];
          if (seg.strokeNumber && seg.strokeNumber !== state.quizCurrentStroke) {
            state.quizCurrentStroke = seg.strokeNumber;
            strokeChanged = true;
          }
          brushEngine.renderSegment(seg.p1, seg.p2, seg.tool, seg.w, drawCtx, seg.pCtrl, seg.nStart, seg.nEnd, seg.arcLen || 0, true);
          renderedCount++;
          advancedInFrame = true;
        }
        if (advancedInFrame) {
          brushEngine.flushBufferedInk(drawCtx);
        }

        if (strokeChanged && isQuizPaced) {
          updateQuizProgressUI();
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
          activeTimelapseCtrl = null;
          state.quizCurrentStroke = strokeOrder;
          state.quizTimelapseFinished = true;
          state.quizTimelapsePaused = false;
          updateQuizProgressUI();
          soundEngine.stopPathetiqueBgm();
          // Beat 3 (Finale Reveal): Pop the title plaque + stamp + gold shower
          dom.framePlaque.classList.remove('plaque-dimmed');
          void dom.framePlaque.offsetWidth;
          dom.framePlaque.classList.add('plaque-reveal-pop');
          finishShowcaseVisuals();
          if (onFinishCallback) onFinishCallback();
        }
      }

      activeTimelapseCtrl = {
        isQuizPaced,
        isPaused: () => paused,
        pause() {
          if (paused || state.quizTimelapseFinished) return;
          paused = true;
          pauseStartedTs = performance.now();
          state.quizTimelapsePaused = true;
          if (state.timelapseRafId !== null) {
            cancelAnimationFrame(state.timelapseRafId);
            state.timelapseRafId = null;
          }
          soundEngine.stopPathetiqueBgm();
          updateQuizProgressUI();
        },
        resume() {
          if (!paused || state.quizTimelapseFinished) return;
          paused = false;
          if (pauseStartedTs > 0) {
            totalPausedMs += Math.max(0, performance.now() - pauseStartedTs);
            pauseStartedTs = 0;
          }
          state.quizTimelapsePaused = false;
          soundEngine.startPathetiqueBgm();
          updateQuizProgressUI();
          state.timelapseRafId = requestAnimationFrame(step);
        }
      };

      state.timelapseRafId = requestAnimationFrame(step);
    }

    function getQuizMaskedDisplay() {
      const chars = Array.from(state.artworkTitle || '？');
      return chars.map((ch, idx) => (idx < state.quizHintCount ? ch : '〇')).join(' ');
    }

    function applyPlaqueTextWithFit(text) {
      dom.framePlaque.textContent = text;
      const len = Array.from(text).length;
      if (len > 22) {
        dom.framePlaque.style.fontSize = '0.64rem';
      } else if (len > 16) {
        dom.framePlaque.style.fontSize = '0.7rem';
      } else {
        dom.framePlaque.style.fontSize = '';
      }
    }

    function updateShowcaseMitateMeta() {
      if (!dom.showcaseMitateMeta) return;
      if (state.phase !== 'showcase' || (state.quizHiddenMode && !state.quizSolved)) {
        dom.showcaseMitateMeta.classList.add('hidden');
        return;
      }
      dom.showcaseMitateMeta.textContent = formatShowcaseMediumLabel(state);
      dom.showcaseMitateMeta.classList.remove('hidden');
    }

    function updatePlaqueAndHeaderForQuizState() {
      const cleanTitle = state.artworkTitle || '龍';
      if (state.quizHiddenMode && !state.quizSolved) {
        const masked = getQuizMaskedDisplay();
        applyPlaqueTextWithFit(`「見えたんよ、【 ${masked} 】が。」`);
        dom.promptLabel.textContent = '挑戦状';
        dom.promptWord.textContent = `全${Array.from(cleanTitle).length}文字：${masked}`;
        dom.promptBadge.classList.remove('hidden');
        dom.quizStatusText.textContent = state.quizAuthorHint && state.quizAuthorHintShown
          ? `ヒント：${state.quizAuthorHint}`
          : '何が見えた？';
        dom.quizGuessPanel.classList.add('visible');
        dom.quizGuessPanel.classList.remove('is-solved');
        if (dom.showcaseDeck) dom.showcaseDeck.classList.add('quiz-solving-compact');
        if (dom.quizDrawSameInkBtn) dom.quizDrawSameInkBtn.classList.remove('pulse-highlight');
        if (dom.quizReplyCopyBtn) dom.quizReplyCopyBtn.classList.add('hidden');
      } else {
        applyPlaqueTextWithFit(formatPlaqueText(cleanTitle));
        // Hide top prompt badge in Showcase so the plaque alone commands the artwork (zero 3-layer title repetition)
        dom.promptBadge.classList.add('hidden');
        if (dom.showcaseDeck) dom.showcaseDeck.classList.remove('quiz-solving-compact');
        if (!state.quizHiddenMode) {
          dom.quizGuessPanel.classList.remove('visible', 'is-solved');
        } else {
          dom.quizGuessPanel.classList.add('visible', 'is-solved');
        }
        if (dom.quizDrawSameInkBtn && state.quizHiddenMode) {
          dom.quizDrawSameInkBtn.classList.add('pulse-highlight');
        }
        if (dom.quizReplyCopyBtn) {
          dom.quizReplyCopyBtn.classList.toggle('hidden', !(state.quizHiddenMode && state.quizSolved));
        }
      }
      updateShowcaseMitateMeta();
      canvasCtrl.scheduleFitCanvas();
    }

    function proceedToShowcase(rawTitle, asQuizHidden = false, skipGallerySave = false) {
      stopTitleLiveDemo();
      stopChallengeTimer();
      cancelScheduledDraftSave();
      dom.revelationModal.classList.remove('open');
      clearDraftFromStorage();

      const lockToChallengeWord = !skipGallerySave && state.mode === 'challenge' && state.phase === 'drawing';
      const cleanTitle = lockToChallengeWord
        ? state.challengeWord
        : ((rawTitle || '').trim() || (state.mode === 'challenge' ? state.challengeWord : '龍'));
      state.artworkTitle = cleanTitle;
      state.quizHiddenMode = asQuizHidden;
      state.quizSolved = !asQuizHidden;
      state.quizHintCount = 0;
      state.quizAuthorHintShown = false;
      state.quizCurrentStroke = 0;
      state.quizTotalStrokes = state.strokes.length;
      state.quizSolvedAtStroke = 0;
      state.quizSolvedByReveal = false;
      state.quizTimelapsePaused = false;
      state.quizTimelapseFinished = false;

      dom.timerChip.style.display = 'none';
      if (dom.passChallengeBtn) dom.passChallengeBtn.style.display = 'none';

      setDeckPhase('showcase');
      updatePlaqueAndHeaderForQuizState();
      updateQuizProgressUI();

      if (!asQuizHidden && !skipGallerySave && state.strokes.length > 0) {
        state.lastSavedGalleryId = null;
        canvasCtrl.redrawAllStrokes(false);
        modalsCtrl.saveCurrentArtworkToGallery(null);
      }

      playTimelapseAnimation();
    }

    function restoreArtworkFromGalleryEntry(entry) {
      if (state.isRecordingVideo) return;
      if (!entry || !entry.payload) return;
      stopTitleLiveDemo();
      cancelTimelapse();
      stopChallengeTimer();
      cancelScheduledDraftSave();
      const decoded = decodeQuizPayload(entry.payload);
      if (!decoded) return;

      state.seed = entry.seed;
      state.lastSavedGalleryId = entry.id || null;
      state.splatOpts = normalizeSplatOpts(decoded.splatOpts || entry.splatOpts);
      state.quizAuthorHint = decoded.quizAuthorHint || '';
      dom.seedLabel.textContent = `#${state.seed}`;
      state.mode = entry.mode || 'free';
      syncModeSelectionUI();
      state.pinkSplashed = Boolean(decoded.pink);
      syncPinkSplashUI();
      canvasCtrl.setCanvasRotation(decoded.rotation || entry.rotation || 0, false);
      state.strokes = decoded.strokes || [];
      state.redoStack = [];
      brushEngine.redrawAllStrokes(state.strokes, true);
      canvasCtrl.updateUndoRedoButtons();

      const resolvedStampText = decoded.stampText || entry.stampText || '';
      applyArtworkSignatureState({
        signatureMode: entry.signatureMode || (resolvedStampText ? 'stamp' : 'none'),
        stampText: resolvedStampText,
        stampStyle: decoded.stampStyle || entry.stampStyle || 'shubun',
        signaturePos: decoded.signaturePos || entry.signaturePos || state.signaturePos
      });

      dom.idleWatermark.classList.add('hidden');
      splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, true, state.splatOpts);
      proceedToShowcase(decoded.title || entry.title || '龍', false, true);
      showToast(`マイ画廊から『${decoded.title || entry.title}』を復元しました`);
    }

    function openSampleArtworkShowcase(sample) {
      if (state.isRecordingVideo || !sample) return;
      stopTitleLiveDemo();
      cancelTimelapse();
      stopChallengeTimer();
      cancelScheduledDraftSave();
      state.lastSavedGalleryId = null;
      state.seed = sample.seed;
      state.splatOpts = normalizeSplatOpts(sample.splatOpts);
      state.quizAuthorHint = sample.quizAuthorHint || '';
      dom.seedLabel.textContent = `#${state.seed}`;
      state.mode = 'free';
      syncModeSelectionUI();
      state.pinkSplashed = Boolean(sample.pinkSplashed);
      syncPinkSplashUI();
      canvasCtrl.setCanvasRotation(sample.rotation || 0, false);
      state.strokes = (sample.strokes || []).map((st) => ({
        tool: st.tool,
        size: st.size,
        points: (st.points || []).map((p) => ({ x: p.x, y: p.y, w: p.w })),
        whiteBefore: 100,
        whiteAfter: 100
      }));
      state.redoStack = [];
      brushEngine.redrawAllStrokes(state.strokes, true);
      canvasCtrl.updateUndoRedoButtons();

      applyArtworkSignatureState({
        signatureMode: sample.stampText ? 'stamp' : 'none',
        stampText: sample.stampText || '',
        stampStyle: sample.stampStyle || 'shubun',
        signaturePos: sample.signaturePos || 'right'
      });

      dom.idleWatermark.classList.add('hidden');
      splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, true, state.splatOpts);
      proceedToShowcase(sample.title, false, true);
      showToast(`作例『${sample.title}』を再生します`);
    }

    function drawOnSampleInk(sample) {
      if (state.isRecordingVideo || !sample) return;
      stopTitleLiveDemo();
      state.mode = 'free';
      syncModeSelectionUI();
      canvasCtrl.setCanvasRotation(sample.rotation || 0, false);
      triggerSlamSplatter(sample.seed, true, null, normalizeSplatOpts(sample.splatOpts));
      showToast(`お手本と同じ墨 #${sample.seed} です。あなたなりの見立てを描いてみましょう`);
    }

    function triggerSlamSplatter(customSeed, isRestoringHistory = false, restoredEntry = null, customSplatOpts = null) {
      if (state.isRecordingVideo) return;
      stopTitleLiveDemo();
      state.lastSavedGalleryId = null;
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      dom.toastMsg.classList.remove('show');
      cancelTimelapse();
      stopChallengeTimer();
      cancelScheduledDraftSave();
      clearDraftFromStorage();

      if (!isRestoringHistory && state.seed > 0 && state.phase === 'drawing') {
        state.seedHistory.push({
          seed: state.seed,
          splatOpts: normalizeSplatOpts(state.splatOpts),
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

      state.seed = customSeed || (state.mode === 'daily' ? getDailyInkInfo().seed : generateRandomSeed());
      state.splatOpts = normalizeSplatOpts(
        customSplatOpts || (restoredEntry && restoredEntry.splatOpts) || (state.mode === 'daily' ? { power: 1, dir: 0 } : { power: 1, dir: 0 })
      );
      state.quizAuthorHint = '';
      state.quizAuthorHintShown = false;
      dom.seedLabel.textContent = `#${state.seed}`;
      state.quizHiddenMode = false;
      state.quizSolved = false;
      state.quizHintCount = 0;
      state.pinkSplashed = restoredEntry ? Boolean(restoredEntry.pinkSplashed) : false;
      syncPinkSplashUI();
      modalsCtrl.initSignatureUI();

      if (!isRestoringHistory) {
        selectBrushTool('sumi');
        canvasCtrl.setCanvasRotation(0, false);
      }

      try {
        const url = new URL(window.location.href);
        url.searchParams.set('ink', String(state.seed));
        const spCode = formatSplatOptsParam(state.splatOpts);
        if (spCode) url.searchParams.set('sp', spCode);
        else url.searchParams.delete('sp');
        url.searchParams.delete('art');
        url.searchParams.delete('q');
        url.searchParams.delete('autostart');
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
      canvasCtrl.updateUndoRedoButtons();
      canvasCtrl.updateWhiteCylinderUI();

      if (state.mode === 'challenge') {
        if (restoredEntry && restoredEntry.challengeWord) {
          state.challengeWord = restoredEntry.challengeWord;
        } else {
          const rand = createSeededRandom(state.seed + 77);
          state.challengeWord = CHALLENGE_WORDS[Math.floor(rand() * CHALLENGE_WORDS.length)];
        }
        dom.promptLabel.textContent = 'お題';
        dom.promptWord.textContent = `「${state.challengeWord}」に見立てろ`;
        dom.promptBadge.classList.remove('hidden');
        const initialTimer = restoredEntry && typeof restoredEntry.timerRemaining === 'number'
          ? restoredEntry.timerRemaining
          : CHALLENGE_TIME_SEC;
        startChallengeTimer(initialTimer);
      } else if (state.mode === 'daily') {
        const dailyInfo = getDailyInkInfo();
        dom.timerChip.style.display = 'none';
        if (dom.passChallengeBtn) dom.passChallengeBtn.style.display = 'none';
        dom.promptLabel.textContent = '今日の一墨';
        dom.promptWord.textContent = `${dailyInfo.displayDate} の共通の墨（#${dailyInfo.seed}）`;
        dom.promptBadge.classList.remove('hidden');
      } else {
        dom.timerChip.style.display = 'none';
        if (dom.passChallengeBtn) dom.passChallengeBtn.style.display = 'none';
        dom.promptBadge.classList.add('hidden');
      }

      dom.idleWatermark.classList.add('hidden');
      if (dom.idleSeedNotice) dom.idleSeedNotice.classList.add('hidden');
      const slamPower = Math.max(0, Math.min(2, state.splatOpts.power || 0));
      dom.canvasHousing.classList.remove('shake', 'shake-p0', 'shake-p1', 'shake-p2', 'charging', 'charge-tier-1', 'charge-tier-2');
      void dom.canvasHousing.offsetWidth;
      dom.canvasHousing.classList.add('shake', `shake-p${slamPower}`);

      if (dom.slamImpactFlash) {
        dom.slamImpactFlash.classList.remove('flash-bang', 'flash-fierce');
        void dom.slamImpactFlash.offsetWidth;
        dom.slamImpactFlash.classList.add('flash-bang');
        if (slamPower >= 2) dom.slamImpactFlash.classList.add('flash-fierce');
      }

      soundEngine.playSlamSound(false, state.splatOpts.power);
      setDeckPhase('drawing');
      splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, Boolean(restoredEntry), state.splatOpts);

      if (state.strokes.length > 0 || (state.mode === 'challenge' && state.timerRemaining < CHALLENGE_TIME_SEC)) {
        scheduleDraftSave(true);
      }
    }

    // ==================== Brush Tool, Title Return & Mode Switching ====================
    function selectBrushTool(newTool) {
      state.tool = newTool;
      if (dom.touchBrushCursor) dom.touchBrushCursor.dataset.tool = newTool;
      dom.toolSumiBtn.classList.toggle('active', newTool === 'sumi');
      dom.toolUsuzumiBtn.classList.toggle('active', newTool === 'usuzumi');
      if (dom.toolShuBtn) dom.toolShuBtn.classList.toggle('active', newTool === 'shu');
      dom.toolGoldBtn.classList.toggle('active', newTool === 'gold');
      dom.toolWhiteBtn.classList.toggle('active', newTool === 'white');
      dom.toolEraserBtn.classList.toggle('active', newTool === 'eraser');

      if (state.zoomActive && state.zoomDragMode) {
        state.zoomDragMode = false;
        dom.zoomPanDragBtn.classList.remove('active');
        dom.drawCanvas.classList.remove('pan-cursor');
      }

      if (newTool === 'white' && !state.shownToolMicroHints.white) {
        state.shownToolMicroHints.white = true;
        showToast('白修正：和紙そのままの色で元の墨を自然に削れます', 2400);
      } else if (newTool === 'eraser' && !state.shownToolMicroHints.eraser) {
        state.shownToolMicroHints.eraser = true;
        showToast('線消し：後から描いた線だけを消せます', 2200);
      }
      if (canvasCtrl && typeof canvasCtrl.refreshBrushCursor === 'function') {
        canvasCtrl.refreshBrushCursor();
      }
    }

    function selectBrushSize(newSize) {
      const sizeVal = Number(newSize) || 13;
      state.brushSize = sizeVal;
      dom.sizeBtns.forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.size) === sizeVal);
      });
      if (canvasCtrl && typeof canvasCtrl.refreshBrushCursor === 'function') {
        canvasCtrl.refreshBrushCursor();
      }
    }

    function clearGameUrlParams() {
      try {
        const url = new URL(window.location.href);
        ['ink', 'sp', 'r', 'art', 'q', 'mode', 'autostart'].forEach((k) => url.searchParams.delete(k));
        window.history.replaceState({}, '', url.toString());
      } catch (_) {}
    }

    function returnToTitleScreen() {
      if (state.isRecordingVideo || state.phase === 'idle') return;
      const goTitle = () => {
        modalsCtrl.closeAllModals();
        canvasCtrl.clearSlamChargeState();
        splatEngine.cancelAnimation();
        cancelTimelapse();
        stopChallengeTimer();
        cancelScheduledDraftSave();
        clearDraftFromStorage();
        state.lastSavedGalleryId = null;
        state.strokes = [];
        state.redoStack = [];
        state.seedHistory = [];
        state.pinkSplashed = false;
        state.whiteRemaining = 100;
        state.artworkTitle = '';
        state.quizAuthorHint = '';
        state.quizAuthorHintShown = false;
        state.quizHiddenMode = false;
        state.quizSolved = false;
        state.quizHintCount = 0;
        state.hasSharedUrlSeed = false;
        dom.artworkTitleInput.value = '';
        if (dom.quizAuthorHintInput) dom.quizAuthorHintInput.value = '';
        dom.quizGuessInput.value = '';
        selectBrushTool('sumi');
        syncPinkSplashUI();
        modalsCtrl.initSignatureUI();
        brushEngine.clearAll();
        canvasCtrl.setCanvasRotation(0, false);
        clearGameUrlParams();
        canvasCtrl.updateWhiteCylinderUI();
        canvasCtrl.updateUndoRedoButtons();
        dom.promptBadge.classList.add('hidden');
        if (dom.idleSeedNotice) dom.idleSeedNotice.classList.add('hidden');
        dom.idleWatermark.classList.remove('hidden');
        setDeckPhase('idle');
        const previewSeed = state.mode === 'daily' ? getDailyInkInfo().seed : generateRandomSeed();
        state.seed = previewSeed;
        dom.seedLabel.textContent = `#${previewSeed}`;
        startTitleLiveDemo();
      };

      if (state.phase === 'drawing' && state.strokes.length > 0) {
        modalsCtrl.requestConfirmIfDrawing(
          '現在描いている途中の線を破棄して、タイトル画面へ戻りますか？',
          goTitle
        );
      } else {
        goTitle();
      }
    }

    function switchGameMode(newMode) {
      if (state.isRecordingVideo) return;
      if (state.mode === newMode) return;
      modalsCtrl.requestConfirmIfDrawing(
        '現在描いている途中の線を切り替えて、モードを変更しますか？（※「仕掛け → 1つ前の墨に戻す」から復元できます）',
        () => {
          state.mode = newMode;
          state.hasSharedUrlSeed = false;
          syncModeSelectionUI();
          if (state.phase === 'drawing' || state.phase === 'showcase') {
            dom.artworkTitleInput.value = '';
            if (dom.quizAuthorHintInput) dom.quizAuthorHintInput.value = '';
            dom.quizGuessInput.value = '';
            const nextSeed = newMode === 'daily' ? getDailyInkInfo().seed : generateRandomSeed();
            triggerSlamSplatter(nextSeed);
          } else if (state.phase === 'idle') {
            if (dom.idleSeedNotice) dom.idleSeedNotice.classList.add('hidden');
            const previewSeed = newMode === 'daily' ? getDailyInkInfo().seed : generateRandomSeed();
            state.seed = previewSeed;
            dom.seedLabel.textContent = `#${previewSeed}`;
            startTitleLiveDemo();
          }
        }
      );
    }

    // ==================== Event Bindings ====================
    dom.modeFreeBtn.addEventListener('click', () => switchGameMode('free'));
    if (dom.modeDailyBtn) dom.modeDailyBtn.addEventListener('click', () => switchGameMode('daily'));
    dom.modeChallengeBtn.addEventListener('click', () => switchGameMode('challenge'));

    dom.idleModeCards.forEach((card) => {
      card.addEventListener('pointerdown', (evt) => evt.stopPropagation());
      card.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const modeVal = card.dataset.selectmode;
        const targetMode = modeVal === 'challenge' ? 'challenge' : (modeVal === 'daily' ? 'daily' : 'free');
        switchGameMode(targetMode);
      });
    });

    if (dom.extraToolsBtn && dom.extraToolsPopover) {
      dom.extraToolsBtn.addEventListener('click', (evt) => {
        evt.stopPropagation();
        const willOpen = dom.extraToolsPopover.classList.contains('hidden');
        dom.extraToolsPopover.classList.toggle('hidden', !willOpen);
        dom.extraToolsBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        dom.extraToolsBtn.classList.toggle('active-toggle', willOpen);
      });
      window.addEventListener('pointerdown', (evt) => {
        if (dom.extraToolsPopover.classList.contains('hidden')) return;
        if (dom.extraMenuAnchor && dom.extraMenuAnchor.contains(evt.target)) return;
        closeExtraToolsPopover();
      });
    }

    if (dom.passChallengeBtn) {
      dom.passChallengeBtn.addEventListener('click', () => {
        if (state.phase !== 'drawing' || state.mode !== 'challenge') return;
        if (state.timerRemaining <= CHALLENGE_PASS_PENALTY_SEC) {
          showToast(`残り${CHALLENGE_PASS_PENALTY_SEC}秒以下のためパスできません`);
          return;
        }
        state.timerRemaining = Math.max(1, state.timerRemaining - CHALLENGE_PASS_PENALTY_SEC);
        updateTimerChipUI();
        state.challengeWord = pickDifferentChallengeWord(state.challengeWord);
        dom.promptWord.textContent = `「${state.challengeWord}」に見立てろ`;
        scheduleDraftSave(true);
        showToast(`残り時間 -${CHALLENGE_PASS_PENALTY_SEC}秒：新しいお題は「${state.challengeWord}」です`);
      });
    }

    dom.soundToggleBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
    dom.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      dom.soundToggleBtn.setAttribute('aria-pressed', state.soundEnabled ? 'true' : 'false');
      if (dom.soundIconUse) {
        dom.soundIconUse.setAttribute('href', state.soundEnabled ? '#icon-volume-on' : '#icon-volume-off');
      }
      if (!state.soundEnabled) {
        soundEngine.stopBrushNodesImmediate();
        soundEngine.stopPathetiqueBgm();
      }
      showToast(state.soundEnabled ? 'サウンド ON（運筆音・BGM）' : 'サウンド OFF');
    });

    if (dom.backToTitleBtn) {
      dom.backToTitleBtn.addEventListener('click', returnToTitleScreen);
    }
    dom.toolSumiBtn.addEventListener('click', () => selectBrushTool('sumi'));
    dom.toolUsuzumiBtn.addEventListener('click', () => selectBrushTool('usuzumi'));
    if (dom.toolShuBtn) dom.toolShuBtn.addEventListener('click', () => selectBrushTool('shu'));
    dom.toolGoldBtn.addEventListener('click', () => selectBrushTool('gold'));
    dom.toolWhiteBtn.addEventListener('click', () => selectBrushTool('white'));
    dom.toolEraserBtn.addEventListener('click', () => selectBrushTool('eraser'));

    dom.sizeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectBrushSize(Number(btn.dataset.size) || 13);
      });
    });

    dom.rotateCanvasBtn.addEventListener('click', canvasCtrl.rotateCanvasBy90);

    dom.pinkSplashBtn.addEventListener('click', () => {
      if (state.phase !== 'drawing') return;
      state.pinkSplashed = !state.pinkSplashed;
      syncPinkSplashUI();
      closeExtraToolsPopover();

      if (state.pinkSplashed) {
        dom.canvasHousing.classList.remove('shake', 'shake-p0', 'shake-p1', 'shake-p2');
        void dom.canvasHousing.offsetWidth;
        dom.canvasHousing.classList.add('shake');
        soundEngine.playSlamSound(true, state.splatOpts.power);
        splatEngine.animateSumiSplatter(state.seed, true, false, state.splatOpts);
        showToast('既存の黒墨の上に、鮮やかな紅しぶきを重ねました');
      } else {
        splatEngine.animateSumiSplatter(state.seed, false, true, state.splatOpts);
        showToast('墨一色に戻しました');
      }
      scheduleDraftSave();
    });

    if (dom.inspirationHintBtn) {
      dom.inspirationHintBtn.addEventListener('click', () => {
        closeExtraToolsPopover();
        const tips = MITATE_INSPIRATION_TIPS || [];
        if (tips.length === 0) return;
        const tip = tips[state.inspirationTipIndex % tips.length];
        state.inspirationTipIndex++;
        showToast(`発想ヒント：${tip}`, 4200);
      });
    }

    dom.prevInkBtn.addEventListener('click', () => {
      closeExtraToolsPopover();
      if (state.seedHistory.length === 0) return;
      modalsCtrl.requestConfirmIfDrawing(
        '現在描いている線を破棄して、1つ前の墨（と当時の線）に戻しますか？',
        () => {
          const prev = state.seedHistory.pop();
          if (prev.mode) {
            state.mode = prev.mode;
            syncModeSelectionUI();
          }
          canvasCtrl.setCanvasRotation(prev.rotation || 0, false);
          triggerSlamSplatter(prev.seed, true, prev, prev.splatOpts);
          showToast(`1つ前の墨 #${prev.seed} に戻しました`);
        }
      );
    });

    if (dom.clearStrokesBtn) {
      dom.clearStrokesBtn.addEventListener('click', () => {
        closeExtraToolsPopover();
        if (state.phase !== 'drawing' || state.strokes.length === 0) return;
        modalsCtrl.requestConfirmIfDrawing(
          'この墨は残したまま、自分が描いた線だけをすべて消して描き直しますか？',
          () => {
            setComparingOriginal(false, true);
            canvasCtrl.clearAllDrawnStrokes();
            selectBrushTool('sumi');
            showToast('同じ墨のまま線をすべて消しました');
          }
        );
      });
    }

    function bindCompareHoldButton(btn) {
      let downAt = 0;
      let wasLockedOnDown = false;
      let activeDown = false;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeDown = true;
        downAt = performance.now();
        wasLockedOnDown = state.isCompareLocked;
        setComparingOriginal(true);
      });
      btn.addEventListener('pointerup', () => {
        if (!activeDown) return;
        activeDown = false;
        const nextLocked = evaluateComparePointerRelease(performance.now() - downAt, wasLockedOnDown);
        state.isCompareLocked = nextLocked;
        setComparingOriginal(nextLocked);
      });
      const handleAbort = () => {
        if (!activeDown) return;
        activeDown = false;
        setComparingOriginal(state.isCompareLocked);
      };
      btn.addEventListener('pointerleave', handleAbort);
      btn.addEventListener('pointercancel', handleAbort);
    }
    bindCompareHoldButton(dom.compareDrawBtn);
    bindCompareHoldButton(dom.compareShowcaseBtn);

    dom.resplatBtn.addEventListener('click', () => {
      modalsCtrl.requestConfirmIfDrawing(
        '現在描いている途中の線を切り替えて、別の新しい墨を飛ばしますか？（※「仕掛け → 1つ前の墨に戻す」から復元できます）',
        () => {
          if (state.mode === 'daily') {
            state.mode = 'free';
            syncModeSelectionUI();
            showToast('自由見立てに切り替えて新しい墨を飛ばしました');
          }
          triggerSlamSplatter(generateRandomSeed());
        }
      );
    });

    // Quiz Answer Actions (Early-Buzz "何画目でわかった？", partial keyword matching, author hint & result reply copy)
    function completeQuizRevealVisuals(playCelebrationAudio = true) {
      cancelTimelapse();
      state.quizTimelapseFinished = true;
      canvasCtrl.redrawAllStrokes(false);
      dom.framePlaque.classList.remove('plaque-dimmed');
      void dom.framePlaque.offsetWidth;
      dom.framePlaque.classList.add('plaque-reveal-pop');
      updatePlaqueAndHeaderForQuizState();
      updateQuizProgressUI();
      finishShowcaseVisuals(playCelebrationAudio);
    }

    function checkQuizGuess() {
      if (state.quizSolved) return;
      const guess = (dom.quizGuessInput.value || '').trim();
      if (!guess) return;

      const res = evaluateQuizGuess(guess, state.artworkTitle);
      if (res.matched) {
        const totalStrokes = Math.max(1, state.quizTotalStrokes || state.strokes.length || 1);
        const solvedAt = state.quizTimelapseFinished
          ? totalStrokes
          : Math.max(1, Math.min(totalStrokes, state.quizCurrentStroke || 1));
        state.quizSolved = true;
        state.quizSolvedAtStroke = solvedAt;
        state.quizSolvedByReveal = false;

        const rank = computeQuizBuzzRank(solvedAt, totalStrokes);
        dom.quizStatusText.textContent = `${rank.badge}：『${state.artworkTitle}』`;
        completeQuizRevealVisuals(true);
        soundEngine.playGoldShimmerSound();
        showToast(`${rank.shortLabel} 作者が見たのは『${state.artworkTitle}』でした`, 3400);
      } else if (res.kind === 'partial_close') {
        showToast(`おしい！「${res.matchedKeyword}」は入っています！もう少し具体的に当ててみて`, 3200);
      } else {
        showToast(`惜しい！「${guess}」ではありません（「続きを見る」や「ヒント」も使えます）`);
      }
    }

    if (dom.quizPlayPauseBtn) {
      dom.quizPlayPauseBtn.addEventListener('click', () => {
        if (!state.quizHiddenMode || state.quizSolved) return;
        if (state.quizTimelapseFinished || !activeTimelapseCtrl) {
          playTimelapseAnimation();
          return;
        }
        if (activeTimelapseCtrl.isPaused()) {
          activeTimelapseCtrl.resume();
        } else {
          activeTimelapseCtrl.pause();
        }
      });
    }

    // Auto-pause quiz timelapse fairly the instant the player focuses or types into the answer box
    function autoPauseQuizWhileTyping() {
      if (
        state.quizHiddenMode &&
        !state.quizSolved &&
        !state.quizTimelapseFinished &&
        activeTimelapseCtrl &&
        activeTimelapseCtrl.isQuizPaced &&
        !activeTimelapseCtrl.isPaused()
      ) {
        activeTimelapseCtrl.pause();
      }
    }
    dom.quizGuessInput.addEventListener('focus', autoPauseQuizWhileTyping);
    dom.quizGuessInput.addEventListener('input', autoPauseQuizWhileTyping);

    dom.quizSubmitBtn.addEventListener('click', checkQuizGuess);
    dom.quizGuessInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        checkQuizGuess();
      }
    });

    dom.quizHintBtn.addEventListener('click', () => {
      if (state.quizSolved) return;
      if (state.quizAuthorHint && !state.quizAuthorHintShown) {
        state.quizAuthorHintShown = true;
        updatePlaqueAndHeaderForQuizState();
        showToast(`作者のヒント：「${state.quizAuthorHint}」`, 3600);
        return;
      }
      const len = Array.from(state.artworkTitle || '').length;
      if (state.quizHintCount < len - 1) {
        state.quizHintCount++;
        updatePlaqueAndHeaderForQuizState();
        showToast(`ヒントを開けました：${getQuizMaskedDisplay()}`);
      } else {
        showToast('これ以上開けると全ての文字が見えてしまいます');
      }
    });

    dom.quizRevealBtn.addEventListener('click', () => {
      if (state.quizSolved) return;
      state.quizSolved = true;
      state.quizSolvedByReveal = true;
      state.quizSolvedAtStroke = 0;
      dom.quizStatusText.textContent = `答え：『${state.artworkTitle}』`;
      completeQuizRevealVisuals(false);
    });

    if (dom.quizReplyCopyBtn) {
      dom.quizReplyCopyBtn.addEventListener('click', () => {
        const total = Math.max(1, state.quizTotalStrokes || state.strokes.length || 1);
        const hintSuffix = state.quizHintCount > 0 ? `（ヒント${state.quizHintCount}回）` : '（ノーヒント！）';
        const strokeSummary = state.quizSolvedByReveal
          ? `『${state.artworkTitle}』答えを見ました！なるほど！`
          : `【${computeQuizBuzzRank(state.quizSolvedAtStroke || total, total).shortLabel}】『${state.artworkTitle}』見えた！${hintSuffix}`;
        const replyText = `${strokeSummary}\n同じ墨（#${state.seed}）で私も描き返します！ #墨見立`;
        copyTextToClipboard(replyText, '回答結果をコピーしました（LINEやSNSに返信できます）');
      });
    }

    if (dom.quizDrawSameInkBtn) {
      dom.quizDrawSameInkBtn.addEventListener('click', () => {
        const sameSeed = state.seed;
        const sameRot = state.rotation;
        const sameOpts = normalizeSplatOpts(state.splatOpts);
        dom.artworkTitleInput.value = '';
        dom.quizGuessInput.value = '';
        state.mode = 'free';
        syncModeSelectionUI();
        canvasCtrl.setCanvasRotation(sameRot, false);
        triggerSlamSplatter(sameSeed, true, null, sameOpts);
        showToast(`墨ID #${sameSeed}（${sameRot}°）であなたの見立てを描いてください`);
      });
    }

    dom.replayTimelapseBtn.addEventListener('click', () => {
      if (state.isRecordingVideo) return;
      playTimelapseAnimation();
    });
    dom.saveImageBtn.addEventListener('click', () => exporter.exportFramedImage());
    dom.saveCompareImageBtn.addEventListener('click', () => exporter.exportCompareImage());
    dom.saveVideoBtn.addEventListener('click', () => {
      if (dom.saveActionModal) dom.saveActionModal.classList.remove('open');
      exporter.exportTimelapseVideo();
    });
    if (dom.shareSnsBtn) {
      dom.shareSnsBtn.addEventListener('click', () => {
        if (dom.shareActionModal) dom.shareActionModal.classList.remove('open');
        exporter.shareToSns();
      });
    }
    dom.seedShareBtn.addEventListener('click', () => {
      closeExtraToolsPopover();
      copyTextToClipboard(buildSameInkShareUrl(), `墨ID #${state.seed}（${state.rotation}°）の同じ墨URLをコピーしました`);
    });
    dom.shareSameInkBtn.addEventListener('click', () => {
      if (dom.shareActionModal) dom.shareActionModal.classList.remove('open');
      copyTextToClipboard(buildSameInkShareUrl(), `墨ID #${state.seed}（${state.rotation}°）の同じ墨URLをコピーしました`);
    });
    dom.shareQuizUrlBtn.addEventListener('click', async () => {
      if (dom.quizAuthorHintInput) {
        state.quizAuthorHint = (dom.quizAuthorHintInput.value || '').trim().slice(0, 18);
      }
      if (dom.shareActionModal) dom.shareActionModal.classList.remove('open');
      const compactUrl = await buildQuizShareUrlAsync();
      copyTextToClipboard(compactUrl, '「何が見えた？」クイズ出題URLをコピーしました');
    });

    dom.nextGameBtn.addEventListener('click', () => {
      if (state.isRecordingVideo) return;
      dom.artworkTitleInput.value = '';
      dom.quizGuessInput.value = '';
      if (state.mode === 'daily') {
        state.mode = 'free';
        syncModeSelectionUI();
      }
      triggerSlamSplatter(generateRandomSeed());
    });

    // Global Keyboard Shortcuts (including Enter/Space title start)
    window.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape' && dom.extraToolsPopover && !dom.extraToolsPopover.classList.contains('hidden')) {
        closeExtraToolsPopover();
        return;
      }
      if (modalsCtrl.hasAnyModalOpen()) {
        if (evt.key === 'Escape') modalsCtrl.closeAllModals();
        return;
      }
      const activeEl = document.activeElement;
      const activeTag = activeEl && activeEl.tagName;
      if (
        activeEl === dom.quizGuessInput ||
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        (activeEl && activeEl.isContentEditable)
      ) {
        return;
      }

      if (state.phase === 'idle' && (evt.key === 'Enter' || evt.code === 'Space')) {
        if (activeEl && activeTag === 'BUTTON' && activeEl !== dom.slamBtn) {
          return;
        }
        evt.preventDefault();
        const nextSeed = state.hasSharedUrlSeed
          ? state.seed
          : (state.mode === 'daily' ? getDailyInkInfo().seed : generateRandomSeed());
        state.hasSharedUrlSeed = false;
        triggerSlamSplatter(nextSeed, false, null, { power: 1, dir: 0 });
        return;
      }

      if (evt.code === 'Space' && (state.phase === 'drawing' || state.phase === 'showcase') && !evt.repeat) {
        evt.preventDefault();
        setComparingOriginal(true);
        return;
      }

      if (state.phase !== 'drawing') return;

      if (!evt.ctrlKey && !evt.metaKey && !evt.altKey) {
        if (evt.key.toLowerCase() === 'r') {
          evt.preventDefault();
          canvasCtrl.rotateCanvasBy90();
          return;
        }
        const shortcut = resolveDrawingKeyboardShortcut(evt.key, evt.code, state.brushSize);
        if (shortcut) {
          evt.preventDefault();
          if (shortcut.type === 'tool') {
            selectBrushTool(shortcut.tool);
          } else if (shortcut.type === 'size') {
            selectBrushSize(shortcut.size);
          } else if (shortcut.type === 'resetZoom' && state.zoomActive) {
            state.zoomActive = false;
            state.zoomScale = 1.0;
            canvasCtrl.applyZoomTransform();
            showToast('等倍表示に戻しました', 1000);
          }
          return;
        }
      }

      const isMod = evt.ctrlKey || evt.metaKey;
      if (!isMod) return;

      if (evt.key.toLowerCase() === 'z' && !evt.shiftKey) {
        evt.preventDefault();
        canvasCtrl.performUndo();
      } else if (evt.key.toLowerCase() === 'y' || (evt.key.toLowerCase() === 'z' && evt.shiftKey)) {
        evt.preventDefault();
        canvasCtrl.performRedo();
      }
    });

    window.addEventListener('keyup', (evt) => {
      if (evt.code === 'Space') setComparingOriginal(false, true);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (state.phase === 'drawing') scheduleDraftSave(true);
        soundEngine.stopBrushNodesImmediate();
        soundEngine.stopPathetiqueBgm();
      }
    });

    // ==================== Bootstrap & URL / Draft Hydration ====================
    document.body.dataset.state = 'title';
    splatEngine.initWashiBaseAndPattern();
    splatEngine.drawWashiBackground(splatCtx);
    modalsCtrl.initSignatureUI();
    canvasCtrl.fitCanvasToAvailableArena();
    modalsCtrl.refreshSignaturePreviewsAndOverlay();
    modalsCtrl.updateGalleryCountBadge();
    syncModeSelectionUI();

    try {
      const params = new URLSearchParams(window.location.search);
      const inkParam = sanitizeSeedParam ? sanitizeSeedParam(params.get('ink')) : Number(params.get('ink'));
      const spParam = params.get('sp');
      const rotParam = Number(params.get('r'));
      const artParam = params.get('art');
      const isQuiz = params.get('q') === '1';
      const modeParam = params.get('mode');
      const autoStart = params.get('autostart') === '1';

      if (modeParam === 'daily' || modeParam === 'challenge' || modeParam === 'free') {
        state.mode = modeParam;
        syncModeSelectionUI();
      }

      if (spParam) {
        state.splatOpts = parseSplatOptsParam(spParam);
      }

      if (inkParam && Number.isFinite(inkParam) && inkParam > 0 && inkParam <= 999999) {
        state.seed = Math.floor(inkParam);
        state.hasSharedUrlSeed = true;
        dom.seedLabel.textContent = `#${state.seed}`;

        if ([90, 180, 270].includes(rotParam)) {
          canvasCtrl.setCanvasRotation(rotParam, false);
        }

        if (artParam) {
          const recoverFromCorruptShareUrl = () => {
            state.hasSharedUrlSeed = false;
            clearGameUrlParams();
            showToast('共有URLの復元に失敗しました（URLが途中で切れている可能性があります）', 3600);
            startTitleLiveDemo();
          };

          const hydrateDecodedArt = (decoded) => {
            if (!decoded) {
              recoverFromCorruptShareUrl();
              return;
            }
            state.lastSavedGalleryId = null;
            state.pinkSplashed = decoded.pink;
            state.splatOpts = normalizeSplatOpts(spParam ? state.splatOpts : decoded.splatOpts);
            state.quizAuthorHint = decoded.quizAuthorHint || '';
            syncPinkSplashUI();
            canvasCtrl.setCanvasRotation(decoded.rotation || rotParam || 0, false);
            state.strokes = decoded.strokes;
            brushEngine.redrawAllStrokes(state.strokes, true);
            applyArtworkSignatureState({
              signatureMode: decoded.stampText ? 'stamp' : 'none',
              stampText: decoded.stampText || '',
              stampStyle: decoded.stampStyle || 'shubun',
              signaturePos: decoded.signaturePos || 'right'
            });
            dom.idleWatermark.classList.add('hidden');
            splatEngine.animateSumiSplatter(state.seed, state.pinkSplashed, true, state.splatOpts);
            proceedToShowcase(decoded.title, isQuiz, true);
            showToast(isQuiz ? '友達からの「何が見えた？」挑戦状が届きました' : '作品を復元しました');
          };

          if (artParam.startsWith('v3.') && typeof decodeQuizPayloadAnyAsync === 'function') {
            decodeQuizPayloadAnyAsync(artParam).then(hydrateDecodedArt).catch(recoverFromCorruptShareUrl);
            return;
          }
          const decoded = decodeQuizPayload(artParam);
          if (decoded) {
            hydrateDecodedArt(decoded);
            return;
          }
          recoverFromCorruptShareUrl();
          return;
        }

        const savedDraft = loadDraftFromStorage();
        if (savedDraft && savedDraft.seed === state.seed) {
          state.mode = savedDraft.mode || 'free';
          syncModeSelectionUI();
          canvasCtrl.setCanvasRotation(savedDraft.rotation || 0, false);
          triggerSlamSplatter(savedDraft.seed, true, savedDraft, savedDraft.splatOpts);
          showToast('描いていた途中の下書きを自動復元しました');
          return;
        }

        if (autoStart) {
          state.hasSharedUrlSeed = false;
          triggerSlamSplatter(state.seed, false, null, state.splatOpts);
          return;
        }

        if (dom.idleSeedNotice) {
          dom.idleSeedNotice.textContent = `挑戦状の墨 #${state.seed} セット完了`;
          dom.idleSeedNotice.classList.remove('hidden');
        }
        showToast(`挑戦状の墨ID #${state.seed} をセットしました（「バーンってやる」で開始）`);
      } else {
        const savedDraft = loadDraftFromStorage();
        if (savedDraft && !autoStart) {
          state.mode = savedDraft.mode || 'free';
          syncModeSelectionUI();
          canvasCtrl.setCanvasRotation(savedDraft.rotation || 0, false);
          triggerSlamSplatter(savedDraft.seed, true, savedDraft, savedDraft.splatOpts);
          showToast('描いていた途中の下書きを自動復元しました');
          return;
        }
        state.seed = state.mode === 'daily' ? getDailyInkInfo().seed : generateRandomSeed();
        state.hasSharedUrlSeed = false;
        dom.seedLabel.textContent = `#${state.seed}`;

        if (autoStart) {
          triggerSlamSplatter(state.seed, false, null, state.splatOpts);
        } else {
          // Clean Washi at t=0, live ink splatter demo activates at 2.0s (+ crimson splash at 4.0s)
          startTitleLiveDemo();
        }
      }
    } catch (_) {
      state.seed = generateRandomSeed();
      state.hasSharedUrlSeed = false;
      dom.seedLabel.textContent = `#${state.seed}`;
      startTitleLiveDemo();
    }
  }

  exports.initSumiMitateApp = initSumiMitateApp;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => {
      if (!window.__sumiMitateBooted) {
        window.__sumiMitateBooted = true;
        initSumiMitateApp();
      }
    };
    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
      boot();
    }
  }
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
