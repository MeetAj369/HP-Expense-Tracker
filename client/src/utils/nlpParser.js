import { toInputDate } from './format';

/**
 * Human-centered 1-line smart transaction parser inspired by Money Tracker's Quick Entry,
 * extended for Expense, Income, Transfer & Split detection.
 * Example: "₹595 fuel UPI Shell pump" -> { type: 'expense', amount: 595, categoryId, paymentMethodId, title: 'Shell pump' }
 */
export function parseQuickEntry(input, { categories = [], paymentMethods = [], accounts = [] }) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  let text = raw;
  let type = 'expense';

  // Detect explicit income or transfer prefix
  if (/^(\+|income\b|salary\b|earned\b|received\b)/i.test(text)) {
    type = 'income';
    text = text.replace(/^\+\s*/, '').replace(/\b(income|received)\b/i, '').trim();
  } else if (/^(transfer\b|xfer\b)/i.test(text)) {
    type = 'transfer';
    text = text.replace(/^(transfer|xfer)\b/i, '').trim();
  }

  // Extract amount (handles ₹595, Rs.595, $45.50, 1,200)
  const amountMatch = text.match(/(?:₹|rs\.?|inr|\$|€|£)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
  let amount = '';
  if (amountMatch) {
    amount = String(Number(amountMatch[1].replace(/,/g, '')));
    text = text.replace(amountMatch[0], ' ');
  }

  // Extract relative date word
  let transactionDate = toInputDate(new Date());
  if (/\byesterday\b/i.test(text)) {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    transactionDate = toInputDate(y);
    text = text.replace(/\byesterday\b/gi, ' ');
  } else if (/\btoday\b/i.test(text)) {
    text = text.replace(/\btoday\b/gi, ' ');
  }

  // Match category by name or keyword
  let matchedCategoryId = '';
  const relevantCats = categories.filter((c) => c.type === type || c.type === 'both');
  for (const cat of relevantCats.length ? relevantCats : categories) {
    const terms = [cat.name.toLowerCase(), ...(cat.keywords || [])];
    for (const term of terms) {
      if (!term) continue;
      const rx = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(text)) {
        matchedCategoryId = cat._id;
        // Strip the pure category word if it matches cat.name directly
        const catWordRx = new RegExp(`\\b${cat.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        text = text.replace(catWordRx, ' ');
        if (!matchedCategoryId && cat.type === 'income') type = 'income';
        break;
      }
    }
    if (matchedCategoryId) break;
  }

  // Match payment method
  let matchedPmId = '';
  for (const pm of paymentMethods) {
    const terms = [pm.name.toLowerCase(), ...(pm.aliases || [])];
    for (const term of terms) {
      const rx = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(text)) {
        matchedPmId = pm._id;
        text = text.replace(rx, ' ');
        break;
      }
    }
    if (matchedPmId) break;
  }

  // Match account hint
  let matchedAccountId = '';
  for (const acc of accounts) {
    const firstWord = acc.name.split(' ')[0];
    if (firstWord.length >= 3) {
      const rx = new RegExp(`\\b${firstWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(text)) {
        matchedAccountId = acc._id;
        break;
      }
    }
  }

  // Clean remaining phrase for merchant / title
  const cleanedNote = text.replace(/\s+/g, ' ').trim();
  const title = cleanedNote || (categories.find((c) => c._id === matchedCategoryId)?.name || 'Quick Expense');

  return {
    type,
    amount,
    categoryId: matchedCategoryId,
    paymentMethodId: matchedPmId,
    accountId: matchedAccountId,
    transactionDate,
    title,
    merchant: cleanedNote,
  };
}
