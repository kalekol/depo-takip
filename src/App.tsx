import React, { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue, lazy, Suspense } from 'react';
import { Product, PackageItem, StockLogItem, ScanActionType } from './types';
import {
  loadProductsFromStorage,
  saveProductsToStorage,
  loadLogsFromStorage,
  saveLogsToStorage,
  loadCategoriesFromStorage,
} from './lib/storage';
import {
  calculateCompleteSet,
  calculateWarehouseStats,
  buildSharedBarcodeMap,
  normalizeBarcode,
} from './lib/setCalculator';
import { Navbar } from './components/Navbar';
import { ProductCard } from './components/ProductCard';
const QuickScanModal = lazy(() =>
  import('./components/QuickScanModal').then((m) => ({ default: m.QuickScanModal }))
);
const BarcodePrintModal = lazy(() =>
  import('./components/BarcodePrintModal').then((m) => ({ default: m.BarcodePrintModal }))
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
const CategoryManagerModal = lazy(() =>
  import('./components/CategoryManagerModal').then((m) => ({ default: m.CategoryManagerModal }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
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
  Tag,
  History,
  Layers,
  CheckCircle2,
  Package,
  ArrowRight,
  ArrowLeft,
  X,
  Link2,
} from 'lucide-react';

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [logs, setLogs] = useState<StockLogItem[]>([]);
  const [activeSection, setActiveSection] = useState<'SEARCH' | 'MISSING' | 'READY'>('SEARCH');

  // Refs to avoid stale closures in Firestore snapshot callback
  const productsRef = useRef<Product[]>(products);
  const logsRef = useRef<StockLogItem[]>(logs);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  // Search and Filtering
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [stockStatusFilter, setStockStatusFilter] = useState<'ALL' | 'READY' | 'INCOMPLETE'>('ALL');
  const [viewMode, setViewMode] = useState<'BOTH' | 'PRODUCT_ONLY' | 'PACKAGES_ONLY'>('BOTH');
  const [expandedProductIds, setExpandedProductIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setExpandedProductIds(new Set());
  }, [searchTerm]);

  // Modal visibility states
  const [isQuickScanOpen, setIsQuickScanOpen] = useState<boolean>(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState<boolean>(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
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
  const [storedCategories, setStoredCategories] = useState(() => loadCategoriesFromStorage());

  // Selected items for Modals
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedPackage, setSelectedPackage] = useState<PackageItem | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [initialBarcodeForAdd, setInitialBarcodeForAdd] = useState<string | null>(null);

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
          const remoteProducts = bulutData.products || [];
          const remoteLogs = bulutData.logs || [];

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
            setLogs(remoteLogs);
            saveLogsToStorage(remoteLogs);
          }

          isInitialLocal = false;
        } else if (isInitialLocal) {
          // If Firestore is empty initially, seed it with local/demo data
          syncToFirebase(loadedProducts, loadedLogs);
          isInitialLocal = false;
        }
      },
      (error) => {
        console.error('Firebase canlı dinleme hatası:', error);
      }
    );

    return () => unsubscribe();
  }, []);

  // Helper to persist state both to LocalStorage and Firebase Cloud atomically
  const persistProductsAndLogs = (newProducts: Product[], newLogs: StockLogItem[]) => {
    productsRef.current = newProducts;
    logsRef.current = newLogs;
    setProducts(newProducts);
    setLogs(newLogs);
    saveProductsToStorage(newProducts);
    saveLogsToStorage(newLogs);
    syncToFirebase(newProducts, newLogs);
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
    const nextLogs = [logItem, ...logsRef.current].slice(0, 200);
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

    const nextLogs = newLogs.length > 0 ? [...newLogs, ...logsRef.current].slice(0, 200) : logsRef.current;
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
    const nextLogs = [logItem, ...logsRef.current].slice(0, 200);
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
    const nextLogs = [logItem, ...logsRef.current].slice(0, 200);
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
    const nextLogs = [logItem, ...logsRef.current].slice(0, 200);
    persistProductsAndLogs(nextProducts, nextLogs);
  };

  // Confirm manual adjustment from StockAdjustModal (updates only the selected product)
  const handleConfirmAdjustment = (
    productId: string,
    koliId: string,
    changeType: 'ADD' | 'SUBTRACT' | 'SET_EXACT',
    amount: number,
    reason: string
  ): { updatedProduct: Product; newLogs: StockLogItem[] } => {
    const currentProducts = productsRef.current;
    const product = currentProducts.find((p) => p.id === productId);
    if (!product) return { updatedProduct: currentProducts[0], newLogs: logsRef.current };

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
      createdLogs.length > 0 ? [...createdLogs, ...logsRef.current].slice(0, 200) : logsRef.current;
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
        id: 'prod-' + Date.now(),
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
    const nextLogs = [...newLogs, ...logsRef.current].slice(0, 200);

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
    const nextLogs = [...deletionLogs, ...logsRef.current].slice(0, 200);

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
        if (!entry) return pkg;

        const oldQty = pkg.quantity;
        const enteredQty = Math.max(0, Math.floor(entry.qty));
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

        // COUNT mode: replace stock with counted quantity; uncounted stay untouched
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
      const nextLogs = [...newLogs.reverse(), ...logsRef.current].slice(0, 500);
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

  // Export CSV Modal
  const handleExportCSV = () => {
    setIsExportModalOpen(true);
  };

  // Import products and packages from Excel / CSV
  const handleImportProducts = (importedProducts: Product[], mergeMode: 'MERGE' | 'ADD_NEW') => {
    const updatedProducts = [...productsRef.current];

    importedProducts.forEach((preparedProd) => {
      if (mergeMode === 'MERGE') {
        const existingIdx = updatedProducts.findIndex(
          (p) => p.name.trim().toLowerCase() === preparedProd.name.trim().toLowerCase()
        );

        if (existingIdx !== -1) {
          const existing = updatedProducts[existingIdx];
          const mergedPackages = [...existing.packages];

          preparedProd.packages.forEach((newPkg) => {
            const cleanNewBarcode = (newPkg.barcode || '').trim();
            const existingPkgIdx = mergedPackages.findIndex((p) => {
              const cleanExistingBarcode = (p.barcode || '').trim();
              const barcodeMatch =
                cleanExistingBarcode !== '' &&
                cleanNewBarcode !== '' &&
                cleanExistingBarcode === cleanNewBarcode;
              const nameMatch =
                p.name.trim().toLowerCase() === newPkg.name.trim().toLowerCase();
              return barcodeMatch || nameMatch;
            });

            if (existingPkgIdx !== -1) {
              mergedPackages[existingPkgIdx] = {
                ...mergedPackages[existingPkgIdx],
                quantity: newPkg.quantity,
                barcode: cleanNewBarcode || mergedPackages[existingPkgIdx].barcode,
              };
            } else {
              mergedPackages.push({
                ...newPkg,
                koliIndex: mergedPackages.length + 1,
                koliId: `${existing.id}-koli-${mergedPackages.length + 1}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
              });
            }
          });

          updatedProducts[existingIdx] = {
            ...existing,
            category: preparedProd.category || existing.category,
            packages: mergedPackages,
            updatedAt: new Date().toISOString(),
          };
        } else {
          updatedProducts.unshift(preparedProd);
        }
      } else {
        updatedProducts.unshift(preparedProd);
      }
    });

    persistProducts(updatedProducts);
  };

  // Calculate Warehouse Stats
  const stats = useMemo(() => calculateWarehouseStats(products), [products]);
  const sharedBarcodeMap = useMemo(() => buildSharedBarcodeMap(products), [products]);

  // All unique categories for filter
  const categories = useMemo(() => {
    const set = new Set<string>();
    storedCategories.forEach((c) => set.add(c.name));
    products.forEach((p) => set.add(p.category));
    return ['ALL', ...Array.from(set)];
  }, [products, storedCategories]);

  // Grouped incomplete products (with ALL boxes sorted by koliIndex)
  const incompleteProductGroups = useMemo(() => {
    return products
      .map((prod) => {
        const setStatus = calculateCompleteSet(prod);
        const missingMap = new Map(
          setStatus.missingPackagesToReachMax.map((m) => [m.koliIndex, m])
        );
        // Strictly include ONLY products with at least one box in stock (> 0) AND unbalanced/missing boxes
        // Excludes all-zero (0-0-0) products; includes e.g. 2-2-0, 1-0-0, 3-2, 3-6
        const isIncomplete =
          setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0;
        if (!isIncomplete) return null;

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

        return {
          product: prod,
          completeSets: setStatus.completeSets,
          maxQty: setStatus.maxPackageQty,
          missingCountTotal: setStatus.missingPackagesToReachMax.length,
          packages: sortedPackages,
        };
      })
      .filter((group): group is NonNullable<typeof group> => group !== null);
  }, [products]);

  // Total missing package line count across all incomplete products
  const totalMissingBoxEntries = useMemo(
    () => incompleteProductGroups.reduce((sum, g) => sum + g.missingCountTotal, 0),
    [incompleteProductGroups]
  );

  // Strictly balanced ready-to-ship products (completeSets > 0 && zero missing boxes)
  const readyProductGroups = useMemo(() => {
    return products
      .map((prod) => {
        const setStatus = calculateCompleteSet(prod);
        const isStrictlyReady =
          setStatus.completeSets > 0 && setStatus.missingPackagesToReachMax.length === 0;
        if (!isStrictlyReady) return null;

        const sortedPackages = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
        const totalPhysical = sortedPackages.reduce((sum, p) => sum + p.quantity, 0);

        return {
          product: prod,
          completeSets: setStatus.completeSets,
          totalPhysical,
          packages: sortedPackages,
        };
      })
      .filter((group): group is NonNullable<typeof group> => group !== null);
  }, [products]);

  const liveSelectedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    return products.find((p) => p.id === selectedProduct.id) || selectedProduct;
  }, [products, selectedProduct]);

  const deferredSearchTerm = useDeferredValue(searchTerm);
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const deferredNormalizedSearch = deferredSearchTerm.trim().toLowerCase();
  const hasActiveSearch = normalizedSearch.length > 0;

  // Filtered Products + exact barcode-matched box IDs per product
  const searchResults = useMemo(() => {
    if (!deferredNormalizedSearch) return [];

    return products
      .map((prod) => {
        const matchesMeta =
          prod.name.toLowerCase().includes(deferredNormalizedSearch) ||
          (prod.sku || '').toLowerCase().includes(deferredNormalizedSearch) ||
          prod.category.toLowerCase().includes(deferredNormalizedSearch) ||
          (prod.location || '').toLowerCase().includes(deferredNormalizedSearch) ||
          prod.packages.some((pkg) => pkg.name.toLowerCase().includes(deferredNormalizedSearch));

        const matchedBarcodePkgs = prod.packages.filter((pkg) => {
          const bc = (pkg.barcode || '').trim().toLowerCase();
          return bc !== '' && bc.includes(deferredNormalizedSearch);
        });

        const exactBarcodePkgs = prod.packages.filter((pkg) => {
          const bc = (pkg.barcode || '').trim().toLowerCase();
          return bc !== '' && bc === deferredNormalizedSearch;
        });

        const matchesSearch = matchesMeta || matchedBarcodePkgs.length > 0;
        if (!matchesSearch) return null;

        // category match
        const matchesCategory = categoryFilter === 'ALL' || prod.category === categoryFilter;
        if (!matchesCategory) return null;

        // stock status match (uses unified missing-box rule)
        const setStatus = calculateCompleteSet(prod);
        const isIncomplete =
          setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0;

        const matchesStatus =
          stockStatusFilter === 'ALL' ||
          (stockStatusFilter === 'READY' &&
            setStatus.completeSets > 0 &&
            setStatus.missingPackagesToReachMax.length === 0) ||
          (stockStatusFilter === 'INCOMPLETE' && isIncomplete);

        if (!matchesStatus) return null;

        // When searching by a specific box barcode, isolate only matching box(es)
        let matchedKoliIds: string[] | undefined;
        if (exactBarcodePkgs.length > 0) {
          matchedKoliIds = exactBarcodePkgs.map((p) => p.koliId);
        } else if (matchedBarcodePkgs.length > 0 && !matchesMeta) {
          matchedKoliIds = matchedBarcodePkgs.map((p) => p.koliId);
        }

        return { product: prod, matchedKoliIds, setStatus };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [products, deferredNormalizedSearch, categoryFilter, stockStatusFilter]);

  const filteredProducts = useMemo(() => searchResults.map((r) => r.product), [searchResults]);

  const toggleShowAllPackages = (productId: string) => {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-gray-100/80 text-gray-900 flex flex-col w-full max-w-full overflow-x-hidden">
      {/* Primary Navbar */}
      <Navbar
        onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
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
        onExportCSV={handleExportCSV}
        onOpenPrintLabels={() => {
          setSelectedProduct(products[0] || null);
          setSelectedPackage(null);
          setIsPrintModalOpen(true);
        }}
        onOpenExcelImport={() => setIsExcelImportOpen(true)}
      />

      {/* Main Single-View Content Dashboard */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6 overflow-x-hidden min-w-0">
        {/* Minimal Single-Line Warehouse Summary Strip */}
        <section aria-label="Depo Özeti ve İstatistikler">
          <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-gray-200">
            {/* Item 1: Kayıtlı Ürün & Koli */}
            <div className="px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0">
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
              className={`px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0 text-left transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 ${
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
            <div className="px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 min-w-0">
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
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="min-h-[38px] rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-amber-500 focus:outline-none"
                  >
                    <option value="ALL">Tüm Kategoriler</option>
                    {categories
                      .filter((c) => c !== 'ALL')
                      .map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                  </select>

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

                  {(categoryFilter !== 'ALL' || stockStatusFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('ALL');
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
                  setCategoryFilter('ALL');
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
                        <th className="p-4">Kategori / Ürün Adı</th>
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
                          <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wider mt-0.5">{prod.category}</div>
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
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-gray-100 border border-gray-200 text-gray-700 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition"
                              title="-1 Azalt"
                            >
                              -
                            </button>
                            <button
                              onClick={() => handleQuickCardAdjust(prod, pkg, 1)}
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
                      <th className="p-4">Kategori / Ürün Adı</th>
                      <th className="p-4">SKU / Kod</th>
                      <th className="p-4 text-center">Koli Yapısı</th>
                      <th className="p-4 text-center">Hazır Tam Takım</th>
                      <th className="p-4 text-center">Toplam Fiziksel Koli</th>
                      <th className="p-4 text-center">Stok Durumu</th>
                      <th className="p-4 text-right">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-150">
                    {searchResults.map(({ product: prod, setStatus }) => {
                      const totalPhysical = prod.packages.reduce((sum, p) => sum + p.quantity, 0);
                      const hasMissing =
                        setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0;

                      return (
                        <tr key={prod.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="p-4">
                            <div className="font-bold text-gray-900 text-sm">{prod.name}</div>
                            <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mt-0.5">
                              {prod.category}
                            </div>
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
              {searchResults.map(({ product: prod, matchedKoliIds }) => (
                <ProductCard
                  key={prod.id}
                  product={prod}
                  viewMode={viewMode}
                  sharedBarcodeMap={sharedBarcodeMap}
                  matchedKoliIds={matchedKoliIds}
                  isShowingAllPackages={expandedProductIds.has(prod.id)}
                  onToggleShowAllPackages={() => toggleShowAllPackages(prod.id)}
                  onEdit={(p) => {
                    setEditingProduct(p);
                    setIsAddModalOpen(true);
                  }}
                  onDelete={handleDeleteProduct}
                  onOpenAdjust={(p, pkg) => {
                    setSelectedProduct(p);
                    setSelectedPackage(pkg || null);
                    setIsAdjustModalOpen(true);
                  }}
                  onQuickAdjust={handleQuickCardAdjust}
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
                      className="rounded-2xl border border-emerald-200 bg-emerald-50/25 overflow-hidden flex flex-col"
                    >
                      {/* Product Group Header */}
                      <div className="p-4 bg-white border-b border-emerald-100 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 truncate">
                            {group.product.category}
                          </div>
                          <h3
                            className="text-sm sm:text-base font-extrabold text-gray-900 mt-0.5 truncate"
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
                        className="rounded-2xl border border-rose-200 bg-rose-50/20 overflow-hidden flex flex-col"
                      >
                        {/* Product Heading */}
                        <div className="p-4 bg-white border-b border-rose-100 flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 truncate">
                              {group.product.category}
                            </div>
                            <h3
                              className="text-sm sm:text-base font-extrabold text-gray-900 mt-0.5 truncate"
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

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <div>
            <strong>Mobilya Depo & Koli Stok Takip Sistemi</strong> • Çoklu koli mimarisiyle tam takım hesabı
            (Örn: 3 koli = 1 takım)
          </div>
          <div className="flex items-center space-x-4">
            <button
              onClick={() => setIsHistoryOpen(true)}
              className="hover:text-gray-800 transition flex items-center space-x-1"
            >
              <History className="w-3.5 h-3.5" />
              <span>İşlem Tarihçesi</span>
            </button>
            <span>•</span>
            <button
              onClick={() => {
                setSelectedProduct(products[0] || null);
                setSelectedPackage(null);
                setIsPrintModalOpen(true);
              }}
              className="hover:text-gray-800 transition flex items-center space-x-1"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Koli Etiketleri Yazdır</span>
            </button>
          </div>
        </div>
      </footer>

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

      {/* 2. Barcode & Label Print Modal */}
      {isPrintModalOpen && (
        <BarcodePrintModal
          isOpen={true}
          onClose={() => setIsPrintModalOpen(false)}
          products={products}
          selectedProduct={liveSelectedProduct}
          selectedPackage={selectedPackage}
        />
      )}

      {/* 3. Add / Edit Furniture Product Modal */}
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

      {/* 4. Manual Stock Adjust Modal */}
      {isAdjustModalOpen && (
        <StockAdjustModal
          isOpen={true}
          onClose={() => {
            setIsAdjustModalOpen(false);
            setSelectedProduct(null);
            setSelectedPackage(null);
          }}
          product={liveSelectedProduct}
          selectedPackage={selectedPackage}
          onConfirmAdjustment={handleConfirmAdjustment}
        />
      )}

      {/* 5. Scan & Stock Activity History Modal */}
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

      {/* 6. Category Manager Modal */}
      {isCategoryModalOpen && (
        <CategoryManagerModal
          isOpen={true}
          onClose={() => setIsCategoryModalOpen(false)}
          onCategoriesUpdated={(updatedCats) => {
            setStoredCategories(updatedCats);
          }}
        />
      )}

      {/* 7. Export CSV Modal */}
      {isExportModalOpen && (
        <ExportModal
          isOpen={true}
          onClose={() => setIsExportModalOpen(false)}
          products={products}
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
