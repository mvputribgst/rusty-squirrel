import type { FolderSettings } from '../rustEngine.ts';

export function buildDefaultConfigJson(settings: FolderSettings, lang: 'id' | 'en'): string {
  return JSON.stringify(
    {
      baseFolder: settings.baseFolder.trim() || 'RustySquirrel',
      groupByUsername: settings.groupByUsername,
      groupByCategory: settings.groupByCategory,
      groupHighlightSubfolder: settings.groupHighlightSubfolder,
      filenameTemplate: settings.filenameTemplate,
      conflictAction: settings.conflictAction,
      downloadMode: settings.downloadMode || 'browser',
      alwaysSelectHighestHd: settings.alwaysSelectHighestHd,
      skipVideoOnlyPosts: Boolean(settings.skipVideoOnlyPosts),
      skipCollectionUnsave: Boolean(settings.skipCollectionUnsave),
      wheelSlideNavigation: settings.wheelSlideNavigation !== false,
      defaultDarkMode: settings.defaultDarkMode,
      defaultSavedLimit: 30,
      defaultAutoUnsave: true,
      autoReportErrors: true,
      language: lang,
    },
    null,
    2
  );
}

export function buildExtensionManifestJson(extensionVersion: string): string {
  return JSON.stringify(
    {
      manifest_version: 3,
      name: 'Rusty Squirrel',
      short_name: 'Rusty Squirrel',
      version: extensionVersion,
      description:
        'Stash & Hoard Instagram photos, Reels, Stories, Highlights, and Saved posts locally in original quality.',
      permissions: ['downloads', 'storage', 'activeTab', 'scripting'],
      host_permissions: [
        'https://www.instagram.com/*',
        'https://*.cdninstagram.com/*',
        'https://*.fbcdn.net/*',
      ],
      optional_host_permissions: [
        'https://web.whatsapp.com/*',
        'https://*.facebook.com/*',
        'https://*.threads.com/*',
        'https://*.threads.net/*',
        'https://*.x.com/*',
        'https://*.twitter.com/*',
        'https://*.twimg.com/*',
        'https://*.tiktok.com/*',
        'https://*.tiktokcdn.com/*',
        'https://*.tiktokcdn-us.com/*',
        'https://*.tiktokcdn-eu.com/*',
        'https://*.tiktokv.com/*',
        'https://*.tiktokv.us/*',
      ],
      action: {
        default_popup: 'popup.html',
        default_title: 'Rusty Squirrel',
        default_icon: {
          '16': 'icons/icon16.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      background: {
        service_worker: 'background.js',
        type: 'module',
      },
      content_scripts: [
        {
          matches: ['https://www.instagram.com/*'],
          js: ['ig_hook.js'],
          run_at: 'document_start',
          world: 'MAIN',
        },
        {
          matches: ['https://www.instagram.com/*'],
          js: ['content.js'],
          run_at: 'document_idle',
        },
      ],
      web_accessible_resources: [
        {
          resources: ['icons/*.png'],
          matches: ['https://www.instagram.com/*'],
        },
      ],
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
      },
      icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    null,
    2
  );
}
