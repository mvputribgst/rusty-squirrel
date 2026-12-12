import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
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
  type FolderSettings,
  type InstagramMediaItem,
} from '../utils/rustEngine';

type ExtensionSurfaceId = 'post' | 'story' | 'reels' | 'saved' | 'popup';

interface ExtensionGuideViewProps {
  settings: FolderSettings;
  onDownloadExtension: () => void;
  onOpenFolderSettings: () => void;
  onOpenInstallGuide: () => void;
}

interface SurfaceTabMeta {
  id: ExtensionSurfaceId;
  label: string;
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
    caption: 'Vila halaman dalam Ubud — beton ekspos berpadu kayu jati.',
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
    caption: 'Eksplorasi glasir stoneware berbintik.',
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
    caption: 'Rekaman hujan sore di gang kayu Gion, Kyoto.',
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
    caption: 'Referensi fasad bata & skylight alami.',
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
    caption: 'Pratinjau selektif langsung dari popup Chrome & Brave.',
    takenAt: '2026-12-11',
    aspectRatio: '4:3',
    thumbnailUrl: postArchImg,
    candidates: [
      { id: 'hd', label: 'HD', width: 2048, height: 1536, codec: 'JPEG', sizeBytes: 2_840_000, url: postArchImg },
    ],
  },
};

const SURFACE_TABS: SurfaceTabMeta[] = [
  {
    id: 'post',
    label: 'Postingan & Carousel',
    urlBar: 'https://www.instagram.com/p/DD9xK2pL8mQ/',
    headline: 'Tombol HD rapi sejajar ikon Bookmark',
    summary:
      'Setiap postingan foto, video, maupun carousel di beranda atau halaman profil otomatis mendapat tombol kaca HD tepat di sebelah ikon Simpan tanpa merusak tata letak Instagram.',
    whereItAppears: 'Beranda, halaman profil, postingan publik & akun privat yang Anda ikuti.',
    howToUse: [
      'Buka beranda atau postingan Instagram seperti biasa.',
      'Klik tombol HD di sebelah kiri ikon Bookmark.',
      'Semua slide carousel beresolusi asli otomatis tersimpan ke folder lokal Anda.',
    ],
    localNote:
      'Shortcode publik (11 karakter) dan privat (38–39 karakter) didekode lokal di browser lalu diunduh memakai sesi login Anda sendiri.',
    sampleItem: SAMPLE_ITEMS.post,
  },
  {
    id: 'story',
    label: 'Story & Highlight',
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
    urlBar: 'https://www.instagram.com/reels/',
    headline: 'Video MP4 HD asli lengkap dengan audio',
    summary:
      'Di tab Reels layar penuh yang digulir vertikal, dock Unduh Reel HD mendeteksi video yang sedang diputar di tengah layar dan mengunduh berkas MP4 HD asli (bukan potongan blob).',
    whereItAppears: '/reels/ (feed vertikal layar penuh) dan /reel/<shortcode>/',
    howToUse: [
      'Gulir tab Reels seperti biasa hingga menemukan video yang ingin disimpan.',
      'Klik Unduh Reel HD di dock pojok kanan bawah.',
      'Berkas MP4 beresolusi tertinggi lengkap dengan audio langsung tersimpan ke subfolder reels.',
    ],
    localNote:
      'Tetap akurat meskipun URL bilah alamat masih menampilkan /reels/ tanpa kode video.',
    sampleItem: SAMPLE_ITEMS.reels,
  },
  {
    id: 'saved',
    label: 'Postingan Tersimpan',
    urlBar: 'https://www.instagram.com/rusty_user/saved/all-posts/',
    headline: 'Unduh massal arsip tersimpan + unsave otomatis',
    summary:
      'Buka halaman All Posts atau koleksi tersimpan Anda, tentukan berapa banyak postingan yang ingin diambil (0 untuk semua), dan aktifkan unsave otomatis bila ingin membersihkan bookmark.',
    whereItAppears: '/<username>/saved/all-posts/ dan koleksi /saved/<nama>/<id>/',
    howToUse: [
      'Buka tab Saved -> All Posts atau koleksi tersimpan tertentu di akun Instagram Anda.',
      'Isi angka Jumlah postingan (misal 20, atau 0 untuk semua) lalu centang Unsave otomatis jika diinginkan.',
      'Klik Unduh Tersimpan. Ekstensi baru meng-unsave sebuah postingan setelah semua slide-nya dipastikan selesai terunduh.',
    ],
    localNote:
      'Jeda aman 350ms antar berkas dan 700ms antar permintaan unsave melindungi akun Anda dari batas permintaan Instagram.',
    sampleItem: SAMPLE_ITEMS.saved,
  },
  {
    id: 'popup',
    label: 'Popup & Pengaturan',
    urlBar: 'chrome-extension://rusty-squirrel/popup.html',
    headline: 'Kontrol massal & pengaturan folder kapan saja',
    summary:
      'Klik ikon tupai Rusty Squirrel di toolbar Chrome atau Brave untuk memindai halaman aktif, menjalankan Auto-Scroll profil panjang, memilih media tertentu, atau membuka halaman Pengaturan.',
    whereItAppears: 'Bilah ekstensi Chrome & Brave di kanan atas browser.',
    howToUse: [
      'Klik ikon Rusty Squirrel di toolbar saat membuka tab instagram.com.',
      'Gunakan Pindai Halaman Ini atau Auto-Scroll Profil untuk memilih media secara selektif sebelum mengunduh.',
      'Klik tombol Pengaturan di kanan atas popup untuk mengubah folder utama, format nama file, dan opsi default kapan saja.',
    ],
    localNote:
      'Semua preferensi disimpan di chrome.storage.local tanpa akun tambahan atau sinkronisasi ke server pihak ketiga.',
    sampleItem: SAMPLE_ITEMS.popup,
  },
];

const STORY_SLIDES = [
  { id: 0, title: 'Slide 1 · Glasir Stoneware', image: highlightCeramicsImg, shortcode: 'HL_Kriya01' },
  { id: 1, title: 'Slide 2 · Seduh Pagi V60', image: storyCoffeeImg, shortcode: 'HL_Kriya02' },
  { id: 2, title: 'Slide 3 · Fasad Beton Ubud', image: postArchImg, shortcode: 'HL_Kriya03' },
];

const REEL_SLIDES = [
  { id: 0, title: '@nadia.arsitektur · Hujan Sore Kyoto', image: reelKyotoImg, shortcode: 'RL_KyotoDusk92' },
  { id: 1, title: '@nadia.arsitektur · Tebing Nusa Penida', image: reelCoastalImg, shortcode: 'RL_NusaCliff41' },
];

const SAVED_GRID_ITEMS = [
  { id: 'sv-1', image: postArchImg, label: 'Vila Ubud' },
  { id: 'sv-2', image: highlightCeramicsImg, label: 'Glasir Keramik' },
  { id: 'sv-3', image: reelKyotoImg, label: 'Gang Gion' },
  { id: 'sv-4', image: privateStudioImg, label: 'Maket Studio' },
  { id: 'sv-5', image: storyCoffeeImg, label: 'Seduh V60' },
  { id: 'sv-6', image: reelCoastalImg, label: 'Nusa Penida' },
];

export function ExtensionGuideView({
  settings,
  onDownloadExtension,
  onOpenFolderSettings,
  onOpenInstallGuide,
}: ExtensionGuideViewProps) {
  const [activeSurface, setActiveSurface] = useState<ExtensionSurfaceId>('post');
  const [postBtnState, setPostBtnState] = useState<'idle' | 'loading' | 'done'>('idle');
  const [storySlideIdx, setStorySlideIdx] = useState<number>(1);
  const [storyFeedback, setStoryFeedback] = useState<string>('');
  const [reelIdx, setReelIdx] = useState<number>(0);
  const [reelFeedback, setReelFeedback] = useState<string>('');
  const [savedLimit, setSavedLimit] = useState<number>(4);
  const [savedAutoUnsave, setSavedAutoUnsave] = useState<boolean>(true);
  const [unsavedIds, setUnsavedIds] = useState<string[]>([]);
  const [savedStatus, setSavedStatus] = useState<string>('');
  const [lastReceipt, setLastReceipt] = useState<string>('');

  const iconPreviewUrl = useMemo(() => pngBytesToDataUrl(generateExtensionPngIcon(128)), []);
  const currentMeta = SURFACE_TABS.find((t) => t.id === activeSurface) ?? SURFACE_TABS[0];

  const liveSampleItem = useMemo<InstagramMediaItem>(() => {
    if (activeSurface === 'story') {
      const slide = STORY_SLIDES[storySlideIdx] ?? STORY_SLIDES[0];
      return { ...SAMPLE_ITEMS.story, shortcode: slide.shortcode };
    }
    if (activeSurface === 'reels') {
      const reel = REEL_SLIDES[reelIdx] ?? REEL_SLIDES[0];
      return { ...SAMPLE_ITEMS.reels, shortcode: reel.shortcode };
    }
    return currentMeta.sampleItem;
  }, [activeSurface, currentMeta.sampleItem, reelIdx, storySlideIdx]);

  const liveOutputPath = useMemo(
    () => `Downloads/${buildAutoSavePath(liveSampleItem, settings)}`,
    [liveSampleItem, settings]
  );

  const handleTriggerPostDemo = () => {
    setPostBtnState('loading');
    setTimeout(() => {
      setPostBtnState('done');
      setLastReceipt(`Simulasi tersimpan: ${liveOutputPath}`);
      setTimeout(() => setPostBtnState('idle'), 2000);
    }, 320);
  };

  const handleTriggerStoryDemo = (allSlides: boolean) => {
    const slide = STORY_SLIDES[storySlideIdx] ?? STORY_SLIDES[0];
    if (allSlides) {
      setStoryFeedback('Tersimpan (3)');
      setLastReceipt(`Simulasi 3 slide Highlight tersimpan ke Downloads/${settings.baseFolder || 'Rusty Squirrel'}/...`);
    } else {
      setStoryFeedback(`Slide ${storySlideIdx + 1} tersimpan`);
      setLastReceipt(
        `Simulasi slide aktif (${slide.shortcode}) tersimpan: Downloads/${buildAutoSavePath(
          { ...SAMPLE_ITEMS.story, shortcode: slide.shortcode },
          settings
        )}`
      );
    }
    setTimeout(() => setStoryFeedback(''), 2400);
  };

  const handleTriggerReelDemo = () => {
    const reel = REEL_SLIDES[reelIdx] ?? REEL_SLIDES[0];
    setReelFeedback('Tersimpan (MP4 HD)');
    setLastReceipt(
      `Simulasi video MP4 HD tersimpan: Downloads/${buildAutoSavePath(
        { ...SAMPLE_ITEMS.reels, shortcode: reel.shortcode },
        settings
      )}`
    );
    setTimeout(() => setReelFeedback(''), 2400);
  };

  const handleTriggerSavedDemo = () => {
    const count = savedLimit === 0 ? SAVED_GRID_ITEMS.length : Math.min(savedLimit, SAVED_GRID_ITEMS.length);
    const picked = SAVED_GRID_ITEMS.slice(0, count).map((item) => item.id);
    if (savedAutoUnsave) {
      setUnsavedIds(picked);
      setSavedStatus(`Selesai! ${count} file HD diunduh & ${count}/${count} postingan di-unsave otomatis.`);
    } else {
      setUnsavedIds([]);
      setSavedStatus(`Selesai! ${count} file HD diunduh (bookmark tetap dipertahankan).`);
    }
    setLastReceipt(
      `Simulasi batch Tersimpan (${count} post) -> Downloads/${buildAutoSavePath(SAMPLE_ITEMS.saved, settings)}`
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
              alt="Ikon ekstensi Rusty Squirrel"
              width={48}
              height={48}
              className="w-12 h-12 rounded-2xl shrink-0 shadow-md ring-1 ring-black/10 dark:ring-white/15"
            />
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span>Ekstensi Chrome & Brave (Manifest V3)</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>v1.4.2</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>100% lokal di browser</span>
            </div>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-[1.12] max-w-2xl">
            Unduh media Instagram HD langsung di halaman yang sedang Anda buka
          </h1>

          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Rusty Squirrel bukan situs tempel tautan. Pasang sekali di Chrome atau Brave, lalu tombol unduh HD akan muncul rapi di postingan, Story, Highlight, Reels layar penuh, hingga Postingan Tersimpan—memakai sesi login Anda sendiri tanpa server luar.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onDownloadExtension}
              className="ig-primary-btn h-11 px-6 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C]"
            >
              <Download className="w-4 h-4" />
              <span>Unduh Ekstensi (.zip)</span>
            </button>

            <button
              type="button"
              onClick={onOpenInstallGuide}
              className="h-11 px-4 rounded-full text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Langkah pasang 30 detik</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>Mendukung akun publik & privat</span>
            <span aria-hidden="true">·</span>
            <span>Simpan otomatis ke <code className="font-mono text-slate-700 dark:text-slate-300">Downloads/{settings.baseFolder || 'Rusty Squirrel'}/</code></span>
          </div>
        </div>

        {/* Right Hero Summary Card: Quick Mental Model of What Gets Injected */}
        <div className="lg:col-span-5 liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Di mana ekstensi ini bekerja?
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">instagram.com</span>
          </div>

          <ul className="space-y-3 text-sm">
            {[
              { id: 'post' as const, title: 'Postingan & Carousel', desc: 'Tombol HD sejajar ikon Bookmark' },
              { id: 'story' as const, title: 'Story & Highlight', desc: 'Dock kanan bawah: Slide Ini & Semua Slide' },
              { id: 'reels' as const, title: 'Reels Layar Penuh', desc: 'Dock Unduh Reel HD (MP4 + audio)' },
              { id: 'saved' as const, title: 'Postingan Tersimpan', desc: 'Unduh massal + opsi batas & unsave otomatis' },
              { id: 'popup' as const, title: 'Popup & Pengaturan', desc: 'Auto-scroll profil & atur folder lokal' },
            ].map((row) => (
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
                      {row.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {row.desc}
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
              Pratinjau wujud asli di tiap halaman Instagram
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Pilih skenario di bawah lalu klik langsung tombol ekstensi di dalam jendela browser untuk melihat cara kerjanya.
            </p>
          </div>
        </div>

        {/* Interactive Surface Selector Tabs */}
        <div
          role="tablist"
          aria-label="Pilih skenario penggunaan ekstensi di Instagram"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl liquid-glass overflow-x-auto no-scrollbar"
        >
          {SURFACE_TABS.map((tab) => {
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
                title="Klik ikon ekstensi di toolbar browser"
                className={`w-7 h-7 rounded-lg p-0.5 transition-transform hover:scale-105 shrink-0 ${
                  activeSurface === 'popup' ? 'ring-2 ring-[#E1306C]' : ''
                }`}
              >
                <img
                  src={iconPreviewUrl}
                  alt="Ikon toolbar Rusty Squirrel"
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
                          alt="Avatar @nadia.arsitektur"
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
                      alt="Contoh postingan arsitektur di Instagram"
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
                        className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          postBtnState === 'done'
                            ? 'bg-emerald-600 text-white border border-emerald-500'
                            : 'ig-primary-btn text-white'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {postBtnState === 'loading'
                            ? 'Memuat...'
                            : postBtnState === 'done'
                            ? 'Tersimpan (3)'
                            : 'HD'}
                        </span>
                      </button>
                      <Bookmark className="w-5 h-5 text-slate-800 dark:text-slate-200" aria-hidden="true" />
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white mr-1">nadia.arsitektur</strong>
                    Vila halaman dalam Ubud — beton ekspos berpadu kayu jati sore hari.
                  </div>
                </div>
              )}

              {/* 2. STORY & HIGHLIGHT VIEW */}
              {activeSurface === 'story' && (
                <div className="relative w-full max-w-[300px] aspect-[9/15] rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                  <img
                    src={STORY_SLIDES[storySlideIdx].image}
                    alt={STORY_SLIDES[storySlideIdx].title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/80" />

                  {/* Interactive Top Progress Bar */}
                  <div className="absolute top-3 inset-x-3 space-y-2.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {STORY_SLIDES.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStorySlideIdx(idx)}
                          aria-label={`Pindah ke ${s.title}`}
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
                      <span className="font-semibold">Material & Keramik</span>
                      <span className="font-mono text-[11px] text-white/80">
                        Slide {storySlideIdx + 1}/3
                      </span>
                    </div>
                  </div>

                  {/* Slide Switcher Helper */}
                  <div className="absolute inset-x-3 bottom-16 flex items-center justify-between text-[11px] text-white/90">
                    <span>{STORY_SLIDES[storySlideIdx].title}</span>
                    <button
                      type="button"
                      onClick={() => setStorySlideIdx((prev) => (prev + 1) % STORY_SLIDES.length)}
                      className="underline underline-offset-2 text-white hover:text-amber-200 cursor-pointer"
                    >
                      Slide berikut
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
                      <span>{storyFeedback || 'Unduh Slide Ini'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerStoryDemo(true)}
                      className="h-8 px-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <span>Semua Slide</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 3. FULLSCREEN REELS VIEW */}
              {activeSurface === 'reels' && (
                <div className="relative w-full max-w-[300px] aspect-[9/15] rounded-2xl overflow-hidden bg-slate-950 border border-white/15 shadow-2xl">
                  <img
                    src={REEL_SLIDES[reelIdx].image}
                    alt={REEL_SLIDES[reelIdx].title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/85" />

                  <div className="absolute top-3 inset-x-3 flex items-center justify-between text-white text-xs">
                    <span className="font-semibold">Reels</span>
                    <button
                      type="button"
                      onClick={() => setReelIdx((prev) => (prev + 1) % REEL_SLIDES.length)}
                      className="px-2.5 py-1 rounded-full bg-black/55 border border-white/20 text-[11px] hover:bg-black/75 cursor-pointer"
                    >
                      Gulir ke Reel {reelIdx === 0 ? '2' : '1'}
                    </button>
                  </div>

                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center text-white">
                      <Play className="w-5 h-5 fill-white ml-0.5" />
                    </span>
                  </div>

                  <div className="absolute left-3 right-3 bottom-16 text-white space-y-1">
                    <div className="text-xs font-semibold">{REEL_SLIDES[reelIdx].title}</div>
                    <div className="text-[11px] font-mono text-white/75">
                      Deteksi aktif: {REEL_SLIDES[reelIdx].shortcode} · 1080×1920 MP4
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
                      <span>{reelFeedback || 'Unduh Reel HD'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4. SAVED POSTS VIEW */}
              {activeSurface === 'saved' && (
                <div className="relative w-full h-full flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Semua Postingan Tersimpan (All Posts)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setUnsavedIds([]);
                          setSavedStatus('');
                        }}
                        className="text-[#E1306C] hover:underline cursor-pointer"
                      >
                        Reset simulasi
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      {SAVED_GRID_ITEMS.map((item) => {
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
                              {isUnsaved ? 'Sudah di-unsave' : item.label}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Authentic Floating Saved Posts Dock */}
                  <div className="self-end w-full sm:w-auto max-w-full p-2.5 rounded-2xl bg-[#0F1118]/90 backdrop-blur-xl border border-white/15 text-slate-100 shadow-2xl space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                        <span>Jumlah</span>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={savedLimit}
                          onChange={(e) => setSavedLimit(Math.max(0, Number(e.target.value) || 0))}
                          aria-label="Jumlah postingan tersimpan"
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
                        <span>Unsave otomatis</span>
                      </label>

                      <button
                        type="button"
                        onClick={handleTriggerSavedDemo}
                        className="ig-primary-btn h-8 px-3.5 rounded-full text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh Tersimpan</span>
                      </button>
                    </div>
                    {savedStatus && (
                      <div className="text-[11px] text-emerald-300 leading-snug">
                        {savedStatus}
                      </div>
                    )}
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
                        alt="Logo popup Rusty Squirrel"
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
                        <span>Pengaturan</span>
                      </button>
                      <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-300">
                        Tema
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLastReceipt(`Popup memindai tab aktif -> siap unduh ke ${liveOutputPath}`)}
                        className="ig-primary-btn flex-1 h-8 rounded-full text-white text-xs font-semibold cursor-pointer"
                      >
                        Pindai Halaman Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => setLastReceipt('Popup menjalankan Auto-Scroll profil dengan jeda aman 350–800ms.')}
                        className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                      >
                        Auto-Scroll Profil
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-[11px]">
                      <span>Batas post: <strong className="font-mono text-white">20</strong></span>
                      <span className="text-slate-300">Unsave setelah diunduh</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="p-1.5 rounded-xl bg-white/[0.04] border border-white/10">
                        <img
                          src={postArchImg}
                          alt="Pratinjau item popup 1"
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
                          alt="Pratinjau item popup 2"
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
                  Cara pakai di Instagram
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
                  Lokasi aktif & keamanan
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
                  <span>Hasil jalur file otomatis</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenFolderSettings}
                  className="text-xs font-medium text-[#E1306C] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  Atur folder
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
            Kenapa bisa mengunduh akun privat dan bebas server luar?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Seluruh proses berjalan di dalam browser Anda sendiri—tidak ada cookie atau media yang pernah dikirim ke pihak ketiga.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-5 liquid-glass rounded-3xl p-6 space-y-2.5">
            <div className="font-mono text-xs font-semibold text-[#E1306C]">01. Sesi Asli Browser Anda</div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Langsung dari tab instagram.com
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Karena ekstensi berjalan di halaman Instagram tempat Anda sudah masuk, akun privat yang Anda ikuti, Story aktif, hingga halaman Postingan Tersimpan dapat diakses secara lokal tanpa perlu memasukkan kata sandi ulang.
            </p>
          </div>

          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="liquid-glass rounded-3xl p-6 space-y-2.5">
              <div className="font-mono text-xs font-semibold text-[#E1306C]">02. Dekode & Pilih HD</div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Bukan thumbnail, bukan video blob
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Shortcode publik (11 karakter) dan privat (38–39 karakter) didekode ke <code className="font-mono text-xs">media_id</code> untuk mengambil berkas JPG & MP4 beresolusi tertinggi.
              </p>
            </div>

            <div className="liquid-glass rounded-3xl p-6 space-y-2.5">
              <div className="font-mono text-xs font-semibold text-[#E1306C]">03. Simpan & Jeda Aman</div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Terorganisir otomatis di komputer
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Berkas langsung diarahkan ke <code className="font-mono text-xs">Downloads/{settings.baseFolder || 'Rusty Squirrel'}/</code> berdasarkan username dan kategori, dengan jeda aman anti batas permintaan.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Ready-to-Install Bottom CTA */}
      <section className="liquid-glass rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Gratis, sumber terbuka, nol pelacakan</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
            Pasang di Chrome & Brave dalam kurang dari satu menit
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Unduh berkas <code className="font-mono text-xs">.zip</code>, ekstrak, buka <code className="font-mono text-xs">chrome://extensions</code> atau <code className="font-mono text-xs">brave://extensions</code>, aktifkan Developer mode, lalu klik <strong>Load unpacked</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenFolderSettings}
            className="h-11 px-4 rounded-full liquid-glass-control text-slate-800 dark:text-slate-200 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Atur Folder Bawaan</span>
          </button>
          <button
            type="button"
            onClick={onDownloadExtension}
            className="ig-primary-btn h-11 px-5 rounded-full text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh Paket (.zip)</span>
          </button>
        </div>
      </section>
    </div>
  );
}
