import React from 'react';
import {
  SessionReportData,
  formatDateTR,
  formatSigned,
  exportSessionToPDF,
  exportSessionToXLSX,
  getSessionFilterLabel,
} from '../lib/stockSession';
import { X, Download, FileSpreadsheet, AlertTriangle } from 'lucide-react';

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
  const isOutbound = report.mode === 'OUTBOUND';
  const isProductView = report.viewMode === 'PRODUCT_SUMMARY';
  const filterLabel = getSessionFilterLabel(report.filter, report.mode);

  const reportTitle = isShipment
    ? 'Sevkiyat Kabul Raporu'
    : isOutbound
    ? 'Sevkiyat Çıkış Raporu'
    : 'Depo Sayım ve Fark Raporu';

  const accentBar = isShipment
    ? 'bg-emerald-600'
    : isOutbound
    ? 'bg-rose-600'
    : 'bg-blue-600';
  const accentBtn = isShipment
    ? 'bg-emerald-600 hover:bg-emerald-500'
    : isOutbound
    ? 'bg-rose-600 hover:bg-rose-500'
    : 'bg-blue-600 hover:bg-blue-500';

  const hasOutboundWarning =
    isOutbound &&
    (report.stats.incompleteProductCount > 0 || report.stats.clampedBoxCount > 0);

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
            {reportTitle} Önizleme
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
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${accentBtn}`}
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
          <div className={`h-2 w-full ${accentBar}`} />

          <div className="p-5 sm:p-10 space-y-6 flex-1">
            <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200 pb-5">
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  {reportTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  {isShipment
                    ? 'Onay sonrasında gelen adetler mevcut stoka eklenecektir.'
                    : isOutbound
                    ? 'Onay sonrasında listelenen adetler stoktan düşülecektir; stoku yetersiz koliler 0 olarak güncellenir.'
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

            {hasOutboundWarning && (
              <div className="bg-orange-50 border border-orange-300 rounded-lg px-4 py-2.5 text-xs sm:text-sm text-orange-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-orange-600" />
                <span>
                  {report.stats.incompleteProductCount > 0 && (
                    <>
                      <strong>{report.stats.incompleteProductCount}</strong> üründe eksik koli
                      veya dengesiz adet uyarısı bulunuyor.{' '}
                    </>
                  )}
                  {report.stats.clampedBoxCount > 0 && (
                    <>
                      <strong>{report.stats.clampedBoxCount}</strong> kolide mevcut stok yetersiz
                      olduğu için stok <strong>0</strong> olarak güncellenecek.
                    </>
                  )}
                </span>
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
              ) : isOutbound ? (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Çıkacak Ürün</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {report.stats.affectedProductCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div className="text-xs text-slate-500">Çıkacak Koli</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {report.stats.affectedPackageCount}
                    </div>
                  </div>
                  <div className="bg-rose-50 border border-rose-200 rounded-lg p-3">
                    <div className="text-xs text-rose-800">Fiili Düşüş</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-0.5">
                      −{report.stats.totalOutgoingUnits}
                    </div>
                  </div>
                  <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                    <div className="text-xs text-orange-800">Eksik / Dengesiz</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-orange-700 mt-0.5">
                      {report.stats.incompleteProductCount}
                    </div>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 col-span-2 sm:col-span-1">
                    <div className="text-xs text-amber-800">0&apos;a İnecek Koli</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-amber-800 mt-0.5">
                      {report.stats.clampedBoxCount}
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
                        {isShipment
                          ? 'İşlem / Koli'
                          : isOutbound
                          ? 'Okutulan / Koli'
                          : 'Sayılan / Koli'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment || isOutbound ? 'Mevcut' : 'Eski Stok'}
                      </th>
                      {isOutbound && (
                        <th className="text-right font-semibold px-3 py-2.5">İstenen</th>
                      )}
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment
                          ? 'Gelen (+)'
                          : isOutbound
                          ? 'Düşülen (−)'
                          : 'Yeni Sayım'}
                      </th>
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment
                          ? 'Yeni Toplam'
                          : isOutbound
                          ? 'Kalan'
                          : 'Fark'}
                      </th>
                      <th className="text-center font-semibold px-3 py-2.5">Takım (E→Y)</th>
                      {report.mode === 'COUNT' && (
                        <th className="text-right font-semibold px-3 py-2.5">Takım Fark</th>
                      )}
                      <th className="text-center font-semibold px-3 py-2.5">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.productRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="text-center py-8 text-slate-500">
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
                            <div>{row.productName}</div>
                            {isOutbound && row.missingPackageNames && row.missingPackageNames.length > 0 && (
                              <div className="text-[11px] font-normal text-orange-700 mt-0.5">
                                Eksik: {row.missingPackageNames.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2">{row.category}</td>
                          <td className="px-3 py-2 text-center font-mono tabular-nums">
                            {row.countedKoliCount}/{row.totalKoliCount}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.oldTotal}
                          </td>
                          {isOutbound && (
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {row.totalRequestedOut ?? 0}
                            </td>
                          )}
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums ${
                              isShipment && row.diffTotal > 0
                                ? 'font-bold text-emerald-700'
                                : isOutbound && (row.totalActualOut ?? 0) > 0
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
                              : row.countedKoliCount > 0
                              ? row.newTotal
                              : '-'}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                              report.mode === 'COUNT'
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
                            {isShipment || isOutbound
                              ? row.newTotal
                              : row.countedKoliCount > 0
                              ? formatSigned(row.diffTotal)
                              : '-'}
                          </td>
                          <td className="px-3 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                            {row.oldCompleteSets} → {row.newCompleteSets}
                          </td>
                          {report.mode === 'COUNT' && (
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
                          <td
                            className={`px-3 py-2 text-center whitespace-nowrap font-medium ${
                              isOutbound &&
                              (row.statusText === 'Eksik Koli' ||
                                row.statusText === 'Dengesiz Adet' ||
                                row.statusText === "0'a İnecek")
                                ? 'text-orange-700 font-semibold'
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
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                      <th className="text-left font-semibold px-3 py-2.5">Koli</th>
                      <th className="text-left font-semibold px-3 py-2.5">Barkod</th>
                      {!isOutbound && (
                        <th className="text-center font-semibold px-3 py-2.5">Tip</th>
                      )}
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment || isOutbound ? 'Mevcut' : 'Eski'}
                      </th>
                      {isOutbound && (
                        <th className="text-right font-semibold px-3 py-2.5">İstenen</th>
                      )}
                      <th className="text-right font-semibold px-3 py-2.5">
                        {isShipment
                          ? 'Gelen (+)'
                          : isOutbound
                          ? 'Düşülen (−)'
                          : 'Yeni Sayım'}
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
                    {report.packageRows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-8 text-slate-500">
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
                          {!isOutbound && (
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              {row.isShared ? row.sharedInfo : 'Tekil'}
                            </td>
                          )}
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.oldQty}
                          </td>
                          {isOutbound && (
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {row.isCounted ? row.requestedQty ?? 0 : '-'}
                            </td>
                          )}
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums ${
                              isShipment && row.enteredQty
                                ? 'font-bold text-emerald-700'
                                : isOutbound && row.actualChange
                                ? row.willClampToZero
                                  ? 'font-bold text-orange-700'
                                  : 'font-bold text-rose-700'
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
                              : row.isCounted
                              ? row.enteredQty ?? 0
                              : '-'}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                              report.mode === 'COUNT'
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
                            {isShipment || isOutbound
                              ? row.newQty
                              : row.isCounted
                              ? formatSigned(row.diff)
                              : '-'}
                          </td>
                          <td
                            className={`px-3 py-2 text-center whitespace-nowrap font-medium ${
                              isOutbound && (row.willClampToZero || row.statusText === 'Eksik Koli')
                                ? 'text-orange-700 font-semibold'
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
