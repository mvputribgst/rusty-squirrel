import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { DEFAULT_FOLDER_SETTINGS } from './rustEngine';
import { generateExtensionFiles } from './extensionGenerator';
import {
  FB_HOST_ORIGINS,
  WA_HOST_ORIGINS,
  buildMultiPlatformSavePath,
  extractFacebookMediaRecordsFromPayload,
  mimeTypeToExtension,
  parseFacebookMediaUrl,
  pickActiveWaStatusMediaCandidate,
  pickBestFacebookMediaRecord,
  sanitizePlatformContactName,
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

test('parseFacebookMediaUrl matches Stories and Reels routes and rejects non-media or unrelated hosts', () => {
  assert.deepEqual(
    parseFacebookMediaUrl('https://www.facebook.com/stories/1000123456789/UzpfSVNDOjE5ODc2NTQzMjE=/'),
    {
      mode: 'story',
      bucketId: '1000123456789',
      storyId: 'UzpfSVNDOjE5ODc2NTQzMjE=',
      reelId: '',
    }
  );
  assert.deepEqual(parseFacebookMediaUrl('https://m.facebook.com/reel/884422119900/'), {
    mode: 'reel',
    bucketId: '',
    storyId: '',
    reelId: '884422119900',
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
  assert.deepEqual(manifest.optional_host_permissions, [...WA_HOST_ORIGINS, ...FB_HOST_ORIGINS]);
  assert.ok(
    !manifest.host_permissions.includes('https://web.whatsapp.com/*'),
    'WhatsApp Web must stay opt-in via optional_host_permissions'
  );
  assert.ok(
    !manifest.host_permissions.includes('https://www.facebook.com/*'),
    'Facebook must stay opt-in via optional_host_permissions'
  );

  for (const scriptName of ['wa_hook.js', 'wa_content.js', 'fb_hook.js', 'fb_content.js']) {
    const entry = files.find((f) => f.path === scriptName);
    assert.ok(entry, `Expected generated file ${scriptName}`);
    assert.doesNotThrow(
      () => new vm.Script(entry.content, { filename: scriptName }),
      `Syntax error in ${scriptName}`
    );
  }

  const bgJs = files.find((f) => f.path === 'background.js')!.content;
  assert.ok(bgJs.includes('syncExtraPlatformScripts'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS'));
  assert.ok(bgJs.includes('RUSTY_SQUIRREL_SAVE_DATA_ITEM'));
  assert.ok(bgJs.includes('saveDataUrlItem'));
  assert.ok(bgJs.includes("if (platform === 'whatsapp') folders.push('WhatsApp');"));
  assert.ok(bgJs.includes("else if (platform === 'facebook') folders.push('Facebook');"));

  const optionsHtml = files.find((f) => f.path === 'options.html')!.content;
  assert.ok(optionsHtml.includes('id="extraPlatformsCard"'));
  assert.ok(optionsHtml.includes('id="toggleWaStatus"'));
  assert.ok(optionsHtml.includes('id="toggleFbMedia"'));

  const optionsJs = files.find((f) => f.path === 'options.js')!.content;
  assert.ok(optionsJs.includes('refreshExtraPlatformToggles'));
  assert.ok(optionsJs.includes('RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS'));
});
