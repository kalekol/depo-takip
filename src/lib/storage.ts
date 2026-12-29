import { Product, StockLogItem, CategoryItem } from '../types';
import { calculateCompleteSet, buildSharedBarcodeMap, normalizeBarcode } from './setCalculator';
import * as XLSX from 'xlsx';

const STORAGE_KEY_PRODUCTS = 'mobilya_stok_takip_products_v1';
const STORAGE_KEY_LOGS = 'mobilya_stok_takip_logs_v1';
const STORAGE_KEY_CATEGORIES = 'mobilya_stok_takip_categories_v1';

const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'cat-1', name: 'Gardırop & Dolap' },
  { id: 'cat-2', name: 'Yemek Odası' },
  { id: 'cat-3', name: 'Oturma Odası' },
  { id: 'cat-4', name: 'Çalışma Odası' },
  { id: 'cat-5', name: 'Yatak Odası' },
  { id: 'cat-6', name: 'Diğer' },
];

export type ExportScope = 'IN_STOCK' | 'ALL' | 'INCOMPLETE' | 'READY';
export type ExportViewMode = 'PACKAGE_DETAIL' | 'PRODUCT_SUMMARY';

export interface ExportOptions {
  scope: ExportScope;
  viewMode: ExportViewMode;
  category: string; // 'ALL' or specific category name
}

export interface ProductExportRow {
  productName: string;
  category: string;
  koliCount: number;
  completeSets: number;
  totalPhysical: number;
  missingSummary: string;
  statusText: 'Hazır Tam Set' | 'Eksik Kolili' | 'Stok Yok';
}

export interface PackageExportRow {
  productName: string;
  category: string;
  koliOrder: string;
  koliName: string;
  barcode: string;
  sharedInfo: string;
  quantity: number;
  completeSets: number;
  statusText: 'Tamam' | 'Eksik Koli' | 'Stok Yok';
}

export function loadCategoriesFromStorage(): CategoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (!raw) {
      saveCategoriesToStorage(DEFAULT_CATEGORIES);
      return DEFAULT_CATEGORIES;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return DEFAULT_CATEGORIES;
  } catch (e) {
    console.warn('Error loading categories from storage:', e);
    return DEFAULT_CATEGORIES;
  }
}

export function saveCategoriesToStorage(categories: CategoryItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categories));
  } catch (e) {
    console.error('Error saving categories to localStorage:', e);
  }
}

export function loadProductsFromStorage(): Product[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PRODUCTS);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return [];
  } catch (e) {
    console.warn('Error loading products from storage:', e);
    return [];
  }
}

export function saveProductsToStorage(products: Product[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PRODUCTS, JSON.stringify(products));
  } catch (e) {
    console.error('Error saving products to localStorage:', e);
  }
}

export function loadLogsFromStorage(): StockLogItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLogsToStorage(logs: StockLogItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(logs));
  } catch (e) {
    console.error('Error saving logs:', e);
  }
}

export function resetToDemoData(): { products: Product[]; logs: StockLogItem[]; categories: CategoryItem[] } {
  saveProductsToStorage([]);
  saveCategoriesToStorage(DEFAULT_CATEGORIES);
  const logs: StockLogItem[] = [];
  saveLogsToStorage(logs);
  return { products: [], logs, categories: DEFAULT_CATEGORIES };
}

function escapeCSVCell(val: string | number): string {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Builds consistent filtered export rows for both preview and .xlsx / .csv downloads.
 */
export function buildFilteredExportRows(
  products: Product[],
  options: ExportOptions
): { productRows: ProductExportRow[]; packageRows: PackageExportRow[] } {
  const sharedMap = buildSharedBarcodeMap(products);
  const productRows: ProductExportRow[] = [];
  const packageRows: PackageExportRow[] = [];

  for (const prod of products) {
    if (options.category !== 'ALL' && prod.category !== options.category) continue;

    const setStatus = calculateCompleteSet(prod);
    const totalPhysical = prod.packages.reduce((sum, p) => sum + p.quantity, 0);
    const hasMissing =
      setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0;
    const isReady = setStatus.completeSets > 0 && !hasMissing;

    if (options.scope === 'IN_STOCK' && totalPhysical <= 0) continue;
    if (options.scope === 'INCOMPLETE' && !hasMissing) continue;
    if (options.scope === 'READY' && !isReady) continue;

    const statusText: ProductExportRow['statusText'] = isReady
      ? 'Hazır Tam Set'
      : hasMissing
      ? 'Eksik Kolili'
      : 'Stok Yok';

    const missingSummary = hasMissing
      ? setStatus.missingPackagesToReachMax
          .map((m) => `Koli ${m.koliIndex} (-${m.missingCount})`)
          .join(', ')
      : '-';

    productRows.push({
      productName: prod.name,
      category: prod.category,
      koliCount: prod.packages.length,
      completeSets: setStatus.completeSets,
      totalPhysical,
      missingSummary,
      statusText,
    });

    const sortedPackages = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
    for (const pkg of sortedPackages) {
      if (options.scope === 'IN_STOCK' && pkg.quantity <= 0) continue;

      const isMissing = setStatus.missingPackagesToReachMax.some(
        (m) => m.koliIndex === pkg.koliIndex
      );
      const pkgStatus: PackageExportRow['statusText'] =
        setStatus.maxPackageQty === 0
          ? 'Stok Yok'
          : isMissing
          ? 'Eksik Koli'
          : 'Tamam';

      const shared = sharedMap.get(normalizeBarcode(pkg.barcode));
      const sharedInfo =
        shared && shared.productCount > 1 ? `Ortak (${shared.productCount} ürün)` : 'Tekil';

      packageRows.push({
        productName: prod.name,
        category: prod.category,
        koliOrder: `${pkg.koliIndex}/${prod.packages.length}`,
        koliName: pkg.name,
        barcode: pkg.barcode || '',
        sharedInfo,
        quantity: pkg.quantity,
        completeSets: setStatus.completeSets,
        statusText: pkgStatus,
      });
    }
  }

  return { productRows, packageRows };
}

/**
 * Downloads filtered inventory report as a real Excel (.xlsx) workbook with text-safe barcodes.
 */
export function exportInventoryToXLSX(
  products: Product[],
  options: ExportOptions
): void {
  const { productRows, packageRows } = buildFilteredExportRows(products, options);
  const dateStr = new Date().toISOString().slice(0, 10);
  const scopeSlug =
    options.scope === 'IN_STOCK'
      ? 'Depoda_Olanlar'
      : options.scope === 'INCOMPLETE'
      ? 'Eksik_Kolililer'
      : options.scope === 'READY'
      ? 'Sevke_Hazir'
      : 'Tum_Urunler';

  const workbook = XLSX.utils.book_new();

  if (options.viewMode === 'PRODUCT_SUMMARY') {
    const sheetData = productRows.map((row) => ({
      'Ürün Adı': row.productName,
      'Kategori': row.category,
      'Koli Sayısı': row.koliCount,
      'Hazır Tam Takım': row.completeSets,
      'Toplam Fiziksel Koli': row.totalPhysical,
      'Eksik Koliler': row.missingSummary,
      'Durum': row.statusText,
    }));
    const worksheet = XLSX.utils.json_to_sheet(sheetData);
    worksheet['!cols'] = [
      { wch: 36 },
      { wch: 20 },
      { wch: 12 },
      { wch: 16 },
      { wch: 20 },
      { wch: 26 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Urun_Ozeti');
    XLSX.writeFile(workbook, `Mobilya_Urunler_${scopeSlug}_${dateStr}.xlsx`);
  } else {
    const sheetData = packageRows.map((row) => ({
      'Ürün Adı': row.productName,
      'Kategori': row.category,
      'Koli Sırası': row.koliOrder,
      'Koli Adı': row.koliName,
      'Koli Barkodu': row.barcode,
      'Parça Tipi': row.sharedInfo,
      'Koli Stok Adedi': row.quantity,
      'Hazır Tam Takım': row.completeSets,
      'Koli Durumu': row.statusText,
    }));
    const worksheet = XLSX.utils.json_to_sheet(sheetData);

    // Force barcode column (E) cells to string type so Excel never uses scientific notation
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
      { wch: 34 },
      { wch: 20 },
      { wch: 12 },
      { wch: 26 },
      { wch: 20 },
      { wch: 18 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Koli_Detay');
    XLSX.writeFile(workbook, `Mobilya_Koliler_${scopeSlug}_${dateStr}.xlsx`);
  }
}

/**
 * Exports product summary as a readable CSV string for Excel / Sheets (1 row per product)
 */
export function exportProductSummaryCSV(
  products: Product[],
  options: Omit<ExportOptions, 'viewMode'> = { scope: 'ALL', category: 'ALL' }
): string {
  const { productRows } = buildFilteredExportRows(products, {
    ...options,
    viewMode: 'PRODUCT_SUMMARY',
  });

  const headers = [
    'Ürün Adı',
    'Kategori',
    'Koli Çeşidi',
    'Hazır Tam Takım Sayısı',
    'Toplam Fiziksel Koli',
    'Eksik Koliler',
    'Durum',
  ];

  const rows: string[][] = [
    headers.map(escapeCSVCell),
    ...productRows.map((row) => [
      escapeCSVCell(row.productName),
      escapeCSVCell(row.category),
      escapeCSVCell(`${row.koliCount} Koli`),
      row.completeSets.toString(),
      row.totalPhysical.toString(),
      escapeCSVCell(row.missingSummary),
      escapeCSVCell(row.statusText),
    ]),
  ];

  return rows.map((r) => r.join(';')).join('\n');
}

/**
 * Exports detailed koli stock as a readable CSV string for Excel / Sheets (1 row per koli)
 */
export function exportPackageDetailCSV(
  products: Product[],
  options: Omit<ExportOptions, 'viewMode'> = { scope: 'ALL', category: 'ALL' }
): string {
  const { packageRows } = buildFilteredExportRows(products, {
    ...options,
    viewMode: 'PACKAGE_DETAIL',
  });

  const headers = [
    'Ürün Adı',
    'Kategori',
    'Koli Sırası',
    'Koli Adı',
    'Koli Barkodu',
    'Parça Tipi',
    'Koli Stok Adedi',
    'Hazır Tam Takım',
    'Koli Durumu',
  ];

  const rows: string[][] = [
    headers.map(escapeCSVCell),
    ...packageRows.map((row) => [
      escapeCSVCell(row.productName),
      escapeCSVCell(row.category),
      escapeCSVCell(row.koliOrder),
      escapeCSVCell(row.koliName),
      escapeCSVCell(row.barcode),
      escapeCSVCell(row.sharedInfo),
      row.quantity.toString(),
      row.completeSets.toString(),
      escapeCSVCell(row.statusText),
    ]),
  ];

  return rows.map((r) => r.join(';')).join('\n');
}

/**
 * Exports products and boxes as a readable CSV string for Excel / Sheets
 */
export function exportToCSV(products: Product[]): string {
  return exportPackageDetailCSV(products);
}
