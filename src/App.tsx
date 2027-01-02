import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue, lazy, Suspense } from 'react';
import { Product, PackageItem, StockLogItem, ScanActionType, CompleteSetStatus } from './types';
import {
  loadProductsFromStorage,
  saveProductsToStorage,
  loadLogsFromStorage,
  saveLogsToStorage,
} from './lib/storage';
import {
  calculateCompleteSet,
  buildSharedBarcodeMap,
  normalizeBarcode,
} from './lib/setCalculator';
import { Navbar } from './components/Navbar';
import { ProductCard } from './components/ProductCard';
const QuickScanModal = lazy(() =>
  import('./components/QuickScanModal').then((m) => ({ default: m.QuickScanModal }))
);
const AddProductModal = lazy(() =>
  import('./components/AddProductModal').then((m) => ({ default: m.AddProductModal }))
);
const StockAdjustModal = lazy(() =>
  import('./components/StockAdjustModal').then((m) => ({ default: m.StockAdjustModal }))
);
const StockHistoryModal = lazy(() =>
  import('./components/StockHistoryModal').then((m) => ({ default: m.StockHistoryModal }))
);
const ExcelImportModal = lazy(() =>
  import('./components/ExcelImportModal').then((m) => ({ default: m.ExcelImportModal }))
);
const DeleteManagerModal = lazy(() =>
  import('./components/DeleteManagerModal').then((m) => ({ default: m.DeleteManagerModal }))
);
const StockSessionModal = lazy(() =>
  import('./components/StockSessionModal').then((m) => ({ default: m.StockSessionModal }))
);
const StockStatusReportModal = lazy(() =>
  import('./components/StockStatusReportModal').then((m) => ({ default: m.StockStatusReportModal }))
);
import {
  SessionMode,
  SessionDraft,
  SessionReportData,
  hasActiveDraft,
  makeEntryKey,
  formatSigned,
} from './lib/stockSession';
import { syncToFirebase, stokDokumanRef } from './lib/firebase';
import { onSnapshot } from 'firebase/firestore';
import {
  Search,
  Filter,
  PlusCircle,
  Barcode,
  PackageCheck,
  Boxes,
  AlertTriangle,
  Layers,
  CheckCircle2,
  Package,
  ArrowRight,
  ArrowLeft,
  X,
  Link2,
} from 'lucide-react';

const MAX_LOGS = 500;
const safeQty = (q: number): number =>
  Number.isFinite(q) ? Math.max(0, Math.floor(q)) : 0;

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [logs, setLogs] = useState<StockLogItem[]>([]);
  const [activeSection, setActiveSection] = useState<'SEARCH' | 'MISSING' | 'READY'>('SEARCH');

  // Refs to avoid stale closures in Firestore snapshot callback and stable callbacks
  const productsRef = useRef<Product[]>(products);
  const logsRef = useRef<StockLogItem[]>(logs);
  const localSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasPendingLocalRef = useRef(false);
  const hasPendingCloudRef = useRef(false);
  const dirtyProductIdsRef = useRef<Set<string>>(new Set());
  const deletedProductIdsRef = useRef<Set<string>>(new Set());
  const cloudSyncInFlightRef = useRef(false);
  const lastLocalMutationIsoRef = useRef<string | null>(null);
  const lastSyncedTimestampRef = useRef<string | null>(null);
  const lastRemoteTimestampRef = useRef<string | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  // Search and Filtering
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [stockStatusFilter, setStockStatusFilter] = useState<'ALL' | 'READY' | 'INCOMPLETE'>('ALL');
  const [viewMode, setViewMode] = useState<'BOTH' | 'PRODUCT_ONLY' | 'PACKAGES_ONLY'>('BOTH');
  const [expandedProductIds, setExpandedProductIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setExpandedProductIds(new Set());
  }, [searchTerm]);

  // Modal visibility states
  const [isQuickScanOpen, setIsQuickScanOpen] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isExcelImportOpen, setIsExcelImportOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [activeSessionMode, setActiveSessionMode] = useState<SessionMode | null>(null);
  const [isStockReportOpen, setIsStockReportOpen] = useState<boolean>(false);
  const [hasShipmentDraft, setHasShipmentDraft] = useState<boolean>(() =>
    hasActiveDraft('SHIPMENT')
  );
  const [hasOutboundDraft, setHasOutboundDraft] = useState<boolean>(() =>
    hasActiveDraft('OUTBOUND')
  );
  const [hasCountDraft, setHasCountDraft] = useState<boolean>(() =>
    hasActiveDraft('COUNT')
  );

  // Selected items for Modals
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedPackage, setSelectedPackage] = useState<PackageItem | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [initialBarcodeForAdd, setInitialBarcodeForAdd] = useState<string | null>(null);

  const executeCloudSync = useCallback(async () => {
    if (cloudSyncInFlightRef.current || !hasPendingCloudRef.current) return;
    cloudSyncInFlightRef.current = true;
    const snapshotMutationIso = lastLocalMutationIsoRef.current;
    const syncIso = snapshotMutationIso || new Date().toISOString();
    const snapshotProducts = productsRef.current;
    const snapshotLogs = logsRef.current;

    lastSyncedTimestampRef.current = syncIso;
    const ok = await syncToFirebase(snapshotProducts, snapshotLogs, syncIso);
    cloudSyncInFlightRef.current = false;

    if (ok) {
      setCloudSyncError(null);
      if (lastLocalMutationIsoRef.current === snapshotMutationIso) {
        hasPendingCloudRef.current = false;
        dirtyProductIdsRef.current.clear();
        deletedProductIdsRef.current.clear();
      } else if (hasPendingCloudRef.current) {
        // Newer local edits occurred while sync was in-flight; push latest state cleanly
        void executeCloudSync();
      }
    } else {
      hasPendingCloudRef.current = true;
      setCloudSyncError(
        'Bulut senkronizasyonu başarısız oldu; değişiklikler cihazınızda saklandı ve bağlantı kurulduğunda tekrar gönderilecek.'
      );
    }
  }, []);

  // Load from local storage initially, then sync with Firebase in real time
  useEffect(() => {
    const loadedProducts = loadProductsFromStorage();
    const loadedLogs = loadLogsFromStorage();
    setProducts(loadedProducts);
    setLogs(loadedLogs);

    let isInitialLocal = true;

    const unsubscribe = onSnapshot(
      stokDokumanRef,
      (docSnapshot) => {
        if (docSnapshot.exists()) {
          const bulutData = docSnapshot.data();
          const remoteUpdatedAt =
            typeof bulutData.sonGuncelleme === 'string' ? bulutData.sonGuncelleme : null;

          // Fast path: skip expensive comparisons on unchanged snapshots or our own echoes
          if (
            remoteUpdatedAt &&
            (remoteUpdatedAt === lastSyncedTimestampRef.current ||
              remoteUpdatedAt === lastRemoteTimestampRef.current)
          ) {
            isInitialLocal = false;
            return;
          }

          const remoteProducts: Product[] = Array.isArray(bulutData.products)
            ? bulutData.products
            : [];
          const remoteLogs: StockLogItem[] = Array.isArray(bulutData.logs)
            ? bulutData.logs
            : [];

          // Protect fresh un-synced local edits from being clobbered by remote snapshots
          if (hasPendingCloudRef.current && lastLocalMutationIsoRef.current) {
            if (!remoteUpdatedAt || remoteUpdatedAt < lastLocalMutationIsoRef.current) {
              isInitialLocal = false;
              return;
            }

            // Newer remote update arrived concurrently: merge rather than overwriting dirty local changes
            const localById = new Map(productsRef.current.map((p) => [p.id, p]));
            const mergedMap = new Map<string, Product>();

            for (const rProd of remoteProducts) {
              if (deletedProductIdsRef.current.has(rProd.id)) continue;
              if (dirtyProductIdsRef.current.has(rProd.id)) {
                const lProd = localById.get(rProd.id);
                if (
                  lProd &&
                  (!rProd.updatedAt || (lProd.updatedAt && lProd.updatedAt >= rProd.updatedAt))
                ) {
                  mergedMap.set(rProd.id, lProd);
                  continue;
                }
                dirtyProductIdsRef.current.delete(rProd.id);
              }
              mergedMap.set(rProd.id, rProd);
            }

            for (const dirtyId of dirtyProductIdsRef.current) {
              if (deletedProductIdsRef.current.has(dirtyId) || mergedMap.has(dirtyId)) continue;
              const lProd = localById.get(dirtyId);
              if (lProd) {
                mergedMap.set(dirtyId, lProd);
              }
            }

            // Preserve local ordering for newly added local products, followed by merged items
            const mergedProducts: Product[] = [];
            const seenMergedIds = new Set<string>();
            for (const lProd of productsRef.current) {
              const chosen = mergedMap.get(lProd.id);
              if (chosen && !seenMergedIds.has(chosen.id)) {
                mergedProducts.push(chosen);
                seenMergedIds.add(chosen.id);
              }
            }
            for (const rProd of remoteProducts) {
              const chosen = mergedMap.get(rProd.id);
              if (chosen && !seenMergedIds.has(chosen.id)) {
                mergedProducts.push(chosen);
                seenMergedIds.add(chosen.id);
              }
            }

            const seenLogIds = new Set<string>();
            const mergedLogs: StockLogItem[] = [];
            for (const log of [...logsRef.current, ...remoteLogs]) {
              if (!seenLogIds.has(log.id)) {
                seenLogIds.add(log.id);
                mergedLogs.push(log);
              }
            }
            mergedLogs.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
            const trimmedMergedLogs = mergedLogs.slice(0, MAX_LOGS);

            productsRef.current = mergedProducts;
            logsRef.current = trimmedMergedLogs;
            setProducts(mergedProducts);
            setLogs(trimmedMergedLogs);
            saveProductsToStorage(mergedProducts);
            saveLogsToStorage(trimmedMergedLogs);
            lastRemoteTimestampRef.current = remoteUpdatedAt;
            isInitialLocal = false;

            if (cloudSyncTimerRef.current) {
              clearTimeout(cloudSyncTimerRef.current);
            }
            cloudSyncTimerRef.current = setTimeout(() => {
              cloudSyncTimerRef.current = null;
              void executeCloudSync();
            }, 400);
            return;
          }

          const isSameProducts =
            productsRef.current.length === remoteProducts.length &&
            (remoteProducts.length === 0 ||
              (productsRef.current[0]?.id === remoteProducts[0]?.id &&
                productsRef.current[productsRef.current.length - 1]?.id ===
                  remoteProducts[remoteProducts.length - 1]?.id &&
                productsRef.current[0]?.updatedAt === remoteProducts[0]?.updatedAt &&
                productsRef.current[productsRef.current.length - 1]?.updatedAt ===
                  remoteProducts[remoteProducts.length - 1]?.updatedAt &&
                JSON.stringify(productsRef.current) === JSON.stringify(remoteProducts)));

          if (!isSameProducts) {
            productsRef.current = remoteProducts;
            setProducts(remoteProducts);
            saveProductsToStorage(remoteProducts);
          }

          const isSameLogs =
            logsRef.current.length === remoteLogs.length &&
            (remoteLogs.length === 0 ||
              (logsRef.current[0]?.id === remoteLogs[0]?.id &&
                logsRef.current[logsRef.current.length - 1]?.id ===
                  remoteLogs[remoteLogs.length - 1]?.id &&
                logsRef.current[0]?.timestamp === remoteLogs[0]?.timestamp &&
                JSON.stringify(logsRef.current) === JSON.stringify(remoteLogs)));

          if (!isSameLogs) {
            logsRef.current = remoteLogs;
            setLogs(remoteLogs);
            saveLogsToStorage(remoteLogs);
          }

          lastRemoteTimestampRef.current = remoteUpdatedAt;
          isInitialLocal = false;
        } else if (isInitialLocal) {
          // If Firestore is empty initially, seed it with local/demo data
          const seedIso = new Date().toISOString();
          lastSyncedTimestampRef.current = seedIso;
          void syncToFirebase(loadedProducts, loadedLogs, seedIso);
          isInitialLocal = false;
        }
      },
      (error) => {
        console.error('Firebase canlı dinleme hatası:', error);
      }
    );

    const flushAllPending = () => {
      if (localSaveTimerRef.current) {
        clearTimeout(localSaveTimerRef.current);
        localSaveTimerRef.current = null;
      }
      if (hasPendingLocalRef.current) {
        hasPendingLocalRef.current = false;
        saveProductsToStorage(productsRef.current);
        saveLogsToStorage(logsRef.current);
      }
      if (cloudSyncTimerRef.current) {
        clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      if (hasPendingCloudRef.current) {
        void executeCloudSync();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushAllPending();
      }
    };

    const handleOnline = () => {
      if (hasPendingCloudRef.current) {
        void executeCloudSync();
      }
    };

    window.addEventListener('pagehide', flushAllPending);
    window.addEventListener('beforeunload', flushAllPending);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubscribe();
      window.removeEventListener('pagehide', flushAllPending);
      window.removeEventListener('beforeunload', flushAllPending);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushAllPending();
    };
  }, [executeCloudSync]);

  // Helper to persist state immediately in memory/UI, with coalesced LocalStorage & Firebase writes
  const persistProductsAndLogs = (newProducts: Product[], newLogs: StockLogItem[]) => {
    const prevById = new Map(productsRef.current.map((p) => [p.id, p]));
    const nextIds = new Set(newProducts.map((p) => p.id));
    for (const prevProd of productsRef.current) {
      if (!nextIds.has(prevProd.id)) {
        deletedProductIdsRef.current.add(prevProd.id);
        dirtyProductIdsRef.current.delete(prevProd.id);
      }
    }
    for (const nextProd of newProducts) {
      const prevProd = prevById.get(nextProd.id);
      if (!prevProd || prevProd !== nextProd) {
        dirtyProductIdsRef.current.add(nextProd.id);
        deletedProductIdsRef.current.delete(nextProd.id);
      }
    }

    const mutationIso = new Date().toISOString();
    productsRef.current = newProducts;
    logsRef.current = newLogs;
    lastLocalMutationIsoRef.current = mutationIso;
    hasPendingLocalRef.current = true;
    hasPendingCloudRef.current = true;

    setProducts(newProducts);
    setLogs(newLogs);

    if (localSaveTimerRef.current) {
      clearTimeout(localSaveTimerRef.current);
    }
    localSaveTimerRef.current = setTimeout(() => {
      localSaveTimerRef.current = null;
      if (hasPendingLocalRef.current) {
        hasPendingLocalRef.current = false;
        saveProductsToStorage(productsRef.current);
        saveLogsToStorage(logsRef.current);
      }
    }, 150);

    if (cloudSyncTimerRef.current) {
      clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = setTimeout(() => {
      cloudSyncTimerRef.current = null;
      if (hasPendingCloudRef.current) {
        void executeCloudSync();
      }
    }, 800);
  };

  const persistProducts = (updatedProducts: Product[]) => {
    persistProductsAndLogs(updatedProducts, logsRef.current);
  };

  const persistLogs = (updatedLogs: StockLogItem[]) => {
    persistProductsAndLogs(productsRef.current, updatedLogs);
  };

  // Pure log builder so batch actions commit all logs + products in a single write
  const createLogItem = (
    product: Product,
    pkg: PackageItem | null,
    action: 'IN' | 'OUT' | 'SET_ADJUST',
    change: number,
    oldQty: number,
    newQty: number,
    reason: string,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL'
  ): StockLogItem => ({
    id: `log-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
    timestamp: new Date().toISOString(),
    productId: product.id,
    productName: product.name,
    koliId: pkg ? pkg.koliId : 'ALL',
    koliName: pkg ? pkg.name : 'Tüm Koliler Eşzamanlı',
    koliBarcode: pkg ? pkg.barcode : product.sku || 'SKU',
    action,
    quantityChange: change,
    previousQty: oldQty,
    newQty,
    reason,
    source,
  });

  // Quick Action from Barcode Scanner (Camera / USB)
  const handleScanAction = (
    product: Product,
    pkg: PackageItem,
    actionType: ScanActionType,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL',
    targetQty?: number
  ): { updatedProduct: Product; logItem: StockLogItem | null } => {
    const currentProducts = productsRef.current;
    const liveProduct = currentProducts.find((p) => p.id === product.id) || product;
    const livePkg = liveProduct.packages.find((p) => p.koliId === pkg.koliId) || pkg;

    const oldQty = livePkg.quantity;
    let newQty = oldQty;
    let reason = '';

    if (actionType === 'IN') {
      newQty = oldQty + 1;
      reason = 'Barkod Okuma ile Stok Girişi (+1)';
    } else if (actionType === 'OUT') {
      newQty = Math.max(0, oldQty - 1);
      reason = 'Barkod Okuma ile Sevkiyat / Çıkış (-1)';
    } else if (actionType === 'SET' && typeof targetQty === 'number' && !Number.isNaN(targetQty)) {
      newQty = Math.max(0, Math.floor(targetQty));
      reason = `Barkod Terminalinde Miktar Güncellendi (${oldQty} -> ${newQty})`;
    } else {
      return { updatedProduct: liveProduct, logItem: null };
    }

    const change = newQty - oldQty;
    if (change === 0) {
      return { updatedProduct: liveProduct, logItem: null };
    }

    const nowIso = new Date().toISOString();
    const updatedPackages = liveProduct.packages.map((p) =>
      p.koliId === livePkg.koliId ? { ...p, quantity: newQty } : p
    );
    const updatedProduct: Product = {
      ...liveProduct,
      packages: updatedPackages,
      updatedAt: nowIso,
    };
    const nextProducts = currentProducts.map((p) => (p.id === liveProduct.id ? updatedProduct : p));

    const logItem = createLogItem(
      updatedProduct,
      livePkg,
      change > 0 ? 'IN' : change < 0 ? 'OUT' : 'SET_ADJUST',
      change,
      oldQty,
      newQty,
      reason,
      source
    );
    const nextLogs = [logItem, ...logsRef.current].slice(0, MAX_LOGS);
    persistProductsAndLogs(nextProducts, nextLogs);

    return { updatedProduct, logItem };
  };

  // Atomically revert a mistaken scan and apply the same action to another shared-barcode product
  const handleReassignSharedScan = (
    fromProductId: string,
    fromKoliId: string,
    revertToQty: number,
    toProductId: string,
    toKoliId: string,
    actionType: ScanActionType,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL',
    targetQty?: number
  ): { updatedTargetProduct: Product; targetOldQty: number; targetNewQty: number } | null => {
    const currentProducts = productsRef.current;
    const fromProd = currentProducts.find((p) => p.id === fromProductId);
    const toProd = currentProducts.find((p) => p.id === toProductId);
    if (!fromProd || !toProd) return null;

    const fromPkg = fromProd.packages.find((p) => p.koliId === fromKoliId);
    const toPkg = toProd.packages.find((p) => p.koliId === toKoliId);
    if (!fromPkg || !toPkg) return null;

    // Selecting the exact same product & box requires no change
    if (fromProductId === toProductId && fromKoliId === toKoliId) {
      return {
        updatedTargetProduct: toProd,
        targetOldQty: toPkg.quantity,
        targetNewQty: toPkg.quantity,
      };
    }

    const nowIso = new Date().toISOString();
    const fromPrevQty = fromPkg.quantity;
    const safeRevertQty = Math.max(0, Math.floor(revertToQty));
    const fromRevertDelta = safeRevertQty - fromPrevQty;

    const toOldQty = toPkg.quantity;
    let toNewQty = toOldQty;
    if (actionType === 'IN') {
      toNewQty = toOldQty + 1;
    } else if (actionType === 'OUT') {
      toNewQty = Math.max(0, toOldQty - 1);
    } else if (actionType === 'SET' && typeof targetQty === 'number' && !Number.isNaN(targetQty)) {
      toNewQty = Math.max(0, Math.floor(targetQty));
    }
    const toDelta = toNewQty - toOldQty;

    const nextProducts = currentProducts.map((p) => {
      if (p.id === fromProductId) {
        return {
          ...p,
          packages: p.packages.map((pkg) =>
            pkg.koliId === fromKoliId ? { ...pkg, quantity: safeRevertQty } : pkg
          ),
          updatedAt: nowIso,
        };
      }
      if (p.id === toProductId) {
        return {
          ...p,
          packages: p.packages.map((pkg) =>
            pkg.koliId === toKoliId ? { ...pkg, quantity: toNewQty } : pkg
          ),
          updatedAt: nowIso,
        };
      }
      return p;
    });

    const updatedFromProd = nextProducts.find((p) => p.id === fromProductId) || fromProd;
    const updatedToProd = nextProducts.find((p) => p.id === toProductId) || toProd;

    const newLogs: StockLogItem[] = [];
    if (fromRevertDelta !== 0) {
      newLogs.push(
        createLogItem(
          updatedFromProd,
          fromPkg,
          'SET_ADJUST',
          fromRevertDelta,
          fromPrevQty,
          safeRevertQty,
          `Ortak Parça Düzeltmesi (Geri Alındı → ${toProd.name})`,
          source
        )
      );
    }
    if (toDelta !== 0) {
      newLogs.push(
        createLogItem(
          updatedToProd,
          toPkg,
          toDelta > 0 ? 'IN' : 'OUT',
          toDelta,
          toOldQty,
          toNewQty,
          `Ortak Parça Düzeltmesi (${fromProd.name} → ${toProd.name})`,
          source
        )
      );
    }

    const nextLogs = newLogs.length > 0 ? [...newLogs, ...logsRef.current].slice(0, MAX_LOGS) : logsRef.current;
    persistProductsAndLogs(nextProducts, nextLogs);

    return {
      updatedTargetProduct: updatedToProd,
      targetOldQty: toOldQty,
      targetNewQty: toNewQty,
    };
  };

  // Atomically revert a single mistaken scan back to its previous quantity
  const handleUndoScan = (
    productId: string,
    koliId: string,
    restoreQty: number
  ): { updatedProduct: Product; restoredQty: number } | null => {
    const currentProducts = productsRef.current;
    const liveProduct = currentProducts.find((p) => p.id === productId);
    if (!liveProduct) return null;
    const livePkg = liveProduct.packages.find((p) => p.koliId === koliId);
    if (!livePkg) return null;

    const prevQty = livePkg.quantity;
    const safeRestore = Math.max(0, Math.floor(restoreQty));
    const delta = safeRestore - prevQty;
    if (delta === 0) return { updatedProduct: liveProduct, restoredQty: safeRestore };

    const updatedProduct: Product = {
      ...liveProduct,
      packages: liveProduct.packages.map((p) =>
        p.koliId === koliId ? { ...p, quantity: safeRestore } : p
      ),
      updatedAt: new Date().toISOString(),
    };
    const nextProducts = currentProducts.map((p) => (p.id === productId ? updatedProduct : p));
    const logItem = createLogItem(
      updatedProduct,
      livePkg,
      'SET_ADJUST',
      delta,
      prevQty,
      safeRestore,
      `Son Tarama Geri Alındı (${prevQty} → ${safeRestore})`,
      'MANUAL'
    );
    const nextLogs = [logItem, ...logsRef.current].slice(0, MAX_LOGS);
    persistProductsAndLogs(nextProducts, nextLogs);

    return { updatedProduct, restoredQty: safeRestore };
  };

  // Persist barcode assignment from scanner to an existing package
  const handleAssignBarcodeToPackage = (
    productId: string,
    koliId: string,
    barcode: string
  ): { updatedProduct: Product; updatedPkg: PackageItem } | null => {
    const cleanBarcode = barcode.trim();
    if (!cleanBarcode) return null;

    const currentProducts = productsRef.current;
    const liveProduct = currentProducts.find((p) => p.id === productId);
    if (!liveProduct) return null;

    const livePkg = liveProduct.packages.find((p) => p.koliId === koliId);
    if (!livePkg) return null;

    const updatedPkg: PackageItem = {
      ...livePkg,
      barcode: cleanBarcode,
    };
    const updatedProduct: Product = {
      ...liveProduct,
      packages: liveProduct.packages.map((p) => (p.koliId === koliId ? updatedPkg : p)),
      updatedAt: new Date().toISOString(),
    };

    const nextProducts = currentProducts.map((p) => (p.id === productId ? updatedProduct : p));
    const logItem = createLogItem(
      updatedProduct,
      updatedPkg,
      'SET_ADJUST',
      0,
      livePkg.quantity,
      livePkg.quantity,
      `Barkod Bağlandı: ${cleanBarcode}`,
      'MANUAL'
    );
    const nextLogs = [logItem, ...logsRef.current].slice(0, MAX_LOGS);
    persistProductsAndLogs(nextProducts, nextLogs);

    return { updatedProduct, updatedPkg };
  };

  // Quick inline +1/-1 button on product card / search list (updates only the selected product box)
  const handleQuickCardAdjust = (product: Product, pkg: PackageItem, change: number) => {
    const currentProducts = productsRef.current;
    const liveProduct = currentProducts.find((p) => p.id === product.id) || product;
    const livePkg = liveProduct.packages.find((p) => p.koliId === pkg.koliId) || pkg;

    const oldQty = livePkg.quantity;
    const newQty = Math.max(0, oldQty + change);
    const actualChange = newQty - oldQty;
    if (actualChange === 0) return;

    const nowIso = new Date().toISOString();
    const updatedPackages = liveProduct.packages.map((p) =>
      p.koliId === livePkg.koliId ? { ...p, quantity: newQty } : p
    );
    const updatedProduct: Product = {
      ...liveProduct,
      packages: updatedPackages,
      updatedAt: nowIso,
    };
    const nextProducts = currentProducts.map((p) => (p.id === liveProduct.id ? updatedProduct : p));

    const logItem = createLogItem(
      updatedProduct,
      livePkg,
      actualChange > 0 ? 'IN' : 'OUT',
      actualChange,
      oldQty,
      newQty,
      actualChange > 0 ? 'Kart Üzerinden Hızlı Giriş (+1)' : 'Kart Üzerinden Hızlı Çıkış (-1)',
      'MANUAL'
    );
    const nextLogs = [logItem, ...logsRef.current].slice(0, MAX_LOGS);
    persistProductsAndLogs(nextProducts, nextLogs);
  };

  // Confirm manual adjustment from StockAdjustModal (updates only the selected product)
  const handleConfirmAdjustment = (
    productId: string,
    koliId: string,
    changeType: 'ADD' | 'SUBTRACT' | 'SET_EXACT',
    amount: number,
    reason: string
  ): { updatedProduct: Product | null; newLogs: StockLogItem[] } => {
    const currentProducts = productsRef.current;
    const product = currentProducts.find((p) => p.id === productId);
    if (!product) return { updatedProduct: null, newLogs: [] };

    const safeAmount = Math.max(0, Math.floor(amount));
    const nowIso = new Date().toISOString();
    const createdLogs: StockLogItem[] = [];

    const updatedPackages = product.packages.map((pkg) => {
      if (koliId === 'ALL' || pkg.koliId === koliId) {
        const oldQty = pkg.quantity;
        let newQty = oldQty;

        if (changeType === 'ADD') {
          newQty = oldQty + safeAmount;
        } else if (changeType === 'SUBTRACT') {
          newQty = Math.max(0, oldQty - safeAmount);
        } else if (changeType === 'SET_EXACT') {
          newQty = safeAmount;
        }

        const change = newQty - oldQty;
        if (change !== 0) {
          createdLogs.push(
            createLogItem(
              product,
              pkg,
              change > 0 ? 'IN' : change < 0 ? 'OUT' : 'SET_ADJUST',
              change,
              oldQty,
              newQty,
              reason,
              'MANUAL'
            )
          );
        }

        return { ...pkg, quantity: newQty };
      }
      return pkg;
    });

    const updatedProduct: Product = {
      ...product,
      packages: updatedPackages,
      updatedAt: nowIso,
    };

    const nextProducts = currentProducts.map((p) => (p.id === product.id ? updatedProduct : p));
    const nextLogs =
      createdLogs.length > 0 ? [...createdLogs, ...logsRef.current].slice(0, MAX_LOGS) : logsRef.current;
    persistProductsAndLogs(nextProducts, nextLogs);

    return { updatedProduct, newLogs: createdLogs };
  };

  // Save new or edited product (keeps each product's stock independent)
  const handleSaveProduct = (productData: Omit<Product, 'id' | 'updatedAt'>, editId?: string) => {
    const currentProducts = productsRef.current;
    const nowIso = new Date().toISOString();

    if (editId) {
      const nextProducts = currentProducts.map((p) =>
        p.id === editId
          ? {
              ...p,
              ...productData,
              updatedAt: nowIso,
            }
          : p
      );
      persistProducts(nextProducts);
    } else {
      const newProd: Product = {
        ...productData,
        id: `prod-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        updatedAt: nowIso,
      };
      persistProducts([newProd, ...currentProducts]);
    }
    setEditingProduct(null);
  };

  // Atomically delete one or more products while preserving existing logs and recording deletion entries
  const handleDeleteProducts = (productIds: string[], reasonLabel: string) => {
    const idSet = new Set(productIds);
    const targets = productsRef.current.filter((p) => idSet.has(p.id));
    if (targets.length === 0) return;

    const newLogs: StockLogItem[] = targets.map((prod) => {
      const totalStock = prod.packages.reduce((sum, pkg) => sum + pkg.quantity, 0);
      return createLogItem(
        prod,
        null,
        'SET_ADJUST',
        -totalStock,
        totalStock,
        0,
        reasonLabel,
        'MANUAL'
      );
    });

    const nextProducts = productsRef.current.filter((p) => !idSet.has(p.id));
    const nextLogs = [...newLogs, ...logsRef.current].slice(0, MAX_LOGS);

    if (selectedProduct && idSet.has(selectedProduct.id)) {
      setSelectedProduct(null);
      setSelectedPackage(null);
    }
    if (editingProduct && idSet.has(editingProduct.id)) {
      setEditingProduct(null);
    }

    persistProductsAndLogs(nextProducts, nextLogs);
  };

  // Atomically delete selected packages from a product (re-indexing remaining boxes or deleting the product if none remain)
  const handleDeletePackages = (productId: string, koliIds: string[]) => {
    const product = productsRef.current.find((p) => p.id === productId);
    if (!product) return;

    const koliIdSet = new Set(koliIds);
    const deletedPackages = product.packages.filter((pkg) => koliIdSet.has(pkg.koliId));
    if (deletedPackages.length === 0) return;

    const remaining = product.packages
      .filter((pkg) => !koliIdSet.has(pkg.koliId))
      .sort((a, b) => a.koliIndex - b.koliIndex);

    if (remaining.length === 0) {
      handleDeleteProducts([productId], 'Tüm Koliler Silindi — Ürün Kaldırıldı');
      return;
    }

    const nextCount = remaining.length;
    const reindexedPackages: PackageItem[] = remaining.map((pkg, idx) => {
      const newIndex = idx + 1;
      const isDefaultName = /^Koli \d+\/\d+$/.test(pkg.name.trim());
      return {
        ...pkg,
        koliIndex: newIndex,
        name: isDefaultName ? `Koli ${newIndex}/${nextCount}` : pkg.name,
      };
    });

    const updatedProduct: Product = {
      ...product,
      packages: reindexedPackages,
      updatedAt: new Date().toISOString(),
    };

    const deletionLogs: StockLogItem[] = deletedPackages.map((pkg) =>
      createLogItem(
        product,
        pkg,
        'SET_ADJUST',
        -pkg.quantity,
        pkg.quantity,
        0,
        'Koli Silindi',
        'MANUAL'
      )
    );

    const nextProducts = productsRef.current.map((p) =>
      p.id === productId ? updatedProduct : p
    );
    const nextLogs = [...deletionLogs, ...logsRef.current].slice(0, MAX_LOGS);

    if (selectedProduct?.id === productId) {
      setSelectedProduct(updatedProduct);
      if (selectedPackage && koliIdSet.has(selectedPackage.koliId)) {
        setSelectedPackage(null);
      }
    }
    if (editingProduct?.id === productId) {
      setEditingProduct(updatedProduct);
    }

    persistProductsAndLogs(nextProducts, nextLogs);
  };

  // Delete product and all its packages
  const handleDeleteProduct = (product: Product) => {
    handleDeleteProducts([product.id], 'Ürün Silindi');
  };

  // Refresh menu draft indicators for Sevkiyat Al, Sevkiyat Çıkar & Depo Sayım
  const refreshDraftFlags = useCallback(() => {
    setHasShipmentDraft(hasActiveDraft('SHIPMENT'));
    setHasOutboundDraft(hasActiveDraft('OUTBOUND'));
    setHasCountDraft(hasActiveDraft('COUNT'));
  }, []);

  // Atomically commit Sevkiyat Al (IN), Sevkiyat Çıkar (OUT), or Depo Sayım (SET_ADJUST) session
  const handleCommitStockSession = (
    mode: SessionMode,
    draft: SessionDraft,
    report: SessionReportData
  ) => {
    const nowIso = new Date().toISOString();
    const trimmedNote = draft.note.trim();
    const newLogs: StockLogItem[] = [];
    const updatedPackageMap = new Map<string, PackageItem>();
    const updatedProductMap = new Map<string, Product>();
    const incompleteProductIds = new Set(
      (report.incompleteProducts || []).map((item) => item.productId)
    );

    const nextProducts = productsRef.current.map((prod) => {
      let prodChanged = false;

      const nextPackages = prod.packages.map((pkg) => {
        const entry = draft.entries[makeEntryKey(prod.id, pkg.koliId)];
        if (!entry) {
          if (
            mode === 'COUNT' &&
            draft.countReconcileMode === 'ZERO_UNCOUNTED' &&
            safeQty(pkg.quantity) > 0
          ) {
            const oldQty = safeQty(pkg.quantity);
            prodChanged = true;
            const updatedPkg: PackageItem = { ...pkg, quantity: 0 };
            updatedPackageMap.set(makeEntryKey(prod.id, pkg.koliId), updatedPkg);
            const baseReason = `Depo Sayım · Sayılmadı → 0 (${oldQty} → 0, Fark: ${formatSigned(-oldQty)})`;
            newLogs.push(
              createLogItem(
                prod,
                updatedPkg,
                'SET_ADJUST',
                -oldQty,
                oldQty,
                0,
                trimmedNote ? `${baseReason} · ${trimmedNote}` : baseReason,
                'MANUAL'
              )
            );
            return updatedPkg;
          }
          return pkg;
        }

        const oldQty = safeQty(pkg.quantity);
        const enteredQty = safeQty(entry.qty);
        const source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL' = 'MANUAL';

        if (mode === 'SHIPMENT') {
          if (enteredQty <= 0) return pkg;
          const newQty = oldQty + enteredQty;
          prodChanged = true;
          const updatedPkg: PackageItem = { ...pkg, quantity: newQty };
          updatedPackageMap.set(makeEntryKey(prod.id, pkg.koliId), updatedPkg);
          newLogs.push(
            createLogItem(
              prod,
              updatedPkg,
              'IN',
              enteredQty,
              oldQty,
              newQty,
              trimmedNote ? `Sevkiyat Al · ${trimmedNote}` : 'Sevkiyat Al',
              source
            )
          );
          return updatedPkg;
        }

        if (mode === 'OUTBOUND') {
          if (enteredQty <= 0) return pkg;
          const actualDeduct = Math.min(oldQty, enteredQty);
          const newQty = Math.max(0, oldQty - enteredQty);
          const wasClamped = enteredQty > oldQty;
          const reasonParts = [
            wasClamped
              ? `Sevkiyat Çıkar (İstenen: ${enteredQty}, Fiili: ${actualDeduct}, Stok 0'a çekildi)`
              : `Sevkiyat Çıkar (${oldQty} → ${newQty})`,
          ];
          if (incompleteProductIds.has(prod.id)) {
            reasonParts.push('Eksik koli uyarısıyla onaylandı');
          }
          if (trimmedNote) reasonParts.push(trimmedNote);

          prodChanged = true;
          const updatedPkg: PackageItem = { ...pkg, quantity: newQty };
          updatedPackageMap.set(makeEntryKey(prod.id, pkg.koliId), updatedPkg);
          newLogs.push(
            createLogItem(
              prod,
              updatedPkg,
              'OUT',
              -actualDeduct,
              oldQty,
              newQty,
              reasonParts.join(' · '),
              source
            )
          );
          return updatedPkg;
        }

        // COUNT mode: replace stock with counted quantity
        const diff = enteredQty - oldQty;
        if (diff === 0) return pkg;

        prodChanged = true;
        const updatedPkg: PackageItem = { ...pkg, quantity: enteredQty };
        updatedPackageMap.set(makeEntryKey(prod.id, pkg.koliId), updatedPkg);
        const baseReason = `Depo Sayım (${oldQty} → ${enteredQty}, Fark: ${formatSigned(diff)})`;
        newLogs.push(
          createLogItem(
            prod,
            updatedPkg,
            'SET_ADJUST',
            diff,
            oldQty,
            enteredQty,
            trimmedNote ? `${baseReason} · ${trimmedNote}` : baseReason,
            source
          )
        );
        return updatedPkg;
      });

      if (!prodChanged) return prod;
      const updatedProd: Product = {
        ...prod,
        packages: nextPackages,
        updatedAt: nowIso,
      };
      updatedProductMap.set(prod.id, updatedProd);
      return updatedProd;
    });

    if (newLogs.length > 0) {
      const nextLogs = [...newLogs.reverse(), ...logsRef.current].slice(0, MAX_LOGS);
      persistProductsAndLogs(nextProducts, nextLogs);

      if (selectedProduct && updatedProductMap.has(selectedProduct.id)) {
        setSelectedProduct(updatedProductMap.get(selectedProduct.id) || null);
        if (selectedPackage) {
          const pkgKey = makeEntryKey(selectedProduct.id, selectedPackage.koliId);
          if (updatedPackageMap.has(pkgKey)) {
            setSelectedPackage(updatedPackageMap.get(pkgKey) || null);
          }
        }
      }
    }

    refreshDraftFlags();
  };

  // Import products and packages from Excel / CSV
  const handleImportProducts = (importedProducts: Product[], mergeMode: 'MERGE' | 'ADD_NEW') => {
    const updatedProducts = [...productsRef.current];
    const importLogs: StockLogItem[] = [];
    const nowIso = new Date().toISOString();

    importedProducts.forEach((preparedProd) => {
      const sanitizedPackages = preparedProd.packages.map((pkg) => ({
        ...pkg,
        barcode: (pkg.barcode || '').trim(),
        quantity: Math.max(0, Number.isFinite(pkg.quantity) ? Math.floor(pkg.quantity) : 0),
      }));
      const cleanProd: Product = {
        ...preparedProd,
        packages: sanitizedPackages,
        updatedAt: nowIso,
      };

      if (mergeMode === 'MERGE') {
        const existingIdx = updatedProducts.findIndex(
          (p) => p.name.trim().toLowerCase() === cleanProd.name.trim().toLowerCase()
        );

        if (existingIdx !== -1) {
          const existing = updatedProducts[existingIdx];
          const mergedPackages = [...existing.packages];

          sanitizedPackages.forEach((newPkg) => {
            const normNewBarcode = normalizeBarcode(newPkg.barcode);
            const existingPkgIdx = mergedPackages.findIndex((p) => {
              const normExistingBarcode = normalizeBarcode(p.barcode);
              const barcodeMatch =
                normExistingBarcode !== '' &&
                normNewBarcode !== '' &&
                normExistingBarcode === normNewBarcode;
              const nameMatch =
                p.name.trim().toLowerCase() === newPkg.name.trim().toLowerCase();
              return barcodeMatch || nameMatch;
            });

            if (existingPkgIdx !== -1) {
              const oldPkg = mergedPackages[existingPkgIdx];
              const oldQty = safeQty(oldPkg.quantity);
              const newQty = newPkg.quantity;
              const updatedPkg: PackageItem = {
                ...oldPkg,
                quantity: newQty,
                barcode: newPkg.barcode || oldPkg.barcode,
              };
              mergedPackages[existingPkgIdx] = updatedPkg;
              const delta = newQty - oldQty;
              if (delta !== 0) {
                importLogs.push(
                  createLogItem(
                    existing,
                    updatedPkg,
                    'SET_ADJUST',
                    delta,
                    oldQty,
                    newQty,
                    `Excel İçe Aktarma (Güncelleme: ${oldQty} → ${newQty})`,
                    'MANUAL'
                  )
                );
              }
            } else {
              const addedPkg: PackageItem = {
                ...newPkg,
                koliIndex: mergedPackages.length + 1,
                koliId: `${existing.id}-koli-${mergedPackages.length + 1}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
              };
              mergedPackages.push(addedPkg);
              if (addedPkg.quantity > 0) {
                importLogs.push(
                  createLogItem(
                    existing,
                    addedPkg,
                    'IN',
                    addedPkg.quantity,
                    0,
                    addedPkg.quantity,
                    'Excel İçe Aktarma (Yeni Koli)',
                    'MANUAL'
                  )
                );
              }
            }
          });

          updatedProducts[existingIdx] = {
            ...existing,
            packages: mergedPackages,
            updatedAt: nowIso,
          };
          return;
        }
      }

      updatedProducts.unshift(cleanProd);
      cleanProd.packages.forEach((pkg) => {
        if (pkg.quantity > 0) {
          importLogs.push(
            createLogItem(
              cleanProd,
              pkg,
              'IN',
              pkg.quantity,
              0,
              pkg.quantity,
              'Excel İçe Aktarma (Yeni Ürün)',
              'MANUAL'
            )
          );
        }
      });
    });

    if (importLogs.length > 0) {
      const nextLogs = [...importLogs.reverse(), ...logsRef.current].slice(0, MAX_LOGS);
      persistProductsAndLogs(updatedProducts, nextLogs);
    } else {
      persistProducts(updatedProducts);
    }
  };

  // Single-pass warehouse analytics cache (avoids recomputing calculateCompleteSet per view/card)
  const productAnalytics = useMemo(() => {
    const statusMap = new Map<
      string,
      {
        setStatus: CompleteSetStatus;
        totalPhysical: number;
        isIncomplete: boolean;
        isReady: boolean;
      }
    >();

    let totalKoliTypes = 0;
    let totalPhysicalKoliCount = 0;
    let totalCompleteSets = 0;
    let incompleteProductsCount = 0;

    for (const prod of products) {
      totalKoliTypes += prod.packages.length;
      const setStatus = calculateCompleteSet(prod);
      let totalPhysical = 0;
      for (const pkg of prod.packages) {
        totalPhysical += Number.isFinite(pkg.quantity) ? Math.max(0, pkg.quantity) : 0;
      }
      const isIncomplete =
        setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0;
      const isReady =
        setStatus.completeSets > 0 && setStatus.missingPackagesToReachMax.length === 0;

      totalPhysicalKoliCount += totalPhysical;
      totalCompleteSets += setStatus.completeSets;
      if (isIncomplete) {
        incompleteProductsCount++;
      }

      statusMap.set(prod.id, { setStatus, totalPhysical, isIncomplete, isReady });
    }

    return {
      statusMap,
      stats: {
        totalProducts: products.length,
        totalKoliTypes,
        totalPhysicalKoliCount,
        totalCompleteSets,
        incompleteProductsCount,
      },
    };
  }, [products]);

  const { statusMap: productStatusMap, stats } = productAnalytics;
  const sharedBarcodeMap = useMemo(() => buildSharedBarcodeMap(products), [products]);

  // Precomputed lowercase search index (rebuilt only when products change, not on every keystroke)
  const searchIndexMap = useMemo(() => {
    const map = new Map<
      string,
      { metaLower: string; barcodeEntries: Array<{ koliId: string; bcLower: string }> }
    >();

    for (const prod of products) {
      const metaParts = [
        prod.name,
        prod.sku || '',
        prod.location || '',
        ...prod.packages.map((pkg) => pkg.name),
      ];
      const barcodeEntries: Array<{ koliId: string; bcLower: string }> = [];
      for (const pkg of prod.packages) {
        const bcLower = (pkg.barcode || '').trim().toLowerCase();
        if (bcLower !== '') {
          barcodeEntries.push({ koliId: pkg.koliId, bcLower });
        }
      }
      map.set(prod.id, {
        metaLower: metaParts.join('\n').toLowerCase(),
        barcodeEntries,
      });
    }

    return map;
  }, [products]);

  // Grouped incomplete products (with ALL boxes sorted by koliIndex)
  const incompleteProductGroups = useMemo(() => {
    const groups: Array<{
      product: Product;
      completeSets: number;
      maxQty: number;
      missingCountTotal: number;
      packages: Array<{
        pkg: PackageItem;
        isMissing: boolean;
        missingCount: number;
        targetQty: number;
      }>;
    }> = [];

    for (const prod of products) {
      const cached = productStatusMap.get(prod.id);
      if (!cached || !cached.isIncomplete) continue;
      const { setStatus } = cached;
      const missingMap = new Map(
        setStatus.missingPackagesToReachMax.map((m) => [m.koliIndex, m])
      );

      const sortedPackages = [...prod.packages]
        .sort((a, b) => a.koliIndex - b.koliIndex)
        .map((pkg) => {
          const missingInfo = missingMap.get(pkg.koliIndex);
          return {
            pkg,
            isMissing: Boolean(missingInfo),
            missingCount: missingInfo?.missingCount ?? 0,
            targetQty: missingInfo?.targetQty ?? setStatus.maxPackageQty,
          };
        });

      groups.push({
        product: prod,
        completeSets: setStatus.completeSets,
        maxQty: setStatus.maxPackageQty,
        missingCountTotal: setStatus.missingPackagesToReachMax.length,
        packages: sortedPackages,
      });
    }

    return groups;
  }, [products, productStatusMap]);

  // Total missing package line count across all incomplete products
  const totalMissingBoxEntries = useMemo(
    () => incompleteProductGroups.reduce((sum, g) => sum + g.missingCountTotal, 0),
    [incompleteProductGroups]
  );

  // Strictly balanced ready-to-ship products (completeSets > 0 && zero missing boxes)
  const readyProductGroups = useMemo(() => {
    const groups: Array<{
      product: Product;
      completeSets: number;
      totalPhysical: number;
      packages: PackageItem[];
    }> = [];

    for (const prod of products) {
      const cached = productStatusMap.get(prod.id);
      if (!cached || !cached.isReady) continue;

      const sortedPackages = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
      groups.push({
        product: prod,
        completeSets: cached.setStatus.completeSets,
        totalPhysical: cached.totalPhysical,
        packages: sortedPackages,
      });
    }

    return groups;
  }, [products, productStatusMap]);

  const liveSelectedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    return products.find((p) => p.id === selectedProduct.id) || selectedProduct;
  }, [products, selectedProduct]);

  const liveSelectedPackage = useMemo(() => {
    if (!selectedPackage) return null;
    if (!liveSelectedProduct) return selectedPackage;
    return (
      liveSelectedProduct.packages.find((pkg) => pkg.koliId === selectedPackage.koliId) ||
      selectedPackage
    );
  }, [liveSelectedProduct, selectedPackage]);

  const deferredSearchTerm = useDeferredValue(searchTerm);
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const deferredNormalizedSearch = deferredSearchTerm.trim().toLowerCase();
  const hasActiveSearch = normalizedSearch.length > 0;

  // Filtered Products + exact barcode-matched box IDs per product (uses precomputed index & status map)
  const searchResults = useMemo(() => {
    if (!deferredNormalizedSearch) return [];

    const results: Array<{
      product: Product;
      matchedKoliIds?: string[];
      setStatus: CompleteSetStatus;
      totalPhysical: number;
    }> = [];

    for (const prod of products) {
      const cached = productStatusMap.get(prod.id);
      if (!cached) continue;
      const { setStatus, totalPhysical, isIncomplete, isReady } = cached;

      const matchesStatus =
        stockStatusFilter === 'ALL' ||
        (stockStatusFilter === 'READY' && isReady) ||
        (stockStatusFilter === 'INCOMPLETE' && isIncomplete);
      if (!matchesStatus) continue;

      const indexed = searchIndexMap.get(prod.id);
      if (!indexed) continue;

      const matchesMeta = indexed.metaLower.includes(deferredNormalizedSearch);
      const matchedKoli: string[] = [];
      const exactKoli: string[] = [];

      for (const entry of indexed.barcodeEntries) {
        if (entry.bcLower === deferredNormalizedSearch) {
          exactKoli.push(entry.koliId);
          matchedKoli.push(entry.koliId);
        } else if (entry.bcLower.includes(deferredNormalizedSearch)) {
          matchedKoli.push(entry.koliId);
        }
      }

      if (!matchesMeta && matchedKoli.length === 0) continue;

      let matchedKoliIds: string[] | undefined;
      if (exactKoli.length > 0) {
        matchedKoliIds = exactKoli;
      } else if (matchedKoli.length > 0 && !matchesMeta) {
        matchedKoliIds = matchedKoli;
      }

      results.push({ product: prod, matchedKoliIds, setStatus, totalPhysical });
    }

    return results;
  }, [
    products,
    productStatusMap,
    searchIndexMap,
    deferredNormalizedSearch,
    stockStatusFilter,
  ]);

  const filteredProducts = useMemo(() => searchResults.map((r) => r.product), [searchResults]);

  const toggleShowAllPackages = useCallback((productId: string) => {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  }, []);

  // Stable refs/callbacks so memoized ProductCards skip unnecessary re-renders
  const handleDeleteProductRef = useRef(handleDeleteProduct);
  handleDeleteProductRef.current = handleDeleteProduct;
  const handleQuickCardAdjustRef = useRef(handleQuickCardAdjust);
  handleQuickCardAdjustRef.current = handleQuickCardAdjust;

  const handleEditProductStable = useCallback((p: Product) => {
    setEditingProduct(p);
    setIsAddModalOpen(true);
  }, []);

  const handleOpenAdjustStable = useCallback((p: Product, pkg?: PackageItem) => {
    setSelectedProduct(p);
    setSelectedPackage(pkg || null);
    setIsAdjustModalOpen(true);
  }, []);

  const handleDeleteProductStable = useCallback((p: Product) => {
    handleDeleteProductRef.current(p);
  }, []);

  const handleQuickCardAdjustStable = useCallback(
    (p: Product, pkg: PackageItem, change: number) => {
      handleQuickCardAdjustRef.current(p, pkg, change);
    },
    []
  );

  return (
    <div className="min-h-screen bg-gray-100/80 text-gray-900 flex flex-col w-full max-w-full overflow-x-hidden">
      {/* Primary Navbar */}
      <Navbar
        onOpenAddProduct={() => {
          setEditingProduct(null);
          setIsAddModalOpen(true);
        }}
        onOpenDeleteManager={() => setIsDeleteModalOpen(true)}
        onOpenShipment={() => setActiveSessionMode('SHIPMENT')}
        onOpenOutbound={() => setActiveSessionMode('OUTBOUND')}
        onOpenStockCount={() => setActiveSessionMode('COUNT')}
        onOpenStockReport={() => setIsStockReportOpen(true)}
        hasShipmentDraft={hasShipmentDraft}
        hasOutboundDraft={hasOutboundDraft}
        hasCountDraft={hasCountDraft}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onOpenExcelImport={() => setIsExcelImportOpen(true)}
      />

      {/* Main Single-View Content Dashboard */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6 overflow-x-hidden min-w-0">
        {cloudSyncError && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="font-medium">{cloudSyncError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void executeCloudSync()}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
              >
                Tekrar Dene
              </button>
              <button
                type="button"
                onClick={() => setCloudSyncError(null)}
                aria-label="Uyarıyı kapat"
                className="p-1 text-amber-700 hover:text-amber-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Minimal Single-Line Warehouse Summary Strip */}
        <section aria-label="Depo Özeti ve İstatistikler">
          <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden grid grid-cols-2 lg:grid-cols-4">
            {/* Item 1: Kayıtlı Ürün & Koli */}
            <div className="px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0 border-r border-b lg:border-b-0 border-gray-200">
              <div className="flex items-center gap-1.5 min-w-0 text-gray-600">
                <Boxes className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="text-xs font-medium truncate">Ürün / Koli</span>
              </div>
              <div className="text-sm font-bold text-gray-900 font-mono tabular-nums whitespace-nowrap shrink-0">
                {stats.totalProducts}
                <span className="text-xs font-medium text-gray-500 ml-1">
                  ({stats.totalKoliTypes})
                </span>
              </div>
            </div>

            {/* Item 2: Sevk Edilebilir Tam Set */}
            <button
              type="button"
              onClick={() => setActiveSection('READY')}
              title={`${stats.totalCompleteSets} tam takım · ${readyProductGroups.length} kolileri tam ürün`}
              className={`px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0 text-left transition cursor-pointer border-b lg:border-b-0 lg:border-r border-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 ${
                activeSection === 'READY'
                  ? 'bg-emerald-50 text-emerald-950'
                  : 'hover:bg-emerald-50/60 text-gray-600'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <PackageCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-xs font-medium truncate">Tam Takım</span>
              </div>
              <div className="text-sm font-bold text-emerald-700 font-mono tabular-nums whitespace-nowrap shrink-0">
                {stats.totalCompleteSets}
                <span className="text-xs font-medium text-emerald-700/75 ml-1">
                  ({readyProductGroups.length})
                </span>
              </div>
            </button>

            {/* Item 3: Toplam Fiziki Koli */}
            <div className="px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0 border-r border-gray-200">
              <div className="flex items-center gap-1.5 min-w-0 text-gray-600">
                <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-xs font-medium truncate">Fiziki Koli</span>
              </div>
              <div className="text-sm font-bold text-gray-900 font-mono tabular-nums whitespace-nowrap shrink-0">
                {stats.totalPhysicalKoliCount}
              </div>
            </div>

            {/* Item 4: Eksik Kolili Ürün */}
            <button
              type="button"
              onClick={() => setActiveSection('MISSING')}
              className={`px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0 text-left transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-500 ${
                activeSection === 'MISSING'
                  ? 'bg-rose-50 text-rose-950'
                  : stats.incompleteProductsCount > 0
                  ? 'bg-rose-50/40 hover:bg-rose-50/80 text-rose-900'
                  : 'hover:bg-gray-50 text-gray-600'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span className="text-xs font-medium truncate">Eksik Kolili</span>
              </div>
              <div
                className={`text-sm font-bold font-mono tabular-nums whitespace-nowrap shrink-0 ${
                  stats.incompleteProductsCount > 0 ? 'text-rose-700' : 'text-gray-900'
                }`}
              >
                {stats.incompleteProductsCount}
              </div>
            </button>
          </div>
        </section>

        {/* Section Navigation Tabs: Arama & Stok / Eksik Koliler */}
        <section aria-label="Bölüm Seçimi">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex items-center bg-gray-200/70 p-1 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setActiveSection('SEARCH')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeSection === 'SEARCH'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Arama ve Stok</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('MISSING')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeSection === 'MISSING'
                    ? 'bg-white text-rose-700 shadow-sm'
                    : incompleteProductGroups.length > 0
                    ? 'text-rose-700 hover:text-rose-800'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Eksik Koliler</span>
                <span className="tabular-nums opacity-80">({incompleteProductGroups.length})</span>
              </button>
            </div>
          </div>
        </section>

        {activeSection === 'SEARCH' ? (
          <>
            {/* Missing Packages Warning Banner */}
            {incompleteProductGroups.length > 0 && (
              <section aria-label="Eksik Koli Uyarısı">
                <div className="bg-rose-50/90 border border-rose-200 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="p-2 bg-rose-100 text-rose-600 rounded-xl shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-rose-900">
                        Depoda eksik koli var
                      </p>
                      <p className="text-xs text-rose-700 mt-0.5 tabular-nums">
                        {incompleteProductGroups.length} üründe toplam {totalMissingBoxEntries} eksik koli kalemi incelenmeyi bekliyor.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('MISSING')}
                    className="min-h-[44px] sm:min-h-[40px] px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Eksik Kolileri Gör</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </section>
            )}

            {/* Minimal Search & Barkod Tara Bar */}
            <section aria-label="Ürün Arama ve Barkod Tarama">
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-gray-200 shadow-sm flex flex-col space-y-3">
            {/* Only Search Input + Barkod Tara */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Mobilya adı, koli tanımı veya barkod ara..."
                  className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl border border-gray-300 bg-gray-50/60 text-sm focus:border-amber-500 focus:bg-white focus:outline-none transition"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition"
                    aria-label="Aramayı temizle"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsQuickScanOpen(true)}
                className="min-h-[44px] px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-gray-950 font-extrabold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Barcode className="w-5 h-5 stroke-[2.5]" />
                <span>Barkod Tara</span>
              </button>
            </div>

            {/* Filters & View Switcher appear only when actively searching */}
            {hasActiveSearch && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center space-x-1 text-xs font-semibold text-gray-500">
                    <Filter className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Filtre:</span>
                  </div>

                  <select
                    value={stockStatusFilter}
                    onChange={(e) =>
                      setStockStatusFilter(e.target.value as 'ALL' | 'READY' | 'INCOMPLETE')
                    }
                    className="min-h-[38px] rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-amber-500 focus:outline-none"
                  >
                    <option value="ALL">Tüm Durumlar</option>
                    <option value="READY">Hazır Tam Set</option>
                    <option value="INCOMPLETE">Eksik Kolili</option>
                  </select>

                  {stockStatusFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => {
                        setStockStatusFilter('ALL');
                      }}
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:text-amber-900 bg-amber-50 rounded-lg border border-amber-200 transition"
                    >
                      Sıfırla
                    </button>
                  )}
                </div>

                {/* Segmented View Switcher */}
                <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200">
                  <button
                    type="button"
                    onClick={() => setViewMode('BOTH')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      viewMode === 'BOTH'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Detaylı</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('PRODUCT_ONLY')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      viewMode === 'PRODUCT_ONLY'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sadece Ürün</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('PACKAGES_ONLY')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      viewMode === 'PACKAGES_ONLY'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Koli Listesi</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Product Search Results */}
        <section aria-label="Arama Sonuçları ve Ürün Listesi">
          {hasActiveSearch && (
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-sm font-extrabold text-gray-800 tracking-wide flex items-center gap-2">
                <span>
                  {viewMode === 'PACKAGES_ONLY'
                    ? 'EŞLEŞEN KOLİ STOKLARI'
                    : 'EŞLEŞEN MOBİLYA TAKIMLARI'}
                </span>
                <span className="text-gray-500 text-xs font-semibold tabular-nums">
                  ·{' '}
                  {viewMode === 'PACKAGES_ONLY'
                    ? searchResults.reduce((sum, { product: p, matchedKoliIds }) => {
                        const isFiltered =
                          matchedKoliIds &&
                          matchedKoliIds.length > 0 &&
                          matchedKoliIds.length < p.packages.length &&
                          !expandedProductIds.has(p.id);
                        return sum + (isFiltered ? matchedKoliIds.length : p.packages.length);
                      }, 0)
                    : searchResults.length}{' '}
                  sonuç
                </span>
              </h2>
            </div>
          )}

          {!hasActiveSearch ? (
            <div className="bg-white rounded-2xl border border-gray-200 px-6 py-12 sm:py-16 text-center shadow-sm">
              <div className="w-12 h-12 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-center mx-auto mb-3.5 text-amber-600">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-gray-900">
                Ürün görmek için arama yapın
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                Mobilya adı, koli tanımı veya barkod yazarak stok arayabilir ya da Barkod Tara ile doğrudan okutabilirsiniz.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center shadow-sm">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                <Boxes className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-gray-800">
                Arama kriterlerine uygun mobilya takımı bulunamadı
              </h3>
              <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                Farklı bir ürün adı veya barkod deneyebilir, filtreleri sıfırlayabilir ya da yeni bir ürün tanımlayabilirsiniz.
              </p>
              <button
                onClick={() => {
                  setSearchTerm('');
                  setStockStatusFilter('ALL');
                }}
                className="min-h-[40px] mt-4 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold rounded-xl transition"
              >
                Aramayı Temizle
              </button>
            </div>
          ) : viewMode === 'PACKAGES_ONLY' ? (
            /* Koli Olarak Gör (Liste Görünümü) */
            <div className="space-y-2.5">
              {searchResults.some(
                ({ product: p, matchedKoliIds }) =>
                  matchedKoliIds && matchedKoliIds.length > 0 && matchedKoliIds.length < p.packages.length
              ) && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                  <span className="text-amber-900 font-semibold">
                    Barkod araması için eşleşen koliler gösteriliyor.
                  </span>
                  <div className="flex items-center gap-2">
                    {searchResults
                      .filter(
                        ({ product: p, matchedKoliIds }) =>
                          matchedKoliIds && matchedKoliIds.length > 0 && matchedKoliIds.length < p.packages.length
                      )
                      .map(({ product: p }) => {
                        const isExpanded = expandedProductIds.has(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleShowAllPackages(p.id)}
                            className="font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                          >
                            {isExpanded
                              ? `${p.name}: Sadece Eşleşen Koli`
                              : `${p.name}: Tüm Kolileri Gör`}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
              <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-sm">
                <div className="overflow-x-auto w-full">
                  <table className="w-full min-w-[620px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                        <th className="p-4">Ürün Adı</th>
                        <th className="p-4">Koli İndeksi</th>
                        <th className="p-4">Koli Tanımı</th>
                        <th className="p-4">Barkod No</th>
                        <th className="p-4 text-center">Stok Durumu</th>
                        <th className="p-4 text-center">Stok Adedi</th>
                        <th className="p-4 text-right">Stok Güncelle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-150">
                      {searchResults.flatMap(({ product: prod, matchedKoliIds, setStatus }) => {
                        const isFiltered =
                          matchedKoliIds &&
                          matchedKoliIds.length > 0 &&
                          matchedKoliIds.length < prod.packages.length &&
                          !expandedProductIds.has(prod.id);
                        const pkgsToShow = isFiltered
                          ? prod.packages.filter((p) => matchedKoliIds.includes(p.koliId))
                          : prod.packages;
                        return pkgsToShow.map((pkg) => {
                          const isMissing = setStatus.missingPackagesToReachMax.some(
                            (m) => m.koliIndex === pkg.koliIndex
                          );
                          return { prod, pkg, setStatus, isMissing };
                        });
                      }).map(({ prod, pkg, isMissing }) => (
                      <tr key={pkg.koliId} className={`hover:bg-gray-50/50 transition-colors ${isMissing ? 'bg-rose-50/20' : ''}`}>
                        <td className="p-4">
                          <div className="font-semibold text-gray-900">{prod.name}</div>
                        </td>
                        <td className="p-4 font-mono font-bold text-gray-700">
                          <span className={`px-2 py-0.5 rounded text-[10px] ${isMissing ? 'bg-rose-100 text-rose-800' : 'bg-gray-100 text-gray-800'}`}>
                            {pkg.koliIndex} / {prod.packages.length}
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-gray-800">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{pkg.name}</span>
                            {(() => {
                              const shared = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                              if (!shared || shared.productCount <= 1) return null;
                              return (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded shrink-0"
                                  title={`Ortak parça (${shared.productNames.join(', ')})`}
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  <span>Ortak · {shared.productCount}</span>
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center space-x-1.5 font-mono text-gray-600">
                            <Barcode className="w-3.5 h-3.5 text-gray-400" />
                            <span>{pkg.barcode}</span>
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          {isMissing ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                              Eksik Koli
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                              Tam / Dengeli
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-center font-black text-sm text-gray-950">
                          {pkg.quantity} adet
                        </td>
                        <td className="p-4 text-right">
                          <div className="inline-flex items-center space-x-1">
                            <button
                              onClick={() => handleQuickCardAdjust(prod, pkg, -1)}
                              disabled={pkg.quantity <= 0}
                              aria-label={`${pkg.name} stokunu 1 azalt`}
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-100 border border-gray-200 text-gray-700 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition"
                              title="-1 Azalt"
                            >
                              -
                            </button>
                            <button
                              onClick={() => handleQuickCardAdjust(prod, pkg, 1)}
                              aria-label={`${pkg.name} stokunu 1 artır`}
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-100 border border-gray-200 text-gray-700 hover:bg-gray-200 transition"
                              title="+1 Ekle"
                            >
                              +
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </div>
            </div>
          ) : viewMode === 'PRODUCT_ONLY' ? (
            /* Sadece Ürün Stoğu Görünümü (Sade Alt Alta Liste) */
            <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-sm">
              <div className="overflow-x-auto w-full">
                <table className="w-full min-w-[620px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                      <th className="p-4">Ürün Adı</th>
                      <th className="p-4">SKU / Kod</th>
                      <th className="p-4 text-center">Koli Yapısı</th>
                      <th className="p-4 text-center">Hazır Tam Takım</th>
                      <th className="p-4 text-center">Toplam Fiziksel Koli</th>
                      <th className="p-4 text-center">Stok Durumu</th>
                      <th className="p-4 text-right">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-150">
                    {searchResults.map(({ product: prod, setStatus, totalPhysical }) => {
                      const hasMissing =
                        setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0;

                      return (
                        <tr key={prod.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="p-4">
                            <div className="font-bold text-gray-900 text-sm">{prod.name}</div>
                          </td>
                          <td className="p-4 font-mono font-medium text-gray-600">
                            {prod.sku || '-'}
                          </td>
                          <td className="p-4 text-center font-semibold text-gray-700">
                            {prod.packages.length} Koli
                          </td>
                          <td className="p-4 text-center">
                            <span
                              className={`text-base font-black ${
                                setStatus.completeSets > 0 && !hasMissing
                                  ? 'text-emerald-700'
                                  : setStatus.completeSets > 0
                                  ? 'text-amber-700'
                                  : 'text-rose-600'
                              }`}
                            >
                              {setStatus.completeSets} Takım
                            </span>
                          </td>
                          <td className="p-4 text-center font-bold text-gray-800">
                            {totalPhysical} adet
                          </td>
                          <td className="p-4 text-center">
                            {setStatus.completeSets > 0 && !hasMissing ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Sevkiyata Hazır
                              </span>
                            ) : hasMissing ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                Eksik Kolili ({setStatus.missingPackagesToReachMax.length} koli eksik)
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                                Stok Yok
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right space-x-1.5">
                            <button
                              onClick={() => {
                                setSelectedProduct(prod);
                                setSelectedPackage(null);
                                setIsAdjustModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-lg border border-gray-200 transition"
                            >
                              Stok / Set Düzenle
                            </button>
                            <button
                              onClick={() => {
                                setEditingProduct(prod);
                                setIsAddModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 bg-gray-900 hover:bg-gray-800 text-amber-400 text-xs font-semibold rounded-lg transition"
                            >
                              Düzenle
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {searchResults.map(({ product: prod, matchedKoliIds, setStatus, totalPhysical }) => (
                <ProductCard
                  key={prod.id}
                  product={prod}
                  viewMode={viewMode}
                  sharedBarcodeMap={sharedBarcodeMap}
                  matchedKoliIds={matchedKoliIds}
                  isShowingAllPackages={expandedProductIds.has(prod.id)}
                  precomputedStatus={setStatus}
                  precomputedTotalBoxes={totalPhysical}
                  onToggleShowAllPackages={toggleShowAllPackages}
                  onEdit={handleEditProductStable}
                  onDelete={handleDeleteProductStable}
                  onOpenAdjust={handleOpenAdjustStable}
                  onQuickAdjust={handleQuickCardAdjustStable}
                />
              ))}
            </div>
          )}
        </section>

          </>
        ) : activeSection === 'READY' ? (
          /* Dedicated Separate Section: Sevke Hazır Ürünler (Yalnızca tam dengeli ve eksik olmayan ürünler) */
          <section aria-label="Sevke Hazır Ürünler">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4 mb-5">
                <div>
                  <h2 className="text-base font-extrabold text-gray-900 tracking-tight flex items-center gap-2">
                    <PackageCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>Sevke Hazır Ürünler (Tam Dengeli)</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Tüm kolileri eşit ve eksik kolisi olmayan, doğrudan sevkiyata hazır ürünler listelenir. Düzenlemek için kart üzerindeki butonu veya ilgili koliyi seçin.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSection('SEARCH')}
                    className="min-h-[40px] px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold rounded-xl border border-gray-200 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Aramaya Dön</span>
                  </button>
                </div>
              </div>

              {readyProductGroups.length === 0 ? (
                <div className="text-center py-10">
                  <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3 text-gray-400 border border-gray-200">
                    <PackageCheck className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-gray-800">
                    Tam dengeli sevke hazır ürün bulunamadı
                  </h3>
                  <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                    Şu anda tüm kolileri eşit miktarda ve en az 1 tam takımı bulunan ürün yok. Eksik kolileri dengelemek için Eksik Koliler bölümünü kontrol edebilirsiniz.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {readyProductGroups.map((group) => (
                    <div
                      key={group.product.id}
                      className="[content-visibility:auto] [contain-intrinsic-size:auto_260px] rounded-2xl border border-emerald-200 bg-emerald-50/25 overflow-hidden flex flex-col"
                    >
                      {/* Product Group Header */}
                      <div className="p-4 bg-white border-b border-emerald-100 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3
                            className="text-sm sm:text-base font-extrabold text-gray-900 truncate"
                            title={group.product.name}
                          >
                            {group.product.name}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600 tabular-nums">
                            <span className="font-bold text-emerald-700">
                              {group.completeSets} Takım Hazır
                            </span>
                            <span className="text-gray-300">·</span>
                            <span>{group.packages.length} Koli Çeşidi</span>
                            <span className="text-gray-300">·</span>
                            <span>Toplam {group.totalPhysical} Koli</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProduct(group.product);
                            setSelectedPackage(null);
                            setIsAdjustModalOpen(true);
                          }}
                          className="min-h-[40px] px-3.5 py-2 bg-gray-900 hover:bg-gray-800 text-amber-400 text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Stok Düzenle
                        </button>
                      </div>

                      {/* All Boxes Sorted */}
                      <div className="p-3 space-y-2 flex-1">
                        {group.packages.map((pkg) => (
                          <button
                            key={pkg.koliId}
                            type="button"
                            onClick={() => {
                              setSelectedProduct(group.product);
                              setSelectedPackage(pkg);
                              setIsAdjustModalOpen(true);
                            }}
                            className="w-full text-left bg-white hover:bg-emerald-50/70 border border-emerald-100 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 transition cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0 tabular-nums">
                                  {pkg.koliIndex}/{group.packages.length}
                                </span>
                                <span className="font-semibold text-gray-900 truncate">
                                  {pkg.name}
                                </span>
                                {(() => {
                                  const shared = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                                  if (!shared || shared.productCount <= 1) return null;
                                  return (
                                    <span
                                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded shrink-0"
                                      title={`Ortak parça (${shared.productNames.join(', ')})`}
                                    >
                                      <Link2 className="w-2.5 h-2.5" />
                                      <span>Ortak · {shared.productCount}</span>
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="text-[11px] text-gray-500 font-mono mt-1 flex items-center gap-1">
                                <Barcode className="w-3 h-3 text-gray-400 shrink-0" />
                                <span className="truncate">{pkg.barcode || 'Barkodsuz'}</span>
                              </div>
                            </div>

                            <div className="text-right shrink-0 tabular-nums">
                              <div className="text-sm font-black text-gray-900 font-mono">
                                {pkg.quantity} adet
                              </div>
                              <div className="text-[11px] font-bold text-emerald-700">
                                Tam / Dengeli
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          /* Dedicated Separate Section: Eksik Koliler Listesi (Ürün Başlığı Altında Tüm Koliler) */
          <section aria-label="Eksik Koliler Listesi">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4 mb-5">
                <div>
                  <h2 className="text-base font-extrabold text-gray-900 tracking-tight flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>Eksik Koliler ve Ürün Bazlı Koli Durumu</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Her eksik ürün kendi başlığı altında tüm kolileriyle sıralanır. Eksik ve tam kolileri karşılaştırabilir, stok düzenlemek için karttaki butona veya ilgili koliye tıklayabilirsiniz.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSection('SEARCH')}
                    className="min-h-[40px] px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold rounded-xl border border-gray-200 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Aramaya Dön</span>
                  </button>
                </div>
              </div>

              {incompleteProductGroups.length === 0 ? (
                <div className="text-center py-10">
                  <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-3 text-emerald-600 border border-emerald-200">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-emerald-800">
                    Harika! Eksik Koli Bulunmamaktadır
                  </h3>
                  <p className="text-xs text-emerald-700/80 mt-1 max-w-md mx-auto">
                    Deponuzdaki tüm mobilya takımlarının koli stokları birbiriyle tam olarak dengeli durumda. Hiçbir takım yarım kalmamıştır.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {incompleteProductGroups.map((group) => (
                      <div
                        key={group.product.id}
                        className="[content-visibility:auto] [contain-intrinsic-size:auto_280px] rounded-2xl border border-rose-200 bg-rose-50/20 overflow-hidden flex flex-col"
                      >
                        {/* Product Heading */}
                        <div className="p-4 bg-white border-b border-rose-100 flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h3
                              className="text-sm sm:text-base font-extrabold text-gray-900 truncate"
                              title={group.product.name}
                            >
                              {group.product.name}
                            </h3>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600 tabular-nums">
                              <span className="font-bold text-rose-700">
                                {group.missingCountTotal > 0
                                  ? `${group.missingCountTotal} Koli Eksik`
                                  : 'Stok Yok (0 Takım)'}
                              </span>
                              <span className="text-gray-300">·</span>
                              <span>{group.packages.length} Koli Toplam</span>
                              <span className="text-gray-300">·</span>
                              <span>{group.completeSets} Hazır Takım</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProduct(group.product);
                              setSelectedPackage(null);
                              setIsAdjustModalOpen(true);
                            }}
                            className="min-h-[40px] px-3.5 py-2 bg-gray-900 hover:bg-gray-800 text-amber-400 text-xs font-bold rounded-xl transition whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Stok Düzenle
                          </button>
                        </div>

                        {/* ALL Boxes for this Product */}
                        <div className="p-3 space-y-2 flex-1">
                          {group.packages.map(({ pkg, isMissing, missingCount, targetQty }) => (
                            <button
                              key={pkg.koliId}
                              type="button"
                              onClick={() => {
                                setSelectedProduct(group.product);
                                setSelectedPackage(pkg);
                                setIsAdjustModalOpen(true);
                              }}
                              className={`w-full text-left rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-3 transition cursor-pointer ${
                                isMissing
                                  ? 'bg-rose-50/90 hover:bg-rose-100/80 border-rose-200'
                                  : 'bg-white hover:bg-emerald-50/60 border-emerald-200/80'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-xs">
                                  <span
                                    className={`font-mono font-bold px-1.5 py-0.5 rounded shrink-0 tabular-nums ${
                                      isMissing
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-emerald-600 text-white'
                                    }`}
                                  >
                                    {pkg.koliIndex}/{group.packages.length}
                                  </span>
                                  <span className="font-semibold text-gray-900 truncate">
                                    {pkg.name}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                      isMissing
                                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    }`}
                                  >
                                    {isMissing ? 'Eksik' : 'Tamam'}
                                  </span>
                                  {(() => {
                                    const shared = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                                    if (!shared || shared.productCount <= 1) return null;
                                    return (
                                      <span
                                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded shrink-0"
                                        title={`Ortak parça (${shared.productNames.join(', ')})`}
                                      >
                                        <Link2 className="w-2.5 h-2.5" />
                                        <span>Ortak · {shared.productCount}</span>
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className="text-[11px] text-gray-500 font-mono mt-1 flex items-center gap-1">
                                  <Barcode className="w-3 h-3 text-gray-400 shrink-0" />
                                  <span className="truncate">{pkg.barcode || 'Barkodsuz'}</span>
                                </div>
                              </div>

                              <div className="text-right shrink-0 tabular-nums">
                                <div className="text-sm font-black text-gray-900 font-mono">
                                  {pkg.quantity} adet
                                </div>
                                {isMissing ? (
                                  <div className="text-[11px] font-bold text-rose-700">
                                    -{missingCount} eksik (Hedef: {targetQty})
                                  </div>
                                ) : (
                                  <div className="text-[11px] font-bold text-emerald-700">
                                    Tamam
                                  </div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-950/90 leading-relaxed">
                    <strong>Depo Notu:</strong> Eksik kolisi bulunan ürünlerin tüm kolileri tek başlık altında sıralanmıştır. Bir ürünün veya tekil kolinin stoğunu güncellemek için üzerine tıklayabilirsiniz.
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* MODALS (lazy-loaded & conditionally mounted for fast startup and low idle memory) */}
      <Suspense fallback={null}>
      {/* 1. Quick Barcode Scanner Modal (iOS Camera & USB/Laser) */}
      {isQuickScanOpen && (
        <QuickScanModal
          isOpen={true}
          onClose={() => setIsQuickScanOpen(false)}
          products={products}
          onScanAction={handleScanAction}
          onReassignSharedScan={handleReassignSharedScan}
          onUndoScan={handleUndoScan}
          onAssignBarcodeToPackage={handleAssignBarcodeToPackage}
          onOpenAddProductWithBarcode={(barcode) => {
            setEditingProduct(null);
            setInitialBarcodeForAdd(barcode);
            setIsAddModalOpen(true);
          }}
          onOpenEditProduct={(prod) => {
            setEditingProduct(prod);
            setIsAddModalOpen(true);
          }}
          onOpenStockAdjust={(prod, pkg) => {
            setSelectedProduct(prod);
            setSelectedPackage(pkg);
            setIsAdjustModalOpen(true);
          }}
        />
      )}

      {/* 2. Add / Edit Furniture Product Modal */}
      {isAddModalOpen && (
        <AddProductModal
          isOpen={true}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingProduct(null);
            setInitialBarcodeForAdd(null);
          }}
          onSave={handleSaveProduct}
          onDelete={handleDeleteProduct}
          editingProduct={editingProduct}
          initialBarcode={initialBarcodeForAdd}
          existingProducts={products}
        />
      )}

      {/* 3. Manual Stock Adjust Modal */}
      {isAdjustModalOpen && (
        <StockAdjustModal
          isOpen={true}
          onClose={() => {
            setIsAdjustModalOpen(false);
            setSelectedProduct(null);
            setSelectedPackage(null);
          }}
          product={liveSelectedProduct}
          selectedPackage={liveSelectedPackage}
          onConfirmAdjustment={handleConfirmAdjustment}
        />
      )}

      {/* 4. Scan & Stock Activity History Modal */}
      {isHistoryOpen && (
        <StockHistoryModal
          isOpen={true}
          onClose={() => setIsHistoryOpen(false)}
          logs={logs}
          onClearHistory={() => {
            persistLogs([]);
          }}
        />
      )}

      {/* 8. Excel & CSV Bulk Import Modal */}
      {isExcelImportOpen && (
        <ExcelImportModal
          isOpen={true}
          onClose={() => setIsExcelImportOpen(false)}
          existingProducts={products}
          onImportProducts={handleImportProducts}
        />
      )}

      {/* 9. Product & Package Delete Manager Modal */}
      {isDeleteModalOpen && (
        <DeleteManagerModal
          isOpen={true}
          onClose={() => setIsDeleteModalOpen(false)}
          products={products}
          onDeleteProducts={handleDeleteProducts}
          onDeletePackages={handleDeletePackages}
        />
      )}

      {/* 10. Sevkiyat Al / Depo Sayım Session Modal */}
      {activeSessionMode && (
        <StockSessionModal
          isOpen={true}
          mode={activeSessionMode}
          products={products}
          onClose={() => {
            setActiveSessionMode(null);
            refreshDraftFlags();
          }}
          onDraftStatusChange={refreshDraftFlags}
          onCommitSession={handleCommitStockSession}
        />
      )}

      {/* 11. Stok Durum Raporu (Tam Takımlar + Eksik Koliler PDF & Yazdır) */}
      {isStockReportOpen && (
        <StockStatusReportModal
          isOpen={true}
          onClose={() => setIsStockReportOpen(false)}
          products={products}
        />
      )}
      </Suspense>
    </div>
  );
}
