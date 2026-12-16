import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronRight,
  Download,
  FolderCog,
  Heart,
  MessageCircle,
  Minimize2,
  Play,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { generateExtensionPngIcon, pngBytesToDataUrl } from '../utils/pngGenerator';
import { EXTENSION_BASE_VERSION } from '../utils/extensionVersion';
import {
  DEFAULT_HOARD_LIMIT,
  DEFAULT_SAVED_AUTO_UNSAVE,
  buildAutoSavePath,
  formatSavedBatchSummary,
  type AppLanguage,
  type FolderSettings,
  type InstagramMediaItem,
} from '../utils/rustEngine';

const SQUIRREL_POST_IMG = '/assets/samples/squirrel_post_acorns.jpg';
const SQUIRREL_STORY_IMG = '/assets/samples/squirrel_story_portrait.jpg';
const SQUIRREL_HIGHLIGHT_IMG = '/assets/samples/squirrel_highlight_acorn.jpg';
const SQUIRREL_REEL_AUTUMN_IMG = '/assets/samples/squirrel_reel_autumn.jpg';
const SQUIRREL_REEL_HAZELNUT_IMG = '/assets/samples/squirrel_reel_hazelnut.jpg';
const SQUIRREL_PRIVATE_IMG = '/assets/samples/squirrel_private_eating.jpg';

function AcornGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="block shrink-0">
      <path d="M12 2.2c.85 0 1.45.45 1.85 1.15" stroke="#fbbf24" strokeWidth="1.9" strokeLinecap="round" />
      <path
        d="M5.5 9.2C5.5 6.4 8.4 4.5 12 4.5s6.5 1.9 6.5 4.7c0 .8-.55 1.3-1.35 1.3H6.85c-.8 0-1.35-.5-1.35-1.3Z"
        fill="#b45309"
        stroke="#fde68a"
        strokeWidth="1.2"
      />
      <path
        d="M7.2 10.5h9.6v1.8c0 4.3-2.4 7.7-4.8 9.2-2.4-1.5-4.8-4.9-4.8-9.2v-1.8Z"
        fill="url(#rsSimAcornBody)"
        stroke="#fde68a"
        strokeWidth="1.2"
      />
      <path d="M9.6 12.6c0 2.3.8 4.4 2 5.9" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" strokeLinecap="round" />
      <defs>
        <linearGradient id="rsSimAcornBody" x1="7" y1="10.5" x2="17" y2="21.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f59e0b" />
          <stop offset="1" stopColor="#e1306c" />
        </linearGradient>
      </defs>
    </svg>
  );
}

type ExtensionSurfaceId = 'post' | 'story' | 'reels' | 'saved' | 'popup';

interface ExtensionGuideViewProps {
  settings: FolderSettings;
  language: AppLanguage;
  onDownloadExtension: () => void;
  onOpenFolderSettings: () => void;
  onOpenInstallGuide: () => void;
}

interface SurfaceTabMeta {
  id: ExtensionSurfaceId;
  label: string;
  shortDesc: string;
  urlBar: string;
  headline: string;
  summary: string;
  whereItAppears: string;
  howToUse: string[];
  localNote: string;
  sampleItem: InstagramMediaItem;
}

const SAMPLE_ITEMS: Record<ExtensionSurfaceId, InstagramMediaItem> = {
  post: {
    id: 'sim-post',
    shortcode: 'DD9xK2pL8mQ',
    username: 'rusty.acorns',
    profileType: 'public',
    category: 'post',
    format: 'photo',
    caption: 'Panen biji ek musim gugur di dahan Quercus robur.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: SQUIRREL_POST_IMG,
    candidates: [
      { id: 'orig', label: 'Original', width: 2048, height: 1536, codec: 'JPEG', sizeBytes: 2_840_000, url: SQUIRREL_POST_IMG },
    ],
  },
  story: {
    id: 'sim-highlight',
    shortcode: 'HL_OakVault02',
    username: 'rusty.acorns',
    profileType: 'public',
    category: 'highlight',
    highlightName: 'Oak Harvest',
    format: 'photo',
    caption: 'Biji ek matang siap dipungut untuk cadangan musim dingin.',
    takenAt: '2026-12-11',
    aspectRatio: '3:4',
    thumbnailUrl: SQUIRREL_HIGHLIGHT_IMG,
    candidates: [
      { id: 'orig', label: 'Original', width: 1440, height: 1920, codec: 'JPEG', sizeBytes: 2_310_000, url: SQUIRREL_HIGHLIGHT_IMG },
    ],
  },
  reels: {
    id: 'sim-reel',
    shortcode: 'RL_AutumnOak92',
    username: 'rusty.acorns',
    profileType: 'public',
    category: 'reel',
    format: 'video',
    caption: 'Tupai merah melompat di antara dedaunan musim gugur.',
    takenAt: '2026-12-11',
    aspectRatio: '9:16',
    thumbnailUrl: SQUIRREL_REEL_AUTUMN_IMG,
    candidates: [
      { id: 'orig', label: '1080p MP4', width: 1080, height: 1920, codec: 'MP4 (H.264)', sizeBytes: 21_600_000, url: SQUIRREL_REEL_AUTUMN_IMG },
    ],
  },
  saved: {
    id: 'sim-saved',
    shortcode: 'SV_OakHollow04',
    username: 'oakhollow.vault',
    profileType: 'private',
    category: 'saved',
    format: 'photo',
    caption: 'Arsip sarang oak — tupai merah menyantap kacang di dahan.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: SQUIRREL_PRIVATE_IMG,
    candidates: [
      { id: 'orig', label: 'Original', width: 1440, height: 1440, codec: 'JPEG', sizeBytes: 1_940_000, url: SQUIRREL_PRIVATE_IMG },
    ],
  },
  popup: {
    id: 'sim-popup',
    shortcode: 'DD9xK2pL8mQ',
    username: 'rusty.acorns',
    profileType: 'public',
    category: 'post',
    format: 'photo',
    caption: 'Pratinjau & Hoard selektif langsung dari popup Chrome & Brave.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: SQUIRREL_POST_IMG,
    candidates: [
      { id: 'orig', label: 'Original', width: 2048, height: 1536, codec: 'JPEG', sizeBytes: 2_840_000, url: SQUIRREL_POST_IMG },
    ],
  },
};

const SURFACE_TABS_BY_LANG: Record<AppLanguage, SurfaceTabMeta[]> = {
  id: [
    {
      id: 'post',
      label: 'Postingan & Carousel',
      shortDesc: 'Tombol Stash sejajar ikon Bookmark',
      urlBar: 'https://www.instagram.com/p/DD9xK2pL8mQ/',
      headline: 'Tombol Stash ringkas sejajar ikon Bookmark',
      summary:
        'Setiap postingan foto, video, maupun carousel otomatis mendapat tombol Stash (memungut) tepat di sebelah ikon Simpan—tanpa embel-embel "HD" karena Rusty selalu mengambil kualitas asli tertinggi.',
      whereItAppears: 'Beranda, halaman profil, postingan publik & akun privat yang Anda ikuti.',
      howToUse: [
        'Buka beranda atau postingan Instagram seperti biasa.',
        'Klik Stash di sebelah kiri ikon Bookmark — Anda bisa langsung klik beberapa postingan berurutan untuk masuk antrean memungut otomatis.',
        'Setelah selesai terverifikasi, tombol berubah permanen menjadi hijau ✓ Stashed dan tetap diingat saat halaman dibuka lagi.',
      ],
      localNote:
        'Shortcode publik (11 karakter) dan privat (38–39 karakter) didekode lokal di browser lalu disimpan ke subfolder Posts memakai sesi login Anda sendiri.',
      sampleItem: SAMPLE_ITEMS.post,
    },
    {
      id: 'story',
      label: 'Story & Highlight',
      shortDesc: 'Dock Rusty · Story: Stash & Hoard',
      urlBar: 'https://www.instagram.com/stories/highlights/17992837465123456/',
      headline: 'Dock seragam dengan Stash (slide ini) & Hoard (semua slide)',
      summary:
        'Saat membuka Story atau Highlight, dock Liquid Glass Rusty · Story muncul otomatis di pojok kanan bawah. Pungut hanya slide yang sedang tampil dengan Stash, atau kumpulkan semua slide sekaligus dengan Hoard.',
      whereItAppears: '/stories/<username>/ dan /stories/highlights/<id>/',
      howToUse: [
        'Buka Story aktif atau koleksi Highlight dari profil mana saja.',
        'Klik Stash untuk memungut slide yang sedang tampil (terdeteksi otomatis dari progress bar).',
        'Atau klik Hoard untuk mengumpulkan seluruh slide ke folder Stories atau Highlights/<Judul>.',
      ],
      localNote:
        'Dilengkapi bilah progres per file (MB & %) serta jalur cadangan DOM otomatis bila endpoint sementara dibatasi.',
      sampleItem: SAMPLE_ITEMS.story,
    },
    {
      id: 'reels',
      label: 'Reels Layar Penuh',
      shortDesc: 'Dock Rusty · Reels: Stash MP4 + audio',
      urlBar: 'https://www.instagram.com/reels/',
      headline: 'Stash video MP4 asli lengkap dengan audio',
      summary:
        'Di tab Reels layar penuh yang digulir vertikal, dock Rusty · Reels mendeteksi video yang sedang diputar di tengah layar lalu memungut berkas MP4 asli (bukan potongan blob) langsung ke folder Reels.',
      whereItAppears: '/reels/ (feed vertikal layar penuh) dan /reel/<shortcode>/',
      howToUse: [
        'Gulir tab Reels seperti biasa hingga menemukan video yang ingin dipungut.',
        'Klik Stash di dock kanan atas (bebas dari widget Pesan di kanan bawah, dan bisa digeser).',
        'Pantau progres unduhan langsung di dock—berkas MP4 tertinggi otomatis tersimpan ke folder Reels.',
      ],
      localNote:
        'Tetap akurat meskipun bilah alamat hanya menampilkan /reels/ tanpa kode shortcode video.',
      sampleItem: SAMPLE_ITEMS.reels,
    },
    {
      id: 'saved',
      label: 'Postingan Tersimpan',
      shortDesc: 'Dock Rusty · Saved: Hoard, Forage (Y/H/N) & jaga koleksi',
      urlBar: 'https://www.instagram.com/oakhollow.vault/saved/all-posts/',
      headline: 'Hoard massal, Mode Forage (Y/H/N), & pelindung item Collection',
      summary:
        'Buka halaman Saved -> All Posts atau koleksi tersimpan. Dock Rusty · Saved tampil ringkas di tengah atas layar dengan tombol Hoard (default 30 + auto-unsave) dan Mode Forage untuk memilah satu per satu (Y = Stash + Unsave + Next, H = Slide berikutnya, N = Lewati), plus opsi Pertahankan koleksi agar item dalam Collection tidak ikut ter-unsave.',
      whereItAppears: 'Tengah atas layar di /<username>/saved/all-posts/ dan koleksi /saved/<nama>/<id>/',
      howToUse: [
        'Klik Hoard untuk mengunduh massal (default 30 post + auto-unsave), atau klik Forage untuk memilah satu per satu dengan keyboard.',
        'Saat Mode Forage aktif pada modal postingan, tekan Y untuk Stash + Unsave otomatis + Next, H untuk melihat slide carousel berikutnya, N untuk Lewati (Next), atau Esc untuk keluar.',
        'Buka tombol Opsi (sliders) untuk mengaktifkan Pertahankan koleksi agar item di dalam Collection tetap diunduh tetapi tidak di-unsave.',
      ],
      localNote:
        'Setiap item dari Saved otomatis masuk ke kategori Instagram aslinya (Posts atau Reels) di dalam RustySquirrel/<username>/.',
      sampleItem: SAMPLE_ITEMS.saved,
    },
    {
      id: 'popup',
      label: 'Popup & Pengaturan',
      shortDesc: 'Auto-scroll profil, info Stash/Hoard, riwayat & log',
      urlBar: 'chrome-extension://rusty-squirrel/popup.html',
      headline: 'Kontrol Hoard selektif, kamus singkat & pengaturan lokal',
      summary:
        'Klik ikon tupai Rusty Squirrel di toolbar Chrome atau Brave untuk memindai halaman aktif, menjalankan Auto-Scroll profil panjang, melihat ringkasan Stash/Hoard, atau membuka Pengaturan untuk cek riwayat & deteksi duplikat.',
      whereItAppears: 'Bilah ekstensi Chrome & Brave di kanan atas browser.',
      howToUse: [
        'Klik ikon Rusty Squirrel di toolbar saat membuka tab instagram.com.',
        'Gunakan Pindai Halaman Ini atau Auto-Scroll Profil, lalu klik Hoard untuk mengumpulkan item terpilih.',
        'Klik Pengaturan di kanan atas popup untuk mengatur folder RustySquirrel, bahasa ID/EN, riwayat lokal, atau pemindai duplikat.',
      ],
      localNote:
        'Preferensi, riwayat unduhan, dan log diagnostik tersimpan 100% di chrome.storage.local tanpa akun tambahan atau server pihak ketiga.',
      sampleItem: SAMPLE_ITEMS.popup,
    },
  ],
  en: [
    {
      id: 'post',
      label: 'Posts & Carousels',
      shortDesc: 'Clean Stash button aligned beside Bookmark',
      urlBar: 'https://www.instagram.com/p/DD9xK2pL8mQ/',
      headline: 'Clean Stash button right beside the Bookmark icon',
      summary:
        'Every photo, video, or multi-slide carousel automatically gets a crisp Stash button next to Save—no redundant "HD" badge because Rusty always pulls the highest native quality.',
      whereItAppears: 'Home feed, profile pages, public posts & private accounts you follow.',
      howToUse: [
        'Browse your Instagram feed or open any post as usual.',
        'Click Stash beside Bookmark — click multiple posts in a row to queue them sequentially without rate limits.',
        'Once verified complete, the button stays permanently green as ✓ Stashed across scrolling and reloads.',
      ],
      localNote:
        'Both public (11-char) and private (38–39-char) shortcodes decode locally and save into Posts using your own logged-in session.',
      sampleItem: SAMPLE_ITEMS.post,
    },
    {
      id: 'story',
      label: 'Stories & Highlights',
      shortDesc: 'Rusty · Story dock: Stash & Hoard',
      urlBar: 'https://www.instagram.com/stories/highlights/17992837465123456/',
      headline: 'Unified dock with Stash (this slide) & Hoard (all slides)',
      summary:
        'Whenever you open a Story or Highlight, the Liquid Glass Rusty · Story dock appears automatically. Click Stash for the active slide or Hoard to archive every slide into Stories or Highlights.',
      whereItAppears: '/stories/<username>/ and /stories/highlights/<id>/',
      howToUse: [
        'Open an active Story or any Highlight album from any profile.',
        'Click Stash to save the currently visible slide (detected automatically from the progress bar).',
        'Or click Hoard to archive every slide into Stories or Highlights/<Title>.',
      ],
      localNote:
        'Includes live per-file progress (MB & %) plus automatic DOM fallback if an endpoint is temporarily throttled.',
      sampleItem: SAMPLE_ITEMS.story,
    },
    {
      id: 'reels',
      label: 'Fullscreen Reels',
      shortDesc: 'Rusty · Reels dock: Stash MP4 + audio',
      urlBar: 'https://www.instagram.com/reels/',
      headline: 'Stash original MP4 video complete with audio',
      summary:
        'Inside the vertical fullscreen Reels feed, the draggable Rusty · Reels dock detects the centered playing video and saves the original MP4 file (never a broken blob) straight into Reels.',
      whereItAppears: '/reels/ (fullscreen vertical feed) and /reel/<shortcode>/',
      howToUse: [
        'Scroll through the Reels tab until you find a video worth keeping.',
        'Click Stash in the top-right draggable dock (clear of Instagram’s bottom-right Messages widget).',
        'Watch live per-file progress right on the dock as the highest-quality MP4 saves into Reels.',
      ],
      localNote:
        'Stays accurate even when the address bar only displays /reels/ without a shortcode.',
      sampleItem: SAMPLE_ITEMS.reels,
    },
    {
      id: 'saved',
      label: 'Saved Posts',
      shortDesc: 'Rusty · Saved: Hoard, Forage (Y/H/N) & keep collections',
      urlBar: 'https://www.instagram.com/oakhollow.vault/saved/all-posts/',
      headline: 'Bulk Hoard, Forage Mode (Y/H/N), & Collection unsave guard',
      summary:
        'Open Saved -> All Posts or any collection. The compact top-center Rusty · Saved dock offers bulk Hoard (default 30 + auto-unsave), keyboard Forage Mode (Y = Stash + Auto-unsave + Next, H = Next slide, N = Skip), and a Keep collections option that keeps Collection items saved.',
      whereItAppears: 'Top-center on /<username>/saved/all-posts/ and /saved/<collection>/<id>/',
      howToUse: [
        'Click Hoard for bulk archiving (30 posts + auto-unsave ready), or click Forage to sift posts one by one with your keyboard.',
        'In Forage Mode with a post open, press Y to Stash + Auto-unsave + advance Next, H to view the next carousel slide, N to Skip (Next), or Esc to exit.',
        'Toggle Options (sliders) to enable Keep collections so posts saved inside an Instagram Collection are downloaded without being unsaved.',
      ],
      localNote:
        'Items hoarded from Saved route automatically to their true Instagram category (Posts or Reels) inside RustySquirrel/<username>/.',
      sampleItem: SAMPLE_ITEMS.saved,
    },
    {
      id: 'popup',
      label: 'Popup & Settings',
      shortDesc: 'Auto-scroll, Stash/Hoard hint, history & logs',
      urlBar: 'chrome-extension://rusty-squirrel/popup.html',
      headline: 'Selective Hoard controls, quick glossary & local settings',
      summary:
        'Click the Rusty Squirrel icon in Chrome or Brave to scan the active tab, auto-scroll long profiles, glance at the Stash/Hoard guide, or open Settings for local history and duplicate scanning.',
      whereItAppears: 'Chrome & Brave extensions toolbar at the top-right of your browser.',
      howToUse: [
        'Click the Rusty Squirrel squirrel icon in the toolbar while on instagram.com.',
        'Use Scan This Page or Auto-Scroll Profile, then click Hoard to archive selected media.',
        'Click Settings in the popup header to customize RustySquirrel folders, switch EN/ID, view stats, or run the duplicate scanner.',
      ],
      localNote:
        'Preferences, download history, and diagnostic logs stay 100% in chrome.storage.local with zero external servers.',
      sampleItem: SAMPLE_ITEMS.popup,
    },
  ],
};

const STORY_SLIDES_BY_LANG: Record<
  AppLanguage,
  { id: number; title: string; image: string; shortcode: string }[]
> = {
  id: [
    { id: 0, title: 'Slide 1 · Biji Ek Matang', image: SQUIRREL_HIGHLIGHT_IMG, shortcode: 'HL_OakVault01' },
    { id: 1, title: 'Slide 2 · Potret Tupai Merah', image: SQUIRREL_STORY_IMG, shortcode: 'HL_OakVault02' },
    { id: 2, title: 'Slide 3 · Panen Ranting Ek', image: SQUIRREL_POST_IMG, shortcode: 'HL_OakVault03' },
  ],
  en: [
    { id: 0, title: 'Slide 1 · Ripe Oak Acorn', image: SQUIRREL_HIGHLIGHT_IMG, shortcode: 'HL_OakVault01' },
    { id: 1, title: 'Slide 2 · Red Squirrel Portrait', image: SQUIRREL_STORY_IMG, shortcode: 'HL_OakVault02' },
    { id: 2, title: 'Slide 3 · Oak Branch Harvest', image: SQUIRREL_POST_IMG, shortcode: 'HL_OakVault03' },
  ],
};

const REEL_SLIDES_BY_LANG: Record<
  AppLanguage,
  { id: number; title: string; image: string; shortcode: string }[]
> = {
  id: [
    { id: 0, title: '@rusty.acorns · Tupai di Daun Gugur', image: SQUIRREL_REEL_AUTUMN_IMG, shortcode: 'RL_AutumnOak92' },
    { id: 1, title: '@rusty.acorns · Camilan Hazelnut Pagi', image: SQUIRREL_REEL_HAZELNUT_IMG, shortcode: 'RL_Hazelnut41' },
  ],
  en: [
    { id: 0, title: '@rusty.acorns · Squirrel in Autumn Leaves', image: SQUIRREL_REEL_AUTUMN_IMG, shortcode: 'RL_AutumnOak92' },
    { id: 1, title: '@rusty.acorns · Morning Hazelnut Snack', image: SQUIRREL_REEL_HAZELNUT_IMG, shortcode: 'RL_Hazelnut41' },
  ],
};

const SAVED_GRID_BY_LANG: Record<
  AppLanguage,
  { id: string; image: string; label: string; inCollection?: boolean; slides?: string[] }[]
> = {
  id: [
    {
      id: 'sv-1',
      image: SQUIRREL_POST_IMG,
      label: 'Biji Ek Tuntorp',
      slides: [SQUIRREL_POST_IMG, SQUIRREL_HIGHLIGHT_IMG, SQUIRREL_STORY_IMG],
    },
    { id: 'sv-2', image: SQUIRREL_HIGHLIGHT_IMG, label: 'Ek Keila', inCollection: true },
    {
      id: 'sv-3',
      image: SQUIRREL_REEL_AUTUMN_IMG,
      label: 'Daun Gugur',
      slides: [SQUIRREL_REEL_AUTUMN_IMG, SQUIRREL_POST_IMG],
    },
    { id: 'sv-4', image: SQUIRREL_PRIVATE_IMG, label: 'Sarang Oak', inCollection: true },
    { id: 'sv-5', image: SQUIRREL_STORY_IMG, label: 'Tupai Merah' },
    { id: 'sv-6', image: SQUIRREL_REEL_HAZELNUT_IMG, label: 'Hazelnut' },
  ],
  en: [
    {
      id: 'sv-1',
      image: SQUIRREL_POST_IMG,
      label: 'Tuntorp Acorns',
      slides: [SQUIRREL_POST_IMG, SQUIRREL_HIGHLIGHT_IMG, SQUIRREL_STORY_IMG],
    },
    { id: 'sv-2', image: SQUIRREL_HIGHLIGHT_IMG, label: 'Keila Acorn', inCollection: true },
    {
      id: 'sv-3',
      image: SQUIRREL_REEL_AUTUMN_IMG,
      label: 'Autumn Leaves',
      slides: [SQUIRREL_REEL_AUTUMN_IMG, SQUIRREL_POST_IMG],
    },
    { id: 'sv-4', image: SQUIRREL_PRIVATE_IMG, label: 'Oak Hollow', inCollection: true },
    { id: 'sv-5', image: SQUIRREL_STORY_IMG, label: 'Red Squirrel' },
    { id: 'sv-6', image: SQUIRREL_REEL_HAZELNUT_IMG, label: 'Hazelnut' },
  ],
};

export function ExtensionGuideView({
  settings,
  language,
  onDownloadExtension,
  onOpenFolderSettings,
  onOpenInstallGuide,
}: ExtensionGuideViewProps) {
  const isEn = language === 'en';
  const [activeSurface, setActiveSurface] = useState<ExtensionSurfaceId>('post');
  const [postBtnState, setPostBtnState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [storySlideIdx, setStorySlideIdx] = useState<number>(1);
  const [storyFeedback, setStoryFeedback] = useState<string>('');
  const [reelIdx, setReelIdx] = useState<number>(0);
  const [reelFeedback, setReelFeedback] = useState<string>('');
  const [savedLimit, setSavedLimit] = useState<number>(DEFAULT_HOARD_LIMIT);
  const [savedAutoUnsave, setSavedAutoUnsave] = useState<boolean>(DEFAULT_SAVED_AUTO_UNSAVE);
  const [savedSkipCollection, setSavedSkipCollection] = useState<boolean>(
    Boolean(settings.skipCollectionUnsave)
  );
  const [savedSkipVideos, setSavedSkipVideos] = useState<boolean>(false);
  const [savedOptionsOpen, setSavedOptionsOpen] = useState<boolean>(false);
  const [savedReviewActive, setSavedReviewActive] = useState<boolean>(false);
  const [savedReviewReachedEnd, setSavedReviewReachedEnd] = useState<boolean>(false);
  const [savedReviewIndex, setSavedReviewIndex] = useState<number>(0);
  const [savedReviewSlideIdx, setSavedReviewSlideIdx] = useState<number>(0);
  const [savedReviewStats, setSavedReviewStats] = useState<{
    stashed: number;
    unsaved: number;
    skipped: number;
    keptCollection: number;
  }>({ stashed: 0, unsaved: 0, skipped: 0, keptCollection: 0 });
  const [savedDockCollapsed, setSavedDockCollapsed] = useState<boolean>(false);
  const [storyDockCollapsed, setStoryDockCollapsed] = useState<boolean>(false);
  const [reelDockCollapsed, setReelDockCollapsed] = useState<boolean>(false);
  const [unsavedIds, setUnsavedIds] = useState<string[]>([]);
  const [savedCompletedCount, setSavedCompletedCount] = useState<number>(0);
  const [savedStatus, setSavedStatus] = useState<string>('');
  const [showSavedLogDemo, setShowSavedLogDemo] = useState<boolean>(false);
  const [lastReceipt, setLastReceipt] = useState<string>('');

  const iconPreviewUrl = useMemo(() => pngBytesToDataUrl(generateExtensionPngIcon(128)), []);
  const surfaceTabs = SURFACE_TABS_BY_LANG[language];
  const storySlides = STORY_SLIDES_BY_LANG[language];
  const reelSlides = REEL_SLIDES_BY_LANG[language];
  const savedGridItems = SAVED_GRID_BY_LANG[language];

  const currentMeta = surfaceTabs.find((t) => t.id === activeSurface) ?? surfaceTabs[0];

  const liveSampleItem = useMemo<InstagramMediaItem>(() => {
    if (activeSurface === 'story') {
      const slide = storySlides[storySlideIdx] ?? storySlides[0];
      return { ...SAMPLE_ITEMS.story, shortcode: slide.shortcode };
    }
    if (activeSurface === 'reels') {
      const reel = reelSlides[reelIdx] ?? reelSlides[0];
      return { ...SAMPLE_ITEMS.reels, shortcode: reel.shortcode };
    }
    return currentMeta.sampleItem;
  }, [activeSurface, currentMeta.sampleItem, reelIdx, reelSlides, storySlideIdx, storySlides]);

  const liveOutputPath = useMemo(
    () => `Downloads/${buildAutoSavePath(liveSampleItem, settings)}`,
    [liveSampleItem, settings]
  );

  const handleTriggerPostDemo = () => {
    setPostBtnState('loading');
    setTimeout(() => {
      setPostBtnState('done');
      setLastReceipt(
        isEn
          ? `Rusty stashed 1 post -> ${liveOutputPath} (marked ✓ Stashed)`
          : `Berhasil dipungut ke ${liveOutputPath} (ditandai ✓ Stashed)`
      );
    }, 320);
  };

  const handleTriggerStoryDemo = (allSlides: boolean) => {
    const slide = storySlides[storySlideIdx] ?? storySlides[0];
    if (allSlides) {
      setStoryFeedback(isEn ? '✓ Hoarded (3)' : '✓ Terkumpul (3)');
      setLastReceipt(
        isEn
          ? `Rusty hoarded 3 Highlight slides to Downloads/${settings.baseFolder || 'RustySquirrel'}/rusty.acorns/Highlights/Oak Harvest/...`
          : `Rusty mengumpulkan 3 slide Highlight ke Downloads/${settings.baseFolder || 'RustySquirrel'}/rusty.acorns/Highlights/Oak Harvest/...`
      );
    } else {
      setStoryFeedback(
        isEn ? '✓ Stashed' : '✓ Dipungut'
      );
      const path = `Downloads/${buildAutoSavePath(
        { ...SAMPLE_ITEMS.story, shortcode: slide.shortcode },
        settings
      )}`;
      setLastReceipt(
        isEn
          ? `Rusty stashed active slide (${slide.shortcode}): ${path}`
          : `Rusty memungut slide aktif (${slide.shortcode}): ${path}`
      );
    }
    setTimeout(() => setStoryFeedback(''), 2400);
  };

  const handleTriggerReelDemo = () => {
    const reel = reelSlides[reelIdx] ?? reelSlides[0];
    setReelFeedback('✓ Stashed');
    const path = `Downloads/${buildAutoSavePath(
      { ...SAMPLE_ITEMS.reels, shortcode: reel.shortcode },
      settings
    )}`;
    setLastReceipt(
      isEn
        ? `Rusty stashed original MP4 Reel: ${path}`
        : `Rusty memungut video MP4 asli: ${path}`
    );
    setTimeout(() => setReelFeedback(''), 2400);
  };

  const savedTargetPosts =
    savedLimit === 0 ? savedGridItems.length : Math.min(savedLimit, savedGridItems.length);
  const savedTargetFiles = savedTargetPosts + Math.min(2, savedTargetPosts);
  const savedDoneFiles =
    savedCompletedCount === 0
      ? 0
      : savedCompletedCount + Math.min(2, savedCompletedCount);
  const savedBatchSummary = formatSavedBatchSummary(
    {
      targetPosts: savedTargetPosts,
      targetFiles: savedTargetFiles,
      downloadedPosts: savedCompletedCount,
      downloadedFiles: savedDoneFiles,
      unsavedPosts: unsavedIds.length,
      autoUnsave: savedAutoUnsave,
    },
    language
  );

  const handleTriggerSavedDemo = () => {
    setSavedReviewActive(false);
    const count = savedTargetPosts;
    const filesCount = savedTargetFiles;
    const pickedItems = savedGridItems.slice(0, count);
    setSavedCompletedCount(count);
    if (savedAutoUnsave) {
      const toUnsave = savedSkipCollection
        ? pickedItems.filter((item) => !item.inCollection)
        : pickedItems;
      const keptCol = pickedItems.length - toUnsave.length;
      setUnsavedIds(toUnsave.map((item) => item.id));
      const keptSuffix =
        keptCol > 0
          ? isEn
            ? ` · ${keptCol} collection item(s) kept saved`
            : ` · ${keptCol} item di collection tetap disimpan`
          : '';
      setSavedStatus(
        (isEn
          ? `Done! Rusty hoarded ${filesCount} files & auto-unsaved ${toUnsave.length}/${toUnsave.length} posts.`
          : `Selesai! Rusty mengumpulkan ${filesCount} file & meng-unsave ${toUnsave.length}/${toUnsave.length} postingan otomatis.`) +
          keptSuffix
      );
    } else {
      setUnsavedIds([]);
      setSavedStatus(
        isEn
          ? `Done! Rusty hoarded ${filesCount} files (bookmarks preserved).`
          : `Selesai! Rusty mengumpulkan ${filesCount} file (bookmark tetap dipertahankan).`
      );
    }
    const path = `Downloads/${buildAutoSavePath(SAMPLE_ITEMS.saved, settings)}`;
    setLastReceipt(
      isEn
        ? `Rusty hoarded Saved batch (${count} posts, ${filesCount} files) -> ${path}`
        : `Rusty mengumpulkan batch Saved (${count} post, ${filesCount} file) -> ${path}`
    );
  };

  const handleReviewSimAction = (decision: 'y' | 'n') => {
    if (savedReviewReachedEnd) {
      setSavedStatus(
        isEn
          ? '⚠️ Reached the last post — Stash locked to prevent duplicates. Press Esc to exit.'
          : '⚠️ Postingan terakhir tercapai — Stash dikunci agar tidak dobel. Tekan Esc untuk keluar.'
      );
      return;
    }
    const currentItem = savedGridItems[savedReviewIndex];
    if (!currentItem) return;
    if (decision === 'y') {
      const willUnsave = savedAutoUnsave && !(savedSkipCollection && currentItem.inCollection);
      const keptCol = savedAutoUnsave && savedSkipCollection && Boolean(currentItem.inCollection);
      if (willUnsave) {
        setUnsavedIds((prev) => (prev.includes(currentItem.id) ? prev : [...prev, currentItem.id]));
      }
      setSavedReviewStats((prev) => ({
        stashed: prev.stashed + 1,
        unsaved: prev.unsaved + (willUnsave ? 1 : 0),
        skipped: prev.skipped,
        keptCollection: prev.keptCollection + (keptCol ? 1 : 0),
      }));
      setSavedStatus(
        keptCol
          ? isEn
            ? `[Y] Stashed "${currentItem.label}" (Collection item kept saved) -> Next`
            : `[Y] "${currentItem.label}" dipungut (item Collection dijaga) -> Next`
          : willUnsave
            ? isEn
              ? `[Y] Stashed & unsaved "${currentItem.label}" -> Next`
              : `[Y] "${currentItem.label}" dipungut & di-unsave -> Next`
            : isEn
              ? `[Y] Stashed "${currentItem.label}" -> Next`
              : `[Y] "${currentItem.label}" dipungut -> Next`
      );
    } else {
      setSavedReviewStats((prev) => ({ ...prev, skipped: prev.skipped + 1 }));
      setSavedStatus(
        isEn
          ? `[N] Skipped "${currentItem.label}" -> Next`
          : `[N] Melewati "${currentItem.label}" -> Next`
      );
    }
    if (savedReviewIndex < savedGridItems.length - 1) {
      setSavedReviewIndex((idx) => idx + 1);
      setSavedReviewSlideIdx(0);
    } else {
      setSavedReviewReachedEnd(true);
      setSavedStatus(
        isEn
          ? '⚠️ Reached the last post! Stash is locked to prevent duplicates. Press Esc to exit.'
          : '⚠️ Postingan terakhir tercapai! Stash dikunci agar tidak dobel. Tekan Esc untuk keluar.'
      );
    }
  };

  const handleReviewSimNextSlide = () => {
    const currentItem = savedGridItems[savedReviewIndex];
    if (!currentItem) return;
    const totalSlides = currentItem.slides?.length ?? 1;
    if (savedReviewSlideIdx < totalSlides - 1) {
      const nextIdx = savedReviewSlideIdx + 1;
      setSavedReviewSlideIdx(nextIdx);
      setSavedStatus(
        isEn
          ? `[H] Viewing slide ${nextIdx + 1}/${totalSlides} of "${currentItem.label}"`
          : `[H] Melihat slide ${nextIdx + 1}/${totalSlides} dari "${currentItem.label}"`
      );
    } else {
      setSavedStatus(
        isEn
          ? '[H] No next slide (last slide or single post).'
          : '[H] Tidak ada slide berikutnya (slide terakhir / bukan carousel).'
      );
    }
  };

  useEffect(() => {
    if (activeSurface !== 'saved' || !savedReviewActive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        event.preventDefault();
        setSavedReviewActive(false);
        setSavedReviewReachedEnd(false);
        setSavedReviewSlideIdx(0);
      } else if (key === 'h') {
        event.preventDefault();
        handleReviewSimNextSlide();
      } else if (key === 'y') {
        event.preventDefault();
        handleReviewSimAction('y');
      } else if (key === 'n') {
        event.preventDefault();
        handleReviewSimAction('n');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSurface, savedReviewActive, savedReviewIndex, savedReviewSlideIdx, savedReviewReachedEnd, savedAutoUnsave, savedSkipCollection, language]);

  return (
    <div className="space-y-12 pb-16">
      {/* Section 1: Crisp Product Proposition Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-2">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-center gap-3.5">
            <img
              src={iconPreviewUrl}
              alt={isEn ? 'Rusty Squirrel extension icon' : 'Ikon ekstensi Rusty Squirrel'}
              width={48}
              height={48}
              className="w-12 h-12 rounded-2xl shrink-0 shadow-md ring-1 ring-black/10 dark:ring-white/15"
            />
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span>
                {isEn ? 'Chrome & Brave Extension (Manifest V3)' : 'Ekstensi Chrome & Brave (Manifest V3)'}
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>v{EXTENSION_BASE_VERSION}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{isEn ? '100% local in your browser' : '100% lokal di browser'}</span>
            </div>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12] max-w-2xl">
            {isEn
              ? 'Stash & Hoard Instagram media right on the page you are viewing'
              : 'Stash & Hoard media Instagram langsung di halaman yang Anda buka'}
          </h1>

          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            {isEn
              ? 'Rusty Squirrel is not a paste-link website. Install it once in Chrome or Brave to Stash single posts or Hoard entire profiles, Stories, Highlights, Reels, and Saved collections in original quality—using your own session with zero external servers.'
              : 'Rusty Squirrel bukan situs tempel tautan. Pasang sekali di Chrome atau Brave untuk Stash (memungut satuan) atau Hoard (mengumpulkan massal) dari postingan, profil, Story, Highlight, Reels, hingga Saved dalam kualitas asli tertinggi—memakai sesi Anda sendiri tanpa server luar.'}
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onDownloadExtension}
              className="ig-primary-btn h-11 px-6 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C]"
            >
              <Download className="w-4 h-4" />
              <span>{isEn ? 'Download Extension (.zip)' : 'Unduh Ekstensi (.zip)'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenInstallGuide}
              className="h-11 px-4 rounded-full text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{isEn ? '30-second install guide' : 'Langkah pasang 30 detik'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>{isEn ? 'Supports public & private accounts' : 'Mendukung akun publik & privat'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isEn ? 'Auto-saves to ' : 'Simpan otomatis ke '}
              <code className="font-mono text-slate-700 dark:text-slate-300">
                Downloads/{settings.baseFolder || 'RustySquirrel'}/
              </code>
            </span>
          </div>
        </div>

        {/* Right Hero Summary Card: Quick Mental Model of What Gets Injected */}
        <div className="lg:col-span-5 liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              {isEn ? 'Where does Rusty appear?' : 'Di mana si Rusty bekerja?'}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">instagram.com</span>
          </div>

          <ul className="space-y-3 text-sm">
            {surfaceTabs.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSurface(row.id);
                    document.getElementById('simulasi-ekstensi')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="w-full text-left flex items-center justify-between gap-3 py-1.5 px-2 -mx-2 rounded-xl hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white text-sm">
                      {row.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {row.shortDesc}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#E1306C] shrink-0 transition-colors" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Section 1.5: Kamus si Rusty — Stash, Hoard & Forage */}
      <section
        id="kamus-rusty"
        data-testid="kamus-rusty-section"
        className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {isEn ? "Rusty's Glossary: Stash, Hoard & Forage" : 'Kamus si Rusty: Stash, Hoard & Forage'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isEn
                ? 'Three clear squirrel-inspired actions across Instagram—no redundant "HD" suffixes because Rusty always downloads the highest native resolution automatically.'
                : 'Tiga istilah ringkas ala tupai di seluruh tombol Instagram—tanpa embel-embel "HD" karena Rusty otomatis selalu mengambil kualitas asli tertinggi.'}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {isEn ? 'Stash · Hoard · Forage' : 'Memungut · Mengumpulkan · Memilah'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Stash
              </h3>
              <span className="text-xs font-medium text-[#E1306C]">
                {isEn ? 'Single Save · 1 item' : 'Memungut · Satuan'}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isEn
                ? 'Use Stash to quickly pick up 1 post, 1 fullscreen Reel, or 1 active Story/Highlight slide. Click Stash across several posts in a row to queue them sequentially, and watch each button turn permanently into ✓ Stashed.'
                : 'Dipakai untuk memungut cepat 1 postingan, 1 video Reels layar penuh, atau 1 slide Story/Highlight aktif. Klik Stash di beberapa postingan berurutan untuk masuk antrean otomatis, lalu tombol berubah permanen menjadi ✓ Stashed.'}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Hoard
              </h3>
              <span className="text-xs font-medium text-[#E1306C]">
                {isEn ? 'Bulk Archive · Default 30' : 'Mengumpulkan · Massal'}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isEn
                ? 'Use Hoard to collect many posts at once from a Profile, Saved Posts, or all slides of a Story/Highlight. Bulk Hoard defaults to 30 posts (set 0 for all), and Auto-unsave is ready by default exclusively on Saved pages.'
                : 'Dipakai untuk mengumpulkan / mengoleksi banyak konten sekaligus dari halaman Profil, Saved, atau seluruh slide Story/Highlight. Batas default Hoard siap di 30 post (0 = semua), dan Auto-unsave aktif bawaan khusus di halaman Saved.'}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Forage
              </h3>
              <span className="text-xs font-medium text-[#E1306C]">
                {isEn ? 'Sift One-by-One · Y / H / N' : 'Memilah · Satu per Satu'}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isEn
                ? 'Use Forage on Saved or Profile pages to inspect posts one by one with your keyboard: press Y to Stash and advance Next (plus Auto-unsave on Saved), H to view the next carousel slide, N to skip straight to the next post, or Esc to exit cleanly.'
                : 'Dipakai di halaman Saved maupun Profil untuk memilah postingan satu per satu pakai keyboard: tekan Y untuk Stash lalu lanjut ke post berikutnya (plus Auto-unsave di Saved), H untuk lihat slide carousel berikut, N untuk lewati, atau Esc untuk keluar.'}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            {isEn ? (
              <>
                <strong>Folder structure stays predictable:</strong>{' '}
                <code className="font-mono text-slate-800 dark:text-slate-200">
                  Downloads/{settings.baseFolder || 'RustySquirrel'}/&lt;username&gt;/Posts · Reels · Stories · Highlights
                </code>
              </>
            ) : (
              <>
                <strong>Folder tetap rapi & mudah dicari:</strong>{' '}
                <code className="font-mono text-slate-800 dark:text-slate-200">
                  Downloads/{settings.baseFolder || 'RustySquirrel'}/&lt;username&gt;/Posts · Reels · Stories · Highlights
                </code>
              </>
            )}
          </span>
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            {isEn
              ? 'Saved items auto-sort into Posts or Reels'
              : 'Konten Saved otomatis masuk ke Posts atau Reels'}
          </span>
        </div>
      </section>

      {/* Section 2: Interactive 5-Mode Extension Walkthrough */}
      <section id="simulasi-ekstensi" className="scroll-mt-24 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
              {isEn
                ? 'Interactive preview across every Instagram view'
                : 'Pratinjau wujud asli di tiap halaman Instagram'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isEn
                ? 'Pick a surface below and click the extension controls inside the browser frame to see how it behaves.'
                : 'Pilih skenario di bawah lalu klik langsung tombol ekstensi di dalam jendela browser untuk melihat cara kerjanya.'}
            </p>
          </div>
        </div>

        {/* Interactive Surface Selector Tabs */}
        <div
          role="tablist"
          aria-label={
            isEn
              ? 'Choose Instagram extension scenario'
              : 'Pilih skenario penggunaan ekstensi di Instagram'
          }
          className="flex items-center gap-1.5 p-1.5 rounded-2xl liquid-glass overflow-x-auto no-scrollbar"
        >
          {surfaceTabs.map((tab) => {
            const active = activeSurface === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveSurface(tab.id);
                  setLastReceipt('');
                }}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 12-Col Interactive Stage + Explanation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left 7 cols: Authentic Chrome/Brave Browser Frame */}
          <div className="lg:col-span-7 liquid-glass rounded-3xl overflow-hidden flex flex-col">
            {/* Browser Chrome Bar */}
            <div className="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 bg-black/[0.02] dark:bg-white/[0.02]">
              <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-white/15" />
              </div>

              <div className="flex-1 min-w-0 px-3 py-1 rounded-full bg-white/80 dark:bg-black/40 border border-black/[0.06] dark:border-white/[0.08] font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                {currentMeta.urlBar}
              </div>

              <button
                type="button"
                onClick={() => setActiveSurface('popup')}
                title={
                  isEn
                    ? 'Click the extension icon in your browser toolbar'
                    : 'Klik ikon ekstensi di toolbar browser'
                }
                className={`w-7 h-7 rounded-lg p-0.5 transition-transform hover:scale-105 shrink-0 ${
                  activeSurface === 'popup' ? 'ring-2 ring-[#E1306C]' : ''
                }`}
              >
                <img
                  src={iconPreviewUrl}
                  alt={isEn ? 'Rusty Squirrel toolbar icon' : 'Ikon toolbar Rusty Squirrel'}
                  width={24}
                  height={24}
                  className="w-full h-full rounded-md"
                />
              </button>
            </div>

            {/* Viewport Simulation Body */}
            <div className="relative flex-1 p-5 sm:p-6 bg-slate-100/80 dark:bg-[#0B0C10] min-h-[430px] flex items-center justify-center">
              {/* 1. POST & CAROUSEL VIEW */}
              {activeSurface === 'post' && (
                <div className="w-full max-w-[390px] rounded-2xl overflow-hidden bg-white dark:bg-[#12141A] border border-black/10 dark:border-white/10 shadow-xl">
                  <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full ig-story-ring p-[1.5px]">
                        <img
                          src={SQUIRREL_STORY_IMG}
                          alt="@rusty.acorns avatar"
                          className="w-full h-full rounded-full object-cover"
                        />
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        rusty.acorns
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">•••</span>
                  </div>

                  <div className="relative aspect-[4/3] bg-slate-900">
                    <img
                      src={SQUIRREL_POST_IMG}
                      alt={
                        isEn
                          ? 'Real photograph of oak acorns on a branch'
                          : 'Foto asli biji ek di ranting pohon oak'
                      }
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] font-mono tabular-nums">
                      1/3
                    </span>
                  </div>

                  {/* Authentic Instagram Action Bar with Rusty Squirrel Stash Button beside Bookmark */}
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3.5 text-slate-800 dark:text-slate-200">
                      <Heart className="w-5 h-5" aria-hidden="true" />
                      <MessageCircle className="w-5 h-5" aria-hidden="true" />
                      <Send className="w-5 h-5" aria-hidden="true" />
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleTriggerPostDemo}
                        title={
                          postBtnState === 'done'
                            ? isEn
                              ? 'Already stashed · Click to stash again'
                              : 'Sudah dipungut · Klik untuk pungut ulang'
                            : isEn
                            ? 'Stash original quality with Rusty Squirrel'
                            : 'Memungut kualitas asli dengan Rusty Squirrel'
                        }
                        className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          postBtnState === 'done'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/55 hover:bg-emerald-600 hover:text-white'
                            : 'ig-primary-btn text-white'
                        }`}
                      >
                        {postBtnState === 'done' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {postBtnState === 'loading'
                            ? isEn
                              ? 'Stashing...'
                              : 'Memungut...'
                            : postBtnState === 'done'
                            ? 'Stashed'
                            : 'Stash'}
                        </span>
                      </button>
                      <Bookmark className="w-5 h-5 text-slate-800 dark:text-slate-200" aria-hidden="true" />
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white mr-1">rusty.acorns</strong>
                    {isEn
                      ? 'Autumn oak acorns ready for the winter stash in Tuntorp.'
                      : 'Panen biji ek musim gugur di Tuntorp, siap dipungut untuk cadangan musim dingin.'}
                  </div>
                </div>
              )}

              {/* 2. STORY & HIGHLIGHT VIEW */}
              {activeSurface === 'story' && (
                <div className="relative w-full max-w-[300px] aspect-[9/15] rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                  <img
                    src={storySlides[storySlideIdx].image}
                    alt={storySlides[storySlideIdx].title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80" />

                  {/* Interactive Top Progress Bar */}
                  <div className="absolute top-3 inset-x-3 space-y-2.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {storySlides.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStorySlideIdx(idx)}
                          aria-label={isEn ? `Jump to ${s.title}` : `Pindah ke ${s.title}`}
                          className="h-1.5 rounded-full bg-white/30 overflow-hidden cursor-pointer"
                        >
                          <span
                            className={`block h-full bg-white transition-all ${
                              idx < storySlideIdx ? 'w-full' : idx === storySlideIdx ? 'w-3/5' : 'w-0'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-white text-xs">
                      <span className="font-semibold">Oak Harvest</span>
                      <span className="font-mono text-[11px] text-white/80">
                        Slide {storySlideIdx + 1}/3
                      </span>
                    </div>
                  </div>

                  {/* Slide Switcher Helper */}
                  <div className="absolute inset-x-3 bottom-24 flex items-center justify-between text-[11px] text-white/90">
                    <span>{storySlides[storySlideIdx].title}</span>
                    <button
                      type="button"
                      onClick={() => setStorySlideIdx((prev) => (prev + 1) % storySlides.length)}
                      className="underline underline-offset-2 text-white hover:text-amber-200 cursor-pointer"
                    >
                      {isEn ? 'Next slide' : 'Slide berikut'}
                    </button>
                  </div>

                  {/* Unified Compact Liquid Glass Story/Highlight Dock + Acorn Collapse */}
                  {storyDockCollapsed ? (
                    <button
                      type="button"
                      data-testid="sim-story-acorn"
                      onClick={() => setStoryDockCollapsed(false)}
                      title={isEn ? 'Expand Rusty · Story dock' : 'Buka dock Rusty · Story'}
                      className="absolute right-3 bottom-3 w-9 h-9 rounded-full bg-[#0F1118]/92 backdrop-blur-xl border border-amber-300/45 shadow-xl inline-flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                    >
                      <AcornGlyph size={20} />
                    </button>
                  ) : (
                    <div className="absolute right-2.5 bottom-2.5 left-2.5 px-2 py-1.5 rounded-2xl bg-[#0F1118]/90 backdrop-blur-xl border border-white/15 shadow-xl flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <img
                          src={iconPreviewUrl}
                          alt="Rusty Squirrel"
                          width={16}
                          height={16}
                          className="w-4 h-4 rounded-[4px] shrink-0"
                        />
                        <span className="text-[11px] font-semibold text-white/90 truncate">Rusty · Story</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTriggerStoryDemo(false)}
                          title={isEn ? 'Stash current slide' : 'Memungut slide aktif'}
                          className="ig-primary-btn h-7 px-2.5 rounded-full text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>{storyFeedback || 'Stash'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTriggerStoryDemo(true)}
                          title={isEn ? 'Hoard all slides' : 'Mengumpulkan semua slide'}
                          className="h-7 px-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <span>Hoard</span>
                        </button>
                        <button
                          type="button"
                          data-testid="sim-story-collapse"
                          onClick={() => setStoryDockCollapsed(true)}
                          title={isEn ? 'Collapse dock to acorn icon' : 'Kecilkan dock jadi ikon buah ek'}
                          aria-label={isEn ? 'Collapse dock to acorn icon' : 'Kecilkan dock jadi ikon buah ek'}
                          className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 text-slate-300 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Minimize2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. FULLSCREEN REELS VIEW */}
              {activeSurface === 'reels' && (
                <div className="relative w-full max-w-[300px] aspect-[9/15] rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                  <img
                    src={reelSlides[reelIdx].image}
                    alt={reelSlides[reelIdx].title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/85" />

                  <div className="absolute top-3 inset-x-3 flex items-center justify-between text-white text-xs">
                    <span className="font-semibold">Reels</span>
                    <button
                      type="button"
                      onClick={() => setReelIdx((prev) => (prev + 1) % reelSlides.length)}
                      className="px-2.5 py-1 rounded-full bg-black/55 border border-white/20 text-[11px] hover:bg-black/75 cursor-pointer"
                    >
                      {isEn
                        ? `Scroll to Reel ${reelIdx === 0 ? '2' : '1'}`
                        : `Gulir ke Reel ${reelIdx === 0 ? '2' : '1'}`}
                    </button>
                  </div>

                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center text-white">
                      <Play className="w-5 h-5 fill-white ml-0.5" />
                    </span>
                  </div>

                  <div className="absolute left-3 right-3 bottom-24 text-white space-y-1">
                    <div className="text-xs font-semibold">{reelSlides[reelIdx].title}</div>
                    <div className="text-[11px] font-mono text-white/75">
                      {isEn ? 'Active reel: ' : 'Deteksi aktif: '}
                      {reelSlides[reelIdx].shortcode} · 1080×1920 MP4
                    </div>
                  </div>

                  {/* Unified Compact Liquid Glass Reels Dock + Acorn Collapse */}
                  {reelDockCollapsed ? (
                    <button
                      type="button"
                      data-testid="sim-reel-acorn"
                      onClick={() => setReelDockCollapsed(false)}
                      title={isEn ? 'Expand Rusty · Reels dock' : 'Buka dock Rusty · Reels'}
                      className="absolute right-3 bottom-3 w-9 h-9 rounded-full bg-[#0F1118]/92 backdrop-blur-xl border border-amber-300/45 shadow-xl inline-flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                    >
                      <AcornGlyph size={20} />
                    </button>
                  ) : (
                    <div className="absolute right-2.5 bottom-2.5 px-2 py-1.5 rounded-2xl bg-[#0F1118]/90 backdrop-blur-xl border border-white/15 shadow-xl flex items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/90 whitespace-nowrap">
                        <img
                          src={iconPreviewUrl}
                          alt="Rusty Squirrel"
                          width={16}
                          height={16}
                          className="w-4 h-4 rounded-[4px]"
                        />
                        <span>Rusty · Reels</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleTriggerReelDemo}
                        title={isEn ? 'Stash active Reel (MP4 + audio)' : 'Memungut Reel aktif (MP4 + audio)'}
                        className="ig-primary-btn h-7 px-3 rounded-full text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>{reelFeedback || 'Stash'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="sim-reel-collapse"
                        onClick={() => setReelDockCollapsed(true)}
                        title={isEn ? 'Collapse dock to acorn icon' : 'Kecilkan dock jadi ikon buah ek'}
                        aria-label={isEn ? 'Collapse dock to acorn icon' : 'Kecilkan dock jadi ikon buah ek'}
                        className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 text-slate-300 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minimize2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 4. SAVED POSTS VIEW */}
              {activeSurface === 'saved' && (
                <div className="relative w-full h-full flex flex-col justify-start gap-4">
                  {/* Unified Top-Center Compact Rusty · Saved Dock + Collapsible Options + Acorn Collapse */}
                  {savedDockCollapsed ? (
                    <button
                      type="button"
                      data-testid="sim-saved-acorn"
                      onClick={() => setSavedDockCollapsed(false)}
                      title={isEn ? 'Expand Rusty · Saved dock' : 'Buka dock Rusty · Saved'}
                      className="self-center w-9 h-9 rounded-full bg-[#0F1118]/92 backdrop-blur-xl border border-amber-300/45 shadow-2xl inline-flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                    >
                      <AcornGlyph size={20} />
                    </button>
                  ) : (
                    <div
                      data-testid="sim-saved-dock"
                      className="self-center w-auto max-w-full px-2.5 py-2 rounded-2xl bg-[#0F1118]/90 backdrop-blur-xl border border-white/15 text-slate-100 shadow-2xl space-y-2"
                    >
                      {/* Compact Single-Row Main Bar */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 pr-2 border-r border-white/15">
                          <span
                            className="inline-flex items-center justify-center text-white/45 select-none"
                            title={isEn ? 'Draggable dock handle' : 'Pegangan geser dock'}
                            aria-hidden="true"
                          >
                            <svg width="10" height="14" viewBox="0 0 12 14" fill="currentColor">
                              <circle cx="3.5" cy="2.5" r="1.2" />
                              <circle cx="8.5" cy="2.5" r="1.2" />
                              <circle cx="3.5" cy="7" r="1.2" />
                              <circle cx="8.5" cy="7" r="1.2" />
                              <circle cx="3.5" cy="11.5" r="1.2" />
                              <circle cx="8.5" cy="11.5" r="1.2" />
                            </svg>
                          </span>
                          <img
                            src={iconPreviewUrl}
                            alt="Rusty Squirrel"
                            width={18}
                            height={18}
                            className="w-[18px] h-[18px] rounded-[5px] shrink-0"
                          />
                          <span className="text-[11.5px] font-semibold text-white whitespace-nowrap">
                            Rusty · Saved
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleTriggerSavedDemo}
                            title={isEn ? 'Hoard Saved posts' : 'Mengumpulkan postingan tersimpan'}
                            className="ig-primary-btn h-7 px-3 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Hoard</span>
                          </button>
                          <button
                            type="button"
                            data-testid="sim-saved-review-btn"
                            onClick={() => {
                              if (savedReviewActive) {
                                setSavedReviewActive(false);
                                setSavedReviewReachedEnd(false);
                                setSavedReviewSlideIdx(0);
                              } else {
                                setSavedReviewStats({ stashed: 0, unsaved: 0, skipped: 0, keptCollection: 0 });
                                setSavedReviewIndex(0);
                                setSavedReviewSlideIdx(0);
                                setSavedReviewReachedEnd(false);
                                setSavedReviewActive(true);
                                setSavedStatus(
                                  isEn
                                    ? 'Forage Mode ready! Press Y (Stash + Unsave + Next), H (Next slide), or N (Skip).'
                                    : 'Mode Forage siap! Tekan Y (Stash + Unsave + Next), H (Slide berikut), atau N (Lewati).'
                                );
                              }
                            }}
                            title={
                              isEn
                                ? 'Forage — sift posts one by one: Y = Stash + Unsave + Next · H = Next slide · N = Skip'
                                : 'Forage — memilah satu per satu: Y = Stash + Unsave + Next · H = Slide berikut · N = Lewati'
                            }
                            className={`h-7 px-2.5 rounded-full text-xs font-semibold inline-flex items-center whitespace-nowrap border transition-colors cursor-pointer ${
                              savedReviewActive
                                ? 'bg-[#E1306C]/25 border-pink-400/60 text-pink-200'
                                : 'bg-white/10 hover:bg-white/15 border-white/20 text-slate-100'
                            }`}
                          >
                            {savedReviewActive ? 'Stop Forage' : 'Forage'}
                          </button>
                          <button
                            type="button"
                            data-testid="sim-saved-options-btn"
                            aria-expanded={savedOptionsOpen}
                            onClick={() => setSavedOptionsOpen((prev) => !prev)}
                            title={isEn ? 'Advanced options (limit, auto-unsave, keep collections, filter)' : 'Opsi lanjutan (batas, auto-unsave, pertahankan koleksi, filter)'}
                            className={`w-7 h-7 rounded-full border inline-flex items-center justify-center transition-colors cursor-pointer ${
                              savedOptionsOpen
                                ? 'bg-[#E1306C]/20 border-[#E1306C]/55 text-rose-200'
                                : 'bg-white/[0.06] hover:bg-white/15 border-white/15 text-slate-300'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            data-testid="sim-saved-collapse"
                            onClick={() => setSavedDockCollapsed(true)}
                            title={isEn ? 'Collapse dock to acorn icon' : 'Kecilkan dock jadi ikon buah ek'}
                            aria-label={isEn ? 'Collapse dock to acorn icon' : 'Kecilkan dock jadi ikon buah ek'}
                            className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 text-slate-300 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Minimize2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Collapsible Advanced Options Drawer (hidden by default) */}
                      {savedOptionsOpen && (
                        <div
                          data-testid="sim-saved-options-drawer"
                          className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-white/10"
                        >
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                            <span>{isEn ? 'Limit' : 'Batas'}</span>
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={savedLimit}
                              onChange={(e) => setSavedLimit(Math.max(0, Number(e.target.value) || 0))}
                              aria-label={isEn ? 'Saved Hoard post limit' : 'Batas Hoard tersimpan'}
                              className="w-14 h-7 px-2 rounded-full bg-white/10 border border-white/20 text-white text-xs font-semibold text-center"
                            />
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={savedAutoUnsave}
                              onChange={(e) => setSavedAutoUnsave(e.target.checked)}
                              className="accent-[#E1306C] w-3.5 h-3.5"
                            />
                            <span>{isEn ? 'Auto-unsave' : 'Unsave otomatis'}</span>
                          </label>

                          <label
                            className={`inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer select-none transition-opacity ${
                              savedAutoUnsave ? 'opacity-100' : 'opacity-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              data-testid="sim-saved-skip-collection"
                              checked={savedSkipCollection}
                              onChange={(e) => setSavedSkipCollection(e.target.checked)}
                              className="accent-[#E1306C] w-3.5 h-3.5"
                            />
                            <span>{isEn ? 'Keep collections' : 'Pertahankan koleksi'}</span>
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={savedSkipVideos}
                              onChange={(e) => setSavedSkipVideos(e.target.checked)}
                              className="accent-[#E1306C] w-3.5 h-3.5"
                            />
                            <span>{isEn ? 'Skip videos' : 'Lewati video'}</span>
                          </label>
                        </div>
                      )}

                      {/* Active Forage Banner (Y / H / N / Esc) + High-Visibility End Warning */}
                      {savedReviewActive && (
                        <div
                          data-testid="sim-saved-review-banner"
                          className={`rounded-xl px-2.5 py-2 space-y-1.5 transition-all ${
                            savedReviewReachedEnd
                              ? 'bg-amber-500/20 border-2 border-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.22)]'
                              : 'bg-[#E1306C]/15 border border-pink-400/35'
                          }`}
                        >
                          <div
                            className={`text-[11px] font-bold leading-snug ${
                              savedReviewReachedEnd ? 'text-amber-200' : 'text-pink-200'
                            }`}
                          >
                            {savedReviewReachedEnd
                              ? isEn
                                ? '⚠️ Reached the last post! Stash is locked to prevent duplicates.'
                                : '⚠️ Postingan terakhir tercapai! Stash dikunci agar tidak dobel.'
                              : savedAutoUnsave
                                ? isEn
                                  ? 'Forage Mode · [Y] Stash + Unsave + Next · [H] Next Slide · [N] Skip · [Esc] Exit'
                                  : 'Mode Forage · [Y] Stash + Unsave + Next · [H] Slide Berikut · [N] Lewati · [Esc] Keluar'
                                : isEn
                                  ? 'Forage Mode · [Y] Stash + Next (unsave off) · [H] Next Slide · [N] Skip · [Esc] Exit'
                                  : 'Mode Forage · [Y] Stash + Next (unsave nonaktif) · [H] Slide Berikut · [N] Lewati · [Esc] Keluar'}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10.5px] font-mono text-slate-200 tabular-nums">
                              {isEn
                                ? `Stashed: ${savedReviewStats.stashed} · Unsaved: ${savedReviewStats.unsaved} · Skipped: ${savedReviewStats.skipped}`
                                : `Dipungut: ${savedReviewStats.stashed} · Unsave: ${savedReviewStats.unsaved} · Dilewati: ${savedReviewStats.skipped}`}
                              {savedReviewStats.keptCollection > 0
                                ? isEn
                                  ? ` · Kept: ${savedReviewStats.keptCollection}`
                                  : ` · Koleksi: ${savedReviewStats.keptCollection}`
                                : ''}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {savedReviewReachedEnd ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSavedReviewActive(false);
                                    setSavedReviewReachedEnd(false);
                                    setSavedReviewSlideIdx(0);
                                  }}
                                  className="h-6 px-3 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  {isEn ? 'Esc · Exit' : 'Esc · Keluar'}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewSimAction('y')}
                                    className="ig-primary-btn h-6 px-2.5 rounded-full text-white text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    {isEn ? 'Y · Stash & Next' : 'Y · Stash & Next'}
                                  </button>
                                  <button
                                    type="button"
                                    data-testid="sim-saved-next-slide-btn"
                                    onClick={handleReviewSimNextSlide}
                                    className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-slate-100 text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    H · Slide
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewSimAction('n')}
                                    className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-slate-100 text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    {isEn ? 'N · Skip' : 'N · Lewati'}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* On-Demand Status & Progress Tray (shown after Hoard runs) */}
                      {(savedCompletedCount > 0 || savedStatus) && (
                        <div className="space-y-1.5 pt-1 border-t border-white/10">
                          {savedCompletedCount > 0 && (
                            <div
                              data-testid="saved-batch-summary"
                              className="text-[10.5px] font-mono text-slate-200/95 bg-white/[0.06] border border-white/10 rounded-lg px-2 py-1 leading-snug"
                            >
                              {savedBatchSummary}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-emerald-300 leading-snug truncate">{savedStatus}</span>
                            {savedCompletedCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setShowSavedLogDemo((prev) => !prev)}
                                className="h-6 px-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-[10px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {showSavedLogDemo
                                  ? isEn
                                    ? 'Hide Log'
                                    : 'Tutup Log'
                                  : 'Log (3)'}
                              </button>
                            )}
                          </div>

                          {showSavedLogDemo && (
                            <pre className="text-[10px] font-mono text-slate-300 bg-black/55 border border-white/10 rounded-xl p-2 overflow-x-auto leading-relaxed">
{`[SCAN] Queued ${savedTargetPosts} posts (${savedTargetFiles} files)
[DL] Post 1/${savedTargetPosts} verified complete -> Downloads/${settings.baseFolder || 'RustySquirrel'}/oakhollow.vault/Posts/
${savedSkipCollection ? '[UNSAVE] Post 2/' + savedTargetPosts + ' SKIPPED (in collection — kept saved)' : '[UNSAVE:DOM] Action bar matched Bookmark ribbon -> unsaved (removed=true)'}`}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {isEn ? 'All Saved Posts (All Posts)' : 'Semua Postingan Tersimpan (All Posts)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setUnsavedIds([]);
                          setSavedCompletedCount(0);
                          setSavedReviewActive(false);
                          setSavedReviewReachedEnd(false);
                          setSavedReviewIndex(0);
                          setSavedReviewSlideIdx(0);
                          setSavedReviewStats({ stashed: 0, unsaved: 0, skipped: 0, keptCollection: 0 });
                          setSavedStatus('');
                        }}
                        className="text-[#E1306C] hover:underline cursor-pointer"
                      >
                        {isEn ? 'Reset demo' : 'Reset simulasi'}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      {savedGridItems.map((item, idx) => {
                        const isUnsaved = unsavedIds.includes(item.id);
                        const isReviewCurrent = savedReviewActive && savedReviewIndex === idx;
                        const totalSlides = item.slides?.length ?? 1;
                        const activeImg =
                          isReviewCurrent && item.slides
                            ? item.slides[Math.min(savedReviewSlideIdx, totalSlides - 1)]
                            : item.image;
                        return (
                          <div
                            key={item.id}
                            className={`relative aspect-square rounded-xl overflow-hidden border transition-all ${
                              isReviewCurrent
                                ? 'border-[#E1306C] ring-2 ring-[#E1306C]/70'
                                : 'border-black/10 dark:border-white/10'
                            } ${isUnsaved ? 'opacity-35' : 'opacity-100'}`}
                          >
                            <img
                              src={activeImg}
                              alt={item.label}
                              className="w-full h-full object-cover"
                            />
                            {item.inCollection && !isUnsaved && (
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-amber-200 text-[9px] font-semibold">
                                {isEn ? 'Collection' : 'Koleksi'}
                              </span>
                            )}
                            {totalSlides > 1 && !isUnsaved && (
                              <span
                                data-testid={isReviewCurrent ? 'sim-saved-active-slide-badge' : undefined}
                                className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[9px] font-mono font-semibold"
                              >
                                {isReviewCurrent
                                  ? `${Math.min(savedReviewSlideIdx + 1, totalSlides)}/${totalSlides}`
                                  : `1/${totalSlides}`}
                              </span>
                            )}
                            <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/80 to-transparent text-[10px] text-white font-medium truncate">
                              {isUnsaved ? (isEn ? 'Unsaved' : 'Sudah di-unsave') : item.label}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 5. POPUP & OPTIONS VIEW */}
              {activeSurface === 'popup' && (
                <div className="w-full max-w-[380px] rounded-2xl overflow-hidden bg-[#07080B] text-slate-100 border border-white/15 shadow-2xl">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#16181F]/90 border-b border-white/10">
                    <div className="flex items-center gap-2">
                      <img
                        src={iconPreviewUrl}
                        alt={isEn ? 'Rusty Squirrel popup logo' : 'Logo popup Rusty Squirrel'}
                        width={20}
                        height={20}
                        className="w-5 h-5 rounded-md"
                      />
                      <span className="font-semibold text-xs text-white">Rusty Squirrel</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onOpenFolderSettings}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        <Settings className="w-3 h-3" />
                        <span>{isEn ? 'Settings' : 'Pengaturan'}</span>
                      </button>
                      <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-300">
                        {isEn ? 'Theme' : 'Tema'}
                      </span>
                    </div>
                  </div>
                  <div className="px-3.5 py-1.5 border-b border-white/10 bg-black/40 text-[10px] text-slate-400">
                    {isEn
                      ? 'Stash = single save · Hoard = bulk archive · Forage = sift one by one'
                      : 'Stash = memungut · Hoard = mengumpulkan · Forage = memilah satu per satu'}
                  </div>

                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLastReceipt(
                            isEn
                              ? `Rusty scanned active tab -> ready to hoard to ${liveOutputPath}`
                              : `Rusty memindai tab aktif -> siap dikumpulkan ke ${liveOutputPath}`
                          )
                        }
                        className="ig-primary-btn flex-1 h-8 rounded-full text-white text-xs font-semibold cursor-pointer"
                      >
                        {isEn ? 'Scan This Page' : 'Pindai Halaman Ini'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLastReceipt(
                            isEn
                              ? 'Rusty running Profile Auto-Scroll with safe 350–800ms pacing.'
                              : 'Rusty menjalankan Auto-Scroll profil dengan jeda aman 350–800ms.'
                          )
                        }
                        className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                      >
                        {isEn ? 'Auto-Scroll Profile' : 'Auto-Scroll Profil'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-[11px]">
                      <span>
                        {isEn ? 'Hoard limit: ' : 'Batas Hoard: '}
                        <strong className="font-mono text-white">30</strong>
                      </span>
                      <span className="text-slate-300">
                        {isEn ? 'Auto-unsave on Saved' : 'Unsave otomatis di Saved'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="p-1.5 rounded-xl bg-white/[0.04] border border-white/10">
                        <img
                          src={SQUIRREL_POST_IMG}
                          alt={isEn ? 'Popup preview acorns' : 'Pratinjau popup biji ek'}
                          className="w-full h-24 object-cover rounded-lg mb-1"
                        />
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                          <span>2048×1536</span>
                          <span>JPG</span>
                        </div>
                      </div>
                      <div className="p-1.5 rounded-xl bg-white/[0.04] border border-white/10">
                        <img
                          src={SQUIRREL_REEL_AUTUMN_IMG}
                          alt={isEn ? 'Popup preview red squirrel' : 'Pratinjau popup tupai merah'}
                          className="w-full h-24 object-cover rounded-lg mb-1"
                        />
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                          <span>1080×1920</span>
                          <span>MP4</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Real-World Usage Explanation & Dynamic Path Output */}
          <div className="lg:col-span-5 liquid-glass rounded-3xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#E1306C]">
                  {currentMeta.label}
                </div>
                <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                  {currentMeta.headline}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {currentMeta.summary}
                </p>
              </div>

              <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isEn ? 'How to use on Instagram' : 'Cara pakai di Instagram'}
                </div>
                <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                  {currentMeta.howToUse.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#E1306C] mt-0.5 shrink-0">
                        0{idx + 1}.
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-1.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isEn ? 'Where it runs & safety' : 'Lokasi aktif & keamanan'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {currentMeta.whereItAppears} {currentMeta.localNote}
                </p>
              </div>
            </div>

            {/* Live Folder Path Preview tied to real FolderSettings */}
            <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <FolderCog className="w-3.5 h-3.5 text-[#E1306C]" />
                  <span>{isEn ? 'Live auto-save file path' : 'Hasil jalur file otomatis'}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenFolderSettings}
                  className="text-xs font-medium text-[#E1306C] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  {isEn ? 'Edit folders' : 'Atur folder'}
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/90 text-emerald-300 font-mono text-[11px] break-all border border-white/10">
                {liveOutputPath}
              </div>

              {lastReceipt && (
                <div role="status" className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                  {lastReceipt}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: How It Works 100% Locally (Editorial Numbered Architecture) */}
      <section className="space-y-6 pt-2">
        <div className="space-y-1 max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {isEn
              ? 'Why it works on private accounts with zero external servers'
              : 'Kenapa bisa mengunduh akun privat dan bebas server luar?'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isEn
              ? 'Everything executes inside your own browser—no cookies, credentials, or media ever leave your device.'
              : 'Seluruh proses berjalan di dalam browser Anda sendiri—tidak ada cookie atau media yang pernah dikirim ke pihak ketiga.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-5 liquid-glass rounded-3xl p-6 space-y-2.5">
            <div className="font-mono text-xs font-semibold text-[#E1306C]">
              {isEn ? '01. Your Native Browser Session' : '01. Sesi Asli Browser Anda'}
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              {isEn ? 'Directly inside instagram.com' : 'Langsung dari tab instagram.com'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isEn
                ? 'Because the extension runs directly on the Instagram tab where you are already signed in, private accounts you follow, active Stories, and your Saved Posts are resolved locally without ever re-entering your password.'
                : 'Karena ekstensi berjalan di halaman Instagram tempat Anda sudah masuk, akun privat yang Anda ikuti, Story aktif, hingga halaman Postingan Tersimpan dapat diakses secara lokal tanpa perlu memasukkan kata sandi ulang.'}
            </p>
          </div>

          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="liquid-glass rounded-3xl p-6 space-y-2.5">
              <div className="font-mono text-xs font-semibold text-[#E1306C]">
                {isEn ? '02. Decode & Pick HD' : '02. Dekode & Pilih HD'}
              </div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                {isEn ? 'No thumbnails, no broken blobs' : 'Bukan thumbnail, bukan video blob'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isEn ? (
                  <>
                    Public (11-char) and private (38–39-char) shortcodes decode locally into <code className="font-mono text-xs">media_id</code> to pull the highest-resolution JPG & MP4 streams.
                  </>
                ) : (
                  <>
                    Shortcode publik (11 karakter) dan privat (38–39 karakter) didekode ke <code className="font-mono text-xs">media_id</code> untuk mengambil berkas JPG & MP4 beresolusi tertinggi.
                  </>
                )}
              </p>
            </div>

            <div className="liquid-glass rounded-3xl p-6 space-y-2.5">
              <div className="font-mono text-xs font-semibold text-[#E1306C]">
                {isEn ? '03. Auto-Save & Safe Pacing' : '03. Simpan & Jeda Aman'}
              </div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                {isEn ? 'Organized automatically on disk' : 'Terorganisir otomatis di komputer'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isEn ? (
                  <>
                    Files go straight into <code className="font-mono text-xs">Downloads/{settings.baseFolder || 'RustySquirrel'}/</code> grouped by username and official Instagram category (<code className="font-mono text-xs">Posts</code>, <code className="font-mono text-xs">Reels</code>, <code className="font-mono text-xs">Stories</code>, <code className="font-mono text-xs">Highlights</code>).
                  </>
                ) : (
                  <>
                    Berkas langsung diarahkan ke <code className="font-mono text-xs">Downloads/{settings.baseFolder || 'RustySquirrel'}/</code> berdasarkan username dan kategori resmi Instagram (<code className="font-mono text-xs">Posts</code>, <code className="font-mono text-xs">Reels</code>, <code className="font-mono text-xs">Stories</code>, <code className="font-mono text-xs">Highlights</code>).
                  </>
                )}
              </p>
            </div>
          </div>

          <div
            data-testid="background-tips-card"
            className="md:col-span-12 liquid-glass rounded-3xl p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
          >
            <div className="md:col-span-4 space-y-1.5">
              <div className="font-mono text-xs font-semibold text-[#E1306C]">
                {isEn ? '04. Background Tabs & Large Batches' : '04. Tab Latar Belakang & Batch Besar'}
              </div>
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                {isEn
                  ? 'Keep working in other tabs while downloading'
                  : 'Tetap jalan saat Anda berpindah ke tab lain'}
              </h3>
            </div>
            <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isEn ? 'Downloads & Memory Saver' : 'Unduhan & Memory Saver'}
                </div>
                <p>
                  {isEn ? (
                    <>
                      All download modes (Standard, Direct Folder, and <code className="font-mono text-xs">.zip</code>) continue running when you switch tabs, as long as the Instagram tab stays open and is not put to sleep by Chrome/Brave <strong>Memory Saver</strong>.
                    </>
                  ) : (
                    <>
                      Semua mode unduhan (Standar, Tulis Langsung ke Folder, dan <code className="font-mono text-xs">.zip</code>) tetap berjalan saat Anda pindah tab, selama tab Instagram tidak ditutup atau ditidurkan oleh <strong>Memory Saver</strong> Chrome/Brave.
                    </>
                  )}
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isEn ? 'Large batches with Auto-Unsave' : 'Batch besar dengan Unsave Otomatis'}
                </div>
                <p>
                  {isEn ? (
                    <>
                      Auto-unsave renders Instagram’s post modal in the page DOM, so background tabs may throttle slightly. For large batches, keep Instagram in a separate window or exempt <code className="font-mono text-xs">instagram.com</code> from Memory Saver.
                    </>
                  ) : (
                    <>
                      Unsave otomatis merender modal Instagram di DOM sehingga tab latar belakang bisa sedikit melambat. Untuk batch besar, letakkan di jendela terpisah atau kecualikan <code className="font-mono text-xs">instagram.com</code> dari Memory Saver.
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div
            data-testid="extra-platforms-card"
            className="md:col-span-12 liquid-glass rounded-3xl p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
          >
            <div className="md:col-span-4 space-y-1.5">
              <div className="font-mono text-xs font-semibold text-[#E1306C]">
                {isEn ? '05. Optional Extra Platforms' : '05. Platform Tambahan Opsional'}
              </div>
              <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                {isEn
                  ? 'Stash WhatsApp Statuses & Facebook Stories/Reels'
                  : 'Stash Status WhatsApp & Story/Reel Facebook'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isEn
                  ? 'Opt in per site inside extension Settings—Instagram-only users are never asked for extra permissions.'
                  : 'Aktifkan terpisah di Pengaturan ekstensi—pengguna khusus Instagram tidak diminta izin tambahan.'}
              </p>
            </div>
            <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              <div className="min-w-0 space-y-1.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  WhatsApp Web Status (web.whatsapp.com)
                </div>
                <p>
                  {isEn ? (
                    <>
                      Opens a draggable <strong>Rusty · WA Status</strong> dock when viewing photo or video Statuses and saves straight to:
                    </>
                  ) : (
                    <>
                      Memunculkan dock <strong>Rusty · WA Status</strong> saat membuka Status foto/video dan menyimpan otomatis ke:
                    </>
                  )}
                </p>
                <code className="block font-mono text-[11px] leading-relaxed break-all text-slate-700 dark:text-slate-300">
                  Downloads/{settings.baseFolder || 'RustySquirrel'}/WhatsApp/&lt;{isEn ? 'Contact' : 'Kontak'}&gt;/Status/
                </code>
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Facebook Stories &amp; Reels (facebook.com)
                </div>
                <p>
                  {isEn ? (
                    <>
                      Shows <strong>Rusty · FB Story</strong> or <strong>Rusty · FB Reels</strong> to Stash original photos and progressive MP4 videos into:
                    </>
                  ) : (
                    <>
                      Menampilkan <strong>Rusty · FB Story</strong> atau <strong>Rusty · FB Reels</strong> untuk Stash foto asli &amp; video MP4 ke:
                    </>
                  )}
                </p>
                <code className="block font-mono text-[11px] leading-relaxed break-all text-slate-700 dark:text-slate-300">
                  Downloads/{settings.baseFolder || 'RustySquirrel'}/Facebook/&lt;{isEn ? 'Author' : 'Akun'}&gt;/Stories|Reels/
                </code>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Ready-to-Install Bottom CTA */}
      <section className="liquid-glass rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {isEn ? 'Free, open source, zero tracking' : 'Gratis, sumber terbuka, nol pelacakan'}
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
            {isEn
              ? 'Install on Chrome & Brave in under a minute'
              : 'Pasang di Chrome & Brave dalam kurang dari satu menit'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isEn ? (
              <>
                Download the <code className="font-mono text-xs">.zip</code> archive, extract it, open <code className="font-mono text-xs">chrome://extensions</code> or <code className="font-mono text-xs">brave://extensions</code>, turn on Developer mode, and click <strong>Load unpacked</strong>.
              </>
            ) : (
              <>
                Unduh berkas <code className="font-mono text-xs">.zip</code>, ekstrak, buka <code className="font-mono text-xs">chrome://extensions</code> atau <code className="font-mono text-xs">brave://extensions</code>, aktifkan Developer mode, lalu klik <strong>Load unpacked</strong>.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenFolderSettings}
            className="h-11 px-4 rounded-full liquid-glass-control text-slate-800 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>{isEn ? 'Configure Default Folders' : 'Atur Folder Bawaan'}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadExtension}
            className="ig-primary-btn h-11 px-5 rounded-full text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isEn ? 'Download Package (.zip)' : 'Unduh Paket (.zip)'}</span>
          </button>
        </div>
      </section>

      <footer className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
        {isEn
          ? 'Sample simulator photography features real open-licensed red squirrel (Sciurus vulgaris) & oak acorn (Quercus robur) photos from Wikimedia Commons (CC BY / CC BY-SA).'
          : 'Foto contoh pada simulator menggunakan fotografi nyata tupai merah (Sciurus vulgaris) & biji ek (Quercus robur) berlisensi terbuka dari Wikimedia Commons (CC BY / CC BY-SA).'}
      </footer>
    </div>
  );
}
