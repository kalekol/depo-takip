import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types';
import {
  calculateCompleteSet,
  buildSharedBarcodeMap,
  calculateWarehouseStats,
  normalizeBarcode,
} from './setCalculator';

const makeProduct = (id: string, name: string, pkgs: Array<{ id: string; idx: number; name?: string; barcode?: string; qty: number }>): Product => ({
  id,
  name,
  packages: pkgs.map((p) => ({
    koliId: p.id,
    koliIndex: p.idx,
    name: p.name ?? `Koli ${p.idx}/${pkgs.length}`,
    barcode: p.barcode ?? '',
    quantity: p.qty,
  })),
  updatedAt: '2027-01-01T00:00:00.000Z',
});

test('normalizeBarcode trims and lowercases safely', () => {
  assert.equal(normalizeBarcode('  869ABC  '), '869abc');
  assert.equal(normalizeBarcode(''), '');
  assert.equal(normalizeBarcode(null), '');
  assert.equal(normalizeBarcode(undefined), '');
});

test('calculateCompleteSet handles empty packages', () => {
  const res = calculateCompleteSet(makeProduct('p0', 'Boş Ürün', []));
  assert.equal(res.totalPackages, 0);
  assert.equal(res.completeSets, 0);
  assert.equal(res.maxPackageQty, 0);
  assert.deepEqual(res.missingPackagesToReachMax, []);
  assert.deepEqual(res.missingPackagesForNextSet, []);
});

test('calculateCompleteSet finds complete sets, bottleneck, and missing counts', () => {
  const prod = makeProduct('p1', 'Gardırop', [
    { id: 'k1', idx: 1, qty: 10 },
    { id: 'k2', idx: 2, qty: 8 },
    { id: 'k3', idx: 3, qty: 12 },
  ]);
  const res = calculateCompleteSet(prod);
  assert.equal(res.totalPackages, 3);
  assert.equal(res.completeSets, 8);
  assert.equal(res.maxPackageQty, 12);
  assert.equal(res.bottleneckKoliIndex, 2);
  assert.equal(res.missingPackagesToReachMax.length, 2);
  assert.deepEqual(
    res.missingPackagesToReachMax.map((m) => [m.koliIndex, m.missingCount]),
    [[1, 2], [2, 4]]
  );
  assert.deepEqual(
    res.missingPackagesForNextSet.map((m) => [m.koliIndex, m.missingCount]),
    [[2, 1]]
  );
});

test('calculateCompleteSet sanitizes NaN, Infinity, and negative quantities', () => {
  const prod = makeProduct('p2', 'Bozuk Veri', [
    { id: 'k1', idx: 1, qty: Number.NaN },
    { id: 'k2', idx: 2, qty: -5 },
    { id: 'k3', idx: 3, qty: 4 },
  ]);
  const res = calculateCompleteSet(prod);
  assert.equal(res.completeSets, 0);
  assert.equal(res.maxPackageQty, 4);
  assert.deepEqual(
    res.missingPackagesToReachMax.map((m) => [m.koliIndex, m.currentQty, m.missingCount]),
    [[1, 0, 4], [2, 0, 4]]
  );
});

test('buildSharedBarcodeMap groups products sharing a normalized barcode and ignores blanks', () => {
  const p1 = makeProduct('p1', 'Masa A', [
    { id: 'k1', idx: 1, barcode: ' 869SHARED ', qty: 3 },
    { id: 'k2', idx: 2, barcode: '', qty: 2 },
  ]);
  const p2 = makeProduct('p2', 'Masa B', [
    { id: 'k3', idx: 1, barcode: '869shared', qty: 7 },
    { id: 'k4', idx: 2, barcode: '869UNIQUE', qty: 1 },
  ]);
  const map = buildSharedBarcodeMap([p1, p2]);
  assert.equal(map.size, 2);
  const shared = map.get('869shared');
  assert.ok(shared);
  assert.equal(shared.productCount, 2);
  assert.deepEqual(shared.productNames, ['Masa A', 'Masa B']);
  assert.equal(shared.quantity, 7);
});

test('calculateWarehouseStats excludes all-zero products from incomplete count', () => {
  const pZero = makeProduct('pz', 'Stoksuz', [
    { id: 'k1', idx: 1, qty: 0 },
    { id: 'k2', idx: 2, qty: 0 },
  ]);
  const pReady = makeProduct('pr', 'Hazır', [
    { id: 'k3', idx: 1, qty: 5 },
    { id: 'k4', idx: 2, qty: 5 },
  ]);
  const pMiss = makeProduct('pm', 'Eksik', [
    { id: 'k5', idx: 1, qty: 3 },
    { id: 'k6', idx: 2, qty: 1 },
  ]);
  const stats = calculateWarehouseStats([pZero, pReady, pMiss]);
  assert.equal(stats.totalProducts, 3);
  assert.equal(stats.totalKoliTypes, 6);
  assert.equal(stats.totalPhysicalKoliCount, 14);
  assert.equal(stats.totalCompleteSets, 6);
  assert.equal(stats.incompleteProductsCount, 1);
});
