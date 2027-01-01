import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { Product } from '../types';
import {
  buildSharedBarcodeMap,
  calculateCompleteSet,
  normalizeBarcode,
} from './setCalculator';

export type SessionMode = 'SHIPMENT' | 'COUNT';
export type SessionViewMode = 'PACKAGE_DETAIL' | 'PRODUCT_SUMMARY';
export type SessionCountFilter = 'COUNTED_ONLY' | 'DIFF_ONLY' | 'ALL_ITEMS';

export interface SessionEntryItem {
  productId: string;
  koliId: string;
  /** SHIPMENT: incoming qty to add (>= 1). COUNT: counted stock value (>= 0). */
  qty: number;
  /** Live stock recorded when the box was first added to this session. */
  snapshotOldQty: number;
  updatedAt: string;
}

export interface SessionDraft {
  mode: SessionMode;
  note: string;
  viewMode: SessionViewMode;
  entries: Record<string, SessionEntryItem>;
  createdAt: string;
  updatedAt: string;
}

const DRAFT_STORAGE_KEYS: Record<SessionMode, string> = {
  SHIPMENT: 'mobilya_stok_takip_draft_shipment_v1',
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

    return {
      mode,
      note: typeof parsed.note === 'string' ? parsed.note : '',
      viewMode: parsed.viewMode === 'PRODUCT_SUMMARY' ? 'PRODUCT_SUMMARY' : 'PACKAGE_DETAIL',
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

export type PackageRowStatus = 'Eklenecek' | 'Fazla' | 'Eksik' | 'Eşit' | 'Sayılmadı' | 'İşlem Yok';

export interface PackageSessionRow {
  productId: string;
  koliId: string;
  productName: string;
  category: string;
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
  newQty: number;
  diff: number;
  statusText: PackageRowStatus;
}

export interface ProductSessionRow {
  productId: string;
  productName: string;
  category: string;
  totalKoliCount: number;
  countedKoliCount: number;
  oldTotal: number;
  newTotal: number;
  diffTotal: number;
  oldCompleteSets: number;
  newCompleteSets: number;
  setDiff: number;
  statusText: PackageRowStatus;
}

export interface SessionSummaryStats {
  affectedProductCount: number;
  affectedPackageCount: number;
  totalCatalogPackages: number;
  totalIncomingUnits: number;
  surplusBoxCount: number;
  shortageBoxCount: number;
  equalBoxCount: number;
  uncountedBoxCount: number;
  netDiffUnits: number;
  driftedBoxCount: number;
}

export interface SessionReportData {
  mode: SessionMode;
  note: string;
  generatedAt: string;
  viewMode: SessionViewMode;
  filter: SessionCountFilter;
  packageRows: PackageSessionRow[];
  productRows: ProductSessionRow[];
  stats: SessionSummaryStats;
}

export interface EntrySummary {
  affectedProductCount: number;
  affectedPackageCount: number;
  totalIncomingUnits: number;
  netDiffUnits: number;
}

/**
 * Lightweight O(entered_items) summary for the Entry step.
 */
export function computeEntrySummary(
  packageQtyLookup: Map<string, number>,
  draft: SessionDraft
): EntrySummary {
  const productSet = new Set<string>();
  let affectedPackageCount = 0;
  let totalIncomingUnits = 0;
  let netDiffUnits = 0;
  const isShipment = draft.mode === 'SHIPMENT';

  for (const [key, entry] of Object.entries(draft.entries)) {
    const liveQty = packageQtyLookup.get(key);
    if (liveQty === undefined) continue;
    if (isShipment && entry.qty <= 0) continue;

    productSet.add(entry.productId);
    affectedPackageCount += 1;
    if (isShipment) {
      totalIncomingUnits += entry.qty;
      netDiffUnits += entry.qty;
    } else {
      netDiffUnits += entry.qty - liveQty;
    }
  }

  return {
    affectedProductCount: productSet.size,
    affectedPackageCount,
    totalIncomingUnits,
    netDiffUnits,
  };
}

/**
 * Single source of truth for Review tables, Excel (.xlsx), PDF Preview, and downloaded PDF.
 */
export function buildSessionReportData(
  products: Product[],
  draft: SessionDraft,
  filter: SessionCountFilter,
  categoryFilter: string = 'ALL'
): SessionReportData {
  const sharedMap = buildSharedBarcodeMap(products);
  const allPackageRows: PackageSessionRow[] = [];
  const allProductRows: ProductSessionRow[] = [];

  let affectedProductCount = 0;
  let affectedPackageCount = 0;
  let totalCatalogPackages = 0;
  let totalIncomingUnits = 0;
  let surplusBoxCount = 0;
  let shortageBoxCount = 0;
  let equalBoxCount = 0;
  let uncountedBoxCount = 0;
  let netDiffUnits = 0;
  let driftedBoxCount = 0;

  for (const prod of products) {
    const sortedPkgs = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
    totalCatalogPackages += sortedPkgs.length;

    const oldCompleteSets = calculateCompleteSet(prod).completeSets;
    const simulatedPackages = sortedPkgs.map((pkg) => ({ ...pkg }));

    let productTouched = false;
    let countedKoliCount = 0;
    let oldTotal = 0;
    let newTotal = 0;

    for (let i = 0; i < sortedPkgs.length; i++) {
      const pkg = sortedPkgs[i];
      const key = makeEntryKey(prod.id, pkg.koliId);
      const entry = draft.entries[key];
      const oldQty = pkg.quantity;
      const shared = sharedMap.get(normalizeBarcode(pkg.barcode));
      const isShared = Boolean(shared && shared.productCount > 1);
      const sharedInfo = isShared ? `Ortak (${shared!.productCount} ürün)` : 'Tekil';

      let isCounted = false;
      let enteredQty: number | null = null;
      let newQty = oldQty;
      let diff = 0;
      let statusText: PackageRowStatus = 'Sayılmadı';
      let snapshotOldQty = oldQty;
      let hasStockDrifted = false;

      if (draft.mode === 'SHIPMENT') {
        if (entry && entry.qty > 0) {
          isCounted = true;
          enteredQty = entry.qty;
          diff = entry.qty;
          newQty = oldQty + entry.qty;
          statusText = 'Eklenecek';
          affectedPackageCount += 1;
          totalIncomingUnits += entry.qty;
          netDiffUnits += entry.qty;
          productTouched = true;
          countedKoliCount += 1;
        } else {
          statusText = 'İşlem Yok';
          uncountedBoxCount += 1;
        }
      } else {
        if (entry) {
          isCounted = true;
          enteredQty = entry.qty;
          snapshotOldQty = entry.snapshotOldQty;
          hasStockDrifted = entry.snapshotOldQty !== oldQty;
          if (hasStockDrifted) driftedBoxCount += 1;
          newQty = entry.qty;
          diff = newQty - oldQty;
          affectedPackageCount += 1;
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
          statusText = 'Sayılmadı';
          uncountedBoxCount += 1;
        }
      }

      simulatedPackages[i].quantity = newQty;
      oldTotal += oldQty;
      newTotal += newQty;

      allPackageRows.push({
        productId: prod.id,
        koliId: pkg.koliId,
        productName: prod.name,
        category: prod.category,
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
        newQty,
        diff,
        statusText,
      });
    }

    if (productTouched) affectedProductCount += 1;

    const newCompleteSets = calculateCompleteSet({
      ...prod,
      packages: simulatedPackages,
    }).completeSets;
    const diffTotal = newTotal - oldTotal;
    const setDiff = newCompleteSets - oldCompleteSets;

    let prodStatus: PackageRowStatus;
    if (draft.mode === 'SHIPMENT') {
      prodStatus = productTouched ? 'Eklenecek' : 'İşlem Yok';
    } else if (!productTouched) {
      prodStatus = 'Sayılmadı';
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
      category: prod.category,
      totalKoliCount: sortedPkgs.length,
      countedKoliCount,
      oldTotal,
      newTotal,
      diffTotal,
      oldCompleteSets,
      newCompleteSets,
      setDiff,
      statusText: prodStatus,
    });
  }

  const filterPkgRow = (row: PackageSessionRow): boolean => {
    if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false;
    if (filter === 'ALL_ITEMS') return true;
    if (filter === 'COUNTED_ONLY') return row.isCounted;
    return row.isCounted && row.diff !== 0;
  };

  const filterProdRow = (row: ProductSessionRow): boolean => {
    if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false;
    if (filter === 'ALL_ITEMS') return true;
    if (filter === 'COUNTED_ONLY') return row.countedKoliCount > 0;
    return row.countedKoliCount > 0 && row.diffTotal !== 0;
  };

  return {
    mode: draft.mode,
    note: draft.note.trim(),
    generatedAt: new Date().toISOString(),
    viewMode: draft.viewMode,
    filter,
    packageRows: allPackageRows.filter(filterPkgRow),
    productRows: allProductRows.filter(filterProdRow),
    stats: {
      affectedProductCount,
      affectedPackageCount,
      totalCatalogPackages,
      totalIncomingUnits,
      surplusBoxCount,
      shortageBoxCount,
      equalBoxCount,
      uncountedBoxCount,
      netDiffUnits,
      driftedBoxCount,
    },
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
  return iso.slice(0, 10);
}

function getFilterLabel(filter: SessionCountFilter, mode: SessionMode): string {
  if (filter === 'ALL_ITEMS') return 'Tüm Ürün / Koliler';
  if (filter === 'DIFF_ONLY') return mode === 'COUNT' ? 'Sadece Fark Olanlar' : 'Sadece Gelenler';
  return mode === 'COUNT' ? 'Sadece Sayılanlar' : 'Sadece Eklenenler';
}

export function exportSessionToXLSX(report: SessionReportData): void {
  const workbook = XLSX.utils.book_new();
  const isShipment = report.mode === 'SHIPMENT';
  const modeSlug = isShipment ? 'Sevkiyat' : 'Depo_Sayim';
  const viewSlug = report.viewMode === 'PRODUCT_SUMMARY' ? 'Urun_Bazli' : 'Koli_Bazli';
  const dateSlug = getFileDateSlug(report.generatedAt);

  if (report.viewMode === 'PRODUCT_SUMMARY') {
    const sheetData = report.productRows.map((row) =>
      isShipment
        ? {
            'Ürün Adı': row.productName,
            'Kategori': row.category,
            'İşlem Gören / Toplam Koli': `${row.countedKoliCount}/${row.totalKoliCount}`,
            'Mevcut Toplam Koli': row.oldTotal,
            'Gelen Adet (+)': row.diffTotal,
            'Yeni Toplam Koli': row.newTotal,
            'Mevcut Tam Takım': row.oldCompleteSets,
            'Yeni Tam Takım': row.newCompleteSets,
            'Durum': row.statusText,
          }
        : {
            'Ürün Adı': row.productName,
            'Kategori': row.category,
            'Sayılan / Toplam Koli': `${row.countedKoliCount}/${row.totalKoliCount}`,
            'Eski Toplam Stok': row.oldTotal,
            'Yeni Sayım Toplam': row.newTotal,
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
          { wch: 34 },
          { wch: 20 },
          { wch: 22 },
          { wch: 18 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
          { wch: 14 },
          { wch: 14 },
        ]
      : [
          { wch: 34 },
          { wch: 20 },
          { wch: 20 },
          { wch: 16 },
          { wch: 18 },
          { wch: 12 },
          { wch: 14 },
          { wch: 14 },
          { wch: 12 },
          { wch: 14 },
        ];
    XLSX.utils.book_append_sheet(workbook, worksheet, isShipment ? 'Sevkiyat_Urun' : 'Sayim_Urun');
  } else {
    const sheetData = report.packageRows.map((row) =>
      isShipment
        ? {
            'Ürün Adı': row.productName,
            'Kategori': row.category,
            'Koli Sırası': row.koliOrder,
            'Koli Adı': row.koliName,
            'Barkod': row.barcode,
            'Parça Tipi': row.sharedInfo,
            'Mevcut Stok': row.oldQty,
            'Gelen Adet (+)': row.enteredQty ?? 0,
            'Yeni Stok': row.newQty,
            'Durum': row.statusText,
          }
        : {
            'Ürün Adı': row.productName,
            'Kategori': row.category,
            'Koli Sırası': row.koliOrder,
            'Koli Adı': row.koliName,
            'Barkod': row.barcode,
            'Parça Tipi': row.sharedInfo,
            'Eski Stok': row.oldQty,
            'Yeni Sayım': row.isCounted ? row.enteredQty ?? 0 : 'Sayılmadı',
            'Fark': row.isCounted ? row.diff : 0,
            'Durum': row.statusText,
          }
    );

    const worksheet = XLSX.utils.json_to_sheet(sheetData);
    if (worksheet['!ref']) {
      const range = XLSX.utils.decode_range(worksheet['!ref']);
      for (let r = range.s.r + 1; r <= range.e.r; r++) {
        const cellAddr = XLSX.utils.encode_cell({ r, c: 4 });
        const cell = worksheet[cellAddr];
        if (cell) {
          cell.t = 's';
          cell.v = String(cell.v ?? '');
          cell.z = '@';
        }
      }
    }
    worksheet['!cols'] = [
      { wch: 30 },
      { wch: 18 },
      { wch: 11 },
      { wch: 24 },
      { wch: 18 },
      { wch: 16 },
      { wch: 12 },
      { wch: 14 },
      { wch: 12 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(workbook, worksheet, isShipment ? 'Sevkiyat_Koli' : 'Sayim_Koli');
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

export function exportSessionToPDF(report: SessionReportData): void {
  const isShipment = report.mode === 'SHIPMENT';
  const isProductView = report.viewMode === 'PRODUCT_SUMMARY';
  const accentHex = isShipment ? '#059669' : '#2563EB';
  const titleText = isShipment
    ? 'Sevkiyat Kabul Raporu'
    : 'Depo Sayım ve Fark Raporu';

  const columns: PdfColumnDef[] = isProductView
    ? isShipment
      ? [
          { header: 'Ürün Adı', width: 0.28, align: 'left' },
          { header: 'Kategori', width: 0.14, align: 'left' },
          { header: 'Koli', width: 0.08, align: 'center' },
          { header: 'Mevcut', width: 0.09, align: 'right' },
          { header: 'Gelen (+)', width: 0.09, align: 'right' },
          { header: 'Yeni Toplam', width: 0.1, align: 'right' },
          { header: 'Takım (E→Y)', width: 0.12, align: 'center' },
          { header: 'Durum', width: 0.1, align: 'center' },
        ]
      : [
          { header: 'Ürün Adı', width: 0.26, align: 'left' },
          { header: 'Kategori', width: 0.13, align: 'left' },
          { header: 'Sayılan Koli', width: 0.09, align: 'center' },
          { header: 'Eski Stok', width: 0.08, align: 'right' },
          { header: 'Yeni Sayım', width: 0.09, align: 'right' },
          { header: 'Fark', width: 0.08, align: 'right' },
          { header: 'Takım (E→Y)', width: 0.11, align: 'center' },
          { header: 'Takım Fark', width: 0.07, align: 'right' },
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
    : [
        { header: 'Ürün Adı', width: 0.19, align: 'left' },
        { header: 'Koli', width: 0.16, align: 'left' },
        { header: 'Barkod', width: 0.14, align: 'left' },
        { header: 'Tip', width: 0.11, align: 'center' },
        { header: 'Eski', width: 0.07, align: 'right' },
        { header: 'Yeni Sayım', width: 0.09, align: 'right' },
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
                row.category,
                `${row.countedKoliCount}/${row.totalKoliCount}`,
                String(row.oldTotal),
                row.diffTotal > 0 ? `+${row.diffTotal}` : '0',
                String(row.newTotal),
                `${row.oldCompleteSets} → ${row.newCompleteSets}`,
                row.statusText,
              ],
              highlightCol: 4,
              highlightColor: row.diffTotal > 0 ? '#059669' : '#64748B',
              muted: row.countedKoliCount === 0,
            }
          : {
              cells: [
                row.productName,
                row.category,
                `${row.countedKoliCount}/${row.totalKoliCount}`,
                String(row.oldTotal),
                row.countedKoliCount > 0 ? String(row.newTotal) : '-',
                row.countedKoliCount > 0 ? formatSigned(row.diffTotal) : '-',
                `${row.oldCompleteSets} → ${row.newCompleteSets}`,
                row.countedKoliCount > 0 ? formatSigned(row.setDiff) : '-',
                row.statusText,
              ],
              highlightCol: 5,
              highlightColor:
                row.diffTotal > 0
                  ? '#059669'
                  : row.diffTotal < 0
                  ? '#DC2626'
                  : '#64748B',
              muted: row.countedKoliCount === 0,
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
          : {
              cells: [
                row.productName,
                `${row.koliOrder} · ${row.koliName}`,
                row.barcode || '-',
                row.isShared ? row.sharedInfo : 'Tekil',
                String(row.oldQty),
                row.isCounted ? String(row.enteredQty ?? 0) : '-',
                row.isCounted ? formatSigned(row.diff) : '-',
                row.statusText,
              ],
              highlightCol: 6,
              highlightColor: !row.isCounted
                ? '#94A3B8'
                : row.diff > 0
                ? '#059669'
                : row.diff < 0
                ? '#DC2626'
                : '#64748B',
              muted: !row.isCounted,
            }
      );

  const PAGE_W = 1654;
  const PAGE_H = 1170;
  const MARGIN_X = 64;
  const TABLE_W = PAGE_W - MARGIN_X * 2;
  const FOOTER_Y = PAGE_H - 42;
  const HEADER_ROW_H = 44;
  const BODY_ROW_H = 42;
  const FONT_FAMILY =
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const MONO_FAMILY =
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const summaryItems = isShipment
    ? [
        { label: 'Etkilenen Ürün', value: `${report.stats.affectedProductCount}` },
        { label: 'Etkilenen Koli', value: `${report.stats.affectedPackageCount}` },
        { label: 'Toplam Gelen Adet', value: `+${report.stats.totalIncomingUnits}` },
        { label: 'Görünüm', value: isProductView ? 'Ürün Bazlı' : 'Koli Bazlı' },
      ]
    : [
        { label: 'Sayılan Koli', value: `${report.stats.affectedPackageCount}` },
        { label: 'Fazla (+)', value: `${report.stats.surplusBoxCount}` },
        { label: 'Eksik (-)', value: `${report.stats.shortageBoxCount}` },
        { label: 'Eşit (0)', value: `${report.stats.equalBoxCount}` },
        { label: 'Net Fark', value: formatSigned(report.stats.netDiffUnits) },
      ];

  const FIRST_PAGE_TABLE_TOP = report.note ? 286 : 254;
  const NEXT_PAGE_TABLE_TOP = 132;
  const MAX_TABLE_BOTTOM = PAGE_H - 76;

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
    orientation: 'landscape',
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
  const filterLabel = getFilterLabel(report.filter, report.mode);

  chunks.forEach((pageRows, pageIndex) => {
    if (pageIndex > 0) pdf.addPage('a4', 'landscape');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, PAGE_W, 10);

    if (pageIndex === 0) {
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 32px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(titleText, MARGIN_X, 42);

      ctx.fillStyle = '#475569';
      ctx.font = `500 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillText(`Tarih: ${formattedDate}`, PAGE_W - MARGIN_X, 44);
      ctx.font = `400 16px ${FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(
        `${isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'} · ${filterLabel}`,
        PAGE_W - MARGIN_X,
        72
      );

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = `400 17px ${FONT_FAMILY}`;
      ctx.fillText(
        isShipment
          ? 'Onay sonrasında gelen adetler mevcut stoka eklenecektir.'
          : 'Onay sonrasında sayılan kolilerin stoku yeni sayım değerine güncellenecektir; sayılmayanlar değişmez.',
        MARGIN_X,
        84
      );

      let cursorY = 126;
      if (report.note) {
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.fillRect(MARGIN_X, cursorY, TABLE_W, 42);
        ctx.strokeRect(MARGIN_X, cursorY, TABLE_W, 42);
        ctx.fillStyle = '#334155';
        ctx.font = `600 16px ${FONT_FAMILY}`;
        ctx.fillText('Belge / Not:', MARGIN_X + 16, cursorY + 12);
        ctx.font = `400 16px ${FONT_FAMILY}`;
        ctx.fillText(
          truncateText(ctx, report.note, TABLE_W - 150),
          MARGIN_X + 122,
          cursorY + 12
        );
        cursorY += 56;
      }

      const cardGap = 16;
      const cardW = (TABLE_W - cardGap * (summaryItems.length - 1)) / summaryItems.length;
      const cardH = 80;
      summaryItems.forEach((item, idx) => {
        const cx = MARGIN_X + idx * (cardW + cardGap);
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.fillRect(cx, cursorY, cardW, cardH);
        ctx.strokeRect(cx, cursorY, cardW, cardH);

        ctx.fillStyle = '#64748B';
        ctx.font = `600 15px ${FONT_FAMILY}`;
        ctx.textAlign = 'left';
        ctx.fillText(item.label, cx + 18, cursorY + 16);

        ctx.fillStyle = idx === summaryItems.length - 1 ? accentHex : '#0F172A';
        ctx.font = `700 26px ${MONO_FAMILY}`;
        ctx.fillText(item.value, cx + 18, cursorY + 42);
      });
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 24px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${titleText} (Devam)`, MARGIN_X, 42);

      ctx.fillStyle = '#64748B';
      ctx.font = `400 16px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillText(
        `${formattedDate} · ${isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'}`,
        PAGE_W - MARGIN_X,
        48
      );
    }

    let y = pageIndex === 0 ? FIRST_PAGE_TABLE_TOP : NEXT_PAGE_TABLE_TOP;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(MARGIN_X, y, TABLE_W, HEADER_ROW_H);

    ctx.font = `600 16px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';

    let x = MARGIN_X;
    columns.forEach((col) => {
      const colW = col.width * TABLE_W;
      const pad = 12;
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
      ctx.fillRect(MARGIN_X, y, TABLE_W, 90);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN_X, y, TABLE_W, 90);
      ctx.fillStyle = '#64748B';
      ctx.font = `500 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.fillText('Seçilen filtreye uygun kayıt bulunamadı.', PAGE_W / 2, y + 45);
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
          const pad = 12;
          const isNumericCol = col.align === 'right' || col.header === 'Barkod';
          ctx.font = isNumericCol
            ? `${cIdx === row.highlightCol ? '700' : '500'} 15px ${MONO_FAMILY}`
            : `${cIdx === 0 ? '600' : '400'} 15px ${FONT_FAMILY}`;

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
      Math.max(HEADER_ROW_H + 42, y - (pageIndex === 0 ? FIRST_PAGE_TABLE_TOP : NEXT_PAGE_TABLE_TOP))
    );

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, FOOTER_Y - 18);
    ctx.lineTo(PAGE_W - MARGIN_X, FOOTER_Y - 18);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = `400 14px ${FONT_FAMILY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Koli & Depo Takip Sistemi', MARGIN_X, FOOTER_Y);

    ctx.textAlign = 'right';
    ctx.font = `500 14px ${MONO_FAMILY}`;
    ctx.fillText(`Sayfa ${pageIndex + 1} / ${totalPages}`, PAGE_W - MARGIN_X, FOOTER_Y);

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
  });

  const modeSlug = isShipment ? 'Sevkiyat' : 'Depo_Sayim';
  const viewSlug = isProductView ? 'Urun_Bazli' : 'Koli_Bazli';
  const dateSlug = getFileDateSlug(report.generatedAt);
  pdf.save(`${modeSlug}_${viewSlug}_${dateSlug}.pdf`);
}
