import { toInputDate } from './format';

const BUILTIN_CATEGORY_HINTS = {
  food: ['food', 'swiggy', 'zomato', 'dinner', 'lunch', 'breakfast', 'cafe', 'coffee', 'tea', 'chai', 'pizza', 'burger', 'biryani', 'snacks', 'noodles', 'momos', 'restaurant', 'canteen', 'juice', 'bakery', 'ice cream', 'meal', 'tiffin', 'dosa', 'idli', 'paratha', 'vada', 'samosa', 'maggi', 'kfc', 'mcdonald', 'dominos', 'subway', 'starbucks', 'dining', 'eat', 'roti', 'thali', 'paneer', 'shake', 'boba'],
  shopping: ['shopping', 'amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'nykaa', 'clothes', 'shirt', 'tshirt', 'jeans', 'shoes', 'dress', 'mall', 'watch', 'bag', 'electronics', 'gadget', 'decathlon', 'ikea', 'zara', 'uniqlo', 'buy', 'purchase', 'phone', 'laptop'],
  transport: ['uber', 'ola', 'rapido', 'auto', 'rickshaw', 'metro', 'bus', 'train', 'irctc', 'cab', 'transport', 'taxi', 'commute', 'ride', 'parking', 'toll', 'fastag', 'bike service', 'local', 'ricksha'],
  fuel: ['fuel', 'petrol', 'diesel', 'cng', 'shell', 'pump', 'hpcl', 'bpcl', 'indian oil', 'iocl', 'gas station', 'tank'],
  bills: ['bill', 'bills', 'electricity', 'light bill', 'water', 'gas', 'cylinder', 'recharge', 'broadband', 'wifi', 'fiber', 'mobile', 'postpaid', 'prepaid', 'jio', 'airtel', 'bsnl', 'dth', 'emi', 'loan', 'insurance', 'tax', 'card bill'],
  investment: ['sip', 'mutual', 'stock', 'stocks', 'share', 'shares', 'investment', 'invest', 'ppf', 'fd', 'rd', 'nps', 'etf', 'gold', 'zerodha', 'groww', 'upstox', 'angel', 'crypto'],
  entertainment: ['movie', 'movies', 'cinema', 'pvr', 'inox', 'bookmyshow', 'entertainment', 'concert', 'event', 'game', 'games', 'gaming', 'steam', 'bowling', 'outing', 'party', 'club'],
  health: ['doctor', 'medicine', 'medicines', 'med', 'pharmacy', 'chemist', 'hospital', 'clinic', 'dental', 'dentist', 'lab', 'checkup', 'gym', 'fitness', 'protein', 'supplement', 'vitamins', 'health', 'medical', 'apollo', 'pharmeasy', '1mg', 'medplus', 'tablets', 'fever'],
  home: ['rent', 'home', 'house', 'flat', 'pg', 'hostel', 'maintenance', 'society', 'maid', 'cook', 'laundry', 'ironing', 'cleaning', 'repair', 'plumber', 'electrician', 'furniture', 'hardware'],
  groceries: ['grocery', 'groceries', 'milk', 'dairy', 'curd', 'bread', 'eggs', 'egg', 'fruit', 'fruits', 'vegetable', 'vegetables', 'veggies', 'sabzi', 'kirana', 'ration', 'rice', 'atta', 'blinkit', 'zepto', 'dmart', 'instamart', 'bigbasket', 'reliance fresh', 'supermarket', 'mart'],
  education: ['course', 'books', 'book', 'stationery', 'pen', 'notebook', 'tuition', 'coaching', 'college', 'school', 'university', 'fees', 'exam', 'form', 'udemy', 'coursera', 'xerox', 'print', 'education', 'study'],
  travel: ['flight', 'airline', 'indigo', 'air india', 'hotel', 'stay', 'airbnb', 'oyo', 'trip', 'travel', 'tour', 'vacation', 'holiday', 'makemytrip', 'goibibo', 'luggage', 'resort'],
  subscriptions: ['subscription', 'netflix', 'spotify', 'prime', 'hotstar', 'disney', 'sonyliv', 'zee5', 'youtube', 'icloud', 'google one', 'chatgpt', 'claude', 'notion', 'adobe', 'canva', 'membership'],
  'personal care': ['salon', 'haircut', 'barber', 'shave', 'skincare', 'cosmetics', 'perfume', 'grooming', 'spa', 'facial', 'beauty', 'soap', 'shampoo'],
  salary: ['salary', 'payroll', 'stipend', 'wages', 'paycheck', 'ctc', 'income'],
  freelance: ['freelance', 'client', 'project', 'consulting', 'gig', 'commission', 'upwork', 'fiverr'],
  business: ['business', 'sales', 'revenue', 'profit', 'invoice', 'payment received'],
  gift: ['gift', 'bonus', 'cashback', 'reward', 'rewards', 'allowance', 'pocket money'],
  interest: ['interest', 'dividend', 'returns', 'yield', 'maturity'],
  'other income': ['refund', 'reimbursement', 'reimburse', 'split back', 'settled', 'received', 'return'],
};

function getCategoryTerms(cat) {
  const lowerName = String(cat?.name || '').toLowerCase().trim();
  const extra = BUILTIN_CATEGORY_HINTS[lowerName] || [];
  return Array.from(
    new Set([lowerName, ...(cat?.keywords || []).map((k) => String(k || '').toLowerCase().trim()), ...extra].filter(Boolean))
  );
}

/**
 * Predicts the best matching category (and optional payment method from history)
 * while the user types a transaction title or merchant.
 */
export function suggestCategoryForText(rawText, { categories = [], history = [], type = 'expense' } = {}) {
  const clean = String(rawText || '').trim().toLowerCase();
  if (!clean || clean.length < 2 || !categories.length) return null;

  const relevantCats = categories.filter((c) => c.type === type || c.type === 'both');
  const pool = relevantCats.length ? relevantCats : categories;
  const poolIds = new Set(pool.map((c) => c._id));

  // 1. Learn from user's own past transactions first (highest confidence)
  for (const h of history) {
    if (h.type !== type) continue;
    const hCatId = h.categoryId?._id || h.categoryId;
    if (!hCatId || !poolIds.has(hCatId)) continue;
    const hTitle = String(h.title || '').trim().toLowerCase();
    const hMerchant = String(h.merchant || '').trim().toLowerCase();
    if ((hTitle && (hTitle === clean || (clean.length >= 3 && hTitle.startsWith(clean)))) ||
        (hMerchant && (hMerchant === clean || (clean.length >= 3 && hMerchant.startsWith(clean))))) {
      const matched = pool.find((c) => c._id === hCatId);
      if (matched) {
        return {
          categoryId: matched._id,
          categoryName: matched.name,
          paymentMethodId: h.paymentMethodId?._id || h.paymentMethodId || '',
          source: 'history',
        };
      }
    }
  }

  // 2. Exact word-boundary match against category name + DB keywords + rich built-in dictionary
  for (const cat of pool) {
    const terms = getCategoryTerms(cat).sort((a, b) => b.length - a.length);
    for (const term of terms) {
      const rx = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(clean)) {
        return { categoryId: cat._id, categoryName: cat.name, paymentMethodId: '', source: 'keyword' };
      }
    }
  }

  // 3. Smart prefix match for fast live typing (e.g. "cof" -> Food, "petr" -> Fuel, "med" -> Health)
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length > 0) {
    let best = null;
    for (const cat of pool) {
      const terms = getCategoryTerms(cat);
      for (const tok of tokens) {
        for (const term of terms) {
          if (term.length >= tok.length && term.startsWith(tok)) {
            const score = tok.length / term.length;
            if (!best || score > best.score) {
              best = { categoryId: cat._id, categoryName: cat.name, paymentMethodId: '', source: 'prefix', score };
            }
          }
        }
      }
    }
    if (best) return best;
  }

  return null;
}

/**
 * Human-centered 1-line smart transaction parser inspired by Money Tracker's Quick Entry,
 * extended for Expense, Income, Transfer, Credit Card UPI & Split detection.
 * Example: "₹595 fuel rupay upi Shell pump" -> { type: 'expense', amount: 595, categoryId, paymentMethodId, title: 'Shell pump' }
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

  // Match category by name, DB keywords, or built-in rich dictionary
  let matchedCategoryId = '';
  const relevantCats = categories.filter((c) => c.type === type || c.type === 'both');
  for (const cat of relevantCats.length ? relevantCats : categories) {
    const terms = getCategoryTerms(cat).sort((a, b) => b.length - a.length);
    for (const term of terms) {
      const rx = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (rx.test(text)) {
        matchedCategoryId = cat._id;
        const catWordRx = new RegExp(`\\b${cat.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        text = text.replace(catWordRx, ' ');
        break;
      }
    }
    if (matchedCategoryId) break;
  }

  // Match payment method LONGEST ALIAS FIRST so "credit card upi" / "rupay upi" beats plain "upi" or "credit card"
  let matchedPmId = '';
  const pmPairs = [];
  for (const pm of paymentMethods) {
    const terms = [pm.name.toLowerCase(), ...(pm.aliases || [])].map((t) => String(t || '').toLowerCase().trim()).filter(Boolean);
    for (const term of terms) {
      pmPairs.push({ pmId: pm._id, term });
    }
  }
  pmPairs.sort((a, b) => b.term.length - a.term.length);
  for (const { pmId, term } of pmPairs) {
    const rx = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(text)) {
      matchedPmId = pmId;
      text = text.replace(rx, ' ');
      break;
    }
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
