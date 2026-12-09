export const CURRENCY_OPTIONS = [
  { code: 'INR', symbol: '₹', label: 'INR (₹)', locale: 'en-IN' },
  { code: 'USD', symbol: '$', label: 'USD (US$)', locale: 'en-US' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)', locale: 'en-GB' },
  { code: 'AED', symbol: 'AED ', label: 'AED', locale: 'en-AE' },
  { code: 'SGD', symbol: 'S$', label: 'SGD (S$)', locale: 'en-SG' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)', locale: 'en-AU' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)', locale: 'en-CA' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)', locale: 'ja-JP' },
];

export function getCurrencyMeta(code = 'INR') {
  return CURRENCY_OPTIONS.find((c) => c.code === code) || CURRENCY_OPTIONS[0];
}

export function formatMoney(amount, currency = 'INR') {
  const num = Number(amount) || 0;
  const meta = getCurrencyMeta(currency);
  const abs = Math.abs(num);
  const hasFraction = Math.abs(abs - Math.round(abs)) > 0.001;
  const formatted = abs.toLocaleString(meta.locale, {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  });
  return `${num < 0 ? '-' : ''}${meta.symbol}${formatted}`;
}

export function formatDisplayMoney(amount, currency = 'INR', hidden = false) {
  if (hidden) {
    const meta = getCurrencyMeta(currency);
    return `${meta.symbol}•••••`;
  }
  return formatMoney(amount, currency);
}

export function toInputDate(dateVal = new Date()) {
  const d = new Date(dateVal);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatRelativeDateLabel(dateVal) {
  const d = new Date(dateVal);
  d.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (d.getTime() === today.getTime()) return 'Today';
  if (d.getTime() === yesterday.getTime()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
}

export function formatDayHeading(dateVal) {
  const rel = formatRelativeDateLabel(dateVal);
  if (rel === 'Today' || rel === 'Yesterday') return rel;
  return new Date(dateVal).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getGreeting(name = '') {
  const h = new Date().getHours();
  const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${greet}, ${name.split(' ')[0]}` : greet;
}
