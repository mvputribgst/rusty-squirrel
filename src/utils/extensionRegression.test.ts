import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {
  buildExtensionZipEntries,
  generateExtensionFiles,
} from './extensionGenerator';
import {
  filterAndSortDiagnosticBatches,
  fromFirestoreRestDocument,
  SlidingWindowRateLimiter,
  summarizeDiagnosticBatches,
  toFirestoreLogBatchFields,
  verifyIngestToken,
} from './logApiCore';
import {
  buildExtensionRedactorSnippet,
  extractDiagnosticCodes,
  redactDiagnosticText,
  redactDiagnosticUrl,
  sanitizeBrowserInfo,
  sanitizeDiagnosticBatchInput,
  shortPseudonym,
} from './logRedactor';
import fs from 'node:fs';
import { generateExtensionPngIcon, pngBytesToDataUrl } from './pngGenerator';
import {
  canShortCircuitStoryHook,
  DEFAULT_FOLDER_SETTINGS,
  selectCurrentStorySlide,
} from './rustEngine';
import { crc32, createZipArchive } from './zipBuilder';

// ============================================================================
// 1. Binary Builders: zipBuilder.ts & pngGenerator.ts
// ============================================================================

test('zipBuilder: crc32 matches IEEE 802.3 standard vector and createZipArchive emits valid PKZIP structure', () => {
  const stdVec = new TextEncoder().encode('123456789');
  assert.equal(crc32(stdVec), 0xcbf43926);

  const sampleText = 'Rusty Squirrel ZIP integrity payload';
  const sampleBin = new Uint8Array([0, 1, 2, 3, 254, 255]);
  const archive = createZipArchive([
    { path: 'folder/hello.txt', content: sampleText },
    { path: 'folder/data.bin', content: sampleBin },
  ]);

  // Local file header magic PK\x03\x04
  assert.equal(archive[0], 0x50);
  assert.equal(archive[1], 0x4b);
  assert.equal(archive[2], 0x03);
  assert.equal(archive[3], 0x04);

  // End of Central Directory (EOCD) magic PK\x05\x06 at tail (22 bytes)
  const eocdOffset = archive.length - 22;
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2, 'entry count on disk');
  assert.equal(view.getUint16(eocdOffset + 10, true), 2, 'total entry count');

  // Verify central directory magic at declared offset
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(cdOffset, true), 0x02014b50);

  // Verify uncompressed file text appears intact
  const ascii = new TextDecoder().decode(archive);
  assert.ok(ascii.includes('folder/hello.txt'));
  assert.ok(ascii.includes(sampleText));
});

test('pngGenerator: emits valid PNG signature, IHDR dimensions, IDAT/IEND chunks, and base64 data URL', () => {
  for (const size of [16, 48, 128]) {
    const png = generateExtensionPngIcon(size);
    // PNG magic: 89 50 4E 47 0D 0A 1A 0A
    assert.deepEqual(Array.from(png.slice(0, 8)), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    // IHDR chunk type at offset 12..16
    assert.equal(new TextDecoder().decode(png.slice(12, 16)), 'IHDR');
    assert.equal(view.getUint32(16, false), size, `width=${size}`);
    assert.equal(view.getUint32(20, false), size, `height=${size}`);
    // IEND chunk at end (12 bytes: length 0, 'IEND', CRC)
    assert.equal(new TextDecoder().decode(png.slice(png.length - 8, png.length - 4)), 'IEND');
  }

  const dataUrl = pngBytesToDataUrl(generateExtensionPngIcon(16));
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
  assert.ok(dataUrl.length > 64);
});

// ============================================================================
// 2. Exhaustive Extension Package Integrity & Telemetry Injection Audit
// ============================================================================

test('extension package audit: every generated JS file compiles in vm.Script, manifest assets exist, and telemetry secret stays isolated', () => {
  const defaultFiles = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const fileMap = new Map(defaultFiles.map((f) => [f.path, f]));

  const requiredJsFiles = [
    'background.js',
    'ig_hook.js',
    'content.js',
    'wa_hook.js',
    'wa_content.js',
    'fb_hook.js',
    'fb_content.js',
    'th_hook.js',
    'th_content.js',
    'x_hook.js',
    'x_content.js',
    'tt_hook.js',
    'tt_content.js',
    'popup.js',
    'options.js',
    'scanner.js',
  ];

  for (const jsPath of requiredJsFiles) {
    const entry = fileMap.get(jsPath);
    assert.ok(entry, `Expected generated file ${jsPath}`);
    assert.doesNotThrow(
      () => new vm.Script(entry.content, { filename: jsPath }),
      `${jsPath} must parse cleanly without syntax errors`
    );
  }

  // Manifest checks: Instagram-only default host_permissions, all referenced icons/scripts present
  const manifest = JSON.parse(fileMap.get('manifest.json')!.content) as {
    host_permissions: string[];
    optional_host_permissions: string[];
    icons: Record<string, string>;
    background: { service_worker: string };
    content_scripts: { js: string[] }[];
  };

  assert.deepEqual(manifest.host_permissions, [
    'https://www.instagram.com/*',
    'https://*.cdninstagram.com/*',
    'https://*.fbcdn.net/*',
  ]);
  assert.ok(manifest.optional_host_permissions.includes('https://web.whatsapp.com/*'));
  assert.ok(manifest.optional_host_permissions.includes('https://*.facebook.com/*'));
  assert.ok(manifest.optional_host_permissions.includes('https://*.threads.com/*'));
  assert.ok(manifest.optional_host_permissions.includes('https://*.x.com/*'));
  assert.ok(manifest.optional_host_permissions.includes('https://*.tiktok.com/*'));

  assert.ok(fileMap.has(manifest.background.service_worker));
  for (const cs of manifest.content_scripts) {
    for (const js of cs.js) assert.ok(fileMap.has(js), `Missing content script ${js}`);
  }

  const zipEntries = buildExtensionZipEntries(DEFAULT_FOLDER_SETTINGS);
  const zipPaths = new Set(zipEntries.map((z) => z.path));
  for (const iconRel of Object.values(manifest.icons)) {
    assert.ok(zipPaths.has(`rusty-squirrel-extension/${iconRel}`), `Missing icon ${iconRel} in ZIP`);
  }

  // Zero hardcoded secrets when telemetryConfig is omitted
  const defaultBg = fileMap.get('background.js')!.content;
  assert.ok(defaultBg.includes('"endpointUrl":""') && defaultBg.includes('"ingestToken":""'));

  // Clean zero-config injection when telemetryConfig IS supplied server-side
  const injectedFiles = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS, '1.20.0', {
    endpointUrl: 'https://rusty.example.app/api/debug-logs/ingest',
    ingestToken: 'rs_ing_test_token_1234567890abcdef',
  });
  const injectedBg = injectedFiles.find((f) => f.path === 'background.js')!.content;
  assert.ok(injectedBg.includes('https://rusty.example.app/api/debug-logs/ingest'));
  assert.ok(injectedBg.includes('rs_ing_test_token_1234567890abcdef'));
  assert.doesNotThrow(() => new vm.Script(injectedBg, { filename: 'background.injected.js' }));

  // All 6 platform content scripts wire manual & auto-error RUSTY_SQUIRREL_SEND_DEBUG_LOG
  for (const dockFile of [
    'content.js',
    'wa_content.js',
    'fb_content.js',
    'th_content.js',
    'x_content.js',
    'tt_content.js',
    'options.js',
  ]) {
    const code = fileMap.get(dockFile)!.content;
    assert.ok(
      code.includes('RUSTY_SQUIRREL_SEND_DEBUG_LOG'),
      `${dockFile} must wire RUSTY_SQUIRREL_SEND_DEBUG_LOG`
    );
  }
});

// ============================================================================
// 3. Runtime VM Sandbox Tests for All 6 MAIN-World Hooks + Highlight Gating
// ============================================================================

function createWindowSandbox(href: string) {
  const listeners = new Map<string, ((ev: unknown) => void)[]>();
  const postedMessages: unknown[] = [];

  class FakeXHR {
    status = 200;
    responseType = '';
    responseText = '';
    response: unknown = null;
    private url = '';
    private loadListeners: (() => void)[] = [];
    open(_method: string, url: string) {
      this.url = url;
    }
    addEventListener(type: string, fn: () => void) {
      if (type === 'load') this.loadListeners.push(fn);
    }
    send() {
      for (const fn of this.loadListeners) fn();
    }
    get _url() {
      return this.url;
    }
  }

  const fakeDoc = {
    querySelectorAll: () => [],
    querySelector: () => null,
    getElementById: () => null,
    scripts: [],
  };

  const sandboxWindow: Record<string, unknown> = {
    location: new URL(href),
    document: fakeDoc,
    XMLHttpRequest: FakeXHR,
    URL,
    Blob,
    Response,
    TextDecoder,
    Uint8Array,
    ArrayBuffer,
    Map,
    Set,
    WeakMap,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Number,
    String,
    Object,
    Array,
    console,
    setTimeout,
    clearTimeout,
    fetch: async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
    addEventListener(type: string, fn: (ev: unknown) => void) {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    },
    postMessage(msg: unknown) {
      postedMessages.push(msg);
      const list = listeners.get('message') || [];
      for (const fn of list) {
        fn({ source: sandboxWindow, data: msg });
      }
    },
  };
  const ctx = vm.createContext(sandboxWindow);
  const vmGlobal = vm.runInContext('this', ctx) as Record<string, unknown>;
  vmGlobal.window = vmGlobal;
  vmGlobal.self = vmGlobal;
  vmGlobal.globalThis = vmGlobal;

  vmGlobal.postMessage = (msg: unknown) => {
    postedMessages.push(msg);
    const list = listeners.get('message') || [];
    for (const fn of list) {
      fn({ source: vmGlobal, data: msg });
    }
  };

  return {
    ctx,
    sandbox: vmGlobal,
    postedMessages,
    dispatchMessage(data: unknown) {
      const list = listeners.get('message') || [];
      for (const fn of list) {
        fn({ source: vmGlobal, data });
      }
    },
  };
}

test('ig_hook.js runtime vm sandbox: regular Story never leaks into Highlight query; Polaris GraphQL Highlight indexes cleanly', async () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const igHookCode = files.find((f) => f.path === 'ig_hook.js')!.content;

  const { ctx, sandbox, postedMessages, dispatchMessage } = createWindowSandbox(
    'https://www.instagram.com/stories/highlights/17999999999999999/'
  );

  let mockFetchPayload: unknown = {};
  sandbox.fetch = async () =>
    new Response(JSON.stringify(mockFetchPayload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  vm.runInContext(igHookCode, ctx, { filename: 'ig_hook.js' });
  const wrappedFetch = sandbox.fetch as (url: string) => Promise<Response>;

  // 1. Feed a regular active Story reel for user "alice"
  mockFetchPayload = {
    reels_media: [
      {
        id: '123456',
        user: { username: 'alice', pk: '123456' },
        items: [
          {
            pk: '900001',
            id: '900001_123456',
            media_type: 1,
            taken_at: 1730000000,
            image_versions2: {
              candidates: [{ url: 'https://scontent.cdninstagram.com/story_alice.jpg', width: 1080, height: 1920 }],
            },
          },
        ],
      },
    ],
  };
  await wrappedFetch('https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=123456');
  await new Promise((r) => setTimeout(r, 20));

  // Querying Highlight 17999999999999999 MUST NOT leak alice's regular Story!
  postedMessages.length = 0;
  dispatchMessage({
    type: 'RUSTY_IG_INSPECT_STORY_REQ',
    reqId: 'req_no_leak',
    isHighlight: true,
    highlightId: '17999999999999999',
    username: 'alice',
  });
  const noLeakResp = postedMessages.find(
    (m) => (m as { type?: string; reqId?: string })?.type === 'RUSTY_IG_INSPECT_STORY_RES' &&
      (m as { reqId?: string })?.reqId === 'req_no_leak'
  ) as { items?: unknown[] } | undefined;
  assert.ok(noLeakResp, 'Expected RUSTY_IG_INSPECT_STORY_RES response');
  assert.equal(noLeakResp.items?.length || 0, 0, 'Regular Story must never leak into Highlight query');

  // 2. Feed a Polaris GraphQL Highlight reel via /api/graphql
  mockFetchPayload = {
    data: {
      xdt_api__v1__feed__reels_media: {
        reels_media: [
          {
            id: 'highlight:17999999999999999',
            title: 'Japan Trip',
            user: { username: 'alice' },
            items: [
              {
                pk: '777888999',
                id: '777888999_123456',
                media_type: 1,
                taken_at: 1731000000,
                image_versions2: {
                  candidates: [
                    { url: 'https://scontent.cdninstagram.com/hl_tokyo_hd.jpg', width: 1080, height: 1920 },
                  ],
                },
              },
            ],
          },
        ],
      },
    },
  };
  await wrappedFetch('https://www.instagram.com/api/graphql');
  await new Promise((r) => setTimeout(r, 20));

  postedMessages.length = 0;
  dispatchMessage({
    type: 'RUSTY_IG_INSPECT_STORY_REQ',
    reqId: 'req_hl_hit',
    isHighlight: true,
    highlightId: '17999999999999999',
    username: 'alice',
  });
  const hlHitResp = postedMessages.find(
    (m) => (m as { type?: string; reqId?: string })?.type === 'RUSTY_IG_INSPECT_STORY_RES' &&
      (m as { reqId?: string })?.reqId === 'req_hl_hit'
  ) as { items?: { id: string; url: string }[]; title?: string } | undefined;
  assert.ok(hlHitResp, 'Expected Highlight hit response');
  assert.equal(hlHitResp.items?.length, 1);
  assert.equal(hlHitResp.items?.[0].url, 'https://scontent.cdninstagram.com/hl_tokyo_hd.jpg');
});

test('canShortCircuitStoryHook gating matrix prevents partial Fiber hits, partial Hoard All caches, or video poster hijacks', () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const contentJs = files.find((f) => f.path === 'content.js')!.content;

  // Verify the single-source engine + wrapper emitted inside content.js executes cleanly in VM
  const engineStart = contentJs.indexOf('const __RS_STORY_ENGINE =');
  const engineEnd = contentJs.indexOf('const __RS_CAROUSEL_REVIEW_ENGINE =');
  assert.ok(engineStart !== -1 && engineEnd > engineStart, 'Expected emitted __RS_STORY_ENGINE inside content.js');
  const engineSnippet = contentJs.slice(engineStart, engineEnd);

  const wrapperIdx = contentJs.lastIndexOf('function canShortCircuitStoryHook(');
  assert.ok(wrapperIdx > engineEnd, 'Expected canShortCircuitStoryHook wrapper after __RS_STORY_ENGINE in content.js');
  const fnMatch = contentJs.slice(wrapperIdx).match(/^function canShortCircuitStoryHook\([\s\S]*?\n  \}/);
  assert.ok(fnMatch, 'Expected canShortCircuitStoryHook wrapper inside generated content.js');

  let visibleVideo = false;
  const ctx: Record<string, unknown> = {
    URL,
    findVisibleStoryVideo: () => (visibleVideo ? {} : null),
  };
  vm.runInNewContext(`${engineSnippet}\n${fnMatch[0]}\nthis.fn = canShortCircuitStoryHook;`, ctx);
  const canShortCircuit = ctx.fn as (
    items: Record<string, unknown>[],
    source: string,
    effectiveMediaId: string,
    downloadAll: boolean,
    expectedSlideCount?: number
  ) => boolean;

  // Single-slide Fiber hit must NEVER short-circuit Hoard All
  visibleVideo = false;
  assert.equal(
    canShortCircuit([{ id: '1', pk: '1', format: 'photo', url: 'https://cdn.example/1.jpg' }], 'hook_react_fiber', '', true),
    false
  );
  // Partial highlight/story cache (2 cached slides when DOM shows 5 progress bars) must NOT short-circuit Hoard All!
  assert.equal(
    canShortCircuit(
      [
        { id: '1', pk: '1', format: 'photo', url: 'https://cdn.example/1.jpg' },
        { id: '2', pk: '2', format: 'photo', url: 'https://cdn.example/2.jpg' },
      ],
      'hook_highlight_cache',
      '',
      true,
      5
    ),
    false
  );
  // Complete highlight cache (5 cached slides matching 5 DOM progress bars) CAN short-circuit Hoard All
  assert.equal(
    canShortCircuit(
      Array.from({ length: 5 }, (_, idx) => ({
        id: String(idx + 1),
        pk: String(idx + 1),
        format: 'photo',
        url: `https://cdn.example/${idx + 1}.jpg`,
      })),
      'hook_highlight_cache',
      '',
      true,
      5
    ),
    true
  );
  // Active video slide with photo-only poster must NOT short-circuit
  visibleVideo = true;
  assert.equal(
    canShortCircuit([{ id: '1', pk: '1', format: 'photo', url: 'https://cdn.example/poster.jpg' }], 'hook_cache', '1', false),
    false
  );
  // Active video slide WITH real video URL CAN short-circuit single Stash
  assert.equal(
    canShortCircuit([{ id: '1', pk: '1', format: 'video', url: 'https://cdn.example/clip.mp4' }], 'hook_cache', '1', false),
    true
  );
  // Missing active mediaId in cached items must NOT short-circuit
  visibleVideo = false;
  assert.equal(
    canShortCircuit([{ id: '1', pk: '1', format: 'photo', url: 'https://cdn.example/1.jpg' }], 'hook_cache', '999', false),
    false
  );
  // Direct TS export from single-source engine matches VM behavior identically
  assert.equal(
    canShortCircuitStoryHook(
      [{ id: '1', pk: '1', format: 'photo', url: 'https://cdn.example/1.jpg' }],
      'hook_highlight_cache',
      '',
      true,
      false,
      4
    ),
    false
  );
});

test('selectCurrentStorySlide preserves click-time Story/Highlight slide even when player auto-advances mid-resolve', () => {
  const slides = [
    {
      id: '101_hl_0',
      pk: '101',
      format: 'photo',
      url: 'https://scontent.cdninstagram.com/v/slide_1_photo.jpg?oh=abc',
      thumbnailUrl: 'https://scontent.cdninstagram.com/v/slide_1_photo.jpg?oh=abc',
    },
    {
      id: '202_hl_1',
      pk: '202',
      format: 'video',
      url: 'https://scontent.cdninstagram.com/v/slide_2_clip.mp4?oh=def',
      thumbnailUrl: 'https://scontent.cdninstagram.com/v/slide_2_poster.jpg?oh=def',
    },
    {
      id: '303_hl_2',
      pk: '303',
      format: 'photo',
      url: 'https://scontent.cdninstagram.com/v/slide_3_photo.jpg?oh=ghi',
      thumbnailUrl: 'https://scontent.cdninstagram.com/v/slide_3_photo.jpg?oh=ghi',
    },
  ];

  // Scenario A: User clicked Stash on video slide #2 (poster token captured at click time),
  // but Story auto-advanced to slide #3 before the API returned. Must still select slide #2!
  const selectedByPosterSnapshot = selectCurrentStorySlide(slides, {
    activeMediaId: '',
    snapshotToken: 'slide_2_poster.jpg',
    liveToken: 'slide_3_photo.jpg',
    snapshotBarIndex: 1,
    snapshotBarCount: 3,
    liveBarIndex: 2,
  });
  assert.equal(selectedByPosterSnapshot.length, 1);
  assert.equal(selectedByPosterSnapshot[0].pk, '202');

  // Scenario B: No poster token available (MSE video without poster), user clicked on slide #2,
  // player auto-advanced to slide #3 during resolve. Click-time progress bar index must win!
  const selectedByBarSnapshot = selectCurrentStorySlide(slides, {
    activeMediaId: '',
    snapshotToken: '',
    liveToken: 'slide_3_photo.jpg',
    snapshotBarIndex: 1,
    snapshotBarCount: 3,
    liveBarIndex: 2,
  });
  assert.equal(selectedByBarSnapshot[0].pk, '202');

  // Scenario C: Exact mediaId from URL always wins first
  const selectedByMediaId = selectCurrentStorySlide(slides, {
    activeMediaId: '303',
    snapshotToken: 'slide_1_photo.jpg',
    snapshotBarIndex: 0,
    snapshotBarCount: 3,
  });
  assert.equal(selectedByMediaId[0].pk, '303');

  // Scenario D: When click snapshot has no signal, falls back cleanly to live DOM token then live bar index
  const selectedByLiveFallback = selectCurrentStorySlide(slides, {
    liveToken: 'slide_3_photo.jpg',
    liveBarIndex: 0,
  });
  assert.equal(selectedByLiveFallback[0].pk, '303');
});

test('modular architecture & single-source engine parity: extensionGenerator stays slim and generated scripts carry zero duplicated mirrors', () => {
  const orchestratorSource = fs.readFileSync('src/utils/extensionGenerator.ts', 'utf8');
  const orchestratorLines = orchestratorSource.split('\n').length;
  assert.ok(
    orchestratorLines < 400,
    `Expected src/utils/extensionGenerator.ts to stay a slim modular orchestrator (<400 lines), got ${orchestratorLines}`
  );

  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  const igHookJs = files.find((f) => f.path === 'ig_hook.js')!.content;

  // Both generated scripts must embed the single-source engine factories
  assert.ok(contentJs.includes('const __RS_STORY_ENGINE ='));
  assert.ok(contentJs.includes('const __RS_CAROUSEL_REVIEW_ENGINE ='));
  assert.ok(igHookJs.includes('const __RS_STORY_HOOK_ENGINE ='));
  assert.ok(contentJs.includes('captureStoryClickSnapshot()'));

  // Emitted single-source Carousel/Review engine in content.js must execute identically in VM
  const crStart = contentJs.indexOf('const __RS_CAROUSEL_REVIEW_ENGINE =');
  const crEnd = contentJs.indexOf("const IG_APP_ID = '936619743392459';");
  assert.ok(crStart !== -1 && crEnd > crStart);
  const crCtx: Record<string, unknown> = {};
  vm.runInNewContext(`${contentJs.slice(crStart, crEnd)}\nthis.engine = __RS_CAROUSEL_REVIEW_ENGINE;`, crCtx);
  const vmEngine = crCtx.engine as {
    decideCarouselWheelNavigation: (input: Record<string, unknown>) => { action: string; preventDefault: boolean; axis: string | null };
    clampDockCoordinates: (l: number, t: number, w: number, h: number, vw: number, vh: number) => { left: number; top: number };
  };
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        vmEngine.decideCarouselWheelNavigation({
          enabled: true,
          deltaY: 0,
          deltaX: 30,
          horizontalDeltaSum: 30,
          hasModifier: false,
          insideMediaStage: true,
          insideScrollableOverlay: false,
          hasNextButton: true,
          hasPrevButton: true,
          nowMs: 2000,
          lastStepAtMs: 0,
          lastDirection: null,
        })
      )
    ),
    { action: 'next', preventDefault: true, axis: 'x' }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(vmEngine.clampDockCoordinates(-50, 9999, 200, 100, 1280, 720))),
    { left: 8, top: 612 }
  );
});

test('wa_hook.js runtime vm sandbox caches blob URLs and responds to RUSTY_WA_READ_BLOB_REQ', async () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const waHookCode = files.find((f) => f.path === 'wa_hook.js')!.content;

  const { ctx, sandbox, postedMessages, dispatchMessage } = createWindowSandbox('https://web.whatsapp.com/');
  const fakeUrl = {
    createObjectURL: () => 'blob:https://web.whatsapp.com/test-status-1',
    revokeObjectURL: () => {},
  };
  sandbox.URL = fakeUrl;
  sandbox.FileReader = class FakeFileReader {
    result: string | null = null;
    onloadend: (() => void) | null = null;
    onload: (() => void) | null = null;
    readAsDataURL() {
      this.result = 'data:image/jpeg;base64,/9j/4AAQ';
      this.onload?.();
      this.onloadend?.();
    }
  };

  vm.runInContext(waHookCode, ctx, { filename: 'wa_hook.js' });
  const blobUrl = (sandbox.URL as { createObjectURL: (b: Blob) => string }).createObjectURL(
    new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })
  );
  assert.equal(blobUrl, 'blob:https://web.whatsapp.com/test-status-1');

  postedMessages.length = 0;
  dispatchMessage({
    type: 'RUSTY_WA_READ_BLOB_REQ',
    reqId: 'wa_req_1',
    url: blobUrl,
  });
  await new Promise((r) => setTimeout(r, 25));

  const res = postedMessages.find(
    (m) => (m as { type?: string; reqId?: string })?.type === 'RUSTY_WA_READ_BLOB_RES' &&
      (m as { reqId?: string })?.reqId === 'wa_req_1'
  ) as { ok?: boolean; mimeType?: string } | undefined;
  assert.ok(res, 'Expected RUSTY_WA_READ_BLOB_RES');
  assert.equal(res.ok, true);
});

test('fb_hook.js, th_hook.js, x_hook.js, and tt_hook.js runtime vm sandboxes sniff media payloads cleanly', async () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);

  // 1. Facebook hook
  {
    const fbCode = files.find((f) => f.path === 'fb_hook.js')!.content;
    const { ctx, sandbox, postedMessages } = createWindowSandbox('https://www.facebook.com/stories/12345/');
    sandbox.fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            node: {
              id: 'story_987654321',
              browser_native_hd_url: 'https://video.xx.fbcdn.net/v/t42/fb_story_hd.mp4',
              browser_native_sd_url: 'https://video.xx.fbcdn.net/v/t42/fb_story_sd.mp4',
              owner: { name: 'FbCreator' },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    vm.runInContext(fbCode, ctx, { filename: 'fb_hook.js' });
    await (sandbox.fetch as (u: string) => Promise<Response>)('https://www.facebook.com/api/graphql/');
    await new Promise((r) => setTimeout(r, 20));
    const idxMsg = postedMessages.find(
      (m) => (m as { type?: string })?.type === 'RUSTY_FB_MEDIA_INDEX'
    ) as { records?: { url?: string }[] } | undefined;
    assert.ok(idxMsg && Array.isArray(idxMsg.records) && idxMsg.records.length > 0, 'fb_hook should emit indexed media');
  }

  // 2. Threads hook
  {
    const thCode = files.find((f) => f.path === 'th_hook.js')!.content;
    const { ctx, sandbox, postedMessages } = createWindowSandbox('https://www.threads.com/@creator/post/C9abc123');
    sandbox.fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            post: {
              code: 'C9abc123',
              pk: '333444555',
              user: { username: 'creator' },
              image_versions2: {
                candidates: [{ url: 'https://scontent.cdninstagram.com/th_photo.jpg', width: 1080, height: 1350 }],
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    vm.runInContext(thCode, ctx, { filename: 'th_hook.js' });
    await (sandbox.fetch as (u: string) => Promise<Response>)('https://www.threads.com/api/graphql');
    await new Promise((r) => setTimeout(r, 20));
    const thMsg = postedMessages.find(
      (m) => (m as { type?: string })?.type === 'RUSTY_TH_MEDIA_BATCH'
    ) as { posts?: unknown[] } | undefined;
    assert.ok(thMsg && Array.isArray(thMsg.posts) && thMsg.posts.length > 0, 'th_hook should emit RUSTY_TH_MEDIA_BATCH');
  }

  // 3. Twitter/X hook
  {
    const xCode = files.find((f) => f.path === 'x_hook.js')!.content;
    const { ctx, sandbox, postedMessages } = createWindowSandbox('https://x.com/rustydev/status/1899999999999999999');
    sandbox.fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            tweetResult: {
              result: {
                rest_id: '1899999999999999999',
                core: { user_results: { result: { legacy: { screen_name: 'rustydev' } } } },
                legacy: {
                  id_str: '1899999999999999999',
                  extended_entities: {
                    media: [
                      {
                        id_str: 'media_1',
                        type: 'video',
                        video_info: {
                          variants: [
                            { bitrate: 832000, content_type: 'video/mp4', url: 'https://video.twimg.com/ext_tw_video/lo.mp4' },
                            { bitrate: 2176000, content_type: 'video/mp4', url: 'https://video.twimg.com/ext_tw_video/hi.mp4' },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    vm.runInContext(xCode, ctx, { filename: 'x_hook.js' });
    await (sandbox.fetch as (u: string) => Promise<Response>)(
      'https://x.com/i/api/graphql/abc123/TweetDetail?variables=%7B%7D'
    );
    await new Promise((r) => setTimeout(r, 20));
    const xMsg = postedMessages.find(
      (m) => (m as { type?: string })?.type === 'RUSTY_X_MEDIA_BATCH'
    ) as { tweets?: { media?: { url: string }[] }[] } | undefined;
    assert.ok(xMsg && xMsg.tweets && xMsg.tweets.length > 0, 'x_hook should emit RUSTY_X_MEDIA_BATCH');
    assert.equal(xMsg.tweets[0].media?.[0].url, 'https://video.twimg.com/ext_tw_video/hi.mp4');
  }

  // 4. TikTok hook: photo carousel must contain ONLY photos (no audio track!)
  {
    const ttCode = files.find((f) => f.path === 'tt_hook.js')!.content;
    const { ctx, sandbox, postedMessages } = createWindowSandbox('https://www.tiktok.com/@photomaker/photo/7411111111111111111');
    const hydrationScript = {
      id: '__UNIVERSAL_DATA_FOR_REHYDRATION__',
      textContent: JSON.stringify({
        __DEFAULT_SCOPE__: {
          'webapp.video-detail': {
            itemInfo: {
              itemStruct: {
                id: '7411111111111111111',
                author: { uniqueId: 'photomaker' },
                music: { playUrl: 'https://sf16.tiktokcdn.com/music_bg.mp3' },
                imagePost: {
                  images: [
                    {
                      imageWidth: 1080,
                      imageHeight: 1440,
                      imageURL: { urlList: ['https://p16-sign.tiktokcdn.com/slide1.jpeg'] },
                    },
                    {
                      imageWidth: 1080,
                      imageHeight: 1440,
                      imageURL: { urlList: ['https://p16-sign.tiktokcdn.com/slide2.jpeg'] },
                    },
                  ],
                },
              },
            },
          },
        },
      }),
    };
    (sandbox.document as { getElementById: (id: string) => unknown }).getElementById = (id: string) =>
      id === '__UNIVERSAL_DATA_FOR_REHYDRATION__' ? hydrationScript : null;

    vm.runInContext(ttCode, ctx, { filename: 'tt_hook.js' });
    await new Promise((r) => setTimeout(r, 30));
    const ttMsg = postedMessages.find(
      (m) => (m as { type?: string })?.type === 'RUSTY_TT_MEDIA_BATCH'
    ) as { items?: { media?: { format: string; url: string }[] }[] } | undefined;
    assert.ok(ttMsg && ttMsg.items && ttMsg.items.length > 0, 'tt_hook should emit photo carousel from hydration');
    const media = ttMsg.items[0].media || [];
    assert.equal(media.length, 2, 'Should keep both photo slides');
    assert.ok(media.every((m) => m.format === 'photo'), 'Photo carousel must NOT include audio items');
    assert.ok(!JSON.stringify(media).includes('music_bg.mp3'), 'Background music URL must be excluded for photos');
  }
});

// ============================================================================
// 4. Diagnostic-Preserving Redactor & Log API Core Tests
// ============================================================================

test('logRedactor: strips all secrets, cookies, signed query params, paths, emails, phones, IPs, captions while preserving diagnostic clues', () => {
  const salt = 'sess_redaction_test';
  const raw =
    '[12:34:56] [ERR] IG_HL_UNRESOLVED HTTP 403 Tier2 slide=3/8 ' +
    'url=https://www.instagram.com/stories/highlights/17923456789012345/3456789012345678901/?hl=en ' +
    'cdn=https://scontent.cdninstagram.com/v/t51.2885-15/456789_n.mp4?oh=00_AfSECRET123&oe=6789ABCD&sig=deadbeef ' +
    'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature12345 ' +
    'Cookie: sessionid=99999%3AsecretCookie; csrftoken=csrfXYZ999; ds_user_id=55555555 ' +
    'msToken=secretMsToken123 X-Bogus=DFSzswSecret ' +
    'path=C:\\Users\\alice_private\\Downloads\\SecretFolder\\file.mp4 mac=/Users/bob_secret/Desktop/a.jpg ' +
    'email=alice@example.com phone=+62 812-3456-7890 wa=628123456789@s.whatsapp.net ip=192.168.1.42 ' +
    'author=@real_creator directFolder="PrivateCrush" caption="My secret vacation diary"';

  const clean = redactDiagnosticText(raw, salt);

  // Zero secret / PII leaks
  for (const forbidden of [
    'AfSECRET123',
    'deadbeef',
    'eyJhbGci',
    'secretCookie',
    'csrfXYZ999',
    '55555555',
    'secretMsToken123',
    'DFSzswSecret',
    'alice_private',
    'bob_secret',
    'alice@example.com',
    '812-3456-7890',
    '628123456789@s.whatsapp.net',
    '192.168.1.42',
    'real_creator',
    'PrivateCrush',
    'My secret vacation diary',
    '17923456789012345',
    '3456789012345678901',
  ]) {
    assert.ok(!clean.includes(forbidden), `Redacted text leaked sensitive value: ${forbidden}`);
  }

  // Diagnostic utility preserved!
  assert.ok(clean.includes('IG_HL_UNRESOLVED'));
  assert.ok(clean.includes('HTTP 403'));
  assert.ok(clean.includes('Tier2'));
  assert.ok(clean.includes('slide=3/8'));
  assert.ok(clean.includes('instagram.com/stories/highlights/hl_'));
  assert.ok(clean.includes('scontent.cdninstagram.com/'));
  assert.ok(clean.includes('.mp4?<q_redacted>'));
  assert.ok(clean.includes('<LOCAL_PATH>'));
  assert.ok(clean.includes('<EMAIL>'));
  assert.ok(clean.includes('<PHONE>'));
  assert.ok(clean.includes('<WA_JID>'));
  assert.ok(clean.includes('<IP>'));
  assert.ok(clean.includes('<CAPTION_REDACTED>'));
  assert.ok(clean.includes('<DIRECT_FOLDER>'));

  // Deterministic per-session pseudonym
  const p1 = shortPseudonym('real_creator', salt);
  const p2 = shortPseudonym('REAL_CREATOR', salt);
  const pOther = shortPseudonym('other_creator', salt);
  assert.equal(p1, p2);
  assert.notEqual(p1, pOther);

  // URL route redactor preserves highlight/story/tiktok/x route structure
  const hlRoute = redactDiagnosticUrl('https://www.instagram.com/stories/highlights/17923456789/34567890/', salt);
  assert.match(hlRoute, /^instagram\.com\/stories\/highlights\/hl_[0-9a-f]{6}\/pk_[0-9a-f]{6}$/);
  const xRoute = redactDiagnosticUrl('https://x.com/elonmusk/status/18999999999', salt);
  assert.match(xRoute, /^x\.com\/@user_[0-9a-f]{6}\/status\/id_[0-9a-f]{6}$/);
  const blobRoute = redactDiagnosticUrl('blob:https://web.whatsapp.com/550e8400-e29b-41d4-a716', salt);
  assert.equal(blobRoute, 'blob:web.whatsapp.com/<blob_id>');

  // Extension JS redactor snippet runs cleanly in vm and strips secrets too
  const snippetCtx: Record<string, unknown> = { URL };
  vm.runInNewContext(buildExtensionRedactorSnippet(), snippetCtx);
  const extClean = (snippetCtx.rsRedactText as (t: string, s: string) => string)(
    'Cookie: sessionid=abc999 email=secret@test.com https://scontent.cdninstagram.com/v/vid.mp4?oh=OH_CANARY_9876',
    salt
  );
  assert.ok(!extClean.includes('abc999'));
  assert.ok(!extClean.includes('secret@test.com'));
  assert.ok(!extClean.includes('OH_CANARY_9876'));
  assert.ok(extClean.includes('.mp4?<q_redacted>'));
});

test('logRedactor & logApiCore: sanitizeDiagnosticBatchInput, token check, rate limiter, Firestore round-trip & summary', () => {
  const batch = sanitizeDiagnosticBatchInput({
    platform: 'instagram',
    extensionVersion: '1.20.0',
    browser: 'Mozilla/5.0 Chrome/135.0.0.0 Safari/537.36',
    downloadMode: 'direct',
    trigger: 'auto_error',
    pageRoute: 'https://www.instagram.com/stories/highlights/17911111/34511111/?token=secret',
    entries: [
      '[12:00:00] [ERR] IG_HL_UNRESOLVED HTTP 403 Tier4 sessionid=leaked123 @alice',
      '[12:00:01] [WARN] WATCHDOG_UNLOCK slide=2/5',
    ],
  });

  assert.equal(batch.platform, 'instagram');
  assert.equal(batch.browser, 'Chrome/135');
  assert.equal(batch.severity, 'error');
  assert.equal(batch.redacted, true);
  assert.equal(batch.containsPii, false);
  assert.equal(batch.entryCount, 2);
  assert.ok(!batch.entries.join(' ').includes('leaked123'));
  assert.ok(!batch.entries.join(' ').includes('@alice'));
  assert.ok(batch.errorCodes.includes('IG_HL_UNRESOLVED'));
  assert.ok(batch.errorCodes.includes('HTTP_403'));
  assert.ok(batch.errorCodes.includes('TIER_4'));

  assert.equal(sanitizeBrowserInfo('Mozilla/5.0 Edg/134.0.0.0'), 'Edge/134');
  assert.ok(extractDiagnosticCodes(['[ERR] FB_STALE_SLIDE HTTP 429 Tier1']).includes('FB_STALE_SLIDE'));

  // Constant-time ingest token verification
  assert.equal(verifyIngestToken('rs_secret_123456', 'rs_secret_123456'), true);
  assert.equal(verifyIngestToken('rs_secret_123457', 'rs_secret_123456'), false);
  assert.equal(verifyIngestToken('short', 'rs_secret_123456'), false);
  assert.equal(verifyIngestToken('', 'rs_secret_123456'), false);

  // Rate limiter window enforcement & recovery
  const rl = new SlidingWindowRateLimiter(2, 1000);
  assert.equal(rl.check('1.2.3.4', 1000).allowed, true);
  assert.equal(rl.check('1.2.3.4', 1100).allowed, true);
  const blocked = rl.check('1.2.3.4', 1200);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  assert.equal(rl.check('1.2.3.4', 2500).allowed, true);

  // Firestore v1 REST fields round-trip
  const fields = toFirestoreLogBatchFields(batch);
  const restored = fromFirestoreRestDocument({
    fields: {
      ...(fields as Record<string, Record<string, unknown>>),
      receivedAt: { timestampValue: '2026-12-22T12:00:05.000Z' },
    },
  });
  assert.ok(restored);
  assert.equal(restored.batchId, batch.batchId);
  assert.equal(restored.platform, 'instagram');
  assert.deepEqual(restored.entries, batch.entries);

  // Summary & filtering
  const summary = summarizeDiagnosticBatches([restored]);
  assert.equal(summary.totalBatches, 1);
  assert.equal(summary.byPlatform.instagram, 1);
  assert.equal(summary.bySeverity.error, 1);
  assert.equal(filterAndSortDiagnosticBatches([restored], { platform: 'tiktok' }).length, 0);
  assert.equal(filterAndSortDiagnosticBatches([restored], { search: 'IG_HL_UNRESOLVED' }).length, 1);
});
