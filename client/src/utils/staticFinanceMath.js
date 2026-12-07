export const roundMoney = (val) => Math.round((Number(val) + Number.EPSILON) * 100) / 100;

export function normalizeToMonthly(amount, frequency) {
  const n = Number(amount) || 0;
  switch (frequency) {
    case 'daily':
      return roundMoney(n * 30);
    case 'weekly':
      return roundMoney((n * 52) / 12);
    case 'quarterly':
      return roundMoney(n / 3);
    case 'yearly':
      return roundMoney(n / 12);
    case 'monthly':
    default:
      return roundMoney(n);
  }
}

export function computeNextOccurrence(baseDate, frequency, paymentDay = null) {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  if (frequency === 'daily') {
    d.setDate(d.getDate() + 1);
    return d;
  }
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7);
    return d;
  }
  const targetDay = paymentDay || d.getDate();
  const monthsToAdd = frequency === 'quarterly' ? 3 : frequency === 'yearly' ? 12 : 1;
  const firstOfTargetMonth = new Date(d.getFullYear(), d.getMonth() + monthsToAdd, 1);
  const daysInTargetMonth = new Date(
    firstOfTargetMonth.getFullYear(),
    firstOfTargetMonth.getMonth() + 1,
    0
  ).getDate();
  return new Date(
    firstOfTargetMonth.getFullYear(),
    firstOfTargetMonth.getMonth(),
    Math.min(targetDay, daysInTargetMonth)
  );
}
