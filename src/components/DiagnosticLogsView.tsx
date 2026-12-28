import { Component, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  logOutFirebase,
  OperationType,
  signInWithGoogle,
} from '../firebase';
import {
  filterAndSortDiagnosticBatches,
  summarizeDiagnosticBatches,
} from '../utils/logApiCore';
import type { DiagnosticLogBatchRecord } from '../utils/logRedactor';
import type { AppLanguage } from '../utils/rustEngine';

interface DiagnosticLogsViewProps {
  language: AppLanguage;
}

class DiagnosticLogsErrorBoundary extends Component<
  { children: ReactNode; language: AppLanguage },
  { errorMessage: string | null }
> {
  constructor(props: { children: ReactNode; language: AppLanguage }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error?.message || 'Unexpected error' };
  }

  render() {
    if (this.state.errorMessage) {
      const isEn = this.props.language === 'en';
      return (
        <div className="liquid-glass rounded-2xl p-6 border border-rose-500/30 text-sm text-rose-600 dark:text-rose-300 space-y-2">
          <div className="font-semibold">
            {isEn ? 'Diagnostic Logs encountered an error' : 'Log Diagnostik mengalami kendala'}
          </div>
          <p className="font-mono text-xs break-all opacity-90">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ errorMessage: null })}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium"
          >
            {isEn ? 'Retry' : 'Coba Lagi'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const PLATFORM_OPTIONS = [
  { id: 'all', labelId: 'Semua Platform', labelEn: 'All Platforms' },
  { id: 'instagram', labelId: 'Instagram', labelEn: 'Instagram' },
  { id: 'facebook', labelId: 'Facebook', labelEn: 'Facebook' },
  { id: 'whatsapp', labelId: 'WhatsApp Web', labelEn: 'WhatsApp Web' },
  { id: 'threads', labelId: 'Threads', labelEn: 'Threads' },
  { id: 'x', labelId: 'Twitter / X', labelEn: 'Twitter / X' },
  { id: 'tiktok', labelId: 'TikTok', labelEn: 'TikTok' },
  { id: 'extension', labelId: 'Ekstensi', labelEn: 'Extension' },
];

const SEVERITY_OPTIONS = [
  { id: 'all', labelId: 'Semua Level', labelEn: 'All Severities' },
  { id: 'error', labelId: 'Error', labelEn: 'Error' },
  { id: 'warn', labelId: 'Warning', labelEn: 'Warning' },
  { id: 'info', labelId: 'Info', labelEn: 'Info' },
];

function formatTimestamp(iso: string | undefined, language: AppLanguage): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(language === 'en' ? 'en-US' : 'id-ID', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function severityDotClass(severity: string): string {
  if (severity === 'error') return 'bg-rose-500';
  if (severity === 'warn') return 'bg-amber-400';
  return 'bg-emerald-500';
}

function severityTextClass(severity: string): string {
  if (severity === 'error') return 'text-rose-600 dark:text-rose-400';
  if (severity === 'warn') return 'text-amber-600 dark:text-amber-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

function DiagnosticLogsInner({ language }: DiagnosticLogsViewProps) {
  const isEn = language === 'en';
  const [batches, setBatches] = useState<DiagnosticLogBatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [versionFilter, setVersionFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    setDeleteNotice(null);
    try {
      const res = await fetch('/api/debug-logs?limit=150', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; batches?: DiagnosticLogBatchRecord[] };
        if (data?.ok && Array.isArray(data.batches)) {
          setBatches(data.batches);
          setSelectedId((prev) =>
            prev && data.batches?.some((b) => b.batchId === prev)
              ? prev
              : data.batches?.[0]?.batchId || null
          );
          setLoading(false);
          return;
        }
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      // Fallback directly to Firestore public redacted collection (matching firestore.rules allow list)
      const path = 'extension_log_batches';
      try {
        const q = query(
          collection(db, path),
          where('redacted', '==', true),
          where('containsPii', '==', false),
          limit(100)
        );
        const snap = await getDocs(q);
        const rows: DiagnosticLogBatchRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          const tsVal = d.receivedAt as { toDate?: () => Date } | string | undefined;
          const receivedAt =
            typeof tsVal === 'object' && tsVal && typeof tsVal.toDate === 'function'
              ? tsVal.toDate().toISOString()
              : typeof tsVal === 'string'
              ? tsVal
              : new Date().toISOString();
          rows.push({
            batchId: String(d.batchId || docSnap.id),
            platform: (String(d.platform || 'extension') as DiagnosticLogBatchRecord['platform']),
            extensionVersion: String(d.extensionVersion || '0.0.0'),
            browser: String(d.browser || 'Unknown'),
            downloadMode: (String(d.downloadMode || 'unknown') as DiagnosticLogBatchRecord['downloadMode']),
            severity: (String(d.severity || 'info') as DiagnosticLogBatchRecord['severity']),
            trigger: (String(d.trigger || 'manual') as DiagnosticLogBatchRecord['trigger']),
            sessionId: String(d.sessionId || 'sess_unknown'),
            pageRoute: String(d.pageRoute || 'unknown'),
            summary: String(d.summary || ''),
            errorCodes: Array.isArray(d.errorCodes) ? d.errorCodes.map(String) : [],
            entries: Array.isArray(d.entries) ? d.entries.map(String) : [],
            entryCount: Number(d.entryCount) || (Array.isArray(d.entries) ? d.entries.length : 0),
            redacted: true,
            containsPii: false,
            redactionVersion: 'v1',
            receivedAt,
          });
        });
        rows.sort((a, b) => (b.receivedAt || '').localeCompare(a.receivedAt || ''));
        setBatches(rows);
        setSelectedId((prev) =>
          prev && rows.some((b) => b.batchId === prev) ? prev : rows[0]?.batchId || null
        );
      } catch (fsErr) {
        try {
          handleFirestoreError(fsErr, OperationType.LIST, path);
        } catch (wrapped) {
          setErrorText(wrapped instanceof Error ? wrapped.message : String(fsErr));
        }
      } finally {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const versions = useMemo(() => {
    const set = new Set<string>();
    for (const b of batches) {
      if (b.extensionVersion) set.add(b.extensionVersion);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [batches]);

  const filteredBatches = useMemo(
    () =>
      filterAndSortDiagnosticBatches(batches, {
        platform: platformFilter,
        severity: severityFilter,
        version: versionFilter,
        search: searchQuery,
        limit: 150,
      }),
    [batches, platformFilter, severityFilter, versionFilter, searchQuery]
  );

  const summary = useMemo(() => summarizeDiagnosticBatches(batches), [batches]);

  const selectedBatch = useMemo(
    () =>
      filteredBatches.find((b) => b.batchId === selectedId) || filteredBatches[0] || null,
    [filteredBatches, selectedId]
  );

  const apiEndpointDisplay = useMemo(() => {
    if (typeof window === 'undefined') return '/api/debug-logs';
    return `${window.location.origin}/api/debug-logs`;
  }, []);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setDeleteNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setDeleteNotice(err instanceof Error ? err.message : 'Sign-in cancelled');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await logOutFirebase();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteBatch = async (batchId: string) => {
    if (!user) return;
    setDeletingId(batchId);
    setDeleteNotice(null);
    const path = `extension_log_batches/${batchId}`;
    try {
      await deleteDoc(doc(db, 'extension_log_batches', batchId));
      setBatches((prev) => prev.filter((b) => b.batchId !== batchId));
      if (selectedId === batchId) setSelectedId(null);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, path);
      } catch {
        setDeleteNotice(
          isEn
            ? 'Delete denied — only verified admin accounts can delete diagnostic logs.'
            : 'Penghapusan ditolak — hanya akun admin terverifikasi yang dapat menghapus log.'
        );
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Header Row */}
      <section className="liquid-glass rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {isEn ? 'Diagnostic Logs' : 'Log Diagnostik'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {isEn
                ? 'Automatically redacted telemetry sent by the Rusty Squirrel extension on errors or via manual Send Log. Readable directly with zero login; cookies, tokens, paths, and raw usernames are stripped.'
                : 'Log diagnostik tersamarkan yang dikirim otomatis saat error atau lewat tombol Kirim Log di ekstensi. Dapat langsung dibaca tanpa login; cookie, token, path lokal, dan username asli otomatis disamarkan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadLogs()}
              disabled={loading}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {isEn ? 'Refresh' : 'Muat Ulang'}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={authBusy}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors"
                title={user.email || ''}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isEn ? 'Admin Sign Out' : 'Keluar Admin'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isEn ? 'Admin Sign In (Delete)' : 'Masuk Admin (Hapus)'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Direct Read API Bar */}
        <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="shrink-0 font-medium text-slate-700 dark:text-slate-300">
              {isEn ? 'Direct Read API:' : 'API Baca Langsung:'}
            </span>
            <code className="font-mono text-[11px] truncate text-slate-800 dark:text-slate-200">
              GET {apiEndpointDisplay}
            </code>
          </div>
          <button
            type="button"
            onClick={() => void copyText('api-url', apiEndpointDisplay)}
            className="self-start sm:self-auto px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1 shrink-0"
          >
            {copiedKey === 'api-url' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            {copiedKey === 'api-url'
              ? isEn
                ? 'Copied'
                : 'Tersalin'
              : isEn
              ? 'Copy URL'
              : 'Salin URL'}
          </button>
        </div>
      </section>

      {/* KPI Summary Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="liquid-glass rounded-xl p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isEn ? 'Total Batches' : 'Total Batch'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalBatches}
          </div>
        </div>

        <div className="liquid-glass rounded-xl p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isEn ? 'Error Reports' : 'Laporan Error'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-rose-600 dark:text-rose-400">
            {summary.bySeverity.error || 0}
          </div>
        </div>

        <div className="liquid-glass rounded-xl p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isEn ? 'Warnings' : 'Peringatan'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary.bySeverity.warn || 0}
          </div>
        </div>

        <div className="liquid-glass rounded-xl p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isEn ? 'Active Platforms' : 'Platform Tercatat'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
            {Object.keys(summary.byPlatform).length}
          </div>
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="liquid-glass rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Search error code, route, tier, or log text...'
                : 'Cari kode error, route, tier, atau isi log...'
            }
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-black/30 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#E1306C]"
          />
        </div>

        <div className="grid grid-cols-3 md:flex gap-2 shrink-0">
          <select
            aria-label="Platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111319] text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {PLATFORM_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isEn ? opt.labelEn : opt.labelId}
              </option>
            ))}
          </select>

          <select
            aria-label="Severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111319] text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {SEVERITY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isEn ? opt.labelEn : opt.labelId}
              </option>
            ))}
          </select>

          <select
            aria-label="Version"
            value={versionFilter}
            onChange={(e) => setVersionFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#111319] text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            <option value="all">{isEn ? 'All Versions' : 'Semua Versi'}</option>
            {versions.map((ver) => (
              <option key={ver} value={ver}>
                v{ver}
              </option>
            ))}
          </select>
        </div>
      </section>

      {errorText && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="font-mono break-all">{errorText}</span>
        </div>
      )}

      {deleteNotice && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          {deleteNotice}
        </div>
      )}

      {/* Master-Detail Log Console */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Batch List */}
        <div className="lg:col-span-5 liquid-glass rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {isEn ? 'Recent Batches' : 'Batch Terbaru'}
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredBatches.length} / {batches.length}
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {isEn ? 'Loading diagnostic logs...' : 'Memuat log diagnostik...'}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {isEn ? 'No diagnostic logs yet' : 'Belum ada log diagnostik'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isEn
                  ? 'Re-download the extension ZIP, then click "Test Send" in extension Settings or "Send Log" in any dock.'
                  : 'Unduh ulang paket ekstensi ZIP, lalu klik "Uji Kirim" di Pengaturan ekstensi atau "Kirim Log" di dock mana saja.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/60 dark:divide-white/8 max-h-[600px] overflow-y-auto">
              {filteredBatches.map((batch) => {
                const isSelected = selectedBatch?.batchId === batch.batchId;
                return (
                  <button
                    key={batch.batchId}
                    type="button"
                    onClick={() => setSelectedId(batch.batchId)}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      isSelected
                        ? 'bg-slate-900/[0.06] dark:bg-white/[0.08]'
                        : 'hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${severityDotClass(batch.severity)}`} />
                        <span className="font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-200">
                          {batch.platform}
                        </span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          v{batch.extensionVersion}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {formatTimestamp(batch.receivedAt, language)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 line-clamp-2 font-mono break-words">
                      {batch.summary}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
                      <span className="truncate font-mono">{batch.pageRoute}</span>
                      <span className="font-mono tabular-nums shrink-0 ml-2">
                        {batch.entryCount} {isEn ? 'lines' : 'baris'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Batch Detail Inspector */}
        <div className="lg:col-span-7 liquid-glass rounded-2xl overflow-hidden">
          {selectedBatch ? (
            <div>
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold uppercase ${severityTextClass(selectedBatch.severity)}`}>
                      {selectedBatch.severity}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                      {selectedBatch.batchId}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
                    {selectedBatch.pageRoute}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `json-${selectedBatch.batchId}`,
                        JSON.stringify(selectedBatch, null, 2)
                      )
                    }
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1.5"
                  >
                    {copiedKey === `json-${selectedBatch.batchId}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === `json-${selectedBatch.batchId}`
                      ? isEn
                        ? 'Copied'
                        : 'Tersalin'
                      : isEn
                      ? 'Copy JSON'
                      : 'Salin JSON'}
                  </button>

                  {user && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteBatch(selectedBatch.batchId)}
                      disabled={deletingId === selectedBatch.batchId}
                      className="h-8 px-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {isEn ? 'Delete' : 'Hapus'}
                    </button>
                  )}
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="px-4 sm:px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-slate-200/70 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.02]">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Platform
                  </div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 uppercase">
                    {selectedBatch.platform}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isEn ? 'Version / Browser' : 'Versi / Browser'}
                  </div>
                  <div className="font-mono text-slate-800 dark:text-slate-200">
                    v{selectedBatch.extensionVersion} · {selectedBatch.browser}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isEn ? 'Mode / Trigger' : 'Mode / Pemicu'}
                  </div>
                  <div className="font-mono text-slate-800 dark:text-slate-200">
                    {selectedBatch.downloadMode} · {selectedBatch.trigger}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isEn ? 'Received' : 'Diterima'}
                  </div>
                  <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {formatTimestamp(selectedBatch.receivedAt, language)}
                  </div>
                </div>
              </div>

              {/* Extracted Error Codes */}
              {selectedBatch.errorCodes.length > 0 && (
                <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                    {isEn ? 'Codes:' : 'Kode:'}
                  </span>
                  {selectedBatch.errorCodes.map((code) => (
                    <span
                      key={code}
                      className="px-1.5 py-0.5 rounded bg-slate-900/8 dark:bg-white/10 text-slate-800 dark:text-slate-200"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              )}

              {/* Redacted Timeline Entries */}
              <div className="p-4 sm:p-5">
                <pre className="w-full max-h-[420px] overflow-auto rounded-xl bg-[#090B10] border border-white/10 p-3.5 text-[11.5px] leading-relaxed font-mono text-slate-200 whitespace-pre-wrap break-words">
                  {selectedBatch.entries.join('\n')}
                </pre>
              </div>
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Select a diagnostic log batch on the left to inspect its redacted timeline.'
                : 'Pilih salah satu batch log di sebelah kiri untuk melihat detail timeline tersamarkan.'}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function DiagnosticLogsView(props: DiagnosticLogsViewProps) {
  return (
    <DiagnosticLogsErrorBoundary language={props.language}>
      <DiagnosticLogsInner {...props} />
    </DiagnosticLogsErrorBoundary>
  );
}
