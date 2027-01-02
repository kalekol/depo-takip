import { Product } from '../types';
import {
  buildSharedBarcodeMap,
  calculateCompleteSet,
  normalizeBarcode,
} from './setCalculator';
import { formatLocalDateSlug } from './storage';

export type SessionMode = 'SHIPMENT' | 'OUTBOUND' | 'COUNT';
export type SessionViewMode = 'PACKAGE_DETAIL' | 'PRODUCT_SUMMARY';
export type CountReconcileMode = 'KEEP_UNCOUNTED' | 'ZERO_UNCOUNTED';
export type SessionCountFilter =
  | 'COUNTED_ONLY'
  | 'UNCOUNTED_ONLY'
  | 'DIFF_ONLY'
  | 'ALL_ITEMS'
  | 'INCOMPLETE_ONLY'
  | 'CLAMP_ZERO_ONLY';
export type OutboundIntegrityStatus = 'COMPLETE' | 'MISSING_BOX' | 'UNBALANCED_QTY';

export interface SessionEntryItem {
  productId: string;
  koliId: string;
  /** SHIPMENT: incoming qty (>= 1). OUTBOUND: requested outbound qty (>= 1). COUNT: counted stock (>= 0). */
  qty: number;
  /** Live stock recorded when the box was first added to this session. */
  snapshotOldQty: number;
  updatedAt: string;
}

export interface SessionDraft {
  mode: SessionMode;
  note: string;
  viewMode: SessionViewMode;
  countReconcileMode?: CountReconcileMode;
  entries: Record<string, SessionEntryItem>;
  createdAt: string;
  updatedAt: string;
}

const DRAFT_STORAGE_KEYS: Record<SessionMode, string> = {
  SHIPMENT: 'mobilya_stok_takip_draft_shipment_v1',
  OUTBOUND: 'mobilya_stok_takip_draft_outbound_v1',
  COUNT: 'mobilya_stok_takip_draft_count_v1',
};

export function makeEntryKey(productId: string, koliId: string): string {
  return `${productId}::${koliId}`;
}

export function createEmptyDraft(mode: SessionMode): SessionDraft {
  const now = new Date().toISOString();
  return {
    mode,
    note: '',
    viewMode: 'PACKAGE_DETAIL',
    ...(mode === 'COUNT' ? { countReconcileMode: 'KEEP_UNCOUNTED' as CountReconcileMode } : {}),
    entries: {},
    createdAt: now,
    updatedAt: now,
  };
}

export function loadSessionDraft(mode: SessionMode): SessionDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEYS[mode]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionDraft>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.entries ||
      typeof parsed.entries !== 'object'
    ) {
      return null;
    }
    const entries: Record<string, SessionEntryItem> = {};
    for (const [key, item] of Object.entries(parsed.entries)) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.productId === 'string' &&
        typeof item.koliId === 'string' &&
        typeof item.qty === 'number' &&
        Number.isFinite(item.qty) &&
        item.qty >= 0
      ) {
        entries[key] = {
          productId: item.productId,
          koliId: item.koliId,
          qty: Math.floor(item.qty),
          snapshotOldQty:
            typeof item.snapshotOldQty === 'number' && Number.isFinite(item.snapshotOldQty)
              ? Math.max(0, Math.floor(item.snapshotOldQty))
              : 0,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
        };
      }
    }
    const hasContent =
      Object.keys(entries).length > 0 ||
      (typeof parsed.note === 'string' && parsed.note.trim().length > 0);
    if (!hasContent) return null;

    const countReconcileMode: CountReconcileMode | undefined =
      mode === 'COUNT'
        ? parsed.countReconcileMode === 'ZERO_UNCOUNTED'
          ? 'ZERO_UNCOUNTED'
          : 'KEEP_UNCOUNTED'
        : undefined;

    return {
      mode,
      note: typeof parsed.note === 'string' ? parsed.note : '',
      viewMode: parsed.viewMode === 'PRODUCT_SUMMARY' ? 'PRODUCT_SUMMARY' : 'PACKAGE_DETAIL',
      ...(countReconcileMode ? { countReconcileMode } : {}),
      entries,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSessionDraft(draft: SessionDraft): void {
  try {
    const hasContent =
      Object.keys(draft.entries).length > 0 || draft.note.trim().length > 0;
    if (!hasContent) {
      localStorage.removeItem(DRAFT_STORAGE_KEYS[draft.mode]);
      return;
    }
    localStorage.setItem(DRAFT_STORAGE_KEYS[draft.mode], JSON.stringify(draft));
  } catch (e) {
    console.warn('Taslak kaydedilemedi:', e);
  }
}

export function clearSessionDraft(mode: SessionMode): void {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEYS[mode]);
  } catch (e) {
    console.warn('Taslak silinemedi:', e);
  }
}

export function hasActiveDraft(mode: SessionMode): boolean {
  const draft = loadSessionDraft(mode);
  if (!draft) return false;
  return Object.keys(draft.entries).length > 0 || draft.note.trim().length > 0;
}

export type PackageRowStatus =
  | 'Eklenecek'
  | 'Düşülecek'
  | "0'a İnecek"
  | 'Eksik Koli'
  | 'Dengesiz Adet'
  | 'Tam Takım'
  | 'Fazla'
  | 'Eksik'
  | 'Eşit'
  | 'Sıfırlanacak'
  | 'Sayılmadı'
  | 'İşlem Yok';

export interface OutboundProductIntegrity {
  productId: string;
  productName: string;
  expectedKoliCount: number;
  includedKoliCount: number;
  missingPackages: Array<{
    koliId: string;
    koliIndex: number;
    name: string;
    liveQty: number;
  }>;
  isQuantityBalanced: boolean;
  minQty: number;
  maxQty: number;
  suggestedFillQty: number;
  integrityStatus: OutboundIntegrityStatus;
}

export interface PackageSessionRow {
  productId: string;
  koliId: string;
  productName: string;
  koliOrder: string;
  koliIndex: number;
  koliName: string;
  barcode: string;
  sharedInfo: string;
  isShared: boolean;
  isCounted: boolean;
  oldQty: number;
  snapshotOldQty: number;
  hasStockDrifted: boolean;
  enteredQty: number | null;
  requestedQty?: number;
  actualChange?: number;
  willClampToZero?: boolean;
  integrityStatus?: OutboundIntegrityStatus;
  newQty: number;
  diff: number;
  statusText: PackageRowStatus;
}

export interface ProductSessionRow {
  productId: string;
  productName: string;
  totalKoliCount: number;
  countedKoliCount: number;
  oldTotal: number;
  newTotal: number;
  diffTotal: number;
  oldCompleteSets: number;
  newCompleteSets: number;
  setDiff: number;
  statusText: PackageRowStatus;
  integrityStatus?: OutboundIntegrityStatus;
  missingPackageNames?: string[];
  totalRequestedOut?: number;
  totalActualOut?: number;
  clampedBoxCount?: number;
  minOutQty?: number;
  maxOutQty?: number;
}

export interface SessionSummaryStats {
  affectedProductCount: number;
  affectedPackageCount: number;
  countedBoxCount: number;
  totalCatalogPackages: number;
  totalIncomingUnits: number;
  totalRequestedOutUnits: number;
  totalOutgoingUnits: number;
  incompleteProductCount: number;
  missingBoxProductCount: number;
  unbalancedProductCount: number;
  clampedBoxCount: number;
  surplusBoxCount: number;
  shortageBoxCount: number;
  equalBoxCount: number;
  uncountedBoxCount: number;
  uncountedWithStockCount: number;
  uncountedStockUnits: number;
  zeroedBoxCount: number;
  netDiffUnits: number;
  driftedBoxCount: number;
}

export interface SessionReportData {
  mode: SessionMode;
  countReconcileMode?: CountReconcileMode;
  note: string;
  generatedAt: string;
  viewMode: SessionViewMode;
  filter: SessionCountFilter;
  packageRows: PackageSessionRow[];
  productRows: ProductSessionRow[];
  stats: SessionSummaryStats;
  incompleteProducts?: OutboundProductIntegrity[];
}

export interface EntrySummary {
  affectedProductCount: number;
  affectedPackageCount: number;
  totalIncomingUnits: number;
  totalRequestedOutUnits: number;
  totalOutgoingUnits: number;
  incompleteProductCount: number;
  clampedBoxCount: number;
  netDiffUnits: number;
}

const getSafeQty = (q: number): number =>
  Number.isFinite(q) ? Math.max(0, Math.floor(q)) : 0;

/**
 * Computes set integrity (missing boxes and unbalanced quantities) for every touched product in OUTBOUND mode.
 */
export function computeOutboundProductIntegrityMap(
  products: Product[],
  draft: SessionDraft
): Map<string, OutboundProductIntegrity> {
  const map = new Map<string, OutboundProductIntegrity>();
  if (draft.mode !== 'OUTBOUND') return map;

  for (const prod of products) {
    const sortedPkgs = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
    if (sortedPkgs.length === 0) continue;

    let includedKoliCount = 0;
    let minQty = Infinity;
    let maxQty = 0;
    const missingPackages: OutboundProductIntegrity['missingPackages'] = [];

    for (const pkg of sortedPkgs) {
      const entry = draft.entries[makeEntryKey(prod.id, pkg.koliId)];
      const qty = entry ? getSafeQty(entry.qty) : 0;
      if (qty > 0) {
        includedKoliCount += 1;
        if (qty < minQty) minQty = qty;
        if (qty > maxQty) maxQty = qty;
      } else {
        missingPackages.push({
          koliId: pkg.koliId,
          koliIndex: pkg.koliIndex,
          name: pkg.name,
          liveQty: getSafeQty(pkg.quantity),
        });
      }
    }

    if (includedKoliCount === 0) continue;

    const hasMissing = missingPackages.length > 0;
    const isQuantityBalanced = !hasMissing && minQty === maxQty;
    const integrityStatus: OutboundIntegrityStatus = hasMissing
      ? 'MISSING_BOX'
      : isQuantityBalanced
      ? 'COMPLETE'
      : 'UNBALANCED_QTY';

    map.set(prod.id, {
      productId: prod.id,
      productName: prod.name,
      expectedKoliCount: sortedPkgs.length,
      includedKoliCount,
      missingPackages,
      isQuantityBalanced,
      minQty: minQty === Infinity ? 0 : minQty,
      maxQty,
      suggestedFillQty: Math.max(1, maxQty),
      integrityStatus,
    });
  }

  return map;
}

/**
 * Lightweight summary for the Entry step.
 */
export function computeEntrySummary(
  packageQtyLookup: Map<string, number>,
  draft: SessionDraft,
  products?: Product[]
): EntrySummary {
  const productSet = new Set<string>();
  let affectedPackageCount = 0;
  let totalIncomingUnits = 0;
  let totalRequestedOutUnits = 0;
  let totalOutgoingUnits = 0;
  let clampedBoxCount = 0;
  let netDiffUnits = 0;
  const isShipment = draft.mode === 'SHIPMENT';
  const isOutbound = draft.mode === 'OUTBOUND';

  for (const [key, entry] of Object.entries(draft.entries)) {
    const rawLiveQty = packageQtyLookup.get(key);
    if (rawLiveQty === undefined) continue;
    const liveQty = getSafeQty(rawLiveQty);
    const entryQty = getSafeQty(entry.qty);
    if ((isShipment || isOutbound) && entryQty <= 0) continue;

    productSet.add(entry.productId);
    affectedPackageCount += 1;
    if (isShipment) {
      totalIncomingUnits += entryQty;
      netDiffUnits += entryQty;
    } else if (isOutbound) {
      const requested = entryQty;
      const actual = Math.min(liveQty, requested);
      totalRequestedOutUnits += requested;
      totalOutgoingUnits += actual;
      netDiffUnits -= actual;
      if (requested > liveQty) clampedBoxCount += 1;
    } else {
      netDiffUnits += entryQty - liveQty;
    }
  }

  let incompleteProductCount = 0;
  if (isOutbound && products && productSet.size > 0) {
    const integrityMap = computeOutboundProductIntegrityMap(products, draft);
    for (const info of integrityMap.values()) {
      if (info.integrityStatus !== 'COMPLETE') incompleteProductCount += 1;
    }
  }

  return {
    affectedProductCount: productSet.size,
    affectedPackageCount,
    totalIncomingUnits,
    totalRequestedOutUnits,
    totalOutgoingUnits,
    incompleteProductCount,
    clampedBoxCount,
    netDiffUnits,
  };
}

/**
 * Single source of truth for Review tables, Excel (.xlsx), PDF Preview, and downloaded PDF.
 */
export function buildSessionReportData(
  products: Product[],
  draft: SessionDraft,
  filter: SessionCountFilter
): SessionReportData {
  const sharedMap = buildSharedBarcodeMap(products);
  const integrityMap = computeOutboundProductIntegrityMap(products, draft);
  const countReconcileMode: CountReconcileMode =
    draft.countReconcileMode === 'ZERO_UNCOUNTED' ? 'ZERO_UNCOUNTED' : 'KEEP_UNCOUNTED';
  const isZeroUncounted = draft.mode === 'COUNT' && countReconcileMode === 'ZERO_UNCOUNTED';

  const allPackageRows: PackageSessionRow[] = [];
  const allProductRows: ProductSessionRow[] = [];
  const incompleteProducts: OutboundProductIntegrity[] = [];

  let affectedProductCount = 0;
  let affectedPackageCount = 0;
  let countedBoxCount = 0;
  let totalCatalogPackages = 0;
  let totalIncomingUnits = 0;
  let totalRequestedOutUnits = 0;
  let totalOutgoingUnits = 0;
  let incompleteProductCount = 0;
  let missingBoxProductCount = 0;
  let unbalancedProductCount = 0;
  let clampedBoxCount = 0;
  let surplusBoxCount = 0;
  let shortageBoxCount = 0;
  let equalBoxCount = 0;
  let uncountedBoxCount = 0;
  let uncountedWithStockCount = 0;
  let uncountedStockUnits = 0;
  let zeroedBoxCount = 0;
  let netDiffUnits = 0;
  let driftedBoxCount = 0;

  for (const prod of products) {
    const sortedPkgs = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
    totalCatalogPackages += sortedPkgs.length;

    const oldCompleteSets = calculateCompleteSet(prod).completeSets;
    const simulatedPackages = sortedPkgs.map((pkg) => ({ ...pkg }));
    const prodIntegrity = integrityMap.get(prod.id);

    let productTouched = false;
    let countedKoliCount = 0;
    let oldTotal = 0;
    let newTotal = 0;
    let prodRequestedOut = 0;
    let prodActualOut = 0;
    let prodClampedCount = 0;
    let prodZeroedCount = 0;

    for (let i = 0; i < sortedPkgs.length; i++) {
      const pkg = sortedPkgs[i];
      const key = makeEntryKey(prod.id, pkg.koliId);
      const entry = draft.entries[key];
      const oldQty = getSafeQty(pkg.quantity);
      const entryQty = entry ? getSafeQty(entry.qty) : 0;
      const safeSnapshotOldQty = entry ? getSafeQty(entry.snapshotOldQty) : oldQty;
      const shared = sharedMap.get(normalizeBarcode(pkg.barcode));
      const isShared = Boolean(shared && shared.productCount > 1);
      const sharedInfo = isShared ? `Ortak (${shared!.productCount} ürün)` : 'Tekil';

      let isCounted = false;
      let enteredQty: number | null = null;
      let requestedQty: number | undefined = undefined;
      let actualChange: number | undefined = undefined;
      let willClampToZero: boolean | undefined = undefined;
      let newQty = oldQty;
      let diff = 0;
      let statusText: PackageRowStatus = 'Sayılmadı';
      let snapshotOldQty = oldQty;
      let hasStockDrifted = false;

      if (draft.mode === 'SHIPMENT') {
        if (entry && entryQty > 0) {
          isCounted = true;
          enteredQty = entryQty;
          diff = entryQty;
          newQty = oldQty + entryQty;
          statusText = 'Eklenecek';
          affectedPackageCount += 1;
          countedBoxCount += 1;
          totalIncomingUnits += entryQty;
          netDiffUnits += entryQty;
          productTouched = true;
          countedKoliCount += 1;
        } else {
          statusText = 'İşlem Yok';
          uncountedBoxCount += 1;
        }
      } else if (draft.mode === 'OUTBOUND') {
        if (entry && entryQty > 0) {
          isCounted = true;
          enteredQty = entryQty;
          requestedQty = entryQty;
          snapshotOldQty = safeSnapshotOldQty;
          hasStockDrifted = safeSnapshotOldQty !== oldQty;
          if (hasStockDrifted) driftedBoxCount += 1;
          actualChange = Math.min(oldQty, requestedQty);
          newQty = Math.max(0, oldQty - requestedQty);
          diff = newQty - oldQty;
          willClampToZero = requestedQty > oldQty;

          if (willClampToZero) {
            statusText = "0'a İnecek";
            clampedBoxCount += 1;
            prodClampedCount += 1;
          } else {
            statusText = 'Düşülecek';
          }

          affectedPackageCount += 1;
          countedBoxCount += 1;
          totalRequestedOutUnits += requestedQty;
          totalOutgoingUnits += actualChange;
          prodRequestedOut += requestedQty;
          prodActualOut += actualChange;
          netDiffUnits += diff;
          productTouched = true;
          countedKoliCount += 1;
        } else {
          statusText = prodIntegrity ? 'Eksik Koli' : 'İşlem Yok';
          uncountedBoxCount += 1;
        }
      } else {
        if (entry) {
          isCounted = true;
          enteredQty = entryQty;
          snapshotOldQty = safeSnapshotOldQty;
          hasStockDrifted = safeSnapshotOldQty !== oldQty;
          if (hasStockDrifted) driftedBoxCount += 1;
          newQty = entryQty;
          diff = newQty - oldQty;
          affectedPackageCount += 1;
          countedBoxCount += 1;
          netDiffUnits += diff;
          productTouched = true;
          countedKoliCount += 1;

          if (diff > 0) {
            statusText = 'Fazla';
            surplusBoxCount += 1;
          } else if (diff < 0) {
            statusText = 'Eksik';
            shortageBoxCount += 1;
          } else {
            statusText = 'Eşit';
            equalBoxCount += 1;
          }
        } else {
          uncountedBoxCount += 1;
          if (oldQty > 0) {
            uncountedWithStockCount += 1;
            uncountedStockUnits += oldQty;
          }
          if (isZeroUncounted) {
            newQty = 0;
            diff = -oldQty;
            if (oldQty > 0) {
              statusText = 'Sıfırlanacak';
              zeroedBoxCount += 1;
              prodZeroedCount += 1;
              affectedPackageCount += 1;
              netDiffUnits += diff;
              productTouched = true;
            } else {
              statusText = 'Sayılmadı';
            }
          } else {
            statusText = 'Sayılmadı';
          }
        }
      }

      simulatedPackages[i].quantity = newQty;
      oldTotal += oldQty;
      newTotal += newQty;

      allPackageRows.push({
        productId: prod.id,
        koliId: pkg.koliId,
        productName: prod.name,
        koliOrder: `${pkg.koliIndex}/${sortedPkgs.length}`,
        koliIndex: pkg.koliIndex,
        koliName: pkg.name,
        barcode: pkg.barcode || '',
        sharedInfo,
        isShared,
        isCounted,
        oldQty,
        snapshotOldQty,
        hasStockDrifted,
        enteredQty,
        requestedQty,
        actualChange,
        willClampToZero,
        integrityStatus: prodIntegrity?.integrityStatus,
        newQty,
        diff,
        statusText,
      });
    }

    if (productTouched) affectedProductCount += 1;

    if (draft.mode === 'OUTBOUND' && prodIntegrity && prodIntegrity.integrityStatus !== 'COMPLETE') {
      incompleteProductCount += 1;
      if (prodIntegrity.integrityStatus === 'MISSING_BOX') missingBoxProductCount += 1;
      else unbalancedProductCount += 1;
      incompleteProducts.push(prodIntegrity);
    }

    const newCompleteSets = calculateCompleteSet({
      ...prod,
      packages: simulatedPackages,
    }).completeSets;
    const diffTotal = newTotal - oldTotal;
    const setDiff = newCompleteSets - oldCompleteSets;

    let prodStatus: PackageRowStatus;
    if (draft.mode === 'SHIPMENT') {
      prodStatus = productTouched ? 'Eklenecek' : 'İşlem Yok';
    } else if (draft.mode === 'OUTBOUND') {
      if (!productTouched) {
        prodStatus = 'İşlem Yok';
      } else if (prodIntegrity?.integrityStatus === 'MISSING_BOX') {
        prodStatus = 'Eksik Koli';
      } else if (prodIntegrity?.integrityStatus === 'UNBALANCED_QTY') {
        prodStatus = 'Dengesiz Adet';
      } else if (prodClampedCount > 0) {
        prodStatus = "0'a İnecek";
      } else {
        prodStatus = 'Tam Takım';
      }
    } else if (countedKoliCount === 0) {
      prodStatus = prodZeroedCount > 0 ? 'Sıfırlanacak' : 'Sayılmadı';
    } else if (diffTotal > 0) {
      prodStatus = 'Fazla';
    } else if (diffTotal < 0) {
      prodStatus = 'Eksik';
    } else {
      prodStatus = 'Eşit';
    }

    allProductRows.push({
      productId: prod.id,
      productName: prod.name,
      totalKoliCount: sortedPkgs.length,
      countedKoliCount,
      oldTotal,
      newTotal,
      diffTotal,
      oldCompleteSets,
      newCompleteSets,
      setDiff,
      statusText: prodStatus,
      integrityStatus: prodIntegrity?.integrityStatus,
      missingPackageNames: prodIntegrity?.missingPackages.map(
        (m) => `Koli ${m.koliIndex} · ${m.name}`
      ),
      totalRequestedOut: draft.mode === 'OUTBOUND' ? prodRequestedOut : undefined,
      totalActualOut: draft.mode === 'OUTBOUND' ? prodActualOut : undefined,
      clampedBoxCount: draft.mode === 'OUTBOUND' ? prodClampedCount : undefined,
      minOutQty: prodIntegrity?.minQty,
      maxOutQty: prodIntegrity?.maxQty,
    });
  }

  const filterPkgRow = (row: PackageSessionRow): boolean => {
    if (filter === 'ALL_ITEMS') return true;
    if (filter === 'COUNTED_ONLY') return row.isCounted;
    if (filter === 'UNCOUNTED_ONLY') return !row.isCounted;
    if (filter === 'INCOMPLETE_ONLY') {
      return Boolean(row.integrityStatus && row.integrityStatus !== 'COMPLETE');
    }
    if (filter === 'CLAMP_ZERO_ONLY') return Boolean(row.willClampToZero);
    return row.diff !== 0;
  };

  const filterProdRow = (row: ProductSessionRow): boolean => {
    if (filter === 'ALL_ITEMS') return true;
    if (filter === 'COUNTED_ONLY') return row.countedKoliCount > 0;
    if (filter === 'UNCOUNTED_ONLY') return row.countedKoliCount < row.totalKoliCount;
    if (filter === 'INCOMPLETE_ONLY') {
      return (
        row.countedKoliCount > 0 &&
        Boolean(row.integrityStatus && row.integrityStatus !== 'COMPLETE')
      );
    }
    if (filter === 'CLAMP_ZERO_ONLY') return (row.clampedBoxCount ?? 0) > 0;
    return row.diffTotal !== 0;
  };

  return {
    mode: draft.mode,
    ...(draft.mode === 'COUNT' ? { countReconcileMode } : {}),
    note: draft.note.trim(),
    generatedAt: new Date().toISOString(),
    viewMode: draft.viewMode,
    filter,
    packageRows: allPackageRows.filter(filterPkgRow),
    productRows: allProductRows.filter(filterProdRow),
    stats: {
      affectedProductCount,
      affectedPackageCount,
      countedBoxCount,
      totalCatalogPackages,
      totalIncomingUnits,
      totalRequestedOutUnits,
      totalOutgoingUnits,
      incompleteProductCount,
      missingBoxProductCount,
      unbalancedProductCount,
      clampedBoxCount,
      surplusBoxCount,
      shortageBoxCount,
      equalBoxCount,
      uncountedBoxCount,
      uncountedWithStockCount,
      uncountedStockUnits,
      zeroedBoxCount,
      netDiffUnits,
      driftedBoxCount,
    },
    incompleteProducts: draft.mode === 'OUTBOUND' ? incompleteProducts : undefined,
  };
}

export function formatSigned(value: number): string {
  if (value > 0) return `+${value}`;
  return String(value);
}

export function formatDateTR(iso: string): string {
  try {
    return new Date(iso).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getFileDateSlug(iso: string): string {
  return formatLocalDateSlug(iso);
}

export function getSessionFilterLabel(filter: SessionCountFilter, mode: SessionMode): string {
  if (filter === 'ALL_ITEMS') return 'Tüm Ürün / Koliler';
  if (filter === 'UNCOUNTED_ONLY') return 'Sadece Sayılmayanlar';
  if (filter === 'INCOMPLETE_ONLY') return 'Eksik / Dengesiz Takımlar';
  if (filter === 'CLAMP_ZERO_ONLY') return "Stok 0'a İnecekler";
  if (filter === 'DIFF_ONLY') {
    return mode === 'COUNT'
      ? 'Sadece Fark Olanlar'
      : mode === 'OUTBOUND'
      ? 'Sadece Çıkanlar'
      : 'Sadece Gelenler';
  }
  return mode === 'COUNT'
    ? 'Sadece Sayılanlar'
    : mode === 'OUTBOUND'
    ? 'Sadece Çıkacaklar'
    : 'Sadece Eklenenler';
}

export async function exportSessionToXLSX(report: SessionReportData): Promise<void> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  const isShipment = report.mode === 'SHIPMENT';
  const isOutbound = report.mode === 'OUTBOUND';
  const modeSlug = isShipment ? 'Sevkiyat_Al' : isOutbound ? 'Sevkiyat_Cikis' : 'Depo_Sayim';
  const viewSlug = report.viewMode === 'PRODUCT_SUMMARY' ? 'Urun_Bazli' : 'Koli_Bazli';
  const dateSlug = getFileDateSlug(report.generatedAt);

  if (report.viewMode === 'PRODUCT_SUMMARY') {
    const sheetData = report.productRows.map((row) =>
      isShipment
        ? {
            'Ürün Adı': row.productName,
            'İşlem Gören / Toplam Koli': `${row.countedKoliCount}/${row.totalKoliCount}`,
            'Mevcut Toplam Koli': row.oldTotal,
            'Gelen Adet (+)': row.diffTotal,
            'Yeni Toplam Koli': row.newTotal,
            'Mevcut Tam Takım': row.oldCompleteSets,
            'Yeni Tam Takım': row.newCompleteSets,
            'Durum': row.statusText,
          }
        : isOutbound
        ? {
            'Ürün Adı': row.productName,
            'Okutulan / Toplam Koli': `${row.countedKoliCount}/${row.totalKoliCount}`,
            'Mevcut Toplam': row.oldTotal,
            'İstenen Çıkış': row.totalRequestedOut ?? 0,
            'Fiili Düşüş (−)': row.totalActualOut ?? 0,
            'Yeni Kalan': row.newTotal,
            'Takım (E→Y)': `${row.oldCompleteSets} → ${row.newCompleteSets}`,
            'Eksik Koli': row.missingPackageNames?.join(', ') || '-',
            'Durum': row.statusText,
          }
        : {
            'Ürün Adı': row.productName,
            'Sayılan / Toplam Koli': `${row.countedKoliCount}/${row.totalKoliCount}`,
            'Eski Toplam Stok': row.oldTotal,
            'Yeni Stok Toplam': row.newTotal,
            'Toplam Fark': row.diffTotal,
            'Eski Tam Takım': row.oldCompleteSets,
            'Yeni Tam Takım': row.newCompleteSets,
            'Takım Farkı': row.setDiff,
            'Durum': row.statusText,
          }
    );

    const worksheet = XLSX.utils.json_to_sheet(sheetData);
    worksheet['!cols'] = isShipment
      ? [
          { wch: 36 },
          { wch: 22 },
          { wch: 18 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
          { wch: 14 },
          { wch: 14 },
        ]
      : isOutbound
      ? [
          { wch: 34 },
          { wch: 20 },
          { wch: 14 },
          { wch: 14 },
          { wch: 14 },
          { wch: 12 },
          { wch: 14 },
          { wch: 28 },
          { wch: 16 },
        ]
      : [
          { wch: 36 },
          { wch: 20 },
          { wch: 16 },
          { wch: 18 },
          { wch: 12 },
          { wch: 14 },
          { wch: 14 },
          { wch: 12 },
          { wch: 14 },
        ];
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      isShipment ? 'Sevkiyat_Urun' : isOutbound ? 'Cikis_Urun' : 'Sayim_Urun'
    );
  } else {
    const sheetData = report.packageRows.map((row) =>
      isShipment
        ? {
            'Ürün Adı': row.productName,
            'Koli Sırası': row.koliOrder,
            'Koli Adı': row.koliName,
            'Barkod': row.barcode,
            'Parça Tipi': row.sharedInfo,
            'Mevcut Stok': row.oldQty,
            'Gelen Adet (+)': row.enteredQty ?? 0,
            'Yeni Stok': row.newQty,
            'Durum': row.statusText,
          }
        : isOutbound
        ? {
            'Ürün Adı': row.productName,
            'Koli Sırası': row.koliOrder,
            'Koli Adı': row.koliName,
            'Barkod': row.barcode,
            'Parça Tipi': row.sharedInfo,
            'Mevcut Stok': row.oldQty,
            'İstenen Çıkış': row.requestedQty ?? 0,
            'Fiili Düşüş (−)': row.actualChange ?? 0,
            'Kalan Stok': row.newQty,
            'Durum': row.statusText,
          }
        : {
            'Ürün Adı': row.productName,
            'Koli Sırası': row.koliOrder,
            'Koli Adı': row.koliName,
            'Barkod': row.barcode,
            'Parça Tipi': row.sharedInfo,
            'Eski Stok': row.oldQty,
            'Yeni Stok': row.newQty,
            'Fark': row.diff,
            'Durum': row.statusText,
          }
    );

    const worksheet = XLSX.utils.json_to_sheet(sheetData);
    // Force barcode column (D / index 3) to string so Excel preserves long numbers
    if (worksheet['!ref']) {
      const range = XLSX.utils.decode_range(worksheet['!ref']);
      for (let r = range.s.r + 1; r <= range.e.r; r++) {
        const cellAddr = XLSX.utils.encode_cell({ r, c: 3 });
        const cell = worksheet[cellAddr];
        if (cell) {
          cell.t = 's';
          cell.v = String(cell.v ?? '');
          cell.z = '@';
        }
      }
    }
    worksheet['!cols'] = isOutbound
      ? [
          { wch: 32 },
          { wch: 11 },
          { wch: 24 },
          { wch: 18 },
          { wch: 16 },
          { wch: 12 },
          { wch: 14 },
          { wch: 14 },
          { wch: 12 },
          { wch: 16 },
        ]
      : [
          { wch: 32 },
          { wch: 11 },
          { wch: 24 },
          { wch: 18 },
          { wch: 16 },
          { wch: 12 },
          { wch: 14 },
          { wch: 12 },
          { wch: 14 },
        ];
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      isShipment ? 'Sevkiyat_Koli' : isOutbound ? 'Cikis_Koli' : 'Sayim_Koli'
    );
  }

  XLSX.writeFile(workbook, `${modeSlug}_${viewSlug}_${dateSlug}.xlsx`);
}

interface PdfColumnDef {
  header: string;
  width: number;
  align: 'left' | 'right' | 'center';
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const safe = String(text ?? '');
  if (ctx.measureText(safe).width <= maxWidth) return safe;
  let clipped = safe;
  while (clipped.length > 1 && ctx.measureText(clipped + '…').width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped + '…';
}

export type PdfOrientation = 'landscape' | 'portrait';

export async function exportSessionToPDF(
  report: SessionReportData,
  orientation: PdfOrientation = 'landscape'
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const isShipment = report.mode === 'SHIPMENT';
  const isOutbound = report.mode === 'OUTBOUND';
  const isProductView = report.viewMode === 'PRODUCT_SUMMARY';
  const accentHex = isShipment ? '#059669' : isOutbound ? '#E11D48' : '#2563EB';
  const titleText = isShipment
    ? 'Sevkiyat Kabul Raporu'
    : isOutbound
    ? 'Sevkiyat Çıkış Raporu'
    : 'Depo Sayım ve Fark Raporu';

  const columns: PdfColumnDef[] = isProductView
    ? isShipment
      ? [
          { header: 'Ürün Adı', width: 0.36, align: 'left' },
          { header: 'Koli', width: 0.1, align: 'center' },
          { header: 'Mevcut', width: 0.1, align: 'right' },
          { header: 'Gelen (+)', width: 0.1, align: 'right' },
          { header: 'Yeni Toplam', width: 0.11, align: 'right' },
          { header: 'Takım (E→Y)', width: 0.13, align: 'center' },
          { header: 'Durum', width: 0.1, align: 'center' },
        ]
      : isOutbound
      ? [
          { header: 'Ürün Adı', width: 0.33, align: 'left' },
          { header: 'Koli', width: 0.09, align: 'center' },
          { header: 'Mevcut', width: 0.09, align: 'right' },
          { header: 'İstenen', width: 0.09, align: 'right' },
          { header: 'Düşülen (−)', width: 0.1, align: 'right' },
          { header: 'Kalan', width: 0.08, align: 'right' },
          { header: 'Takım (E→Y)', width: 0.11, align: 'center' },
          { header: 'Durum', width: 0.11, align: 'center' },
        ]
      : [
          { header: 'Ürün Adı', width: 0.33, align: 'left' },
          { header: 'Sayılan Koli', width: 0.1, align: 'center' },
          { header: 'Eski Stok', width: 0.09, align: 'right' },
          { header: 'Yeni Stok', width: 0.1, align: 'right' },
          { header: 'Fark', width: 0.09, align: 'right' },
          { header: 'Takım (E→Y)', width: 0.12, align: 'center' },
          { header: 'Takım Fark', width: 0.08, align: 'right' },
          { header: 'Durum', width: 0.09, align: 'center' },
        ]
    : isShipment
    ? [
        { header: 'Ürün Adı', width: 0.2, align: 'left' },
        { header: 'Koli', width: 0.17, align: 'left' },
        { header: 'Barkod', width: 0.14, align: 'left' },
        { header: 'Tip', width: 0.11, align: 'center' },
        { header: 'Mevcut', width: 0.08, align: 'right' },
        { header: 'Gelen (+)', width: 0.09, align: 'right' },
        { header: 'Yeni Stok', width: 0.09, align: 'right' },
        { header: 'Durum', width: 0.12, align: 'center' },
      ]
    : isOutbound
    ? [
        { header: 'Ürün Adı', width: 0.19, align: 'left' },
        { header: 'Koli', width: 0.16, align: 'left' },
        { header: 'Barkod', width: 0.13, align: 'left' },
        { header: 'Mevcut', width: 0.08, align: 'right' },
        { header: 'İstenen', width: 0.08, align: 'right' },
        { header: 'Düşülen (−)', width: 0.1, align: 'right' },
        { header: 'Kalan', width: 0.08, align: 'right' },
        { header: 'Durum', width: 0.18, align: 'center' },
      ]
    : [
        { header: 'Ürün Adı', width: 0.19, align: 'left' },
        { header: 'Koli', width: 0.16, align: 'left' },
        { header: 'Barkod', width: 0.14, align: 'left' },
        { header: 'Tip', width: 0.11, align: 'center' },
        { header: 'Eski Stok', width: 0.07, align: 'right' },
        { header: 'Yeni Stok', width: 0.09, align: 'right' },
        { header: 'Fark', width: 0.08, align: 'right' },
        { header: 'Durum', width: 0.16, align: 'center' },
      ];

  interface PdfRowData {
    cells: string[];
    highlightCol?: number;
    highlightColor?: string;
    muted?: boolean;
  }

  const rows: PdfRowData[] = isProductView
    ? report.productRows.map((row) =>
        isShipment
          ? {
              cells: [
                row.productName,
                `${row.countedKoliCount}/${row.totalKoliCount}`,
                String(row.oldTotal),
                row.diffTotal > 0 ? `+${row.diffTotal}` : '0',
                String(row.newTotal),
                `${row.oldCompleteSets} → ${row.newCompleteSets}`,
                row.statusText,
              ],
              highlightCol: 3,
              highlightColor: row.diffTotal > 0 ? '#059669' : '#64748B',
              muted: row.countedKoliCount === 0,
            }
          : isOutbound
          ? {
              cells: [
                row.productName,
                `${row.countedKoliCount}/${row.totalKoliCount}`,
                String(row.oldTotal),
                String(row.totalRequestedOut ?? 0),
                row.totalActualOut ? `−${row.totalActualOut}` : '0',
                String(row.newTotal),
                `${row.oldCompleteSets} → ${row.newCompleteSets}`,
                row.statusText,
              ],
              highlightCol: 4,
              highlightColor: row.totalActualOut ? '#E11D48' : '#64748B',
              muted: row.countedKoliCount === 0,
            }
          : {
              cells: [
                row.productName,
                `${row.countedKoliCount}/${row.totalKoliCount}`,
                String(row.oldTotal),
                String(row.newTotal),
                formatSigned(row.diffTotal),
                `${row.oldCompleteSets} → ${row.newCompleteSets}`,
                formatSigned(row.setDiff),
                row.statusText,
              ],
              highlightCol: 4,
              highlightColor:
                row.diffTotal > 0
                  ? '#059669'
                  : row.diffTotal < 0
                  ? '#DC2626'
                  : '#64748B',
              muted: row.countedKoliCount === 0 && row.diffTotal === 0,
            }
      )
    : report.packageRows.map((row) =>
        isShipment
          ? {
              cells: [
                row.productName,
                `${row.koliOrder} · ${row.koliName}`,
                row.barcode || '-',
                row.isShared ? row.sharedInfo : 'Tekil',
                String(row.oldQty),
                row.enteredQty ? `+${row.enteredQty}` : '0',
                String(row.newQty),
                row.statusText,
              ],
              highlightCol: 5,
              highlightColor: row.enteredQty ? '#059669' : '#64748B',
              muted: !row.isCounted,
            }
          : isOutbound
          ? {
              cells: [
                row.productName,
                `${row.koliOrder} · ${row.koliName}`,
                row.barcode || '-',
                String(row.oldQty),
                String(row.requestedQty ?? 0),
                row.actualChange ? `−${row.actualChange}` : '0',
                String(row.newQty),
                row.statusText,
              ],
              highlightCol: 5,
              highlightColor: row.willClampToZero
                ? '#C2410C'
                : row.actualChange
                ? '#E11D48'
                : '#64748B',
              muted: !row.isCounted,
            }
          : {
              cells: [
                row.productName,
                `${row.koliOrder} · ${row.koliName}`,
                row.barcode || '-',
                row.isShared ? row.sharedInfo : 'Tekil',
                String(row.oldQty),
                String(row.newQty),
                formatSigned(row.diff),
                row.statusText,
              ],
              highlightCol: 6,
              highlightColor:
                row.diff > 0
                  ? '#059669'
                  : row.diff < 0
                  ? '#DC2626'
                  : !row.isCounted
                  ? '#94A3B8'
                  : '#64748B',
              muted: !row.isCounted && row.diff === 0,
            }
      );

  const isPortrait = orientation === 'portrait';
  const PAGE_W = isPortrait ? 1170 : 1654;
  const PAGE_H = isPortrait ? 1654 : 1170;
  const MM_W = isPortrait ? 210 : 297;
  const MM_H = isPortrait ? 297 : 210;
  const MARGIN_X = isPortrait ? 44 : 58;
  const TABLE_W = PAGE_W - MARGIN_X * 2;
  const FOOTER_Y = PAGE_H - 36;
  const HEADER_ROW_H = isPortrait ? 38 : 40;
  const BODY_ROW_H = isPortrait ? 36 : 38;
  const FONT_FAMILY =
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const MONO_FAMILY =
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const isZeroUncounted =
    report.mode === 'COUNT' && report.countReconcileMode === 'ZERO_UNCOUNTED';

  const summaryItems = isShipment
    ? [
        { label: 'Etkilenen Ürün', value: `${report.stats.affectedProductCount}` },
        { label: 'Etkilenen Koli', value: `${report.stats.affectedPackageCount}` },
        { label: 'Toplam Gelen', value: `+${report.stats.totalIncomingUnits}` },
        { label: 'Görünüm', value: isProductView ? 'Ürün Bazlı' : 'Koli Bazlı' },
      ]
    : isOutbound
    ? [
        { label: 'Çıkacak Ürün', value: `${report.stats.affectedProductCount}` },
        { label: 'Çıkacak Koli', value: `${report.stats.affectedPackageCount}` },
        { label: 'Fiili Düşüş', value: `−${report.stats.totalOutgoingUnits}` },
        { label: 'Eksik / Dengesiz', value: `${report.stats.incompleteProductCount}` },
        { label: "0'a İnecek", value: `${report.stats.clampedBoxCount}` },
      ]
    : [
        { label: 'Sayılan', value: `${report.stats.countedBoxCount}` },
        { label: 'Sayılmayan', value: `${report.stats.uncountedBoxCount}` },
        { label: 'Fazla (+)', value: `${report.stats.surplusBoxCount}` },
        { label: 'Eksik (−)', value: `${report.stats.shortageBoxCount}` },
        { label: 'Eşit (0)', value: `${report.stats.equalBoxCount}` },
        { label: 'Net Fark', value: formatSigned(report.stats.netDiffUnits) },
      ];

  const hasOutboundWarning =
    isOutbound &&
    (report.stats.incompleteProductCount > 0 || report.stats.clampedBoxCount > 0);
  const hasCountZeroWarning = isZeroUncounted && report.stats.zeroedBoxCount > 0;
  const stripRowsCount = isPortrait && summaryItems.length > 4 ? 2 : 1;
  const STRIP_H = stripRowsCount === 2 ? 72 : 42;
  const FIRST_PAGE_TABLE_TOP =
    (isPortrait ? 114 : 112) +
    (report.note ? 42 : 0) +
    (hasOutboundWarning || hasCountZeroWarning ? 42 : 0) +
    STRIP_H +
    18;
  const NEXT_PAGE_TABLE_TOP = 92;
  const MAX_TABLE_BOTTOM = PAGE_H - 64;

  const page1RowsCap = Math.max(
    1,
    Math.floor((MAX_TABLE_BOTTOM - FIRST_PAGE_TABLE_TOP - HEADER_ROW_H) / BODY_ROW_H)
  );
  const nextPageRowsCap = Math.max(
    1,
    Math.floor((MAX_TABLE_BOTTOM - NEXT_PAGE_TABLE_TOP - HEADER_ROW_H) / BODY_ROW_H)
  );

  const chunks: PdfRowData[][] = [];
  if (rows.length === 0) {
    chunks.push([]);
  } else {
    let offset = 0;
    chunks.push(rows.slice(offset, offset + page1RowsCap));
    offset += page1RowsCap;
    while (offset < rows.length) {
      chunks.push(rows.slice(offset, offset + nextPageRowsCap));
      offset += nextPageRowsCap;
    }
  }

  const totalPages = chunks.length;
  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const formattedDate = formatDateTR(report.generatedAt);
  const filterLabel = getSessionFilterLabel(report.filter, report.mode);

  chunks.forEach((pageRows, pageIndex) => {
    if (pageIndex > 0) pdf.addPage('a4', orientation);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, PAGE_W, 8);

    if (pageIndex === 0) {
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${isPortrait ? 26 : 30}px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(titleText, MARGIN_X, 34);

      ctx.fillStyle = '#475569';
      ctx.font = `500 ${isPortrait ? 14 : 16}px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillText(`Tarih: ${formattedDate}`, PAGE_W - MARGIN_X, 36);
      ctx.font = `400 ${isPortrait ? 13 : 15}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(
        `${isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'} · ${filterLabel}`,
        PAGE_W - MARGIN_X,
        60
      );

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = `400 ${isPortrait ? 13 : 15}px ${FONT_FAMILY}`;
      const descText = isShipment
        ? 'Onay sonrasında gelen adetler mevcut stoka eklenecektir.'
        : isOutbound
        ? 'Onay sonrasında listelenen adetler stoktan düşülecektir; yetersiz stok 0 yapılır.'
        : isZeroUncounted
        ? 'Tam sayım modu: Sayılan koliler güncellenir, sayılmayan tüm eski stoklar 0 yapılır.'
        : 'Onay sonrasında sayılan kolilerin stoku yeni sayıma güncellenecektir; sayılmayanlar korunur.';
      ctx.fillText(
        truncateText(ctx, descText, TABLE_W - (isPortrait ? 250 : 320)),
        MARGIN_X,
        70
      );

      let cursorY = isPortrait ? 110 : 108;
      if (report.note) {
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.fillRect(MARGIN_X, cursorY, TABLE_W, 34);
        ctx.strokeRect(MARGIN_X, cursorY, TABLE_W, 34);
        ctx.fillStyle = '#334155';
        ctx.font = `600 13px ${FONT_FAMILY}`;
        ctx.textBaseline = 'middle';
        ctx.fillText('Belge / Not:', MARGIN_X + 12, cursorY + 17);
        ctx.font = `400 13px ${FONT_FAMILY}`;
        ctx.fillText(
          truncateText(ctx, report.note, TABLE_W - 130),
          MARGIN_X + 104,
          cursorY + 17
        );
        cursorY += 42;
      }

      if (hasOutboundWarning) {
        ctx.fillStyle = '#FFF7ED';
        ctx.strokeStyle = '#FDBA74';
        ctx.lineWidth = 1;
        ctx.fillRect(MARGIN_X, cursorY, TABLE_W, 34);
        ctx.strokeRect(MARGIN_X, cursorY, TABLE_W, 34);
        ctx.fillStyle = '#9A3412';
        ctx.font = `600 13px ${FONT_FAMILY}`;
        ctx.textBaseline = 'middle';
        const warnParts: string[] = [];
        if (report.stats.incompleteProductCount > 0) {
          warnParts.push(
            `${report.stats.incompleteProductCount} üründe eksik koli / dengesiz adet`
          );
        }
        if (report.stats.clampedBoxCount > 0) {
          warnParts.push(`${report.stats.clampedBoxCount} koli 0'a inecek`);
        }
        ctx.fillText(
          truncateText(ctx, `Uyarı: ${warnParts.join(' · ')}`, TABLE_W - 24),
          MARGIN_X + 12,
          cursorY + 17
        );
        cursorY += 42;
      } else if (hasCountZeroWarning) {
        ctx.fillStyle = '#FFF1F2';
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 1;
        ctx.fillRect(MARGIN_X, cursorY, TABLE_W, 34);
        ctx.strokeRect(MARGIN_X, cursorY, TABLE_W, 34);
        ctx.fillStyle = '#9F1239';
        ctx.font = `600 13px ${FONT_FAMILY}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(
          truncateText(
            ctx,
            `Kıyas Uyarısı: Sayılmayan ${report.stats.zeroedBoxCount} kolideki toplam ${report.stats.uncountedStockUnits} adet eski stok 0 olarak güncellenecektir.`,
            TABLE_W - 24
          ),
          MARGIN_X + 12,
          cursorY + 17
        );
        cursorY += 42;
      }

      // Thin single-line inline summary strip (wraps cleanly into 2 rows only for 5 items in portrait)
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.fillRect(MARGIN_X, cursorY, TABLE_W, STRIP_H);
      ctx.strokeRect(MARGIN_X, cursorY, TABLE_W, STRIP_H);

      const perRow = stripRowsCount === 2 ? Math.ceil(summaryItems.length / 2) : summaryItems.length;
      const rowH = STRIP_H / stripRowsCount;

      if (stripRowsCount === 2) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, cursorY + rowH);
        ctx.lineTo(MARGIN_X + TABLE_W, cursorY + rowH);
        ctx.stroke();
      }

      summaryItems.forEach((item, idx) => {
        const rIdx = Math.floor(idx / perRow);
        const cIdx = idx % perRow;
        const rowItemCount =
          rIdx === stripRowsCount - 1
            ? summaryItems.length - rIdx * perRow
            : perRow;
        const itemW = TABLE_W / Math.max(1, rowItemCount);
        const cx = MARGIN_X + cIdx * itemW;
        const cy = cursorY + rIdx * rowH;

        if (cIdx > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(cx, cy + 7);
          ctx.lineTo(cx, cy + rowH - 7);
          ctx.stroke();
        }

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#64748B';
        ctx.font = `500 ${isPortrait ? 12 : 13}px ${FONT_FAMILY}`;
        ctx.fillText(truncateText(ctx, item.label, itemW * 0.62), cx + 14, cy + rowH / 2);

        ctx.textAlign = 'right';
        ctx.fillStyle = idx === summaryItems.length - 1 ? accentHex : '#0F172A';
        ctx.font = `700 ${isPortrait ? 15 : 16}px ${MONO_FAMILY}`;
        ctx.fillText(item.value, cx + itemW - 14, cy + rowH / 2);
      });
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${isPortrait ? 20 : 22}px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${titleText} (Devam)`, MARGIN_X, 34);

      ctx.fillStyle = '#64748B';
      ctx.font = `400 ${isPortrait ? 13 : 14}px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillText(
        `${formattedDate} · ${isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'}`,
        PAGE_W - MARGIN_X,
        38
      );
    }

    let y = pageIndex === 0 ? FIRST_PAGE_TABLE_TOP : NEXT_PAGE_TABLE_TOP;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(MARGIN_X, y, TABLE_W, HEADER_ROW_H);

    ctx.font = `600 ${isPortrait ? 12 : 14}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';

    let x = MARGIN_X;
    const pad = isPortrait ? 8 : 11;
    columns.forEach((col) => {
      const colW = col.width * TABLE_W;
      ctx.textAlign = col.align;
      const textX =
        col.align === 'left'
          ? x + pad
          : col.align === 'right'
          ? x + colW - pad
          : x + colW / 2;
      ctx.fillText(truncateText(ctx, col.header, colW - pad * 2), textX, y + HEADER_ROW_H / 2);
      x += colW;
    });

    y += HEADER_ROW_H;

    if (pageRows.length === 0) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(MARGIN_X, y, TABLE_W, 84);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN_X, y, TABLE_W, 84);
      ctx.fillStyle = '#64748B';
      ctx.font = `500 ${isPortrait ? 14 : 16}px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText('Seçilen filtreye uygun kayıt bulunamadı.', PAGE_W / 2, y + 42);
    } else {
      pageRows.forEach((row, rIdx) => {
        ctx.fillStyle = rIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
        ctx.fillRect(MARGIN_X, y, TABLE_W, BODY_ROW_H);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, y + BODY_ROW_H);
        ctx.lineTo(MARGIN_X + TABLE_W, y + BODY_ROW_H);
        ctx.stroke();

        let cellX = MARGIN_X;
        columns.forEach((col, cIdx) => {
          const colW = col.width * TABLE_W;
          const isNumericCol = col.align === 'right' || col.header === 'Barkod';
          const fontSize = isPortrait ? 12 : 14;
          ctx.font = isNumericCol
            ? `${cIdx === row.highlightCol ? '700' : '500'} ${fontSize}px ${MONO_FAMILY}`
            : `${cIdx === 0 ? '600' : '400'} ${fontSize}px ${FONT_FAMILY}`;

          if (cIdx === row.highlightCol && row.highlightColor) {
            ctx.fillStyle = row.highlightColor;
          } else if (row.muted) {
            ctx.fillStyle = '#94A3B8';
          } else {
            ctx.fillStyle = cIdx === 0 ? '#0F172A' : '#334155';
          }

          ctx.textAlign = col.align;
          const textX =
            col.align === 'left'
              ? cellX + pad
              : col.align === 'right'
              ? cellX + colW - pad
              : cellX + colW / 2;

          ctx.fillText(
            truncateText(ctx, row.cells[cIdx] ?? '', colW - pad * 2),
            textX,
            y + BODY_ROW_H / 2
          );
          cellX += colW;
        });

        y += BODY_ROW_H;
      });
    }

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      MARGIN_X,
      pageIndex === 0 ? FIRST_PAGE_TABLE_TOP : NEXT_PAGE_TABLE_TOP,
      TABLE_W,
      Math.max(HEADER_ROW_H + 38, y - (pageIndex === 0 ? FIRST_PAGE_TABLE_TOP : NEXT_PAGE_TABLE_TOP))
    );

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, FOOTER_Y - 16);
    ctx.lineTo(PAGE_W - MARGIN_X, FOOTER_Y - 16);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `400 ${isPortrait ? 12 : 13}px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Koli & Depo Takip Sistemi', MARGIN_X, FOOTER_Y);

    ctx.textAlign = 'right';
    ctx.font = `500 ${isPortrait ? 12 : 13}px ${MONO_FAMILY}`;
    ctx.fillText(`Sayfa ${pageIndex + 1} / ${totalPages}`, PAGE_W - MARGIN_X, FOOTER_Y);

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, MM_W, MM_H, undefined, 'FAST');
  });

  const modeSlug = isShipment ? 'Sevkiyat_Al' : isOutbound ? 'Sevkiyat_Cikis' : 'Depo_Sayim';
  const viewSlug = isProductView ? 'Urun_Bazli' : 'Koli_Bazli';
  const orientSlug = isPortrait ? 'Dikey' : 'Yatay';
  const dateSlug = getFileDateSlug(report.generatedAt);
  pdf.save(`${modeSlug}_${viewSlug}_${orientSlug}_${dateSlug}.pdf`);
}
