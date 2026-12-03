/**
 * 墨見立 SUMI-MITATE — Modals, Gallery (My Gallery + Minimal-Stroke Samples),
 * Signature/Seal Config, Revelation + Author Quiz Hint & Export Sheets Controller.
 */
(function (exports) {
  'use strict';

  const baseConfig = (!exports.CANVAS_SIZE && typeof require === 'function')
    ? require('./config.js')
    : exports;

  const CANVAS_SIZE = baseConfig.CANVAS_SIZE || 900;
  const loadGalleryFromStorage = baseConfig.loadGalleryFromStorage;
  const saveArtworkToGalleryWithStatus = baseConfig.saveArtworkToGalleryWithStatus;
  const deleteArtworkFromGallery = baseConfig.deleteArtworkFromGallery;
  const isSafeImageDataUrl = baseConfig.isSafeImageDataUrl;
  const evaluateMitateStyle = baseConfig.evaluateMitateStyle;

  function createModalsController(deps) {
    const {
      state,
      dom,
      exporter,
      samples,
      splatEngineClass,
      brushEngineClass,
      renderAuthenticSealToCanvas,
      renderCustomImageToCanvas,
      saveSignaturePrefsToStorage,
      loadSignaturePrefsFromStorage,
      finalizeCurrentStroke,
      showToast,
      onRestoreGalleryEntry,
      onOpenSampleShowcase,
      onDrawSampleInk,
      onConfirmReveal,
      onUpdateShowcaseStamp
    } = deps;

    const {
      splatCanvas,
      drawCanvas,
      revelationModal,
      revealPreviewImg,
      artworkTitleInput,
      quizAuthorHintInput,
      challengeLockNotice,
      cancelRevealBtn,
      confirmRevealBtn,
      openRevealBtn,
      editStampShowcaseBtn,

      signatureModal,
      closeSignatureModalBtn,
      confirmSignatureBtn,
      showcaseTitleInput,

      sigTabBtns,
      sigPosBtns,
      sigSealStyleBtns,
      sigBodyStamp,
      sigBodyImage,
      sigStampTextInput,
      sigImageFileInput,
      sigAutoKnockoutBtn,
      sigKnockoutLabel,
      sigPreviewCanvasStamp,
      sigPreviewCanvasImage,
      signatureOverlayBox,
      signatureOverlayCanvas,

      shareActionModal,
      openShareModalBtn,
      closeShareModalBtn,
      shareCustomSigNotice,

      saveActionModal,
      openSaveModalBtn,
      closeSaveModalBtn,
      savePreviewImg,
      saveViaShareBtn,
      saveKindTabBtns,

      helpGuideModal,
      openHelpBtn,
      closeHelpBtn,
      openSamplesFromHelpBtn,

      galleryModal,
      openGalleryBtn,
      closeGalleryBtn,
      galleryGrid,
      galleryCountBadge,
      galleryTabBtns,

      confirmActionModal,
      confirmModalMessage,
      confirmCancelBtn,
      confirmProceedBtn
    } = dom;

    let activeSaveKind = 'framed';
    let activeGalleryTab = 'mine';
    let pendingConfirmCallback = null;
    const sampleThumbCache = new Map();
    let sampleThumbRig = null;

    // ==================== Signature & Seal ====================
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

    // ==================== Confirmation Modal ====================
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

    // ==================== Gallery & Curated Minimal-Stroke Samples ====================
    function updateGalleryCountBadge(preloadedItems = null) {
      if (!galleryCountBadge) return;
      const items = Array.isArray(preloadedItems) ? preloadedItems : loadGalleryFromStorage();
      galleryCountBadge.textContent = String(items.length);
      galleryCountBadge.classList.toggle('empty', items.length === 0);
    }

    function getOrCreateSampleThumbRig() {
      if (sampleThumbRig) return sampleThumbRig;
      const size = 240;
      const splatC = document.createElement('canvas');
      splatC.width = CANVAS_SIZE;
      splatC.height = CANVAS_SIZE;
      const drawC = document.createElement('canvas');
      drawC.width = CANVAS_SIZE;
      drawC.height = CANVAS_SIZE;
      const fxC = document.createElement('canvas');
      fxC.width = CANVAS_SIZE;
      fxC.height = CANVAS_SIZE;
      const outC = document.createElement('canvas');
      outC.width = size;
      outC.height = size;

      const sCtx = splatC.getContext('2d');
      const dCtx = drawC.getContext('2d');
      const oCtx = outC.getContext('2d');
      const tempSplat = new splatEngineClass(sCtx, dCtx);
      tempSplat.initWashiBaseAndPattern();
      const tempBrush = new brushEngineClass(drawC, fxC, tempSplat);

      sampleThumbRig = { size, splatC, drawC, outC, oCtx, tempSplat, tempBrush };
      return sampleThumbRig;
    }

    function getOrBuildSampleThumbnail(sample) {
      if (sampleThumbCache.has(sample.id)) {
        return sampleThumbCache.get(sample.id);
      }
      try {
        const rig = getOrCreateSampleThumbRig();
        rig.tempSplat.animateSumiSplatter(sample.seed, Boolean(sample.pinkSplashed), true, sample.splatOpts);
        rig.tempBrush.clearAll();
        rig.tempBrush.redrawAllStrokes(sample.strokes || [], true);

        rig.oCtx.clearRect(0, 0, rig.size, rig.size);
        rig.oCtx.drawImage(rig.splatC, 0, 0, rig.size, rig.size);
        rig.oCtx.drawImage(rig.drawC, 0, 0, rig.size, rig.size);

        const dataUrl = rig.outC.toDataURL('image/jpeg', 0.84);
        sampleThumbCache.set(sample.id, dataUrl);
        return dataUrl;
      } catch (_) {
        return '';
      }
    }

    function setGalleryTab(tabName, preloadedItems = null) {
      activeGalleryTab = tabName === 'samples' ? 'samples' : 'mine';
      if (galleryTabBtns) {
        galleryTabBtns.forEach((btn) => {
          const isActive = btn.dataset.gallerytab === activeGalleryTab;
          btn.classList.toggle('active', isActive);
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
      }
      renderGalleryModalList(preloadedItems);
    }

    function renderGalleryModalList(preloadedItems = null) {
      if (!galleryGrid) return;
      const items = Array.isArray(preloadedItems) ? preloadedItems : loadGalleryFromStorage();
      updateGalleryCountBadge(items);
      galleryGrid.replaceChildren();

      if (activeGalleryTab === 'samples') {
        const intro = document.createElement('div');
        intro.className = 'gallery-sample-banner';
        intro.textContent = '偶然の墨しぶきから別物へ変身する作例集です。さらっと描いても、じっくり描き込んでも自由です。';
        galleryGrid.appendChild(intro);

        for (const sample of samples || []) {
          const card = document.createElement('div');
          card.className = 'gallery-card sample-card';

          const thumbWrap = document.createElement('div');
          thumbWrap.className = 'gallery-thumb-wrap';
          thumbWrap.title = 'タップしてタイムラプス鑑賞';
          const thumbUrl = getOrBuildSampleThumbnail(sample);
          if (thumbUrl && isSafeImageDataUrl(thumbUrl)) {
            const img = document.createElement('img');
            img.src = thumbUrl;
            img.alt = sample.title;
            thumbWrap.appendChild(img);
          }
          thumbWrap.addEventListener('click', () => {
            galleryModal.classList.remove('open');
            onOpenSampleShowcase(sample);
          });

          const titleEl = document.createElement('div');
          titleEl.className = 'gallery-card-title';
          titleEl.textContent = `『${sample.title}』`;

          const subEl = document.createElement('div');
          subEl.className = 'gallery-card-sub';
          subEl.textContent = sample.subtitle || `${(sample.strokes || []).length}画`;

          const actions = document.createElement('div');
          actions.className = 'gallery-card-actions';

          const watchBtn = document.createElement('button');
          watchBtn.type = 'button';
          watchBtn.className = 'gallery-card-btn primary';
          watchBtn.textContent = '再生する';
          watchBtn.addEventListener('click', () => {
            galleryModal.classList.remove('open');
            onOpenSampleShowcase(sample);
          });

          const drawBtn = document.createElement('button');
          drawBtn.type = 'button';
          drawBtn.className = 'gallery-card-btn';
          drawBtn.textContent = 'この墨で';
          drawBtn.addEventListener('click', () => {
            galleryModal.classList.remove('open');
            onDrawSampleInk(sample);
          });

          actions.appendChild(watchBtn);
          actions.appendChild(drawBtn);

          card.appendChild(thumbWrap);
          card.appendChild(titleEl);
          card.appendChild(subEl);
          card.appendChild(actions);
          galleryGrid.appendChild(card);
        }
        return;
      }

      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'gallery-empty-msg';
        empty.textContent = 'まだ完成した作品がありません。まずは「作例ギャラリー」を覗くか、「バーンってやる」から1作目を完成させてみましょう。';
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
        thumbWrap.addEventListener('click', () => {
          galleryModal.classList.remove('open');
          onRestoreGalleryEntry(item);
        });

        const titleEl = document.createElement('div');
        titleEl.className = 'gallery-card-title';
        titleEl.textContent = `『${item.title}』`;

        const metaEl = document.createElement('div');
        metaEl.className = 'gallery-card-meta';
        const strokeSummary = typeof item.strokeCount === 'number'
          ? `${item.strokeCount}画 · #${item.seed}`
          : `#${item.seed} (${item.rotation || 0}°)`;
        metaEl.textContent = strokeSummary;

        const actions = document.createElement('div');
        actions.className = 'gallery-card-actions';

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'gallery-card-btn primary';
        openBtn.textContent = '鑑賞・共有';
        openBtn.addEventListener('click', () => {
          galleryModal.classList.remove('open');
          onRestoreGalleryEntry(item);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'gallery-card-btn';
        delBtn.textContent = '削除';
        delBtn.addEventListener('click', () => {
          const remaining = deleteArtworkFromGallery(item.id);
          if (state.lastSavedGalleryId === item.id) {
            state.lastSavedGalleryId = null;
          }
          renderGalleryModalList(remaining);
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

    function openGalleryModal(initialTab = 'mine', preloadedItems = null) {
      setGalleryTab(initialTab, preloadedItems);
      galleryModal.classList.add('open');
    }

    // ==================== Revelation (Preview + Title) & Post-Framing Signature Modal ====================
    function buildRevealPreviewDataUrl() {
      try {
        if (!splatCanvas || !drawCanvas) return '';
        const size = 360;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        ctx.save();
        ctx.translate(size * 0.5, size * 0.5);
        ctx.rotate(((state.rotation || 0) * Math.PI) / 180);
        ctx.drawImage(splatCanvas, -size * 0.5, -size * 0.5, size, size);
        ctx.drawImage(drawCanvas, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
        return c.toDataURL('image/jpeg', 0.9);
      } catch (_) {
        return '';
      }
    }

    function openRevelationModal() {
      finalizeCurrentStroke();
      if (revealPreviewImg) {
        const previewUrl = buildRevealPreviewDataUrl();
        if (previewUrl) revealPreviewImg.src = previewUrl;
      }

      const isChallengeLocked = state.mode === 'challenge';
      if (isChallengeLocked) {
        artworkTitleInput.value = state.challengeWord;
        artworkTitleInput.readOnly = true;
        if (challengeLockNotice) challengeLockNotice.classList.remove('hidden');
      } else {
        artworkTitleInput.readOnly = false;
        if (challengeLockNotice) challengeLockNotice.classList.add('hidden');
      }

      revelationModal.classList.add('open');
      const isTouchRecent = performance.now() - state.lastTouchTime < 1200;
      if (!isTouchRecent && !isChallengeLocked) {
        setTimeout(() => artworkTitleInput.focus(), 80);
      }
    }

    function openSignatureModal() {
      if (state.isRecordingVideo) return;
      const isChallengeLocked = state.mode === 'challenge';
      if (showcaseTitleInput) {
        showcaseTitleInput.value = isChallengeLocked ? state.challengeWord : (state.artworkTitle || '');
        showcaseTitleInput.readOnly = isChallengeLocked;
      }
      refreshSignaturePreviewsAndOverlay();
      if (signatureModal) {
        signatureModal.classList.add('open');
      }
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
      savePreviewImg.src = previewCanvas.toDataURL('image/jpeg', 0.92);
    }

    function saveCurrentArtworkToGallery(replaceId = null) {
      const thumb = exporter.buildGalleryThumbnailDataUrl();
      const res = saveArtworkToGalleryWithStatus(state, thumb, null, replaceId);
      if (res.saved && res.entryId) {
        state.lastSavedGalleryId = res.entryId;
      }
      updateGalleryCountBadge(res.items);
      if (res.quotaError) {
        showToast('ブラウザの保存容量がいっぱいのため、画廊への自動保存をスキップしました');
      } else if (res.trimmed) {
        showToast('保存容量の都合で古い画廊作品を整理して収蔵しました');
      }
      return res;
    }

    function hasAnyModalOpen() {
      return Boolean(
        revelationModal.classList.contains('open') ||
        (signatureModal && signatureModal.classList.contains('open')) ||
        galleryModal.classList.contains('open') ||
        confirmActionModal.classList.contains('open') ||
        (shareActionModal && shareActionModal.classList.contains('open')) ||
        (saveActionModal && saveActionModal.classList.contains('open')) ||
        (helpGuideModal && helpGuideModal.classList.contains('open'))
      );
    }

    function closeAllModals() {
      pendingConfirmCallback = null;
      revelationModal.classList.remove('open');
      if (signatureModal) signatureModal.classList.remove('open');
      galleryModal.classList.remove('open');
      confirmActionModal.classList.remove('open');
      if (shareActionModal) shareActionModal.classList.remove('open');
      if (saveActionModal) saveActionModal.classList.remove('open');
      if (helpGuideModal) helpGuideModal.classList.remove('open');
    }

    // ==================== Event Bindings ====================
    if (openGalleryBtn) {
      openGalleryBtn.addEventListener('click', () => {
        const items = loadGalleryFromStorage();
        openGalleryModal(items.length === 0 ? 'samples' : 'mine', items);
      });
    }
    if (openSamplesFromHelpBtn) {
      openSamplesFromHelpBtn.addEventListener('click', () => {
        if (helpGuideModal) helpGuideModal.classList.remove('open');
        openGalleryModal('samples');
      });
    }
    if (closeGalleryBtn) {
      closeGalleryBtn.addEventListener('click', () => galleryModal.classList.remove('open'));
    }
    if (galleryTabBtns) {
      galleryTabBtns.forEach((btn) => {
        btn.addEventListener('click', () => setGalleryTab(btn.dataset.gallerytab));
      });
    }

    if (openHelpBtn && helpGuideModal) {
      openHelpBtn.addEventListener('click', () => {
        finalizeCurrentStroke();
        helpGuideModal.classList.add('open');
      });
    }
    if (closeHelpBtn && helpGuideModal) {
      closeHelpBtn.addEventListener('click', () => helpGuideModal.classList.remove('open'));
    }

    if (openShareModalBtn && shareActionModal) {
      openShareModalBtn.addEventListener('click', () => {
        if (state.isRecordingVideo) return;
        if (quizAuthorHintInput) {
          quizAuthorHintInput.value = state.quizAuthorHint || '';
        }
        if (shareCustomSigNotice) {
          shareCustomSigNotice.classList.toggle('hidden', state.signatureMode !== 'image' || !state.customSignImage);
        }
        shareActionModal.classList.add('open');
      });
    }
    if (closeShareModalBtn && shareActionModal) {
      closeShareModalBtn.addEventListener('click', () => shareActionModal.classList.remove('open'));
    }

    if (openSaveModalBtn && saveActionModal) {
      openSaveModalBtn.addEventListener('click', () => {
        if (state.isRecordingVideo) return;
        refreshSaveModalPreview(activeSaveKind);
        saveActionModal.classList.add('open');
      });
    }
    if (closeSaveModalBtn && saveActionModal) {
      closeSaveModalBtn.addEventListener('click', () => saveActionModal.classList.remove('open'));
    }

    saveKindTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => refreshSaveModalPreview(btn.dataset.savekind));
    });

    if (saveViaShareBtn) {
      saveViaShareBtn.addEventListener('click', () => exporter.shareCanvasForPhotoSave(activeSaveKind));
    }

    [revelationModal, galleryModal, signatureModal, shareActionModal, saveActionModal, helpGuideModal, confirmActionModal].forEach((modalEl) => {
      if (!modalEl) return;
      modalEl.addEventListener('click', (evt) => {
        if (evt.target === modalEl) {
          if (modalEl === confirmActionModal) pendingConfirmCallback = null;
          modalEl.classList.remove('open');
        }
      });
    });

    // Signature events
    sigTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => setSignatureModeUI(btn.dataset.sigmode, true));
    });

    sigPosBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.signaturePos = btn.dataset.sigpos === 'left' ? 'left' : 'right';
        sigPosBtns.forEach((b) => b.classList.toggle('active', b === btn));
        refreshSignaturePreviewsAndOverlay();
        saveSignaturePrefsToStorage(state);
      });
    });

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

    const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    const MAX_UPLOAD_IMAGE_DIM = 4096;

    sigImageFileInput.addEventListener('change', (evt) => {
      const file = evt.target.files && evt.target.files[0];
      evt.target.value = '';
      if (!file) return;
      if (!file.type || !ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
        showToast('PNG / JPEG / WebP / GIF の画像ファイルを選択してください');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast('画像サイズは 5MB 以下にしてください');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target && typeof e.target.result === 'string' ? e.target.result : '';
        if (!isSafeImageDataUrl(result)) {
          showToast('安全なラスター画像形式（PNG / JPEG / WebP / GIF）のみ読み込めます');
          return;
        }
        const img = new Image();
        img.onload = () => {
          if (
            !img.naturalWidth || !img.naturalHeight ||
            img.naturalWidth > MAX_UPLOAD_IMAGE_DIM || img.naturalHeight > MAX_UPLOAD_IMAGE_DIM
          ) {
            showToast('画像解像度は 4096×4096px 以下にしてください');
            return;
          }
          state.customSignImage = img;
          setSignatureModeUI('image', true);
          refreshSignaturePreviewsAndOverlay();
          showToast('サイン画像を読み込みました');
        };
        img.onerror = () => showToast('この画像ファイルは読み込めませんでした');
        img.src = result;
      };
      reader.onerror = () => showToast('ファイルの読み込みに失敗しました');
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

    openRevealBtn.addEventListener('click', openRevelationModal);
    editStampShowcaseBtn.addEventListener('click', openSignatureModal);
    cancelRevealBtn.addEventListener('click', () => revelationModal.classList.remove('open'));
    if (closeSignatureModalBtn && signatureModal) {
      closeSignatureModalBtn.addEventListener('click', () => signatureModal.classList.remove('open'));
    }

    confirmRevealBtn.addEventListener('click', () => {
      onConfirmReveal(artworkTitleInput.value);
    });

    if (confirmSignatureBtn) {
      confirmSignatureBtn.addEventListener('click', () => {
        if (signatureModal) signatureModal.classList.remove('open');
        const cleanTitle = state.mode === 'challenge'
          ? state.challengeWord
          : (((showcaseTitleInput ? showcaseTitleInput.value : '') || '').trim() || state.artworkTitle || '龍');
        onUpdateShowcaseStamp(cleanTitle);
      });
    }

    artworkTitleInput.addEventListener('keydown', (evt) => {
      if (evt.key === 'Enter') {
        evt.preventDefault();
        confirmRevealBtn.click();
      } else if (evt.key === 'Escape') {
        revelationModal.classList.remove('open');
      }
    });

    if (showcaseTitleInput) {
      showcaseTitleInput.addEventListener('keydown', (evt) => {
        if (evt.key === 'Enter' && confirmSignatureBtn) {
          evt.preventDefault();
          confirmSignatureBtn.click();
        } else if (evt.key === 'Escape' && signatureModal) {
          signatureModal.classList.remove('open');
        }
      });
    }

    if (quizAuthorHintInput) {
      quizAuthorHintInput.addEventListener('input', () => {
        state.quizAuthorHint = (quizAuthorHintInput.value || '').trim().slice(0, 18);
      });
      quizAuthorHintInput.addEventListener('keydown', (evt) => {
        if (evt.key === 'Escape' && shareActionModal) {
          shareActionModal.classList.remove('open');
        }
      });
    }

    return {
      hasActiveSignature,
      refreshSignaturePreviewsAndOverlay,
      setSignatureModeUI,
      initSignatureUI,
      requestConfirmIfDrawing,
      updateGalleryCountBadge,
      openGalleryModal,
      openRevelationModal,
      openSignatureModal,
      saveCurrentArtworkToGallery,
      hasAnyModalOpen,
      closeAllModals,
      evaluateMitateStyle
    };
  }

  exports.createModalsController = createModalsController;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
