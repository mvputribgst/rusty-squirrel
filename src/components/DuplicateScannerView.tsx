import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film,
  FolderSearch,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  deleteScannedFilesFromDisk,
  revokeSummaryPreviewUrls,
  runSimulatedVerificationScan,
  sanitizeDeletionSelection,
  scanDirectoryHandleForDuplicates,
  scanFileListReadOnlyForDuplicates,
  type DuplicateScanSummary,
  type ExactDuplicateGroup,
  type ResolutionDuplicateGroup,
  type ScanProgressInfo,
  type ScannedMediaFile,
} from '../utils/duplicateScanner';
import { formatBytes, type AppLanguage } from '../utils/rustEngine';

interface DuplicateScannerViewProps {
  language: AppLanguage;
  baseFolder: string;
}

type ResultTab = 'exact' | 'resolution';

export function DuplicateScannerView({ language, baseFolder }: DuplicateScannerViewProps) {
  const isEn = language === 'en';
  const [summary, setSummary] = useState<DuplicateScanSummary | null>(null);
  const [activeResultTab, setActiveResultTab] = useState<ResultTab>('exact');
  const [selectedForDeletion, setSelectedForDeletion] = useState<Set<string>>(new Set());
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgressInfo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lastDeleteMessage, setLastDeleteMessage] = useState<string | null>(null);

  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const summaryRef = useRef<DuplicateScanSummary | null>(null);

  useEffect(() => {
    summaryRef.current = summary;
  }, [summary]);

  useEffect(() => {
    return () => {
      revokeSummaryPreviewUrls(summaryRef.current);
    };
  }, []);

  const hasDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
  const isBrave =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as { brave?: unknown }).brave);

  const allGroups = useMemo(() => {
    if (!summary) return [];
    return [...summary.exactGroups, ...summary.resolutionGroups];
  }, [summary]);

  const fileLookup = useMemo(() => {
    const map = new Map<string, ScannedMediaFile>();
    for (const grp of allGroups) {
      for (const f of grp.files) {
        map.set(f.id, f);
      }
    }
    return map;
  }, [allGroups]);

  const selectedStats = useMemo(() => {
    let count = 0;
    let totalBytes = 0;
    for (const id of selectedForDeletion) {
      const f = fileLookup.get(id);
      if (f) {
        count++;
        totalBytes += f.sizeBytes;
      }
    }
    return { count, totalBytes };
  }, [selectedForDeletion, fileLookup]);

  const replaceSummary = (next: DuplicateScanSummary) => {
    revokeSummaryPreviewUrls(summaryRef.current);
    setSummary(next);
    setSelectedForDeletion(new Set());
    setConfirmingDelete(false);
    setLastDeleteMessage(null);
    if (next.exactGroups.length > 0) {
      setActiveResultTab('exact');
    } else if (next.resolutionGroups.length > 0) {
      setActiveResultTab('resolution');
    } else {
      setActiveResultTab('exact');
    }
  };

  const handlePickMainFolder = async () => {
    setErrorMessage(null);
    setLastDeleteMessage(null);

    if (!hasDirectoryPicker) {
      if (fallbackInputRef.current) {
        fallbackInputRef.current.value = '';
        fallbackInputRef.current.click();
      } else {
        setErrorMessage(
          isEn
            ? 'Your browser does not support File System Access API (showDirectoryPicker).'
            : 'Browser Anda belum mengaktifkan File System Access API (showDirectoryPicker).'
        );
      }
      return;
    }

    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
        }
      ).showDirectoryPicker;
      const dirHandle = await picker({ mode: 'readwrite' });

      setScanning(true);
      setProgress({ phase: 'listing', processed: 0, total: 0 });
      const result = await scanDirectoryHandleForDuplicates(dirHandle, (p) => setProgress(p));
      replaceSummary(result);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') {
        // User cancelled directory picker cleanly
      } else if (name === 'SecurityError') {
        setErrorMessage(
          isEn
            ? `Browser blocked selecting a protected root folder (like Downloads root). Please pick your dedicated subfolder instead (e.g. Downloads/${baseFolder}).`
            : `Browser memblokir folder sistem utama (seperti root Downloads). Pilih subfolder khusus di dalamnya, misalnya Downloads/${baseFolder}.`
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : isEn
            ? 'Failed to scan the selected folder.'
            : 'Gagal memindai folder yang dipilih.'
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handleFallbackReadOnlyFolder = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);
    setLastDeleteMessage(null);
    setScanning(true);
    try {
      const result = await scanFileListReadOnlyForDuplicates(fileList, (p) => setProgress(p));
      replaceSummary(result);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleRunSimulation = async () => {
    setErrorMessage(null);
    setLastDeleteMessage(null);
    setScanning(true);
    setProgress({ phase: 'listing', processed: 0, total: 6 });
    try {
      const result = await runSimulatedVerificationScan((p) => setProgress(p));
      replaceSummary(result);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const toggleFileSelection = (
    fileId: string,
    group: ExactDuplicateGroup | ResolutionDuplicateGroup
  ) => {
    setConfirmingDelete(false);
    setSelectedForDeletion((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) {
        next.delete(fileId);
      } else {
        // Safety guard: never allow selecting every copy in a group
        const remainingKept = group.files.filter((f) => f.id !== fileId && !next.has(f.id));
        if (remainingKept.length === 0) {
          return prev;
        }
        next.add(fileId);
      }
      return sanitizeDeletionSelection(next, allGroups);
    });
  };

  const handleSetKeepFile = (groupId: string, newKeepId: string, kind: ResultTab) => {
    if (!summary) return;
    setConfirmingDelete(false);

    setSummary((prev) => {
      if (!prev) return prev;
      if (kind === 'exact') {
        return {
          ...prev,
          exactGroups: prev.exactGroups.map((g) =>
            g.id === groupId ? { ...g, keepFileId: newKeepId } : g
          ),
        };
      }
      return {
        ...prev,
        resolutionGroups: prev.resolutionGroups.map((g) =>
          g.id === groupId ? { ...g, keepFileId: newKeepId } : g
        ),
      };
    });

    setSelectedForDeletion((prev) => {
      const next = new Set(prev);
      next.delete(newKeepId);
      return next;
    });
  };

  const handleSelectRecommendedForActiveTab = () => {
    if (!summary) return;
    setConfirmingDelete(false);
    const targetGroups =
      activeResultTab === 'exact' ? summary.exactGroups : summary.resolutionGroups;
    setSelectedForDeletion((prev) => {
      const next = new Set(prev);
      for (const grp of targetGroups) {
        for (const f of grp.files) {
          if (f.id === grp.keepFileId) {
            next.delete(f.id);
          } else {
            next.add(f.id);
          }
        }
      }
      return sanitizeDeletionSelection(next, allGroups);
    });
  };

  const handleClearSelection = () => {
    setSelectedForDeletion(new Set());
    setConfirmingDelete(false);
  };

  const handleConfirmDeleteSelected = async () => {
    if (!summary || selectedStats.count === 0) return;
    if (!summary.canDeleteDirectly) return;

    setDeleting(true);
    setErrorMessage(null);

    try {
      const targets = Array.from(selectedForDeletion)
        .map((id) => fileLookup.get(id))
        .filter((f): f is ScannedMediaFile => Boolean(f));

      const { deletedIds, failed } = await deleteScannedFilesFromDisk(targets);
      const deletedSet = new Set(deletedIds);

      const freedBytes = targets
        .filter((t) => deletedSet.has(t.id))
        .reduce((acc, t) => acc + t.sizeBytes, 0);

      setSummary((prev) => {
        if (!prev) return prev;
        const nextExact = prev.exactGroups
          .map((g) => {
            const remaining = g.files.filter((f) => !deletedSet.has(f.id));
            if (remaining.length < 2) return null;
            const keepFileId = remaining.some((f) => f.id === g.keepFileId)
              ? g.keepFileId
              : remaining[0].id;
            return {
              ...g,
              keepFileId,
              files: remaining,
              reclaimableBytes: g.sizeBytes * (remaining.length - 1),
            };
          })
          .filter((g): g is ExactDuplicateGroup => g !== null);

        const nextResolution = prev.resolutionGroups
          .map((g) => {
            const remaining = g.files.filter((f) => !deletedSet.has(f.id));
            if (remaining.length < 2) return null;
            const keepFileId = remaining.some((f) => f.id === g.keepFileId)
              ? g.keepFileId
              : remaining[0].id;
            const reclaimableBytes = remaining
              .filter((f) => f.id !== keepFileId)
              .reduce((acc, f) => acc + f.sizeBytes, 0);
            return {
              ...g,
              keepFileId,
              files: remaining,
              reclaimableBytes,
            };
          })
          .filter((g): g is ResolutionDuplicateGroup => g !== null);

        return {
          ...prev,
          totalFilesScanned: Math.max(0, prev.totalFilesScanned - deletedSet.size),
          exactGroups: nextExact,
          resolutionGroups: nextResolution,
          exactDuplicateFilesCount: nextExact.reduce((s, g) => s + (g.files.length - 1), 0),
          resolutionDuplicateFilesCount: nextResolution.reduce(
            (s, g) => s + (g.files.length - 1),
            0
          ),
          exactReclaimableBytes: nextExact.reduce((s, g) => s + g.reclaimableBytes, 0),
          resolutionReclaimableBytes: nextResolution.reduce((s, g) => s + g.reclaimableBytes, 0),
        };
      });

      setSelectedForDeletion((prev) => {
        const next = new Set(prev);
        for (const id of deletedIds) next.delete(id);
        return next;
      });
      setConfirmingDelete(false);

      if (failed.length > 0) {
        setErrorMessage(
          isEn
            ? `Deleted ${deletedIds.length} file(s), but ${failed.length} failed (${failed[0].relativePath}: ${failed[0].error}).`
            : `Berhasil menghapus ${deletedIds.length} file, namun ${failed.length} gagal (${failed[0].relativePath}: ${failed[0].error}).`
        );
      } else {
        setLastDeleteMessage(
          isEn
            ? summary.isSimulation
              ? `Simulation: removed ${deletedIds.length} verified duplicate file(s) (${formatBytes(freedBytes)} freed).`
              : `Deleted ${deletedIds.length} verified duplicate file(s) from "${summary.folderName}" (${formatBytes(freedBytes)} freed).`
            : summary.isSimulation
            ? `Simulasi: ${deletedIds.length} file duplikat terverifikasi dihapus (${formatBytes(freedBytes)} dibebaskan).`
            : `Berhasil menghapus ${deletedIds.length} file duplikat terverifikasi dari folder "${summary.folderName}" (${formatBytes(freedBytes)} dibebaskan).`
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  const progressLabel = useMemo(() => {
    if (!progress) return '';
    if (progress.phase === 'listing') {
      return isEn
        ? `Reading media files inside folder (${progress.processed} found)...`
        : `Membaca file media di dalam folder (${progress.processed} ditemukan)...`;
    }
    if (progress.phase === 'hashing' || progress.phase === 'verifying_bytes') {
      return isEn
        ? `Verifying SHA-256 & byte-for-byte identity (${progress.processed}/${progress.total})...`
        : `Memverifikasi SHA-256 & kecocokan byte-per-byte (${progress.processed}/${progress.total})...`;
    }
    if (progress.phase === 'visual_fingerprinting') {
      return isEn
        ? `Extracting visual dHash & 32×32 RGB pixel fingerprints (${progress.processed}/${progress.total})...`
        : `Menganalisis sidik visual dHash & piksel RGB 32×32 (${progress.processed}/${progress.total})...`;
    }
    if (progress.phase === 'matching') {
      return isEn
        ? 'Comparing visual pairs to separate resolution variants...'
        : 'Membandingkan pasangan visual untuk memisahkan beda resolusi...';
    }
    return '';
  }, [progress, isEn]);

  const progressPct = useMemo(() => {
    if (!progress || progress.total <= 0) return 15;
    return Math.min(100, Math.max(8, Math.round((progress.processed / progress.total) * 100)));
  }, [progress]);

  return (
    <div className="space-y-8 pb-16">
      {/* Header & Primary Action Row */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
            {isEn
              ? 'Verified Local Duplicate Scanner'
              : 'Deteksi & Hapus Duplikat Terverifikasi'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isEn
              ? `Scan your downloaded folder (e.g. Downloads/${baseFolder}) 100% locally in your browser. Files are never flagged by filename or size alone—every exact match is verified with SHA-256 + byte-for-byte comparison, while resolution variants are verified visually and listed separately.`
              : `Pindai folder unduhan utama Anda (mis. Downloads/${baseFolder}) secara 100% lokal di browser. File tidak pernah dianggap duplikat hanya dari nama atau ukuran—duplikat identik diverifikasi lewat SHA-256 + byte-per-byte, sedangkan duplikat beda resolusi diverifikasi secara visual dan didaftarkan terpisah.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handlePickMainFolder}
            disabled={scanning || deleting}
            className="ig-primary-btn h-11 px-5 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C] disabled:opacity-50"
          >
            <FolderSearch className="w-4 h-4 shrink-0" />
            <span>
              {hasDirectoryPicker
                ? isEn
                  ? 'Pick Main Folder & Scan'
                  : 'Pilih Folder Utama & Pindai'
                : isEn
                ? 'Select Folder (Read-Only Scan)'
                : 'Pilih Folder (Pindai Saja)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRunSimulation}
            disabled={scanning || deleting}
            className="h-11 px-4 rounded-full liquid-glass-control text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C] disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-[#E1306C]" />
            <span>{isEn ? 'Try Verification Sample' : 'Coba Simulasi Verifikasi'}</span>
          </button>

          <input
            ref={fallbackInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={handleFallbackReadOnlyFolder}
          />
        </div>
      </section>

      {/* Brave / Browser Notice when showDirectoryPicker is disabled */}
      {!hasDirectoryPicker && (
        <div
          role="note"
          className="liquid-glass rounded-2xl p-4 text-xs sm:text-sm text-amber-800 dark:text-amber-200 leading-relaxed"
        >
          {isBrave ? (
            isEn ? (
              <>
                <strong className="font-semibold">Brave note:</strong> Direct folder deletion
                requires the File System Access API (<code className="font-mono">showDirectoryPicker</code>), which Brave disables by default. Open{' '}
                <code className="font-mono">brave://flags/#file-system-access-api</code>, set to{' '}
                <strong>Enabled</strong>, and relaunch Brave—or scan now in read-only mode to
                inspect verified duplicate paths.
              </>
            ) : (
              <>
                <strong className="font-semibold">Catatan Brave:</strong> Penghapusan file langsung
                membutuhkan File System Access API (<code className="font-mono">showDirectoryPicker</code>) yang nonaktif secara bawaan di Brave. Buka{' '}
                <code className="font-mono">brave://flags/#file-system-access-api</code>, ubah ke{' '}
                <strong>Enabled</strong>, lalu <strong>Relaunch</strong>—atau pindai sekarang dalam
                mode baca-saja untuk melihat daftar file duplikat terverifikasi.
              </>
            )
          ) : isEn ? (
            'Your browser does not expose showDirectoryPicker for direct file deletion. You can still scan folders in read-only mode to inspect verified duplicates.'
          ) : (
            'Browser ini tidak menyediakan showDirectoryPicker untuk hapus file langsung. Anda tetap bisa memindai folder dalam mode baca-saja untuk melihat daftar duplikat terverifikasi.'
          )}
        </div>
      )}

      {/* Live Scan Progress */}
      {scanning && (
        <section
          aria-live="polite"
          className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-3"
        >
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="font-medium text-slate-900 dark:text-white">{progressLabel}</span>
            <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              {progressPct}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#E1306C] via-[#C13584] to-[#F56040] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {progress?.currentPath && (
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
              {progress.currentPath}
            </p>
          )}
        </section>
      )}

      {/* Error / Post-Delete Feedback */}
      {errorMessage && (
        <div
          role="alert"
          className="liquid-glass rounded-2xl p-4 text-sm text-rose-700 dark:text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {lastDeleteMessage && (
        <div
          role="status"
          data-testid="duplicate-delete-status"
          className="liquid-glass rounded-2xl p-4 flex items-center gap-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{lastDeleteMessage}</span>
        </div>
      )}

      {/* Empty State: Explain the 2-Tier Verification Pipeline clearly */}
      {!summary && !scanning && (
        <section className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              {isEn
                ? 'How every duplicate is verified before listing'
                : 'Bagaimana setiap duplikat diverifikasi sebelum ditampilkan'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isEn
                ? 'No file is ever deleted automatically. You inspect the verification proof and choose exactly which copies to remove.'
                : 'Tidak ada file yang dihapus otomatis. Anda dapat meninjau bukti verifikasi dan memilih sendiri salinan mana yang ingin dihapus.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {isEn
                    ? '01. Identical Duplicates (SHA-256 + Byte-for-Byte)'
                    : '01. Duplikat Identik (SHA-256 + Byte-per-Byte)'}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isEn
                  ? 'Matching file size is only used to narrow candidates. Each candidate is hashed with full-file SHA-256 and then verified directly byte-for-byte against the anchor copy before being listed.'
                  : 'Ukuran file yang sama hanya dipakai untuk menyaring kandidat awal. Setiap kandidat dihitung hash SHA-256 penuh lalu dicocokkan langsung byte-per-byte terhadap file utama sebelum dinyatakan duplikat identik.'}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
                <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {isEn
                    ? '02. Different-Resolution Duplicates (Listed Separately)'
                    : '02. Duplikat Beda Resolusi (Didaftarkan Terpisah)'}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isEn
                  ? 'Non-identical photos and videos are checked by aspect ratio, 64-bit dHash & aHash, and 32×32 RGB pixel color correlation (3 frames for video). Highest HD resolution is ranked first and preserved.'
                  : 'Foto dan video yang tidak identik secara byte diperiksa lewat rasio aspek, dHash & aHash 64-bit, serta korelasi warna piksel RGB 32×32 (3 frame untuk video). Resolusi HD tertinggi otomatis ditandai untuk dipertahankan.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Populated Results State */}
      {summary && !scanning && (
        <div className="space-y-6">
          {/* Compact Quantitative Summary Strip (Tabular Numerals, No Pill Sandwiches) */}
          <section
            data-testid="duplicate-summary-strip"
            className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                  <span>{isEn ? 'Scanned folder' : 'Folder dipindai'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {summary.folderName}
                  </span>
                  {summary.isSimulation && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#E1306C] font-medium">
                        {isEn ? 'In-browser sample' : 'Sampel simulasi lokal'}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{summary.durationMs} ms</span>
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  {summary.exactGroups.length === 0 && summary.resolutionGroups.length === 0
                    ? isEn
                      ? 'No verified duplicates found in this folder'
                      : 'Tidak ada duplikat terverifikasi ditemukan di folder ini'
                    : isEn
                    ? `Found ${summary.exactDuplicateFilesCount} exact duplicate(s) & ${summary.resolutionDuplicateFilesCount} resolution-variant copy(ies)`
                    : `Ditemukan ${summary.exactDuplicateFilesCount} duplikat identik & ${summary.resolutionDuplicateFilesCount} salinan beda resolusi`}
                </h2>
              </div>

              {!summary.canDeleteDirectly && (
                <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                  {isEn
                    ? 'Read-only mode (enable File System Access API to delete directly)'
                    : 'Mode baca-saja (aktifkan File System Access API untuk hapus langsung)'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Media Scanned' : 'Media Dipindai'}
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-slate-950 dark:text-white mt-0.5">
                  {summary.totalFilesScanned}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {summary.totalPhotos} {isEn ? 'photos' : 'foto'} · {summary.totalVideos}{' '}
                  {isEn ? 'videos' : 'video'}
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Verified Exact Duplicates' : 'Duplikat Identik (Byte)'}
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {summary.exactDuplicateFilesCount}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {summary.exactGroups.length} {isEn ? 'group(s)' : 'grup'} ·{' '}
                  {formatBytes(summary.exactReclaimableBytes)}
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Different Resolution (Separate)' : 'Beda Resolusi (Terpisah)'}
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                  {summary.resolutionDuplicateFilesCount}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {summary.resolutionGroups.length} {isEn ? 'group(s)' : 'grup'} ·{' '}
                  {formatBytes(summary.resolutionReclaimableBytes)}
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Selected for Removal' : 'Dipilih untuk Dihapus'}
                </div>
                <div className="font-mono text-xl font-bold tabular-nums text-[#E1306C] mt-0.5">
                  {selectedStats.count}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {formatBytes(selectedStats.totalBytes)} {isEn ? 'reclaimable' : 'bisa dihemat'}
                </div>
              </div>
            </div>
          </section>

          {/* Segmented Tabs (Strictly Separating Exact vs Different-Resolution) + Action Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label={isEn ? 'Duplicate categories' : 'Kategori duplikat'}
              className="inline-flex items-center gap-1 p-1 rounded-2xl liquid-glass-control self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeResultTab === 'exact'}
                onClick={() => setActiveResultTab('exact')}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeResultTab === 'exact'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {isEn
                  ? `Exact Byte-for-Byte (${summary.exactGroups.length})`
                  : `Duplikat Identik (${summary.exactGroups.length})`}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeResultTab === 'resolution'}
                onClick={() => setActiveResultTab('resolution')}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeResultTab === 'resolution'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {isEn
                  ? `Different Resolution (${summary.resolutionGroups.length})`
                  : `Beda Resolusi (${summary.resolutionGroups.length})`}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {((activeResultTab === 'exact' && summary.exactGroups.length > 0) ||
                (activeResultTab === 'resolution' && summary.resolutionGroups.length > 0)) && (
                <button
                  type="button"
                  onClick={handleSelectRecommendedForActiveTab}
                  className="h-9 px-3.5 rounded-full liquid-glass-control text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
                >
                  {activeResultTab === 'exact'
                    ? isEn
                      ? 'Select All Redundant Copies'
                      : 'Pilih Semua Salinan Duplikat'
                    : isEn
                    ? 'Select All Lower-Res Copies'
                    : 'Pilih Semua Resolusi Lebih Rendah'}
                </button>
              )}

              {selectedStats.count > 0 && (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="h-9 px-3.5 rounded-full text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  {isEn ? 'Clear Selection' : 'Batal Pilih'}
                </button>
              )}

              {selectedStats.count > 0 && summary.canDeleteDirectly && !confirmingDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="h-9 px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? `Delete Selected (${selectedStats.count})`
                      : `Hapus Terpilih (${selectedStats.count})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Explicit Inline Confirmation Bar before any file is permanently removed */}
          {confirmingDelete && selectedStats.count > 0 && (
            <div
              role="alertdialog"
              aria-label={isEn ? 'Confirm file deletion' : 'Konfirmasi penghapusan file'}
              className="liquid-glass rounded-2xl p-4 sm:p-5 border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                  {summary.isSimulation
                    ? isEn
                      ? `Remove ${selectedStats.count} file(s) from this sample session (${formatBytes(selectedStats.totalBytes)})?`
                      : `Hapus ${selectedStats.count} file dari sesi simulasi ini (${formatBytes(selectedStats.totalBytes)})?`
                    : isEn
                    ? `Permanently delete ${selectedStats.count} verified duplicate file(s) (${formatBytes(selectedStats.totalBytes)}) from disk?`
                    : `Hapus permanen ${selectedStats.count} file duplikat terverifikasi (${formatBytes(selectedStats.totalBytes)}) dari komputer?`}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isEn
                    ? 'At least 1 original/highest-resolution file in every group is protected and will remain untouched.'
                    : 'Minimal 1 file utama/resolusi tertinggi di setiap grup tetap dilindungi dan tidak akan dihapus.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={deleting}
                  className="h-9 px-4 rounded-full liquid-glass-control text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteSelected}
                  disabled={deleting}
                  className="h-9 px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {deleting
                      ? isEn
                        ? 'Deleting...'
                        : 'Menghapus...'
                      : isEn
                      ? 'Confirm Delete'
                      : 'Ya, Hapus Permanen'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: VERIFIED EXACT DUPLICATES */}
          {activeResultTab === 'exact' && (
            <div className="space-y-4">
              {summary.exactGroups.length === 0 ? (
                <div className="liquid-glass rounded-3xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isEn
                      ? 'No byte-for-byte identical duplicates found.'
                      : 'Tidak ada duplikat identik (byte-per-byte) ditemukan.'}
                  </p>
                  {summary.resolutionGroups.length > 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isEn
                        ? `Check the "Different Resolution (${summary.resolutionGroups.length})" tab for visually verified resolution variants.`
                        : `Buka tab "Beda Resolusi (${summary.resolutionGroups.length})" untuk meninjau duplikat berbeda resolusi.`}
                    </p>
                  )}
                </div>
              ) : (
                summary.exactGroups.map((group, idx) => (
                  <article
                    key={group.id}
                    className="liquid-glass rounded-3xl overflow-hidden"
                  >
                    <header className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white flex flex-wrap items-center gap-2">
                        <span>
                          {isEn ? `Exact Group #${idx + 1}` : `Grup Identik #${idx + 1}`}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          {isEn
                            ? 'Verified SHA-256 + Byte-for-Byte 100%'
                            : 'Terverifikasi SHA-256 + Byte-per-Byte 100%'}
                        </span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        SHA-256 {group.sha256.slice(0, 12)}… · {formatBytes(group.sizeBytes)} ×{' '}
                        {group.files.length}
                      </div>
                    </header>

                    <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                      {group.files.map((file) => {
                        const isKeep = file.id === group.keepFileId;
                        const isSelected = selectedForDeletion.has(file.id);
                        return (
                          <div
                            key={file.id}
                            className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5 transition-colors ${
                              isSelected ? 'bg-rose-500/[0.06] dark:bg-rose-500/[0.09]' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                disabled={isKeep || !summary.canDeleteDirectly}
                                onChange={() => toggleFileSelection(file.id, group)}
                                aria-label={
                                  isEn
                                    ? `Select ${file.relativePath} for deletion`
                                    : `Pilih ${file.relativePath} untuk dihapus`
                                }
                                className="w-4 h-4 rounded accent-[#E1306C] shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                              />

                              {file.previewUrl ? (
                                <img
                                  src={file.previewUrl}
                                  alt={file.name}
                                  className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl shrink-0 bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                                  {file.kind === 'video' ? (
                                    <Film className="w-5 h-5" />
                                  ) : (
                                    <ImageIcon className="w-5 h-5" />
                                  )}
                                </div>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="font-mono text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 truncate">
                                  {file.relativePath}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5 tabular-nums">
                                  <span>{formatBytes(file.sizeBytes)}</span>
                                  {file.width && file.height && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono">
                                        {file.width}×{file.height}
                                      </span>
                                    </>
                                  )}
                                  {typeof file.durationSec === 'number' && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono">{file.durationSec}s</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={
                                      isKeep
                                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                        : isSelected
                                        ? 'text-rose-600 dark:text-rose-400 font-medium'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {isKeep
                                      ? isEn
                                        ? 'Kept (Primary copy)'
                                        : 'Dipertahankan (Salinan utama)'
                                      : isSelected
                                      ? isEn
                                        ? 'Marked for deletion'
                                        : 'Ditandai untuk dihapus'
                                      : isEn
                                      ? 'Duplicate copy'
                                      : 'Salinan duplikat'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {!isKeep && (
                              <button
                                type="button"
                                onClick={() => handleSetKeepFile(group.id, file.id, 'exact')}
                                className="self-end sm:self-center text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white underline-offset-2 hover:underline whitespace-nowrap shrink-0"
                              >
                                {isEn ? 'Keep this instead' : 'Pertahankan ini'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {/* TAB 2: SEPARATE RESOLUTION-VARIANT DUPLICATES */}
          {activeResultTab === 'resolution' && (
            <div className="space-y-4">
              {summary.resolutionGroups.length === 0 ? (
                <div className="liquid-glass rounded-3xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isEn
                      ? 'No different-resolution visual duplicates found.'
                      : 'Tidak ada duplikat beda resolusi ditemukan.'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn
                      ? 'Every unique photo and video in this folder has a single resolution copy.'
                      : 'Setiap foto dan video unik di folder ini hanya memiliki satu versi resolusi.'}
                  </p>
                </div>
              ) : (
                summary.resolutionGroups.map((group, idx) => {
                  const highestArea =
                    (group.files[0]?.width || 0) * (group.files[0]?.height || 0);
                  return (
                    <article
                      key={group.id}
                      className="liquid-glass rounded-3xl overflow-hidden"
                    >
                      <header className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white flex flex-wrap items-center gap-2">
                          <span>
                            {isEn
                              ? `Resolution Group #${idx + 1}`
                              : `Grup Beda Resolusi #${idx + 1}`}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            {group.hasDifferentResolutions
                              ? isEn
                                ? `Different Resolution · Best ${group.highestResolutionLabel}`
                                : `Beda Resolusi · Tertinggi ${group.highestResolutionLabel}`
                              : isEn
                              ? `Same Resolution, Different Compression (${group.highestResolutionLabel})`
                              : `Resolusi Sama, Beda Kompresi (${group.highestResolutionLabel})`}
                          </span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {isEn ? 'Visual match' : 'Cocok visual'} {group.matchSimilarityPct}% ·
                          dHash {group.maxHammingDist}/64 · r={group.minCorrelation}
                        </div>
                      </header>

                      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                        {group.files.map((file) => {
                          const isKeep = file.id === group.keepFileId;
                          const isSelected = selectedForDeletion.has(file.id);
                          const area = (file.width || 0) * (file.height || 0);
                          const isHighestRes = area > 0 && area === highestArea;

                          return (
                            <div
                              key={file.id}
                              className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5 transition-colors ${
                                isSelected ? 'bg-rose-500/[0.06] dark:bg-rose-500/[0.09]' : ''
                              }`}
                            >
                              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  disabled={isKeep || !summary.canDeleteDirectly}
                                  onChange={() => toggleFileSelection(file.id, group)}
                                  aria-label={
                                    isEn
                                      ? `Select ${file.relativePath} for deletion`
                                      : `Pilih ${file.relativePath} untuk dihapus`
                                  }
                                  className="w-4 h-4 rounded accent-[#E1306C] shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                />

                                {file.previewUrl ? (
                                  <img
                                    src={file.previewUrl}
                                    alt={file.name}
                                    className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-xl shrink-0 bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                                    {file.kind === 'video' ? (
                                      <Film className="w-5 h-5" />
                                    ) : (
                                      <ImageIcon className="w-5 h-5" />
                                    )}
                                  </div>
                                )}

                                <div className="min-w-0 flex-1">
                                  <div className="font-mono text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 truncate">
                                    {file.relativePath}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5 tabular-nums">
                                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                      {file.width}×{file.height}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{formatBytes(file.sizeBytes)}</span>
                                    {typeof file.durationSec === 'number' && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono">{file.durationSec}s</span>
                                      </>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        isKeep
                                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                          : isSelected
                                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                                          : 'text-amber-600 dark:text-amber-400 font-medium'
                                      }
                                    >
                                      {isKeep
                                        ? isHighestRes
                                          ? isEn
                                            ? 'Highest HD · Kept'
                                            : 'Resolusi Tertinggi · Dipertahankan'
                                          : isEn
                                          ? 'Kept'
                                          : 'Dipertahankan'
                                        : isSelected
                                        ? isEn
                                          ? 'Marked for deletion'
                                          : 'Ditandai untuk dihapus'
                                        : isHighestRes
                                        ? isEn
                                          ? 'Same HD resolution'
                                          : 'Resolusi HD sama'
                                        : isEn
                                        ? 'Lower resolution'
                                        : 'Resolusi lebih rendah'}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {!isKeep && (
                                <button
                                  type="button"
                                  onClick={() => handleSetKeepFile(group.id, file.id, 'resolution')}
                                  className="self-end sm:self-center text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white underline-offset-2 hover:underline whitespace-nowrap shrink-0"
                                >
                                  {isEn ? 'Keep this instead' : 'Pertahankan ini'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
