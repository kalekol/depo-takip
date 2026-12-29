import React, { useState, useMemo } from 'react';
import { Product } from '../types';
import {
  ExportScope,
  ExportViewMode,
  buildFilteredExportRows,
  exportInventoryToXLSX,
  exportProductSummaryCSV,
  exportPackageDetailCSV,
} from '../lib/storage';
import {
  X,
  Download,
  FileSpreadsheet,
  Package,
  Boxes,
  CheckCircle2,
  AlertTriangle,
  Filter,
} from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

const SCOPE_OPTIONS: { value: ExportScope; label: string; desc: string }[] = [
  { value: 'IN_STOCK', label: 'Depoda Olanlar', desc: 'Sadece stoğu 0’dan büyük olanlar' },
  { value: 'ALL', label: 'Ürünlerin Tamamı', desc: 'Stoklu ve stoksuz tüm kayıtlar' },
  { value: 'INCOMPLETE', label: 'Eksik Kolililer', desc: 'Eksik veya dengesiz kolili takımlar' },
  { value: 'READY', label: 'Sevke Hazır Tam Set', desc: 'Kolileri tam ve eşit olan takımlar' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const [viewMode, setViewMode] = useState<ExportViewMode>('PACKAGE_DETAIL');
  const [scope, setScope] = useState<ExportScope>('IN_STOCK');
  const [category, setCategory] = useState<string>('ALL');

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'))];
  }, [products]);

  const { productRows, packageRows } = useMemo(
    () => buildFilteredExportRows(products, { scope, viewMode, category }),
    [products, scope, viewMode, category]
  );

  if (!isOpen) return null;

  const activeRowCount =
    viewMode === 'PRODUCT_SUMMARY' ? productRows.length : packageRows.length;

  const handleDownloadExcel = () => {
    if (activeRowCount === 0) return;
    exportInventoryToXLSX(products, { scope, viewMode, category });
  };

  const handleDownloadCSV = () => {
    if (activeRowCount === 0) return;
    const dateStr = new Date().toISOString().slice(0, 10);
    const scopeSlug =
      scope === 'IN_STOCK'
        ? 'Depoda_Olanlar'
        : scope === 'INCOMPLETE'
        ? 'Eksik_Kolililer'
        : scope === 'READY'
        ? 'Sevke_Hazir'
        : 'Tum_Urunler';

    const csvContent =
      viewMode === 'PRODUCT_SUMMARY'
        ? exportProductSummaryCSV(products, { scope, category })
        : exportPackageDetailCSV(products, { scope, category });
    const filename =
      viewMode === 'PRODUCT_SUMMARY'
        ? `Mobilya_Urunler_${scopeSlug}_${dateStr}.csv`
        : `Mobilya_Koliler_${scopeSlug}_${dateStr}.csv`;

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-gray-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-emerald-500 rounded-xl text-gray-950 shadow-sm shrink-0">
              <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black truncate">
                Excel Raporu Oluştur & İndir
              </h3>
              <p className="text-[11px] sm:text-xs text-gray-400 truncate">
                Kapsam ve görünüm seçin, önizleyin ve doğrudan Excel (.xlsx) olarak indirin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition shrink-0"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Options Bar */}
        <div className="p-4 sm:p-5 bg-gray-50 border-b border-gray-200 space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* View Mode */}
            <div className="lg:col-span-5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                1. Rapor Yapısı
              </div>
              <div className="grid grid-cols-2 gap-1.5 bg-gray-200/80 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('PACKAGE_DETAIL')}
                  className={`min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition ${
                    viewMode === 'PACKAGE_DETAIL'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <Boxes className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">Koli Koli (Barkodlu)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('PRODUCT_SUMMARY')}
                  className={`min-h-[40px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition ${
                    viewMode === 'PRODUCT_SUMMARY'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <Package className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="truncate">Sadece Ürün</span>
                </button>
              </div>
            </div>

            {/* Scope */}
            <div className="lg:col-span-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                2. Kapsam
              </div>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as ExportScope)}
                className="w-full min-h-[44px] rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-900 focus:border-emerald-500 focus:outline-none"
              >
                {SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.desc}
                  </option>
                ))}
              </select>
            </div>

            {/* Category */}
            <div className="lg:col-span-3 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                <Filter className="w-3 h-3" />
                <span>3. Kategori</span>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-900 focus:border-emerald-500 focus:outline-none"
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
            </div>
          </div>

          {/* Quick Scope Chips + Download Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-gray-200/80">
            <div className="flex flex-wrap items-center gap-1.5">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScope(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                    scope === opt.value
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-gray-700 border-gray-300 hover:border-emerald-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadCSV}
                disabled={activeRowCount === 0}
                className="min-h-[42px] px-3.5 py-2 bg-white hover:bg-gray-100 disabled:opacity-40 text-gray-800 border border-gray-300 font-bold text-xs rounded-xl transition flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.CSV</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={activeRowCount === 0}
                className="min-h-[42px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-extrabold text-xs rounded-xl shadow-sm transition flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel İndir (.xlsx)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Preview Table */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
            <span>
              {viewMode === 'PRODUCT_SUMMARY'
                ? `Ürün Özeti Önizleme (${productRows.length} ürün)`
                : `Koli Koli Önizleme (${packageRows.length} koli · ${productRows.length} ürün)`}
            </span>
            {scope === 'IN_STOCK' && viewMode === 'PACKAGE_DETAIL' && (
              <span className="normal-case font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg text-[11px]">
                Sadece stoğu 0’dan büyük koliler dahil edilir
              </span>
            )}
          </div>

          {activeRowCount === 0 ? (
            <div className="border border-dashed border-gray-300 rounded-2xl p-10 text-center text-gray-500 text-xs">
              Seçili kapsam ve kategori kriterlerine uygun kayıt bulunamadı.
            </div>
          ) : viewMode === 'PRODUCT_SUMMARY' ? (
            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100/90 border-b border-gray-200 text-gray-600">
                    <th className="py-3 px-4 font-bold">Ürün Adı</th>
                    <th className="py-3 px-4 font-bold">Kategori</th>
                    <th className="py-3 px-4 font-bold text-center">Koli Yapısı</th>
                    <th className="py-3 px-4 font-bold text-center">Hazır Tam Takım</th>
                    <th className="py-3 px-4 font-bold text-center">Toplam Koli</th>
                    <th className="py-3 px-4 font-bold">Eksikler</th>
                    <th className="py-3 px-4 font-bold text-right">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {productRows.map((row, idx) => (
                    <tr key={`${row.productName}-${idx}`} className="hover:bg-gray-50/60 transition">
                      <td className="py-2.5 px-4 font-bold text-gray-900">{row.productName}</td>
                      <td className="py-2.5 px-4 text-gray-600">
                        <span className="px-2 py-0.5 bg-gray-100 rounded text-[11px] font-semibold">
                          {row.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center text-gray-600 tabular-nums">
                        {row.koliCount} Koli
                      </td>
                      <td className="py-2.5 px-4 text-center font-black text-sm text-gray-900 tabular-nums">
                        {row.completeSets}
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold text-gray-700 tabular-nums">
                        {row.totalPhysical}
                      </td>
                      <td className="py-2.5 px-4 text-gray-600 text-[11px]">
                        {row.missingSummary}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {row.statusText === 'Hazır Tam Set' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Hazır</span>
                          </span>
                        ) : row.statusText === 'Eksik Kolili' ? (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-bold bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Eksik Kolili</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-gray-600 font-bold bg-gray-100 border border-gray-200 px-2 py-0.5 rounded">
                            <span>Stok Yok</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              <table className="w-full min-w-[680px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100/90 border-b border-gray-200 text-gray-600">
                    <th className="py-3 px-4 font-bold">Ürün Adı</th>
                    <th className="py-3 px-4 font-bold">Koli</th>
                    <th className="py-3 px-4 font-bold">Koli Adı</th>
                    <th className="py-3 px-4 font-bold font-mono">Barkod</th>
                    <th className="py-3 px-4 font-bold text-center">Tip</th>
                    <th className="py-3 px-4 font-bold text-center">Adet</th>
                    <th className="py-3 px-4 font-bold text-right">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {packageRows.map((row, idx) => (
                    <tr
                      key={`${row.productName}-${row.koliOrder}-${row.barcode}-${idx}`}
                      className="hover:bg-gray-50/60 transition"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-gray-900">{row.productName}</div>
                        <div className="text-[10px] text-gray-500">{row.category}</div>
                      </td>
                      <td className="py-2.5 px-4 font-bold text-gray-700 font-mono tabular-nums">
                        {row.koliOrder}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-gray-800">{row.koliName}</td>
                      <td className="py-2.5 px-4 font-mono text-gray-600">
                        {row.barcode || 'Barkodsuz'}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {row.sharedInfo.startsWith('Ortak') ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold whitespace-nowrap">
                            {row.sharedInfo}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-[10px]">Tekil</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center font-black text-gray-900 text-sm tabular-nums">
                        {row.quantity}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {row.statusText === 'Eksik Koli' ? (
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                            Eksik
                          </span>
                        ) : row.statusText === 'Tamam' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            Tamam
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200 text-[10px] font-bold">
                            Stok Yok
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-3">
          <div className="text-xs text-gray-500">
            Barkodlar Excel dosyasında metin formatında saklanır; uzun barkod numaraları bozulmaz.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-gray-900 hover:bg-gray-800 text-white font-bold text-xs rounded-xl transition shrink-0"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
