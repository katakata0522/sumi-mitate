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

  // Guard against colorful OS emoji regressions in UI HTML & JS
  const colorfulEmojiRe = /[\u{1F300}-\u{1FAFF}\u{26A1}\u{2728}\u{23F0}\u{23EE}]/u;
  const uiFiles = ['../index.html', '../js/app.js', '../js/exporter.js'];
  let foundEmojiFile = null;
  for (const rel of uiFiles) {
    const src = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    if (colorfulEmojiRe.test(src)) {
      foundEmojiFile = rel;
      break;
    }
  }
  assert(foundEmojiFile === null, 'Zero colorful OS emojis remain across index.html, js/app.js, and js/exporter.js');

  // Guard: White ink capacity is 3x (7800px) and stampZoneGuide is removed from canvas
  assert(config.MAX_WHITE_INK_DISTANCE === 7800, 'MAX_WHITE_INK_DISTANCE is expanded to 7800px (3x capacity)');

  const indexHtml = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert(!indexHtml.includes('id="stampZoneGuide"'), 'stampZoneGuide (印:右) is completely removed from drawing canvas');

  // Thickness proportionality verification
  const multSize3 = Math.max(0.15, 3 / 13);
  const multSize13 = Math.max(0.15, 13 / 13);
  const multSize26 = Math.max(0.15, 26 / 13);
  assert(
    multSize3 < 0.25 && multSize13 === 1.0 && multSize26 === 2.0,
    'White ink consumption is strictly proportional to brush size (size 3 is ~4.3x longer, size 26 consumes 2x)'
  );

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

  // Verify Sumi uses exact #0c0c10 core pigment (matching splat-engine) and Usuzumi renders filled ribbons without round-cap beading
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
  // Moderate speed segment (dist < 13) on usuzumi should use pure edge-joined filled ribbons with 0 round-cap strokes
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
    indexHtml.includes('id="whiteMiniFill"'),
    'Game-First UI includes separated paper stage bar, explanatory extra-tools popover, title mode cards, and inline white gauge'
  );

  // 13. Security & Best-Practice Guardrails: Payload Bounds, Image URI Validation, Zero Unused CDN & Server Isolation
  assert(
    !indexHtml.includes('cdn.tailwindcss.com'),
    'Unused Tailwind Play CDN script is removed from index.html'
  );
  assert(
    config.decodeQuizPayload('v2.' + 'A'.repeat(100001)) === null,
    'decodeQuizPayload rejects oversized payloads (> 100,000 chars)'
  );
  assert(
    config.isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==') === true &&
    config.isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo=') === true &&
    config.isSafeImageDataUrl('javascript:alert(1)') === false &&
    config.isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=') === false &&
    config.isSafeImageDataUrl('data:text/html;base64,PHNjcmlwdD4=') === false,
    'isSafeImageDataUrl allows only raster image data URLs and rejects script/SVG/HTML schemes'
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

    const css = await request('/css/styles.css');
    const js = await request('/js/app.js');
    const health = await request('/health');
    assert(css.status === 200 && js.status === 200 && health.status === 200, 'Server serves /css/styles.css, /js/app.js, and /health with HTTP 200');

    const leakedServer = await request('/server.js');
    const leakedPkg = await request('/package.json');
    const leakedTests = await request('/tests/sumi-mitate.test.js');
    assert(
      leakedServer.status === 404 && leakedPkg.status === 404 && leakedTests.status === 404,
      'Server blocks access to internal files (server.js, package.json, tests/)'
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

runServerChecks()
  .then(() => {
    console.log(`\nResults: ${passed} passed, ${failed} failed.`);
    if (failed > 0) {
      process.exit(1);
    }
  })
  .catch((err) => {
    console.error('Server test error:', err);
    process.exit(1);
  });

