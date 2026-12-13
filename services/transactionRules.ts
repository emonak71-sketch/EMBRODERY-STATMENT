import type { Transaction } from '../types';

export type TransactionView = 'All' | 'Payment' | 'Credit';
export type TransactionSaveResult =
  | { status: 'saved' }
  | { status: 'duplicate_payment' }
  | { status: 'duplicate_memo'; party_id: string; bill_no: string }
  | { status: 'next_memo'; memo: string };

export function calculateStatement(transactions: Transaction[]) {
  let balance = 0;
  let tCredit = 0;
  let tPayment = 0;
  const sorted = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const entries = sorted.map(transaction => {
    const credit = Number(transaction.credit) || 0;
    const payment = Number(transaction.payment) || 0;
    balance = balance + credit - payment;
    tCredit += credit;
    tPayment += payment;
    return { ...transaction, running_balance: balance };
  }).reverse();
  return { entries, tCredit, tPayment, finalBalance: balance };
}

export function memoNumber(value: string | null | undefined): bigint | undefined {
  const digits = value?.trim();
  return digits && /^\d+$/.test(digits) ? BigInt(digits) : undefined;
}

export function nextMemo(transactions: Transaction[]): string {
  let highest = 0n;
  for (const transaction of transactions) {
    if (!Number(transaction.credit)) continue;
    const number = memoNumber(transaction.bill_no);
    if (number !== undefined && number > highest) highest = number;
  }
  return String(highest + 1n);
}

export function duplicateMemo(transactions: Transaction[], bill: string) {
  const number = memoNumber(bill);
  return number === undefined ? undefined : transactions.find(transaction =>
    Number(transaction.credit) !== 0 && memoNumber(transaction.bill_no) === number,
  );
}

export function duplicatePayment(transactions: Transaction[], partyId: string, date: string, exceptId?: string) {
  return transactions.some(transaction => transaction.id !== exceptId &&
    transaction.party_id === partyId && transaction.date.slice(0, 10) === date && Number(transaction.payment) !== 0);
}

export function matchesTransaction(transaction: Transaction, partyName: string, query: string, view: TransactionView = 'All') {
  if (view === 'Payment' && !Number(transaction.payment)) return false;
  if (view === 'Credit' && !Number(transaction.credit)) return false;
  const date = transaction.date.slice(0, 10);
  const [year, month, day] = date.split('-');
  const search = query.trim().toLowerCase();
  return [date, `${day}/${month}/${year}`, `${day}-${month}-${year}`, transaction.bill_no, partyName]
    .some(value => value?.toLowerCase().includes(search));
}
