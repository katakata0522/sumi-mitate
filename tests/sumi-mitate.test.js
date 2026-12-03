/**
 * 墨見立 SUMI-MITATE — Unit & Integration Test Suite
 * Run with: node tests/sumi-mitate.test.js
 */
'use strict';

const config = require('../js/config.js');
// Load splat-engine into the same exports object
const splatModule = Object.assign(config, require('../js/splat-engine.js'));

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failed++;
  }
}

console.log('=== Running 墨見立 SUMI-MITATE Test Suite ===');

// 1. Seeded PRNG Determinism
{
  const r1 = config.createSeededRandom(123456);
  const r2 = config.createSeededRandom(123456);
  const r3 = config.createSeededRandom(654321);
  const seq1 = [r1(), r1(), r1(), r1()];
  const seq2 = [r2(), r2(), r2(), r2()];
  const seq3 = [r3(), r3(), r3(), r3()];

  assert(JSON.stringify(seq1) === JSON.stringify(seq2), 'Seeded PRNG produces identical sequences for identical seeds');
  assert(JSON.stringify(seq1) !== JSON.stringify(seq3), 'Seeded PRNG produces different sequences for different seeds');
  assert(seq1.every((v) => v >= 0 && v < 1), 'Seeded PRNG outputs values within [0, 1)');
}

// 2. U12 Base64-URL Codec Roundtrip
{
  const testValues = [0, 1, 63, 64, 450, 899, 900, 2048, 4095];
  let allMatch = true;
  for (const val of testValues) {
    const encoded = config.encodeU12(val);
    const decoded = config.decodeU12(encoded, 0);
    if (decoded !== val || encoded.length !== 2) {
      allMatch = false;
    }
  }
  assert(allMatch, 'encodeU12 / decodeU12 O(1) lookup table roundtrips all boundary values accurately');
  assert(config.encodeU12(-25) === config.encodeU12(0), 'encodeU12 clamps negative numbers to 0');
  assert(config.encodeU12(9999) === config.encodeU12(4095), 'encodeU12 clamps values > 4095 to 4095');
}

// 3. Quiz Payload Compression & Decompression
{
  const sampleState = {
    artworkTitle: '鳳凰',
    pinkSplashed: true,
    rotation: 180,
    signatureMode: 'stamp',
    stampText: '裕人',
    stampStyle: 'hakubun',
    signaturePos: 'left',
    strokes: [
      {
        tool: 'sumi',
        size: 13,
        points: [
          { x: 120, y: 340, w: 11 },
          { x: 450, y: 560, w: 10 },
          { x: 780, y: 210, w: 9 }
        ]
      },
      {
        tool: 'gold',
        size: 6,
        points: [
          { x: 300, y: 300, w: 5 },
          { x: 320, y: 310, w: 5 }
        ]
      }
    ]
  };

  const encoded = config.encodeQuizPayload(sampleState);
  const decoded = config.decodeQuizPayload(encoded);

  assert(encoded.startsWith('v2.'), 'encodeQuizPayload produces V2 compact string format');
  assert(!encoded.includes('鳳凰'), 'V2 quiz payload obfuscates artworkTitle so answer is not exposed in URL');
  assert(decoded !== null, 'decodeQuizPayload returns valid object');
  assert(decoded.title === '鳳凰', 'Quiz payload preserves artworkTitle');
  assert(decoded.pink === true, 'Quiz payload preserves pinkSplashed flag');
  assert(decoded.rotation === 180, 'Quiz payload preserves rotation');
  assert(decoded.stampText === '裕人' && decoded.stampStyle === 'hakubun' && decoded.signaturePos === 'left', 'Quiz payload preserves seal settings');
  assert(decoded.strokes.length === 2, 'Quiz payload preserves stroke count');
  assert(decoded.strokes[0].tool === 'sumi' && decoded.strokes[1].tool === 'gold', 'Quiz payload preserves brush tool types');
  assert(decoded.strokes[0].points[0].x === 120 && decoded.strokes[0].points[0].y === 340, 'Quiz payload preserves stroke coordinates');

  // Verify V1 legacy JSON payload backward compatibility
  const legacyV1Obj = {
    t: '龍',
    p: 0,
    r: 90,
    g: '小野',
    y: 'shubun',
    o: 'right',
    s: 'S9:B4FU'
  };
  const legacyV1Encoded = encodeURIComponent(JSON.stringify(legacyV1Obj));
  const legacyDecoded = config.decodeQuizPayload(legacyV1Encoded);
  assert(legacyDecoded && legacyDecoded.title === '龍' && legacyDecoded.rotation === 90 && legacyDecoded.strokes.length === 1, 'decodeQuizPayload maintains backward compatibility with V1 URLs');
}

// 4. Quiz Synonym & Kana Normalization Matching
{
  assert(config.checkQuizAnswerMatch('りゅう', '龍'), 'Matches hiragana りゅう to kanji 龍');
  assert(config.checkQuizAnswerMatch('ドラゴン', '龍'), 'Matches katakana ドラゴン to kanji 龍');
  assert(config.checkQuizAnswerMatch('Dragon!', '龍'), 'Matches English Dragon! to kanji 龍');
  assert(config.checkQuizAnswerMatch('ふくろう', '梟'), 'Matches ふくろう to 梟');
  assert(config.checkQuizAnswerMatch('T-Rex', 'ティラノサウルス'), 'Matches T-Rex to ティラノサウルス');
  assert(!config.checkQuizAnswerMatch('ゴリラ', '龍'), 'Rejects incorrect answer ゴリラ for 龍');
}

// 5. Stamp Character Layout (1 to 6 characters)
{
  assert(config.getStampCharLayout('').length === 0, 'Empty stamp name returns 0 layout items');
  assert(config.getStampCharLayout('魂').length === 1, '1-char stamp returns 1 centered glyph');
  assert(config.getStampCharLayout('小野').length === 2, '2-char stamp returns 2 vertical glyphs');
  const layout3 = config.getStampCharLayout('小野裕');
  assert(layout3.length === 4 && layout3[3].ch === '印', '3-char stamp appends traditional 印 as 4th glyph');
  assert(config.getStampCharLayout('小野裕人').length === 4, '4-char stamp returns 2x2 grid');
  assert(config.getStampCharLayout('一二三四五六').length === 6, '6-char stamp returns 3x2 grid');
}

// 6. Viewport to Canvas Coordinate Mapping (Zoom + 90°/180°/270° Rotation)
{
  const S = config.CANVAS_SIZE;
  const p0 = config.mapNormalizedToCanvasPoint(0.25, 0.75, false, 0.5, 0.5, 0);
  assert(Math.abs(p0.x - 0.25 * S) < 1e-6 && Math.abs(p0.y - 0.75 * S) < 1e-6, '0° unzoomed maps (u, v) directly');

  const p90 = config.mapNormalizedToCanvasPoint(0.2, 0.8, false, 0.5, 0.5, 90);
  assert(Math.abs(p90.x - 0.8 * S) < 1e-6 && Math.abs(p90.y - 0.8 * S) < 1e-6, '90° rotation maps (u=0.2, v=0.8) -> (x=0.8, y=0.8)');

  const p180 = config.mapNormalizedToCanvasPoint(0.2, 0.8, false, 0.5, 0.5, 180);
  assert(Math.abs(p180.x - 0.8 * S) < 1e-6 && Math.abs(p180.y - 0.2 * S) < 1e-6, '180° rotation maps (u=0.2, v=0.8) -> (x=0.8, y=0.2)');

  const p270 = config.mapNormalizedToCanvasPoint(0.2, 0.8, false, 0.5, 0.5, 270);
  assert(Math.abs(p270.x - 0.2 * S) < 1e-6 && Math.abs(p270.y - 0.2 * S) < 1e-6, '270° rotation maps (u=0.2, v=0.8) -> (x=0.2, y=0.2)');

  const pZoom = config.mapNormalizedToCanvasPoint(0.5, 0.5, true, 1.0, 1.0, 0);
  assert(Math.abs(pZoom.x - 0.75 * S) < 1e-6 && Math.abs(pZoom.y - 0.75 * S) < 1e-6, '2x zoom at bottom-right pan (1,1) maps center (0.5,0.5) to (0.75,0.75)');
}

// 7. Splatter Command Generation & Memoization
{
  const cmdsBlack = splatModule.buildSplatterDrawCommands(456789, false);
  const cmdsBlackCached = splatModule.buildSplatterDrawCommands(456789, false);
  assert(cmdsBlack === cmdsBlackCached, 'buildSplatterDrawCommands returns memoized array reference on cache hit');
  assert(cmdsBlack.length > 200, `Generated ${cmdsBlack.length} organic splatter commands for black ink`);
  assert(cmdsBlack.every((c) => c.inkType === 'black'), 'Black-only splatter contains no pink commands');

  const cmdsPink = splatModule.buildSplatterDrawCommands(456789, true);
  assert(cmdsPink.length > cmdsBlack.length, 'Pink-enabled splatter adds pink ink stream commands');
  assert(cmdsPink.some((c) => c.inkType === 'pink'), 'Pink-enabled splatter includes pink ink commands');

  let sorted = true;
  for (let i = 1; i < cmdsPink.length; i++) {
    if (cmdsPink[i].orderT < cmdsPink[i - 1].orderT) {
      sorted = false;
      break;
    }
  }
  assert(sorted, 'Splatter commands are sorted monotonically by orderT');

  // Sacred Specification Check: Upper 3% to 64% Y-coordinate range for primary splatter blobs
  const minYAllowed = config.CANVAS_SIZE * 0.03 - 1e-4;
  const maxYAllowed = config.CANVAS_SIZE * 0.64 + 1e-4;
  const blobCmds = cmdsPink.filter((c) => c.type === 'blob');
  const allBlobsWithinUpper64 = blobCmds.length > 0 && blobCmds.every((c) => c.cy >= minYAllowed && c.cy <= maxYAllowed);
  assert(allBlobsWithinUpper64, 'Sacred Spec: All splatter blob centers strictly stay within upper 3%–64% of canvas height');
}

// 8. Challenge Words Pool & Concise Japanese Plaque Formatting (No English "Suddenly...")
{
  assert(config.CHALLENGE_WORDS.length >= 120, `CHALLENGE_WORDS pool expanded to ${config.CHALLENGE_WORDS.length} words (>= 120)`);
  const allChallengeWordsInDict = config.CHALLENGE_WORDS.every((w) => Boolean(config.ENGLISH_DICT[w]));
  assert(allChallengeWordsInDict, 'Every word in CHALLENGE_WORDS has a curated English dictionary entry');

  const plaqueMacho = config.formatPlaqueText('マッチョ');
  assert(
    plaqueMacho === '「見えたんよ、マッチョが。」' && !plaqueMacho.includes('Suddenly'),
    'formatPlaqueText outputs concise Japanese-only plaque caption without English "Suddenly..."'
  );

  const customJp = config.formatPlaqueText('風呂上がりの父');
  assert(
    customJp === '「見えたんよ、風呂上がりの父が。」' && !customJp.includes('SUMI-MITATE'),
    'formatPlaqueText omits site suffix and broken English on free-form titles'
  );
}

// 9. V3 Improvements: Continuous Zoom, Dynamic Width Preservation, C1 Splines & Gallery/Draft Persistence
{
  const brushModule = require('../js/brush-engine.js');

  // 9a. Continuous zoom scale (e.g. 3.0x zoom at center pan 0.5, 0.5)
  const S = config.CANVAS_SIZE;
  const pZoom3x = config.mapNormalizedToCanvasPoint(0.5, 0.5, 3.0, 0.5, 0.5, 0);
  assert(Math.abs(pZoom3x.x - 0.5 * S) < 1e-6 && Math.abs(pZoom3x.y - 0.5 * S) < 1e-6, 'Continuous 3.0x zoom at center pan (0.5,0.5) maps viewport center to canvas center');
  const pZoom3xCorner = config.mapNormalizedToCanvasPoint(1.0, 1.0, 3.0, 1.0, 1.0, 0);
  assert(Math.abs(pZoom3xCorner.x - 1.0 * S) < 1e-6 && Math.abs(pZoom3xCorner.y - 1.0 * S) < 1e-6, 'Continuous 3.0x zoom at bottom-right pan (1,1) reaches bottom-right canvas corner (1,1)');

  // 9b. Dynamic stroke width preservation (thick entry -> thin flick tip)
  const taperedState = {
    artworkTitle: '白虎',
    pinkSplashed: false,
    rotation: 0,
    signatureMode: 'none',
    strokes: [
      {
        tool: 'sumi',
        size: 26,
        points: [
          { x: 100, y: 100, w: 30 },  // Thick entry
          { x: 200, y: 150, w: 18 },  // Mid stroke
          { x: 350, y: 220, w: 3.5 }  // Sharp flick tip (払い)
        ]
      }
    ]
  };
  const encodedTaper = config.encodeQuizPayload(taperedState);
  const decodedTaper = config.decodeQuizPayload(encodedTaper);
  const decPts = decodedTaper.strokes[0].points;
  assert(decPts[0].w > 24 && decPts[decPts.length - 1].w < 6, 'V2 payload preserves dynamic brush width modulation (thick start to sharp flick tip)');

  // 9c. C1-continuous quadratic Bezier spline segment builder (with initial contact dot)
  const splineSegs = brushModule.buildSplineSegments(taperedState.strokes[0]);
  assert(
    splineSegs.length === 4 &&
    splineSegs[0].pCtrl === null &&
    splineSegs[0].p1.x === splineSegs[0].p2.x &&
    splineSegs[2].pCtrl !== null,
    'buildSplineSegments includes initial contact dot + C1-continuous midpoint quadratic Bezier segments'
  );

  // 9d. Mock Storage test for Gallery & Draft auto-save
  const mockStoreData = new Map();
  const mockStorage = {
    getItem: (k) => (mockStoreData.has(k) ? mockStoreData.get(k) : null),
    setItem: (k, v) => mockStoreData.set(k, String(v)),
    removeItem: (k) => mockStoreData.delete(k)
  };

  // Multi-point subtle curve that would be decimated if RDP were applied
  const denseCurveStroke = {
    tool: 'sumi',
    size: 13,
    points: [
      { x: 100.1, y: 100.2, w: 12.1 },
      { x: 101.0, y: 100.5, w: 12.0 },
      { x: 102.0, y: 100.8, w: 11.9 },
      { x: 103.0, y: 101.1, w: 11.8 },
      { x: 104.0, y: 101.4, w: 11.7 }
    ]
  };

  config.saveDraftToStorage({
    phase: 'drawing',
    seed: 777888,
    rotation: 90,
    mode: 'challenge',
    challengeWord: '麒麟',
    timerRemaining: 23,
    pinkSplashed: true,
    whiteRemaining: 64,
    strokes: [denseCurveStroke]
  }, mockStorage);

  const restoredDraft = config.loadDraftFromStorage(mockStorage);
  assert(
    restoredDraft &&
    restoredDraft.seed === 777888 &&
    restoredDraft.whiteRemaining === 64 &&
    restoredDraft.timerRemaining === 23 &&
    restoredDraft.challengeWord === '麒麟' &&
    restoredDraft.strokes.length === 1 &&
    restoredDraft.strokes[0].points.length === 5,
    'Lossless draft auto-save roundtrips exact stroke points (no RDP degradation), timerRemaining, and challengeWord'
  );
  config.clearDraftFromStorage(mockStorage);
  assert(config.loadDraftFromStorage(mockStorage) === null, 'clearDraftFromStorage removes draft cleanly');

  const galleryAfterSave = config.saveArtworkToGallery({
    seed: 777888,
    rotation: 90,
    pinkSplashed: true,
    artworkTitle: '麒麟',
    mode: 'challenge',
    signatureMode: 'none',
    strokes: taperedState.strokes
  }, 'data:image/jpeg;base64,stub', mockStorage);
  assert(
    galleryAfterSave.length === 1 &&
    galleryAfterSave[0].title === '麒麟' &&
    galleryAfterSave[0].signatureMode === 'none',
    'saveArtworkToGallery stores completed artwork and preserves signatureMode'
  );
  const galleryAfterDelete = config.deleteArtworkFromGallery(galleryAfterSave[0].id, mockStorage);
  assert(galleryAfterDelete.length === 0, 'deleteArtworkFromGallery removes specified artwork from gallery');
}

// 10. V4 Full Synonym Coverage for All 130 Challenge Words
{
  const missingSynonymWords = [];
  for (const word of config.CHALLENGE_WORDS) {
    const group = config.SYNONYM_GROUPS.find((g) => g.includes(word));
    if (!group || group.length < 2) {
      missingSynonymWords.push(word);
      continue;
    }
    const altAlias = group.find((alias) => alias !== word);
    if (!altAlias || !config.checkQuizAnswerMatch(altAlias, word)) {
      missingSynonymWords.push(word);
    }
  }
  assert(
    missingSynonymWords.length === 0,
    `All ${config.CHALLENGE_WORDS.length} CHALLENGE_WORDS have verified hiragana/synonym quiz matching (0 missing)`
  );
}

// 11. V5 Design & UX Guardrails: Charge Audio, Camera-Roll Export & Zero OS Emoji Regression
{
  const fs = require('fs');
  const path = require('path');
  const audioMod = Object.assign(config, require('../js/audio.js'));
  const exporterMod = Object.assign(config, require('../js/exporter.js'));

  const se = new audioMod.SoundEngine({ getState: () => ({ soundEnabled: false }) });
  assert(
    typeof se.startChargeSound === 'function' && typeof se.stopChargeSound === 'function',
    'SoundEngine exposes startChargeSound and stopChargeSound for slam charge catharsis'
  );

  assert(
    typeof exporterMod.ArtworkExporter.prototype.buildCompareCanvasElement === 'function' &&
    typeof exporterMod.ArtworkExporter.prototype.shareCanvasForPhotoSave === 'function',
    'ArtworkExporter exposes buildCompareCanvasElement and shareCanvasForPhotoSave for mobile camera-roll saving'
  );

  // Guard against colorful OS emoji regressions in UI HTML & ALL JS modules
  const colorfulEmojiRe = /[\u{1F300}-\u{1FAFF}\u{26A1}\u{2728}\u{23F0}\u{23EE}]/u;
  const jsDir = path.join(__dirname, '../js');
  const uiFiles = [
    path.join(__dirname, '../index.html'),
    ...fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).map((f) => path.join(jsDir, f))
  ];
  let foundEmojiFile = null;
  for (const fullPath of uiFiles) {
    const src = fs.readFileSync(fullPath, 'utf8');
    if (colorfulEmojiRe.test(src)) {
      foundEmojiFile = path.basename(fullPath);
      break;
    }
  }
  assert(foundEmojiFile === null, `Zero colorful OS emojis remain across index.html and all js/*.js files${foundEmojiFile ? ` (found in ${foundEmojiFile})` : ''}`);

  const indexHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert(!indexHtml.includes('id="stampZoneGuide"'), 'stampZoneGuide (印:右) is completely removed from drawing canvas');
  assert(!indexHtml.includes('id="whiteMiniFill"'), 'White correction ink gauge restriction is cleanly removed from UI');

  // 12. V6 Splatter-Matched Sumi/Usuzumi Brush Engine & Game-First UI Hierarchy
  const brushMod = require('../js/brush-engine.js');
  const testStroke = {
    tool: 'sumi',
    size: 13,
    points: [
      { x: 120, y: 200, w: 16 },
      { x: 145, y: 215, w: 12 },
      { x: 180, y: 240, w: 4 }
    ]
  };
  const segs = brushMod.buildSplineSegments(testStroke);
  assert(
    typeof segs[2].p1.w === 'number' &&
    typeof segs[2].p2.w === 'number' &&
    Math.abs(segs[2].p1.w - 14) < 1e-6 &&
    Math.abs(segs[2].p2.w - 8) < 1e-6 &&
    segs[2].p2.capEnd !== true &&
    segs[3].p2.capEnd === true,
    'Spline midpoints interpolate continuous brush widths and reserve capEnd exclusively for final endpoint'
  );

  const recordedFillStyles = [];
  let strokeCallsOnUsuzumiBody = 0;
  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    closePath() {},
    fill() { recordedFillStyles.push(this.fillStyle); },
    stroke() { strokeCallsOnUsuzumiBody++; }
  };

  brushMod.renderStrokeSegment(mockCtx, 'sumi', segs[2].p1, segs[2].p2, segs[2].w, null, null, segs[2].pCtrl, segs[2].nStart, segs[2].nEnd);
  assert(
    recordedFillStyles.includes('#0c0c10') && recordedFillStyles.includes('rgba(24, 24, 32, 0.22)'),
    'Sumi brush renders exact #0c0c10 core pigment + rgba(24, 24, 32, 0.22) nijimi matching splat-engine.js'
  );

  recordedFillStyles.length = 0;
  strokeCallsOnUsuzumiBody = 0;
  const uP1 = { x: 200, y: 200, w: 13 };
  const uP2 = { x: 208, y: 204, w: 13 };
  brushMod.renderStrokeSegment(mockCtx, 'usuzumi', uP1, uP2, 13, null, null, null, null, null);
  assert(
    recordedFillStyles.includes('rgba(16, 16, 22, 0.24)') && strokeCallsOnUsuzumiBody === 0,
    'Usuzumi brush uses seamless filled wash ribbons with zero round-cap stroke beading'
  );

  assert(
    indexHtml.includes('id="paperStageBar"') &&
    indexHtml.includes('id="extraToolsPopover"') &&
    indexHtml.includes('id="idleModePicker"') &&
    indexHtml.includes('id="icon-home"') &&
    indexHtml.includes('id="revealPreviewImg"') &&
    indexHtml.includes('id="signatureModal"') &&
    !indexHtml.includes('id="rotateShowcaseBtn"'),
    'Phase 1 & 2 UI includes monochrome Home icon, reveal artwork preview, post-framing signature modal, and removes showcase rotate clutter'
  );

  // 13. Security & Best-Practice Guardrails
  assert(!indexHtml.includes('cdn.tailwindcss.com'), 'Unused Tailwind Play CDN script is removed from index.html');
  assert(config.decodeQuizPayload('v2.' + 'A'.repeat(100001)) === null, 'decodeQuizPayload rejects oversized payloads (> 100,000 chars)');
  assert(
    config.isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==') === true &&
    config.isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo=') === true &&
    config.isSafeImageDataUrl('javascript:alert(1)') === false &&
    config.isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=') === false &&
    config.isSafeImageDataUrl('data:text/html;base64,PHNjcmlwdD4=') === false,
    'isSafeImageDataUrl allows only raster image data URLs and rejects script/SVG/HTML schemes'
  );

  // 14. V7–V10 Upgrades: 150s Challenge Mode, Daily Ink, Charge/Swipe Physics, Early-Buzz Quiz & Title Bird Demo
  assert(config.CHALLENGE_TIME_SEC === 150, 'CHALLENGE_TIME_SEC is updated to 150 seconds (2m30s)');
  assert(config.CHALLENGE_PASS_PENALTY_SEC === 15, 'CHALLENGE_PASS_PENALTY_SEC is 15 seconds for 150-second mode');
  assert(
    config.formatTimerDisplay(150) === '2:30' &&
    config.formatTimerDisplay(65) === '1:05' &&
    config.formatTimerDisplay(9) === '0:09',
    'formatTimerDisplay formats countdown cleanly in M:SS'
  );

  // Early-Buzz Quiz pacing & stroke-count ranking
  assert(
    config.computeQuizTimelapseDurationMs(5) >= 5000 &&
    config.computeQuizTimelapseDurationMs(20) <= 16500 &&
    config.computeQuizTimelapseDurationMs(0) === 0,
    'computeQuizTimelapseDurationMs paces unsolved quiz strokes cleanly for early-buzz guessing'
  );
  const rankGod = config.computeQuizBuzzRank(1, 6);
  const rankEarly = config.computeQuizBuzzRank(3, 6);
  const rankFull = config.computeQuizBuzzRank(6, 6);
  assert(
    rankGod.tier === 'god' && rankGod.badge.includes('1画目') &&
    rankEarly.tier === 'early' && rankEarly.badge.includes('3/6画目') &&
    rankFull.tier === 'solved' && rankFull.badge.includes('全6画'),
    'computeQuizBuzzRank awards accurate神眼/早押し/全画 ranks based on solved stroke index'
  );

  const d1 = config.getDailyInkInfo(new Date(2026, 4, 15));
  const d2 = config.getDailyInkInfo(new Date(2026, 4, 15));
  const d3 = config.getDailyInkInfo(new Date(2026, 4, 16));
  assert(
    d1.seed === d2.seed && d1.seed !== d3.seed && d1.seed >= 100000 && d1.seed <= 999999,
    'getDailyInkInfo produces deterministic 6-digit daily seeds that change across calendar days'
  );

  // Verify Charge Power & Swipe Direction produce distinct splatters while ALWAYS honoring the sacred 3%-64% Y zone
  const canvasCtrlMod = require('../js/canvas-controller.js');
  assert(
    canvasCtrlMod.computeChargePower(100) === 0 &&
    canvasCtrlMod.computeChargePower(400) === 1 &&
    canvasCtrlMod.computeChargePower(900) === 2,
    'computeChargePower maps hold duration into 3 distinct power tiers (0, 1, 2)'
  );
  assert(
    canvasCtrlMod.computeSwipeDirection(80, 5) === 1 &&
    canvasCtrlMod.computeSwipeDirection(-80, 5) === 2 &&
    canvasCtrlMod.computeSwipeDirection(5, -80) === 3 &&
    canvasCtrlMod.computeSwipeDirection(5, 80) === 4,
    'computeSwipeDirection accurately maps right/left/up/down swipe vectors'
  );

  const minYStrict = config.CANVAS_SIZE * 0.03 - 1e-4;
  const maxYStrict = config.CANVAS_SIZE * 0.64 + 1e-4;
  let allPhysicsWithinSacredZone = true;
  const cmdsLight = splatModule.buildSplatterDrawCommands(333444, false, { power: 0, dir: 0 });
  const cmdsFierce = splatModule.buildSplatterDrawCommands(333444, false, { power: 2, dir: 1 });
  assert(cmdsFierce.length > cmdsLight.length, 'Higher charge power genuinely generates richer splatter physics');
  for (const power of [0, 1, 2]) {
    for (const dir of [0, 1, 2, 3, 4]) {
      const cmds = splatModule.buildSplatterDrawCommands(555666, true, { power, dir });
      const blobs = cmds.filter((c) => c.type === 'blob');
      if (blobs.length === 0 || !blobs.every((b) => b.cy >= minYStrict && b.cy <= maxYStrict)) {
        allPhysicsWithinSacredZone = false;
      }
    }
  }
  assert(allPhysicsWithinSacredZone, 'Sacred Spec: Every (power, dir) splatter physics combo stays strictly inside upper 3%–64% Y zone');

  // Minimal-Stroke Mitate evaluation
  const mkStroke = (tool = 'sumi') => ({ tool, size: 13, points: [{ x: 100, y: 100, w: 12 }, { x: 160, y: 140, w: 10 }] });
  const eval2 = config.evaluateMitateStyle([mkStroke(), mkStroke()]);
  const eval5 = config.evaluateMitateStyle([mkStroke(), mkStroke(), mkStroke(), mkStroke(), mkStroke()]);
  const eval20 = config.evaluateMitateStyle(Array.from({ length: 20 }, () => mkStroke()));
  assert(
    eval2.tier === 'master' && eval5.tier === 'adept' && eval20.tier === 'crafted',
    'evaluateMitateStyle assigns warm celebratory ranks across minimal-stroke and detailed art styles'
  );

  // Stroke-proportional timelapse duration
  const durShort = config.computeTimelapseDurationMs(3, 18);
  const durLong = config.computeTimelapseDurationMs(30, 320);
  assert(durShort >= 950 && durShort <= 1600 && durLong > durShort && durLong <= 5400, 'computeTimelapseDurationMs scales naturally with stroke count');

  // Partial keyword & synonym-inside-phrase quiz matching
  const qClose = config.evaluateQuizGuess('ねこ', 'ラーメンを食べる黒猫');
  const qAccept = config.evaluateQuizGuess('ラーメン', '湯気立つラーメン');
  const qExact = config.evaluateQuizGuess('りゅう', '龍');
  assert(
    qClose.matched === false && qClose.kind === 'partial_close' &&
    qAccept.matched === true && qAccept.kind === 'partial_accept' &&
    qExact.matched === true,
    'evaluateQuizGuess supports partial close feedback and high-coverage partial acceptance for free-form titles'
  );

  // Extended V2 payload roundtrip with splatOpts & quizAuthorHint
  const extEncoded = config.encodeQuizPayload({
    artworkTitle: '空を見上げる黒猫',
    pinkSplashed: false,
    rotation: 90,
    signatureMode: 'stamp',
    stampText: '雅',
    stampStyle: 'shubun',
    signaturePos: 'left',
    splatOpts: { power: 2, dir: 3 },
    quizAuthorHint: '身近な動物',
    strokes: [mkStroke()]
  });
  const extDecoded = config.decodeQuizPayload(extEncoded);
  assert(
    extDecoded &&
    extDecoded.splatOpts.power === 2 &&
    extDecoded.splatOpts.dir === 3 &&
    extDecoded.quizAuthorHint === '身近な動物' &&
    !extEncoded.includes('身近な動物'),
    'Extended V2 payload roundtrips splatOpts and obfuscated quizAuthorHint cleanly'
  );

  // Gallery QuotaExceeded recovery
  let failOnce = true;
  const quotaMap = new Map();
  const quotaStore = {
    getItem: (k) => (quotaMap.has(k) ? quotaMap.get(k) : null),
    setItem: (k, v) => {
      if (failOnce) {
        failOnce = false;
        const e = new Error('QuotaExceededError');
        e.name = 'QuotaExceededError';
        throw e;
      }
      quotaMap.set(k, String(v));
    }
  };
  const qRes = config.saveArtworkToGalleryWithStatus({ seed: 111222, artworkTitle: '龍', strokes: [mkStroke()] }, 'data:image/jpeg;base64,AAA=', quotaStore);
  assert(qRes.saved === true && qRes.trimmed === true && qRes.quotaError === false, 'saveArtworkToGalleryWithStatus recovers gracefully from QuotaExceededError');

  // Sample artworks & Title Bird Live-Demo validation
  const samplesMod = require('../js/samples.js');
  assert(
    samplesMod.TITLE_DEMO_ARTWORK &&
    samplesMod.TITLE_DEMO_ARTWORK.seed === 318421 &&
    samplesMod.TITLE_DEMO_ARTWORK.pinkSplashed === true &&
    samplesMod.TITLE_DEMO_ARTWORK.title === '紅の鳥' &&
    Array.isArray(samplesMod.TITLE_DEMO_ARTWORK.strokes) &&
    samplesMod.TITLE_DEMO_ARTWORK.strokes.length >= 10 &&
    Array.isArray(samplesMod.SAMPLE_ARTWORKS) &&
    samplesMod.SAMPLE_ARTWORKS.length >= 4 &&
    samplesMod.SAMPLE_ARTWORKS.every((s) => Array.isArray(s.strokes) && s.strokes.length >= 3) &&
    Array.isArray(samplesMod.MITATE_INSPIRATION_TIPS) &&
    samplesMod.MITATE_INSPIRATION_TIPS.length >= 5,
    'Curated TITLE_DEMO_ARTWORK (紅の鳥), SAMPLE_ARTWORKS, and MITATE_INSPIRATION_TIPS are valid'
  );
  assert(
    indexHtml.includes('id="titleDemoCaption"') &&
    indexHtml.includes('id="quizProgressRow"') &&
    indexHtml.includes('id="quizPlayPauseBtn"') &&
    indexHtml.includes('お題150秒') &&
    indexHtml.includes('パス -15s') &&
    !indexHtml.includes('お題5分'),
    'index.html wires Phase 1 Title live-demo caption, Early-Buzz quiz pause/progress bar, and 150s challenge labels'
  );

  // 15. V8 Exhibition Poster Title & Atelier Game Screen Refinements
  const mediumCaption = config.formatShowcaseMediumLabel({
    seed: 123456,
    pinkSplashed: true,
    strokes: [mkStroke('sumi'), mkStroke('shu'), mkStroke('gold')]
  });
  assert(
    mediumCaption.includes('墨番号 #123456') &&
    mediumCaption.includes('墨') &&
    mediumCaption.includes('朱墨') &&
    mediumCaption.includes('金泥') &&
    mediumCaption.includes('紅しぶき') &&
    mediumCaption.includes('和紙') &&
    !mediumCaption.includes('画'),
    'formatShowcaseMediumLabel builds a museum wall caption including 朱墨 without grading stroke count'
  );

  // Vermilion brush ('shu') V2 quiz payload roundtrip & pigment rendering
  const shuEncoded = config.encodeQuizPayload({
    artworkTitle: '椿',
    pinkSplashed: false,
    rotation: 0,
    signatureMode: 'none',
    strokes: [mkStroke('shu')]
  });
  const shuDecoded = config.decodeQuizPayload(shuEncoded);
  assert(
    shuDecoded && shuDecoded.strokes.length === 1 && shuDecoded.strokes[0].tool === 'shu',
    'V2 quiz payload accurately encodes and decodes vermilion brush (tool: shu)'
  );

  recordedFillStyles.length = 0;
  brushMod.renderStrokeSegment(mockCtx, 'shu', uP1, uP2, 13, null, null, null, null, null);
  assert(
    recordedFillStyles.includes('#c82e1a') && recordedFillStyles.includes('rgba(188, 36, 18, 0.22)'),
    'Shu brush renders traditional cinnabar vermilion core (#c82e1a) and wet bleed halo'
  );

  // Multi-bristle kasure & cumulative arcLen ink-depletion physics
  const kasureSegs = brushMod.buildSplineSegments({
    tool: 'sumi',
    size: 26,
    points: [
      { x: 100, y: 200, w: 28 },
      { x: 160, y: 205, w: 22 },
      { x: 240, y: 215, w: 19 },
      { x: 340, y: 230, w: 16 },
      { x: 460, y: 250, w: 14 }
    ]
  });
  const arcLens = kasureSegs.map((s) => s.arcLen);
  const monotonicArcLen = arcLens.length >= 4 && arcLens[0] === 0 && arcLens.every((v, idx) => idx === 0 || v >= arcLens[idx - 1]) && arcLens[arcLens.length - 1] > 300;
  assert(
    monotonicArcLen,
    'buildSplineSegments attaches monotonically increasing cumulative arcLen for ink-depletion kasure'
  );

  recordedFillStyles.length = 0;
  const drySeg = kasureSegs[kasureSegs.length - 2];
  brushMod.renderStrokeSegment(mockCtx, 'sumi', drySeg.p1, drySeg.p2, drySeg.w, null, null, drySeg.pCtrl, drySeg.nStart, drySeg.nEnd, null, drySeg.arcLen);
  assert(
    recordedFillStyles.filter((c) => c === '#0c0c10').length >= 4,
    'Fast/long sumi brush segments render multi-bristle horsehair ribbons for organic kasure texture'
  );

  assert(
    indexHtml.includes('id="titleBrandLockup"') &&
    indexHtml.includes('id="titleVoicePhrase"') &&
    indexHtml.includes('id="titleEditorialPanel"') &&
    indexHtml.includes('id="toolShuBtn"') &&
    indexHtml.includes('id="backToTitleBtn"') &&
    indexHtml.indexOf('id="slamBtn"') < indexHtml.indexOf('id="idleModePicker"') &&
    !indexHtml.includes('title-seal-emblem') &&
    !indexHtml.includes('openSamplesTitleBtn') &&
    !indexHtml.includes('id="whiteCylinderHud"') &&
    !indexHtml.includes('idle-keyart-img') &&
    !indexHtml.includes('id="strokeCountLabel"') &&
    !indexHtml.includes('最小の線で足す') &&
    !indexHtml.includes('4〜5画'),
    'Game-first Title & Atelier UI includes unified top-left brand lockup, CTA above 3-mode selector, shu brush, return-to-title button, and removes redundant title clutter'
  );

  // 16. V9 Audit: Zero dead DOM IDs, zero dead CSS blocks, signature pref isolation, synced cache-busting versions
  const appSrc = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8');
  const referencedIds = [...appSrc.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
  const missingDomIds = referencedIds.filter((id) => !indexHtml.includes(`id="${id}"`));
  assert(
    referencedIds.length > 50 && missingDomIds.length === 0,
    `All DOM IDs queried in js/app.js exist in index.html${missingDomIds.length ? ` (missing: ${missingDomIds.join(', ')})` : ''}`
  );

  const cssSrc = fs.readFileSync(path.join(__dirname, '../css/styles.css'), 'utf8');
  assert(
    !cssSrc.includes('.white-cylinder-hud') && !cssSrc.includes('.stroke-count-readout') && !cssSrc.includes('.white-mini-meter'),
    'Dead CSS rules (.white-cylinder-hud, .stroke-count-readout, .white-mini-meter) are removed from css/styles.css'
  );

  const sigMod = require('../js/signature-engine.js');
  const mockSigState = {
    signatureMode: 'stamp',
    signaturePos: 'left',
    stampText: '作例',
    stampStyle: 'hakubun',
    autoKnockoutWhite: true,
    customSignImage: null
  };
  sigMod.loadSignaturePrefsFromStorage(mockSigState);
  assert(
    mockSigState.signatureMode === 'none' &&
    mockSigState.signaturePos === 'right' &&
    mockSigState.stampText === '' &&
    mockSigState.stampStyle === 'shubun' &&
    mockSigState.autoKnockoutWhite === false,
    'loadSignaturePrefsFromStorage resets sample/quiz stamp overrides cleanly when no saved user prefs exist'
  );

  const versionMatches = [...indexHtml.matchAll(/(?:styles\.css|js\/[a-z-]+\.js)\?v=([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
  assert(
    versionMatches.length === 11 && new Set(versionMatches).size === 1,
    `All 11 CSS/JS asset URLs in index.html share a single synced cache-busting version (${[...new Set(versionMatches)].join(', ')})`
  );
}

// 14. Server Integration Check (Static routes, security headers & private file isolation)
async function runServerChecks() {
  const http = require('http');
  const { createApp } = require('../server.js');
  const app = createApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address();

  const request = (reqPath) => new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: reqPath }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    req.on('error', reject);
  });

  try {
    const home = await request('/');
    assert(home.status === 200, 'Server serves / with HTTP 200');
    assert(home.headers['x-content-type-options'] === 'nosniff', 'Server sets X-Content-Type-Options: nosniff');
    assert(!home.headers['x-powered-by'], 'Server disables X-Powered-By header');
    assert(!home.headers['x-frame-options'], 'Server omits X-Frame-Options for iframe compatibility');
    const csp = String(home.headers['content-security-policy'] || '');
    assert(
      csp.includes("script-src 'self'") &&
      csp.includes("object-src 'none'") &&
      !csp.includes("'unsafe-inline'") &&
      !csp.includes("'unsafe-eval'") &&
      !csp.includes('frame-ancestors'),
      'Server sets strict Content-Security-Policy without unsafe-inline/unsafe-eval while keeping iframe compatibility'
    );
    assert(
      home.headers['cross-origin-opener-policy'] === 'same-origin-allow-popups' &&
      home.headers['cross-origin-resource-policy'] === 'same-origin' &&
      home.headers['x-permitted-cross-domain-policies'] === 'none',
      'Server sets COOP, CORP, and X-Permitted-Cross-Domain-Policies headers'
    );

    // Non-GET/HEAD requests must be rejected with 405 Method Not Allowed
    const postRes = await new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path: '/', method: 'POST' }, (res) => {
        res.resume();
        res.on('end', () => resolve({ status: res.statusCode, allow: res.headers.allow }));
      });
      req.on('error', reject);
      req.end();
    });
    assert(
      postRes.status === 405 && String(postRes.allow || '').includes('GET'),
      'Server rejects unsupported HTTP methods (POST) with 405 Method Not Allowed'
    );

    // Malformed percent-encoded URL must not disclose stack traces
    const badUriRes = await new Promise((resolve, reject) => {
      const req = http.get({ hostname: '127.0.0.1', port, path: '/%E0%A4%A' }, (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      });
      req.on('error', reject);
    });
    assert(
      (badUriRes.status === 400 || badUriRes.status === 404) && !badUriRes.body.includes('at '),
      'Server handles malformed URI cleanly without leaking stack traces'
    );

    const css = await request('/css/styles.css');
    const js = await request('/js/app.js');
    const health = await request('/health');
    const wallBg = await request('/src/assets/images/atelier_surface_bg_1796122412275.jpg');
    assert(css.status === 200 && js.status === 200 && health.status === 200, 'Server serves /css/styles.css, /js/app.js, and /health with HTTP 200');
    assert(
      String(css.headers['cache-control'] || '').includes('no-cache') &&
      String(js.headers['cache-control'] || '').includes('no-cache'),
      'Server sets Cache-Control: no-cache on /css and /js so browser never serves stale CSS/JS against fresh HTML'
    );
    assert(wallBg.status === 200, 'Server serves gallery backdrop asset with HTTP 200');

    const leakedServer = await request('/server.js');
    const leakedPkg = await request('/package.json');
    const leakedTests = await request('/tests/sumi-mitate.test.js');
    const traversal = await request('/js/../server.js');
    assert(
      leakedServer.status === 404 && leakedPkg.status === 404 && leakedTests.status === 404 && traversal.status === 404,
      'Server blocks access to internal files and path traversal (server.js, package.json, tests/, /js/../server.js)'
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// 17. V3 Compact Deflate-Raw Quiz URL Compression & Roundtrip Check
async function runV3CodecChecks() {
  const denseStrokes = [];
  for (let s = 0; s < 14; s++) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      pts.push({
        x: Math.round(120 + s * 42 + i * 7 + Math.sin(i * 0.45) * 18),
        y: Math.round(160 + i * 16 + Math.cos(i * 0.35 + s) * 22),
        w: 13
      });
    }
    denseStrokes.push({ tool: s % 3 === 0 ? 'shu' : 'sumi', size: 13, points: pts });
  }

  const richState = {
    artworkTitle: '舞い上がる紅龍',
    pinkSplashed: true,
    rotation: 270,
    signatureMode: 'stamp',
    stampText: '雅',
    stampStyle: 'hakubun',
    signaturePos: 'left',
    splatOpts: { power: 2, dir: 3 },
    quizAuthorHint: '伝説の生き物',
    strokes: denseStrokes
  };

  const v2Str = config.encodeQuizPayload(richState);
  const v3Str = await config.encodeQuizPayloadV3Async(richState);
  const decodedV3 = await config.decodeQuizPayloadAnyAsync(v3Str);

  assert(
    v3Str.startsWith('v3.') && v3Str.length < v2Str.length * 0.72,
    `V3 deflate-raw binary codec significantly shortens dense quiz URLs (V3=${v3Str.length} vs V2=${v2Str.length})`
  );
  assert(
    !v3Str.includes('舞い上がる紅龍') && !v3Str.includes('伝説の生き物'),
    'V3 quiz URL payload conceals both artworkTitle and quizAuthorHint'
  );
  assert(
    decodedV3 &&
    decodedV3.title === '舞い上がる紅龍' &&
    decodedV3.pink === true &&
    decodedV3.rotation === 270 &&
    decodedV3.stampText === '雅' &&
    decodedV3.stampStyle === 'hakubun' &&
    decodedV3.signaturePos === 'left' &&
    decodedV3.splatOpts.power === 2 &&
    decodedV3.splatOpts.dir === 3 &&
    decodedV3.quizAuthorHint === '伝説の生き物' &&
    decodedV3.strokes.length === denseStrokes.length &&
    decodedV3.strokes[0].tool === 'shu',
    'decodeQuizPayloadAnyAsync faithfully roundtrips all V3 fields and strokes'
  );

  // Also confirm universal async decoder handles V2 seamlessly
  const decodedV2ViaAsync = await config.decodeQuizPayloadAnyAsync(v2Str);
  assert(
    decodedV2ViaAsync && decodedV2ViaAsync.title === '舞い上がる紅龍' && decodedV2ViaAsync.strokes.length === denseStrokes.length,
    'decodeQuizPayloadAnyAsync remains 100% backward-compatible with V2 payloads'
  );
}

// 18. Security Hardening, XSS Defense, Decompression Bomb & Storage Sanitization Checks
async function runSecurityHardeningChecks() {
  const zlib = require('zlib');

  // Decompression bomb (1MB zeros compressed to ~1KB) must be blocked by MAX_INFLATED_BYTES (256KB)
  const bombBuf = Buffer.alloc(1024 * 1024, 0);
  const compressedBomb = zlib.deflateRawSync(bombBuf);
  const bombB64Url = compressedBomb.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const bombResult = await config.decodeQuizPayloadAnyAsync(`v3.${bombB64Url}`);
  assert(
    bombResult === null,
    'V3 deflate-raw decoder blocks 1MB decompression bomb safely without OOM'
  );

  // Unicode Bidi RLO / control character stripping in untrusted titles & hints
  const bidiState = {
    artworkTitle: '黒\u202E龍\x00\x07テスト',
    quizAuthorHint: '伝説\u202Eの鳥\x1B',
    strokes: [{ tool: 'sumi', size: 12, points: [{ x: 100, y: 100, w: 10 }] }]
  };
  const decodedBidi = config.decodeQuizPayload(config.encodeQuizPayload(bidiState));
  assert(
    decodedBidi && decodedBidi.title === '黒龍テスト' && decodedBidi.quizAuthorHint === '伝説の鳥',
    'Untrusted payload strings strip ASCII control chars and Unicode Bidi overrides'
  );

  // Seed parameter validation bounds [1, 999999]
  assert(
    config.sanitizeSeedParam('123456') === 123456 &&
    config.sanitizeSeedParam('-5') === 0 &&
    config.sanitizeSeedParam('9999999999') === 0 &&
    config.sanitizeSeedParam('NaN') === 0,
    'sanitizeSeedParam enforces safe integer range [1, 999999]'
  );

  // Corrupted / poisoned localStorage gallery & draft sanitization
  const poisonedStorage = {
    store: {
      sumi_mitate_gallery_v1: JSON.stringify([
        {
          id: 'bad',
          seed: 555111,
          title: '<img src=x onerror=alert(1)>\u202E',
          payload: 'v2.AA.A.',
          thumb: 'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+',
          mode: 'evil',
          rotation: 45
        }
      ]),
      sumi_mitate_draft_v1: JSON.stringify({
        seed: 555111,
        rotation: 123,
        mode: 'hacked',
        strokes: [{ tool: '__proto__', size: 9999, points: [{ x: 99999, y: -50, w: NaN }] }]
      })
    },
    getItem(k) { return this.store[k] || null; },
    setItem(k, v) { this.store[k] = v; },
    removeItem(k) { delete this.store[k]; }
  };
  const safeGallery = config.loadGalleryFromStorage(poisonedStorage);
  assert(
    safeGallery.length === 1 &&
    safeGallery[0].thumb === '' &&
    safeGallery[0].mode === 'free' &&
    safeGallery[0].rotation === 0 &&
    !safeGallery[0].title.includes('\u202E'),
    'loadGalleryFromStorage rejects SVG/unsafe thumbnails and sanitizes untrusted gallery entries'
  );
  const safeDraft = config.loadDraftFromStorage(poisonedStorage);
  assert(
    safeDraft &&
    safeDraft.rotation === 0 &&
    safeDraft.mode === 'free' &&
    safeDraft.strokes[0].tool === 'sumi' &&
    safeDraft.strokes[0].size === 80 &&
    safeDraft.strokes[0].points[0].x === config.CANVAS_SIZE &&
    safeDraft.strokes[0].points[0].y === 0,
    'loadDraftFromStorage sanitizes poisoned tools, out-of-range coordinates, and invalid sizes'
  );

  // Zero innerHTML / document.write / eval / inline scripts / inline styles / SVG upload accept
  const fs = require('fs');
  const path = require('path');
  const htmlSrc = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const jsFiles = fs.readdirSync(path.join(__dirname, '..', 'js')).filter((f) => f.endsWith('.js'));
  const allJs = jsFiles.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')).join('\n');
  assert(
    !/<script(?![^>]*\bsrc=)[^>]*>/i.test(htmlSrc) &&
    !/\sstyle\s*=/i.test(htmlSrc) &&
    !/\son[a-z]+\s*=/i.test(htmlSrc) &&
    !/accept="[^"]*svg/i.test(htmlSrc),
    'index.html has zero inline scripts, zero inline style attributes, zero inline event handlers, and excludes SVG uploads'
  );
  assert(
    !/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new\s+Function)\b/.test(allJs),
    'All client js/*.js modules contain zero innerHTML, outerHTML, insertAdjacentHTML, document.write, eval, or new Function sinks'
  );
}

// 19. V10 Bugfix, Refactor & Optimization Regression Suite
async function runV10AuditChecks() {
  const fs = require('fs');
  const path = require('path');
  const brushMod = require('../js/brush-engine.js');

  // 19a. Gallery in-place rename via replaceId (no duplicate cards created)
  const storeMap = new Map();
  const mockStore = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: (k) => storeMap.delete(k)
  };
  const strokeStub = [{ tool: 'sumi', size: 13, points: [{ x: 120, y: 120, w: 12 }, { x: 190, y: 170, w: 10 }] }];
  const firstSave = config.saveArtworkToGalleryWithStatus(
    { seed: 424242, rotation: 0, pinkSplashed: false, artworkTitle: '初号鳳凰', mode: 'free', signatureMode: 'none', strokes: strokeStub },
    'data:image/jpeg;base64,AAA=',
    mockStore
  );
  const secondSave = config.saveArtworkToGalleryWithStatus(
    { seed: 424242, rotation: 0, pinkSplashed: false, artworkTitle: '改名鳳凰', mode: 'free', signatureMode: 'stamp', stampText: '見立', strokes: strokeStub },
    'data:image/jpeg;base64,BBB=',
    mockStore,
    firstSave.entryId
  );
  assert(
    firstSave.saved &&
    typeof firstSave.entryId === 'string' &&
    secondSave.saved &&
    typeof secondSave.entryId === 'string' &&
    secondSave.entryId !== firstSave.entryId &&
    secondSave.items.length === 1 &&
    secondSave.items[0].id === secondSave.entryId &&
    secondSave.items[0].title === '改名鳳凰' &&
    secondSave.items[0].stampText === '見立',
    'saveArtworkToGalleryWithStatus updates existing gallery entry in place when replaceId is passed (no duplicates on rename)'
  );

  // 19b. Splatter command LRU cache (hits across <= 8 seeds, evicts oldest past 8)
  const s1 = splatModule.buildSplatterDrawCommands(900001, false);
  const s2 = splatModule.buildSplatterDrawCommands(900002, false);
  const s3 = splatModule.buildSplatterDrawCommands(900003, true);
  assert(
    splatModule.buildSplatterDrawCommands(900001, false) === s1 &&
    splatModule.buildSplatterDrawCommands(900002, false) === s2 &&
    splatModule.buildSplatterDrawCommands(900003, true) === s3,
    'buildSplatterDrawCommands LRU cache retains multiple recent seeds simultaneously'
  );
  for (let k = 0; k < 10; k++) {
    splatModule.buildSplatterDrawCommands(910000 + k, false);
  }
  const s1Evicted = splatModule.buildSplatterDrawCommands(900001, false);
  assert(
    s1Evicted !== s1 && s1Evicted.length === s1.length,
    'buildSplatterDrawCommands LRU cache evicts entries past 8-slot bound while preserving deterministic output'
  );

  // 19c. BrushEngine deferComposite + flushBufferedInk batching
  const makeStubCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    drawImageCalls: 0,
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    createPattern() { return null; },
    createRadialGradient() { return { addColorStop() {} }; },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    closePath() {},
    fill() {},
    stroke() {},
    drawImage() { this.drawImageCalls++; }
  });
  const makeStubCanvas = () => {
    const ctx = makeStubCtx();
    return { width: 900, height: 900, _ctx: ctx, getContext: () => ctx };
  };
  const prevDocument = global.document;
  global.document = { createElement: () => makeStubCanvas() };
  try {
    const drawCanvas = makeStubCanvas();
    const fxCanvas = makeStubCanvas();
    const be = new brushMod.BrushEngine(drawCanvas, fxCanvas, null);
    const pts = [
      { x: 100, y: 120, w: 14 },
      { x: 130, y: 135, w: 12 },
      { x: 170, y: 155, w: 10 }
    ];
    be.renderLiveSplineStep([pts[0]], 'sumi', drawCanvas._ctx, 0, true);
    be.renderLiveSplineStep([pts[0], pts[1]], 'sumi', drawCanvas._ctx, 33, true);
    be.renderLiveSplineStep(pts, 'sumi', drawCanvas._ctx, 77, true);
    const drawsBeforeFlush = drawCanvas._ctx.drawImageCalls;
    const flushed = be.flushBufferedInk(drawCanvas._ctx);
    const drawsAfterFlush = drawCanvas._ctx.drawImageCalls;
    const secondFlush = be.flushBufferedInk(drawCanvas._ctx);
    assert(
      drawsBeforeFlush === 0 && flushed === true && drawsAfterFlush > 0 && secondFlush === false,
      'BrushEngine deferComposite defers Washi-tooth compositing until flushBufferedInk() is called once per frame'
    );

    const widthWrites = [];
    let wVal = config.CANVAS_SIZE;
    Object.defineProperty(fxCanvas, 'width', {
      get() { return wVal; },
      set(v) { widthWrites.push(v); wVal = v; }
    });
    be.clearFxCanvas();
    assert(
      widthWrites.length === 2 && widthWrites[0] === 1 && widthWrites[1] === config.CANVAS_SIZE,
      'BrushEngine.clearFxCanvas forces backing-store reallocation (1 -> CANVAS_SIZE) to prevent stale GPU frames'
    );
  } finally {
    global.document = prevDocument;
  }

  // 19d. CSS selector integrity & showcase/playing defensive rules
  const cssSrc = fs.readFileSync(path.join(__dirname, '../css/styles.css'), 'utf8');
  assert(
    !cssSrc.includes('.idle-mode-btn') &&
    !cssSrc.includes('.title-editorial-panel') &&
    !cssSrc.includes('.quiz-author-hint-input') &&
    !cssSrc.includes('.tool-dot.sumi') &&
    !cssSrc.includes('.tool-dot.usuzumi') &&
    cssSrc.includes('body:not([data-state="playing"]) .rotation-indicator-pill') &&
    cssSrc.includes('body[data-state="playing"] #fxCanvas'),
    'css/styles.css removes dead/mismatched selectors and enforces playing/showcase layer isolation'
  );
  // 19e. White correction brush uses exact untouched Washi pattern (strokes + single-tap dots)
  const whiteRecorded = { strokes: [], fills: [] };
  const whiteMockCtx = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    closePath() {},
    stroke() { whiteRecorded.strokes.push(this.strokeStyle); },
    fill() { whiteRecorded.fills.push(this.fillStyle); }
  };
  const exactWashiSentinel = { kind: 'EXACT_WASHI_PATTERN' };
  const oldBrightSentinel = { kind: 'OLD_BRIGHT_WHITE' };
  brushMod.renderStrokeSegment(
    whiteMockCtx, 'white',
    { x: 120, y: 120, w: 14 }, { x: 180, y: 150, w: 14 }, 14,
    oldBrightSentinel, exactWashiSentinel, null, null, null
  );
  brushMod.renderStrokeSegment(
    whiteMockCtx, 'white',
    { x: 200, y: 200, w: 10 }, { x: 200, y: 200, w: 10 }, 10,
    oldBrightSentinel, exactWashiSentinel, null, null, null
  );
  assert(
    whiteRecorded.strokes.length === 2 &&
    whiteRecorded.strokes.every((s) => s === exactWashiSentinel) &&
    whiteRecorded.fills.length === 2 &&
    whiteRecorded.fills.every((f) => f === exactWashiSentinel),
    'White correction brush prefers exact coordinate-aligned washiPattern for both strokes and single-tap dots'
  );

  // 19f. UX Polish Items 1, 2, 4: Keyboard shortcuts, live brush cursor diameter, multi-touch undo/redo gesture
  const canvasCtrlMod = require('../js/canvas-controller.js');
  const expectedTools = [
    ['1', 'sumi'],
    ['2', 'usuzumi'],
    ['3', 'shu'],
    ['4', 'gold'],
    ['5', 'white'],
    ['6', 'eraser']
  ];
  assert(
    expectedTools.every(([key, tool]) => {
      const res = config.resolveDrawingKeyboardShortcut(key, '', 13);
      return res && res.type === 'tool' && res.tool === tool;
    }),
    'resolveDrawingKeyboardShortcut maps keys 1-6 to sumi, usuzumi, shu, gold, white, eraser'
  );

  const stepDown1 = config.resolveDrawingKeyboardShortcut('[', 'BracketLeft', 13);
  const stepDownClamp = config.resolveDrawingKeyboardShortcut('[', 'BracketLeft', 3);
  const stepUp1 = config.resolveDrawingKeyboardShortcut(']', 'BracketRight', 13);
  const stepUpClamp = config.resolveDrawingKeyboardShortcut(']', 'BracketRight', 26);
  const unknownKey = config.resolveDrawingKeyboardShortcut('q', 'KeyQ', 13);
  assert(
    stepDown1 && stepDown1.type === 'size' && stepDown1.size === 6 &&
    stepDownClamp && stepDownClamp.type === 'size' && stepDownClamp.size === 3 &&
    stepUp1 && stepUp1.type === 'size' && stepUp1.size === 26 &&
    stepUpClamp && stepUpClamp.type === 'size' && stepUpClamp.size === 26 &&
    unknownKey === null,
    'resolveDrawingKeyboardShortcut steps brush sizes [3, 6, 13, 26] with clamping and ignores unrelated keys'
  );

  assert(
    canvasCtrlMod.evaluateMultiTouchTapGesture({ startTime: 1000, maxCount: 2, moved: false }, 1140) === 'undo' &&
    canvasCtrlMod.evaluateMultiTouchTapGesture({ startTime: 1000, maxCount: 3, moved: false }, 1180) === 'redo' &&
    canvasCtrlMod.evaluateMultiTouchTapGesture({ startTime: 1000, maxCount: 2, moved: true }, 1120) === null &&
    canvasCtrlMod.evaluateMultiTouchTapGesture({ startTime: 1000, maxCount: 2, moved: false }, 1450) === null &&
    canvasCtrlMod.evaluateMultiTouchTapGesture({ startTime: 1000, maxCount: 3, moved: false }, 1500) === null,
    'evaluateMultiTouchTapGesture distinguishes crisp 2-finger Undo and 3-finger Redo taps from pinch/pan and slow holds'
  );

  assert(
    Math.abs(canvasCtrlMod.computeBrushCursorDiameterPx(26, 'sumi', 450, false, 1) - 13) < 0.01 &&
    Math.abs(canvasCtrlMod.computeBrushCursorDiameterPx(26, 'sumi', 450, true, 2) - 26) < 0.01 &&
    Math.abs(canvasCtrlMod.computeBrushCursorDiameterPx(20, 'eraser', 900, false, 1) - 23) < 0.01 &&
    canvasCtrlMod.computeBrushCursorDiameterPx(3, 'sumi', 450, false, 1) === 8,
    'computeBrushCursorDiameterPx scales accurately by viewport width, zoom scale, eraser 1.15x factor, and 8px minimum'
  );

  // 19g. Usability Items 2, 3, 4: 0-key zoom reset, Shift/middle-button quick pan, hybrid tap/hold compare toggle
  const resetZoomRes = config.resolveDrawingKeyboardShortcut('0', 'Digit0', 13);
  const numpadResetRes = config.resolveDrawingKeyboardShortcut('0', 'Numpad0', 13);
  assert(
    resetZoomRes && resetZoomRes.type === 'resetZoom' &&
    numpadResetRes && numpadResetRes.type === 'resetZoom',
    'resolveDrawingKeyboardShortcut maps 0 / Digit0 / Numpad0 to resetZoom'
  );

  assert(
    config.evaluateComparePointerRelease(95, false) === true &&
    config.evaluateComparePointerRelease(110, true) === false &&
    config.evaluateComparePointerRelease(420, false) === false &&
    config.evaluateComparePointerRelease(420, true) === false,
    'evaluateComparePointerRelease toggles lock on crisp tap (<260ms) and releases cleanly on press-and-hold (>=260ms)'
  );

  assert(
    canvasCtrlMod.shouldStartQuickPan({ pointerType: 'mouse', button: 0, shiftKey: true }, { zoomActive: false, zoomDragMode: false }) === false &&
    canvasCtrlMod.shouldStartQuickPan({ pointerType: 'mouse', button: 0, shiftKey: true }, { zoomActive: true, zoomDragMode: false }) === true &&
    canvasCtrlMod.shouldStartQuickPan({ pointerType: 'mouse', button: 1, shiftKey: false }, { zoomActive: true, zoomDragMode: false }) === true &&
    canvasCtrlMod.shouldStartQuickPan({ pointerType: 'mouse', button: 0, shiftKey: false }, { zoomActive: true, zoomDragMode: false }) === false &&
    canvasCtrlMod.shouldStartQuickPan({ pointerType: 'touch', button: 0, shiftKey: true }, { zoomActive: true, zoomDragMode: false }) === false &&
    canvasCtrlMod.shouldStartQuickPan({ pointerType: 'touch', button: 0, shiftKey: false }, { zoomActive: true, zoomDragMode: true }) === true,
    'shouldStartQuickPan enables PC Shift+drag and middle-button drag only while zoomed without interfering with touch drawing'
  );
}

runV3CodecChecks()
  .then(() => runSecurityHardeningChecks())
  .then(() => runV10AuditChecks())
  .then(() => runServerChecks())
  .then(() => {
    console.log(`\nResults: ${passed} passed, ${failed} failed.`);
    if (failed > 0) {
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error('Test error:', err);
    process.exit(1);
  });


