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
  Link2,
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
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Brief inline completion notice
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setCategoryFilter('ALL');
      setSelectedProductIds(new Set());
      setActiveProductId(null);
      setSelectedKoliIds(new Set());
      setPendingTarget(null);
      setIsConfirmed(false);
      setFeedbackMessage(null);
    }
  }, [isOpen]);

  // Prune stale selections if products change
  useEffect(() => {
    if (!isOpen) return;
    const validProdIds = new Set(products.map((p) => p.id));
    setSelectedProductIds((prev) => {
      const next = new Set(Array.from(prev).filter((id) => validProdIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
    if (activeProductId && !validProdIds.has(activeProductId)) {
      setActiveProductId(null);
      setSelectedKoliIds(new Set());
    }
  }, [products, isOpen, activeProductId]);

  const sharedBarcodeMap = useMemo(() => buildSharedBarcodeMap(products), [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'))];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((prod) => {
      if (categoryFilter !== 'ALL' && prod.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        prod.name.toLowerCase().includes(q) ||
        prod.category.toLowerCase().includes(q) ||
        (prod.sku || '').toLowerCase().includes(q) ||
        prod.packages.some(
          (pkg) =>
            pkg.name.toLowerCase().includes(q) ||
            (pkg.barcode || '').toLowerCase().includes(q)
        )
      );
    });
  }, [products, searchTerm, categoryFilter]);

  const activeProduct = useMemo(() => {
    if (!activeProductId) return null;
    return products.find((p) => p.id === activeProductId) || null;
  }, [products, activeProductId]);

  const sortedActivePackages = useMemo(() => {
    if (!activeProduct) return [];
    return [...activeProduct.packages].sort((a, b) => a.koliIndex - b.koliIndex);
  }, [activeProduct]);

  if (!isOpen) return null;

  const toggleProductSelection = (productId: string) => {
    setFeedbackMessage(null);
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const allFilteredSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedProductIds.has(p.id));

  const toggleSelectAllFiltered = () => {
    setFeedbackMessage(null);
    if (allFilteredSelected) {
      setSelectedProductIds((prev) => {
        const next = new Set(prev);
        filteredProducts.forEach((p) => next.delete(p.id));
        return next;
      });
    } else {
      setSelectedProductIds((prev) => {
        const next = new Set(prev);
        filteredProducts.forEach((p) => next.add(p.id));
        return next;
      });
    }
  };

  const toggleKoliSelection = (koliId: string) => {
    setFeedbackMessage(null);
    setSelectedKoliIds((prev) => {
      const next = new Set(prev);
      if (next.has(koliId)) next.delete(koliId);
      else next.add(koliId);
      return next;
    });
  };

  const allActiveBoxesSelected =
    sortedActivePackages.length > 0 &&
    sortedActivePackages.every((pkg) => selectedKoliIds.has(pkg.koliId));

  const toggleSelectAllBoxes = () => {
    setFeedbackMessage(null);
    if (allActiveBoxesSelected) {
      setSelectedKoliIds(new Set());
    } else {
      setSelectedKoliIds(new Set(sortedActivePackages.map((pkg) => pkg.koliId)));
    }
  };

  const openConfirm = (target: PendingDeleteTarget) => {
    setFeedbackMessage(null);
    setIsConfirmed(false);
    setPendingTarget(target);
  };

  const handleConfirmDelete = () => {
    if (!pendingTarget || !isConfirmed) return;

    if (pendingTarget.type === 'SINGLE_PRODUCT') {
      onDeleteProducts([pendingTarget.product.id], 'Ürün Silindi');
      setFeedbackMessage(`"${pendingTarget.product.name}" kalıcı olarak silindi.`);
      setSelectedProductIds((prev) => {
        const next = new Set(prev);
        next.delete(pendingTarget.product.id);
        return next;
      });
    } else if (pendingTarget.type === 'MULTI_PRODUCTS') {
      const ids = pendingTarget.products.map((p) => p.id);
      onDeleteProducts(ids, `Toplu Ürün Silme (${ids.length} ürün)`);
      setFeedbackMessage(`${ids.length} ürün kalıcı olarak silindi.`);
      setSelectedProductIds(new Set());
    } else if (pendingTarget.type === 'ALL_PRODUCTS') {
      const ids = pendingTarget.products.map((p) => p.id);
      onDeleteProducts(ids, 'Tüm Ürünler Silindi');
      setFeedbackMessage(`Tüm ürünler (${ids.length} ürün) kalıcı olarak silindi.`);
      setSelectedProductIds(new Set());
    } else if (pendingTarget.type === 'PACKAGES') {
      const count = pendingTarget.koliIds.length;
      onDeletePackages(pendingTarget.product.id, pendingTarget.koliIds);
      if (pendingTarget.willDeleteWholeProduct) {
        setFeedbackMessage(
          `"${pendingTarget.product.name}" ürününün tüm kolileri silindiği için ürün de kaldırıldı.`
        );
        setActiveProductId(null);
        setSelectedKoliIds(new Set());
      } else {
        setFeedbackMessage(
          `"${pendingTarget.product.name}" ürününden ${count} koli silindi.`
        );
        setSelectedKoliIds(new Set());
      }
    }

    setPendingTarget(null);
    setIsConfirmed(false);
  };

  // Detect if pending target involves any shared-barcode box
  const pendingHasSharedBarcode = (() => {
    if (!pendingTarget) return false;
    if (pendingTarget.type === 'PACKAGES') {
      return pendingTarget.product.packages
        .filter((pkg) => pendingTarget.koliIds.includes(pkg.koliId))
        .some((pkg) => {
          const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
          return Boolean(info && info.productCount > 1);
        });
    }
    const prodsToCheck =
      pendingTarget.type === 'SINGLE_PRODUCT'
        ? [pendingTarget.product]
        : pendingTarget.products;
    return prodsToCheck.some((prod) =>
      prod.packages.some((pkg) => {
        const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
        return Boolean(info && info.productCount > 1);
      })
    );
  })();

  const renderConfirmationView = () => {
    if (!pendingTarget) return null;

    let heading = '';
    let summaryText = '';
    let itemLines: string[] = [];
    let extraCount = 0;

    if (pendingTarget.type === 'SINGLE_PRODUCT') {
      const totalStock = pendingTarget.product.packages.reduce((s, p) => s + p.quantity, 0);
      heading = 'Ürünü silmek istediğinize emin misiniz?';
      summaryText = `1 ürün (${pendingTarget.product.packages.length} koli, toplam ${totalStock} adet stok) kalıcı olarak silinecek.`;
      itemLines = [pendingTarget.product.name];
    } else if (pendingTarget.type === 'MULTI_PRODUCTS') {
      const totalPkgs = pendingTarget.products.reduce((s, p) => s + p.packages.length, 0);
      const totalStock = pendingTarget.products.reduce(
        (s, p) => s + p.packages.reduce((ps, pk) => ps + pk.quantity, 0),
        0
      );
      heading = 'Seçili ürünleri silmek istediğinize emin misiniz?';
      summaryText = `${pendingTarget.products.length} ürün (toplam ${totalPkgs} koli, ${totalStock} adet stok) kalıcı olarak silinecek.`;
      itemLines = pendingTarget.products.slice(0, 8).map((p) => p.name);
      extraCount = Math.max(0, pendingTarget.products.length - itemLines.length);
    } else if (pendingTarget.type === 'ALL_PRODUCTS') {
      const totalPkgs = pendingTarget.products.reduce((s, p) => s + p.packages.length, 0);
      const totalStock = pendingTarget.products.reduce(
        (s, p) => s + p.packages.reduce((ps, pk) => ps + pk.quantity, 0),
        0
      );
      heading = 'TÜM ürünleri silmek istediğinize emin misiniz?';
      summaryText = `Depodaki tüm kayıtlar (${pendingTarget.products.length} ürün, ${totalPkgs} koli, ${totalStock} adet stok) kalıcı olarak silinecek.`;
      itemLines = pendingTarget.products.slice(0, 8).map((p) => p.name);
      extraCount = Math.max(0, pendingTarget.products.length - itemLines.length);
    } else if (pendingTarget.type === 'PACKAGES') {
      const pkgsToDelete = pendingTarget.product.packages.filter((pkg) =>
        pendingTarget.koliIds.includes(pkg.koliId)
      );
      const totalStock = pkgsToDelete.reduce((s, p) => s + p.quantity, 0);
      heading = pendingTarget.willDeleteWholeProduct
        ? 'Tüm koliler seçildi — ürün de silinecek!'
        : 'Seçili kolileri silmek istediğinize emin misiniz?';
      summaryText = pendingTarget.willDeleteWholeProduct
        ? `"${pendingTarget.product.name}" ürününün tüm kolileri (${pkgsToDelete.length} koli, ${totalStock} adet stok) silineceği için ürün kaydı da kalıcı olarak kaldırılacaktır.`
        : `"${pendingTarget.product.name}" ürününden ${pkgsToDelete.length} koli (toplam ${totalStock} adet stok) kalıcı olarak silinecek. Kalan koliler otomatik yeniden numaralandırılır.`;
      itemLines = pkgsToDelete
        .slice(0, 10)
        .map(
          (pkg) =>
            `Koli ${pkg.koliIndex}/${pendingTarget.product.packages.length} · ${pkg.name} (${pkg.quantity} adet)`
        );
      extraCount = Math.max(0, pkgsToDelete.length - itemLines.length);
    }

    return (
      <div className="p-5 sm:p-6 flex-1 overflow-y-auto space-y-5">
        <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-rose-600 text-white rounded-xl shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h4 className="text-base font-black text-rose-950 leading-snug">{heading}</h4>
              <p className="text-xs sm:text-sm text-rose-900 leading-relaxed">{summaryText}</p>
            </div>
          </div>

          {itemLines.length > 0 && (
            <div className="bg-white/90 border border-rose-200 rounded-xl p-3 space-y-1 max-h-48 overflow-y-auto">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 mb-1">
                Silinecek Öğeler
              </div>
              <ul className="space-y-1 text-xs font-semibold text-gray-800">
                {itemLines.map((line, i) => (
                  <li key={`${line}-${i}`} className="flex items-start gap-2">
                    <span className="text-rose-500 font-black">•</span>
                    <span className="break-words">{line}</span>
                  </li>
                ))}
                {extraCount > 0 && (
                  <li className="text-rose-700 font-bold pt-1">
                    + {extraCount} kayıt daha...
                  </li>
                )}
              </ul>
            </div>
          )}

          {pendingHasSharedBarcode && (
            <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
              <Link2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                Seçiminizde <strong>ortak barkodlu</strong> koli bulunuyor. Silme işlemi yalnızca
                seçili ürün/koliyi etkiler; aynı barkodu kullanan diğer ürünlerin kayıtlarına ve
                stoklarına dokunulmaz.
              </span>
            </div>
          )}

          <div className="text-[11px] text-rose-800 font-medium">
            Mevcut işlem geçmişi silinmez; bu işlem geçmişe silme kaydı olarak eklenecektir.
          </div>
        </div>

        {/* Mandatory Confirmation Checkbox */}
        <label className="flex items-start gap-3 p-4 rounded-xl border-2 border-gray-300 hover:border-rose-400 bg-gray-50 cursor-pointer transition select-none">
          <input
            type="checkbox"
            checked={isConfirmed}
            onChange={(e) => setIsConfirmed(e.target.checked)}
            className="w-5 h-5 mt-0.5 accent-rose-600 rounded shrink-0 cursor-pointer"
          />
          <span className="text-xs sm:text-sm font-bold text-gray-900 leading-snug">
            Bu silme işleminin geri alınamayacağını ve seçili kayıtları kalıcı olarak silmek
            istediğimi onaylıyorum.
          </span>
        </label>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              setPendingTarget(null);
              setIsConfirmed(false);
            }}
            className="min-h-[46px] px-5 py-2.5 bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 font-bold text-sm rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={!isConfirmed}
            className="min-h-[46px] px-6 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-extrabold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Kalıcı Olarak Sil</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-gray-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-gray-900 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-rose-500/20 text-rose-400 rounded-xl shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black truncate">
                {pendingTarget
                  ? 'Silme Onayı'
                  : activeProduct
                  ? `${activeProduct.name} · Kolileri`
                  : 'Ürün & Koli Silme Merkezi'}
              </h3>
              <p className="text-xs text-gray-400 truncate">
                {pendingTarget
                  ? 'İşlem öncesi son kontrol'
                  : activeProduct
                  ? 'İstediğiniz kolileri tek tek, çoklu veya tamamını seçip silin'
                  : 'Ürünleri tek tek, birkaçını birden, hepsini veya koli bazlı silin'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition shrink-0"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inline Completion Feedback Banner */}
        {feedbackMessage && !pendingTarget && (
          <div className="mx-4 sm:mx-6 mt-4 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">{feedbackMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              className="p-1 text-emerald-700 hover:bg-emerald-100 rounded"
              aria-label="Bildirimi kapat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body Content */}
        {pendingTarget ? (
          renderConfirmationView()
        ) : activeProduct ? (
          /* Drill-Down View: Box-level deletion inside a specific product */
          <>
            <div className="px-4 sm:px-6 py-3 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveProductId(null);
                  setSelectedKoliIds(new Set());
                }}
                className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Ürün Listesine Dön</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAllBoxes}
                  className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 rounded-xl text-xs font-bold transition"
                >
                  {allActiveBoxesSelected ? 'Seçimi Kaldır' : 'Tüm Kolileri Seç'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openConfirm({
                      type: 'PACKAGES',
                      product: activeProduct,
                      koliIds: Array.from(selectedKoliIds),
                      willDeleteWholeProduct:
                        selectedKoliIds.size === sortedActivePackages.length,
                    })
                  }
                  disabled={selectedKoliIds.size === 0}
                  className="min-h-[40px] px-4 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 disabled:text-gray-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Seçili Kolileri Sil ({selectedKoliIds.size})</span>
                </button>
              </div>
            </div>

            {allActiveBoxesSelected && sortedActivePackages.length > 0 && (
              <div className="mx-4 sm:mx-6 mt-3 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-semibold text-amber-900 flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Ürünün tüm kolilerini seçtiniz. Onayladığınızda <strong>{activeProduct.name}</strong>{' '}
                  ürün kaydı da silinecektir.
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2">
              {sortedActivePackages.map((pkg) => {
                const isSelected = selectedKoliIds.has(pkg.koliId);
                const shared = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                const isShared = Boolean(shared && shared.productCount > 1);
                return (
                  <div
                    key={pkg.koliId}
                    onClick={() => toggleKoliSelection(pkg.koliId)}
                    className={`p-3.5 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleKoliSelection(pkg.koliId)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-5 h-5 accent-rose-600 shrink-0 cursor-pointer"
                        aria-label={`${pkg.name} seç`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-gray-800 text-amber-300 shrink-0">
                            {pkg.koliIndex}/{sortedActivePackages.length}
                          </span>
                          <span className="text-sm font-bold text-gray-900 truncate">
                            {pkg.name}
                          </span>
                          {isShared && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded shrink-0"
                              title={`Ortak barkod (${shared!.productNames.join(', ')})`}
                            >
                              <Link2 className="w-2.5 h-2.5" />
                              <span>Ortak · {shared!.productCount}</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-gray-500 mt-1 flex items-center gap-1">
                          <Barcode className="w-3 h-3 text-gray-400 shrink-0" />
                          <span className="truncate">{pkg.barcode || 'Barkodsuz'}</span>
                          <span className="text-gray-300">•</span>
                          <span className="font-sans font-bold text-gray-700">
                            {pkg.quantity} adet stok
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openConfirm({
                          type: 'PACKAGES',
                          product: activeProduct,
                          koliIds: [pkg.koliId],
                          willDeleteWholeProduct: sortedActivePackages.length === 1,
                        });
                      }}
                      className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 rounded-xl text-xs font-bold transition flex items-center gap-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Sil</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="px-4 sm:px-6 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openConfirm({ type: 'SINGLE_PRODUCT', product: activeProduct })}
                className="min-h-[40px] px-3.5 py-1.5 text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Bu Ürünün Tamamını Sil</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-bold transition"
              >
                Kapat
              </button>
            </div>
          </>
        ) : (
          /* Main View: Single, Multi, All Product Deletion + Enter Package View */
          <>
            {/* Search & Category Filter */}
            <div className="p-4 sm:px-6 bg-gray-50 border-b border-gray-200 space-y-3 shrink-0">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Silmek istediğiniz ürün, koli veya barkodu arayın..."
                    className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl border border-gray-300 bg-white text-xs sm:text-sm focus:border-rose-500 focus:outline-none"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 rounded"
                      aria-label="Aramayı temizle"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Filter className="w-4 h-4 text-gray-400 hidden sm:block" />
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full sm:w-48 min-h-[44px] rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-800 focus:border-rose-500 focus:outline-none"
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

              {/* Bulk Actions Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    disabled={filteredProducts.length === 0}
                    className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-gray-100 disabled:opacity-40 text-gray-800 border border-gray-300 rounded-xl text-xs font-bold transition"
                  >
                    {allFilteredSelected
                      ? 'Seçimi Kaldır'
                      : `Listelenenleri Seç (${filteredProducts.length})`}
                  </button>
                  {selectedProductIds.size > 0 && (
                    <span className="text-xs font-bold text-rose-700 tabular-nums">
                      {selectedProductIds.size} ürün seçili
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = products.filter((p) => selectedProductIds.has(p.id));
                      if (chosen.length === 0) return;
                      if (chosen.length === 1) {
                        openConfirm({ type: 'SINGLE_PRODUCT', product: chosen[0] });
                      } else {
                        openConfirm({ type: 'MULTI_PRODUCTS', products: chosen });
                      }
                    }}
                    disabled={selectedProductIds.size === 0}
                    className="min-h-[40px] px-4 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 disabled:text-gray-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Seçilileri Sil ({selectedProductIds.size})</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Product Rows */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2">
              {products.length === 0 ? (
                <div className="py-12 text-center text-gray-400 space-y-2">
                  <Boxes className="w-10 h-10 mx-auto text-gray-300" />
                  <p className="text-sm font-semibold text-gray-600">
                    Depoda silinecek kayıtlı ürün bulunmuyor.
                  </p>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="py-10 text-center text-gray-500 text-xs">
                  Arama veya kategori filtresine uygun ürün bulunamadı.
                </div>
              ) : (
                filteredProducts.map((prod) => {
                  const isSelected = selectedProductIds.has(prod.id);
                  const totalStock = prod.packages.reduce((sum, p) => sum + p.quantity, 0);
                  const hasShared = prod.packages.some((pkg) => {
                    const info = sharedBarcodeMap.get(normalizeBarcode(pkg.barcode));
                    return Boolean(info && info.productCount > 1);
                  });

                  return (
                    <div
                      key={prod.id}
                      onClick={() => toggleProductSelection(prod.id)}
                      className={`p-3.5 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-rose-50 border-rose-300'
                          : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleProductSelection(prod.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-5 h-5 mt-0.5 sm:mt-0 accent-rose-600 shrink-0 cursor-pointer"
                          aria-label={`${prod.name} seç`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-sm font-bold text-gray-900 truncate">
                              {prod.name}
                            </span>
                            {hasShared && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded shrink-0">
                                <Link2 className="w-2.5 h-2.5" />
                                <span>Ortak Parçalı</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-gray-600">{prod.category}</span>
                            <span className="text-gray-300">•</span>
                            <span className="tabular-nums">{prod.packages.length} koli</span>
                            <span className="text-gray-300">•</span>
                            <span className="tabular-nums font-semibold text-gray-700">
                              Toplam {totalStock} adet
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0 pl-8 sm:pl-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveProductId(prod.id);
                            setSelectedKoliIds(new Set());
                            setFeedbackMessage(null);
                          }}
                          className="min-h-[40px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-200 rounded-xl text-xs font-bold transition flex items-center gap-1"
                        >
                          <Package className="w-3.5 h-3.5 text-amber-600" />
                          <span>Kolileri Gör</span>
                          <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openConfirm({ type: 'SINGLE_PRODUCT', product: prod });
                          }}
                          className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 rounded-xl text-xs font-bold transition flex items-center gap-1"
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

            {/* Footer with Delete All Option */}
            <div className="px-4 sm:px-6 py-3 bg-gray-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openConfirm({ type: 'ALL_PRODUCTS', products })}
                disabled={products.length === 0}
                className="min-h-[42px] px-3.5 py-2 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white disabled:opacity-40 border border-rose-200 hover:border-rose-600 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Tüm Ürünleri Sil ({products.length})</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-5 py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-xl text-xs font-bold transition"
              >
                Kapat
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
