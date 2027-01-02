import React, { useState } from 'react';
import {
  SessionReportData,
  PdfOrientation,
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
  const [orientation, setOrientation] = useState<PdfOrientation>('landscape');
  const [actionError, setActionError] = useState<string | null>(null);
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
  const isZeroUncounted =
    report.mode === 'COUNT' && report.countReconcileMode === 'ZERO_UNCOUNTED';
  const hasCountZeroWarning = isZeroUncounted && report.stats.zeroedBoxCount > 0;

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
            onClick={async () => {
              try {
                setActionError(null);
                await exportSessionToXLSX(report);
              } catch (err) {
                setActionError(
                  err instanceof Error
                    ? `Excel oluşturulamadı: ${err.message}`
                    : 'Excel indirilirken bir hata oluştu.'
                );
              }
            }}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Excel İndir</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                setActionError(null);
                await exportSessionToPDF(report, orientation);
              } catch (err) {
                setActionError(
                  err instanceof Error
                    ? `PDF oluşturulamadı: ${err.message}`
                    : 'PDF indirilirken bir hata oluştu.'
                );
              }
            }}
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

      {actionError && (
        <div className="bg-rose-950 border-b border-rose-800 text-rose-100 px-4 py-2 text-xs flex items-center justify-between gap-2 shrink-0">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-semibold underline shrink-0 cursor-pointer"
          >
            Kapat
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-3 sm:p-6 flex justify-center">
        <article
          className={`bg-white text-slate-900 w-full min-h-[600px] shadow-2xl border border-slate-200 rounded-sm overflow-hidden flex flex-col self-start transition-all ${
            orientation === 'portrait' ? 'max-w-[794px]' : 'max-w-[1120px]'
          }`}
        >
          <div className={`h-2 w-full ${accentBar}`} />

          <div className="p-4 sm:p-7 space-y-4 flex-1">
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
                    : isZeroUncounted
                    ? 'Tam sayım modu: Sayılan koliler güncellenir, sayılmayan tüm eski stoklar 0 yapılır.'
                    : 'Onay sonrasında sayılan kolilerin stoku yeni sayım değerine güncellenecektir; sayılmayanlar korunur.'}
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

            {hasCountZeroWarning && (
              <div className="bg-rose-50 border border-rose-300 rounded-lg px-4 py-2.5 text-xs sm:text-sm text-rose-950 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>
                  <strong>Kıyas Uyarısı:</strong> Sayılmayan{' '}
                  <strong>{report.stats.zeroedBoxCount}</strong> kolideki toplam{' '}
                  <strong className="font-mono tabular-nums">
                    {report.stats.uncountedStockUnits}
                  </strong>{' '}
                  adet eski stok <strong>0</strong> olarak güncellenecektir.
                </span>
              </div>
            )}

            <section className="bg-slate-200 border border-slate-300 rounded-md overflow-hidden">
              <div
                className={`grid gap-px ${
                  isShipment
                    ? 'grid-cols-2 sm:grid-cols-4'
                    : isOutbound
                    ? orientation === 'portrait'
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 lg:grid-cols-5'
                    : orientation === 'portrait'
                    ? 'grid-cols-2 sm:grid-cols-3'
                    : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                }`}
              >
                {isShipment ? (
                  <>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Etkilenen Ürün</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {report.stats.affectedProductCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Etkilenen Koli</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {report.stats.affectedPackageCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Toplam Gelen</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                        +{report.stats.totalIncomingUnits}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Görünüm</span>
                      <span className="text-xs font-bold text-slate-900 whitespace-nowrap">
                        {isProductView ? 'Ürün Bazlı' : 'Koli Bazlı'}
                      </span>
                    </div>
                  </>
                ) : isOutbound ? (
                  <>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Çıkacak Ürün</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {report.stats.affectedProductCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Çıkacak Koli</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {report.stats.affectedPackageCount}
                      </span>
                    </div>
                    <div className="bg-rose-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-rose-900 truncate">Fiili Düşüş</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-rose-700">
                        −{report.stats.totalOutgoingUnits}
                      </span>
                    </div>
                    <div className="bg-orange-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-orange-900 truncate">Eksik / Dengesiz</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-orange-700">
                        {report.stats.incompleteProductCount}
                      </span>
                    </div>
                    <div className="bg-amber-50 px-3 py-2 flex items-center justify-between gap-2 col-span-2 sm:col-span-1">
                      <span className="text-xs text-amber-900 truncate">0&apos;a İnecek</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-amber-800">
                        {report.stats.clampedBoxCount}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Sayılan</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {report.stats.countedBoxCount}
                      </span>
                    </div>
                    <div
                      className={`px-3 py-2 flex items-center justify-between gap-2 ${
                        report.stats.zeroedBoxCount > 0 ? 'bg-rose-50' : 'bg-slate-50'
                      }`}
                    >
                      <span
                        className={`text-xs truncate ${
                          report.stats.zeroedBoxCount > 0 ? 'text-rose-900' : 'text-slate-600'
                        }`}
                      >
                        Sayılmayan
                      </span>
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${
                          report.stats.zeroedBoxCount > 0 ? 'text-rose-700' : 'text-slate-900'
                        }`}
                      >
                        {report.stats.uncountedBoxCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Fazla (+)</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                        {report.stats.surplusBoxCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Eksik (−)</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-rose-700">
                        {report.stats.shortageBoxCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Eşit (0)</span>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-700">
                        {report.stats.equalBoxCount}
                      </span>
                    </div>
                    <div className="bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 truncate">Net Fark</span>
                      <span
                        className={`text-sm font-bold font-mono tabular-nums ${
                          report.stats.netDiffUnits > 0
                            ? 'text-emerald-700'
                            : report.stats.netDiffUnits < 0
                            ? 'text-rose-700'
                            : 'text-slate-800'
                        }`}
                      >
                        {formatSigned(report.stats.netDiffUnits)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </section>

            <div className="overflow-x-auto border border-slate-300 rounded-sm">
              {isProductView ? (
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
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
                      {report.mode === 'COUNT' && (
                        <th className="text-right font-semibold px-3 py-2.5">Takım Fark</th>
                      )}
                      <th className="text-center font-semibold px-3 py-2.5">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.productRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={isShipment ? 7 : 8}
                          className="text-center py-8 text-slate-500"
                        >
                          Seçilen filtreye uygun kayıt bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      report.productRows.map((row, idx) => (
                        <tr
                          key={row.productId}
                          className={`${
                            report.mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                              ? 'bg-rose-50/40 text-slate-900'
                              : idx % 2 === 1
                              ? 'bg-slate-50'
                              : 'bg-white'
                          } ${
                            row.countedKoliCount === 0 && row.diffTotal === 0
                              ? 'text-slate-500'
                              : 'text-slate-800'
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
                                : report.mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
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
                            className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                              report.mode === 'COUNT'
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
                            {isShipment || isOutbound
                              ? row.newTotal
                              : formatSigned(row.diffTotal)}
                          </td>
                          <td className="px-3 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                            {row.oldCompleteSets} → {row.newCompleteSets}
                          </td>
                          {report.mode === 'COUNT' && (
                            <td
                              className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                                row.setDiff > 0
                                  ? 'text-emerald-700'
                                  : row.setDiff < 0
                                  ? 'text-rose-700'
                                  : row.countedKoliCount === 0
                                  ? 'text-slate-400'
                                  : 'text-slate-600'
                              }`}
                            >
                              {formatSigned(row.setDiff)}
                            </td>
                          )}
                          <td
                            className={`px-3 py-2 text-center whitespace-nowrap font-medium ${
                              isOutbound &&
                              (row.statusText === 'Eksik Koli' ||
                                row.statusText === 'Dengesiz Adet' ||
                                row.statusText === "0'a İnecek")
                                ? 'text-orange-700 font-semibold'
                                : report.mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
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
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2.5">Ürün Adı</th>
                      <th className="text-left font-semibold px-3 py-2.5">Koli</th>
                      <th className="text-left font-semibold px-3 py-2.5">Barkod</th>
                      {!isOutbound && (
                        <th className="text-center font-semibold px-3 py-2.5">Tip</th>
                      )}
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
                          className={`${
                            report.mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
                              ? 'bg-rose-50/40 text-slate-900'
                              : idx % 2 === 1
                              ? 'bg-slate-50'
                              : 'bg-white'
                          } ${!row.isCounted && row.diff === 0 ? 'text-slate-500' : 'text-slate-800'}`}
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
                                : report.mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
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
                            className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                              report.mode === 'COUNT'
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
                            {isShipment || isOutbound ? row.newQty : formatSigned(row.diff)}
                          </td>
                          <td
                            className={`px-3 py-2 text-center whitespace-nowrap font-medium ${
                              isOutbound && (row.willClampToZero || row.statusText === 'Eksik Koli')
                                ? 'text-orange-700 font-semibold'
                                : report.mode === 'COUNT' && row.statusText === 'Sıfırlanacak'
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
