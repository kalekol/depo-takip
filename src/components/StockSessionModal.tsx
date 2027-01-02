import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from 'react';
import { Product, PackageItem } from '../types';
import { buildSharedBarcodeMap, normalizeBarcode } from '../lib/setCalculator';
import {
  SessionMode,
  SessionViewMode,
  CountReconcileMode,
  SessionCountFilter,
  SessionDraft,
  SessionReportData,
  createEmptyDraft,
  loadSessionDraft,
  saveSessionDraft,
  clearSessionDraft,
  makeEntryKey,
  computeEntrySummary,
  computeOutboundProductIntegrityMap,
  buildSessionReportData,
  exportSessionToXLSX,
  exportSessionToPDF,
  formatSigned,
  formatDateTR,
} from '../lib/stockSession';
import {
  startCameraStream,
  getCameraDevices,
  CameraStreamControl,
} from '../lib/barcodeScanner';
import { soundEffects } from '../lib/sound';
import { SessionPdfPreviewModal } from './SessionPdfPreviewModal';
import {
  X,
  Truck,
  PackageMinus,
  ClipboardCheck,
  Barcode,
  Camera,
  CameraOff,
  Search,
  Plus,
  Minus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Zap,
  ZapOff,
  Equal,
  RotateCcw,
  StickyNote,
} from 'lucide-react';

interface StockSessionModalProps {
  isOpen: boolean;
  mode: SessionMode;
  products: Product[];
  onClose: () => void;
  onDraftStatusChange?: () => void;
  onCommitSession: (
    mode: SessionMode,
    draft: SessionDraft,
    report: SessionReportData
  ) => void;
}

interface PackageRef {
  product: Product;
  pkg: PackageItem;
}

interface PendingSharedPick {
  barcode: string;
  matches: PackageRef[];
}

const SEARCH_RESULT_STEP = 40;

export const StockSessionModal: React.FC<StockSessionModalProps> = ({
  isOpen,
  mode,
  products,
  onClose,
  onDraftStatusChange,
  onCommitSession,
}) => {
  const isShipment = mode === 'SHIPMENT';
  const isOutbound = mode === 'OUTBOUND';
  const isDeltaMode = isShipment || isOutbound;

  const [step, setStep] = useState<'ENTRY' | 'REVIEW' | 'DONE'>('ENTRY');
  const [draft, setDraft] = useState<SessionDraft>(() => createEmptyDraft(mode));
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [confirmClearDraft, setConfirmClearDraft] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);

  // Entry search (default shows ONLY entered items)
  const [searchTerm, setSearchTerm] = useState('');
  const [searchLimit, setSearchLimit] = useState(SEARCH_RESULT_STEP);

  // Review filters
  const [reviewFilter, setReviewFilter] = useState<SessionCountFilter>(
    mode === 'COUNT' ? 'ALL_ITEMS' : 'COUNTED_ONLY'
  );

  // Compact mobile camera (callback decoupled from lifecycle so stream never restarts)
  const [barcodeInput, setBarcodeInput] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | undefined>(undefined);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraControlRef = useRef<CameraStreamControl | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const onScanRef = useRef<(code: string) => void>(() => {});
  const pendingSharedPickRef = useRef<PendingSharedPick | null>(null);

  const [pendingSharedPick, setPendingSharedPick] = useState<PendingSharedPick | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [lastTouchedKey, setLastTouchedKey] = useState<string | null>(null);

  const [confirmChecked, setConfirmChecked] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [committedReport, setCommittedReport] = useState<SessionReportData | null>(null);

  const initializedForRef = useRef<SessionMode | null>(null);
  const draftRef = useRef<SessionDraft>(draft);
  const stepRef = useRef(step);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    pendingSharedPickRef.current = pendingSharedPick;
  }, [pendingSharedPick]);

  useEffect(() => {
    if (!pendingSharedPick) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPendingSharedPick(null);
        if (!isCameraOpen) {
          requestAnimationFrame(() => barcodeInputRef.current?.focus());
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingSharedPick, isCameraOpen]);

  const flushDraftSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (initializedForRef.current && stepRef.current !== 'DONE') {
      saveSessionDraft(draftRef.current);
      onDraftStatusChange?.();
    }
  }, [onDraftStatusChange]);

  const stopCamera = useCallback(() => {
    if (cameraControlRef.current) {
      cameraControlRef.current.stop();
      cameraControlRef.current = null;
    }
    setHasFlash(false);
    setFlashOn(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      flushDraftSave();
      initializedForRef.current = null;
      stopCamera();
      setIsCameraOpen(false);
      return;
    }

    const existing = loadSessionDraft(mode);
    if (existing) {
      setDraft(existing);
      draftRef.current = existing;
      setRestoredDraftAt(existing.updatedAt);
      setShowNoteInput(existing.note.trim().length > 0);
    } else {
      const fresh = createEmptyDraft(mode);
      setDraft(fresh);
      draftRef.current = fresh;
      setRestoredDraftAt(null);
      setShowNoteInput(false);
    }
    initializedForRef.current = mode;

    stepRef.current = 'ENTRY';
    setStep('ENTRY');
    setSearchTerm('');
    setSearchLimit(SEARCH_RESULT_STEP);
    setReviewFilter(mode === 'COUNT' ? 'ALL_ITEMS' : 'COUNTED_ONLY');
    setConfirmClearDraft(false);
    setConfirmChecked(false);
    setPendingSharedPick(null);
    setFeedback(null);
    setActionError(null);
    setBarcodeInput('');
    setCameraError(null);
    setIsPdfPreviewOpen(false);
    setCommittedReport(null);
    setLastTouchedKey(null);
  }, [isOpen, mode, stopCamera, flushDraftSave]);

  useEffect(() => {
    if (!isOpen || step === 'DONE') return;
    if (initializedForRef.current !== mode || draft.mode !== mode) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveSessionDraft(draftRef.current);
      saveTimerRef.current = null;
      onDraftStatusChange?.();
    }, 250);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [draft, isOpen, step, mode, onDraftStatusChange]);

  useEffect(() => {
    return () => {
      stopCamera();
      flushDraftSave();
    };
  }, [stopCamera, flushDraftSave]);

  const sharedBarcodeMap = useMemo(() => buildSharedBarcodeMap(products), [products]);

  const { barcodeIndex, packageLookup, packageQtyLookup } = useMemo(() => {
    const bIndex = new Map<string, PackageRef[]>();
    const pLookup = new Map<string, PackageRef>();
    const qLookup = new Map<string, number>();

    for (const product of products) {
      for (const pkg of product.packages) {
        const key = makeEntryKey(product.id, pkg.koliId);
        pLookup.set(key, { product, pkg });
        qLookup.set(key, Number.isFinite(pkg.quantity) ? Math.max(0, Math.floor(pkg.quantity)) : 0);

        const norm = normalizeBarcode(pkg.barcode);
        if (!norm) continue;
        const list = bIndex.get(norm);
        if (list) list.push({ product, pkg });
        else bIndex.set(norm, [{ product, pkg }]);
      }
    }

    return { barcodeIndex: bIndex, packageLookup: pLookup, packageQtyLookup: qLookup };
  }, [products]);

  const updateDraftEntry = useCallback(
    (product: Product, pkg: PackageItem, nextQty: number | null) => {
      const key = makeEntryKey(product.id, pkg.koliId);
      const prev = draftRef.current;
      const nextEntries = { ...prev.entries };
      const safeLiveQty = Number.isFinite(pkg.quantity) ? Math.max(0, Math.floor(pkg.quantity)) : 0;
      if (nextQty === null || (isDeltaMode && nextQty <= 0)) {
        delete nextEntries[key];
      } else {
        const safeQty = Math.max(0, Math.floor(nextQty));
        const existing = nextEntries[key];
        nextEntries[key] = {
          productId: product.id,
          koliId: pkg.koliId,
          qty: safeQty,
          snapshotOldQty: existing ? existing.snapshotOldQty : safeLiveQty,
          updatedAt: new Date().toISOString(),
        };
      }
      const nextDraft: SessionDraft = {
        ...prev,
        entries: nextEntries,
        updatedAt: new Date().toISOString(),
      };
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      setLastTouchedKey(key);
    },
    [isDeltaMode]
  );

  const applyScannedMatch = useCallback(
    (match: PackageRef) => {
      const key = makeEntryKey(match.product.id, match.pkg.koliId);
      const prev = draftRef.current;
      const existing = prev.entries[key];
      const safeLiveQty = Number.isFinite(match.pkg.quantity)
        ? Math.max(0, Math.floor(match.pkg.quantity))
        : 0;
      const nextQty = existing ? Math.max(0, Math.floor(existing.qty)) + 1 : 1;

      const nextDraft: SessionDraft = {
        ...prev,
        entries: {
          ...prev.entries,
          [key]: {
            productId: match.product.id,
            koliId: match.pkg.koliId,
            qty: nextQty,
            snapshotOldQty: existing ? existing.snapshotOldQty : safeLiveQty,
            updatedAt: new Date().toISOString(),
          },
        },
        updatedAt: new Date().toISOString(),
      };
      draftRef.current = nextDraft;
      setDraft(nextDraft);

      soundEffects.playSuccessBeep();
      setLastTouchedKey(key);
      if (isOutbound && nextQty > safeLiveQty) {
        setFeedback({
          type: 'warning',
          text: `${match.product.name} · Koli ${match.pkg.koliIndex} (−${nextQty} istendi, mevcut: ${safeLiveQty} → 0'a inecek)`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: isShipment
            ? `${match.product.name} · Koli ${match.pkg.koliIndex} (+1 → ${nextQty})`
            : isOutbound
            ? `${match.product.name} · Koli ${match.pkg.koliIndex} (−1 → Çıkış: ${nextQty}, Kalan: ${Math.max(0, safeLiveQty - nextQty)})`
            : `${match.product.name} · Koli ${match.pkg.koliIndex} (Sayım: ${nextQty} / Eski: ${safeLiveQty})`,
        });
      }
    },
    [isShipment, isOutbound]
  );

  const handleBarcodeScanned = useCallback(
    (rawCode: string) => {
      const trimmed = rawCode.trim();
      const norm = normalizeBarcode(trimmed);
      if (!norm) return;

      const matches = barcodeIndex.get(norm) || [];
      if (matches.length === 0) {
        soundEffects.playErrorBuzz();
        setFeedback({
          type: 'error',
          text: `"${trimmed}" barkoduna ait koli bulunamadı.`,
        });
        return;
      }

      if (matches.length === 1) {
        applyScannedMatch(matches[0]);
      } else {
        soundEffects.playOutBeep();
        setPendingSharedPick({
          barcode: trimmed,
          matches,
        });
        setFeedback({
          type: 'warning',
          text: `Ortak barkod (${matches.length} ürün). Hangi ürüne ait olduğunu seçin.`,
        });
      }
    },
    [barcodeIndex, applyScannedMatch]
  );

  useEffect(() => {
    onScanRef.current = handleBarcodeScanned;
  }, [handleBarcodeScanned]);

  useEffect(() => {
    if (!isOpen || !isCameraOpen || step !== 'ENTRY') {
      stopCamera();
      return;
    }

    let cancelled = false;

    const initCamera = async () => {
      setCameraError(null);
      try {
        const devices = await getCameraDevices();
        if (!cancelled) setCameraDevices(devices);
        if (!videoRef.current) return;

        const ctrl = await startCameraStream(
          videoRef.current,
          (code) => {
            if (cancelled) return;
            if (pendingSharedPickRef.current) {
              return;
            }
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
              try {
                navigator.vibrate(60);
              } catch {
                // ignore
              }
            }
            onScanRef.current(code);
          },
          'environment',
          selectedCameraId
        );

        if (cancelled) {
          ctrl.stop();
          return;
        }
        cameraControlRef.current = ctrl;
        setHasFlash(ctrl.hasFlash);
        setFlashOn(false);
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Kamera açılamadı. Tarayıcı kamera iznini kontrol edin.'
          );
          setIsCameraOpen(false);
        }
      }
    };

    initCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, isCameraOpen, step, selectedCameraId, stopCamera]);

  const handleToggleFlash = async () => {
    if (!cameraControlRef.current) return;
    const next = !flashOn;
    const ok = await cameraControlRef.current.toggleFlash(next);
    if (ok) setFlashOn(next);
  };

  const handleSwitchCamera = () => {
    if (cameraDevices.length < 2) return;
    const idx = cameraDevices.findIndex((d) => d.id === selectedCameraId);
    const nextIdx = (idx + 1) % cameraDevices.length;
    setSelectedCameraId(cameraDevices[nextIdx].id);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    handleBarcodeScanned(barcodeInput);
    setBarcodeInput('');
    barcodeInputRef.current?.focus();
  };

  const handleClearDraftConfirm = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    clearSessionDraft(mode);
    const fresh = createEmptyDraft(mode);
    setDraft(fresh);
    draftRef.current = fresh;
    setRestoredDraftAt(null);
    setConfirmClearDraft(false);
    setFeedback(null);
    setLastTouchedKey(null);
    setConfirmChecked(false);
    setShowNoteInput(false);
    onDraftStatusChange?.();
  };

  const entrySummary = useMemo(
    () => computeEntrySummary(packageQtyLookup, draft, products),
    [packageQtyLookup, draft, products]
  );

  const outboundIntegrityMap = useMemo(
    () => (isOutbound ? computeOutboundProductIntegrityMap(products, draft) : new Map()),
    [isOutbound, products, draft]
  );

  const enteredItems = useMemo<PackageRef[]>(() => {
    const entries = Object.entries(draft.entries)
      .filter(([, entry]) => (isDeltaMode ? entry.qty > 0 : true))
      .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt));

    const list: PackageRef[] = [];
    for (const [key] of entries) {
      const ref = packageLookup.get(key);
      if (ref) list.push(ref);
    }
    return list;
  }, [draft.entries, packageLookup, isDeltaMode]);

  const outboundGroupedEntries = useMemo(() => {
    if (!isOutbound) return [];
    const groups = new Map<string, { product: Product; items: PackageRef[] }>();
    for (const ref of enteredItems) {
      const existing = groups.get(ref.product.id);
      if (existing) {
        existing.items.push(ref);
      } else {
        groups.set(ref.product.id, { product: ref.product, items: [ref] });
      }
    }
    return Array.from(groups.values()).map((g) => ({
      ...g,
      items: g.items.sort((a, b) => a.pkg.koliIndex - b.pkg.koliIndex),
      integrity: outboundIntegrityMap.get(g.product.id),
    }));
  }, [isOutbound, enteredItems, outboundIntegrityMap]);

  const deferredSearchTerm = useDeferredValue(searchTerm);
  const trimmedSearch = searchTerm.trim();
  const deferredTrimmedSearch = deferredSearchTerm.trim();
  const searchMatches = useMemo<{ items: PackageRef[]; total: number }>(() => {
    if (!deferredTrimmedSearch) return { items: [], total: 0 };
    const q = deferredTrimmedSearch.toLowerCase();
    const matched: PackageRef[] = [];

    for (const product of products) {
      const prodHit = product.name.toLowerCase().includes(q);
      const sortedPkgs = [...product.packages].sort((a, b) => a.koliIndex - b.koliIndex);
      for (const pkg of sortedPkgs) {
        if (
          prodHit ||
          pkg.name.toLowerCase().includes(q) ||
          (pkg.barcode || '').toLowerCase().includes(q)
        ) {
          matched.push({ product, pkg });
        }
      }
    }

    return { items: matched.slice(0, searchLimit), total: matched.length };
  }, [products, deferredTrimmedSearch, searchLimit]);

  const reviewReportData = useMemo<SessionReportData | null>(() => {
    if (step !== 'REVIEW') return null;
    return buildSessionReportData(products, draft, reviewFilter);
  }, [products, draft, reviewFilter, step]);

  const activeReportForExport =
    step === 'DONE' && committedReport ? committedReport : reviewReportData;

  const handleExportExcel = async () => {
    if (!activeReportForExport) return;
    try {
      setActionError(null);
      await exportSessionToXLSX(activeReportForExport);
    } catch (e) {
      setActionError(
        e instanceof Error ? `Excel oluşturulamadı: ${e.message}` : 'Excel dosyası indirilemedi.'
      );
    }
  };

  const handleExportPdf = async () => {
    if (!activeReportForExport) return;
    try {
      setActionError(null);
      await exportSessionToPDF(activeReportForExport);
    } catch (e) {
      setActionError(
        e instanceof Error ? `PDF oluşturulamadı: ${e.message}` : 'PDF dosyası indirilemedi.'
      );
    }
  };

  const handleCommit = () => {
    if (!confirmChecked) return;
    try {
      setActionError(null);
      const snapshot = buildSessionReportData(products, draft, reviewFilter);
      if (snapshot.stats.affectedPackageCount === 0) return;
      onCommitSession(mode, draft, snapshot);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      clearSessionDraft(mode);
      onDraftStatusChange?.();
      setCommittedReport(snapshot);
      stepRef.current = 'DONE';
      setStep('DONE');
    } catch (e) {
      setActionError(
        e instanceof Error ? `Stok kaydedilemedi: ${e.message}` : 'Stok güncellenirken hata oluştu.'
      );
    }
  };

  const setViewMode = (viewMode: SessionViewMode) => {
    setDraft((prev) => ({
      ...prev,
      viewMode,
      updatedAt: new Date().toISOString(),
    }));
  };

  const setCountReconcileMode = (countReconcileMode: CountReconcileMode) => {
    setDraft((prev) => ({
      ...prev,
      countReconcileMode,
      updatedAt: new Date().toISOString(),
    }));
    setConfirmChecked(false);
  };

  if (!isOpen) return null;

  const headerBg = isOutbound ? 'bg-rose-950' : 'bg-slate-900';
  const accentBg = isShipment ? 'bg-emerald-600' : isOutbound ? 'bg-rose-600' : 'bg-blue-600';
  const accentHover = isShipment
    ? 'hover:bg-emerald-500'
    : isOutbound
    ? 'hover:bg-rose-500'
    : 'hover:bg-blue-500';
  const accentText = isShipment ? 'text-emerald-700' : isOutbound ? 'text-rose-700' : 'text-blue-700';
  const accentLightBg = isShipment
    ? 'bg-emerald-50 border-emerald-200'
    : isOutbound
    ? 'bg-rose-50 border-rose-200'
    : 'bg-blue-50 border-blue-200';

  const renderEntryRow = ({ product, pkg }: PackageRef) => {
    const key = makeEntryKey(product.id, pkg.koliId);
    const entry = draft.entries[key];
    const isTouched = entry !== undefined;
    const shared = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
    const isShared = Boolean(shared && shared.productCount > 1);
    const isLastTouched = lastTouchedKey === key;

    const currentQty = pkg.quantity;
    const enteredQty = entry?.qty ?? 0;
    const willClampToZero = isOutbound && isTouched && enteredQty > currentQty;
    const actualDeduct = isOutbound ? Math.min(currentQty, enteredQty) : 0;
    const diff = isShipment ? enteredQty : isOutbound ? -actualDeduct : isTouched ? enteredQty - currentQty : 0;
    const newQty = isShipment
      ? currentQty + enteredQty
      : isOutbound
      ? Math.max(0, currentQty - enteredQty)
      : isTouched
      ? enteredQty
      : currentQty;

    return (
      <div
        key={key}
        className={`px-3 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
          willClampToZero
            ? 'bg-orange-50/70'
            : isLastTouched
            ? isShipment
              ? 'bg-emerald-50/70'
              : isOutbound
              ? 'bg-rose-50/70'
              : 'bg-blue-50/70'
            : 'bg-white'
        }`}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          {(!isOutbound || trimmedSearch) && (
            <div className="text-sm font-semibold text-slate-900 truncate">
              {product.name}
            </div>
          )}
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-medium text-slate-700">
              Koli {pkg.koliIndex}/{product.packages.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[160px]">{pkg.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-500">
              {pkg.barcode || 'Barkod yok'}
            </span>
            {isShared && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">
                  Ortak ({shared!.productCount})
                </span>
              </>
            )}
          </div>
          <div className="text-xs flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums pt-0.5">
            <span className="text-slate-500">
              {isDeltaMode ? 'Mevcut:' : 'Eski:'}{' '}
              <strong className="text-slate-900">{currentQty}</strong>
            </span>
            {isShipment ? (
              isTouched && (
                <span className="text-emerald-700 font-bold">
                  → +{enteredQty} (Yeni: {newQty})
                </span>
              )
            ) : isOutbound ? (
              isTouched && (
                <>
                  <span
                    className={`font-bold ${
                      willClampToZero ? 'text-orange-700' : 'text-rose-700'
                    }`}
                  >
                    → −{enteredQty} (Kalan: {newQty})
                  </span>
                  {willClampToZero && (
                    <span className="inline-flex items-center gap-1 text-orange-800 font-sans font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
                      Stok yetersiz · 0&apos;a inecek (fiili: −{actualDeduct})
                    </span>
                  )}
                </>
              )
            ) : isTouched ? (
              <>
                <span className="text-slate-900 font-semibold">→ {enteredQty}</span>
                <span
                  className={`font-bold ${
                    diff > 0
                      ? 'text-emerald-700'
                      : diff < 0
                      ? 'text-rose-700'
                      : 'text-slate-600'
                  }`}
                >
                  ({formatSigned(diff)} {diff > 0 ? 'Fazla' : diff < 0 ? 'Eksik' : 'Eşit'})
                </span>
              </>
            ) : (
              <span className="text-slate-400 font-sans">Henüz sayılmadı</span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0">
          {!isDeltaMode && (
            <>
              <button
                type="button"
                onClick={() => updateDraftEntry(product, pkg, currentQty)}
                title="Mevcut stokla aynı"
                className="min-h-[44px] sm:min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1 transition cursor-pointer"
              >
                <Equal className="w-3.5 h-3.5" />
                <span>Eşit</span>
              </button>
              <button
                type="button"
                onClick={() => updateDraftEntry(product, pkg, 0)}
                title="0 olarak say"
                className="min-h-[44px] sm:min-h-[40px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-mono font-semibold text-slate-700 transition cursor-pointer"
              >
                0
              </button>
            </>
          )}

          <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              aria-label="Azalt"
              onClick={() => {
                if (isDeltaMode) {
                  updateDraftEntry(product, pkg, enteredQty <= 1 ? null : enteredQty - 1);
                } else {
                  const base = isTouched ? enteredQty : currentQty;
                  updateDraftEntry(product, pkg, Math.max(0, base - 1));
                }
              }}
              className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>

            <input
              type="number"
              min={0}
              inputMode="numeric"
              aria-label={
                isShipment
                  ? 'Gelen adet'
                  : isOutbound
                  ? 'Çıkacak adet'
                  : 'Sayılan adet'
              }
              placeholder={isDeltaMode ? '0' : '—'}
              value={isTouched ? String(enteredQty) : ''}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') {
                  updateDraftEntry(product, pkg, null);
                  return;
                }
                const parsed = parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 0) {
                  updateDraftEntry(product, pkg, isDeltaMode && parsed === 0 ? null : parsed);
                }
              }}
              className={`w-14 min-h-[44px] sm:min-h-[40px] text-center font-mono tabular-nums text-sm font-bold border-x border-slate-200 focus:outline-none focus:bg-amber-50 ${
                willClampToZero ? 'text-orange-700 bg-orange-50' : 'text-slate-900'
              }`}
            />

            <button
              type="button"
              aria-label="Artır"
              onClick={() => {
                if (isDeltaMode) {
                  updateDraftEntry(product, pkg, enteredQty + 1);
                } else {
                  const base = isTouched ? enteredQty : 0;
                  updateDraftEntry(product, pkg, base + 1);
                }
              }}
              className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {isTouched && (
            <button
              type="button"
              aria-label="Çıkar"
              title={isDeltaMode ? 'Listeden çıkar' : 'Sayımı geri al'}
              onClick={() => updateDraftEntry(product, pkg, null)}
              className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={isShipment ? 'Sevkiyat Al' : isOutbound ? 'Sevkiyat Çıkar' : 'Depo Sayım'}
      >
        <div className="bg-white w-full h-full sm:h-[90vh] sm:max-w-4xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          <header className={`${headerBg} text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-3 shrink-0`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg ${accentBg} text-white shrink-0`}>
                {isShipment ? (
                  <Truck className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : isOutbound ? (
                  <PackageMinus className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <ClipboardCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold tracking-tight truncate">
                  {isShipment
                    ? 'Sevkiyat Al'
                    : isOutbound
                    ? 'Sevkiyat Çıkar'
                    : 'Depo Sayım'}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                  {step === 'ENTRY'
                    ? isShipment
                      ? 'Stok Girişi · Barkod okutun veya arayarak adet girin'
                      : isOutbound
                      ? 'Stok Çıkışı · Eksik Koli Korumalı'
                      : 'Sayım Güncellemesi · Barkod okutun veya fiili stoku girin'
                    : step === 'REVIEW'
                    ? isOutbound
                      ? 'Son kontrol, eksik koli denetimi ve çıkış onayı'
                      : mode === 'COUNT'
                      ? 'Geçmiş stokla kıyasla, raporla ve onayla'
                      : 'İnceleme, rapor ve onay'
                    : 'Tamamlandı'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                flushDraftSave();
                onClose();
              }}
              aria-label="Kapat"
              className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          {step === 'ENTRY' && restoredDraftAt && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <span className="text-amber-900 font-medium">
                Taslak yüklendi · {formatDateTR(restoredDraftAt)}
              </span>
              {!confirmClearDraft ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearDraft(true)}
                  className="font-semibold text-amber-800 hover:text-rose-700 underline underline-offset-2 cursor-pointer"
                >
                  Temizle
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearDraftConfirm}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                  >
                    Evet, Sıfırla
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDraft(false)}
                    className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 font-medium cursor-pointer"
                  >
                    Vazgeç
                  </button>
                </div>
              )}
            </div>
          )}

          {actionError && (
            <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-5 py-2 flex items-center justify-between gap-2 text-xs text-rose-800 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="truncate">{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="font-semibold shrink-0 cursor-pointer"
              >
                Kapat
              </button>
            </div>
          )}

          {step === 'ENTRY' && (
            <>
              <div className="border-b border-slate-200 bg-slate-50 px-3 sm:px-5 py-3 space-y-2.5 shrink-0">
                {isCameraOpen && (
                  <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800 relative">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-48 sm:h-56 object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-[86%] max-w-[300px] h-24 relative">
                        <span className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-white/90 rounded-tl-md" />
                        <span className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-white/90 rounded-tr-md" />
                        <span className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-white/90 rounded-bl-md" />
                        <span className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-white/90 rounded-br-md" />
                      </div>
                    </div>

                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      {hasFlash && (
                        <button
                          type="button"
                          onClick={handleToggleFlash}
                          aria-label="Flaş"
                          className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
                        >
                          {flashOn ? (
                            <Zap className="w-4 h-4 text-amber-400" />
                          ) : (
                            <ZapOff className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      {cameraDevices.length > 1 && (
                        <button
                          type="button"
                          onClick={handleSwitchCamera}
                          aria-label="Kamera değiştir"
                          className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsCameraOpen(false)}
                        aria-label="Kamerayı kapat"
                        className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 px-3 py-1.5 bg-gradient-to-t from-black/75 to-transparent text-center">
                      <span className="text-[11px] font-medium text-white/90">
                        Barkodu çerçeveye tutun
                      </span>
                    </div>
                  </div>
                )}

                {cameraError && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {cameraError}
                  </div>
                )}

                <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={barcodeInputRef}
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="Barkod okutun..."
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className={`min-h-[44px] px-3.5 rounded-xl text-white text-xs font-semibold transition whitespace-nowrap cursor-pointer ${accentBg} ${accentHover}`}
                  >
                    Okut
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen((prev) => !prev)}
                    aria-label={isCameraOpen ? 'Kamerayı kapat' : 'Kamerayı aç'}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
                      isCameraOpen
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {isCameraOpen ? (
                      <CameraOff className="w-4 h-4" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">
                      {isCameraOpen ? 'Kapat' : 'Kamera'}
                    </span>
                  </button>
                </form>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setSearchLimit(SEARCH_RESULT_STEP);
                      }}
                      placeholder="Ürün, koli veya barkod ara..."
                      className="w-full min-h-[44px] pl-9 pr-9 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-500"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm('');
                          setSearchLimit(SEARCH_RESULT_STEP);
                        }}
                        aria-label="Aramayı temizle"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {!showNoteInput && (
                    <button
                      type="button"
                      onClick={() => setShowNoteInput(true)}
                      className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <StickyNote className="w-4 h-4 text-slate-500" />
                      <span className="hidden sm:inline">Not</span>
                    </button>
                  )}
                </div>

                {showNoteInput && (
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        note: e.target.value,
                        updatedAt: new Date().toISOString(),
                      }))
                    }
                    placeholder={
                      isShipment
                        ? 'İrsaliye no / tedarikçi notu (isteğe bağlı)'
                        : isOutbound
                        ? 'Müşteri / irsaliye / araç plakası (isteğe bağlı)'
                        : 'Sayım dönemi / raf notu (isteğe bağlı)'
                    }
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
                  />
                )}

                {feedback && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 border ${
                      feedback.type === 'success'
                        ? accentLightBg + ' ' + accentText
                        : feedback.type === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    <span className="truncate">{feedback.text}</span>
                    <button
                      type="button"
                      onClick={() => setFeedback(null)}
                      aria-label="Mesajı kapat"
                      className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto bg-white">
                {products.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-slate-800">
                      Henüz kayıtlı ürün yok.
                    </p>
                    <p className="text-xs text-slate-500">
                      Önce menüden yeni ürün ekleyin.
                    </p>
                  </div>
                ) : trimmedSearch ? (
                  <>
                    <div className="px-4 sm:px-5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600 sticky top-0 z-10">
                      <span className="font-semibold text-slate-800">
                        Arama Sonuçları ({searchMatches.total})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearchTerm('')}
                        className="text-slate-600 hover:text-slate-900 font-medium underline underline-offset-2 cursor-pointer"
                      >
                        Listeme Dön ({enteredItems.length})
                      </button>
                    </div>

                    {searchMatches.items.length === 0 ? (
                      <div className="py-14 px-6 text-center text-sm text-slate-500">
                        "{trimmedSearch}" ile eşleşen ürün veya koli bulunamadı.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {searchMatches.items.map(renderEntryRow)}
                        {searchMatches.total > searchMatches.items.length && (
                          <div className="p-4 text-center bg-slate-50/50">
                            <button
                              type="button"
                              onClick={() => setSearchLimit((prev) => prev + SEARCH_RESULT_STEP)}
                              className="min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                            >
                              Daha fazla göster ({searchMatches.total - searchMatches.items.length}{' '}
                              sonuç daha)
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : enteredItems.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2 max-w-sm mx-auto">
                    <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                      <Barcode className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      {isShipment
                        ? 'Henüz sevkiyat kalemi eklenmedi.'
                        : isOutbound
                        ? 'Henüz çıkış yapılacak koli eklenmedi.'
                        : 'Henüz sayılan ürün yok.'}
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Başlamak için barkod okutun veya yukarıdaki arama kutusundan ürün / koli arayın.
                    </p>
                  </div>
                ) : isOutbound ? (
                  <>
                    <div className="px-4 sm:px-5 py-2 bg-rose-50/70 border-b border-rose-200 flex items-center justify-between text-xs font-semibold text-rose-900 sticky top-0 z-10">
                      <span>Çıkış Listesi ({enteredItems.length} koli)</span>
                      {entrySummary.incompleteProductCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-orange-800 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
                          {entrySummary.incompleteProductCount} eksik / dengesiz
                        </span>
                      )}
                    </div>
                    <div className="divide-y divide-slate-200">
                      {outboundGroupedEntries.map(({ product, items, integrity }) => {
                        const isComplete = integrity?.integrityStatus === 'COMPLETE';
                        const hasMissing = integrity?.integrityStatus === 'MISSING_BOX';
                        const isUnbalanced = integrity?.integrityStatus === 'UNBALANCED_QTY';
                        return (
                          <div key={product.id} className="bg-white">
                            <div
                              className={`px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 border-b ${
                                hasMissing || isUnbalanced
                                  ? 'bg-orange-50/90 border-orange-200'
                                  : 'bg-slate-50 border-slate-100'
                              }`}
                            >
                              <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                <span className="text-sm font-bold text-slate-900 truncate">
                                  {product.name}
                                </span>
                                {isComplete && integrity && (
                                  <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                                    · Tam: {integrity.includedKoliCount}/{integrity.expectedKoliCount}{' '}
                                    koli (×{integrity.minQty})
                                  </span>
                                )}
                                {hasMissing && integrity && (
                                  <span className="inline-flex items-center gap-1 text-orange-800 font-semibold">
                                    <AlertTriangle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                    Eksik: {integrity.includedKoliCount}/{integrity.expectedKoliCount}{' '}
                                    koli ({integrity.missingPackages.length} eksik)
                                  </span>
                                )}
                                {isUnbalanced && integrity && (
                                  <span className="inline-flex items-center gap-1 text-orange-800 font-semibold">
                                    <AlertTriangle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                    Dengesiz adet ({integrity.minQty}–{integrity.maxQty})
                                  </span>
                                )}
                              </div>
                              {hasMissing && integrity && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {integrity.missingPackages.slice(0, 3).map((m) => {
                                    const fullPkg = product.packages.find(
                                      (p) => p.koliId === m.koliId
                                    );
                                    if (!fullPkg) return null;
                                    return (
                                      <button
                                        key={m.koliId}
                                        type="button"
                                        onClick={() => {
                                          updateDraftEntry(
                                            product,
                                            fullPkg,
                                            integrity.suggestedFillQty
                                          );
                                          setFeedback({
                                            type: 'success',
                                            text: `${product.name} · Koli ${fullPkg.koliIndex} eklendi (−${integrity.suggestedFillQty})`,
                                          });
                                        }}
                                        className="min-h-[32px] px-2.5 rounded-lg bg-white hover:bg-orange-100 border border-orange-300 text-[11px] font-semibold text-orange-900 transition cursor-pointer whitespace-nowrap"
                                      >
                                        + Koli {m.koliIndex} Ekle
                                      </button>
                                    );
                                  })}
                                  {integrity.missingPackages.length > 3 && (
                                    <span className="text-[11px] text-orange-800 font-medium">
                                      +{integrity.missingPackages.length - 3} koli daha
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="divide-y divide-slate-100">
                              {items.map(renderEntryRow)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-4 sm:px-5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 sticky top-0 z-10">
                      {isShipment ? 'Eklenen Kalemler' : 'Sayılan Kalemler'} ({enteredItems.length})
                    </div>
                    <div className="divide-y divide-slate-200">
                      {enteredItems.map(renderEntryRow)}
                    </div>
                  </>
                )}
              </div>

              <footer className="border-t border-slate-200 bg-slate-50 px-4 sm:px-5 py-3 flex items-center justify-between gap-3 shrink-0">
                <div className="text-xs sm:text-sm text-slate-700 font-mono tabular-nums min-w-0 truncate">
                  <strong>{entrySummary.affectedProductCount}</strong> ürün ·{' '}
                  <strong>{entrySummary.affectedPackageCount}</strong> koli
                  {isShipment ? (
                    <span className="text-emerald-700 font-bold">
                      {' '}
                      · +{entrySummary.totalIncomingUnits}
                    </span>
                  ) : isOutbound ? (
                    <>
                      <span className="text-rose-700 font-bold">
                        {' '}
                        · −{entrySummary.totalOutgoingUnits}
                      </span>
                      {entrySummary.incompleteProductCount > 0 && (
                        <span className="text-orange-700 font-semibold font-sans">
                          {' '}
                          · {entrySummary.incompleteProductCount} eksik
                        </span>
                      )}
                    </>
                  ) : (
                    <span
                      className={`font-bold ${
                        entrySummary.netDiffUnits > 0
                          ? 'text-emerald-700'
                          : entrySummary.netDiffUnits < 0
                          ? 'text-rose-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {' '}
                      · {formatSigned(entrySummary.netDiffUnits)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={
                    mode === 'COUNT'
                      ? products.length === 0
                      : entrySummary.affectedPackageCount === 0
                  }
                  onClick={() => {
                    stopCamera();
                    setIsCameraOpen(false);
                    flushDraftSave();
                    setConfirmChecked(false);
                    setStep('REVIEW');
                  }}
                  className={`min-h-[44px] px-4 sm:px-5 rounded-xl text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 ${accentBg} ${accentHover}`}
                >
                  <span>{mode === 'COUNT' ? 'Geçmiş Stokla Kıyasla' : 'Gözden Geçir'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </footer>
            </>
          )}

          {step === 'REVIEW' && reviewReportData && (
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('ENTRY')}
                  className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Girişe Dön</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPdfPreviewOpen(true)}
                    className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-600" />
                    <span>PDF Önizle</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-rose-600" />
                    <span>PDF İndir</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    <span>Excel İndir</span>
                  </button>
                </div>
              </div>

              {!isShipment && reviewReportData.stats.driftedBoxCount > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    İşlem sırasında <strong>{reviewReportData.stats.driftedBoxCount}</strong> kolinin
                    canlı stoku değişti. Değerler güncel stok durumuna göre yeniden hesaplandı.
                  </span>
                </div>
              )}

              {isOutbound && reviewReportData.stats.incompleteProductCount > 0 && (
                <div className="bg-orange-50 border border-orange-300 rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-orange-950">
                      <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
                      <span>
                        Eksik koli / dengesiz adet uyarısı ({reviewReportData.stats.incompleteProductCount} ürün)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReviewFilter('INCOMPLETE_ONLY')}
                      className="text-xs font-semibold text-orange-800 hover:text-orange-950 underline underline-offset-2 cursor-pointer"
                    >
                      Sadece bunları göster
                    </button>
                  </div>
                  <ul className="space-y-1 text-xs text-orange-900">
                    {(reviewReportData.incompleteProducts || []).map((item) => (
                      <li key={item.productId}>
                        <strong>{item.productName}</strong>:{' '}
                        {item.integrityStatus === 'MISSING_BOX' ? (
                          <>
                            {item.includedKoliCount}/{item.expectedKoliCount} koli okutuldu. Eksik:{' '}
                            {item.missingPackages
                              .map((m) => `Koli ${m.koliIndex} (${m.name})`)
                              .join(', ')}
                          </>
                        ) : (
                          <>
                            Tüm koliler eklendi ama çıkış adetleri eşit değil ({item.minQty}–
                            {item.maxQty} arası).
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isOutbound && reviewReportData.stats.clampedBoxCount > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>{reviewReportData.stats.clampedBoxCount}</strong> kolide çıkış adedi
                      mevcut stoktan fazla. Bu koliler eksiye düşmeyecek, stok{' '}
                      <strong>0</strong> olarak güncellenecektir.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewFilter('CLAMP_ZERO_ONLY')}
                    className="font-semibold text-amber-900 hover:text-amber-950 underline underline-offset-2 cursor-pointer shrink-0"
                  >
                    Göster
                  </button>
                </div>
              )}

              {mode === 'COUNT' && (() => {
                const activeReconcileMode: CountReconcileMode =
                  reviewReportData.countReconcileMode === 'ZERO_UNCOUNTED'
                    ? 'ZERO_UNCOUNTED'
                    : 'KEEP_UNCOUNTED';
                const isZeroMode = activeReconcileMode === 'ZERO_UNCOUNTED';

                return (
                  <div className="space-y-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="text-xs font-bold text-slate-900">
                        Sayım Sonucu Nasıl İşlensin?
                      </div>
                      <div
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                        role="radiogroup"
                        aria-label="Sayılmayan stok işlemi"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={!isZeroMode}
                          onClick={() => setCountReconcileMode('KEEP_UNCOUNTED')}
                          className={`min-h-[44px] text-left rounded-lg border px-3.5 py-2.5 flex items-start gap-2.5 transition cursor-pointer ${
                            !isZeroMode
                              ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                              : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              !isZeroMode ? 'border-blue-600' : 'border-slate-400'
                            }`}
                          >
                            {!isZeroMode && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900">
                              Sayılmayanları Koru
                            </span>
                            <span className="block text-[11px] text-slate-600 mt-0.5 leading-snug">
                              Yalnızca sayılan koliler güncellenir, diğer eski stoklar korunur.
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={isZeroMode}
                          onClick={() => setCountReconcileMode('ZERO_UNCOUNTED')}
                          className={`min-h-[44px] text-left rounded-lg border px-3.5 py-2.5 flex items-start gap-2.5 transition cursor-pointer ${
                            isZeroMode
                              ? 'border-rose-600 bg-rose-50/70 ring-1 ring-rose-600'
                              : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isZeroMode ? 'border-rose-600' : 'border-slate-400'
                            }`}
                          >
                            {isZeroMode && <span className="w-2 h-2 rounded-full bg-rose-600" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900">
                              Tam Sayım: Sayılmayanları Sıfırla (0 Yap)
                            </span>
                            <span className="block text-[11px] text-slate-600 mt-0.5 leading-snug">
                              Sayılanlar güncellenir; sayılmayan tüm kolilerin stoku 0 yapılır.
                            </span>
                          </span>
                        </button>
                      </div>
                    </div>

                    <div
                      className={`border rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                        isZeroMode && reviewReportData.stats.uncountedWithStockCount > 0
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : 'bg-amber-50 border-amber-200 text-amber-950'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isZeroMode && reviewReportData.stats.uncountedWithStockCount > 0
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        />
                        <span>
                          <strong>Kıyas Uyarısı:</strong>{' '}
                          {isZeroMode ? (
                            reviewReportData.stats.uncountedWithStockCount > 0 ? (
                              <>
                                Sayılmayan <strong>{reviewReportData.stats.uncountedBoxCount}</strong>{' '}
                                koliden eski stoku bulunan{' '}
                                <strong>{reviewReportData.stats.uncountedWithStockCount}</strong> koli
                                (toplam{' '}
                                <strong className="font-mono tabular-nums">
                                  {reviewReportData.stats.uncountedStockUnits}
                                </strong>{' '}
                                adet) onay sonrası <strong>0</strong> olarak güncellenecektir.
                              </>
                            ) : (
                              <>
                                Sayılmayan kolilerde eski stok bulunmuyor. Yalnızca sayılan koliler
                                güncellenecektir.
                              </>
                            )
                          ) : reviewReportData.stats.uncountedBoxCount > 0 ? (
                            <>
                              Depodaki <strong>{reviewReportData.stats.uncountedBoxCount}</strong>{' '}
                              koli bu oturumda sayılmadı
                              {reviewReportData.stats.uncountedWithStockCount > 0 && (
                                <>
                                  {' '}
                                  (<strong>{reviewReportData.stats.uncountedWithStockCount}</strong>{' '}
                                  kolide toplam{' '}
                                  <strong className="font-mono tabular-nums">
                                    {reviewReportData.stats.uncountedStockUnits}
                                  </strong>{' '}
                                  adet eski stok var)
                                </>
                              )}
                              . Mevcut stokları korunacaktır; sıfırlamak için yukarıdan Tam Sayım
                              seçebilirsiniz.
                            </>
                          ) : (
                            <>Depodaki tüm koliler sayıldı. Sayılan değerler stoka işlenecektir.</>
                          )}
                        </span>
                      </div>

                      {reviewReportData.stats.uncountedBoxCount > 0 &&
                        reviewFilter !== 'UNCOUNTED_ONLY' && (
                          <button
                            type="button"
                            onClick={() => setReviewFilter('UNCOUNTED_ONLY')}
                            className="font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            Sayılmayanları göster
                          </button>
                        )}
                    </div>
                  </div>
                );
              })()}

              <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
                <div
                  className={`grid divide-y sm:divide-y-0 divide-x divide-slate-200 ${
                    isShipment
                      ? 'grid-cols-3'
                      : isOutbound
                      ? 'grid-cols-2 lg:grid-cols-5'
                      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                  }`}
                >
                  {isShipment ? (
                    <>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 truncate">Ürün</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {reviewReportData.stats.affectedProductCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 truncate">Koli</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {reviewReportData.stats.affectedPackageCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-emerald-50/70">
                        <span className="text-xs text-emerald-900 truncate">Eklenecek</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                          +{reviewReportData.stats.totalIncomingUnits}
                        </span>
                      </div>
                    </>
                  ) : isOutbound ? (
                    <>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 truncate">Ürün</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {reviewReportData.stats.affectedProductCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 truncate">Koli</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {reviewReportData.stats.affectedPackageCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-rose-50/70">
                        <span className="text-xs text-rose-900 truncate">Fiili Düşüş</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-rose-700">
                          −{reviewReportData.stats.totalOutgoingUnits}
                        </span>
                      </div>
                      <div
                        className={`px-3 py-2 flex items-center justify-between gap-2 ${
                          reviewReportData.stats.incompleteProductCount > 0 ? 'bg-orange-50/80' : ''
                        }`}
                      >
                        <span
                          className={`text-xs truncate ${
                            reviewReportData.stats.incompleteProductCount > 0
                              ? 'text-orange-900'
                              : 'text-slate-600'
                          }`}
                        >
                          Eksik / Dengesiz
                        </span>
                        <span
                          className={`text-sm font-bold font-mono tabular-nums ${
                            reviewReportData.stats.incompleteProductCount > 0
                              ? 'text-orange-700'
                              : 'text-slate-800'
                          }`}
                        >
                          {reviewReportData.stats.incompleteProductCount}
                        </span>
                      </div>
                      <div
                        className={`px-3 py-2 flex items-center justify-between gap-2 col-span-2 lg:col-span-1 ${
                          reviewReportData.stats.clampedBoxCount > 0 ? 'bg-amber-50/80' : ''
                        }`}
                      >
                        <span
                          className={`text-xs truncate ${
                            reviewReportData.stats.clampedBoxCount > 0
                              ? 'text-amber-900'
                              : 'text-slate-600'
                          }`}
                        >
                          0&apos;a İnecek
                        </span>
                        <span
                          className={`text-sm font-bold font-mono tabular-nums ${
                            reviewReportData.stats.clampedBoxCount > 0
                              ? 'text-amber-800'
                              : 'text-slate-800'
                          }`}
                        >
                          {reviewReportData.stats.clampedBoxCount}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 truncate">Sayılan</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {reviewReportData.stats.countedBoxCount}
                        </span>
                      </div>
                      <div
                        className={`px-3 py-2 flex items-center justify-between gap-2 ${
                          reviewReportData.stats.zeroedBoxCount > 0 ? 'bg-rose-50/70' : ''
                        }`}
                      >
                        <span
                          className={`text-xs truncate ${
                            reviewReportData.stats.zeroedBoxCount > 0
                              ? 'text-rose-900'
                              : 'text-slate-600'
                          }`}
                        >
                          Sayılmayan
                        </span>
                        <span
                          className={`text-sm font-bold font-mono tabular-nums ${
                            reviewReportData.stats.zeroedBoxCount > 0
                              ? 'text-rose-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {reviewReportData.stats.uncountedBoxCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-emerald-50/60">
                        <span className="text-xs text-emerald-900 truncate">Fazla (+)</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                          {reviewReportData.stats.surplusBoxCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-rose-50/60">
                        <span className="text-xs text-rose-900 truncate">Eksik (−)</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-rose-700">
                          {reviewReportData.stats.shortageBoxCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 truncate">Eşit (0)</span>
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-800">
                          {reviewReportData.stats.equalBoxCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-blue-50/70">
                        <span className="text-xs text-blue-900 truncate">Net Fark</span>
                        <span
                          className={`text-sm font-bold font-mono tabular-nums ${
                            reviewReportData.stats.netDiffUnits > 0
                              ? 'text-emerald-700'
                              : reviewReportData.stats.netDiffUnits < 0
                              ? 'text-rose-700'
                              : 'text-blue-700'
                          }`}
                        >
                          {formatSigned(reviewReportData.stats.netDiffUnits)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setViewMode('PACKAGE_DETAIL')}
                      className={`min-h-[34px] px-3 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                        draft.viewMode === 'PACKAGE_DETAIL'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Koli Bazlı
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('PRODUCT_SUMMARY')}
                      className={`min-h-[34px] px-3 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                        draft.viewMode === 'PRODUCT_SUMMARY'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Ürün Bazlı
                    </button>
                  </div>
                </div>

                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  {mode === 'COUNT' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setReviewFilter('ALL_ITEMS')}
                        className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          reviewFilter === 'ALL_ITEMS'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tümü
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewFilter('COUNTED_ONLY')}
                        className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          reviewFilter === 'COUNTED_ONLY'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sayılanlar
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewFilter('UNCOUNTED_ONLY')}
                        className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          reviewFilter === 'UNCOUNTED_ONLY'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sayılmayanlar
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewFilter('DIFF_ONLY')}
                        className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          reviewFilter === 'DIFF_ONLY'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Fark Olanlar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setReviewFilter('COUNTED_ONLY')}
                        className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          reviewFilter === 'COUNTED_ONLY'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {isShipment ? 'Gelenler' : 'Çıkacaklar'}
                      </button>
                      {isOutbound && (
                        <>
                          <button
                            type="button"
                            onClick={() => setReviewFilter('INCOMPLETE_ONLY')}
                            className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                              reviewFilter === 'INCOMPLETE_ONLY'
                                ? 'bg-white text-orange-800 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Eksik / Dengesiz
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewFilter('CLAMP_ZERO_ONLY')}
                            className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                              reviewFilter === 'CLAMP_ZERO_ONLY'
                                ? 'bg-white text-amber-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            0&apos;a İnecek
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setReviewFilter('ALL_ITEMS')}
                        className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          reviewFilter === 'ALL_ITEMS'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tümü
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                {draft.viewMode === 'PRODUCT_SUMMARY' ? (
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                        <th className="text-center font-semibold px-3 py-2.5">Koli</th>
                        <th className="text-right font-semibold px-3 py-2.5">
                          {isDeltaMode ? 'Mevcut' : 'Eski Stok'}
                        </th>
                        {isOutbound && (
                          <th className="text-right font-semibold px-3 py-2.5">İstenen</th>
                        )}
                        <th className="text-right font-semibold px-3 py-2.5">
                          {isShipment
                            ? 'Gelen (+)'
                            : isOutbound
                            ? 'Düşülen (−)'
                            : 'Yeni Stok'}
                        </th>
                        <th className="text-right font-semibold px-3 py-2.5">
                          {isShipment
                            ? 'Yeni Toplam'
                            : isOutbound
                            ? 'Kalan'
                            : 'Fark'}
                        </th>
                        <th className="text-center font-semibold px-3 py-2.5">Takım (E→Y)</th>
                        <th className="text-center font-semibold px-3 py-2.5">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reviewReportData.productRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isOutbound ? 8 : 7}
                            className="text-center py-8 text-slate-500"
                          >
                            Bu filtreye uygun ürün bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        reviewReportData.productRows.map((row) => (
                          <tr
                            key={row.productId}
                            className={
                              mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                                ? 'text-slate-900 bg-rose-50/40 hover:bg-rose-50'
                                : row.countedKoliCount === 0
                                ? 'text-slate-500 bg-white'
                                : isOutbound &&
                                  (row.integrityStatus === 'MISSING_BOX' ||
                                    row.integrityStatus === 'UNBALANCED_QTY')
                                ? 'text-slate-900 bg-orange-50/50 hover:bg-orange-50'
                                : 'text-slate-800 bg-white hover:bg-slate-50'
                            }
                          >
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              <div>{row.productName}</div>
                              {isOutbound &&
                                row.missingPackageNames &&
                                row.missingPackageNames.length > 0 && (
                                  <div className="text-[11px] font-normal text-orange-700 mt-0.5">
                                    Eksik: {row.missingPackageNames.join(', ')}
                                  </div>
                                )}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                              {row.countedKoliCount}/{row.totalKoliCount}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {row.oldTotal}
                            </td>
                            {isOutbound && (
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                {row.totalRequestedOut ?? 0}
                              </td>
                            )}
                            <td
                              className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                                isShipment && row.diffTotal > 0
                                  ? 'font-bold text-emerald-700'
                                  : isOutbound && (row.totalActualOut ?? 0) > 0
                                  ? 'font-bold text-rose-700'
                                  : mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                                  ? 'font-bold text-rose-700'
                                  : ''
                              }`}
                            >
                              {isShipment
                                ? row.diffTotal > 0
                                  ? `+${row.diffTotal}`
                                  : '0'
                                : isOutbound
                                ? (row.totalActualOut ?? 0) > 0
                                  ? `−${row.totalActualOut}`
                                  : '0'
                                : row.newTotal}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold ${
                                mode === 'COUNT'
                                  ? row.diffTotal > 0
                                    ? 'text-emerald-700'
                                    : row.diffTotal < 0
                                    ? 'text-rose-700'
                                    : row.countedKoliCount === 0
                                    ? 'text-slate-400'
                                    : 'text-slate-600'
                                  : 'text-slate-900'
                              }`}
                            >
                              {isDeltaMode ? row.newTotal : formatSigned(row.diffTotal)}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                              {row.oldCompleteSets} → {row.newCompleteSets}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-center font-medium whitespace-nowrap ${
                                isOutbound &&
                                (row.statusText === 'Eksik Koli' ||
                                  row.statusText === 'Dengesiz Adet' ||
                                  row.statusText === "0'a İnecek")
                                  ? 'text-orange-700 font-semibold'
                                  : isOutbound && row.statusText === 'Tam Takım'
                                  ? 'text-emerald-700 font-semibold'
                                  : mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                                  ? 'text-rose-700 font-semibold'
                                  : ''
                              }`}
                            >
                              {row.statusText}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                        <th className="text-left font-semibold px-3 py-2.5">Koli</th>
                        <th className="text-left font-semibold px-3 py-2.5">Barkod</th>
                        <th className="text-right font-semibold px-3 py-2.5">
                          {isDeltaMode ? 'Mevcut' : 'Eski Stok'}
                        </th>
                        {isOutbound && (
                          <th className="text-right font-semibold px-3 py-2.5">İstenen</th>
                        )}
                        <th className="text-right font-semibold px-3 py-2.5">
                          {isShipment
                            ? 'Gelen (+)'
                            : isOutbound
                            ? 'Düşülen (−)'
                            : 'Yeni Stok'}
                        </th>
                        <th className="text-right font-semibold px-3 py-2.5">
                          {isShipment
                            ? 'Yeni Stok'
                            : isOutbound
                            ? 'Kalan'
                            : 'Fark'}
                        </th>
                        <th className="text-center font-semibold px-3 py-2.5">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reviewReportData.packageRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isOutbound ? 8 : 7}
                            className="text-center py-8 text-slate-500"
                          >
                            Bu filtreye uygun koli bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        reviewReportData.packageRows.map((row) => (
                          <tr
                            key={`${row.productId}::${row.koliId}`}
                            className={
                              mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                                ? 'text-slate-900 bg-rose-50/40 hover:bg-rose-50'
                                : !row.isCounted
                                ? isOutbound && row.statusText === 'Eksik Koli'
                                  ? 'text-orange-900 bg-orange-50/40'
                                  : 'text-slate-500 bg-white'
                                : row.willClampToZero
                                ? 'text-slate-900 bg-amber-50/50 hover:bg-amber-50'
                                : 'text-slate-800 bg-white hover:bg-slate-50'
                            }
                          >
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              {row.productName}
                            </td>
                            <td className="px-3 py-2.5">
                              {row.koliOrder} · {row.koliName}
                              {row.isShared && (
                                <span className="ml-1.5 text-amber-700 font-semibold">
                                  · {row.sharedInfo}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                              {row.barcode || '-'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {row.oldQty}
                            </td>
                            {isOutbound && (
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                {row.isCounted ? row.requestedQty ?? 0 : '-'}
                              </td>
                            )}
                            <td
                              className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                                isShipment && row.enteredQty
                                  ? 'font-bold text-emerald-700'
                                  : isOutbound && row.actualChange
                                  ? row.willClampToZero
                                    ? 'font-bold text-orange-700'
                                    : 'font-bold text-rose-700'
                                  : mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                                  ? 'font-bold text-rose-700'
                                  : ''
                              }`}
                            >
                              {isShipment
                                ? row.enteredQty
                                  ? `+${row.enteredQty}`
                                  : '0'
                                : isOutbound
                                ? row.isCounted
                                  ? row.actualChange
                                    ? `−${row.actualChange}`
                                    : '0'
                                  : '-'
                                : row.newQty}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold ${
                                mode === 'COUNT'
                                  ? row.diff > 0
                                    ? 'text-emerald-700'
                                    : row.diff < 0
                                    ? 'text-rose-700'
                                    : !row.isCounted
                                    ? 'text-slate-400'
                                    : 'text-slate-600'
                                  : 'text-slate-900'
                              }`}
                            >
                              {isDeltaMode ? row.newQty : formatSigned(row.diff)}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-center font-medium whitespace-nowrap ${
                                isOutbound &&
                                (row.willClampToZero || row.statusText === 'Eksik Koli')
                                  ? 'text-orange-700 font-semibold'
                                  : mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                                  ? 'text-rose-700 font-semibold'
                                  : ''
                              }`}
                            >
                              {row.statusText}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              <div
                className={`border rounded-xl p-4 space-y-3 ${
                  isOutbound &&
                  (reviewReportData.stats.incompleteProductCount > 0 ||
                    reviewReportData.stats.clampedBoxCount > 0)
                    ? 'bg-orange-50/70 border-orange-300'
                    : mode === 'COUNT' &&
                      reviewReportData.countReconcileMode === 'ZERO_UNCOUNTED' &&
                      reviewReportData.stats.zeroedBoxCount > 0
                    ? 'bg-rose-50/70 border-rose-300'
                    : 'bg-slate-50 border-slate-300'
                }`}
              >
                <div className="text-xs sm:text-sm text-slate-700">
                  {isShipment ? (
                    <>
                      <strong>{reviewReportData.stats.affectedPackageCount}</strong> kolinin
                      mevcut stokuna toplam{' '}
                      <strong className="text-emerald-700 font-mono tabular-nums">
                        +{reviewReportData.stats.totalIncomingUnits}
                      </strong>{' '}
                      adet eklenecektir.
                    </>
                  ) : isOutbound ? (
                    <>
                      <strong>{reviewReportData.stats.affectedPackageCount}</strong> koliden toplam{' '}
                      <strong className="text-rose-700 font-mono tabular-nums">
                        −{reviewReportData.stats.totalOutgoingUnits}
                      </strong>{' '}
                      adet düşülecektir.
                      {reviewReportData.stats.incompleteProductCount > 0 && (
                        <>
                          {' '}
                          <strong className="text-orange-800">
                            {reviewReportData.stats.incompleteProductCount} üründe eksik koli /
                            dengesiz adet
                          </strong>{' '}
                          uyarısı bulunuyor.
                        </>
                      )}
                      {reviewReportData.stats.clampedBoxCount > 0 && (
                        <>
                          {' '}
                          <strong className="text-amber-900">
                            {reviewReportData.stats.clampedBoxCount} koli 0&apos;a çekilecek.
                          </strong>
                        </>
                      )}
                    </>
                  ) : reviewReportData.countReconcileMode === 'ZERO_UNCOUNTED' ? (
                    <>
                      Sayılan <strong>{reviewReportData.stats.countedBoxCount}</strong> koli yeni
                      sayımına güncellenecek, sayılmayan{' '}
                      <strong className="text-rose-700">
                        {reviewReportData.stats.zeroedBoxCount}
                      </strong>{' '}
                      stoklu koli (
                      <strong className="font-mono tabular-nums text-rose-700">
                        {reviewReportData.stats.uncountedStockUnits}
                      </strong>{' '}
                      adet) <strong>0</strong> yapılacaktır.
                    </>
                  ) : (
                    <>
                      Sayılan <strong>{reviewReportData.stats.countedBoxCount}</strong> kolinin
                      stoku güncellenecektir. Sayılmayan{' '}
                      <strong>{reviewReportData.stats.uncountedBoxCount}</strong> koli{' '}
                      <strong>korunacaktır</strong>.
                    </>
                  )}
                </div>

                <label className="flex items-start gap-2.5 text-xs sm:text-sm font-medium text-slate-900 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-400 accent-slate-900 shrink-0 cursor-pointer"
                  />
                  <span>
                    {isShipment
                      ? 'Listeyi gözden geçirdim, bu adetlerin stoka eklenmesini onaylıyorum.'
                      : isOutbound
                      ? reviewReportData.stats.incompleteProductCount > 0 ||
                        reviewReportData.stats.clampedBoxCount > 0
                        ? 'Eksik koli / stok uyarısını gördüm, yine de listelenen ürünlerin stoktan düşülmesini onaylıyorum.'
                        : 'Çıkış listesini kontrol ettim, stoktan düşülmesini onaylıyorum.'
                      : reviewReportData.countReconcileMode === 'ZERO_UNCOUNTED' &&
                        reviewReportData.stats.zeroedBoxCount > 0
                      ? 'Kıyas uyarısını gördüm; sayılanların güncellenmesini ve sayılmayan eski stokların 0 yapılmasını onaylıyorum.'
                      : 'Listeyi gözden geçirdim, stokların yeni sayım değerleriyle güncellenmesini onaylıyorum.'}
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep('ENTRY')}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 transition cursor-pointer"
                  >
                    Geri Dön
                  </button>

                  <button
                    type="button"
                    disabled={!confirmChecked || reviewReportData.stats.affectedPackageCount === 0}
                    onClick={handleCommit}
                    className={`min-h-[44px] px-5 rounded-xl text-white text-sm font-bold flex items-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${accentBg} ${accentHover}`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isShipment
                        ? 'Onayla ve Stoğa Ekle'
                        : isOutbound
                        ? 'Onayla ve Stoktan Düş'
                        : 'Onayla ve Stoku Güncelle'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 'DONE' && committedReport && (
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5">
              <div
                className={`p-4 rounded-2xl ${
                  isShipment
                    ? 'bg-emerald-100 text-emerald-700'
                    : isOutbound
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-blue-100 text-blue-700'
                }`}
              >
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="text-xl font-bold text-slate-900">
                  {isShipment
                    ? 'Sevkiyat stoğa eklendi'
                    : isOutbound
                    ? 'Sevkiyat stoktan düşüldü'
                    : 'Depo sayımı stoğa işlendi'}
                </h3>
                <p className="text-sm text-slate-600">
                  <strong>{committedReport.stats.affectedProductCount}</strong> ürün ·{' '}
                  <strong>{committedReport.stats.affectedPackageCount}</strong> koli güncellendi.
                  {isShipment ? (
                    <>
                      {' '}
                      Toplam:{' '}
                      <strong className="font-mono tabular-nums text-emerald-700">
                        +{committedReport.stats.totalIncomingUnits}
                      </strong>
                    </>
                  ) : isOutbound ? (
                    <>
                      {' '}
                      Fiili düşüş:{' '}
                      <strong className="font-mono tabular-nums text-rose-700">
                        −{committedReport.stats.totalOutgoingUnits}
                      </strong>
                      {committedReport.stats.clampedBoxCount > 0 && (
                        <> · {committedReport.stats.clampedBoxCount} koli 0&apos;a çekildi</>
                      )}
                    </>
                  ) : (
                    <>
                      {committedReport.stats.zeroedBoxCount > 0 && (
                        <> · {committedReport.stats.zeroedBoxCount} koli 0 yapıldı</>
                      )}{' '}
                      · Net fark:{' '}
                      <strong className="font-mono tabular-nums">
                        {formatSigned(committedReport.stats.netDiffUnits)}
                      </strong>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPdfPreviewOpen(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>PDF Önizle</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-rose-600" />
                  <span>PDF İndir</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  <span>Excel İndir</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const fresh = createEmptyDraft(mode);
                    setDraft(fresh);
                    draftRef.current = fresh;
                    setRestoredDraftAt(null);
                    setCommittedReport(null);
                    setConfirmChecked(false);
                    setShowNoteInput(false);
                    setReviewFilter(mode === 'COUNT' ? 'ALL_ITEMS' : 'COUNTED_ONLY');
                    stepRef.current = 'ENTRY';
                    setStep('ENTRY');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{isOutbound ? 'Yeni Çıkış' : 'Yeni Oturum'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                >
                  Tamam
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {pendingSharedPick && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Ortak Barkod Ürün Seçimi"
          onClick={() => {
            setPendingSharedPick(null);
            if (!isCameraOpen) {
              requestAnimationFrame(() => barcodeInputRef.current?.focus());
            }
          }}
        >
          <div
            className="bg-white w-full max-w-lg max-h-[85vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`h-1.5 w-full shrink-0 ${accentBg}`} />

            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 leading-tight">
                  Bu hangi ürünün?
                </h3>
                <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5 truncate">
                  {pendingSharedPick.barcode} · {pendingSharedPick.matches.length} ürün eşleşti
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingSharedPick(null);
                  if (!isCameraOpen) {
                    requestAnimationFrame(() => barcodeInputRef.current?.focus());
                  }
                }}
                aria-label="Seçimi kapat"
                className="min-h-[40px] min-w-[40px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-2 bg-slate-50/70">
              {pendingSharedPick.matches.map((match) => {
                const entryKey = makeEntryKey(match.product.id, match.pkg.koliId);
                const sessionQty = draft.entries[entryKey]?.qty;
                const hasSessionQty = typeof sessionQty === 'number' && sessionQty > 0;
                const sessionBadgeText = !hasSessionQty
                  ? null
                  : isShipment
                  ? `Listede: +${sessionQty}`
                  : isOutbound
                  ? `Çıkış: −${sessionQty}`
                  : `Sayım: ${sessionQty}`;

                return (
                  <button
                    key={entryKey}
                    type="button"
                    onClick={() => {
                      applyScannedMatch(match);
                      setPendingSharedPick(null);
                      if (!isCameraOpen) {
                        requestAnimationFrame(() => barcodeInputRef.current?.focus());
                      }
                    }}
                    className={`w-full min-h-[60px] text-left px-3.5 py-3 rounded-xl bg-white border border-slate-200 transition flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
                      isShipment
                        ? 'hover:border-emerald-400 hover:bg-emerald-50/40'
                        : isOutbound
                        ? 'hover:border-rose-400 hover:bg-rose-50/40'
                        : 'hover:border-blue-400 hover:bg-blue-50/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {match.product.name}
                      </div>
                      <div className="text-xs text-slate-600 truncate">
                        Koli {match.pkg.koliIndex}/{match.product.packages.length} · {match.pkg.name}
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5 tabular-nums font-mono">
                      <div className="text-xs text-slate-500">
                        Stok: <strong className="text-slate-900">{match.pkg.quantity}</strong>
                      </div>
                      {sessionBadgeText && (
                        <div
                          className={`text-[11px] font-bold ${
                            isShipment
                              ? 'text-emerald-700'
                              : isOutbound
                              ? 'text-rose-700'
                              : 'text-blue-700'
                          }`}
                        >
                          {sessionBadgeText}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 truncate">
                Doğru ürüne dokunarak devam edin
              </span>
              <button
                type="button"
                onClick={() => {
                  setPendingSharedPick(null);
                  if (!isCameraOpen) {
                    requestAnimationFrame(() => barcodeInputRef.current?.focus());
                  }
                }}
                className="min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                Vazgeç
              </button>
            </div>
          </div>
        </div>
      )}

      {isPdfPreviewOpen && (
        <SessionPdfPreviewModal
          isOpen={isPdfPreviewOpen}
          onClose={() => setIsPdfPreviewOpen(false)}
          report={activeReportForExport}
        />
      )}
    </>
  );
};
