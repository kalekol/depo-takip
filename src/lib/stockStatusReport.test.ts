import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types';
import { buildStockStatusReport } from './stockStatusReport';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    name: 'Zebra Gardırop',
    packages: [
      { koliId: 'k1', koliIndex: 1, name: 'Koli 1/2', barcode: '101', quantity: 4 },
      { koliId: 'k2', koliIndex: 2, name: 'Koli 2/2', barcode: '102', quantity: 4 },
    ],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
  {
    id: 'p2',
    name: 'Alesta Masa',
    packages: [
      { koliId: 'k3', koliIndex: 1, name: 'Koli 1/2', barcode: '201', quantity: 5 },
      { koliId: 'k4', koliIndex: 2, name: 'Koli 2/2', barcode: '202', quantity: 2 },
    ],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
  {
    id: 'p3',
    name: 'Stoksuz Komodin',
    packages: [
      { koliId: 'k5', koliIndex: 1, name: 'Koli 1/1', barcode: '301', quantity: 0 },
    ],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
  {
    id: 'p4',
    name: 'Bozuk Veri Ürünü',
    packages: [
      { koliId: 'k6', koliIndex: 1, name: 'Koli 1/2', barcode: '401', quantity: Number.NaN },
      { koliId: 'k7', koliIndex: 2, name: 'Koli 2/2', barcode: '402', quantity: 3 },
    ],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
];

test('buildStockStatusReport separates complete and incomplete products and excludes all-zero products', () => {
  const report = buildStockStatusReport(sampleProducts);
  assert.equal(report.completeProducts.length, 1);
  assert.equal(report.completeProducts[0].productName, 'Zebra Gardırop');
  assert.equal(report.incompleteProducts.length, 2);
  // Sorted in Turkish alphabetical order
  assert.deepEqual(
    report.incompleteProducts.map((p) => p.productName),
    ['Alesta Masa', 'Bozuk Veri Ürünü']
  );
  assert.equal(report.stats.completeProductCount, 1);
  assert.equal(report.stats.totalCompleteSets, 4);
  assert.equal(report.stats.incompleteProductCount, 2);
  assert.equal(Number.isFinite(report.stats.totalPhysicalBoxes), true);
  assert.equal(report.stats.totalPhysicalBoxes, 8 + 7 + 3);
});

test('buildStockStatusReport filters by product name, package name, or barcode', () => {
  const byBarcode = buildStockStatusReport(sampleProducts, '202');
  assert.equal(byBarcode.completeProducts.length, 0);
  assert.equal(byBarcode.incompleteProducts.length, 1);
  assert.equal(byBarcode.incompleteProducts[0].productName, 'Alesta Masa');
});
