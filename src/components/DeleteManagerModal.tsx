import React, { useState, useEffect, useMemo } from 'react';
import { Product } from '../types';
import { buildSharedBarcodeMap, normalizeBarcode } from '../lib/setCalculator';
import {
  X,
  Trash2,
  Search,
  Boxes,
  Package,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Barcode,
  Filter,
} from 'lucide-react';

interface DeleteManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onDeleteProducts: (productIds: string[], reasonLabel: string) => void;
  onDeletePackages: (productId: string, koliIds: string[]) => void;
}

type PendingDeleteTarget =
  | {
      type: 'SINGLE_PRODUCT';
      product: Product;
    }
  | {
      type: 'MULTI_PRODUCTS';
      products: Product[];
    }
  | {
      type: 'ALL_PRODUCTS';
      products: Product[];
    }
  | {
      type: 'PACKAGES';
      product: Product;
      koliIds: string[];
      willDeleteWholeProduct: boolean;
    };

export const DeleteManagerModal: React.FC<DeleteManagerModalProps> = ({
  isOpen,
  onClose,
  products,
  onDeleteProducts,
  onDeletePackages,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());

  // Drill-down package deletion view
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [selectedKoliIds, setSelectedKoliIds] = useState<Set<string>>(new Set());

  // Two-step confirmation state
  const [pendingTarget, setPendingTarget] = useState<PendingDeleteTarget | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);

  // Feedback banner
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchTerm('');
    setCategoryFilter('ALL');
    setSelectedProductIds(new Set());
    setActiveProductId(null);
    setSelectedKoliIds(new Set());
    setPendingTarget(null);
    setConfirmChecked(false);
    setSuccessMessage(null);
  }, [isOpen]);

  // Keep selections clean if live product list shrinks (e.g. cloud sync)
  useEffect(() => {
    const validProdIds = new Set(products.map((p) => p.id));
    setSelectedProductIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validProdIds.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
    if (activeProductId && !validProdIds.has(activeProductId)) {
      setActiveProductId(null);
      setSelectedKoliIds(new Set());
    }
  }, [products, activeProductId]);

  const sharedBarcodeMap = useMemo(() => buildSharedBarcodeMap(products), [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((prod) => {
      if (categoryFilter !== 'ALL' && prod.category !== categoryFilter) return false;
      if (!q) return true;
      if (prod.name.toLowerCase().includes(q)) return true;
      if ((prod.category || '').toLowerCase().includes(q)) return true;
      return prod.packages.some(
        (pkg) =>
          pkg.name.toLowerCase().includes(q) ||
          (pkg.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, searchTerm]);

  const activeProduct = useMemo(
    () => (activeProductId ? products.find((p) => p.id === activeProductId) || null : null),
    [products, activeProductId]
  );

  const sortedActivePackages = useMemo(() => {
    if (!activeProduct) return [];
    return [...activeProduct.packages].sort((a, b) => a.koliIndex - b.koliIndex);
  }, [activeProduct]);

  if (!isOpen) return null;

  const allVisibleSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedProductIds.has(p.id));

  const toggleSelectAllVisible = () => {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        filteredProducts.forEach((p) => next.delete(p.id));
      } else {
        filteredProducts.forEach((p) => next.add(p.id));
      }
      return next;
    });
  };

  const toggleProductSelect = (id: string) => {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleKoliSelect = (koliId: string) => {
    setSelectedKoliIds((prev) => {
      const next = new Set(prev);
      if (next.has(koliId)) next.delete(koliId);
      else next.add(koliId);
      return next;
    });
  };

  const allActiveKolisSelected =
    sortedActivePackages.length > 0 &&
    sortedActivePackages.every((pkg) => selectedKoliIds.has(pkg.koliId));

  const toggleSelectAllKolis = () => {
    if (allActiveKolisSelected) {
      setSelectedKoliIds(new Set());
    } else {
      setSelectedKoliIds(new Set(sortedActivePackages.map((pkg) => pkg.koliId)));
    }
  };

  const openConfirm = (target: PendingDeleteTarget) => {
    setSuccessMessage(null);
    setConfirmChecked(false);
    setPendingTarget(target);
  };

  const handleConfirmDelete = () => {
    if (!pendingTarget || !confirmChecked) return;

    if (pendingTarget.type === 'SINGLE_PRODUCT') {
      onDeleteProducts([pendingTarget.product.id], 'Ürün Silindi');
      setSelectedProductIds((prev) => {
        const next = new Set(prev);
        next.delete(pendingTarget.product.id);
        return next;
      });
      setSuccessMessage(`"${pendingTarget.product.name}" silindi ve işlem geçmişine kaydedildi.`);
    } else if (pendingTarget.type === 'MULTI_PRODUCTS') {
      const ids = pendingTarget.products.map((p) => p.id);
      onDeleteProducts(ids, 'Seçili Ürünler Silindi (Toplu)');
      setSelectedProductIds(new Set());
      setSuccessMessage(`${ids.length} ürün silindi ve işlem geçmişine kaydedildi.`);
    } else if (pendingTarget.type === 'ALL_PRODUCTS') {
      const ids = pendingTarget.products.map((p) => p.id);
      onDeleteProducts(ids, 'Tüm Ürünler Silindi');
      setSelectedProductIds(new Set());
      setActiveProductId(null);
      setSelectedKoliIds(new Set());
      setSuccessMessage(`Tüm katalog (${ids.length} ürün) silindi ve işlem geçmişine kaydedildi.`);
    } else if (pendingTarget.type === 'PACKAGES') {
      const { product, koliIds, willDeleteWholeProduct } = pendingTarget;
      onDeletePackages(product.id, koliIds);
      setSelectedKoliIds(new Set());
      if (willDeleteWholeProduct) {
        setActiveProductId(null);
        setSuccessMessage(
          `"${product.name}" ürününün tüm kolileri silindiği için ürün tamamen kaldırıldı.`
        );
      } else {
        setSuccessMessage(
          `"${product.name}" ürününden ${koliIds.length} koli silindi ve kalan koliler yeniden sıralandı.`
        );
      }
    }

    setConfirmChecked(false);
    setPendingTarget(null);
  };

  // Compute summary details for confirmation screen
  const confirmMeta = (() => {
    if (!pendingTarget) return null;
    if (pendingTarget.type === 'SINGLE_PRODUCT') {
      const p = pendingTarget.product;
      const totalQty = p.packages.reduce((s, pkg) => s + pkg.quantity, 0);
      const hasShared = p.packages.some((pkg) => {
        const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
        return info && info.productCount > 1;
      });
      return {
        title: 'Ürünü Kalıcı Olarak Sil',
        subtitle: `"${p.name}" ürünü ve tüm kolileri (${p.packages.length} koli · ${totalQty} adet) silinecek.`,
        items: [
          {
            key: p.id,
            primary: p.name,
            secondary: `${p.category} · ${p.packages.length} koli · ${totalQty} adet`,
          },
        ],
        hasShared,
        isFullProductFromPackages: false,
      };
    }

    if (pendingTarget.type === 'MULTI_PRODUCTS' || pendingTarget.type === 'ALL_PRODUCTS') {
      const list = pendingTarget.products;
      const totalKolis = list.reduce((s, p) => s + p.packages.length, 0);
      const totalQty = list.reduce(
        (s, p) => s + p.packages.reduce((ps, pkg) => ps + pkg.quantity, 0),
        0
      );
      const hasShared = list.some((p) =>
        p.packages.some((pkg) => {
          const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
          return info && info.productCount > 1;
        })
      );
      return {
        title:
          pendingTarget.type === 'ALL_PRODUCTS'
            ? 'Tüm Ürünleri Kalıcı Olarak Sil'
            : `${list.length} Ürünü Kalıcı Olarak Sil`,
        subtitle: `Toplam ${list.length} ürün · ${totalKolis} koli · ${totalQty} adet stok silinecek.`,
        items: list.map((p) => {
          const qty = p.packages.reduce((s, pkg) => s + pkg.quantity, 0);
          return {
            key: p.id,
            primary: p.name,
            secondary: `${p.category} · ${p.packages.length} koli · ${qty} adet`,
          };
        }),
        hasShared,
        isFullProductFromPackages: false,
      };
    }

    // PACKAGES
    const { product, koliIds, willDeleteWholeProduct } = pendingTarget;
    const idSet = new Set(koliIds);
    const chosen = product.packages
      .filter((pkg) => idSet.has(pkg.koliId))
      .sort((a, b) => a.koliIndex - b.koliIndex);
    const totalQty = chosen.reduce((s, pkg) => s + pkg.quantity, 0);
    const hasShared = chosen.some((pkg) => {
      const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
      return info && info.productCount > 1;
    });
    return {
      title: willDeleteWholeProduct
        ? 'Tüm Koliler ve Ürün Silinecek'
        : `${chosen.length} Koliyi Kalıcı Olarak Sil`,
      subtitle: willDeleteWholeProduct
        ? `"${product.name}" ürününün tüm kolilerini seçtiniz. Onay verdiğinizde ürün de tamamen silinecektir.`
        : `"${product.name}" ürününden ${chosen.length} koli (${totalQty} adet) silinecek.`,
      items: chosen.map((pkg) => ({
        key: pkg.koliId,
        primary: `Koli ${pkg.koliIndex}/${product.packages.length} · ${pkg.name}`,
        secondary: `${pkg.barcode || 'Barkod yok'} · ${pkg.quantity} adet`,
      })),
      hasShared,
      isFullProductFromPackages: willDeleteWholeProduct,
    };
  })();

  const selectedProductList = products.filter((p) => selectedProductIds.has(p.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ürün ve Koli Silme Merkezi"
    >
      <div className="bg-white w-full h-full sm:h-[88vh] sm:max-w-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-rose-600 text-white shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                {pendingTarget
                  ? 'Silme Onayı'
                  : activeProduct
                  ? `Koli Bazlı Sil · ${activeProduct.name}`
                  : 'Ürün / Koli Sil'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {pendingTarget
                  ? 'Devam etmeden önce listeyi kontrol edip onaylayın'
                  : activeProduct
                  ? 'Silmek istediğiniz kolileri seçin veya tümünü kaldırın'
                  : 'Tek tek, çoklu, toplu veya koli bazlı silme yapın'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Completion Banner */}
        {successMessage && !pendingTarget && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm text-emerald-900 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate font-medium">{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              aria-label="Mesajı kapat"
              className="text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* CONFIRMATION PANEL */}
        {pendingTarget && confirmMeta ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-rose-950">
                  {confirmMeta.title}
                </h3>
                <p className="text-xs sm:text-sm text-rose-900/90 leading-relaxed">
                  {confirmMeta.subtitle}
                </p>
              </div>
            </div>

            {confirmMeta.isFullProductFromPackages && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs sm:text-sm text-amber-950 font-medium">
                Uyarı: Bu ürünün geriye kolisi kalmayacağı için ürün kartı katalogdan tamamen
                silinecektir.
              </div>
            )}

            {/* Affected Items Preview */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700">
                Silinecek Kalemler ({confirmMeta.items.length})
              </div>
              <ul className="divide-y divide-slate-200 max-h-60 overflow-y-auto bg-white">
                {confirmMeta.items.map((item) => (
                  <li key={item.key} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {item.primary}
                    </span>
                    <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                      {item.secondary}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Isolation & History Notes */}
            <div className="text-xs text-slate-600 space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <p>
                • <strong>İşlem geçmişi korunur:</strong> Önceki hareketler silinmez; bu işlem için
                geçmişe silme kaydı eklenir.
              </p>
              {confirmMeta.hasShared && (
                <p>
                  • <strong>Ortak barkodlu koli notu:</strong> Yalnızca seçilen ürüne ait kayıt
                  silinir; aynı barkodu kullanan diğer ürünlerin stoku etkilenmez.
                </p>
              )}
            </div>

            {/* Mandatory Checkbox */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-300 bg-white cursor-pointer select-none hover:bg-slate-50 transition">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-rose-600 rounded shrink-0 cursor-pointer"
              />
              <span className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                Emin olduğumu onaylıyorum; seçili{' '}
                {confirmMeta.isFullProductFromPackages
                  ? 'kolilerin ve ürünün'
                  : 'kayıtların'}{' '}
                kalıcı olarak silinmesini kabul ediyorum.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPendingTarget(null);
                  setConfirmChecked(false);
                }}
                className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700 transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={!confirmChecked}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center gap-2 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Kalıcı Olarak Sil</span>
              </button>
            </div>
          </div>
        ) : activeProduct ? (
          /* PACKAGE DRILL-DOWN VIEW */
          <>
            <div className="border-b border-slate-200 bg-slate-50 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveProductId(null);
                  setSelectedKoliIds(new Set());
                }}
                className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Ürünlere Dön</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAllKolis}
                  className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {allActiveKolisSelected ? 'Seçimi Kaldır' : 'Tüm Kolileri Seç'}
                </button>
                <button
                  type="button"
                  disabled={selectedKoliIds.size === 0}
                  onClick={() =>
                    openConfirm({
                      type: 'PACKAGES',
                      product: activeProduct,
                      koliIds: Array.from(selectedKoliIds),
                      willDeleteWholeProduct:
                        selectedKoliIds.size >= sortedActivePackages.length,
                    })
                  }
                  className="min-h-[40px] px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Seçili Kolileri Sil ({selectedKoliIds.size})</span>
                </button>
              </div>
            </div>

            {allActiveKolisSelected && sortedActivePackages.length > 0 && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 text-xs font-medium text-amber-900 shrink-0">
                Tüm koliler seçili — onay verdiğinizde <strong>{activeProduct.name}</strong> ürünü
                de tamamen silinecektir.
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 bg-white">
              {sortedActivePackages.map((pkg) => {
                const isSelected = selectedKoliIds.has(pkg.koliId);
                const shared = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                const isShared = Boolean(shared && shared.productCount > 1);
                return (
                  <div
                    key={pkg.koliId}
                    className={`px-4 sm:px-6 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-rose-50/60' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleKoliSelect(pkg.koliId)}
                        className="w-5 h-5 accent-rose-600 rounded shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-2">
                          <Package className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="truncate">
                            Koli {pkg.koliIndex}/{sortedActivePackages.length} · {pkg.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Barcode className="w-3.5 h-3.5 text-slate-400" />
                            {pkg.barcode || 'Barkod yok'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Stok: {pkg.quantity}</span>
                          {isShared && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans font-semibold text-amber-700">
                                Ortak ({shared!.productCount} ürün)
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        openConfirm({
                          type: 'PACKAGES',
                          product: activeProduct,
                          koliIds: [pkg.koliId],
                          willDeleteWholeProduct: sortedActivePackages.length === 1,
                        })
                      }
                      className="min-h-[40px] px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Sil</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <footer className="border-t border-slate-200 bg-slate-50 px-4 sm:px-6 py-3 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs text-slate-600 font-mono tabular-nums">
                {sortedActivePackages.length} koli kayıtlı
              </span>
              <button
                type="button"
                onClick={() =>
                  openConfirm({
                    type: 'PACKAGES',
                    product: activeProduct,
                    koliIds: sortedActivePackages.map((p) => p.koliId),
                    willDeleteWholeProduct: true,
                  })
                }
                className="min-h-[40px] px-3.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-xs font-bold text-rose-700 cursor-pointer"
              >
                Tüm Kolileri ve Ürünü Sil
              </button>
            </footer>
          </>
        ) : (
          /* MAIN PRODUCT LIST VIEW */
          <>
            <div className="border-b border-slate-200 bg-slate-50 px-4 sm:px-6 py-3 space-y-2.5 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Ürün, koli adı veya barkod ara..."
                    className="w-full min-h-[42px] pl-9 pr-9 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      aria-label="Aramayı temizle"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {categories.length > 0 && (
                  <div className="relative shrink-0">
                    <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Kategori filtresi"
                      className="min-h-[42px] pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-slate-500"
                    >
                      <option value="ALL">Tüm Kategoriler</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={filteredProducts.length === 0}
                  onClick={toggleSelectAllVisible}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  {allVisibleSelected ? 'Seçimi Kaldır' : 'Listelenenleri Seç'}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedProductList.length === 0}
                    onClick={() =>
                      openConfirm({
                        type: 'MULTI_PRODUCTS',
                        products: selectedProductList,
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Seçilileri Sil ({selectedProductList.length})</span>
                  </button>

                  <button
                    type="button"
                    disabled={products.length === 0}
                    onClick={() =>
                      openConfirm({
                        type: 'ALL_PRODUCTS',
                        products,
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-xs font-bold text-rose-700 disabled:opacity-40 cursor-pointer"
                  >
                    Tüm Ürünleri Sil ({products.length})
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 bg-white">
              {products.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Boxes className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    Silinecek kayıtlı ürün bulunmuyor.
                  </p>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="py-14 px-6 text-center text-sm text-slate-500">
                  Arama veya kategori filtresine uygun ürün bulunamadı.
                </div>
              ) : (
                filteredProducts.map((prod) => {
                  const isSelected = selectedProductIds.has(prod.id);
                  const totalQty = prod.packages.reduce((s, pkg) => s + pkg.quantity, 0);
                  const sharedCount = prod.packages.filter((pkg) => {
                    const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                    return info && info.productCount > 1;
                  }).length;

                  return (
                    <div
                      key={prod.id}
                      className={`px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                        isSelected ? 'bg-rose-50/60' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleProductSelect(prod.id)}
                          className="w-5 h-5 accent-rose-600 rounded shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {prod.name}
                          </div>
                          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 tabular-nums">
                            <span>{prod.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{prod.packages.length} koli</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">Stok: {totalQty}</span>
                            {sharedCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-amber-700">
                                  Ortak · {sharedCount} koli
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center justify-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProductId(prod.id);
                            setSelectedKoliIds(new Set());
                          }}
                          className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1 cursor-pointer"
                        >
                          <span>Kolileri Gör</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openConfirm({
                              type: 'SINGLE_PRODUCT',
                              product: prod,
                            })
                          }
                          className="min-h-[40px] px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Sil</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <footer className="border-t border-slate-200 bg-slate-50 px-4 sm:px-6 py-3 flex items-center justify-between text-xs text-slate-600 shrink-0">
              <span className="font-mono tabular-nums">
                {filteredProducts.length} / {products.length} ürün gösteriliyor
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Kapat
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
