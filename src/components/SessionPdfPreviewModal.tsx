import React from 'react';
import {
  SessionReportData,
  formatDateTR,
  formatSigned,
  exportSessionToPDF,
  exportSessionToXLSX,
} from '../lib/stockSession';
import { X, Download, FileSpreadsheet } from 'lucide-react';

interface SessionPdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: SessionReportData | null;
}

export const SessionPdfPreviewModal: React.FC<SessionPdfPreviewModalProps> = ({
  isOpen,
  onClose,
  report,
}) => {
  if (!isOpen || !report) return null;

  const isShipment = report.mode === 'SHIPMENT';
  const isProductView = report.viewMode === 'PRODUCT_SUMMARY';
  const filterLabel =
    report.filter === 'ALL_ITEMS'
      ? 'Tüm Ürün / Koliler'
      : report.filter === 'DIFF_ONLY'
      ? isShipment
        ? 'Sadece Gelenler'
        : 'Sadece Fark Olanlar'
      : isShipment
      ? 'Sadece Eklenenler'
      : 'Sadece Sayılanlar';

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-900/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="PDF Rapor Önizleme"
    >
      <div className="bg-slate-950 text-white border-b border-slate-800 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold truncate">
            {isShipment ? 'Sevkiyat Kabul Raporu Önizleme' : 'Depo Sayım ve Fark Raporu Önizleme'}
          </h3>
          <p className="text-xs text-slate-400 truncate">
            {isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'} · {filterLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportSessionToXLSX(report)}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Excel İndir</span>
          </button>

          <button
            type="button"
            onClick={() => exportSessionToPDF(report)}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
              isShipment
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>PDF İndir</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Önizlemeyi kapat"
            className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-8 flex justify-center">
        <article className="bg-white text-slate-900 w-full max-w-[1120px] min-h-[600px] shadow-2xl border border-slate-200 rounded-sm overflow-hidden flex flex-col self-start">
          <div className={`h-2 w-full ${isShipment ? 'bg-emerald-600' : 'bg-blue-600'}`} />

          <div className="p-5 sm:p-10 space-y-6 flex-1">
            <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200 pb-5">
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  {isShipment ? 'Sevkiyat Kabul Raporu' : 'Depo Sayım ve Fark Raporu'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  {isShipment
                    ? 'Onay sonrasında gelen adetler mevcut stoka eklenecektir.'
                    : 'Onay sonrasında sayılan kolilerin stoku yeni sayım değerine güncellenecektir; sayılmayanlar değişmez.'}
                </p>
              </div>

              <div className="text-xs text-slate-600 sm:text-right space-y-0.5 tabular-nums">
                <div className="font-semibold text-slate-800">
                  Tarih: {formatDateTR(report.generatedAt)}
                </div>
                <div>
                  {isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'} · {filterLabel}
                </div>
              </div>
            </header>

            {report.note && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs sm:text-sm text-slate-700">
                <span className="font-semibold text-slate-900 mr-2">Belge / Not:</span>
                <span>{report.note}</span>
              </div>
            )}

            <section
              className={`grid gap-3 ${
                isShipment ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-5'
              }`}
            >
              {isShipment ? (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Etkilenen Ürün</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {report.stats.affectedProductCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Etkilenen Koli</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {report.stats.affectedPackageCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Toplam Gelen</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                      +{report.stats.totalIncomingUnits}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Rapor Tipi</div>
                    <div className="text-sm font-bold text-slate-900 mt-1.5">
                      {isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Sayılan Koli</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {report.stats.affectedPackageCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Fazla (+)</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                      {report.stats.surplusBoxCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Eksik (-)</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-0.5">
                      {report.stats.shortageBoxCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Eşit (0)</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-700 mt-0.5">
                      {report.stats.equalBoxCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 col-span-2 sm:col-span-1">
                    <div className="text-xs text-slate-500">Net Fark</div>
                    <div
                      className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                        report.stats.netDiffUnits > 0
                          ? 'text-emerald-700'
                          : report.stats.netDiffUnits < 0
                          ? 'text-rose-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {formatSigned(report.stats.netDiffUnits)}
                    </div>
                  </div>
                </>
              )}
            </section>

            <div className="overflow-x-auto border border-slate-300 rounded-sm">
              {isProductView ? (
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                      <th className="text-left font-semibold px-3 py-2.5">Kategori</th>
                      <th className="text-center font-semibold px-3 py-2.5">
                        {isShipment ? 'İşlem / Koli' : 'Sayılan / Koli'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment ? 'Mevcut' : 'Eski Stok'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment ? 'Gelen (+)' : 'Yeni Sayım'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment ? 'Yeni Toplam' : 'Fark'}
                      </th>
                      <th className="text-center font-semibold px-3 py-2.5">Takım (E→Y)</th>
                      {!isShipment && (
                        <th className="text-right font-semibold px-3 py-2.5">Takım Fark</th>
                      )}
                      <th className="text-center font-semibold px-3 py-2.5">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.productRows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-8 text-slate-500">
                          Seçilen filtreye uygun kayıt bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      report.productRows.map((row, idx) => (
                        <tr
                          key={row.productId}
                          className={`${idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'} ${
                            row.countedKoliCount === 0 ? 'text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {row.productName}
                          </td>
                          <td className="px-3 py-2">{row.category}</td>
                          <td className="px-3 py-2 text-center font-mono tabular-nums">
                            {row.countedKoliCount}/{row.totalKoliCount}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.oldTotal}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums ${
                              isShipment && row.diffTotal > 0 ? 'font-bold text-emerald-700' : ''
                            }`}
                          >
                            {isShipment
                              ? row.diffTotal > 0
                                ? `+${row.diffTotal}`
                                : '0'
                              : row.countedKoliCount > 0
                              ? row.newTotal
                              : '-'}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                              !isShipment
                                ? row.countedKoliCount === 0
                                  ? 'text-slate-400'
                                  : row.diffTotal > 0
                                  ? 'text-emerald-700'
                                  : row.diffTotal < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-600'
                                : 'text-slate-900'
                            }`}
                          >
                            {isShipment
                              ? row.newTotal
                              : row.countedKoliCount > 0
                              ? formatSigned(row.diffTotal)
                              : '-'}
                          </td>
                          <td className="px-3 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                            {row.oldCompleteSets} → {row.newCompleteSets}
                          </td>
                          {!isShipment && (
                            <td
                              className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                                row.countedKoliCount === 0
                                  ? 'text-slate-400'
                                  : row.setDiff > 0
                                  ? 'text-emerald-700'
                                  : row.setDiff < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {row.countedKoliCount > 0 ? formatSigned(row.setDiff) : '-'}
                            </td>
                          )}
                          <td className="px-3 py-2 text-center whitespace-nowrap font-medium">
                            {row.statusText}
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
                      <th className="text-center font-semibold px-3 py-2.5">Tip</th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment ? 'Mevcut' : 'Eski'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment ? 'Gelen (+)' : 'Yeni Sayım'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment ? 'Yeni Stok' : 'Fark'}
                      </th>
                      <th className="text-center font-semibold px-3 py-2.5">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.packageRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-slate-500">
                          Seçilen filtreye uygun koli bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      report.packageRows.map((row, idx) => (
                        <tr
                          key={`${row.productId}::${row.koliId}`}
                          className={`${idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'} ${
                            !row.isCounted ? 'text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {row.productName}
                          </td>
                          <td className="px-3 py-2">
                            {row.koliOrder} · {row.koliName}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {row.barcode || '-'}
                          </td>
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            {row.isShared ? row.sharedInfo : 'Tekil'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.oldQty}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums ${
                              isShipment && row.enteredQty ? 'font-bold text-emerald-700' : ''
                            }`}
                          >
                            {isShipment
                              ? row.enteredQty
                                ? `+${row.enteredQty}`
                                : '0'
                              : row.isCounted
                              ? row.enteredQty ?? 0
                              : '-'}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                              !isShipment
                                ? !row.isCounted
                                  ? 'text-slate-400'
                                  : row.diff > 0
                                  ? 'text-emerald-700'
                                  : row.diff < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-600'
                                : 'text-slate-900'
                            }`}
                          >
                            {isShipment
                              ? row.newQty
                              : row.isCounted
                              ? formatSigned(row.diff)
                              : '-'}
                          </td>
                          <td className="px-3 py-2 text-center whitespace-nowrap font-medium">
                            {row.statusText}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <footer className="border-t border-slate-200 px-5 sm:px-10 py-3 flex items-center justify-between text-xs text-slate-500">
            <span>Koli & Depo Takip Sistemi</span>
            <span className="font-mono tabular-nums">
              {isProductView
                ? `${report.productRows.length} ürün`
                : `${report.packageRows.length} koli`}
            </span>
          </footer>
        </article>
      </div>
    </div>
  );
};
