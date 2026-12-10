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

/**
 * Parses copied Bank / UPI / Card SMS alerts into structured transaction fields.
 * Example: "INR 450.00 debited from HDFC A/c **1234 via UPI to SWIGGY"
 */
export function parseBankSms(rawSms, { categories = [], paymentMethods = [], accounts = [] }) {
  const raw = String(rawSms || '').trim();
  if (!raw) return null;

  let type = 'expense';
  if (/\b(credited|received|deposited|refund|cashback|salary credited)\b/i.test(raw) && !/\b(debited|spent|paid)\b/i.test(raw)) {
    type = 'income';
  } else if (/\b(debited|spent|paid|sent|withdrawn|purchase)\b/i.test(raw)) {
    type = 'expense';
  }

  // Prefer explicit currency-prefixed amount over masked A/c digits (e.g. **1234) or dates
  let amount = '';
  const currencyMatch =
    raw.match(/(?:rs\.?|inr|₹|\$|€|£)\s*([\d,]+(?:\.\d{1,2})?)/i) ||
    raw.match(/(?:debited|credited|spent|paid|sent)\s+(?:by|for|of|with)?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i);

  if (currencyMatch) {
    amount = String(Number(currencyMatch[1].replace(/,/g, '')));
  } else {
    const numMatch = raw.match(/\b(\d{1,6}(?:\.\d{1,2})?)\b/);
    if (numMatch) amount = String(Number(numMatch[1]));
  }

  // Extract merchant / payee from SMS phrases ("to Swiggy", "at Amazon", "VPA swiggy@axis", "from Employer")
  let merchant = '';
  const payeeMatch =
    raw.match(/(?:\b(?:to|at|towards|merchant)\s+)([a-z0-9][a-z0-9\s.&'-]{1,36}?)(?=\s+(?:via|on|using|from|ref|upi|a\/c|bal|avl)\b|[.,;|\n]|$)/i) ||
    raw.match(/\bvpa\s+([a-z0-9._-]+)@/i) ||
    (type === 'income' ? raw.match(/(?:\bfrom\s+)([a-z0-9][a-z0-9\s.&'-]{1,32}?)(?=\s+(?:on|via|ref)\b|[.,;|\n]|$)/i) : null);

  if (payeeMatch?.[1]) {
    merchant = payeeMatch[1].replace(/[@._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^\d+$/.test(merchant)) merchant = '';
  }

  // Delegate category/payment/account inference via parseQuickEntry on normalized text
  const normalizedForParse = `${type === 'income' ? '+' : ''}${amount || ''} ${merchant} ${raw}`;
  const inferred = parseQuickEntry(normalizedForParse, { categories, paymentMethods, accounts });

  // Format clean readable title
  const prettyMerchant = merchant
    ? merchant.replace(/\b\w/g, (ch) => ch.toUpperCase())
    : inferred?.title || (type === 'income' ? 'Bank Credit' : 'UPI / Card Payment');

  return {
    type,
    amount: amount || inferred?.amount || '',
    categoryId: inferred?.categoryId || '',
    paymentMethodId: inferred?.paymentMethodId || '',
    accountId: inferred?.accountId || '',
    transactionDate: toInputDate(new Date()),
    title: prettyMerchant.slice(0, 60),
    merchant: prettyMerchant.slice(0, 60),
  };
}
