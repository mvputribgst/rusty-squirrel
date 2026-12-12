import { useMemo, useState } from 'react';
import {
  Check,
  CircleDashed,
  Download,
  Eye,
  Film,
  FolderOpen,
  Globe,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SIMULATED_PROFILES } from '../data/mockProfiles';
import {
  buildAutoSavePath,
  calculateSelectionStats,
  filterMediaItems,
  formatBytes,
  selectHighestResolution,
  type FolderSettings,
  type InstagramMediaItem,
  type MediaCandidate,
  type MediaCategory,
} from '../utils/rustEngine';
import { PreviewModal } from './PreviewModal';

export interface DownloadLogEntry {
  id: string;
  timestamp: string;
  mode: '1-Klik HD' | 'Unduh Massal (.zip)';
  summary: string;
  targetPath: string;
  totalSizeLabel: string;
}

interface MediaWorkbenchProps {
  settings: FolderSettings;
  downloadLogs: DownloadLogEntry[];
  onDownloadSingle: (item: InstagramMediaItem, candidate?: MediaCandidate) => void;
  onDownloadBulk: (items: InstagramMediaItem[]) => Promise<void>;
  onClearLogs: () => void;
  onOpenFolderSettings: () => void;
}

const CATEGORY_TABS: { id: MediaCategory | 'all'; label: string; icon: typeof Grid3X3 }[] = [
  { id: 'all', label: 'Semua', icon: Grid3X3 },
  { id: 'post', label: 'Postingan', icon: ImageIcon },
  { id: 'story', label: 'Story', icon: CircleDashed },
  { id: 'highlight', label: 'Highlight', icon: Layers },
  { id: 'reel', label: 'Reels', icon: Film },
];

const CATEGORY_TEXT: Record<MediaCategory, string> = {
  post: 'Postingan',
  story: 'Story',
  highlight: 'Highlight',
  reel: 'Reels',
  saved: 'Tersimpan',
};

export function MediaWorkbench({
  settings,
  downloadLogs,
  onDownloadSingle,
  onDownloadBulk,
  onClearLogs,
  onOpenFolderSettings,
}: MediaWorkbenchProps) {
  const [profileId, setProfileId] = useState<'public' | 'private'>('public');
  const [activeCategory, setActiveCategory] = useState<MediaCategory | 'all'>('all');
  const [highlightFilter, setHighlightFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(['pub-reel-1', 'pub-hl-1'])
  );
  const [previewItem, setPreviewItem] = useState<InstagramMediaItem | null>(null);
  const [isPackagingBulk, setIsPackagingBulk] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const activeProfile = useMemo(
    () => SIMULATED_PROFILES.find((p) => p.id === profileId) ?? SIMULATED_PROFILES[0],
    [profileId]
  );

  const activeStoryItem = useMemo(
    () => activeProfile.items.find((i) => i.category === 'story') ?? activeProfile.items[0],
    [activeProfile]
  );

  const highlightCircles = useMemo(() => {
    const map = new Map<string, { name: string; coverUrl: string; count: number }>();
    for (const item of activeProfile.items) {
      if (item.category === 'highlight' && item.highlightName) {
        const existing = map.get(item.highlightName);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(item.highlightName, {
            name: item.highlightName,
            coverUrl: item.thumbnailUrl,
            count: 1,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [activeProfile]);

  const filteredItems = useMemo(
    () => filterMediaItems(activeProfile.items, activeCategory, searchQuery, highlightFilter),
    [activeProfile.items, activeCategory, searchQuery, highlightFilter]
  );

  const selectionStats = useMemo(
    () => calculateSelectionStats(activeProfile.items, selectedIds),
    [activeProfile.items, selectedIds]
  );

  const handleSwitchProfile = (nextId: 'public' | 'private') => {
    setProfileId(nextId);
    setActiveCategory('all');
    setHighlightFilter('all');
    setSearchQuery('');
    const nextProfile = SIMULATED_PROFILES.find((p) => p.id === nextId);
    if (nextProfile && nextProfile.items.length > 0) {
      setSelectedIds(new Set([nextProfile.items[0].id]));
    } else {
      setSelectedIds(new Set());
    }
  };

  const toggleItemSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredItems.forEach((item) => next.add(item.id));
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const selectHighlightsAndReels = () => {
    const targets = activeProfile.items.filter(
      (item) => item.category === 'highlight' || item.category === 'reel'
    );
    setSelectedIds(new Set(targets.map((t) => t.id)));
  };

  const handleBulkAction = async () => {
    const chosen = activeProfile.items.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) return;
    setIsPackagingBulk(true);
    try {
      await onDownloadBulk(chosen);
    } finally {
      setIsPackagingBulk(false);
    }
  };

  const avatarUrl = activeProfile.items[0]?.thumbnailUrl;

  return (
    <div className="space-y-8 pb-12">
      {/* Instagram-Native Liquid Glass Profile Header */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center gap-6 sm:gap-8">
          {/* Clickable Instagram Story-Ring Avatar */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => activeStoryItem && setPreviewItem(activeStoryItem)}
              aria-label={`Buka Story HD dari @${activeProfile.username}`}
              className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-full ig-story-ring p-[3px] shrink-0 transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E1306C]"
            >
              <span className="block w-full h-full rounded-full p-[3px] bg-white dark:bg-[#111319] overflow-hidden">
                <img
                  src={avatarUrl}
                  alt={activeProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover"
                />
              </span>
            </button>

            <div className="md:hidden min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <h1 className="font-display text-lg font-bold text-slate-950 dark:text-white truncate">
                  {activeProfile.username}
                </h1>
                {activeProfile.isPrivate && (
                  <Lock className="w-4 h-4 text-[#E1306C] shrink-0" aria-label="Profil privat" />
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeProfile.postsLabel} · {activeProfile.followersLabel}
              </p>
            </div>
          </div>

          {/* Profile Info & Public/Private Session Switcher */}
          <div className="flex-1 min-w-0 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="hidden md:flex items-center gap-2 min-w-0">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white truncate">
                  {activeProfile.username}
                </h1>
                {activeProfile.isPrivate && (
                  <Lock className="w-4 h-4 text-[#E1306C] shrink-0" aria-label="Profil privat" />
                )}
              </div>

              <div
                className="inline-flex items-center p-1 rounded-full liquid-glass-control gap-1"
                role="group"
                aria-label="Pilih sumber sesi profil Instagram"
              >
                {SIMULATED_PROFILES.map((profile) => {
                  const active = profile.id === profileId;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => handleSwitchProfile(profile.id)}
                      className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C] ${
                        active
                          ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {profile.isPrivate ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Globe className="w-3.5 h-3.5" />
                      )}
                      <span>{profile.isPrivate ? 'Profil Privat' : 'Profil Publik'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden md:flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-700 dark:text-slate-300">
              <span>
                <strong className="font-semibold text-slate-950 dark:text-white">
                  {activeProfile.postsLabel.split(' ')[0]}
                </strong>{' '}
                {activeProfile.postsLabel.split(' ').slice(1).join(' ')}
              </span>
              <span>
                <strong className="font-semibold text-slate-950 dark:text-white">
                  {activeProfile.followersLabel.split(' ')[0]}
                </strong>{' '}
                {activeProfile.followersLabel.split(' ').slice(1).join(' ')}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>100% lokal di sesi browser Anda</span>
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="leading-relaxed">
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeProfile.displayName}
                </strong>{' '}
                — {activeProfile.sessionNote}
              </p>

              <button
                type="button"
                onClick={onOpenFolderSettings}
                className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 dark:text-slate-300 hover:text-[#E1306C] dark:hover:text-[#FF5C8D] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Downloads/{settings.baseFolder || 'Rusty Squirrel'}/</span>
              </button>
            </div>
          </div>
        </div>

        {/* Instagram Circular Story & Highlight Tray */}
        <div className="mt-6 pt-5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center gap-5 overflow-x-auto no-scrollbar pb-1">
          {/* Active Story Ring */}
          {activeStoryItem && (
            <button
              type="button"
              onClick={() => setPreviewItem(activeStoryItem)}
              className="group flex flex-col items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E1306C] rounded-xl"
            >
              <span className="w-16 h-16 rounded-full ig-story-ring p-[2.5px] transition-transform duration-200 group-hover:scale-105">
                <span className="block w-full h-full rounded-full p-[2px] bg-white dark:bg-[#14161E] overflow-hidden">
                  <img
                    src={activeStoryItem.thumbnailUrl}
                    alt="Story Aktif"
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                  />
                </span>
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[80px] truncate">
                Story Aktif
              </span>
            </button>
          )}

          {/* Highlight Rings */}
          {highlightCircles.map((hl) => {
            const isActiveHl = activeCategory === 'highlight' && highlightFilter === hl.name;
            return (
              <button
                key={hl.name}
                type="button"
                onClick={() => {
                  if (isActiveHl) {
                    setActiveCategory('all');
                    setHighlightFilter('all');
                  } else {
                    setActiveCategory('highlight');
                    setHighlightFilter(hl.name);
                  }
                }}
                className="group flex flex-col items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E1306C] rounded-xl"
              >
                <span
                  className={`w-16 h-16 rounded-full p-[2.5px] transition-transform duration-200 group-hover:scale-105 ${
                    isActiveHl
                      ? 'ig-story-ring'
                      : 'bg-slate-200/90 dark:bg-white/15'
                  }`}
                >
                  <span className="block w-full h-full rounded-full p-[2px] bg-white dark:bg-[#14161E] overflow-hidden">
                    <img
                      src={hl.coverUrl}
                      alt={`Highlight ${hl.name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full rounded-full object-cover"
                    />
                  </span>
                </span>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[92px] truncate">
                  {hl.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Instagram Tab Strip + Frosted Search */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/[0.08] dark:border-white/[0.1] pb-3">
        <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar pr-2">
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const count =
              tab.id === 'all'
                ? activeProfile.items.length
                : activeProfile.items.filter((i) => i.category === tab.id).length;
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveCategory(tab.id);
                  if (tab.id !== 'highlight') setHighlightFilter('all');
                }}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C] ${
                  active
                    ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                <span className="font-mono tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari caption atau highlight..."
            aria-label="Cari media Instagram"
            className="w-full h-9 pl-10 pr-4 rounded-full liquid-glass-control text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-[#E1306C]"
          />
        </div>
      </section>

      {/* Compact Liquid Glass Bulk Selection Bar */}
      <section
        data-testid="bulk-toolbar"
        className="liquid-glass rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <button
            type="button"
            onClick={selectAllVisible}
            className="font-medium text-slate-800 dark:text-slate-200 hover:text-[#E1306C] dark:hover:text-[#FF5C8D] transition-colors whitespace-nowrap"
          >
            Pilih Semua ({filteredItems.length})
          </button>

          <button
            type="button"
            onClick={selectHighlightsAndReels}
            className="font-medium text-slate-800 dark:text-slate-200 hover:text-[#E1306C] dark:hover:text-[#FF5C8D] transition-colors whitespace-nowrap"
          >
            Pilih Highlight & Reels
          </button>

          <button
            type="button"
            onClick={clearSelection}
            disabled={selectionStats.count === 0}
            className="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            Bersihkan
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4">
          <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <strong className="font-semibold text-slate-950 dark:text-white">
              {selectionStats.count} dipilih
            </strong>
            {selectionStats.count > 0 && (
              <span className="opacity-80">
                {' '}· {selectionStats.photos} foto · {selectionStats.videos} video · {formatBytes(selectionStats.totalBytes)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={selectionStats.count === 0 || isPackagingBulk}
            onClick={handleBulkAction}
            className="ig-primary-btn h-9 px-4 rounded-full disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isPackagingBulk ? 'Mengemas ZIP HD...' : `Unduh Terpilih (${selectionStats.count})`}
            </span>
          </button>
        </div>
      </section>

      {/* Instagram 4:5 Editorial Photo & Reels Grid */}
      {filteredItems.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-12 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Tidak ada media yang cocok
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Coba bersihkan kata kunci pencarian atau kembali ke tab Semua untuk melihat seluruh konten profil ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('all');
              setHighlightFilter('all');
              setSearchQuery('');
            }}
            className="h-9 px-4 rounded-full liquid-glass-control text-xs font-medium text-slate-900 dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.1] transition-colors"
          >
            Tampilkan Semua
          </button>
        </div>
      ) : (
        <div
          data-testid="media-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
        >
          {filteredItems.map((item) => {
            const best = selectHighestResolution(item.candidates);
            const isChecked = selectedIds.has(item.id);
            const targetPath = buildAutoSavePath(item, settings, best ?? undefined);

            return (
              <article
                key={item.id}
                className={`group relative aspect-[4/5] rounded-3xl overflow-hidden bg-slate-900 transition-all duration-200 ${
                  isChecked
                    ? 'ring-2 ring-[#E1306C] ring-offset-2 ring-offset-slate-100 dark:ring-offset-[#07080B]'
                    : 'border border-black/[0.08] dark:border-white/[0.1]'
                }`}
              >
                {/* Full-Bleed Photography */}
                {!brokenImages[item.id] ? (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.caption}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [item.id]: true }))}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white/60">
                    <span className="font-mono text-xs">{item.shortcode}</span>
                    <span className="text-xs mt-1">{CATEGORY_TEXT[item.category]}</span>
                  </div>
                )}

                {/* Measured Contrast Scrims */}
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 via-black/25 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/88 via-black/48 to-transparent pointer-events-none" />

                {/* Top Overlay: Liquid Glass Selective Check + Resolution */}
                <div className="absolute top-3.5 inset-x-3.5 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleItemSelection(item.id)}
                      aria-label={`Pilih ${item.shortcode} untuk unduh massal`}
                      className="sr-only"
                    />
                    <span
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-all backdrop-blur-xl ${
                        isChecked
                          ? 'bg-[#E1306C] text-white border border-white/40 shadow-md'
                          : 'bg-black/35 text-white/80 border border-white/45 hover:bg-black/55'
                      }`}
                    >
                      {isChecked && <Check className="w-4 h-4 stroke-[2.6]" />}
                    </span>
                  </label>

                  <div className="px-2.5 py-1 rounded-full bg-black/42 backdrop-blur-xl border border-white/15 text-[11px] font-mono tabular-nums text-white inline-flex items-center gap-1.5">
                    {item.format === 'video' && <Play className="w-3 h-3 fill-current" />}
                    <span>{best ? `${best.width}×${best.height}` : 'HD'}</span>
                  </div>
                </div>

                {/* Bottom Overlay: Editorial Caption + 1-Click Liquid Glass Actions */}
                <div className="absolute bottom-3.5 inset-x-3.5 space-y-3">
                  <div className="space-y-1">
                    <div className="text-[11px] text-white/80 flex items-center gap-1.5">
                      <span className="font-medium text-white">{CATEGORY_TEXT[item.category]}</span>
                      {item.highlightName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{item.highlightName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums shrink-0">
                        {best ? formatBytes(best.sizeBytes) : ''}
                      </span>
                    </div>

                    <p
                      title={`Downloads/${targetPath}`}
                      className="text-xs text-white/95 line-clamp-2 leading-snug"
                    >
                      {item.caption}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      aria-label={`Pratinjau ${item.shortcode}`}
                      className="flex-1 h-9 px-3 rounded-full bg-white/16 hover:bg-white/26 backdrop-blur-xl border border-white/25 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Pratinjau</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDownloadSingle(item, best ?? undefined)}
                      aria-label={`Unduh 1-klik HD ${item.shortcode}`}
                      className="flex-1 h-9 px-3 rounded-full bg-white hover:bg-white/90 text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shadow-sm"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh HD</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Local Session Download Activity Strip */}
      <section className="liquid-glass rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Riwayat Unduhan Lokal
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Diproses langsung di perangkat Anda tanpa server luar.
            </p>
          </div>
          {downloadLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bersihkan</span>
            </button>
          )}
        </div>

        {downloadLogs.length === 0 ? (
          <div className="px-5 py-5 text-xs text-slate-500 dark:text-slate-400">
            Klik <strong className="font-medium text-slate-800 dark:text-slate-200">Unduh HD</strong> di kartu foto/video mana saja atau pilih beberapa item untuk unduh massal berformat ZIP.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5">Waktu</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4">Ringkasan</th>
                  <th className="py-2.5 px-4">Folder Otomatis</th>
                  <th className="py-2.5 px-5 text-right">Ukuran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-xs">
                {downloadLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                    <td className="py-2.5 px-5 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {log.mode}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {log.summary}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 max-w-xs truncate">
                      {log.targetPath}
                    </td>
                    <td className="py-2.5 px-5 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.totalSizeLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PreviewModal
        item={previewItem}
        settings={settings}
        isSelected={previewItem ? selectedIds.has(previewItem.id) : false}
        onClose={() => setPreviewItem(null)}
        onToggleSelect={toggleItemSelection}
        onDownloadSingle={(item, candidate) => {
          onDownloadSingle(item, candidate);
          setPreviewItem(null);
        }}
      />
    </div>
  );
}
