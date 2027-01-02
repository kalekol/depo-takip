import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeCSVCell, formatLocalDateSlug } from './storage';

test('escapeCSVCell escapes quotes and neutralizes spreadsheet formula prefixes', () => {
  assert.equal(escapeCSVCell('Normal Değer'), '"Normal Değer"');
  assert.equal(escapeCSVCell('12" Ekran'), '"12"" Ekran"');
  assert.equal(escapeCSVCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(escapeCSVCell('+100'), '"\'+100"');
  assert.equal(escapeCSVCell('-5'), '"\'-5"');
  assert.equal(escapeCSVCell('@cmd'), '"\'@cmd"');
  assert.equal(escapeCSVCell(42), '"42"');
});

test('formatLocalDateSlug formats valid dates and handles invalid dates', () => {
  const local = new Date(2027, 0, 5, 12, 0, 0);
  assert.equal(formatLocalDateSlug(local), '2027-01-05');

  const fallback = formatLocalDateSlug('invalid-date-string');
  assert.match(fallback, /^\d{4}-\d{2}-\d{2}$/);
});
