import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronRight,
  Download,
  FolderCog,
  Heart,
  MessageCircle,
  Play,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import postArchImg from '../assets/images/ig_post_architecture_1796999336414.jpg';
import storyCoffeeImg from '../assets/images/ig_story_coffee_1796999337587.jpg';
import highlightCeramicsImg from '../assets/images/ig_highlight_ceramics_1796999337186.jpg';
import reelKyotoImg from '../assets/images/ig_reel_kyoto_1796999335622.jpg';
import reelCoastalImg from '../assets/images/ig_reel_coastal_1796999338679.jpg';
import privateStudioImg from '../assets/images/ig_private_studio_1796999338592.jpg';
import { generateExtensionPngIcon, pngBytesToDataUrl } from '../utils/pngGenerator';
import {
  buildAutoSavePath,
  formatSavedBatchSummary,
  type AppLanguage,
  type FolderSettings,
  type InstagramMediaItem,
} from '../utils/rustEngine';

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
    username: 'nadia.arsitektur',
    profileType: 'public',
    category: 'post',
    format: 'photo',
    caption: 'Ubud courtyard villa — exposed concrete meets warm teak.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: postArchImg,
    candidates: [
      { id: 'hd', label: 'HD', width: 2048, height: 1536, codec: 'JPEG', sizeBytes: 2_840_000, url: postArchImg },
    ],
  },
  story: {
    id: 'sim-highlight',
    shortcode: 'HL_Kriya02',
    username: 'nadia.arsitektur',
    profileType: 'public',
    category: 'highlight',
    highlightName: 'Material & Keramik',
    format: 'photo',
    caption: 'Speckled stoneware glaze study.',
    takenAt: '2026-12-11',
    aspectRatio: '3:4',
    thumbnailUrl: highlightCeramicsImg,
    candidates: [
      { id: 'hd', label: 'HD', width: 1440, height: 1920, codec: 'JPEG', sizeBytes: 2_310_000, url: highlightCeramicsImg },
    ],
  },
  reels: {
    id: 'sim-reel',
    shortcode: 'RL_KyotoDusk92',
    username: 'nadia.arsitektur',
    profileType: 'public',
    category: 'reel',
    format: 'video',
    caption: 'Evening rain in Gion wooden alleys, Kyoto.',
    takenAt: '2026-12-11',
    aspectRatio: '9:16',
    thumbnailUrl: reelKyotoImg,
    candidates: [
      { id: 'hd', label: '1080p MP4', width: 1080, height: 1920, codec: 'MP4 (H.264)', sizeBytes: 21_600_000, url: reelKyotoImg },
    ],
  },
  saved: {
    id: 'sim-saved',
    shortcode: 'SV_Arsip04',
    username: 'ruang.arsip',
    profileType: 'private',
    category: 'saved',
    format: 'photo',
    caption: 'Brick facade & natural skylight reference.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: privateStudioImg,
    candidates: [
      { id: 'hd', label: 'HD', width: 1440, height: 1440, codec: 'JPEG', sizeBytes: 1_940_000, url: privateStudioImg },
    ],
  },
  popup: {
    id: 'sim-popup',
    shortcode: 'DD9xK2pL8mQ',
    username: 'nadia.arsitektur',
    profileType: 'public',
    category: 'post',
    format: 'photo',
    caption: 'Selective preview directly from Chrome & Brave popup.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: postArchImg,
    candidates: [
      { id: 'hd', label: 'HD', width: 2048, height: 1536, codec: 'JPEG', sizeBytes: 2_840_000, url: postArchImg },
    ],
  },
};

const SURFACE_TABS_BY_LANG: Record<AppLanguage, SurfaceTabMeta[]> = {
  id: [
    {
      id: 'post',
      label: 'Postingan & Carousel',
      shortDesc: 'Tombol HD sejajar ikon Bookmark',
      urlBar: 'https://www.instagram.com/p/DD9xK2pL8mQ/',
      headline: 'Tombol HD rapi sejajar ikon Bookmark',
      summary:
        'Setiap postingan foto, video, maupun carousel di beranda atau halaman profil otomatis mendapat tombol kaca HD tepat di sebelah ikon Simpan tanpa merusak tata letak Instagram.',
      whereItAppears: 'Beranda, halaman profil, postingan publik & akun privat yang Anda ikuti.',
      howToUse: [
        'Buka beranda atau postingan Instagram seperti biasa.',
        'Klik tombol HD di sebelah kiri ikon Bookmark — Anda bisa langsung klik beberapa postingan berurutan untuk masuk antrean unduh otomatis.',
        'Setelah selesai terverifikasi, tombol berubah permanen menjadi hijau ✓ Terunduh (dan tetap diingat saat halaman dibuka lagi).',
      ],
      localNote:
        'Shortcode publik (11 karakter) dan privat (38–39 karakter) didekode lokal di browser lalu diunduh memakai sesi login Anda sendiri.',
      sampleItem: SAMPLE_ITEMS.post,
    },
    {
      id: 'story',
      label: 'Story & Highlight',
      shortDesc: 'Dock kanan bawah: Slide Ini & Semua Slide',
      urlBar: 'https://www.instagram.com/stories/highlights/17992837465123456/',
      headline: 'Dock mengambang dengan deteksi slide aktif',
      summary:
        'Saat membuka Story atau Highlight, dock Liquid Glass muncul otomatis di pojok kanan bawah. Anda bebas mengunduh hanya slide yang sedang diputar atau seluruh slide sekaligus.',
      whereItAppears: '/stories/<username>/ dan /stories/highlights/<id>/',
      howToUse: [
        'Buka Story aktif atau koleksi Highlight dari profil mana saja.',
        'Pilih Unduh Slide Ini untuk menyimpan slide yang sedang tampil (dideteksi otomatis dari progress bar).',
        'Atau klik Semua Slide untuk mengarsipkan seluruh isi Story/Highlight ke subfolder judulnya.',
      ],
      localNote:
        'Mengambil video & foto HD penuh via reels_media dengan jalur cadangan DOM otomatis bila endpoint sementara dibatasi.',
      sampleItem: SAMPLE_ITEMS.story,
    },
    {
      id: 'reels',
      label: 'Reels Layar Penuh',
      shortDesc: 'Dock Unduh Reel HD (MP4 + audio)',
      urlBar: 'https://www.instagram.com/reels/',
      headline: 'Video MP4 HD asli lengkap dengan audio',
      summary:
        'Di tab Reels layar penuh yang digulir vertikal, dock Unduh Reel HD mendeteksi video yang sedang diputar di tengah layar dan mengunduh berkas MP4 HD asli (bukan potongan blob).',
      whereItAppears: '/reels/ (feed vertikal layar penuh) dan /reel/<shortcode>/',
      howToUse: [
        'Gulir tab Reels seperti biasa hingga menemukan video yang ingin disimpan.',
        'Klik Unduh Reel HD di dock kanan atas (bebas dari widget Pesan di kanan bawah, dan bisa digeser).',
        'Berkas MP4 beresolusi tertinggi lengkap dengan audio langsung tersimpan ke subfolder reels.',
      ],
      localNote:
        'Tetap akurat meskipun URL bilah alamat masih menampilkan /reels/ tanpa kode video.',
      sampleItem: SAMPLE_ITEMS.reels,
    },
    {
      id: 'saved',
      label: 'Postingan Tersimpan',
      shortDesc: 'Unduh massal + opsi batas & unsave otomatis',
      urlBar: 'https://www.instagram.com/rusty_user/saved/all-posts/',
      headline: 'Unduh massal arsip tersimpan + unsave otomatis',
      summary:
        'Buka halaman All Posts atau koleksi tersimpan Anda. Dock melayang di kanan atas (aman dari widget Pesan Instagram & bisa digeser) memungkinkan Anda memilih batas postingan dan mengaktifkan unsave otomatis.',
      whereItAppears: '/<username>/saved/all-posts/ dan koleksi /saved/<nama>/<id>/',
      howToUse: [
        'Buka tab Saved -> All Posts atau koleksi tersimpan tertentu di akun Instagram Anda.',
        'Isi angka Jumlah postingan (misal 20, atau 0 untuk semua) lalu centang Unsave otomatis jika diinginkan.',
        'Klik Unduh Tersimpan. Ekstensi memproses per postingan dan baru meng-unsave setelah semua slide selesai diunduh (dengan jalur cadangan tombol Bookmark asli).',
      ],
      localNote:
        'Dilengkapi ringkasan live (Akan diunduh, Terunduh, Ter-unsave) & log diagnostik yang tersimpan lokal (tetap utuh walau modal terbuka-tertutup), plus dukungan API & fallback klik Bookmark asli.',
      sampleItem: SAMPLE_ITEMS.saved,
    },
    {
      id: 'popup',
      label: 'Popup & Pengaturan',
      shortDesc: 'Auto-scroll profil, riwayat unduhan, log & folder lokal',
      urlBar: 'chrome-extension://rusty-squirrel/popup.html',
      headline: 'Kontrol massal, riwayat unduhan & log lokal kapan saja',
      summary:
        'Klik ikon tupai Rusty Squirrel di toolbar Chrome atau Brave untuk memindai halaman aktif, menjalankan Auto-Scroll profil panjang, atau membuka Pengaturan untuk melihat statistik unduhan & menyalin log diagnostik tersimpan.',
      whereItAppears: 'Bilah ekstensi Chrome & Brave di kanan atas browser.',
      howToUse: [
        'Klik ikon Rusty Squirrel di toolbar saat membuka tab instagram.com.',
        'Gunakan Pindai Halaman Ini atau Auto-Scroll Profil untuk memilih media secara selektif sebelum mengunduh.',
        'Klik tombol Pengaturan di kanan atas popup untuk mengubah bahasa (ID/EN), folder utama, melihat statistik/riwayat unduhan lokal, atau menyalin log diagnostik.',
      ],
      localNote:
        'Preferensi, riwayat unduhan, dan log diagnostik tersimpan di chrome.storage.local tanpa akun tambahan atau sinkronisasi ke server pihak ketiga.',
      sampleItem: SAMPLE_ITEMS.popup,
    },
  ],
  en: [
    {
      id: 'post',
      label: 'Posts & Carousels',
      shortDesc: 'HD button neatly aligned beside Bookmark',
      urlBar: 'https://www.instagram.com/p/DD9xK2pL8mQ/',
      headline: 'Clean HD button right beside the Bookmark icon',
      summary:
        'Every photo, video, or multi-slide carousel post in your feed or profile automatically receives a subtle glass HD button next to the Save icon without breaking Instagram’s layout.',
      whereItAppears: 'Home feed, profile pages, public posts & private accounts you follow.',
      howToUse: [
        'Browse your Instagram feed or open any post as usual.',
        'Click the HD button beside Bookmark — click multiple posts in a row to line them up in the sequential download queue.',
        'Once verified complete, the button stays permanently green as ✓ Downloaded (remembered across scrolling and reloads).',
      ],
      localNote:
        'Both public (11-char) and private (38–39-char) shortcodes are decoded locally inside your browser using your own logged-in session.',
      sampleItem: SAMPLE_ITEMS.post,
    },
    {
      id: 'story',
      label: 'Stories & Highlights',
      shortDesc: 'Floating dock: This Slide & All Slides',
      urlBar: 'https://www.instagram.com/stories/highlights/17992837465123456/',
      headline: 'Floating dock with active-slide detection',
      summary:
        'Whenever you open a Story or Highlight, a Liquid Glass dock appears in the bottom-right corner. Save only the currently visible slide or archive every slide in one click.',
      whereItAppears: '/stories/<username>/ and /stories/highlights/<id>/',
      howToUse: [
        'Open an active Story or any Highlight album from any profile.',
        'Click Download This Slide to save the currently playing slide (automatically detected from the progress bar).',
        'Or click All Slides to archive the entire Story/Highlight into its titled subfolder.',
      ],
      localNote:
        'Fetches original HD video & photos via reels_media with automatic DOM fallback if an endpoint is temporarily throttled.',
      sampleItem: SAMPLE_ITEMS.story,
    },
    {
      id: 'reels',
      label: 'Fullscreen Reels',
      shortDesc: 'Download HD Reel dock (MP4 + audio)',
      urlBar: 'https://www.instagram.com/reels/',
      headline: 'Original HD MP4 video complete with audio',
      summary:
        'Inside the vertical fullscreen Reels feed, the floating Download HD Reel dock detects whichever video is centered and playing, then saves the original MP4 file (never a broken blob).',
      whereItAppears: '/reels/ (fullscreen vertical feed) and /reel/<shortcode>/',
      howToUse: [
        'Scroll through the Reels tab as usual until you find a video worth keeping.',
        'Click Download HD Reel in the top-right draggable dock (clear of Instagram’s bottom-right Messages widget).',
        'The highest-resolution MP4 with audio saves straight into your reels subfolder.',
      ],
      localNote:
        'Stays accurate even when the address bar only displays /reels/ without a shortcode.',
      sampleItem: SAMPLE_ITEMS.reels,
    },
    {
      id: 'saved',
      label: 'Saved Posts',
      shortDesc: 'Bulk download + limit & auto-unsave',
      urlBar: 'https://www.instagram.com/rusty_user/saved/all-posts/',
      headline: 'Bulk archive saved posts + verified auto-unsave',
      summary:
        'Open your All Posts page or any saved collection. The top-right draggable dock stays clear of Instagram’s Messages widget and lets you set a post limit plus verified auto-unsave.',
      whereItAppears: '/<username>/saved/all-posts/ and /saved/<collection>/<id>/',
      howToUse: [
        'Navigate to Saved -> All Posts or a specific collection on your Instagram profile.',
        'Set the post Limit (e.g. 20, or 0 for all) and check Auto-unsave if desired.',
        'Click Download Saved. Posts are processed one by one and unsaved only after every slide finishes downloading (with automatic native Bookmark fallback).',
      ],
      localNote:
        'Includes live Queued/Downloaded/Unsaved counters and a locally persisted diagnostic log that never resets when post modals open and close.',
      sampleItem: SAMPLE_ITEMS.saved,
    },
    {
      id: 'popup',
      label: 'Popup & Settings',
      shortDesc: 'Auto-scroll, local stats/history, logs & folders',
      urlBar: 'chrome-extension://rusty-squirrel/popup.html',
      headline: 'Selective bulk controls, local stats & persisted logs',
      summary:
        'Click the Rusty Squirrel icon in your Chrome or Brave toolbar to scan the current tab, auto-scroll long profiles, or open Settings to view local download stats/history and copy saved diagnostic logs.',
      whereItAppears: 'Chrome & Brave extensions toolbar at the top-right of your browser.',
      howToUse: [
        'Click the Rusty Squirrel squirrel icon in the toolbar while on instagram.com.',
        'Use Scan This Page or Auto-Scroll Profile to preview and selectively pick media before downloading.',
        'Click Settings in the popup header to change language (EN/ID), base folder, inspect local download history/stats, or copy saved diagnostic logs.',
      ],
      localNote:
        'Preferences, download history, and diagnostic logs stay in chrome.storage.local with zero external accounts or cloud sync.',
      sampleItem: SAMPLE_ITEMS.popup,
    },
  ],
};

const STORY_SLIDES_BY_LANG: Record<
  AppLanguage,
  { id: number; title: string; image: string; shortcode: string }[]
> = {
  id: [
    { id: 0, title: 'Slide 1 · Glasir Stoneware', image: highlightCeramicsImg, shortcode: 'HL_Kriya01' },
    { id: 1, title: 'Slide 2 · Seduh Pagi V60', image: storyCoffeeImg, shortcode: 'HL_Kriya02' },
    { id: 2, title: 'Slide 3 · Fasad Beton Ubud', image: postArchImg, shortcode: 'HL_Kriya03' },
  ],
  en: [
    { id: 0, title: 'Slide 1 · Stoneware Glaze', image: highlightCeramicsImg, shortcode: 'HL_Kriya01' },
    { id: 1, title: 'Slide 2 · Morning V60 Pour', image: storyCoffeeImg, shortcode: 'HL_Kriya02' },
    { id: 2, title: 'Slide 3 · Ubud Concrete Facade', image: postArchImg, shortcode: 'HL_Kriya03' },
  ],
};

const REEL_SLIDES_BY_LANG: Record<
  AppLanguage,
  { id: number; title: string; image: string; shortcode: string }[]
> = {
  id: [
    { id: 0, title: '@nadia.arsitektur · Hujan Sore Kyoto', image: reelKyotoImg, shortcode: 'RL_KyotoDusk92' },
    { id: 1, title: '@nadia.arsitektur · Tebing Nusa Penida', image: reelCoastalImg, shortcode: 'RL_NusaCliff41' },
  ],
  en: [
    { id: 0, title: '@nadia.arsitektur · Evening Rain in Kyoto', image: reelKyotoImg, shortcode: 'RL_KyotoDusk92' },
    { id: 1, title: '@nadia.arsitektur · Nusa Penida Cliffs', image: reelCoastalImg, shortcode: 'RL_NusaCliff41' },
  ],
};

const SAVED_GRID_BY_LANG: Record<
  AppLanguage,
  { id: string; image: string; label: string }[]
> = {
  id: [
    { id: 'sv-1', image: postArchImg, label: 'Vila Ubud' },
    { id: 'sv-2', image: highlightCeramicsImg, label: 'Glasir Keramik' },
    { id: 'sv-3', image: reelKyotoImg, label: 'Gang Gion' },
    { id: 'sv-4', image: privateStudioImg, label: 'Maket Studio' },
    { id: 'sv-5', image: storyCoffeeImg, label: 'Seduh V60' },
    { id: 'sv-6', image: reelCoastalImg, label: 'Nusa Penida' },
  ],
  en: [
    { id: 'sv-1', image: postArchImg, label: 'Ubud Villa' },
    { id: 'sv-2', image: highlightCeramicsImg, label: 'Ceramic Glaze' },
    { id: 'sv-3', image: reelKyotoImg, label: 'Gion Alley' },
    { id: 'sv-4', image: privateStudioImg, label: 'Studio Model' },
    { id: 'sv-5', image: storyCoffeeImg, label: 'V60 Pour' },
    { id: 'sv-6', image: reelCoastalImg, label: 'Nusa Penida' },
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
  const [savedLimit, setSavedLimit] = useState<number>(4);
  const [savedAutoUnsave, setSavedAutoUnsave] = useState<boolean>(true);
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
          ? `Verified save: ${liveOutputPath} (marked ✓ Downloaded)`
          : `Tersimpan terverifikasi: ${liveOutputPath} (ditandai ✓ Terunduh)`
      );
    }, 320);
  };

  const handleTriggerStoryDemo = (allSlides: boolean) => {
    const slide = storySlides[storySlideIdx] ?? storySlides[0];
    if (allSlides) {
      setStoryFeedback(isEn ? 'Saved (3)' : 'Tersimpan (3)');
      setLastReceipt(
        isEn
          ? `Simulated 3 Highlight slides saved to Downloads/${settings.baseFolder || 'Rusty Squirrel'}/...`
          : `Simulasi 3 slide Highlight tersimpan ke Downloads/${settings.baseFolder || 'Rusty Squirrel'}/...`
      );
    } else {
      setStoryFeedback(
        isEn ? `Slide ${storySlideIdx + 1} saved` : `Slide ${storySlideIdx + 1} tersimpan`
      );
      const path = `Downloads/${buildAutoSavePath(
        { ...SAMPLE_ITEMS.story, shortcode: slide.shortcode },
        settings
      )}`;
      setLastReceipt(
        isEn
          ? `Simulated active slide (${slide.shortcode}) saved: ${path}`
          : `Simulasi slide aktif (${slide.shortcode}) tersimpan: ${path}`
      );
    }
    setTimeout(() => setStoryFeedback(''), 2400);
  };

  const handleTriggerReelDemo = () => {
    const reel = reelSlides[reelIdx] ?? reelSlides[0];
    setReelFeedback(isEn ? 'Saved (HD MP4)' : 'Tersimpan (MP4 HD)');
    const path = `Downloads/${buildAutoSavePath(
      { ...SAMPLE_ITEMS.reels, shortcode: reel.shortcode },
      settings
    )}`;
    setLastReceipt(
      isEn
        ? `Simulated HD MP4 video saved: ${path}`
        : `Simulasi video MP4 HD tersimpan: ${path}`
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
    const count = savedTargetPosts;
    const filesCount = savedTargetFiles;
    const picked = savedGridItems.slice(0, count).map((item) => item.id);
    setSavedCompletedCount(count);
    if (savedAutoUnsave) {
      setUnsavedIds(picked);
      setSavedStatus(
        isEn
          ? `Done! ${filesCount} HD files downloaded & ${count}/${count} posts auto-unsaved.`
          : `Selesai! ${filesCount} file HD diunduh & ${count}/${count} postingan di-unsave otomatis.`
      );
    } else {
      setUnsavedIds([]);
      setSavedStatus(
        isEn
          ? `Done! ${filesCount} HD files downloaded (bookmarks preserved).`
          : `Selesai! ${filesCount} file HD diunduh (bookmark tetap dipertahankan).`
      );
    }
    const path = `Downloads/${buildAutoSavePath(SAMPLE_ITEMS.saved, settings)}`;
    setLastReceipt(
      isEn
        ? `Simulated Saved batch (${count} posts, ${filesCount} files) -> ${path}`
        : `Simulasi batch Tersimpan (${count} post, ${filesCount} file) -> ${path}`
    );
  };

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
              <span>v1.6.8</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{isEn ? '100% local in your browser' : '100% lokal di browser'}</span>
            </div>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12] max-w-2xl">
            {isEn
              ? 'Download HD Instagram media right on the page you are viewing'
              : 'Unduh media Instagram HD langsung di halaman yang sedang Anda buka'}
          </h1>

          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            {isEn
              ? 'Rusty Squirrel is not a paste-link website. Install it once in Chrome or Brave, and clean HD download buttons and floating docks appear natively across posts, profiles, Stories, Highlights, fullscreen Reels, and Saved Posts—using your own session with zero external servers.'
              : 'Rusty Squirrel bukan situs tempel tautan. Pasang sekali di Chrome atau Brave, lalu tombol unduh HD dan dock mengambang muncul rapi di postingan, halaman profil, Story, Highlight, Reels layar penuh, hingga Postingan Tersimpan—memakai sesi login Anda sendiri tanpa server luar.'}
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
                Downloads/{settings.baseFolder || 'Rusty Squirrel'}/
              </code>
            </span>
          </div>
        </div>

        {/* Right Hero Summary Card: Quick Mental Model of What Gets Injected */}
        <div className="lg:col-span-5 liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              {isEn ? 'Where does the extension appear?' : 'Di mana ekstensi ini bekerja?'}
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
                          src={postArchImg}
                          alt="@nadia.arsitektur avatar"
                          referrerPolicy="no-referrer"
                          className="w-full h-full rounded-full object-cover"
                        />
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        nadia.arsitektur
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">•••</span>
                  </div>

                  <div className="relative aspect-[4/3] bg-slate-900">
                    <img
                      src={postArchImg}
                      alt={
                        isEn
                          ? 'Sample Instagram architecture post'
                          : 'Contoh postingan arsitektur di Instagram'
                      }
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] font-mono tabular-nums">
                      1/3
                    </span>
                  </div>

                  {/* Authentic Instagram Action Bar with Rusty Squirrel HD Button beside Bookmark */}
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
                              ? 'Already downloaded · Click to re-download'
                              : 'Sudah terunduh · Klik untuk unduh ulang'
                            : isEn
                            ? 'Download HD with Rusty Squirrel'
                            : 'Unduh HD dengan Rusty Squirrel'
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
                              ? 'Downloading...'
                              : 'Mengunduh...'
                            : postBtnState === 'done'
                            ? isEn
                              ? 'Downloaded'
                              : 'Terunduh'
                            : 'HD'}
                        </span>
                      </button>
                      <Bookmark className="w-5 h-5 text-slate-800 dark:text-slate-200" aria-hidden="true" />
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white mr-1">nadia.arsitektur</strong>
                    {isEn
                      ? 'Ubud courtyard villa — exposed concrete meets warm afternoon teak.'
                      : 'Vila halaman dalam Ubud — beton ekspos berpadu kayu jati sore hari.'}
                  </div>
                </div>
              )}

              {/* 2. STORY & HIGHLIGHT VIEW */}
              {activeSurface === 'story' && (
                <div className="relative w-full max-w-[300px] aspect-[9/15] rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                  <img
                    src={storySlides[storySlideIdx].image}
                    alt={storySlides[storySlideIdx].title}
                    referrerPolicy="no-referrer"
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
                      <span className="font-semibold">
                        {isEn ? 'Materials & Ceramics' : 'Material & Keramik'}
                      </span>
                      <span className="font-mono text-[11px] text-white/80">
                        Slide {storySlideIdx + 1}/3
                      </span>
                    </div>
                  </div>

                  {/* Slide Switcher Helper */}
                  <div className="absolute inset-x-3 bottom-16 flex items-center justify-between text-[11px] text-white/90">
                    <span>{storySlides[storySlideIdx].title}</span>
                    <button
                      type="button"
                      onClick={() => setStorySlideIdx((prev) => (prev + 1) % storySlides.length)}
                      className="underline underline-offset-2 text-white hover:text-amber-200 cursor-pointer"
                    >
                      {isEn ? 'Next slide' : 'Slide berikut'}
                    </button>
                  </div>

                  {/* Authentic Bottom-Right Liquid Glass Story/Highlight Dock */}
                  <div className="absolute right-3 bottom-3 left-3 flex items-center justify-end gap-1.5 p-1.5 rounded-2xl bg-[#0F1118]/85 backdrop-blur-xl border border-white/15 shadow-xl">
                    <button
                      type="button"
                      onClick={() => handleTriggerStoryDemo(false)}
                      className="ig-primary-btn h-8 px-3 rounded-full text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>
                        {storyFeedback || (isEn ? 'This Slide' : 'Unduh Slide Ini')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerStoryDemo(true)}
                      className="h-8 px-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <span>{isEn ? 'All Slides' : 'Semua Slide'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 3. FULLSCREEN REELS VIEW */}
              {activeSurface === 'reels' && (
                <div className="relative w-full max-w-[300px] aspect-[9/15] rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                  <img
                    src={reelSlides[reelIdx].image}
                    alt={reelSlides[reelIdx].title}
                    referrerPolicy="no-referrer"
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

                  <div className="absolute left-3 right-3 bottom-16 text-white space-y-1">
                    <div className="text-xs font-semibold">{reelSlides[reelIdx].title}</div>
                    <div className="text-[11px] font-mono text-white/75">
                      {isEn ? 'Active reel: ' : 'Deteksi aktif: '}
                      {reelSlides[reelIdx].shortcode} · 1080×1920 MP4
                    </div>
                  </div>

                  {/* Authentic Bottom-Right Reels Dock */}
                  <div className="absolute right-3 bottom-3 p-1.5 rounded-2xl bg-[#0F1118]/85 backdrop-blur-xl border border-white/15 shadow-xl">
                    <button
                      type="button"
                      onClick={handleTriggerReelDemo}
                      className="ig-primary-btn h-8 px-3.5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{reelFeedback || (isEn ? 'Download HD Reel' : 'Unduh Reel HD')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4. SAVED POSTS VIEW */}
              {activeSurface === 'saved' && (
                <div className="relative w-full h-full flex flex-col justify-start gap-4">
                  {/* Authentic Top-Right Draggable Saved Posts Dock (clear of IG bottom-right Messages widget) */}
                  <div className="self-end w-full sm:w-auto max-w-full p-2.5 rounded-2xl bg-[#0F1118]/90 backdrop-blur-xl border border-white/15 text-slate-100 shadow-2xl space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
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
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                        <span>{isEn ? 'Limit' : 'Jumlah'}</span>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={savedLimit}
                          onChange={(e) => setSavedLimit(Math.max(0, Number(e.target.value) || 0))}
                          aria-label={isEn ? 'Saved post count limit' : 'Jumlah postingan tersimpan'}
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

                      <button
                        type="button"
                        onClick={handleTriggerSavedDemo}
                        className="ig-primary-btn h-8 px-3.5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Download Saved' : 'Unduh Tersimpan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSavedLogDemo((prev) => !prev)}
                        className="h-8 px-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-[11px] font-medium whitespace-nowrap cursor-pointer"
                      >
                        {showSavedLogDemo
                          ? isEn
                            ? 'Hide Log (3)'
                            : 'Tutup Log (3)'
                          : isEn
                          ? 'Show Log (3)'
                          : 'Lihat Log (3)'}
                      </button>
                    </div>

                    <div
                      data-testid="saved-batch-summary"
                      className="text-[11px] font-mono text-slate-200/95 bg-white/[0.06] border border-white/10 rounded-xl px-2.5 py-1.5 leading-snug"
                    >
                      {savedBatchSummary}
                    </div>

                    {savedStatus && (
                      <div className="text-[11px] text-emerald-300 leading-snug">
                        {savedStatus}
                      </div>
                    )}

                    {showSavedLogDemo && (
                      <pre className="text-[10px] font-mono text-slate-300 bg-black/55 border border-white/10 rounded-xl p-2 overflow-x-auto leading-relaxed">
{`[SCAN] Queued ${savedTargetPosts} posts (${savedTargetFiles} HD files)
[DL] Post 1/${savedTargetPosts} verified complete -> Downloads/${settings.baseFolder || 'Rusty Squirrel'}/
[UNSAVE:DOM] Action bar matched Bookmark ribbon -> unsaved (removed=true)`}
                      </pre>
                    )}
                  </div>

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
                          setSavedStatus('');
                        }}
                        className="text-[#E1306C] hover:underline cursor-pointer"
                      >
                        {isEn ? 'Reset demo' : 'Reset simulasi'}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      {savedGridItems.map((item) => {
                        const isUnsaved = unsavedIds.includes(item.id);
                        return (
                          <div
                            key={item.id}
                            className={`relative aspect-square rounded-xl overflow-hidden border border-black/10 dark:border-white/10 transition-opacity ${
                              isUnsaved ? 'opacity-35' : 'opacity-100'
                            }`}
                          >
                            <img
                              src={item.image}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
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

                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLastReceipt(
                            isEn
                              ? `Popup scanned active tab -> ready to save to ${liveOutputPath}`
                              : `Popup memindai tab aktif -> siap unduh ke ${liveOutputPath}`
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
                              ? 'Popup running Profile Auto-Scroll with safe 350–800ms pacing.'
                              : 'Popup menjalankan Auto-Scroll profil dengan jeda aman 350–800ms.'
                          )
                        }
                        className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                      >
                        {isEn ? 'Auto-Scroll Profile' : 'Auto-Scroll Profil'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-[11px]">
                      <span>
                        {isEn ? 'Post limit: ' : 'Batas post: '}
                        <strong className="font-mono text-white">20</strong>
                      </span>
                      <span className="text-slate-300">
                        {isEn ? 'Auto-unsave after download' : 'Unsave setelah diunduh'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="p-1.5 rounded-xl bg-white/[0.04] border border-white/10">
                        <img
                          src={postArchImg}
                          alt={isEn ? 'Popup preview item 1' : 'Pratinjau item popup 1'}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover rounded-lg mb-1"
                        />
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                          <span>2048×1536</span>
                          <span>JPG HD</span>
                        </div>
                      </div>
                      <div className="p-1.5 rounded-xl bg-white/[0.04] border border-white/10">
                        <img
                          src={reelKyotoImg}
                          alt={isEn ? 'Popup preview item 2' : 'Pratinjau item popup 2'}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover rounded-lg mb-1"
                        />
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                          <span>1080×1920</span>
                          <span>MP4 HD</span>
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
                    Files go straight into <code className="font-mono text-xs">Downloads/{settings.baseFolder || 'Rusty Squirrel'}/</code> grouped by username and category with rate-limit-safe delays.
                  </>
                ) : (
                  <>
                    Berkas langsung diarahkan ke <code className="font-mono text-xs">Downloads/{settings.baseFolder || 'Rusty Squirrel'}/</code> berdasarkan username dan kategori, dengan jeda aman anti batas permintaan.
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
    </div>
  );
}
