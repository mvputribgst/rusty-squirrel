import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { DEFAULT_FOLDER_SETTINGS } from './rustEngine';
import { generateExtensionFiles } from './extensionGenerator';
import {
  FB_HOST_ORIGINS,
  THREADS_HOST_ORIGINS,
  TIKTOK_HOST_ORIGINS,
  WA_HOST_ORIGINS,
  X_HOST_ORIGINS,
  buildMultiPlatformSavePath,
  checkRecentStashCooldown,
  classifyPlatformStashError,
  classifyWaViewerMode,
  decodeFacebookStoryTokenIds,
  evaluateWaStatusViewerSignals,
  extractFacebookAssetFingerprint,
  extractFacebookMediaRecordsFromPayload,
  extractThreadsPostsFromPayload,
  extractTikTokImagePostSlides,
  extractTikTokItemsFromPayload,
  extractTwitterTweetsFromPayload,
  mimeTypeToExtension,
  parseContentRangeHeader,
  parseFacebookMediaUrl,
  parseThreadsPostUrl,
  parseTikTokUrl,
  parseTwitterStatusUrl,
  pickActiveFacebookStorySlide,
  pickActiveWaStatusMediaCandidate,
  pickBestFacebookMediaRecord,
  pickBestTikTokVideoUrl,
  pickBestTwitterVideoVariant,
  resolveFacebookProgressBarIndex,
  sanitizePlatformContactName,
  shouldPreferMainWorldFetchForWaUrl,
  upgradeTwitterImageUrlToOrig,
} from './platformStash';

test('mimeTypeToExtension maps photo/video MIME types cleanly with safe fallbacks', () => {
  assert.equal(mimeTypeToExtension('image/jpeg', 'photo'), 'jpg');
  assert.equal(mimeTypeToExtension('image/webp; charset=utf-8', 'photo'), 'webp');
  assert.equal(mimeTypeToExtension('image/png', 'photo'), 'png');
  assert.equal(mimeTypeToExtension('video/mp4; codecs="avc1.42E01E"', 'video'), 'mp4');
  assert.equal(mimeTypeToExtension('video/webm', 'video'), 'webm');
  assert.equal(mimeTypeToExtension('application/octet-stream', 'video'), 'mp4');
  assert.equal(mimeTypeToExtension('', 'photo'), 'jpg');
});

test('sanitizePlatformContactName strips WhatsApp status timestamps and unsafe path chars', () => {
  assert.equal(sanitizePlatformContactName('Budi Santoso\nToday at 10:42', 'contact'), 'Budi_Santoso');
  assert.equal(sanitizePlatformContactName('Rina · Kemarin pukul 21:15', 'contact'), 'Rina');
  assert.equal(sanitizePlatformContactName('@rusty.fb / Official', 'fb_user'), 'rusty.fb_Official');
  assert.equal(sanitizePlatformContactName('   \n  ', 'whatsapp_contact'), 'whatsapp_contact');
});

test('buildMultiPlatformSavePath keeps Instagram paths identical and routes WhatsApp & Facebook cleanly', () => {
  const igPath = buildMultiPlatformSavePath(
    {
      platform: 'instagram',
      username: 'rusty.acorns',
      category: 'post',
      format: 'photo',
      shortcode: 'DD9xK2pL8mQ',
      takenAt: '2026-12-16',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(igPath, 'RustySquirrel/rusty.acorns/Posts/rusty.acorns_2026-12-16_DD9xK2pL8mQ.jpg');

  const waPhotoPath = buildMultiPlatformSavePath(
    {
      platform: 'whatsapp',
      username: 'Budi_Santoso',
      category: 'status',
      format: 'photo',
      shortcode: 'wa_abc123',
      takenAt: '2026-12-16',
      ext: 'webp',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(
    waPhotoPath,
    'RustySquirrel/WhatsApp/Budi_Santoso/Status/Budi_Santoso_2026-12-16_wa_abc123.webp'
  );

  const waVideoPath = buildMultiPlatformSavePath(
    {
      platform: 'whatsapp',
      username: 'Rina',
      category: 'status',
      format: 'video',
      shortcode: 'wa_vid99',
      takenAt: '2026-12-16',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(waVideoPath, 'RustySquirrel/WhatsApp/Rina/Status/Rina_2026-12-16_wa_vid99.mp4');

  const fbStoryPath = buildMultiPlatformSavePath(
    {
      platform: 'facebook',
      username: 'Andi_Wijaya',
      category: 'story',
      format: 'photo',
      shortcode: '123456789',
      takenAt: '2026-12-16',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(
    fbStoryPath,
    'RustySquirrel/Facebook/Andi_Wijaya/Stories/Andi_Wijaya_2026-12-16_123456789.jpg'
  );

  const fbReelPath = buildMultiPlatformSavePath(
    {
      platform: 'facebook',
      username: 'Oak_Studio',
      category: 'reel',
      format: 'video',
      shortcode: '987654321',
      takenAt: '2026-12-16',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(
    fbReelPath,
    'RustySquirrel/Facebook/Oak_Studio/Reels/Oak_Studio_2026-12-16_987654321.mp4'
  );
});

test('pickActiveWaStatusMediaCandidate ignores avatars/small icons and prefers active status video or centered image', () => {
  const viewport = { width: 1440, height: 900 };
  const idx = pickActiveWaStatusMediaCandidate(
    [
      // Small avatar served by pps.whatsapp.net -> must ignore
      {
        tag: 'img',
        src: 'https://pps.whatsapp.net/v/t61.24694-24/avatar.jpg',
        width: 240,
        height: 240,
        centerX: 720,
        centerY: 450,
        insideStatusOverlay: true,
      },
      // Tiny icon (<120px) -> must ignore
      {
        tag: 'img',
        src: 'blob:https://web.whatsapp.com/tiny-icon',
        width: 48,
        height: 48,
        centerX: 720,
        centerY: 450,
        insideStatusOverlay: true,
      },
      // Decrypted Status image inside overlay
      {
        tag: 'img',
        src: 'blob:https://web.whatsapp.com/status-photo-1',
        width: 540,
        height: 820,
        centerX: 720,
        centerY: 450,
        insideStatusOverlay: true,
      },
      // Playing Status video inside overlay -> should win over background preview
      {
        tag: 'video',
        src: 'blob:https://web.whatsapp.com/status-video-1',
        width: 500,
        height: 840,
        centerX: 720,
        centerY: 450,
        playing: true,
        insideStatusOverlay: true,
      },
    ],
    viewport
  );
  assert.equal(idx, 3);

  // Only avatars/small elements -> returns -1
  assert.equal(
    pickActiveWaStatusMediaCandidate(
      [
        {
          tag: 'img',
          src: 'https://static.whatsapp.net/rsrc.php/emoji.png',
          width: 200,
          height: 200,
          centerX: 720,
          centerY: 450,
          insideStatusOverlay: true,
        },
      ],
      viewport
    ),
    -1
  );
});

test('parseFacebookMediaUrl matches Stories and Reels routes across all facebook.com subdomains and rejects non-media or unrelated hosts', () => {
  assert.deepEqual(
    parseFacebookMediaUrl('https://www.facebook.com/stories/1000123456789/UzpfSVNDOjE5ODc2NTQzMjE=/'),
    {
      mode: 'story',
      bucketId: '1000123456789',
      storyId: 'UzpfSVNDOjE5ODc2NTQzMjE=',
      reelId: '',
    }
  );
  assert.deepEqual(
    parseFacebookMediaUrl('https://web.facebook.com/stories/1000123456789/UzpfSVNDOjE5ODc2NTQzMjE=/'),
    {
      mode: 'story',
      bucketId: '1000123456789',
      storyId: 'UzpfSVNDOjE5ODc2NTQzMjE=',
      reelId: '',
    }
  );
  assert.deepEqual(
    parseFacebookMediaUrl('https://web.facebook.com/stories/?bucket_id=1000999&story_fbid=abc123'),
    {
      mode: 'story',
      bucketId: '1000999',
      storyId: 'abc123',
      reelId: '',
    }
  );
  assert.deepEqual(parseFacebookMediaUrl('https://m.facebook.com/reel/884422119900/'), {
    mode: 'reel',
    bucketId: '',
    storyId: '',
    reelId: '884422119900',
  });
  assert.deepEqual(parseFacebookMediaUrl('https://facebook.com/share/r/1AbCdEfGh9/'), {
    mode: 'reel',
    bucketId: '',
    storyId: '',
    reelId: '1AbCdEfGh9',
  });
  assert.deepEqual(parseFacebookMediaUrl('https://id-id.facebook.com/watch/reels/5544332211/'), {
    mode: 'reel',
    bucketId: '',
    storyId: '',
    reelId: '5544332211',
  });
  assert.deepEqual(parseFacebookMediaUrl('https://www.facebook.com/reels/'), {
    mode: 'reel',
    bucketId: '',
    storyId: '',
    reelId: '',
  });
  assert.equal(parseFacebookMediaUrl('https://www.facebook.com/reels/create/'), null);
  assert.equal(parseFacebookMediaUrl('https://www.facebook.com/reels/audio/12345/'), null);
  assert.equal(parseFacebookMediaUrl('https://www.facebook.com/friends/'), null);
  assert.equal(parseFacebookMediaUrl('https://evilfacebook.com/reel/884422119900/'), null);
  assert.equal(parseFacebookMediaUrl('https://www.instagram.com/reels/'), null);
});

test('extractFacebookMediaRecordsFromPayload parses modern progressive_urls, legacy HD/SD fields, DASH-only flags, and Story photos', () => {
  const payload = {
    data: {
      bucket: {
        story_bucket_owner: { name: 'Red Squirrel Club' },
        nodes: [
          {
            __typename: 'Story',
            id: 'story_video_01',
            attachments: [
              {
                media: {
                  __typename: 'Video',
                  id: 'vid_9901',
                  width: 1080,
                  height: 1920,
                  publish_time: 1765843200,
                  videoDeliveryResponseFragment: {
                    videoDeliveryResponseResult: {
                      progressive_urls: [
                        {
                          progressive_url: 'https://video.xx.fbcdn.net/v/sd_9901.mp4',
                          metadata: { quality: 'SD' },
                        },
                        {
                          progressive_url: 'https://video.xx.fbcdn.net/v/hd_9901.mp4',
                          metadata: { quality: 'HD' },
                        },
                      ],
                    },
                  },
                },
              },
            ],
          },
          {
            __typename: 'Video',
            id: 'reel_legacy_02',
            owner: { name: 'Acorn Daily' },
            browser_native_sd_url: 'https://video.xx.fbcdn.net/v/legacy_sd.mp4',
            browser_native_hd_url: 'https://video.xx.fbcdn.net/v/legacy_hd.mp4',
          },
          {
            __typename: 'Video',
            id: 'reel_dash_only_03',
            owner: { name: 'Dash Creator' },
            dash_manifest_xml_string: '<MPD></MPD>',
          },
          {
            __typename: 'Story',
            id: 'story_photo_04',
            attachments: [
              {
                media: {
                  __typename: 'Photo',
                  id: 'photo_4401',
                  full_width_image: {
                    uri: 'https://scontent.xx.fbcdn.net/v/t39/story_photo_hd.jpg',
                    width: 1080,
                    height: 1920,
                  },
                },
              },
            ],
          },
        ],
      },
    },
  };

  const records = extractFacebookMediaRecordsFromPayload(payload);

  const modernVid = pickBestFacebookMediaRecord(records, 'story_video_01', 'video');
  assert.ok(modernVid);
  assert.equal(modernVid.url, 'https://video.xx.fbcdn.net/v/hd_9901.mp4');
  assert.equal(modernVid.quality, 'hd');
  assert.equal(modernVid.author, 'Red Squirrel Club');

  const legacyVid = pickBestFacebookMediaRecord(records, 'reel_legacy_02', 'video');
  assert.ok(legacyVid);
  assert.equal(legacyVid.url, 'https://video.xx.fbcdn.net/v/legacy_hd.mp4');
  assert.equal(legacyVid.quality, 'hd');
  assert.equal(legacyVid.author, 'Acorn Daily');

  const dashOnly = records.find((r) => r.id === 'reel_dash_only_03');
  assert.ok(dashOnly);
  assert.equal(dashOnly.url, '');
  assert.equal(dashOnly.hasDashOnly, true);

  const storyPhoto = pickBestFacebookMediaRecord(records, 'story_photo_04', 'photo');
  assert.ok(storyPhoto);
  assert.equal(storyPhoto.kind, 'photo');
  assert.equal(storyPhoto.url, 'https://scontent.xx.fbcdn.net/v/t39/story_photo_hd.jpg');
  assert.equal(storyPhoto.author, 'Red Squirrel Club');
});

test('extension generator wires optional_host_permissions, scripting, Settings toggles, and valid WA/FB scripts', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const manifest = JSON.parse(files.find((f) => f.path === 'manifest.json')!.content);

  assert.ok(manifest.permissions.includes('scripting'));
  assert.deepEqual(manifest.optional_host_permissions, [
    ...WA_HOST_ORIGINS,
    ...FB_HOST_ORIGINS,
    ...THREADS_HOST_ORIGINS,
    ...X_HOST_ORIGINS,
    ...TIKTOK_HOST_ORIGINS,
  ]);
  assert.ok(manifest.optional_host_permissions.includes('https://*.facebook.com/*'));
  assert.ok(manifest.optional_host_permissions.includes('https://*.tiktok.com/*'));
  assert.ok(
    !manifest.host_permissions.includes('https://web.whatsapp.com/*'),
    'WhatsApp Web must stay opt-in via optional_host_permissions'
  );
  assert.ok(
    !manifest.host_permissions.includes('https://*.facebook.com/*'),
    'Facebook must stay opt-in via optional_host_permissions'
  );
  assert.ok(
    !manifest.host_permissions.includes('https://*.threads.com/*'),
    'Threads must stay opt-in via optional_host_permissions'
  );
  assert.ok(
    !manifest.host_permissions.includes('https://*.x.com/*'),
    'Twitter/X must stay opt-in via optional_host_permissions'
  );
  assert.ok(
    !manifest.host_permissions.includes('https://*.tiktok.com/*'),
    'TikTok must stay opt-in via optional_host_permissions'
  );

  for (const scriptName of [
    'content.js',
    'wa_hook.js',
    'wa_content.js',
    'fb_hook.js',
    'fb_content.js',
    'background.js',
    'options.js',
    'popup.js',
  ]) {
    const entry = files.find((f) => f.path === scriptName);
    assert.ok(entry, `Expected generated file ${scriptName}`);
    assert.doesNotThrow(
      () => new vm.Script(entry.content, { filename: scriptName }),
      `Syntax error in ${scriptName}`
    );
  }

  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  assert.ok(contentJs.includes('openUnifiedDirectFolderPicker'));
  assert.ok(contentJs.includes('RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER'));
  assert.ok(contentJs.includes('unified_folder_settings'));

  const waHook = files.find((f) => f.path === 'wa_hook.js')!.content;
  assert.ok(waHook.includes('MAX_IPC_BYTES'));
  assert.ok(waHook.includes('MAX_CACHE_BYTES'));
  assert.ok(waHook.includes('RUSTY_WA_DIRECT_SAVE_BLOB_REQ'));
  assert.ok(waHook.includes('wa_oversized_ipc'));
  assert.ok(waHook.includes('wa_blob_revoked'));

  const waContent = files.find((f) => f.path === 'wa_content.js')!.content;
  assert.ok(waContent.includes('sendRuntimeMessageSafe'));
  assert.ok(waContent.includes('reportWaDiag'));
  assert.ok(waContent.includes('formatWaError'));
  assert.ok(waContent.includes('fetchWithTimeout'));
  assert.ok(waContent.includes('wa_video_buffering'));
  assert.ok(waContent.includes('wa_tainted_canvas'));
  assert.ok(waContent.includes('fallbackFromDirect'));
  assert.ok(waContent.includes('RUSTY_SQUIRREL_PING_DOCK'));
  assert.ok(waContent.includes('RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER'));

  const fbHook = files.find((f) => f.path === 'fb_hook.js')!.content;
  assert.ok(fbHook.includes('MAX_PAYLOAD_CHARS'));
  assert.ok(fbHook.includes('videoDeliveryResponseFragment'));
  assert.ok(fbHook.includes('RUSTY_FB_PROBE_ACTIVE_STORY'));
  assert.ok(fbHook.includes('RUSTY_FB_PROBE_ACTIVE_STORY_RES'));

  const fbContent = files.find((f) => f.path === 'fb_content.js')!.content;
  assert.ok(fbContent.includes('sendRuntimeMessageSafe'));
  assert.ok(fbContent.includes('reportFbDiag'));
  assert.ok(fbContent.includes('formatFbError'));
  assert.ok(fbContent.includes('verifyCompletion: true'));
  assert.ok(fbContent.includes('fallbackFromDirect'));
  assert.ok(fbContent.includes('RUSTY_SQUIRREL_PING_DOCK'));
  assert.ok(fbContent.includes('DUPLICATE_COOLDOWN_MS = 10000'));
  assert.ok(fbContent.includes('recentStashes'));
  assert.ok(fbContent.includes('detectStoryProgressBarState'));
  assert.ok(fbContent.includes('probeActiveStoryFromMainWorld'));
  assert.ok(fbContent.includes('pickActiveFacebookStorySlide'));
  assert.ok(fbContent.includes('fb_slide_not_synced'));
  assert.ok(fbContent.includes('fb_duplicate_cooldown'));
  assert.ok(fbContent.includes('RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER'));

  const bgJs = files.find((f) => f.path === 'background.js')!.content;
  assert.ok(bgJs.includes('syncExtraPlatformScripts'));
  assert.ok(bgJs.includes('extraPlatformSyncChain'));
  assert.ok(bgJs.includes('sameMatchesList'));
  assert.ok(bgJs.includes('isTabMatchingExtraPlatform'));
  assert.ok(bgJs.includes('appendExtraDiagLog'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_LOG_PLATFORM_EVENT'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_SAVE_DATA_ITEM'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER'));
  assert.ok(bgJs.includes('saveDataUrlItem'));
  assert.ok(bgJs.includes('writable.abort?.()'));
  assert.ok(bgJs.includes('fallbackFromDirect'));
  assert.ok(bgJs.includes("if (platform === 'whatsapp') folders.push('WhatsApp');"));
  assert.ok(bgJs.includes("else if (platform === 'facebook') folders.push('Facebook');"));

  const popupHtml = files.find((f) => f.path === 'popup.html')!.content;
  assert.ok(popupHtml.includes('id="extraPlatformCard"'));
  assert.ok(popupHtml.includes('id="extraPlatformActionBtn"'));

  const popupJs = files.find((f) => f.path === 'popup.js')!.content;
  assert.ok(popupJs.includes('detectExtraPlatformTab'));
  assert.ok(popupJs.includes('https://*.facebook.com/*'));
  assert.ok(popupJs.includes('RUSTY_SQUIRREL_PING_DOCK'));

  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  assert.ok(optionsHtml.includes('id="extraPlatformsCard"'));
  assert.ok(optionsHtml.includes('id="toggleWaStatus"'));
  assert.ok(optionsHtml.includes('id="toggleFbMedia"'));
  assert.ok(optionsHtml.includes('id="reconfirmDirectFolderBtn"'));

  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  assert.ok(optionsJs.includes('refreshExtraPlatformToggles'));
  assert.ok(optionsJs.includes('RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS'));
  assert.ok(optionsJs.includes('extraSyncFailed'));
  assert.ok(optionsJs.includes('setExtraPlatformsMessage'));
  assert.ok(optionsJs.includes('reconfirmDirectFolderBtn'));
  assert.ok(optionsJs.includes('focusDirectFolderFromHash'));
});

test('classifyPlatformStashError classifies WhatsApp, Facebook, network, and runtime errors cleanly in ID and EN', () => {
  const reloaded = classifyPlatformStashError(
    new Error('Extension context invalidated.'),
    'whatsapp',
    'id'
  );
  assert.equal(reloaded.code, 'context_invalidated');
  assert.equal(reloaded.needsReload, true);
  assert.equal(reloaded.retryable, false);
  assert.match(reloaded.message, /refresh/i);

  const timeout = classifyPlatformStashError('IPC timeout after 45s', 'facebook', 'en');
  assert.equal(timeout.code, 'timeout');
  assert.equal(timeout.retryable, true);
  assert.equal(timeout.needsReload, false);

  const waNoMedia = classifyPlatformStashError('wa_no_media', 'whatsapp', 'id');
  assert.equal(waNoMedia.code, 'wa_no_media');
  assert.equal(waNoMedia.retryable, false);

  const waBuffering = classifyPlatformStashError('wa_video_buffering', 'whatsapp', 'en');
  assert.equal(waBuffering.code, 'wa_video_buffering');
  assert.equal(waBuffering.retryable, true);

  const waRevoked = classifyPlatformStashError('wa_blob_revoked', 'whatsapp', 'id');
  assert.equal(waRevoked.code, 'wa_blob_revoked');
  assert.equal(waRevoked.needsReload, true);

  const waTainted = classifyPlatformStashError('SecurityError: tainted canvas', 'whatsapp', 'en');
  assert.equal(waTainted.code, 'wa_tainted_canvas');
  assert.equal(waTainted.needsReload, true);

  const waOversized = classifyPlatformStashError('wa_oversized_direct', 'whatsapp', 'id');
  assert.equal(waOversized.code, 'wa_oversized_direct');
  assert.equal(waOversized.retryable, false);

  const fbDash = classifyPlatformStashError('fb_dash_only', 'facebook', 'id');
  assert.equal(fbDash.code, 'fb_dash_only');
  assert.equal(fbDash.retryable, false);
  assert.match(fbDash.message, /DASH/);

  const fbNotIndexed = classifyPlatformStashError('fb_not_indexed', 'facebook', 'en');
  assert.equal(fbNotIndexed.code, 'fb_not_indexed');
  assert.equal(fbNotIndexed.retryable, true);
  assert.equal(fbNotIndexed.needsReload, true);

  const cdnExpired = classifyPlatformStashError('HTTP 403 Forbidden URL signature expired', 'facebook', 'id');
  assert.equal(cdnExpired.code, 'cdn_expired');
  assert.equal(cdnExpired.needsReload, true);

  const rateLimited = classifyPlatformStashError('HTTP 429 Too Many Requests', 'facebook', 'en');
  assert.equal(rateLimited.code, 'rate_limited');
  assert.equal(rateLimited.retryable, true);

  const netErr = classifyPlatformStashError('TypeError: Failed to fetch', 'whatsapp', 'id');
  assert.equal(netErr.code, 'network_error');
  assert.equal(netErr.retryable, true);

  const permErr = classifyPlatformStashError('NotAllowedError: permission denied', 'whatsapp', 'en');
  assert.equal(permErr.code, 'permission_denied');
  assert.equal(permErr.retryable, false);

  const diskErr = classifyPlatformStashError('download_failed: DISK_FULL', 'facebook', 'id');
  assert.equal(diskErr.code, 'disk_or_download_error');
  assert.equal(diskErr.retryable, true);

  const fbNotSynced = classifyPlatformStashError('fb_slide_not_synced', 'facebook', 'id');
  assert.equal(fbNotSynced.code, 'fb_slide_not_synced');
  assert.equal(fbNotSynced.retryable, true);

  const fbCooldown = classifyPlatformStashError('fb_duplicate_cooldown', 'facebook', 'en');
  assert.equal(fbCooldown.code, 'fb_duplicate_cooldown');
  assert.equal(fbCooldown.retryable, true);

  const unknown = classifyPlatformStashError('Unexpected glitch xyz', 'facebook', 'en');
  assert.equal(unknown.code, 'unknown');
  assert.equal(unknown.retryable, true);
  assert.match(unknown.message, /Unexpected glitch xyz/);
});

test('decodeFacebookStoryTokenIds decodes base64 Relay Story tokens and extracts numeric IDs', () => {
  const token = Buffer.from('S:_I1000123456789:1987654321').toString('base64');
  const ids = decodeFacebookStoryTokenIds(token);
  assert.ok(ids.includes(token));
  assert.ok(ids.includes('1000123456789'));
  assert.ok(ids.includes('1987654321'));

  assert.deepEqual(decodeFacebookStoryTokenIds(''), []);
  assert.ok(decodeFacebookStoryTokenIds('884422119900').includes('884422119900'));
});

test('extractFacebookAssetFingerprint strips volatile CDN query strings so identical Story media matches reliably', () => {
  const fp1 = extractFacebookAssetFingerprint(
    'https://scontent.xx.fbcdn.net/v/t39.30808-6/472189345_123456789_987654321_n.jpg?ccb=1-7&oe=67A12345&oh=00_AAA',
    'story_1',
    'photo'
  );
  const fp2 = extractFacebookAssetFingerprint(
    'https://scontent-cgk1-1.xx.fbcdn.net/v/t39.30808-6/472189345_123456789_987654321_n.jpg?ccb=1-7&oe=67FFFFFF&oh=00_BBB',
    'story_1',
    'photo'
  );
  const fpOther = extractFacebookAssetFingerprint(
    'https://scontent.xx.fbcdn.net/v/t39.30808-6/555555555_666666666_777777777_n.jpg?oe=67A12345',
    'story_2',
    'photo'
  );
  assert.equal(fp1, fp2);
  assert.notEqual(fp1, fpOther);
});

test('pickActiveFacebookStorySlide distinguishes next slide of same person, switching to another person, and blocks stale wrong-person matches', () => {
  const records = [
    {
      id: '111111111',
      kind: 'video' as const,
      url: 'https://video.xx.fbcdn.net/v/personA_slide1_hd.mp4',
      hdUrl: 'https://video.xx.fbcdn.net/v/personA_slide1_hd.mp4',
      sdUrl: '',
      quality: 'hd' as const,
      author: 'Rina',
      width: 1080,
      height: 1920,
      takenAt: '2026-12-16',
      bucketId: 'bucket_rina',
      slideIndex: 0,
    },
    {
      id: '222222222',
      kind: 'video' as const,
      url: 'https://video.xx.fbcdn.net/v/personA_slide2_hd.mp4',
      hdUrl: 'https://video.xx.fbcdn.net/v/personA_slide2_hd.mp4',
      sdUrl: '',
      quality: 'hd' as const,
      author: 'Rina',
      width: 1080,
      height: 1920,
      takenAt: '2026-12-16',
      bucketId: 'bucket_rina',
      slideIndex: 1,
    },
    {
      id: '333333333',
      kind: 'video' as const,
      url: 'https://video.xx.fbcdn.net/v/personB_slide1_hd.mp4',
      hdUrl: 'https://video.xx.fbcdn.net/v/personB_slide1_hd.mp4',
      sdUrl: '',
      quality: 'hd' as const,
      author: 'Budi',
      width: 1080,
      height: 1920,
      takenAt: '2026-12-16',
      bucketId: 'bucket_budi',
      slideIndex: 0,
    },
  ];

  // 1. Same person (Rina): Slide 1 -> Slide 2 distinguished via slideIndex
  const rinaSlide1 = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlBucketId: 'bucket_rina',
    activeAuthor: 'Rina',
    activeSlideIndex: 0,
  });
  assert.equal(rinaSlide1?.id, '111111111');

  const rinaSlide2 = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlBucketId: 'bucket_rina',
    activeAuthor: 'Rina',
    activeSlideIndex: 1,
  });
  assert.equal(rinaSlide2?.id, '222222222');

  // 2. Switched to Person B (Budi) -> picks Budi's Story, never Rina's
  const budiSlide1 = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlBucketId: 'bucket_budi',
    activeAuthor: 'Budi',
    activeSlideIndex: 0,
  });
  assert.equal(budiSlide1?.id, '333333333');

  // 3. Switched to Person C (Andi) whose Story hasn't been indexed yet -> MUST return null instead of stale Rina/Budi!
  const unindexedPersonC = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlBucketId: 'bucket_andi',
    activeAuthor: 'Andi',
    activeSlideIndex: 0,
  });
  assert.equal(unindexedPersonC, null);

  // 4. React Fiber ID match wins even if URL stayed on bucket root
  const fiberMatch = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    fiberIds: ['222222222'],
    urlBucketId: 'bucket_rina',
    activeAuthor: 'Rina',
  });
  assert.equal(fiberMatch?.id, '222222222');
});

test('checkRecentStashCooldown blocks duplicate Stash within 10 seconds and unlocks cleanly afterward', () => {
  const recent = new Map<string, number>();
  const t0 = 1_700_000_000_000;
  recent.set('fb:video:asset:111_222', t0);

  // Immediately after stash (0ms elapsed) -> blocked, 10s left
  const at0 = checkRecentStashCooldown(recent, 'fb:video:asset:111_222', t0, 10_000);
  assert.equal(at0.blocked, true);
  assert.equal(at0.remainingSeconds, 10);

  // 4.2s later -> blocked, 6s left
  const at4s = checkRecentStashCooldown(recent, 'fb:video:asset:111_222', t0 + 4_200, 10_000);
  assert.equal(at4s.blocked, true);
  assert.equal(at4s.remainingSeconds, 6);

  // 9.9s later -> still blocked, 1s left
  const at99 = checkRecentStashCooldown(recent, 'fb:video:asset:111_222', t0 + 9_900, 10_000);
  assert.equal(at99.blocked, true);
  assert.equal(at99.remainingSeconds, 1);

  // Different slide at same timestamp -> allowed immediately!
  const otherSlide = checkRecentStashCooldown(recent, 'fb:video:asset:333_444', t0 + 500, 10_000);
  assert.equal(otherSlide.blocked, false);
  assert.equal(otherSlide.remainingSeconds, 0);

  // Exact 10.0s later -> unlocked!
  const at10s = checkRecentStashCooldown(recent, 'fb:video:asset:111_222', t0 + 10_000, 10_000);
  assert.equal(at10s.blocked, false);
  assert.equal(at10s.remainingSeconds, 0);
});

test('generated WhatsApp Web and Facebook content scripts include consistent collapsible diagnostic Log drawer and pass JS syntax check', () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const waJs = files.find((f) => f.path === 'wa_content.js')!.content;
  const fbJs = files.find((f) => f.path === 'fb_content.js')!.content;

  for (const [name, script, fnName, titleMarker] of [
    ['wa_content.js', waJs, 'function addWaLog(', 'Log Diagnostik · WA Status'],
    ['fb_content.js', fbJs, 'function addFbLog(', 'Log Diagnostik · Facebook'],
  ] as const) {
    assert.ok(script.includes(fnName), `${name} must define ${fnName}`);
    assert.ok(script.includes('const diagLogs = [];'), `${name} must keep local diagLogs ring buffer`);
    assert.ok(script.includes(titleMarker), `${name} must render diagnostic log drawer title`);
    assert.ok(script.includes("copyLog: 'Salin Log'"), `${name} must expose Copy Log button`);
    assert.ok(script.includes("logHideShort: 'Tutup Log'"), `${name} must expose collapsible Log toggle`);
    assert.doesNotThrow(() => new vm.Script(script, { filename: name }));
  }
});

test('resolveFacebookProgressBarIndex accurately identifies active slide across 3 slides (aria, translateX/scaleX fillRatio, and style)', () => {
  // Slide 2 of 3 actively playing (bar 0 = 100%, bar 1 = 35%, bar 2 = 0%)
  assert.deepEqual(
    resolveFacebookProgressBarIndex([
      { fillRatio: 1.0, isFilledStyle: true },
      { fillRatio: 0.35, isFilledStyle: false },
      { fillRatio: 0.0, isFilledStyle: false },
    ]),
    { activeIndex: 1, totalSlides: 3 }
  );

  // Slide 2 of 3 right at start of slide 2 (bar 0 = 100%, bar 1 = 0%, bar 2 = 0%)
  assert.deepEqual(
    resolveFacebookProgressBarIndex([
      { fillRatio: 1.0, isFilledStyle: true },
      { fillRatio: 0.0, isFilledStyle: false },
      { fillRatio: 0.0, isFilledStyle: false },
    ]),
    { activeIndex: 1, totalSlides: 3 }
  );

  // Slide 3 of 3 actively playing via aria-valuenow
  assert.deepEqual(
    resolveFacebookProgressBarIndex([
      { ariaNow: 100, ariaMax: 100, fillRatio: 1 },
      { ariaNow: 100, ariaMax: 100, fillRatio: 1 },
      { ariaNow: 42, ariaMax: 100, fillRatio: 0.42 },
    ]),
    { activeIndex: 2, totalSlides: 3 }
  );

  // Static full-width bars differentiated only by bright/dim style (Slide 2 of 3)
  assert.deepEqual(
    resolveFacebookProgressBarIndex([
      { fillRatio: 1, isFilledStyle: true },
      { fillRatio: 1, isFilledStyle: true },
      { fillRatio: 1, isFilledStyle: false },
    ]),
    { activeIndex: 1, totalSlides: 3 }
  );
});

test('pickActiveFacebookStorySlide picks Slide 2 and Slide 3 even when Facebook URL stays frozen on Slide 1 token', () => {
  const slide1Token = 'UzpfSVNDOjE0NTY2NjUwMDk1NDE3NDI=';
  const records = [
    {
      id: slide1Token,
      kind: 'video' as const,
      url: 'https://video.fbcdn.net/v/t2/f2/m366/slide1_asset.mp4',
      hdUrl: 'https://video.fbcdn.net/v/t2/f2/m366/slide1_asset.mp4',
      sdUrl: '',
      quality: 'hd' as const,
      author: 'Isabell',
      width: 720,
      height: 1280,
      takenAt: '',
      bucketId: '101942352287141',
      slideIndex: 0,
    },
    {
      id: '222222222222222',
      kind: 'video' as const,
      url: 'https://video.fbcdn.net/v/t2/f2/m366/slide2_asset.mp4',
      hdUrl: 'https://video.fbcdn.net/v/t2/f2/m366/slide2_asset.mp4',
      sdUrl: '',
      quality: 'hd' as const,
      author: 'Isabell',
      width: 720,
      height: 1280,
      takenAt: '',
      bucketId: '101942352287141',
      slideIndex: 1,
    },
    {
      id: '333333333333333',
      kind: 'video' as const,
      url: 'https://video.fbcdn.net/v/t2/f2/m366/slide3_asset.mp4',
      hdUrl: 'https://video.fbcdn.net/v/t2/f2/m366/slide3_asset.mp4',
      sdUrl: '',
      quality: 'hd' as const,
      author: 'Isabell',
      width: 720,
      height: 1280,
      takenAt: '',
      bucketId: '101942352287141',
      slideIndex: 2,
    },
  ];

  // Slide 2: URL STILL has slide1Token, activeSlideIndex=1 -> MUST pick slide 2, NEVER slide 1!
  const slide2 = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlStoryId: slide1Token,
    urlBucketId: '101942352287141',
    activeAuthor: 'Isabell',
    activeSlideIndex: 1,
  });
  assert.equal(slide2?.id, '222222222222222');

  // Slide 3: URL STILL has slide1Token, activeSlideIndex=2 -> MUST pick slide 3!
  const slide3 = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlStoryId: slide1Token,
    urlBucketId: '101942352287141',
    activeAuthor: 'Isabell',
    activeSlideIndex: 2,
  });
  assert.equal(slide3?.id, '333333333333333');

  // Live Fiber ID for Slide 2 wins even if progress bar couldn't determine slideIndex (-1)
  const fiberSlide2 = pickActiveFacebookStorySlide(records, {
    preferredKind: 'video',
    urlStoryId: slide1Token,
    urlBucketId: '101942352287141',
    activeAuthor: 'Isabell',
    activeSlideIndex: -1,
    fiberIds: ['222222222222222'],
  });
  assert.equal(fiberSlide2?.id, '222222222222222');
});

test('generated fb_hook.js and fb_content.js align probe field names, prevent bucket bleed, and pass syntax check', () => {
  const files = generateExtensionFiles(DEFAULT_FOLDER_SETTINGS);
  const fbHook = files.find((f) => f.path === 'fb_hook.js')!.content;
  const fbContent = files.find((f) => f.path === 'fb_content.js')!.content;

  assert.ok(fbHook.includes('SKIP_COLLECTION_KEYS'));
  assert.ok(fbHook.includes('out.ids = idArr;'));
  assert.ok(fbHook.includes('out.fiberIds = idArr;'));
  assert.ok(fbHook.includes('out.domFiberHop = domHop;'));
  assert.ok(fbHook.includes('node.hdSrc'));
  assert.ok(fbContent.includes('canTrustUrlStoryId'));
  assert.ok(fbContent.includes('resolveFacebookProgressBarIndex'));
  assert.ok(fbContent.includes('probe?.fiberIds'));
  assert.ok(fbContent.includes('bestMultiTracks'));
  assert.ok(fbContent.includes('domHop='));
  assert.doesNotThrow(() => new vm.Script(fbHook, { filename: 'fb_hook.js' }));
  assert.doesNotThrow(() => new vm.Script(fbContent, { filename: 'fb_content.js' }));
});

test('evaluateWaStatusViewerSignals detects modern StyleX WhatsApp Status viewers without data-testid while ignoring normal chats', () => {
  // Legacy explicit marker
  assert.equal(evaluateWaStatusViewerSignals({ hasExplicitViewerAttr: true }), true);

  // Modern WhatsApp Web: fullscreen dialog with thin <div> top tracks (no data-testid, no role="progressbar")
  assert.equal(
    evaluateWaStatusViewerSignals({
      hasFullscreenOverlay: true,
      topThinTrackCount: 2,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
    }),
    true
  );

  // Modern WhatsApp Web: fullscreen overlay with localized Reply / Pause controls
  assert.equal(
    evaluateWaStatusViewerSignals({
      hasFullscreenOverlay: true,
      hasPlaybackOrAudioControl: true,
      hasLargeViewerMedia: true,
    }),
    true
  );
  assert.equal(
    evaluateWaStatusViewerSignals({
      hasFullscreenOverlay: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
    }),
    true
  );

  // Inline / non-modal Status Viewer (no role="dialog" wrapper)
  assert.equal(
    evaluateWaStatusViewerSignals({
      hasFullscreenOverlay: false,
      hasCloseOrBackControl: true,
      hasReplyComposer: true,
      hasLargeViewerMedia: true,
    }),
    true
  );

  // Normal WhatsApp Web chat view (large image in chat, no Status chrome or fullscreen overlay) -> MUST stay false
  assert.equal(
    evaluateWaStatusViewerSignals({
      hasFullscreenOverlay: false,
      hasLargeViewerMedia: true,
    }),
    false
  );
  assert.equal(
    evaluateWaStatusViewerSignals({
      hasFullscreenOverlay: true,
      hasCloseOrBackControl: false,
      hasLargeViewerMedia: false,
    }),
    false
  );
});

test('pickActiveWaStatusMediaCandidate rejects full-bleed blurred backdrop images in favor of crisp foreground Status media', () => {
  const viewport = { width: 1440, height: 900 };
  const idx = pickActiveWaStatusMediaCandidate(
    [
      // Huge full-screen blurred backdrop image behind a portrait Status photo
      {
        tag: 'img',
        src: 'blob:https://web.whatsapp.com/blurred-bg',
        width: 1440,
        height: 900,
        centerX: 720,
        centerY: 450,
        insideStatusOverlay: true,
        isBlurredBackdrop: true,
      },
      // Crisp centered portrait Status photo (smaller display area)
      {
        tag: 'img',
        src: 'blob:https://web.whatsapp.com/crisp-status-photo',
        width: 450,
        height: 800,
        naturalWidth: 1080,
        naturalHeight: 1920,
        centerX: 720,
        centerY: 450,
        insideStatusOverlay: true,
        isBlurredBackdrop: false,
      },
    ],
    viewport
  );
  assert.equal(idx, 1);

  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const waHook = files.find((f) => f.path === 'wa_hook.js')!.content;
  const waContent = files.find((f) => f.path === 'wa_content.js')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;

  assert.ok(waHook.includes('application/octet-stream'));
  assert.ok(waContent.includes('evaluateWaStatusViewerSignals'));
  assert.ok(waContent.includes('countTopThinProgressTracks'));
  assert.ok(waContent.includes('isElementBlurredBackdrop'));
  assert.ok(waContent.includes('manualDockPinned'));
  assert.ok(waContent.includes('found.meta?.tag'));
  assert.ok(popupJs.includes('forceShow: platform === \'whatsapp\''));
  assert.doesNotThrow(() => new vm.Script(waHook, { filename: 'wa_hook.js' }));
  assert.doesNotThrow(() => new vm.Script(waContent, { filename: 'wa_content.js' }));
  assert.doesNotThrow(() => new vm.Script(popupJs, { filename: 'popup.js' }));
});

test('parseContentRangeHeader parses valid 206 byte ranges and rejects malformed headers', () => {
  assert.deepEqual(parseContentRangeHeader('bytes 0-524287/3145728'), {
    start: 0,
    end: 524287,
    total: 3145728,
  });
  assert.deepEqual(parseContentRangeHeader('BYTES 524288-1048575/*'), {
    start: 524288,
    end: 1048575,
    total: null,
  });
  assert.equal(parseContentRangeHeader(''), null);
  assert.equal(parseContentRangeHeader('bytes */3145728'), null);
  assert.equal(parseContentRangeHeader('bytes 100-50/1000'), null);
  assert.equal(parseContentRangeHeader('bytes 0-1000/1000'), null);
  assert.equal(parseContentRangeHeader('items 0-10/20'), null);
});

test('shouldPreferMainWorldFetchForWaUrl routes same-origin WhatsApp HTTP(S) stream URLs through MAIN-world Service Worker only', () => {
  assert.equal(
    shouldPreferMainWorldFetchForWaUrl(
      'https://web.whatsapp.com/stream/video?token=abc',
      'https://web.whatsapp.com'
    ),
    true
  );
  assert.equal(
    shouldPreferMainWorldFetchForWaUrl(
      'https://web.whatsapp.com/pp?e=1',
      'https://web.whatsapp.com'
    ),
    true
  );
  assert.equal(
    shouldPreferMainWorldFetchForWaUrl(
      'blob:https://web.whatsapp.com/9f8e7d6c-1234',
      'https://web.whatsapp.com'
    ),
    false
  );
  assert.equal(
    shouldPreferMainWorldFetchForWaUrl(
      'data:image/jpeg;base64,/9j/4AAQ',
      'https://web.whatsapp.com'
    ),
    false
  );
  assert.equal(
    shouldPreferMainWorldFetchForWaUrl(
      'https://mmg.whatsapp.net/v/t62.7161-24/video.enc',
      'https://web.whatsapp.com'
    ),
    false
  );
  assert.equal(shouldPreferMainWorldFetchForWaUrl('', 'https://web.whatsapp.com'), false);
});

test('generated wa_hook.js and wa_content.js wire MAIN-world Service Worker fetch, 206 reassembly, and auto-wait for buffering Status videos', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const waHook = files.find((f) => f.path === 'wa_hook.js')!.content;
  const waContent = files.find((f) => f.path === 'wa_content.js')!.content;

  assert.ok(waHook.includes('RUSTY_WA_FETCH_URL_REQ'));
  assert.ok(waHook.includes('RUSTY_WA_FETCH_URL_RES'));
  assert.ok(waHook.includes('fetchViaPageServiceWorker'));
  assert.ok(waHook.includes('parseContentRangeHeader'));
  assert.ok(waHook.includes('respondBlobAsDataUrl'));

  assert.ok(waContent.includes('shouldPreferMainWorldFetchForWaUrl'));
  assert.ok(waContent.includes('requestUrlFetchFromMainHook'));
  assert.ok(waContent.includes('waitForReadyStatusMedia'));
  assert.ok(waContent.includes('wa_src_upgraded'));
  assert.ok(waContent.includes("waitingMedia: 'Menunggu media...'"));

  assert.doesNotThrow(() => new vm.Script(waHook, { filename: 'wa_hook.js' }));
  assert.doesNotThrow(() => new vm.Script(waContent, { filename: 'wa_content.js' }));
});

test('classifyWaViewerMode distinguishes WA Status, WA Profile Photo, and strictly rejects Chat Media Viewer', () => {
  // 1. WhatsApp Status Viewer (explicit status-v3 attr, thin top progress tracks, or reply bar) -> 'status'
  assert.equal(classifyWaViewerMode({ hasExplicitViewerAttr: true }), 'status');
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      topThinTrackCount: 2,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
    }),
    'status'
  );
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasReplyComposer: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
    }),
    'status'
  );

  // 2. Chat Media Viewer (photo or video clicked inside a chat) -> MUST return null!
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasExplicitChatMediaViewer: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
    }),
    null
  );
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasChatMediaToolbar: true,
      hasPlaybackOrAudioControl: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
      hasLargeVideoMedia: true,
    }),
    null
  );
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasMediaThumbStrip: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
    }),
    null
  );
  // Fallback guard: chat photo lightbox with 4 top-right action buttons (no progress/reply) -> null
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
      topRightActionCount: 4,
    }),
    null
  );

  // 3. Profile Photo Viewer (clean fullscreen modal with Close button + centered photo, <=2 top-right buttons, no video/status chrome) -> 'profile_photo'
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasCloseOrBackControl: true,
      hasLargeProfilePhotoCandidate: true,
      topRightActionCount: 1,
    }),
    'profile_photo'
  );
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
      hasLargeVideoMedia: false,
      topRightActionCount: 2,
    }),
    'profile_photo'
  );

  // Fullscreen video with only Close button (not a profile photo, no status chrome) -> null
  assert.equal(
    classifyWaViewerMode({
      hasFullscreenOverlay: true,
      hasCloseOrBackControl: true,
      hasLargeViewerMedia: true,
      hasLargeVideoMedia: true,
      topRightActionCount: 1,
    }),
    null
  );
});

test('WA Profile Photo uses distinct ProfilePhotos folder, wa_profile_ filename, allows large pps.whatsapp.net only in profile_photo mode, and collapsed badge is draggable', () => {
  const profilePath = buildMultiPlatformSavePath(
    {
      platform: 'whatsapp',
      username: 'Budi_Santoso',
      category: 'profile_photo',
      format: 'photo',
      shortcode: 'wa_profile_abc12',
      takenAt: '2026-12-18',
      ext: 'jpg',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(
    profilePath,
    'RustySquirrel/WhatsApp/Budi_Santoso/ProfilePhotos/Budi_Santoso_2026-12-18_wa_profile_abc12.jpg'
  );

  const viewport = { width: 1440, height: 900 };
  const ppsCandidates = [
    {
      tag: 'img' as const,
      src: 'https://pps.whatsapp.net/v/t61.24694-24/small_avatar.jpg',
      width: 140,
      height: 140,
      centerX: 120,
      centerY: 60,
      insideStatusOverlay: true,
    },
    {
      tag: 'img' as const,
      src: 'https://pps.whatsapp.net/v/t61.24694-24/full_profile_photo.jpg',
      width: 640,
      height: 640,
      centerX: 720,
      centerY: 450,
      insideStatusOverlay: true,
    },
  ];
  // Status mode must reject pps.whatsapp.net avatars
  assert.equal(pickActiveWaStatusMediaCandidate(ppsCandidates, viewport), -1);
  // Profile photo mode must select the large centered pps.whatsapp.net photo and skip the small header avatar
  assert.equal(
    pickActiveWaStatusMediaCandidate(ppsCandidates, viewport, { allowProfileAvatarCdn: true }),
    1
  );

  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const waContent = files.find((f) => f.path === 'wa_content.js')!.content;
  const fbContent = files.find((f) => f.path === 'fb_content.js')!.content;
  const bgJs = files.find((f) => f.path === 'background.js')!.content;

  assert.ok(waContent.includes('classifyWaViewerMode'));
  assert.ok(waContent.includes("dockTitleProfile: 'Rusty · WA Profil'"));
  assert.ok(waContent.includes("dockTitleProfile: 'Rusty · WA Profile'"));
  assert.ok(waContent.includes('hasExplicitChatMediaViewer'));
  assert.ok(waContent.includes('hasChatMediaToolbar'));
  assert.ok(waContent.includes('hasMediaThumbStrip'));
  assert.ok(waContent.includes("isProfile ? 'wa_profile_' : 'wa_'"));
  assert.ok(waContent.includes('enableDrag(acornBtn, dock,'));
  assert.ok(waContent.includes('clampDockIntoViewport'));
  assert.ok(fbContent.includes('enableDrag(acornBtn, dock, mode,'));
  assert.ok(fbContent.includes('clampFbDockIntoViewport'));
  assert.ok(bgJs.includes("if (cat === 'profile_photo' || cat === 'profile') return 'ProfilePhotos';"));

  assert.doesNotThrow(() => new vm.Script(waContent, { filename: 'wa_content.js' }));
  assert.doesNotThrow(() => new vm.Script(fbContent, { filename: 'fb_content.js' }));
  assert.doesNotThrow(() => new vm.Script(bgJs, { filename: 'background.js' }));
});

test('Threads URL parser, GraphQL/NDJSON carousel extractor, and save path builder work accurately', () => {
  assert.deepEqual(parseThreadsPostUrl('https://www.threads.com/@rusty.squirrel/post/DH3kLm9pQ2x'), {
    username: 'rusty.squirrel',
    code: 'DH3kLm9pQ2x',
  });
  assert.deepEqual(parseThreadsPostUrl('https://threads.net/@alice/post/AbC_12345-x/media'), {
    username: 'alice',
    code: 'AbC_12345-x',
  });
  assert.deepEqual(parseThreadsPostUrl('https://www.threads.net/t/ShortCode99'), {
    username: '',
    code: 'ShortCode99',
  });
  assert.equal(parseThreadsPostUrl('https://www.instagram.com/p/DH3kLm9pQ2x/'), null);

  const ndjsonPayload =
    'for (;;);{"data":{"media":{"code":"Car0usel1","pk":"9911","taken_at":1766188800,"user":{"username":"acorn_creator"},"carousel_media":[{"pk":"9911_1","image_versions2":{"candidates":[{"url":"https://scontent.cdninstagram.com/small.jpg","width":320,"height":320},{"url":"https://scontent.cdninstagram.com/full.jpg","width":1440,"height":1800}]}},{"pk":"9911_2","video_versions":[{"url":"https://scontent.cdninstagram.com/low.mp4","width":480,"height":640},{"url":"https://scontent.cdninstagram.com/hd.mp4","width":1080,"height":1440}]}]}}}\n' +
    '{"data":{"post":{"code":"SoloVid99","pk":"8822","taken_at":1766188800,"user":{"username":"forest_cam"},"video_versions":[{"url":"https://scontent.cdninstagram.com/solo_hd.mp4","width":1080,"height":1920}]}}}';

  const posts = extractThreadsPostsFromPayload(ndjsonPayload);
  assert.equal(posts.length, 2);

  const carousel = posts.find((p) => p.code === 'Car0usel1')!;
  assert.equal(carousel.username, 'acorn_creator');
  assert.equal(carousel.media.length, 2);
  assert.equal(carousel.media[0].format, 'photo');
  assert.equal(carousel.media[0].url, 'https://scontent.cdninstagram.com/full.jpg');
  assert.equal(carousel.media[1].format, 'video');
  assert.equal(carousel.media[1].url, 'https://scontent.cdninstagram.com/hd.mp4');

  const solo = posts.find((p) => p.code === 'SoloVid99')!;
  assert.equal(solo.username, 'forest_cam');
  assert.equal(solo.media[0].url, 'https://scontent.cdninstagram.com/solo_hd.mp4');

  const path = buildMultiPlatformSavePath(
    {
      platform: 'threads',
      username: 'acorn_creator',
      category: 'post',
      format: 'photo',
      shortcode: 'Car0usel1',
      takenAt: '2026-12-20',
      slideIndex: 1,
      ext: 'jpg',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(path, 'RustySquirrel/Threads/acorn_creator/Posts/acorn_creator_2026-12-20_Car0usel1_01.jpg');
});

test('Twitter/X URL parser, orig image upgrader, MP4 bitrate selector, and quote-tweet isolation work accurately', () => {
  assert.deepEqual(parseTwitterStatusUrl('https://x.com/rusty_dev/status/1889123456789012345/photo/1'), {
    username: 'rusty_dev',
    tweetId: '1889123456789012345',
  });
  assert.deepEqual(parseTwitterStatusUrl('https://mobile.twitter.com/i/web/status/1889123456789012345'), {
    username: '',
    tweetId: '1889123456789012345',
  });
  assert.equal(parseTwitterStatusUrl('https://x.com/home'), null);

  assert.equal(
    upgradeTwitterImageUrlToOrig('https://pbs.twimg.com/media/GhTestImg?format=jpg&name=small'),
    'https://pbs.twimg.com/media/GhTestImg?format=jpg&name=orig'
  );
  assert.equal(
    upgradeTwitterImageUrlToOrig('https://pbs.twimg.com/media/GhTestPng.png:large'),
    'https://pbs.twimg.com/media/GhTestPng?format=png&name=orig'
  );
  assert.equal(
    upgradeTwitterImageUrlToOrig('https://pbs.twimg.com/profile_images/123/avatar.jpg'),
    'https://pbs.twimg.com/profile_images/123/avatar.jpg'
  );

  const bestVar = pickBestTwitterVideoVariant([
    { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/ext_tw_video/1/pl.m3u8' },
    { content_type: 'video/mp4', bitrate: 632000, url: 'https://video.twimg.com/ext_tw_video/1/480.mp4' },
    { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/ext_tw_video/1/1080.mp4' },
  ]);
  assert.deepEqual(bestVar, {
    url: 'https://video.twimg.com/ext_tw_video/1/1080.mp4',
    bitrate: 2176000,
  });

  // Outer tweet has 1 video (with new core.screen_name location) AND quotes a different tweet with 1 photo.
  // Extraction must keep them strictly isolated under their own tweetIds!
  const graphqlPayload = {
    data: {
      tweetResult: {
        result: {
          rest_id: '2000000000000000001',
          core: {
            user_results: {
              result: {
                core: { screen_name: 'outer_author' },
              },
            },
          },
          legacy: {
            id_str: '2000000000000000001',
            created_at: 'Sat Dec 19 14:22:01 +0000 2026',
            extended_entities: {
              media: [
                {
                  id_str: 'm_outer_vid',
                  type: 'video',
                  original_info: { width: 1280, height: 720 },
                  video_info: {
                    variants: [
                      { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/outer.m3u8' },
                      { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/outer_sd.mp4' },
                      { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/outer_hd.mp4' },
                    ],
                  },
                },
              ],
            },
          },
          quoted_status_result: {
            result: {
              rest_id: '2000000000000000002',
              core: {
                user_results: {
                  result: {
                    legacy: { screen_name: 'quoted_author' },
                  },
                },
              },
              legacy: {
                id_str: '2000000000000000002',
                created_at: 'Fri Dec 18 10:00:00 +0000 2026',
                extended_entities: {
                  media: [
                    {
                      id_str: 'm_quoted_img',
                      type: 'photo',
                      media_url_https: 'https://pbs.twimg.com/media/QuotedPhoto.jpg',
                      original_info: { width: 2048, height: 1536 },
                    },
                  ],
                },
              },
            },
          },
        },
      },
    },
  };

  const tweets = extractTwitterTweetsFromPayload(graphqlPayload);
  assert.equal(tweets.length, 2);

  const outer = tweets.find((tw) => tw.tweetId === '2000000000000000001')!;
  assert.equal(outer.username, 'outer_author');
  assert.equal(outer.media.length, 1);
  assert.equal(outer.media[0].format, 'video');
  assert.equal(outer.media[0].url, 'https://video.twimg.com/outer_hd.mp4');

  const quoted = tweets.find((tw) => tw.tweetId === '2000000000000000002')!;
  assert.equal(quoted.username, 'quoted_author');
  assert.equal(quoted.media.length, 1);
  assert.equal(quoted.media[0].format, 'photo');
  assert.equal(quoted.media[0].url, 'https://pbs.twimg.com/media/QuotedPhoto?format=jpg&name=orig');

  const xPath = buildMultiPlatformSavePath(
    {
      platform: 'x',
      username: 'outer_author',
      category: 'post',
      format: 'video',
      shortcode: '2000000000000000001',
      takenAt: '2026-12-19',
      ext: 'mp4',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(xPath, 'RustySquirrel/X/outer_author/Posts/outer_author_2026-12-19_2000000000000000001.mp4');
});

test('generated Threads & Twitter/X scripts compile cleanly, default docks collapsed, and isolate X CDN from page injection', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const bgJs = files.find((f) => f.path === 'background.js')!.content;
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;
  const thHook = files.find((f) => f.path === 'th_hook.js')!.content;
  const thContent = files.find((f) => f.path === 'th_content.js')!.content;
  const xHook = files.find((f) => f.path === 'x_hook.js')!.content;
  const xContent = files.find((f) => f.path === 'x_content.js')!.content;

  // All new scripts must parse cleanly
  for (const [name, code] of [
    ['th_hook.js', thHook],
    ['th_content.js', thContent],
    ['x_hook.js', xHook],
    ['x_content.js', xContent],
    ['background.js', bgJs],
    ['options.js', optionsJs],
    ['popup.js', popupJs],
  ] as const) {
    assert.doesNotThrow(() => new vm.Script(code, { filename: name }), `Syntax error in ${name}`);
  }

  // background.js registers Threads & X scripts and restricts X script matches to X_PAGE_ORIGINS (not twimg.com)
  assert.ok(bgJs.includes("id: 'rusty-th-hook'"));
  assert.ok(bgJs.includes("id: 'rusty-th-content'"));
  assert.ok(bgJs.includes("id: 'rusty-x-hook'"));
  assert.ok(bgJs.includes("id: 'rusty-x-content'"));
  assert.ok(bgJs.includes('matches: X_PAGE_ORIGINS'));
  assert.ok(bgJs.includes("else if (platform === 'threads') folders.push('Threads');"));
  assert.ok(bgJs.includes("else if (platform === 'x') folders.push('X');"));

  // Options & Popup expose opt-in toggles & activation cards
  assert.ok(optionsHtml.includes('id="toggleThreadsMedia"'));
  assert.ok(optionsHtml.includes('id="toggleXMedia"'));
  assert.ok(optionsJs.includes('toggleThreadsMediaInput'));
  assert.ok(optionsJs.includes('toggleXMediaInput'));
  assert.ok(popupJs.includes("return { platform: 'threads', onMediaRoute: false };"));
  assert.ok(popupJs.includes("return { platform: 'x', onMediaRoute: false };"));

  // Both Threads & X docks default collapsed with strict containment
  assert.ok(thContent.includes("const DOCK_COLLAPSED_KEY = 'rusty_squirrel_th_dock_collapsed_v2'"));
  assert.ok(thContent.includes("const isCollapsedInit = storedCollapsed === '0' ? false : true;"));
  assert.ok(thContent.includes('ensureThDockResetStyle'));
  assert.ok(thContent.includes('data-rs-slot'));

  assert.ok(xContent.includes("const DOCK_COLLAPSED_KEY = 'rusty_squirrel_x_dock_collapsed_v2'"));
  assert.ok(xContent.includes("const isCollapsedInit = storedCollapsed === '0' ? false : true;"));
  assert.ok(xContent.includes('ensureXDockResetStyle'));
  assert.ok(xContent.includes('findQuoteCardContainers'));
  assert.ok(xContent.includes('upgradeImageToOrig'));
  assert.ok(xContent.includes('data-rs-slot'));
});

test('Twitter/X extractor parses unified_card videos and syndication mediaDetails cleanly', () => {
  const unifiedCardPayload = {
    data: {
      tweet: {
        rest_id: '3000000000000000001',
        core: { user_results: { result: { core: { screen_name: 'card_creator' } } } },
        legacy: { id_str: '3000000000000000001', created_at: 'Sun Dec 20 12:00:00 +0000 2026' },
        card: {
          legacy: {
            binding_values: [
              {
                key: 'unified_card',
                value: {
                  string_value: JSON.stringify({
                    media_entities: {
                      m1: {
                        id_str: 'card_vid_1',
                        type: 'video',
                        original_info: { width: 1920, height: 1080 },
                        video_info: {
                          variants: [
                            { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/card_sd.mp4' },
                            { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/card_hd.mp4' },
                          ],
                        },
                      },
                    },
                  }),
                },
              },
            ],
          },
        },
      },
    },
  };

  const cardTweets = extractTwitterTweetsFromPayload(unifiedCardPayload);
  assert.equal(cardTweets.length, 1);
  assert.equal(cardTweets[0].tweetId, '3000000000000000001');
  assert.equal(cardTweets[0].username, 'card_creator');
  assert.equal(cardTweets[0].media[0].url, 'https://video.twimg.com/card_hd.mp4');

  const syndicationPayload = {
    id_str: '3000000000000000002',
    created_at: 'Mon Dec 21 08:15:00 +0000 2026',
    user: { screen_name: 'embed_artist' },
    mediaDetails: [
      {
        id_str: 'syn_img_1',
        type: 'photo',
        media_url_https: 'https://pbs.twimg.com/media/SynPhoto.png',
        original_info: { width: 1600, height: 2000 },
      },
    ],
  };

  const synTweets = extractTwitterTweetsFromPayload(syndicationPayload);
  assert.equal(synTweets.length, 1);
  assert.equal(synTweets[0].username, 'embed_artist');
  assert.equal(synTweets[0].media[0].url, 'https://pbs.twimg.com/media/SynPhoto?format=png&name=orig');
});

test('v1.18.1 hardens X hook/content/syndication and prevents stuck Stashing across FB, IG, and WA Story/Status transitions', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const bgJs = files.find((f) => f.path === 'background.js')!.content;
  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  const waContent = files.find((f) => f.path === 'wa_content.js')!.content;
  const fbContent = files.find((f) => f.path === 'fb_content.js')!.content;
  const xHook = files.find((f) => f.path === 'x_hook.js')!.content;
  const xContent = files.find((f) => f.path === 'x_content.js')!.content;

  for (const [name, code] of [
    ['background.js', bgJs],
    ['content.js', contentJs],
    ['wa_content.js', waContent],
    ['fb_content.js', fbContent],
    ['x_hook.js', xHook],
    ['x_content.js', xContent],
  ] as const) {
    assert.doesNotThrow(() => new vm.Script(code, { filename: name }), `Syntax error in ${name}`);
  }

  // background.js: AbortController timeout/stall guard + X syndication fallback
  assert.ok(bgJs.includes('STALL_TIMEOUT_MS'));
  assert.ok(bgJs.includes('new AbortController()'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_FETCH_X_TWEET'));
  assert.ok(bgJs.includes('cdn.syndication.twimg.com/tweet-result'));

  // X hook & content: responseType === 'json', unified_card, quote-card primaryUser exclusion, click hijack guard, lightbox, syndication fallback
  assert.ok(xHook.includes("if (rType === 'json')"));
  assert.ok(xHook.includes('extractUnifiedCardMedia'));
  assert.ok(xHook.includes('fiber.memoizedState'));
  assert.ok(xContent.includes('if (primaryUser && box.contains(primaryUser)) continue;'));
  assert.ok(xContent.includes('injectInlineButtonIntoLightbox'));
  assert.ok(xContent.includes("btn.addEventListener('pointerdown', stopNav)"));
  assert.ok(xContent.includes('RUSTY_SQUIRREL_FETCH_X_TWEET'));
  assert.ok(xContent.includes('createAcornSvg'));

  // FB Story, IG Story, WA Status: slide/status transition unlock + run tokens + 55s safety watchdogs
  assert.ok(fbContent.includes('unlockFbStashOnTransition'));
  assert.ok(fbContent.includes('fb_slide_advanced'));
  assert.ok(fbContent.includes('fb_stash_watchdog'));

  assert.ok(contentJs.includes('__rustyOnStoryRouteChange'));
  assert.ok(contentJs.includes('STORY watchdog unlocked stuck Stash button'));
  assert.ok(contentJs.includes('storyBgContinuing'));

  assert.ok(waContent.includes('unlockWaStashOnTransition'));
  assert.ok(waContent.includes('wa_slide_advanced'));
  assert.ok(waContent.includes('wa_stash_watchdog'));
});

test('TikTok pure parsers handle video, photo-only carousel (no audio), Stories, and save paths', () => {
  // URL parser
  assert.deepEqual(parseTikTokUrl('https://www.tiktok.com/@rusty.creator/video/7412345678901234567'), {
    username: 'rusty.creator',
    itemId: '7412345678901234567',
    isPhoto: false,
    isStory: false,
  });
  assert.deepEqual(parseTikTokUrl('https://www.tiktok.com/@photo_artist/photo/7412345678901234568'), {
    username: 'photo_artist',
    itemId: '7412345678901234568',
    isPhoto: true,
    isStory: false,
  });
  assert.deepEqual(parseTikTokUrl('https://www.tiktok.com/@story_user/story/7412345678901234569'), {
    username: 'story_user',
    itemId: '7412345678901234569',
    isPhoto: false,
    isStory: true,
  });
  assert.equal(parseTikTokUrl('https://www.instagram.com/p/ABC123/'), null);

  // Video ranker: prefers H.264 no-watermark PlayAddr over downloadAddr and HEVC
  const bestVid = pickBestTikTokVideoUrl({
    width: 1080,
    height: 1920,
    downloadAddr: 'https://v16.tiktokcdn.com/watermarked.mp4',
    bitrateInfo: [
      {
        Bitrate: 900000,
        CodecType: 'h264',
        PlayAddr: { Width: 720, Height: 1280, UrlList: ['https://v16-webapp-prime.tiktok.com/vid_720.mp4'] },
      },
      {
        Bitrate: 2400000,
        CodecType: 'h264',
        PlayAddr: {
          Width: 1080,
          Height: 1920,
          UrlList: [
            'https://v16-webapp-prime.tiktok.com/vid_1080_a.mp4',
            'https://v16m.tiktokcdn.com/vid_1080_b.mp4',
          ],
        },
      },
      {
        Bitrate: 2600000,
        CodecType: 'h265_hvc1',
        PlayAddr: { Width: 1080, Height: 1920, UrlList: ['https://v16m.tiktokcdn.com/vid_1080_hevc.mp4'] },
      },
    ],
  });
  assert.ok(bestVid);
  assert.equal(bestVid.url, 'https://v16-webapp-prime.tiktok.com/vid_1080_a.mp4');
  assert.ok(bestVid.backupUrls.includes('https://v16m.tiktokcdn.com/vid_1080_b.mp4'));
  assert.ok(!bestVid.url.includes('watermarked'));

  // Photo Mode extractor: prefers JPG/PNG over HEIC and strictly returns photos only
  const slides = extractTikTokImagePostSlides(
    {
      images: [
        {
          imageWidth: 1080,
          imageHeight: 1440,
          imageURL: {
            urlList: [
              'https://p16-sign.tiktokcdn.com/slide1~tplv-photomode.heic',
              'https://p16-sign.tiktokcdn.com/slide1~tplv-photomode.jpeg',
            ],
          },
        },
        {
          imageWidth: 1080,
          imageHeight: 1440,
          imageURL: {
            urlList: ['https://p16-sign.tiktokcdn.com/slide2~tplv-photomode.webp'],
          },
        },
      ],
    },
    '7412345678901234568'
  );
  assert.equal(slides.length, 2);
  assert.equal(slides[0].url, 'https://p16-sign.tiktokcdn.com/slide1~tplv-photomode.jpeg');
  assert.equal(slides[0].ext, 'jpg');
  assert.equal(slides[1].ext, 'webp');

  // Full payload extraction: Video Post + Photo Mode Post (with music ignored!) + Web Story
  const payload = {
    __DEFAULT_SCOPE__: {
      'webapp.video-detail': {
        itemInfo: {
          itemStruct: {
            id: '7412345678901234567',
            createTime: 1766300000,
            author: { uniqueId: 'video_author' },
            video: {
              width: 1080,
              height: 1920,
              playAddr: 'https://v16-webapp-prime.tiktok.com/clean_video.mp4',
            },
          },
        },
      },
      'webapp.photo-detail': {
        itemStruct: {
          id: '7412345678901234568',
          createTime: 1766300100,
          author: { uniqueId: 'photo_author' },
          music: { playUrl: 'https://sf16-ies-music.tiktokcdn.com/song.mp3' },
          imagePost: {
            images: [
              { imageWidth: 1080, imageHeight: 1350, imageURL: { urlList: ['https://p16.tiktokcdn.com/p1.jpg'] } },
              { imageWidth: 1080, imageHeight: 1350, imageURL: { urlList: ['https://p16.tiktokcdn.com/p2.jpg'] } },
            ],
          },
        },
      },
      storyList: [
        {
          id: '7412345678901234569',
          createTime: 1766300200,
          isStory: true,
          author: { uniqueId: 'story_creator' },
          video: {
            width: 1080,
            height: 1920,
            playAddr: 'https://v16-webapp-prime.tiktok.com/story_clip.mp4',
          },
        },
      ],
    },
  };

  const extracted = extractTikTokItemsFromPayload(payload);
  assert.equal(extracted.length, 3);

  const vidItem = extracted.find((x) => x.itemId === '7412345678901234567')!;
  assert.equal(vidItem.isStory, false);
  assert.equal(vidItem.isPhotoPost, false);
  assert.equal(vidItem.media.length, 1);
  assert.equal(vidItem.media[0].format, 'video');

  const photoItem = extracted.find((x) => x.itemId === '7412345678901234568')!;
  assert.equal(photoItem.isPhotoPost, true);
  assert.equal(photoItem.media.length, 2);
  assert.ok(photoItem.media.every((m) => m.format === 'photo'), 'Photo Mode must exclude audio/music');

  const storyItem = extracted.find((x) => x.itemId === '7412345678901234569')!;
  assert.equal(storyItem.isStory, true);
  assert.equal(storyItem.username, 'story_creator');

  // Path routing: Posts vs Stories
  const postPath = buildMultiPlatformSavePath(
    {
      platform: 'tiktok',
      username: 'photo_author',
      category: 'post',
      format: 'photo',
      shortcode: '7412345678901234568',
      takenAt: '2026-12-21',
      slideIndex: 2,
      ext: 'jpg',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(postPath, 'RustySquirrel/TikTok/photo_author/Posts/photo_author_2026-12-21_7412345678901234568_02.jpg');

  const storyPath = buildMultiPlatformSavePath(
    {
      platform: 'tiktok',
      username: 'story_creator',
      category: 'story',
      format: 'video',
      shortcode: '7412345678901234569',
      takenAt: '2026-12-21',
      ext: 'mp4',
    },
    DEFAULT_FOLDER_SETTINGS
  );
  assert.equal(storyPath, 'RustySquirrel/TikTok/story_creator/Stories/story_creator_2026-12-21_7412345678901234569.mp4');
});

test('extension generator wires TikTok opt-in scripts, session fetch bridge, photo-only guard, and valid JS', () => {
  const files = generateExtensionFiles({ ...DEFAULT_FOLDER_SETTINGS, language: 'id' });
  const bgJs = files.find((f) => f.path === 'background.js')!.content;
  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  const popupJs = files.find((f) => f.path === 'popup.js')!.content;
  const ttHook = files.find((f) => f.path === 'tt_hook.js')!.content;
  const ttContent = files.find((f) => f.path === 'tt_content.js')!.content;

  for (const [name, code] of [
    ['tt_hook.js', ttHook],
    ['tt_content.js', ttContent],
    ['background.js', bgJs],
    ['options.js', optionsJs],
    ['popup.js', popupJs],
  ] as const) {
    assert.doesNotThrow(() => new vm.Script(code, { filename: name }), `Syntax error in ${name}`);
  }

  // background.js registers TikTok scripts strictly on TIKTOK_PAGE_ORIGINS & includes cookie-aware TikTok fetch
  assert.ok(bgJs.includes("id: 'rusty-tt-hook'"));
  assert.ok(bgJs.includes("id: 'rusty-tt-content'"));
  assert.ok(bgJs.includes('matches: TIKTOK_PAGE_ORIGINS'));
  assert.ok(bgJs.includes("else if (platform === 'tiktok') folders.push('TikTok');"));
  assert.ok(bgJs.includes('function isTikTokCdnUrl'));
  assert.ok(bgJs.includes("const creds = isTikTokCdnUrl(url) ? 'include' : 'omit';"));

  // Options & Popup expose opt-in toggle & activation card
  assert.ok(optionsHtml.includes('id="toggleTikTokMedia"'));
  assert.ok(optionsJs.includes('toggleTikTokMediaInput'));
  assert.ok(popupJs.includes("return { platform: 'tiktok', onMediaRoute: false };"));

  // tt_hook.js & tt_content.js enforce session fetch bridge, collapsed-by-default dock, containment, photo-only, and transition unlock
  assert.ok(ttHook.includes('RUSTY_TT_FETCH_MEDIA'));
  assert.ok(ttHook.includes("credentials: 'include'"));
  assert.ok(ttHook.includes('__UNIVERSAL_DATA_FOR_REHYDRATION__'));
  assert.ok(ttContent.includes("const DOCK_COLLAPSED_KEY = 'rusty_tt_dock_collapsed_v1'"));
  assert.ok(ttContent.includes("const isCollapsedInit = storedCollapsed === '0' ? false : true;"));
  assert.ok(ttContent.includes('ensureTikTokDockResetStyle'));
  assert.ok(ttContent.includes('unlockDockOnTransition'));
  assert.ok(ttContent.includes("rawMedia = rawMedia.filter((m) => m.format === 'photo')"));
});








