import { Product, CompleteSetStatus } from '../types';

/**
 * Calculates the complete set status for a multi-package furniture product.
 * Example: A Dolabı has 3 koliler:
 * Koli 1: qty 10, Koli 2: qty 8, Koli 3: qty 12 -> Complete Sets = 8, bottleneck = Koli 2.
 */
export function calculateCompleteSet(product: Product): CompleteSetStatus {
  if (!product.packages || product.packages.length === 0) {
    return {
      productId: product.id,
      totalPackages: 0,
      completeSets: 0,
      maxPackageQty: 0,
      missingPackagesToReachMax: [],
      missingPackagesForNextSet: [],
    };
  }

  // Find minimum and maximum quantity among all packages
  let minQty = Infinity;
  let maxQty = -Infinity;
  let bottleneckIndex: number | undefined = undefined;

  const getSafeQty = (q: number) => (Number.isFinite(q) ? Math.max(0, q) : 0);

  for (const pkg of product.packages) {
    const qty = getSafeQty(pkg.quantity);
    if (qty < minQty) {
      minQty = qty;
      bottleneckIndex = pkg.koliIndex;
    }
    if (qty > maxQty) {
      maxQty = qty;
    }
  }

  if (minQty === Infinity || minQty < 0) minQty = 0;
  if (maxQty === -Infinity || maxQty < 0) maxQty = 0;

  // Calculate missing packages needed to get (minQty + 1) complete sets
  const nextTargetSet = minQty + 1;
  const missingPackagesForNextSet = product.packages
    .filter((pkg) => getSafeQty(pkg.quantity) < nextTargetSet)
    .map((pkg) => ({
      koliIndex: pkg.koliIndex,
      koliName: pkg.name,
      missingCount: nextTargetSet - getSafeQty(pkg.quantity),
    }));

  // Calculate missing packages needed to match the highest package quantity (maxQty)
  const missingPackagesToReachMax = product.packages
    .filter((pkg) => getSafeQty(pkg.quantity) < maxQty)
    .map((pkg) => {
      const qty = getSafeQty(pkg.quantity);
      return {
        koliIndex: pkg.koliIndex,
        koliName: pkg.name,
        missingCount: maxQty - qty,
        currentQty: qty,
        targetQty: maxQty,
      };
    });

  return {
    productId: product.id,
    totalPackages: product.packages.length,
    completeSets: minQty,
    bottleneckKoliIndex: bottleneckIndex,
    maxPackageQty: maxQty,
    missingPackagesToReachMax,
    missingPackagesForNextSet,
  };
}

export interface SharedBarcodeInfo {
  normalizedBarcode: string;
  barcode: string;
  productIds: string[];
  productNames: string[];
  productCount: number;
  quantity: number;
}

export function normalizeBarcode(barcode?: string | null): string {
  return (barcode || '').trim().toLowerCase();
}

/**
 * Builds a map of all non-empty barcodes across products to detect shared/common parts.
 */
export function buildSharedBarcodeMap(products: Product[]): Map<string, SharedBarcodeInfo> {
  const map = new Map<string, SharedBarcodeInfo>();

  for (const prod of products) {
    for (const pkg of prod.packages) {
      const norm = normalizeBarcode(pkg.barcode);
      if (!norm) continue;

      const existing = map.get(norm);
      if (!existing) {
        map.set(norm, {
          normalizedBarcode: norm,
          barcode: pkg.barcode.trim(),
          productIds: [prod.id],
          productNames: [prod.name],
          productCount: 1,
          quantity: pkg.quantity,
        });
      } else {
        if (!existing.productIds.includes(prod.id)) {
          existing.productIds.push(prod.id);
          existing.productNames.push(prod.name);
          existing.productCount = existing.productIds.length;
        }
        if (pkg.quantity > existing.quantity) {
          existing.quantity = pkg.quantity;
        }
      }
    }
  }

  return map;
}

/**
 * Global Warehouse Stats summary
 * Sums each product's own package stock independently.
 */
export function calculateWarehouseStats(products: Product[]) {
  let totalProducts = products.length;
  let totalKoliTypes = 0;
  let totalPhysicalKoliCount = 0;
  let totalCompleteSets = 0;
  let incompleteProductsCount = 0;

  for (const prod of products) {
    totalKoliTypes += prod.packages.length;
    const setStatus = calculateCompleteSet(prod);
    totalCompleteSets += setStatus.completeSets;

    for (const pkg of prod.packages) {
      totalPhysicalKoliCount += Number.isFinite(pkg.quantity) ? Math.max(0, pkg.quantity) : 0;
    }

    // A product is considered incomplete/warning ONLY when at least one package has stock (> 0)
    // and package quantities are unbalanced (e.g., 2-2-0, 1-0-0, 3-2, 3-6). All-zero products are excluded.
    if (setStatus.maxPackageQty > 0 && setStatus.missingPackagesToReachMax.length > 0) {
      incompleteProductsCount++;
    }
  }

  return {
    totalProducts,
    totalKoliTypes,
    totalPhysicalKoliCount,
    totalCompleteSets,
    incompleteProductsCount,
  };
}
