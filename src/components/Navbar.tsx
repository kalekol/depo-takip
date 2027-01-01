import React, { useState, useEffect, useRef } from 'react';
import {
  Boxes,
  FolderOpen,
  PlusCircle,
  History,
  Download,
  FileSpreadsheet,
  Smartphone,
  X,
  Share,
  Menu,
  Tag,
  Trash2,
  Truck,
  PackageMinus,
  ClipboardCheck,
  FileText,
} from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall';

interface NavbarProps {
  onOpenCategoryManager: () => void;
  onOpenAddProduct: () => void;
  onOpenDeleteManager?: () => void;
  onOpenShipment?: () => void;
  onOpenOutbound?: () => void;
  onOpenStockCount?: () => void;
  onOpenStockReport?: () => void;
  hasShipmentDraft?: boolean;
  hasOutboundDraft?: boolean;
  hasCountDraft?: boolean;
  onOpenHistory: () => void;
  onExportCSV: () => void;
  onOpenPrintLabels: () => void;
  onOpenExcelImport?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenCategoryManager,
  onOpenAddProduct,
  onOpenDeleteManager,
  onOpenShipment,
  onOpenOutbound,
  onOpenStockCount,
  onOpenStockReport,
  hasShipmentDraft = false,
  hasOutboundDraft = false,
  hasCountDraft = false,
  onOpenHistory,
  onExportCSV,
  onOpenPrintLabels,
  onOpenExcelImport,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleInstallClick = async () => {
    setIsMenuOpen(false);
    if (isInstallable) {
      await install();
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  };

  const runAndClose = (fn: () => void) => {
    setIsMenuOpen(false);
    fn();
  };

  return (
    <>
      <header className="bg-gray-900 text-white border-b border-gray-800 sticky top-0 z-40 w-full">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 w-full">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-3">
            {/* Brand Title */}
            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0 min-w-0">
              <div className="p-1.5 sm:p-2 bg-amber-500 rounded-lg text-gray-950 flex-shrink-0">
                <Boxes className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              </div>
              <span className="text-sm sm:text-lg font-black tracking-tight text-white whitespace-nowrap truncate">
                KOLİ & DEPO<span className="text-amber-400">TAKİP</span>
              </span>
            </div>

            {/* Single Menu Button */}
            <div className="relative flex-shrink-0" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
                className="min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 bg-gray-800 hover:bg-gray-700 text-white font-semibold text-xs sm:text-sm rounded-xl border border-gray-700 transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isMenuOpen ? (
                  <X className="w-4 h-4 text-amber-400" />
                ) : (
                  <Menu className="w-4 h-4 text-amber-400" />
                )}
                <span>Menü</span>
              </button>

              {isMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-white text-gray-900 rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50"
                >
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runAndClose(onOpenAddProduct)}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-gray-900 hover:bg-amber-50 flex items-center gap-3 transition"
                    >
                      <PlusCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Yeni Ürün Ekle</span>
                    </button>

                    {onOpenDeleteManager && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runAndClose(onOpenDeleteManager)}
                        className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-3 transition"
                      >
                        <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Ürün / Koli Sil</span>
                      </button>
                    )}

                    {(onOpenShipment || onOpenOutbound || onOpenStockCount) && (
                      <div className="my-1 border-t border-gray-100 pt-1 space-y-0.5">
                        {onOpenShipment && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAndClose(onOpenShipment)}
                            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-gray-900 hover:bg-emerald-50 flex items-center gap-3 transition"
                          >
                            <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="truncate">
                              Sevkiyat Al
                              {hasShipmentDraft && (
                                <span className="ml-1.5 text-xs font-medium text-amber-600">
                                  · Taslak
                                </span>
                              )}
                            </span>
                          </button>
                        )}

                        {onOpenOutbound && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAndClose(onOpenOutbound)}
                            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-rose-800 hover:bg-rose-50 flex items-center gap-3 transition"
                          >
                            <PackageMinus className="w-4 h-4 text-rose-600 shrink-0" />
                            <span className="truncate">
                              Sevkiyat Çıkar
                              {hasOutboundDraft && (
                                <span className="ml-1.5 text-xs font-medium text-amber-600">
                                  · Taslak
                                </span>
                              )}
                            </span>
                          </button>
                        )}

                        {onOpenStockCount && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAndClose(onOpenStockCount)}
                            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-gray-900 hover:bg-sky-50 flex items-center gap-3 transition"
                          >
                            <ClipboardCheck className="w-4 h-4 text-sky-600 shrink-0" />
                            <span className="truncate">
                              Depo Sayım
                              {hasCountDraft && (
                                <span className="ml-1.5 text-xs font-medium text-amber-600">
                                  · Taslak
                                </span>
                              )}
                            </span>
                          </button>
                        )}

                        {onOpenStockReport && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAndClose(onOpenStockReport)}
                            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-gray-900 hover:bg-slate-100 flex items-center gap-3 transition"
                          >
                            <FileText className="w-4 h-4 text-slate-700 shrink-0" />
                            <span className="truncate">Stok Durum Raporu</span>
                          </button>
                        )}
                      </div>
                    )}

                    {onOpenExcelImport && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runAndClose(onOpenExcelImport)}
                        className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-medium text-gray-800 hover:bg-gray-100 flex items-center gap-3 transition"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>Excel ile Yükle</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runAndClose(onOpenPrintLabels)}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-medium text-gray-800 hover:bg-gray-100 flex items-center gap-3 transition"
                    >
                      <Tag className="w-4 h-4 text-gray-600 shrink-0" />
                      <span>Etiket Yazdır</span>
                    </button>
                  </div>

                  <div className="border-t border-gray-100 p-1.5 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runAndClose(onOpenCategoryManager)}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-medium text-gray-800 hover:bg-gray-100 flex items-center gap-3 transition"
                    >
                      <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Kategoriler</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runAndClose(onOpenHistory)}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-medium text-gray-800 hover:bg-gray-100 flex items-center gap-3 transition"
                    >
                      <History className="w-4 h-4 text-gray-600 shrink-0" />
                      <span>İşlem Geçmişi</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runAndClose(onExportCSV)}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-medium text-gray-800 hover:bg-gray-100 flex items-center gap-3 transition"
                    >
                      <Download className="w-4 h-4 text-gray-600 shrink-0" />
                      <span>Excel / Rapor İndir</span>
                    </button>
                  </div>

                  {!isInstalled && (isInstallable || isIOS) && (
                    <div className="border-t border-gray-100 p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleInstallClick}
                        className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-indigo-700 hover:bg-indigo-50 flex items-center gap-3 transition"
                      >
                        <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>Uygulamayı Yükle</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* iOS Safari PWA Installation Modal Guide */}
      {showIOSModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-sm w-full p-6 text-white shadow-2xl relative">
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-800"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl">
                <Smartphone className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold">iPhone / iPad'e Yükle</h3>
            </div>
            <p className="text-sm text-gray-300 mb-4">
              Bu uygulamayı ana ekranınıza ekleyip uygulama gibi açmak için Safari alt menüsündeki:
            </p>
            <ol className="text-xs text-gray-300 space-y-3 mb-6 bg-gray-950/60 p-4 rounded-xl border border-gray-800">
              <li className="flex items-center space-x-2">
                <span className="font-bold text-amber-400 w-5">1.</span>
                <span className="flex items-center space-x-1">
                  <span>Safari alt çubuğundaki</span>
                  <Share className="w-4 h-4 text-blue-400 inline" />
                  <strong className="text-white">Paylaş</strong>
                  <span>butonuna basın.</span>
                </span>
              </li>
              <li className="flex items-center space-x-2">
                <span className="font-bold text-amber-400 w-5">2.</span>
                <span>Açılan menüde aşağı kaydırın ve <strong className="text-white">"Ana Ekrana Ekle"</strong> seçeneğine dokunun.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-gray-950 font-black rounded-xl text-sm transition"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
};

