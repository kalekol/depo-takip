import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types';
import {
  createEmptyDraft,
  loadSessionDraft,
  saveSessionDraft,
  clearSessionDraft,
  hasActiveDraft,
  makeEntryKey,
  computeOutboundProductIntegrityMap,
  computeEntrySummary,
  buildSessionReportData,
  formatSigned,
  type SessionDraft,
} from './stockSession';

// Simple in-memory localStorage mock for Node test runtime
function installLocalStorageMock() {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  return store;
}

const sampleProducts = (): Product[] => [
  {
    id: 'p1',
    name: 'Alesta Gardırop',
    packages: [
      { koliId: 'p1-k1', koliIndex: 1, name: 'Koli 1/3', barcode: '869001', quantity: 5 },
      { koliId: 'p1-k2', koliIndex: 2, name: 'Koli 2/3', barcode: '869002', quantity: 2 },
      { koliId: 'p1-k3', koliIndex: 3, name: 'Koli 3/3', barcode: '869SHARED', quantity: 5 },
    ],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
  {
    id: 'p2',
    name: 'Milano Masa',
    packages: [
      { koliId: 'p2-k1', koliIndex: 1, name: 'Koli 1/2', barcode: '869SHARED', quantity: 4 },
      { koliId: 'p2-k2', koliIndex: 2, name: 'Koli 2/2', barcode: '869004', quantity: 4 },
    ],
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
];

test('draft persistence saves, loads, detects active drafts, and clears cleanly', () => {
  installLocalStorageMock();
  assert.equal(hasActiveDraft('COUNT'), false);
  assert.equal(loadSessionDraft('COUNT'), null);

  const draft = createEmptyDraft('COUNT');
  draft.note = 'Yılsonu sayımı';
  draft.countReconcileMode = 'ZERO_UNCOUNTED';
  draft.entries[makeEntryKey('p1', 'p1-k1')] = {
    productId: 'p1',
    koliId: 'p1-k1',
    qty: 6,
    snapshotOldQty: 5,
    updatedAt: '2027-01-01T10:00:00.000Z',
  };

  saveSessionDraft(draft);
  assert.equal(hasActiveDraft('COUNT'), true);
  const loaded = loadSessionDraft('COUNT');
  assert.ok(loaded);
  assert.equal(loaded.note, 'Yılsonu sayımı');
  assert.equal(loaded.countReconcileMode, 'ZERO_UNCOUNTED');
  assert.equal(loaded.entries[makeEntryKey('p1', 'p1-k1')].qty, 6);

  clearSessionDraft('COUNT');
  assert.equal(hasActiveDraft('COUNT'), false);
  assert.equal(loadSessionDraft('COUNT'), null);
});

test('loadSessionDraft ignores corrupted JSON and invalid entries', () => {
  const store = installLocalStorageMock();
  store.set('mobilya_stok_takip_draft_shipment_v1', '{not valid json');
  assert.equal(loadSessionDraft('SHIPMENT'), null);

  store.set(
    'mobilya_stok_takip_draft_shipment_v1',
    JSON.stringify({
      mode: 'SHIPMENT',
      note: '',
      entries: {
        bad: { productId: 'p1', koliId: 'k1', qty: -3, snapshotOldQty: 0 },
        badNan: { productId: 'p1', koliId: 'k2', qty: 'abc', snapshotOldQty: 0 },
      },
    })
  );
  assert.equal(loadSessionDraft('SHIPMENT'), null);
});

test('SHIPMENT report calculates incoming units, new totals, and complete sets', () => {
  const products = sampleProducts();
  const draft = createEmptyDraft('SHIPMENT');
  draft.entries[makeEntryKey('p1', 'p1-k2')] = {
    productId: 'p1',
    koliId: 'p1-k2',
    qty: 3,
    snapshotOldQty: 2,
    updatedAt: '2027-01-01T10:00:00.000Z',
  };

  const report = buildSessionReportData(products, draft, 'COUNTED_ONLY');
  assert.equal(report.stats.affectedProductCount, 1);
  assert.equal(report.stats.affectedPackageCount, 1);
  assert.equal(report.stats.totalIncomingUnits, 3);
  assert.equal(report.packageRows.length, 1);
  assert.equal(report.packageRows[0].newQty, 5);
  assert.equal(report.packageRows[0].statusText, 'Eklenecek');
  assert.equal(report.productRows[0].oldCompleteSets, 2);
  assert.equal(report.productRows[0].newCompleteSets, 5);
});

test('OUTBOUND report detects missing boxes, unbalanced quantities, clamp-to-zero, and stock drift', () => {
  const products = sampleProducts();
  const draft = createEmptyDraft('OUTBOUND');
  // Missing p1-k3, unbalanced qty (2 vs 3), and clamp on p1-k2 (requested 3 > live 2)
  draft.entries[makeEntryKey('p1', 'p1-k1')] = {
    productId: 'p1',
    koliId: 'p1-k1',
    qty: 2,
    snapshotOldQty: 4, // drifted from live 5
    updatedAt: '2027-01-01T10:00:00.000Z',
  };
  draft.entries[makeEntryKey('p1', 'p1-k2')] = {
    productId: 'p1',
    koliId: 'p1-k2',
    qty: 3,
    snapshotOldQty: 2,
    updatedAt: '2027-01-01T10:00:01.000Z',
  };

  const integrity = computeOutboundProductIntegrityMap(products, draft);
  const p1Info = integrity.get('p1');
  assert.ok(p1Info);
  assert.equal(p1Info.integrityStatus, 'MISSING_BOX');
  assert.equal(p1Info.missingPackages.length, 1);
  assert.equal(p1Info.missingPackages[0].koliId, 'p1-k3');

  const report = buildSessionReportData(products, draft, 'ALL_ITEMS');
  assert.equal(report.stats.incompleteProductCount, 1);
  assert.equal(report.stats.missingBoxProductCount, 1);
  assert.equal(report.stats.clampedBoxCount, 1);
  assert.equal(report.stats.driftedBoxCount, 1);
  assert.equal(report.stats.totalRequestedOutUnits, 5);
  assert.equal(report.stats.totalOutgoingUnits, 4); // 2 + min(2, 3)

  const clampedOnly = buildSessionReportData(products, draft, 'CLAMP_ZERO_ONLY');
  assert.equal(clampedOnly.packageRows.length, 1);
  assert.equal(clampedOnly.packageRows[0].koliId, 'p1-k2');
  assert.equal(clampedOnly.packageRows[0].statusText, "0'a İnecek");

  const incompleteOnly = buildSessionReportData(products, draft, 'INCOMPLETE_ONLY');
  assert.equal(incompleteOnly.productRows.length, 1);
  assert.equal(incompleteOnly.productRows[0].productId, 'p1');
});

test('COUNT report handles KEEP_UNCOUNTED and ZERO_UNCOUNTED reconciliation modes', () => {
  const products = sampleProducts();
  const draft: SessionDraft = {
    ...createEmptyDraft('COUNT'),
    countReconcileMode: 'KEEP_UNCOUNTED',
    entries: {
      [makeEntryKey('p1', 'p1-k1')]: {
        productId: 'p1',
        koliId: 'p1-k1',
        qty: 7, // +2 Fazla
        snapshotOldQty: 5,
        updatedAt: '2027-01-01T10:00:00.000Z',
      },
      [makeEntryKey('p1', 'p1-k2')]: {
        productId: 'p1',
        koliId: 'p1-k2',
        qty: 2, // 0 Eşit
        snapshotOldQty: 2,
        updatedAt: '2027-01-01T10:00:01.000Z',
      },
    },
  };

  const keepReport = buildSessionReportData(products, draft, 'ALL_ITEMS');
  assert.equal(keepReport.stats.countedBoxCount, 2);
  assert.equal(keepReport.stats.uncountedBoxCount, 3);
  assert.equal(keepReport.stats.zeroedBoxCount, 0);
  assert.equal(keepReport.stats.affectedPackageCount, 2);
  assert.equal(keepReport.stats.surplusBoxCount, 1);
  assert.equal(keepReport.stats.equalBoxCount, 1);
  assert.equal(keepReport.stats.netDiffUnits, 2);

  const zeroDraft: SessionDraft = {
    ...draft,
    countReconcileMode: 'ZERO_UNCOUNTED',
  };
  const zeroReport = buildSessionReportData(products, zeroDraft, 'ALL_ITEMS');
  assert.equal(zeroReport.stats.countedBoxCount, 2);
  assert.equal(zeroReport.stats.uncountedBoxCount, 3);
  assert.equal(zeroReport.stats.zeroedBoxCount, 3);
  assert.equal(zeroReport.stats.uncountedStockUnits, 13); // p1-k3(5) + p2-k1(4) + p2-k2(4)
  assert.equal(zeroReport.stats.affectedPackageCount, 5);
  assert.equal(zeroReport.stats.netDiffUnits, -11); // +2 - 13

  const uncountedOnly = buildSessionReportData(products, zeroDraft, 'UNCOUNTED_ONLY');
  assert.equal(uncountedOnly.packageRows.length, 3);
  assert.ok(uncountedOnly.packageRows.every((r) => r.statusText === 'Sıfırlanacak'));

  const diffOnly = buildSessionReportData(products, zeroDraft, 'DIFF_ONLY');
  assert.equal(diffOnly.packageRows.length, 4); // p1-k1 (+2) + 3 zeroed boxes
});

test('stockSession sanitizes NaN and negative product quantities without propagating NaN', () => {
  const brokenProducts: Product[] = [
    {
      id: 'pb',
      name: 'Bozuk Stoklu Ürün',
      packages: [
        { koliId: 'bk1', koliIndex: 1, name: 'Koli 1/2', barcode: '111', quantity: Number.NaN },
        { koliId: 'bk2', koliIndex: 2, name: 'Koli 2/2', barcode: '222', quantity: -4 },
      ],
      updatedAt: '2027-01-01T00:00:00.000Z',
    },
  ];
  const draft = createEmptyDraft('COUNT');
  draft.entries[makeEntryKey('pb', 'bk1')] = {
    productId: 'pb',
    koliId: 'bk1',
    qty: 3,
    snapshotOldQty: 0,
    updatedAt: '2027-01-01T10:00:00.000Z',
  };

  const report = buildSessionReportData(brokenProducts, draft, 'ALL_ITEMS');
  assert.equal(Number.isFinite(report.stats.netDiffUnits), true);
  assert.equal(report.packageRows[0].oldQty, 0);
  assert.equal(report.packageRows[0].diff, 3);
  assert.equal(report.packageRows[1].oldQty, 0);

  const qtyLookup = new Map<string, number>([
    [makeEntryKey('pb', 'bk1'), Number.NaN],
  ]);
  const summary = computeEntrySummary(qtyLookup, draft, brokenProducts);
  assert.equal(Number.isFinite(summary.netDiffUnits), true);
  assert.equal(summary.netDiffUnits, 3);
});

test('formatSigned formats positive, zero, and negative numbers', () => {
  assert.equal(formatSigned(5), '+5');
  assert.equal(formatSigned(0), '0');
  assert.equal(formatSigned(-3), '-3');
});
