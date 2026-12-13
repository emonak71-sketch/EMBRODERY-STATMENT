import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateStatement, duplicateMemo, duplicatePayment, matchesTransaction, nextMemo } from '../services/transactionRules.ts';

const records = [
  { id: 'a', party_id: 'party-a', date: '2026-11-01', bill_no: '0219', credit: 600, payment: 0 },
  { id: 'b', party_id: 'party-b', date: '2026-11-02', bill_no: '220', credit: 900, payment: 0 },
  { id: 'c', party_id: 'party-a', date: '2026-11-02', bill_no: '5555', credit: 0, payment: 250 },
  { id: 'd', party_id: 'party-a', date: '2026-11-02', bill_no: 'N/A', credit: 0, payment: 25 },
];

test('work shares one memo sequence across parties and ignores legacy payment memos', () => {
  assert.equal(nextMemo(records), '221');
  assert.equal(duplicateMemo(records, '219')?.party_id, 'party-a');
  assert.equal(duplicateMemo(records, '220')?.party_id, 'party-b');
  assert.equal(duplicateMemo(records, '5555'), undefined);
  assert.equal(nextMemo([...records, { ...records[1], id: 'e', bill_no: '221' }]), '222');
});

test('duplicate payments match the party and date, excluding the edited payment', () => {
  assert.equal(duplicatePayment(records, 'party-a', '2026-11-02'), true);
  assert.equal(duplicatePayment(records, 'party-b', '2026-11-02'), false);
  assert.equal(duplicatePayment(records, 'party-a', '2026-11-01'), false);
  assert.equal(duplicatePayment(records.slice(0, 3), 'party-a', '2026-11-02', 'c'), false);
});

test('statement filters and date-only edits preserve historical amounts and balances on the sample copy', () => {
  const untouched = structuredClone(records);
  const partyRecords = records.filter(tx => tx.party_id === 'party-a');
  const statement = calculateStatement(partyRecords);
  assert.deepEqual(statement.entries.map(tx => tx.running_balance), [325, 350, 600]);
  assert.equal(statement.tCredit, 600);
  assert.equal(statement.tPayment, 275);
  assert.equal(calculateStatement(records.filter(tx => tx.party_id === 'party-b')).finalBalance, 900);
  assert.deepEqual(statement.entries.filter(tx => matchesTransaction(tx, 'Bond Clothing', '02/11/2026', 'Payment')).map(tx => tx.id), ['d', 'c']);
  assert.deepEqual(statement.entries.filter(tx => matchesTransaction(tx, 'Bond Clothing', '219', 'Credit')).map(tx => tx.id), ['a']);
  assert.equal(statement.entries.filter(tx => matchesTransaction(tx, 'Bond Clothing', 'bond')).length, 3);
  const edited = partyRecords.map(tx => tx.id === 'c' ? { ...tx, date: '2026-11-04' } : tx);
  assert.equal(calculateStatement(edited).finalBalance, statement.finalBalance);
  assert.deepEqual(records, untouched);
});
