const TZ = 'Asia/Kolkata';

export const timeOf = (d) =>
  new Date(d).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZone: TZ,
  });

export const dateOf = (d) =>
  new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ,
  });

export const dayKey = (d) =>
  new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ,
  }).format(new Date(d));

/** "Today" / "Yesterday" / "17 Dec 2026" -- the bills-history group heading. */
export function dayLabel(d, t) {
  const key = dayKey(d);
  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 86400000));
  if (key === today) return t ? t('common.today') : 'Today';
  if (key === yesterday) return t ? t('common.yesterday') : 'Yesterday';
  return dateOf(d);
}

export const receiptStamp = (d) =>
  new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ,
  }).replace(',', ' ·');

/** Groups a flat bill list into day buckets, newest day first. */
export function groupByDay(bills = []) {
  const buckets = new Map();
  for (const bill of bills) {
    const key = dayKey(bill.createdAt);
    if (!buckets.has(key)) buckets.set(key, { key, date: bill.createdAt, bills: [], total: 0 });
    const b = buckets.get(key);
    b.bills.push(bill);
    if (bill.status !== 'void') b.total += bill.total;
  }
  return [...buckets.values()];
}
