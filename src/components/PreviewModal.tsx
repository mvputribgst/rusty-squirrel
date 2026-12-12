import { useEffect, useState } from 'react';
import { Check, Download, Folder, Lock, Play, X } from 'lucide-react';
import {
  buildAutoSavePath,
  formatBytes,
  selectHighestResolution,
  type FolderSettings,
  type InstagramMediaItem,
  type MediaCandidate,
} from '../utils/rustEngine';

interface PreviewModalProps {
  item: InstagramMediaItem | null;
  settings: FolderSettings;
  isSelected: boolean;
  onClose: () => void;
  onToggleSelect: (id: string) => void;
  onDownloadSingle: (item: InstagramMediaItem, candidate: MediaCandidate) => void;
}

const CATEGORY_LABEL: Record<InstagramMediaItem['category'], string> = {
  post: 'Postingan',
  story: 'Story',
  highlight: 'Highlight',
  reel: 'Reels',
  saved: 'Tersimpan',
};

export function PreviewModal({
  item,
  settings,
  isSelected,
  onClose,
  onToggleSelect,
  onDownloadSingle,
}: PreviewModalProps) {
  const bestCandidate = item ? selectHighestResolution(item.candidates) : null;
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (item && bestCandidate) {
      setSelectedCandidateId(bestCandidate.id);
      setImgError(false);
    }
  }, [item, bestCandidate]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const activeCandidate =
    item.candidates.find((c) => c.id === selectedCandidateId) ??
    bestCandidate ??
    item.candidates[0];

  const resolvedPath = buildAutoSavePath(item, settings, activeCandidate);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-xl"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[960px] max-h-[90vh] overflow-hidden rounded-3xl liquid-glass-strong flex flex-col lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Edge-to-Edge Instagram Media Stage */}
        <div className="relative flex-1 bg-black flex items-center justify-center min-h-[280px] max-h-[48vh] lg:max-h-none overflow-hidden">
          {!imgError ? (
            <img
              src={activeCandidate.url}
              alt={item.caption}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-contain max-h-[48vh] lg:max-h-[84vh]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center text-white/60">
              <span className="font-mono text-xs">{item.shortcode}</span>
              <span className="text-sm">Pratinjau media HD siap diunduh</span>
            </div>
          )}

          {item.format === 'video' && (
            <div className="absolute bottom-4 left-4 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/15 text-white text-xs font-mono tabular-nums inline-flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                Reels {item.durationSeconds ? `0:${String(item.durationSeconds).padStart(2, '0')}` : 'HD'}
              </span>
            </div>
          )}
        </div>

        {/* Right: Instagram-Style Liquid Glass Inspector */}
        <div className="w-full lg:w-[372px] shrink-0 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-black/8 dark:border-white/10 p-5 sm:p-6 overflow-y-auto">
          <div className="space-y-5">
            {/* Author Header */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-black/8 dark:border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full ig-story-ring p-[2px] shrink-0">
                  <img
                    src={item.thumbnailUrl}
                    alt={item.username}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover border-2 border-white dark:border-[#12141B]"
                  />
                </div>
                <div className="min-w-0">
                  <h2
                    id="preview-modal-title"
                    className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate"
                  >
                    @{item.username}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {CATEGORY_LABEL[item.category]}
                    {item.highlightName ? ` · ${item.highlightName}` : ''} · {item.takenAt}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pratinjau"
                className="w-8 h-8 rounded-full liquid-glass-control inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {item.caption}
            </p>

            {item.profileType === 'private' && (
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-xs text-slate-600 dark:text-slate-300">
                <Lock className="w-4 h-4 text-[#E1306C] shrink-0 mt-0.5" />
                <span>
                  Diambil lokal dari sesi profil privat Anda yang sedang login. Tidak ada data dikirim keluar.
                </span>
              </div>
            )}

            {/* Resolution Candidate Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Kualitas Unduhan (Otomatis Tertinggi oleh Rust)
              </span>
              <div className="space-y-2">
                {item.candidates.map((candidate) => {
                  const chosen = candidate.id === activeCandidate.id;
                  const isHighest = bestCandidate?.id === candidate.id;
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => setSelectedCandidateId(candidate.id)}
                      className={`w-full text-left p-3 rounded-2xl border transition-all ${
                        chosen
                          ? 'border-[#E1306C] bg-[#E1306C]/[0.07] dark:bg-[#E1306C]/[0.14]'
                          : 'border-black/[0.07] dark:border-white/[0.09] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="truncate">{candidate.label}</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                          {candidate.width}×{candidate.height}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                        <span className="whitespace-nowrap truncate">
                          {candidate.codec}
                          {candidate.bitrateKbps ? ` · ${candidate.bitrateKbps} kbps` : ''}
                        </span>
                        <span className="whitespace-nowrap shrink-0">
                          {formatBytes(candidate.sizeBytes)}
                          {isHighest && !candidate.label.toLowerCase().includes('tertinggi') ? ' · HD' : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-save Path */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Folder className="w-3.5 h-3.5" />
                <span>Simpan otomatis ke</span>
              </div>
              <div className="p-3 rounded-2xl bg-black/[0.03] dark:bg-black/30 border border-black/[0.06] dark:border-white/[0.08] font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
                Downloads/{resolvedPath}
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="pt-5 mt-5 border-t border-black/8 dark:border-white/10 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onDownloadSingle(item, activeCandidate)}
              className="ig-primary-btn w-full h-11 px-4 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Unduh 1-Klik ({activeCandidate.width}×{activeCandidate.height})</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSelect(item.id)}
              className="w-full h-10 px-4 rounded-full liquid-glass-control text-slate-800 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.11] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Check className={`w-4 h-4 ${isSelected ? 'text-[#E1306C]' : 'opacity-40'}`} />
              <span>{isSelected ? 'Dipilih untuk Unduh Massal' : 'Tambahkan ke Pilihan Massal'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
