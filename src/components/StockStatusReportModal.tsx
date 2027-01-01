import React, { useState, useMemo, useEffect } from 'react';
import { Product } from '../types';
import {
  StockReportViewMode,
  buildStockStatusReport,
  exportStockStatusReportToPDF,
} from '../lib/stockStatusReport';
import { formatDateTR, PdfOrientation } from '../lib/stockSession';
import {
  X,
  Download,
  Printer,
  Search,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

interface StockStatusReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

export const StockStatusReportModal: React.FC<StockStatusReportModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const [viewMode, setViewMode] = useState<StockReportViewMode>('PRODUCT_SUMMARY');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [orientation, setOrientation] = useState<PdfOrientation>('landscape');
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    const cleanupPrintStyle = () => {
      document.body.classList.remove('stock-report-printing');
      const existing = document.getElementById('dynamic-print-page-style');
      if (existing) existing.remove();
    };
    window.addEventListener('afterprint', cleanupPrintStyle);
    return () => {
      window.removeEventListener('afterprint', cleanupPrintStyle);
      cleanupPrintStyle();
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [products]);

  const report = useMemo(
    () => buildStockStatusReport(products, categoryFilter, searchTerm),
    [products, categoryFilter, searchTerm]
  );

  if (!isOpen) return null;

  const isProductView = viewMode === 'PRODUCT_SUMMARY';

  const handleDownloadPdf = () => {
    try {
      setPdfError(null);
      exportStockStatusReportToPDF(report, viewMode, orientation);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? `PDF oluşturulamadı: ${err.message}`
          : 'PDF indirilirken bir hata oluştu.'
      );
    }
  };

  const handlePrint = () => {
    let styleEl = document.getElementById('dynamic-print-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    const marginMm = orientation === 'portrait' ? '6mm' : '8mm';
    styleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: ${marginMm}; } }`;

    document.body.classList.add('stock-report-printing');
    requestAnimationFrame(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('stock-report-printing');
        const el = document.getElementById('dynamic-print-page-style');
        if (el) el.remove();
      }, 600);
    });
  };

  const filterSummary = [
    isProductView ? 'Ürün Bazlı' : 'Koli Bazlı',
    searchTerm.trim() ? `Arama: "${searchTerm.trim()}"` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      id="stock-status-report-root"
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Stok Durum Raporu"
    >
      {/* Top Toolbar (hidden on print) */}
      <div className="bg-slate-950 text-white border-b border-slate-800 px-3 sm:px-6 py-3 space-y-2.5 shrink-0 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold tracking-tight truncate">
              Stok Durum Raporu
            </h2>
            <p className="text-xs text-slate-400 truncate">
              Kolileri tam ürünler üstte · Eksik kolili ürünler en altta
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="inline-flex items-center p-0.5 bg-slate-900 rounded-lg border border-slate-700"
              role="group"
              aria-label="Sayfa yönü"
            >
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Yatay
              </button>
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`min-h-[34px] px-2.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Dikey
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-300 shrink-0" />
              <span>Yazdır</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>PDF İndir</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-900 rounded-lg border border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('PRODUCT_SUMMARY')}
              className={`min-h-[34px] px-3 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                viewMode === 'PRODUCT_SUMMARY'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Ürün Bazlı
            </button>
            <button
              type="button"
              onClick={() => setViewMode('PACKAGE_DETAIL')}
              className={`min-h-[34px] px-3 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                viewMode === 'PACKAGE_DETAIL'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Koli Bazlı
            </button>
          </div>

          {categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Kategori filtresi"
              className="min-h-[40px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-100 focus:outline-none focus:border-slate-500"
            >
              <option value="ALL">Tüm Kategoriler</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Ürün, koli veya barkod ara..."
              className="w-full min-h-[40px] pl-9 pr-8 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Aramayı temizle"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {pdfError && (
          <div className="bg-rose-950/90 border border-rose-700 text-rose-100 rounded-lg px-3 py-2 text-xs">
            {pdfError}
          </div>
        )}
      </div>

      {/* Scrollable A4 Preview Area */}
      <div className="flex-1 overflow-auto p-3 sm:p-6 flex justify-center print:p-0 print:overflow-visible">
        <article
          id="stock-status-report-print"
          className={`bg-white text-slate-900 w-full min-h-[600px] shadow-2xl border border-slate-200 rounded-sm overflow-hidden flex flex-col self-start transition-all print:shadow-none print:border-0 print:max-w-none print:w-full ${
            orientation === 'portrait' ? 'max-w-[794px]' : 'max-w-[1120px]'
          }`}
        >
          <div className="h-2 w-full bg-slate-900" />

          <div className="p-4 sm:p-7 space-y-4 flex-1 print:p-3">
            {/* Report Header */}
            <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200 pb-5">
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  Stok Durum Raporu
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  Kolileri tam olan ürünler üst bölümde, kolisi eksik veya dengesiz olan ürünler en
                  altta ayrı bölümde listelenir.
                </p>
              </div>
              <div className="text-xs text-slate-600 sm:text-right space-y-0.5 tabular-nums shrink-0">
                <div className="font-semibold text-slate-800">
                  Tarih: {formatDateTR(report.generatedAt)}
                </div>
                <div>{filterSummary}</div>
              </div>
            </header>

            {/* Thin Single-Line Summary Strip */}
            <section className="bg-slate-50 border border-slate-300 rounded-md overflow-hidden">
              <div
                className={`grid divide-y sm:divide-y-0 divide-x divide-slate-200 ${
                  orientation === 'portrait'
                    ? 'grid-cols-2'
                    : 'grid-cols-2 lg:grid-cols-4'
                }`}
              >
                <div className="px-3 py-2 flex items-center justify-between gap-2 bg-emerald-50/70">
                  <span className="text-xs text-emerald-900 truncate">Tam Takım Ürün</span>
                  <span className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                    {report.stats.completeProductCount}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 truncate">Toplam Tam Takım</span>
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    {report.stats.totalCompleteSets}
                  </span>
                </div>
                <div
                  className={`px-3 py-2 flex items-center justify-between gap-2 ${
                    report.stats.incompleteProductCount > 0 ? 'bg-amber-50/80' : ''
                  }`}
                >
                  <span
                    className={`text-xs truncate ${
                      report.stats.incompleteProductCount > 0
                        ? 'text-amber-900'
                        : 'text-slate-600'
                    }`}
                  >
                    Eksik Kolili Ürün
                  </span>
                  <span
                    className={`text-sm font-bold font-mono tabular-nums ${
                      report.stats.incompleteProductCount > 0
                        ? 'text-amber-800'
                        : 'text-slate-900'
                    }`}
                  >
                    {report.stats.incompleteProductCount}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 truncate">Toplam Fiziki Koli</span>
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    {report.stats.totalPhysicalBoxes}
                  </span>
                </div>
              </div>
            </section>

            {/* SECTION 1: COMPLETE IN-STOCK PRODUCTS */}
            <section className="border border-slate-300 rounded-sm overflow-hidden">
              <div className="bg-emerald-50 border-b border-emerald-200 border-t-4 border-t-emerald-600 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>1. Stokta Olan Ürünler (Kolileri Tam)</span>
                </div>
                <div className="text-xs font-medium text-emerald-800 tabular-nums">
                  {report.stats.completeProductCount} ürün · {report.stats.totalCompleteSets} tam
                  takım · {report.stats.completePhysicalBoxes} koli
                </div>
              </div>

              <div className="overflow-x-auto">
                {isProductView ? (
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                        <th className="text-center font-semibold px-3 py-2.5">Koli Çeşidi</th>
                        <th className="text-right font-semibold px-3 py-2.5">Tam Takım</th>
                        <th className="text-right font-semibold px-3 py-2.5">Toplam Koli</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {report.completeProducts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center py-6 text-slate-500">
                            Seçili filtrede kolileri tam olan stoklu ürün bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        report.completeProducts.map((row, idx) => (
                          <tr
                            key={row.productId}
                            className={`${
                              idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                            } print:break-inside-avoid`}
                          >
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {row.productName}
                            </td>
                            <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-700">
                              {row.totalKoliCount} koli
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {row.completeSets}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                              {row.totalPhysicalBoxes}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                        <th className="text-left font-semibold px-3 py-2.5">Koli</th>
                        <th className="text-left font-semibold px-3 py-2.5">Barkod</th>
                        <th className="text-right font-semibold px-3 py-2.5">Adet</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {report.completePackages.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center py-6 text-slate-500">
                            Seçili filtrede kolileri tam olan stoklu ürün bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        report.completePackages.map((row, idx) => (
                          <tr
                            key={`${row.productId}::${row.koliId}`}
                            className={`${
                              idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                            } print:break-inside-avoid`}
                          >
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {row.productName}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {row.koliOrder} · {row.koliName}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {row.barcode || '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {row.quantity}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* SECTION 2: INCOMPLETE / MISSING-BOX PRODUCTS (ALWAYS SEPARATE AT BOTTOM) */}
            <section className="border border-amber-300 rounded-sm overflow-hidden">
              <div className="bg-amber-50 border-b border-amber-200 border-t-4 border-t-amber-500 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-950 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>2. Eksik Kolisi Olan Ürünler</span>
                </div>
                <div className="text-xs font-medium text-amber-900 tabular-nums">
                  {report.stats.incompleteProductCount} ürün ·{' '}
                  {report.stats.incompletePhysicalBoxes} koli
                </div>
              </div>

              <div className="overflow-x-auto">
                {isProductView ? (
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                        <th className="text-right font-semibold px-3 py-2.5">Tam Takım</th>
                        <th className="text-right font-semibold px-3 py-2.5">Hedef</th>
                        <th className="text-left font-semibold px-3 py-2.5">Eksik Koli Detayı</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {report.incompleteProducts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center py-6 text-slate-600">
                            Eksik kolisi olan ürün bulunmamaktadır.
                          </td>
                        </tr>
                      ) : (
                        report.incompleteProducts.map((row, idx) => (
                          <tr
                            key={row.productId}
                            className={`${
                              idx % 2 === 1 ? 'bg-amber-50/40' : 'bg-white'
                            } print:break-inside-avoid`}
                          >
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {row.productName}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                              {row.completeSets}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                              {row.maxPackageQty}
                            </td>
                            <td className="px-3 py-2 font-medium text-amber-900">
                              {row.missingSummary}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                        <th className="text-left font-semibold px-3 py-2.5">Koli</th>
                        <th className="text-left font-semibold px-3 py-2.5">Barkod</th>
                        <th className="text-right font-semibold px-3 py-2.5">Mevcut</th>
                        <th className="text-right font-semibold px-3 py-2.5">Hedef</th>
                        <th className="text-right font-semibold px-3 py-2.5">Eksik</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {report.incompletePackages.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-6 text-slate-600">
                            Eksik kolisi olan ürün bulunmamaktadır.
                          </td>
                        </tr>
                      ) : (
                        report.incompletePackages.map((row, idx) => (
                          <tr
                            key={`${row.productId}::${row.koliId}`}
                            className={`${
                              row.missingCount > 0
                                ? 'bg-amber-50/50'
                                : idx % 2 === 1
                                ? 'bg-slate-50'
                                : 'bg-white'
                            } print:break-inside-avoid`}
                          >
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              {row.productName}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {row.koliOrder} · {row.koliName}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {row.barcode || '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                              {row.quantity}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                              {row.targetQty}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                                row.missingCount > 0
                                  ? 'text-orange-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {row.missingCount > 0 ? `−${row.missingCount}` : 'Tam'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          <footer className="border-t border-slate-200 px-5 sm:px-10 py-3 flex items-center justify-between text-xs text-slate-500 print:px-4">
            <span>Koli & Depo Takip Sistemi</span>
            <span className="font-mono tabular-nums">
              {report.stats.completeProductCount} tam ürün · {report.stats.incompleteProductCount}{' '}
              eksik kolili ürün
            </span>
          </footer>
        </article>
      </div>
    </div>
  );
};
