import { computeNextOccurrence, normalizeToMonthly, roundMoney } from './staticFinanceMath';

const DB_KEY = 'hp_workspace_db_v1';
const PREVIEW_DB_KEY = 'hp_preview_sandbox_db_v1';

function getActiveDbKey() {
  return typeof localStorage !== 'undefined' && localStorage.getItem('hp_guest_preview') === '1'
    ? PREVIEW_DB_KEY
    : DB_KEY;
}

function daysAgoIso(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function monthOffsetIso(monthsBack, day = 10) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setMonth(d.getMonth() - monthsBack);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, maxDay));
  return d.toISOString();
}

function buildSeedDb() {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();

  const categories = [
    { _id: 'cat_food', name: 'Food', type: 'expense', icon: 'utensils', color: '#ef4444', isDefault: true, keywords: ['food', 'swiggy', 'zomato', 'dinner', 'lunch', 'coffee', 'tea', 'pizza'] },
    { _id: 'cat_shopping', name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#8b5cf6', isDefault: true, keywords: ['shopping', 'amazon', 'flipkart', 'shirt', 'clothes'] },
    { _id: 'cat_transport', name: 'Transport', type: 'expense', icon: 'car', color: '#f97316', isDefault: true, keywords: ['uber', 'ola', 'auto', 'metro', 'bus', 'cab', 'transport'] },
    { _id: 'cat_fuel', name: 'Fuel', type: 'expense', icon: 'fuel', color: '#eab308', isDefault: true, keywords: ['fuel', 'petrol', 'diesel', 'shell', 'pump'] },
    { _id: 'cat_bills', name: 'Bills', type: 'expense', icon: 'receipt', color: '#0ea5e9', isDefault: true, keywords: ['bill', 'bills', 'electricity', 'wifi', 'recharge'] },
    { _id: 'cat_investment', name: 'Investment', type: 'expense', icon: 'trending-up', color: '#059669', isDefault: true, keywords: ['sip', 'mutual', 'stock', 'investment'] },
    { _id: 'cat_entertainment', name: 'Entertainment', type: 'expense', icon: 'film', color: '#f59e0b', isDefault: true, keywords: ['movie', 'cinema', 'game', 'entertainment'] },
    { _id: 'cat_health', name: 'Health', type: 'expense', icon: 'heart-pulse', color: '#ec4899', isDefault: true, keywords: ['doctor', 'medicine', 'pharmacy', 'gym', 'health'] },
    { _id: 'cat_home', name: 'Home', type: 'expense', icon: 'home', color: '#64748b', isDefault: true, keywords: ['rent', 'home', 'society', 'maintenance'] },
    { _id: 'cat_groceries', name: 'Groceries', type: 'expense', icon: 'shopping-cart', color: '#10b981', isDefault: true, keywords: ['grocery', 'groceries', 'dmart', 'blinkit', 'milk'] },
    { _id: 'cat_education', name: 'Education', type: 'expense', icon: 'book-open', color: '#6366f1', isDefault: true, keywords: ['course', 'udemy', 'books', 'college'] },
    { _id: 'cat_travel', name: 'Travel', type: 'expense', icon: 'plane', color: '#06b6d4', isDefault: true, keywords: ['flight', 'hotel', 'trip', 'travel'] },
    { _id: 'cat_subs', name: 'Subscriptions', type: 'expense', icon: 'tv', color: '#7c3aed', isDefault: true, keywords: ['subscription', 'netflix', 'spotify', 'prime'] },
    { _id: 'cat_care', name: 'Personal Care', type: 'expense', icon: 'sparkles', color: '#db2777', isDefault: true, keywords: ['salon', 'haircut', 'grooming'] },
    { _id: 'cat_other', name: 'Other', type: 'expense', icon: 'more-horizontal', color: '#6b7280', isDefault: true, keywords: ['other', 'misc'] },
    { _id: 'cat_salary', name: 'Salary', type: 'income', icon: 'briefcase', color: '#10b981', isDefault: true, keywords: ['salary', 'payroll', 'stipend'] },
    { _id: 'cat_freelance', name: 'Freelance', type: 'income', icon: 'laptop', color: '#0ea5e9', isDefault: true, keywords: ['freelance', 'client', 'project'] },
    { _id: 'cat_business', name: 'Business', type: 'income', icon: 'store', color: '#f59e0b', isDefault: true, keywords: ['business', 'sales'] },
    { _id: 'cat_gift', name: 'Gift', type: 'income', icon: 'gift', color: '#ec4899', isDefault: true, keywords: ['gift', 'bonus', 'reward'] },
    { _id: 'cat_interest', name: 'Interest', type: 'income', icon: 'landmark', color: '#6366f1', isDefault: true, keywords: ['interest', 'dividend'] },
    { _id: 'cat_other_inc', name: 'Other Income', type: 'income', icon: 'plus-circle', color: '#6b7280', isDefault: true, keywords: ['refund'] },
  ];

  const paymentMethods = [
    { _id: 'pm_upi', name: 'UPI', icon: 'smartphone', isDefault: true, aliases: ['upi', 'gpay', 'phonepe', 'paytm', 'bhim', 'google pay'] },
    { _id: 'pm_cc_upi', name: 'Credit Card UPI', icon: 'credit-card', isDefault: true, aliases: ['credit card upi', 'cc upi', 'rupay upi', 'upi credit', 'rupay credit', 'rupay', 'credit upi'] },
    { _id: 'pm_cash', name: 'Cash', icon: 'banknote', isDefault: true, aliases: ['cash', 'notes'] },
    { _id: 'pm_debit', name: 'Debit Card', icon: 'credit-card', isDefault: true, aliases: ['debit card', 'debit', 'atm'] },
    { _id: 'pm_credit', name: 'Credit Card', icon: 'credit-card', isDefault: true, aliases: ['credit card', 'credit', 'cc', 'visa', 'mastercard', 'amex'] },
    { _id: 'pm_bank', name: 'Bank Transfer', icon: 'landmark', isDefault: true, aliases: ['bank transfer', 'bank', 'neft', 'imps', 'rtgs'] },
    { _id: 'pm_net', name: 'Net Banking', icon: 'globe', isDefault: true, aliases: ['net banking', 'netbanking'] },
    { _id: 'pm_wallet', name: 'Mobile Wallet', icon: 'wallet', isDefault: true, aliases: ['mobile wallet', 'wallet', 'amazon pay'] },
    { _id: 'pm_auto', name: 'Auto Debit', icon: 'repeat', isDefault: true, aliases: ['auto debit', 'autopay', 'ecs', 'mandate'] },
    { _id: 'pm_cheque', name: 'Cheque', icon: 'file-text', isDefault: true, aliases: ['cheque', 'check'] },
    { _id: 'pm_other', name: 'Other', icon: 'more-horizontal', isDefault: true, aliases: ['other'] },
  ];

  const user = {
    id: 'user_primary',
    name: 'Meet Chauhan',
    email: 'meetaj036900@gmail.com',
    currency: 'INR',
    monthlyBudget: 35000,
    themePreference: localStorage.getItem('hp_theme_pref') || 'system',
    profilePhoto: '',
    avatarPreset: 'emerald',
    upiId: '',
    dailyReminder: { enabled: false, time: '21:00' },
    brandSettings: {
      appName: 'HP',
      subtitle: 'Personal Expense Tracker',
      logoMode: 'system',
      singleLogoUrl: '',
      lightLogoUrl: '',
      darkLogoUrl: '',
      autoInvertDark: false,
      autoInvertLight: false,
    },
  };

  const accounts = [
    { _id: 'acc_sbi', name: 'SBI Savings Bank', type: 'bank', openingBalance: 32500, currentBalance: 169560, creditLimit: 0, currency: 'INR', icon: 'landmark', color: '#4c6fff', isActive: true },
    { _id: 'acc_paytm', name: 'Paytm UPI Wallet', type: 'wallet', openingBalance: 6400, currentBalance: 1105, creditLimit: 0, currency: 'INR', icon: 'smartphone', color: '#059669', isActive: true },
    { _id: 'acc_cash', name: 'Cash Wallet', type: 'cash', openingBalance: 4200, currentBalance: 3430, creditLimit: 0, currency: 'INR', icon: 'banknote', color: '#f59e0b', isActive: true },
    { _id: 'acc_hdfc', name: 'HDFC Millennia Card', type: 'credit', openingBalance: 0, currentBalance: -12688, creditLimit: 75000, currency: 'INR', icon: 'credit-card', color: '#8b5cf6', isActive: true },
  ];

  const dPlus4 = new Date(todayMidnight);
  dPlus4.setDate(dPlus4.getDate() + 4);
  const dPlus9 = new Date(todayMidnight);
  dPlus9.setDate(dPlus9.getDate() + 9);
  const dPlus14 = new Date(todayMidnight);
  dPlus14.setDate(dPlus14.getDate() + 14);

  const recurring = [
    { _id: 'rec_sip', kind: 'fixed', type: 'expense', title: 'Mutual Fund SIP (Nifty 50)', amount: 5000, frequency: 'monthly', paymentDay: now.getDate(), startDate: monthOffsetIso(4, now.getDate()), nextDate: todayMidnight.toISOString(), accountId: 'acc_sbi', categoryId: 'cat_investment', paymentMethodId: 'pm_auto', icon: 'trending-up', color: '#059669', isActive: true, note: 'Automated index SIP mandate' },
    { _id: 'rec_rent', kind: 'fixed', type: 'expense', title: 'Apartment Rent', amount: 9500, frequency: 'monthly', paymentDay: 1, startDate: monthOffsetIso(5, 1), nextDate: new Date(curYear, now.getMonth() + 1, 1).toISOString(), accountId: 'acc_sbi', categoryId: 'cat_home', paymentMethodId: 'pm_bank', icon: 'home', color: '#64748b', isActive: true, note: 'Monthly flat rent' },
    { _id: 'rec_jio', kind: 'subscription', type: 'expense', title: 'JioFiber Broadband', amount: 799, frequency: 'monthly', paymentDay: dPlus4.getDate(), startDate: monthOffsetIso(3, dPlus4.getDate()), nextDate: dPlus4.toISOString(), accountId: 'acc_paytm', categoryId: 'cat_bills', paymentMethodId: 'pm_upi', icon: 'wifi', color: '#0ea5e9', isActive: true, note: '150 Mbps fiber plan' },
    { _id: 'rec_netflix', kind: 'subscription', type: 'expense', title: 'Netflix Standard', amount: 649, frequency: 'monthly', paymentDay: dPlus9.getDate(), startDate: monthOffsetIso(4, dPlus9.getDate()), nextDate: dPlus9.toISOString(), accountId: 'acc_hdfc', categoryId: 'cat_subs', paymentMethodId: 'pm_credit', icon: 'tv', color: '#ef4444', isActive: true, note: 'Streaming HD plan' },
    { _id: 'rec_spotify', kind: 'subscription', type: 'expense', title: 'Spotify Premium', amount: 119, frequency: 'monthly', paymentDay: dPlus14.getDate(), startDate: monthOffsetIso(6, dPlus14.getDate()), nextDate: dPlus14.toISOString(), accountId: 'acc_paytm', categoryId: 'cat_subs', paymentMethodId: 'pm_upi', icon: 'music', color: '#10b981', isActive: true, note: 'Music streaming' },
    { _id: 'rec_prime', kind: 'subscription', type: 'expense', title: 'Amazon Prime Annual', amount: 1499, frequency: 'yearly', paymentDay: 15, startDate: monthOffsetIso(2, 15), nextDate: new Date(curYear + 1, now.getMonth() - 2, 15).toISOString(), accountId: 'acc_hdfc', categoryId: 'cat_subs', paymentMethodId: 'pm_credit', icon: 'package', color: '#f59e0b', isActive: true, note: 'Yearly Prime membership' },
    { _id: 'rec_salary', kind: 'income', type: 'income', title: 'Monthly Salary Credit', amount: 46000, frequency: 'monthly', paymentDay: 1, startDate: monthOffsetIso(4, 1), nextDate: new Date(curYear, now.getMonth() + 1, 1).toISOString(), accountId: 'acc_sbi', categoryId: 'cat_salary', paymentMethodId: 'pm_bank', icon: 'briefcase', color: '#10b981', isActive: true, note: 'Primary monthly paycheck' },
  ];

  const dDay = (d) => new Date(curYear, now.getMonth(), Math.min(d, now.getDate()), 12, 0, 0).toISOString();

  const transactions = [
    { _id: 'tx_1', type: 'expense', title: 'Shell Petrol Refill', amount: 595, transactionDate: daysAgoIso(0), accountId: 'acc_paytm', categoryId: 'cat_fuel', paymentMethodId: 'pm_upi', merchant: 'Shell Pump', note: 'Full tank commute fuel', splits: [] },
    { _id: 'tx_2', type: 'expense', title: 'Team Dinner at Barbeque', amount: 1350, transactionDate: daysAgoIso(0), accountId: 'acc_hdfc', categoryId: 'cat_food', paymentMethodId: 'pm_credit', merchant: 'Barbeque Nation', note: 'Split dinner with 2 friends', splits: [{ _id: 'sp_1', personName: 'Rahul', amount: 450, isPaid: false }, { _id: 'sp_2', personName: 'Priya', amount: 450, isPaid: true }] },
    { _id: 'tx_3', type: 'expense', title: 'Swiggy Lunch Bowl', amount: 340, transactionDate: daysAgoIso(1), accountId: 'acc_paytm', categoryId: 'cat_food', paymentMethodId: 'pm_upi', merchant: 'Swiggy', note: 'Quick lunch order', splits: [] },
    { _id: 'tx_4', type: 'expense', title: 'DMart Weekly Groceries', amount: 1840, transactionDate: daysAgoIso(1), accountId: 'acc_sbi', categoryId: 'cat_groceries', paymentMethodId: 'pm_debit', merchant: 'DMart Supermarket', note: 'Fresh produce & staples', splits: [] },
    { _id: 'tx_5', type: 'income', title: 'Monthly Salary Credit', amount: 46000, transactionDate: dDay(1), accountId: 'acc_sbi', categoryId: 'cat_salary', paymentMethodId: 'pm_bank', merchant: 'TechCorp India Pvt Ltd', note: 'Monthly salary direct deposit', recurringId: 'rec_salary', splits: [] },
    { _id: 'tx_6', type: 'income', title: 'UI/UX Freelance Milestone', amount: 12500, transactionDate: dDay(3), accountId: 'acc_sbi', categoryId: 'cat_freelance', paymentMethodId: 'pm_bank', merchant: 'Studio Pixel', note: 'Landing page design sprint', splits: [] },
    { _id: 'tx_7', type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: dDay(1), accountId: 'acc_sbi', categoryId: 'cat_home', paymentMethodId: 'pm_bank', merchant: 'Greenview Residency', note: 'Monthly flat rent', recurringId: 'rec_rent', splits: [] },
    { _id: 'tx_8', type: 'transfer', title: 'Top-up Paytm UPI Wallet', amount: 5000, transactionDate: dDay(2), accountId: 'acc_sbi', toAccountId: 'acc_paytm', merchant: 'Self Transfer', note: 'Monthly UPI float', splits: [] },
    { _id: 'tx_9', type: 'expense', title: 'Electricity & Maintenance Bill', amount: 1620, transactionDate: dDay(4), accountId: 'acc_paytm', categoryId: 'cat_bills', paymentMethodId: 'pm_upi', merchant: 'MGVCL Power', note: 'Electric utility', splits: [] },
    { _id: 'tx_10', type: 'expense', title: 'Apollo Pharmacy Vitamins', amount: 480, transactionDate: dDay(5), accountId: 'acc_cash', categoryId: 'cat_health', paymentMethodId: 'pm_cash', merchant: 'Apollo Pharmacy', note: 'Supplements', splits: [] },
    { _id: 'tx_11', type: 'expense', title: 'Metro Card & Auto Commute', amount: 290, transactionDate: dDay(6), accountId: 'acc_cash', categoryId: 'cat_transport', paymentMethodId: 'pm_cash', merchant: 'City Metro', note: 'Commute pass', splits: [] },
    { _id: 'tx_12', type: 'expense', title: 'Uniqlo Casual Shirt', amount: 1990, transactionDate: dDay(4), accountId: 'acc_hdfc', categoryId: 'cat_shopping', paymentMethodId: 'pm_credit', merchant: 'Uniqlo', note: 'Wardrobe refresh', splits: [] },
    { _id: 'tx_13', type: 'income', title: 'Monthly Salary Credit', amount: 46000, transactionDate: monthOffsetIso(1, 1), accountId: 'acc_sbi', categoryId: 'cat_salary', paymentMethodId: 'pm_bank', merchant: 'TechCorp India', splits: [] },
    { _id: 'tx_14', type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: monthOffsetIso(1, 2), accountId: 'acc_sbi', categoryId: 'cat_home', paymentMethodId: 'pm_bank', merchant: 'Greenview Residency', splits: [] },
    { _id: 'tx_15', type: 'expense', title: 'Mutual Fund SIP', amount: 5000, transactionDate: monthOffsetIso(1, 7), accountId: 'acc_sbi', categoryId: 'cat_investment', paymentMethodId: 'pm_auto', merchant: 'Groww AMC', recurringId: 'rec_sip', splits: [] },
    { _id: 'tx_16', type: 'expense', title: 'Zomato Weekend Treat', amount: 1120, transactionDate: monthOffsetIso(1, 12), accountId: 'acc_paytm', categoryId: 'cat_food', paymentMethodId: 'pm_upi', merchant: 'Zomato', splits: [] },
    { _id: 'tx_17', type: 'expense', title: 'Blinkit Groceries', amount: 2650, transactionDate: monthOffsetIso(1, 16), accountId: 'acc_paytm', categoryId: 'cat_groceries', paymentMethodId: 'pm_upi', merchant: 'Blinkit', splits: [] },
    { _id: 'tx_18', type: 'expense', title: 'Shell Fuel Refill', amount: 1200, transactionDate: monthOffsetIso(1, 20), accountId: 'acc_paytm', categoryId: 'cat_fuel', paymentMethodId: 'pm_upi', merchant: 'Shell Pump', splits: [] },
    { _id: 'tx_19', type: 'expense', title: 'Amazon Tech Accessories', amount: 2499, transactionDate: monthOffsetIso(1, 24), accountId: 'acc_hdfc', categoryId: 'cat_shopping', paymentMethodId: 'pm_credit', merchant: 'Amazon India', splits: [] },
    { _id: 'tx_20', type: 'income', title: 'Monthly Salary Credit', amount: 44000, transactionDate: monthOffsetIso(2, 1), accountId: 'acc_sbi', categoryId: 'cat_salary', paymentMethodId: 'pm_bank', merchant: 'TechCorp India', splits: [] },
    { _id: 'tx_21', type: 'income', title: 'React Workshop Stipend', amount: 7500, transactionDate: monthOffsetIso(2, 14), accountId: 'acc_sbi', categoryId: 'cat_freelance', paymentMethodId: 'pm_upi', merchant: 'DevGuild', splits: [] },
    { _id: 'tx_22', type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: monthOffsetIso(2, 2), accountId: 'acc_sbi', categoryId: 'cat_home', paymentMethodId: 'pm_bank', merchant: 'Greenview Residency', splits: [] },
    { _id: 'tx_23', type: 'expense', title: 'Mutual Fund SIP', amount: 5000, transactionDate: monthOffsetIso(2, 7), accountId: 'acc_sbi', categoryId: 'cat_investment', paymentMethodId: 'pm_auto', merchant: 'Groww AMC', recurringId: 'rec_sip', splits: [] },
    { _id: 'tx_24', type: 'expense', title: 'Udemy Cloud Course', amount: 649, transactionDate: monthOffsetIso(2, 11), accountId: 'acc_hdfc', categoryId: 'cat_education', paymentMethodId: 'pm_credit', merchant: 'Udemy', splits: [] },
    { _id: 'tx_25', type: 'expense', title: 'Cafe & Social Outing', amount: 1850, transactionDate: monthOffsetIso(2, 19), accountId: 'acc_paytm', categoryId: 'cat_food', paymentMethodId: 'pm_upi', merchant: 'Third Wave Coffee', splits: [] },
    { _id: 'tx_26', type: 'expense', title: 'IMAX Movie Night', amount: 920, transactionDate: monthOffsetIso(2, 25), accountId: 'acc_paytm', categoryId: 'cat_entertainment', paymentMethodId: 'pm_upi', merchant: 'PVR IMAX', splits: [] },
    { _id: 'tx_27', type: 'income', title: 'Monthly Salary Credit', amount: 44000, transactionDate: monthOffsetIso(3, 1), accountId: 'acc_sbi', categoryId: 'cat_salary', paymentMethodId: 'pm_bank', merchant: 'TechCorp India', splits: [] },
    { _id: 'tx_28', type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: monthOffsetIso(3, 2), accountId: 'acc_sbi', categoryId: 'cat_home', paymentMethodId: 'pm_bank', merchant: 'Greenview Residency', splits: [] },
    { _id: 'tx_29', type: 'expense', title: 'Mutual Fund SIP', amount: 5000, transactionDate: monthOffsetIso(3, 7), accountId: 'acc_sbi', categoryId: 'cat_investment', paymentMethodId: 'pm_auto', merchant: 'Groww AMC', splits: [] },
    { _id: 'tx_30', type: 'expense', title: 'Flight & Weekend Trip', amount: 6200, transactionDate: monthOffsetIso(3, 18), accountId: 'acc_hdfc', categoryId: 'cat_travel', paymentMethodId: 'pm_credit', merchant: 'IndiGo', splits: [] },
    { _id: 'tx_31', type: 'expense', title: 'Supermarket Groceries', amount: 3100, transactionDate: monthOffsetIso(3, 22), accountId: 'acc_sbi', categoryId: 'cat_groceries', paymentMethodId: 'pm_debit', merchant: 'Reliance Fresh', splits: [] },
  ];

  const budgets = [
    { _id: 'b_all', categoryId: null, amount: 35000, month: curMonth, year: curYear, alertThreshold: 80 },
    { _id: 'b_food', categoryId: 'cat_food', amount: 4500, month: curMonth, year: curYear, alertThreshold: 80 },
    { _id: 'b_groc', categoryId: 'cat_groceries', amount: 4000, month: curMonth, year: curYear, alertThreshold: 80 },
    { _id: 'b_fuel', categoryId: 'cat_fuel', amount: 2500, month: curMonth, year: curYear, alertThreshold: 80 },
    { _id: 'b_shop', categoryId: 'cat_shopping', amount: 5000, month: curMonth, year: curYear, alertThreshold: 80 },
    { _id: 'b_bills', categoryId: 'cat_bills', amount: 3500, month: curMonth, year: curYear, alertThreshold: 85 },
  ];

  const goals = [
    { _id: 'g_emerg', name: 'Emergency Reserve (6M)', targetAmount: 150000, currentAmount: 92000, targetDate: new Date(curYear + 1, 5, 30).toISOString(), icon: 'shield-check', color: '#059669' },
    { _id: 'g_mac', name: 'MacBook Pro M4 Upgrade', targetAmount: 165000, currentAmount: 68500, targetDate: new Date(curYear + 1, 8, 15).toISOString(), icon: 'laptop', color: '#4c6fff' },
    { _id: 'g_trip', name: 'Himalayan Road Trip', targetAmount: 35000, currentAmount: 24500, targetDate: new Date(curYear + 1, 3, 10).toISOString(), icon: 'mountain', color: '#f59e0b' },
  ];

  const notifications = [
    { _id: 'n_1', emoji: '📅', title: 'Bill Knock-Knock: Mutual Fund SIP', message: '₹5,000 Mutual Fund SIP (Nifty 50) is scheduled today. Tap to record before late fees say hi!', type: 'bill', category: 'bill', isRead: false, actionUrl: '/fixed', createdAt: now.toISOString() },
    { _id: 'n_2', emoji: '👀', title: 'Friendly Split Nudge (₹450)', message: 'Rahul still owes ₹450 from Team Dinner at Barbeque Nation. Time for a polite meme + UPI QR!', type: 'fun', category: 'bill', isRead: false, actionUrl: '/history', createdAt: now.toISOString() },
    { _id: 'n_3', emoji: '🚀', title: 'Himalayan Road Trip at 70%', message: 'Only ₹10,500 left to hit ₹35,000! Keep that savings streak alive.', type: 'celebration', category: 'goal', isRead: false, actionUrl: '/goals', createdAt: now.toISOString() },
  ];

  return { user, categories, paymentMethods, accounts, recurring, transactions, budgets, goals, notifications };
}

function getDb() {
  const key = getActiveDbKey();
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Backfill Credit Card UPI into existing saved local/preview DBs cleanly
      if (Array.isArray(parsed.paymentMethods) && !parsed.paymentMethods.some((p) => p.name.toLowerCase() === 'credit card upi')) {
        parsed.paymentMethods.splice(1, 0, {
          _id: 'pm_cc_upi',
          name: 'Credit Card UPI',
          icon: 'credit-card',
          isDefault: true,
          aliases: ['credit card upi', 'cc upi', 'rupay upi', 'upi credit', 'rupay credit', 'rupay', 'credit upi'],
        });
        localStorage.setItem(key, JSON.stringify(parsed));
      }
      return parsed;
    }
  } catch {}
  const seeded = buildSeedDb();
  if (key === PREVIEW_DB_KEY) seeded.user.isPreview = true;
  localStorage.setItem(key, JSON.stringify(seeded));
  return seeded;
}

function saveDb(db) {
  localStorage.setItem(getActiveDbKey(), JSON.stringify(db));
}

export function resetPreviewSandboxDb() {
  const seeded = buildSeedDb();
  seeded.user.name = 'Guest Explorer';
  seeded.user.email = 'preview@hp-tracker.app';
  seeded.user.isPreview = true;
  localStorage.setItem(PREVIEW_DB_KEY, JSON.stringify(seeded));
  return seeded.user;
}

export function clearPreviewSandboxDb() {
  try {
    localStorage.removeItem(PREVIEW_DB_KEY);
  } catch {}
}

function populateTx(tx, db) {
  return {
    ...tx,
    categoryId: db.categories.find((c) => c._id === tx.categoryId) || null,
    accountId: db.accounts.find((a) => a._id === tx.accountId) || null,
    toAccountId: db.accounts.find((a) => a._id === tx.toAccountId) || null,
    paymentMethodId: db.paymentMethods.find((p) => p._id === tx.paymentMethodId) || null,
  };
}

function applyAccDelta(db, tx, factor = 1) {
  const amt = roundMoney(tx.amount) * factor;
  if (tx.type === 'income' && tx.accountId) {
    const a = db.accounts.find((x) => x._id === tx.accountId);
    if (a) a.currentBalance = roundMoney(a.currentBalance + amt);
  } else if (tx.type === 'expense' && tx.accountId) {
    const a = db.accounts.find((x) => x._id === tx.accountId);
    if (a) a.currentBalance = roundMoney(a.currentBalance - amt);
  } else if (tx.type === 'transfer') {
    const src = db.accounts.find((x) => x._id === tx.accountId);
    const dst = db.accounts.find((x) => x._id === tx.toAccountId);
    if (src) src.currentBalance = roundMoney(src.currentBalance - amt);
    if (dst) dst.currentBalance = roundMoney(dst.currentBalance + amt);
  }
}

export function getStaticExportBlob(format, { year = null } = {}) {
  const db = getDb();
  const filteredTxs = year
    ? db.transactions.filter((t) => new Date(t.transactionDate).getFullYear() === Number(year))
    : db.transactions;
  const sortedTxs = [...filteredTxs].sort((a, b) => new Date(b.transactionDate) - new Date(a.transactionDate));
  if (format === 'json') {
    const { authPassword, ...safeDb } = db;
    const text = JSON.stringify({ app: 'HP Personal Expense Tracker', exportedAt: new Date().toISOString(), ...safeDb }, null, 2);
    return new Blob([text], { type: 'application/json' });
  }
  const safeCsvCell = (v) => {
    let str = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
    return `"${str.replace(/"/g, '""')}"`;
  };
  const currency = db.user?.currency || 'INR';
  const rows = [
    ['Date', 'Type', 'Title', 'Amount', 'Currency', 'Category', 'Account', 'To Account', 'Payment Method', 'Merchant', 'Note'].join(','),
  ];
  for (const t of sortedTxs) {
    const p = populateTx(t, db);
    const dt = new Date(t.transactionDate);
    const localDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    rows.push([
      safeCsvCell(localDate),
      safeCsvCell(String(t.type || '').toUpperCase()),
      safeCsvCell(t.title),
      Number(t.amount).toFixed(2),
      safeCsvCell(currency),
      safeCsvCell(p.categoryId?.name || (t.type === 'transfer' ? 'Transfer' : 'Uncategorized')),
      safeCsvCell(p.accountId?.name || ''),
      safeCsvCell(p.toAccountId?.name || ''),
      safeCsvCell(p.paymentMethodId?.name || ''),
      safeCsvCell(t.merchant || ''),
      safeCsvCell(t.note || ''),
    ].join(','));
  }
  // Prepend UTF-8 BOM + CRLF so Microsoft Excel & Google Sheets open ₹ / columns properly
  return new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
}

export async function handleStaticRequest(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body && typeof options.body === 'string' ? JSON.parse(options.body) : options.body || {};
  const [pathname, queryString] = url.split('?');
  const params = new URLSearchParams(queryString || '');
  const db = getDb();
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();

  const dbBanner = {
    connected: true,
    mode: 'local',
    dbName: 'HP Personal Expense Tracker',
    note: 'Connected',
  };

  // AUTH
  if (pathname === '/api/auth/login') {
    const inputEmail = String(body.email || '').trim().toLowerCase();
    const inputPass = String(body.password || '');
    const isSeedAccount =
      (inputEmail === 'meetaj036900@gmail.com' && inputPass === 'meet123') ||
      (inputEmail === 'hp@demo.com' && inputPass === 'demo123');
    const storedEmail = String(db.user?.email || '').toLowerCase();
    const hasCustomPass = Boolean(db.authPassword);

    if (hasCustomPass) {
      if (inputEmail !== storedEmail || inputPass !== db.authPassword) {
        const err = new Error('Invalid email or password.');
        err.status = 401;
        throw err;
      }
    } else if (!isSeedAccount) {
      const err = new Error('Invalid email or password. Please create an account or check your credentials.');
      err.status = 401;
      throw err;
    } else {
      db.user.email = inputEmail;
      db.user.name = inputEmail === 'hp@demo.com' ? 'Harsh Patel' : 'Meet Chauhan';
      saveDb(db);
    }
    return { status: 'success', message: 'Signed in successfully.', data: { token: 'hp_session_token', user: db.user } };
  }
  if (pathname === '/api/auth/register') {
    const cur = body.currency || 'INR';
    const freshSeed = buildSeedDb();
    const nextDb = {
      user: {
        id: `user_${Date.now()}`,
        name: String(body.name || 'User').trim(),
        email: String(body.email || '').trim().toLowerCase(),
        currency: cur,
        monthlyBudget: 25000,
        themePreference: localStorage.getItem('hp_theme_pref') || 'system',
        dailyReminder: { enabled: false, time: '21:00' },
        brandSettings: {
          appName: 'HP',
          subtitle: 'Personal Expense Tracker',
          logoMode: 'system',
          singleLogoUrl: '',
          lightLogoUrl: '',
          darkLogoUrl: '',
          autoInvertDark: false,
          autoInvertLight: false,
        },
      },
      authPassword: String(body.password || ''),
      categories: freshSeed.categories,
      paymentMethods: freshSeed.paymentMethods,
      accounts: [
        { _id: `acc_bank_${Date.now()}`, name: 'Primary Bank Account', type: 'bank', openingBalance: 0, currentBalance: 0, creditLimit: 0, currency: cur, icon: 'landmark', color: '#4c6fff', isActive: true },
        { _id: `acc_cash_${Date.now() + 1}`, name: 'Cash Wallet', type: 'cash', openingBalance: 0, currentBalance: 0, creditLimit: 0, currency: cur, icon: 'banknote', color: '#10b981', isActive: true },
      ],
      recurring: [],
      transactions: [],
      budgets: [],
      goals: [],
      notifications: [
        { _id: `n_${Date.now()}`, title: 'Welcome to HP Personal Expense Tracker', message: 'Start by logging your first transaction or setting up your wallets.', type: 'info', isRead: false, actionUrl: '/settings', createdAt: now.toISOString() },
      ],
    };
    saveDb(nextDb);
    return { status: 'success', message: 'Account created successfully.', data: { token: 'hp_session_token', user: nextDb.user } };
  }
  if (pathname === '/api/auth/me') {
    return {
      status: 'success',
      data: { user: db.user, unreadNotifications: db.notifications.filter((n) => !n.isRead).length, db: dbBanner },
    };
  }

  // CATEGORIES & PAYMENT METHODS
  if (pathname === '/api/categories' && method === 'GET') {
    return { status: 'success', data: db.categories };
  }
  if (pathname === '/api/categories' && method === 'POST') {
    const item = { _id: `cat_${Date.now()}`, ...body, isDefault: false };
    db.categories.push(item);
    saveDb(db);
    return { status: 'success', message: 'Category added.', data: item };
  }
  if (pathname.startsWith('/api/categories/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    db.categories = db.categories.filter((c) => c._id !== id || c.isDefault);
    saveDb(db);
    return { status: 'success', message: 'Category deleted.' };
  }

  if (pathname === '/api/payment-methods' && method === 'GET') {
    return { status: 'success', data: db.paymentMethods };
  }
  if (pathname === '/api/payment-methods' && method === 'POST') {
    const item = { _id: `pm_${Date.now()}`, ...body, isDefault: false };
    db.paymentMethods.push(item);
    saveDb(db);
    return { status: 'success', message: 'Payment method added.', data: item };
  }
  if (pathname.startsWith('/api/payment-methods/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    db.paymentMethods = db.paymentMethods.filter((p) => p._id !== id || p.isDefault);
    saveDb(db);
    return { status: 'success', message: 'Payment method deleted.' };
  }

  // ACCOUNTS
  if (pathname === '/api/accounts' && method === 'GET') {
    const items = db.accounts.map((a) => ({
      ...a,
      txCount: db.transactions.filter((t) => t.accountId === a._id || t.toAccountId === a._id).length,
    }));
    const totalBalance = roundMoney(items.filter((a) => a.isActive).reduce((s, a) => s + a.currentBalance, 0));
    return { status: 'success', data: { items, totalBalance } };
  }
  if (pathname === '/api/accounts' && method === 'POST') {
    const bal = roundMoney(body.openingBalance || 0);
    const acc = { _id: `acc_${Date.now()}`, ...body, openingBalance: bal, currentBalance: bal, isActive: true };
    db.accounts.push(acc);
    saveDb(db);
    return { status: 'success', message: 'Account created.', data: acc };
  }
  if (pathname.startsWith('/api/accounts/') && method === 'PUT') {
    const id = pathname.split('/').pop();
    const acc = db.accounts.find((a) => a._id === id);
    if (!acc) return { status: 'error', message: 'Account not found.' };
    if (body.name) acc.name = String(body.name).trim();
    if (body.type) acc.type = body.type;
    if (body.color) acc.color = body.color;
    if (body.creditLimit !== undefined) acc.creditLimit = roundMoney(body.creditLimit);
    if (body.currentBalance !== undefined && !Number.isNaN(Number(body.currentBalance))) {
      acc.currentBalance = roundMoney(body.currentBalance);
    }
    saveDb(db);
    return { status: 'success', message: 'Account updated.', data: acc };
  }
  if (pathname.startsWith('/api/accounts/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    db.accounts = db.accounts.filter((a) => a._id !== id);
    saveDb(db);
    return { status: 'success', message: 'Account deleted.' };
  }

  // BUDGETS
  if (pathname === '/api/budgets' && method === 'GET') {
    const m = Number(params.get('month')) || curMonth;
    const y = Number(params.get('year')) || curYear;
    const monthExpenses = db.transactions.filter((t) => {
      const d = new Date(t.transactionDate);
      return t.type === 'expense' && d.getMonth() + 1 === m && d.getFullYear() === y;
    });
    const totalSpent = roundMoney(monthExpenses.reduce((s, t) => s + t.amount, 0));
    const items = db.budgets
      .filter((b) => b.month === m && b.year === y)
      .map((b) => {
        const spent = b.categoryId
          ? roundMoney(monthExpenses.filter((t) => t.categoryId === b.categoryId).reduce((s, t) => s + t.amount, 0))
          : totalSpent;
        const limit = roundMoney(b.amount);
        const pct = limit > 0 ? Number(((spent / limit) * 100).toFixed(1)) : 0;
        return {
          ...b,
          categoryId: b.categoryId ? db.categories.find((c) => c._id === b.categoryId) || null : null,
          spent,
          limit,
          remaining: roundMoney(limit - spent),
          pct,
          isOverall: !b.categoryId,
        };
      });
    return { status: 'success', data: { month: m, year: y, totalSpent, items } };
  }
  if (pathname === '/api/budgets' && method === 'POST') {
    const catId = body.categoryId || null;
    const m = body.month || curMonth;
    const y = body.year || curYear;
    const idx = db.budgets.findIndex((b) => b.categoryId === catId && b.month === m && b.year === y);
    const entry = { _id: idx >= 0 ? db.budgets[idx]._id : `b_${Date.now()}`, categoryId: catId, amount: roundMoney(body.amount), month: m, year: y, alertThreshold: body.alertThreshold || 80 };
    if (idx >= 0) db.budgets[idx] = entry;
    else db.budgets.push(entry);
    if (!catId) db.user.monthlyBudget = entry.amount;
    saveDb(db);
    return { status: 'success', message: 'Budget saved.', data: entry };
  }
  if (pathname.startsWith('/api/budgets/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    db.budgets = db.budgets.filter((b) => b._id !== id);
    saveDb(db);
    return { status: 'success', message: 'Budget deleted.' };
  }

  // RECURRING & SUBSCRIPTIONS
  if (pathname === '/api/recurring' || pathname === '/api/subscriptions' || pathname.startsWith('/api/recurring/') || pathname.startsWith('/api/subscriptions/')) {
    const id = pathname.split('/')[3];
    const subAction = pathname.split('/')[4];

    if ((pathname === '/api/recurring' || pathname === '/api/subscriptions') && method === 'GET') {
      const kind = params.get('kind');
      const startCurM = new Date(curYear, now.getMonth(), 1);
      const endCurM = new Date(curYear, now.getMonth() + 1, 0, 23, 59, 59, 999);
      const in30 = new Date(now);
      in30.setDate(in30.getDate() + 30);
      const recordedIds = new Set(
        db.transactions
          .filter((t) => t.recurringId && new Date(t.transactionDate) >= startCurM && new Date(t.transactionDate) <= endCurM)
          .map((t) => t.recurringId)
      );
      const list = db.recurring
        .filter((r) => !kind || r.kind === kind)
        .map((r) => ({
          ...r,
          categoryId: db.categories.find((c) => c._id === r.categoryId) || null,
          accountId: db.accounts.find((a) => a._id === r.accountId) || null,
          paymentMethodId: db.paymentMethods.find((p) => p._id === r.paymentMethodId) || null,
          monthlyEquivalent: normalizeToMonthly(r.amount, r.frequency),
          isRecordedThisCycle: recordedIds.has(r._id),
        }));
      const activeExpenses = list.filter((i) => i.isActive && i.type === 'expense');
      const estimatedMonthlyCommitment = roundMoney(activeExpenses.reduce((s, i) => s + i.monthlyEquivalent, 0));
      const activeSubsMonthly = roundMoney(list.filter((i) => i.kind === 'subscription' && i.isActive).reduce((s, i) => s + i.monthlyEquivalent, 0));
      const upcoming30Days = list.filter((i) => i.isActive && new Date(i.nextDate) <= in30);
      return {
        status: 'success',
        data: {
          items: list,
          upcoming30Days,
          summary: {
            estimatedMonthlyCommitment,
            estimatedYearlyCommitment: roundMoney(estimatedMonthlyCommitment * 12),
            activeCount: list.filter((i) => i.isActive).length,
            activeExpensesCount: activeExpenses.length,
            activeSubsMonthly,
            dueSoonCount: upcoming30Days.length,
          },
        },
      };
    }

    if ((pathname === '/api/recurring' || pathname === '/api/subscriptions') && method === 'POST') {
      const created = { _id: `rec_${Date.now()}`, ...body, amount: roundMoney(body.amount), isActive: body.isActive ?? true };
      db.recurring.push(created);
      saveDb(db);
      return { status: 'success', message: 'Recurring item saved.', data: created };
    }

    if (id && !subAction && method === 'GET') {
      const found = db.recurring.find((r) => r._id === id);
      if (!found) throw new Error('Item not found');
      return {
        status: 'success',
        data: {
          ...found,
          categoryId: db.categories.find((c) => c._id === found.categoryId) || null,
          accountId: db.accounts.find((a) => a._id === found.accountId) || null,
          paymentMethodId: db.paymentMethods.find((p) => p._id === found.paymentMethodId) || null,
        },
      };
    }

    if (id && subAction === 'toggle' && method === 'PATCH') {
      const found = db.recurring.find((r) => r._id === id);
      if (found) found.isActive = !found.isActive;
      saveDb(db);
      return { status: 'success', message: found?.isActive ? 'Activated.' : 'Paused.', data: found };
    }

    if (id && method === 'PUT') {
      const idx = db.recurring.findIndex((r) => r._id === id);
      if (idx >= 0) db.recurring[idx] = { ...db.recurring[idx], ...body, amount: roundMoney(body.amount) };
      saveDb(db);
      return { status: 'success', message: 'Updated.', data: db.recurring[idx] };
    }

    if (id && method === 'DELETE') {
      db.recurring = db.recurring.filter((r) => r._id !== id);
      saveDb(db);
      return { status: 'success', message: 'Deleted.' };
    }
  }

  // GOALS
  if (pathname === '/api/goals' && method === 'GET') {
    const totalSaved = roundMoney(db.goals.reduce((s, g) => s + g.currentAmount, 0));
    const totalTarget = roundMoney(db.goals.reduce((s, g) => s + g.targetAmount, 0));
    return { status: 'success', data: { items: db.goals, totalSaved, totalTarget } };
  }
  if (pathname === '/api/goals' && method === 'POST') {
    const g = { _id: `g_${Date.now()}`, ...body, targetAmount: roundMoney(body.targetAmount), currentAmount: roundMoney(body.currentAmount || 0) };
    db.goals.push(g);
    saveDb(db);
    return { status: 'success', message: 'Savings goal created.', data: g };
  }
  if (pathname.endsWith('/contribute') && method === 'POST') {
    const id = pathname.split('/')[3];
    const g = db.goals.find((x) => x._id === id);
    if (g) g.currentAmount = roundMoney(g.currentAmount + Number(body.amount || 0));
    saveDb(db);
    return { status: 'success', message: 'Contribution added.', data: g };
  }
  if (pathname.startsWith('/api/goals/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    db.goals = db.goals.filter((g) => g._id !== id);
    saveDb(db);
    return { status: 'success', message: 'Goal deleted.' };
  }

  // TRANSACTIONS
  if (pathname === '/api/transactions' && method === 'GET') {
    let list = [...db.transactions];
    const type = params.get('type');
    const cat = params.get('categoryId');
    const pm = params.get('paymentMethodId');
    const acc = params.get('accountId');
    const q = (params.get('search') || '').trim().toLowerCase();
    const df = params.get('dateFrom');
    const dt = params.get('dateTo');
    const hasSplits = params.get('hasSplits') === 'true';

    if (type) list = list.filter((t) => t.type === type);
    if (cat) list = list.filter((t) => t.categoryId === cat);
    if (pm) list = list.filter((t) => t.paymentMethodId === pm);
    if (acc) list = list.filter((t) => t.accountId === acc || t.toAccountId === acc);
    if (hasSplits) list = list.filter((t) => t.splits?.length > 0);
    if (df) list = list.filter((t) => new Date(t.transactionDate) >= new Date(`${df}T00:00:00`));
    if (dt) list = list.filter((t) => new Date(t.transactionDate) <= new Date(`${dt}T23:59:59.999`));
    if (q) {
      list = list.filter(
        (t) =>
          (t.title || '').toLowerCase().includes(q) ||
          (t.merchant || '').toLowerCase().includes(q) ||
          (t.note || '').toLowerCase().includes(q) ||
          String(t.amount) === q
      );
    }

    list.sort((a, b) => new Date(b.transactionDate) - new Date(a.transactionDate));
    const totalExpense = roundMoney(list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0));
    const totalIncome = roundMoney(list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0));
    return {
      status: 'success',
      data: {
        items: list.map((t) => populateTx(t, db)),
        total: list.length,
        page: 1,
        pages: 1,
        summary: { totalExpense, totalIncome, totalTransfer: 0 },
      },
    };
  }

  if (pathname === '/api/transactions' && method === 'POST') {
    const newTx = {
      _id: `tx_${Date.now()}`,
      ...body,
      amount: roundMoney(body.amount),
      transactionDate: `${body.transactionDate}T12:00:00`,
      splits: (body.splits || []).map((s, idx) => ({ ...s, _id: `sp_${Date.now()}_${idx}` })),
    };
    db.transactions.unshift(newTx);
    applyAccDelta(db, newTx, 1);
    if (newTx.recurringId) {
      const rec = db.recurring.find((r) => r._id === newTx.recurringId);
      if (rec) {
        rec.lastRecordedDate = newTx.transactionDate;
        rec.nextDate = computeNextOccurrence(newTx.transactionDate, rec.frequency, rec.paymentDay).toISOString();
      }
    }
    saveDb(db);
    return { status: 'success', message: 'Transaction saved.', data: populateTx(newTx, db) };
  }

  if (pathname === '/api/transactions/import' && method === 'POST') {
    let importedCount = 0;
    if (body.format === 'csv' && typeof body.payload === 'string') {
      const lines = body.payload.split(/\r?\n/).filter((l) => l.trim());
      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(',').map((s) => s.replace(/^"|"$/g, '').trim());
        const amt = Number(cols[1]) || Number(cols[3]);
        if (!amt) continue;
        const tx = { _id: `tx_imp_${Date.now()}_${i}`, type: 'expense', title: cols[0] || 'Imported Row', amount: roundMoney(amt), transactionDate: daysAgoIso(0), accountId: db.accounts[0]?._id, categoryId: 'cat_other', paymentMethodId: 'pm_upi', splits: [] };
        db.transactions.unshift(tx);
        applyAccDelta(db, tx, 1);
        importedCount += 1;
      }
    } else if (body.format === 'json' && Array.isArray(body.payload?.transactions)) {
      for (const raw of body.payload.transactions) {
        const tx = { _id: `tx_imp_${Date.now()}_${importedCount}`, ...raw, amount: roundMoney(raw.amount) };
        db.transactions.unshift(tx);
        importedCount += 1;
      }
    }
    saveDb(db);
    return { status: 'success', message: `Imported ${importedCount} item(s).`, data: { importedCount } };
  }

  if (pathname.includes('/splits/') && method === 'PATCH') {
    const parts = pathname.split('/');
    const txId = parts[3];
    const splitId = parts[5];
    const tx = db.transactions.find((t) => t._id === txId);
    const sp = tx?.splits?.find((s) => s._id === splitId);
    if (sp) sp.isPaid = !sp.isPaid;
    saveDb(db);
    return { status: 'success', message: 'Split updated.' };
  }

  if (pathname.startsWith('/api/transactions/') && method === 'GET') {
    const id = pathname.split('/').pop();
    const tx = db.transactions.find((t) => t._id === id);
    if (!tx) throw new Error('Transaction not found');
    return { status: 'success', data: populateTx(tx, db) };
  }
  if (pathname.startsWith('/api/transactions/') && method === 'PUT') {
    const id = pathname.split('/').pop();
    const idx = db.transactions.findIndex((t) => t._id === id);
    if (idx < 0) throw new Error('Not found');
    applyAccDelta(db, db.transactions[idx], -1);
    db.transactions[idx] = { ...db.transactions[idx], ...body, amount: roundMoney(body.amount), transactionDate: `${body.transactionDate}T12:00:00` };
    applyAccDelta(db, db.transactions[idx], 1);
    saveDb(db);
    return { status: 'success', message: 'Updated.', data: populateTx(db.transactions[idx], db) };
  }
  if (pathname.startsWith('/api/transactions/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    const idx = db.transactions.findIndex((t) => t._id === id);
    if (idx >= 0) {
      applyAccDelta(db, db.transactions[idx], -1);
      db.transactions.splice(idx, 1);
      saveDb(db);
    }
    return { status: 'success', message: 'Deleted.' };
  }

  // DASHBOARD SUMMARY
  if (pathname === '/api/dashboard/summary') {
    const range = params.get('range') || 'this_month';
    const startCurM = new Date(curYear, now.getMonth(), 1);
    const endCurM = new Date(curYear, now.getMonth() + 1, 0, 23, 59, 59, 999);

    let from = startCurM;
    let to = endCurM;
    if (range === 'last_month') {
      from = new Date(curYear, now.getMonth() - 1, 1);
      to = new Date(curYear, now.getMonth(), 0, 23, 59, 59, 999);
    } else if (range === 'last_3_months') {
      from = new Date(curYear, now.getMonth() - 2, 1);
    } else if (range === 'this_year') {
      from = new Date(curYear, 0, 1);
      to = new Date(curYear, 11, 31, 23, 59, 59, 999);
    }

    const periodTxs = db.transactions.filter((t) => {
      const d = new Date(t.transactionDate);
      return d >= from && d <= to;
    });
    const totalIncome = roundMoney(periodTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0));
    const totalExpense = roundMoney(periodTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0));
    const curMonthSpend = roundMoney(
      db.transactions
        .filter((t) => {
          const d = new Date(t.transactionDate);
          return t.type === 'expense' && d >= startCurM && d <= endCurM;
        })
        .reduce((s, t) => s + t.amount, 0)
    );
    const todayStr = now.toISOString().slice(0, 10);
    const todaySpend = roundMoney(
      db.transactions
        .filter((t) => t.type === 'expense' && new Date(t.transactionDate).toISOString().slice(0, 10) === todayStr)
        .reduce((s, t) => s + t.amount, 0)
    );
    const totalAccountBalance = roundMoney(db.accounts.filter((a) => a.isActive).reduce((s, a) => s + a.currentBalance, 0));
    const monthlyBudget = roundMoney(db.user.monthlyBudget || 0);
    const budgetLeft = monthlyBudget > 0 ? roundMoney(monthlyBudget - curMonthSpend) : 0;
    const budgetPct = monthlyBudget > 0 ? Number(((curMonthSpend / monthlyBudget) * 100).toFixed(1)) : 0;

    const fixedExpenses = db.recurring.filter((r) => r.isActive && r.type === 'expense');
    const fixedMonthlyCommitment = roundMoney(fixedExpenses.reduce((s, r) => s + normalizeToMonthly(r.amount, r.frequency), 0));

    const recordedSet = new Set(
      db.transactions
        .filter((t) => t.recurringId && new Date(t.transactionDate) >= startCurM && new Date(t.transactionDate) <= endCurM)
        .map((t) => t.recurringId)
    );
    const upcomingPayments = fixedExpenses.slice(0, 5).map((r) => ({
      ...r,
      categoryId: db.categories.find((c) => c._id === r.categoryId) || null,
      isRecordedThisCycle: recordedSet.has(r._id),
    }));

    const catAgg = {};
    for (const t of periodTxs.filter((x) => x.type === 'expense' && x.categoryId)) {
      catAgg[t.categoryId] = (catAgg[t.categoryId] || 0) + t.amount;
    }
    const categoryBreakdown = Object.entries(catAgg)
      .map(([cid, tot]) => {
        const c = db.categories.find((x) => x._id === cid);
        return { _id: cid, name: c?.name || 'Other', icon: c?.icon || 'tag', color: c?.color || '#059669', total: roundMoney(tot), count: 1 };
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyChart = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(curYear, now.getMonth() - i, 1);
      const mTxs = db.transactions.filter((t) => {
        const td = new Date(t.transactionDate);
        return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear();
      });
      monthlyChart.push({
        label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        income: roundMoney(mTxs.filter((x) => x.type === 'income').reduce((s, x) => s + x.amount, 0)),
        expense: roundMoney(mTxs.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0)),
      });
    }

    let pendingSplitsTotal = 0;
    for (const t of db.transactions) {
      for (const s of t.splits || []) {
        if (!s.isPaid) pendingSplitsTotal += s.amount;
      }
    }

    const dailyMap = {};
    for (const t of db.transactions.filter((x) => x.type === 'expense' && new Date(x.transactionDate) >= startCurM && new Date(x.transactionDate) <= endCurM)) {
      const day = new Date(t.transactionDate).getDate();
      dailyMap[day] = roundMoney((dailyMap[day] || 0) + t.amount);
    }
    const dailyTrend = Object.entries(dailyMap)
      .map(([d, total]) => ({ _id: Number(d), total }))
      .sort((a, b) => a._id - b._id);

    const daysInMonth = new Date(curYear, now.getMonth() + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
    const savingsRate = totalIncome > 0 ? Number((((totalIncome - totalExpense) / totalIncome) * 100).toFixed(1)) : 0;
    const safeToSpendDaily = monthlyBudget > 0 ? roundMoney(Math.max(0, budgetLeft) / remainingDays) : 0;
    const dailyBurnRate = roundMoney(curMonthSpend / Math.max(1, now.getDate()));

    return {
      status: 'success',
      data: {
        range,
        totalIncome,
        totalExpense,
        netCashflow: roundMoney(totalIncome - totalExpense),
        totalAccountBalance,
        todaySpend,
        curMonthSpend,
        monthlyBudget,
        budgetLeft,
        budgetPct,
        fixedMonthlyCommitment,
        incomeChangePct: null,
        expenseChangePct: -18,
        healthPulse: { score: 92, tier: 'Excellent', savingsRate, safeToSpendDaily, dailyBurnRate, projectedMonthSpend: roundMoney(dailyBurnRate * daysInMonth), remainingDays },
        upcomingPayments,
        recentTransactions: [...db.transactions].sort((a, b) => new Date(b.transactionDate) - new Date(a.transactionDate)).slice(0, 8).map((t) => populateTx(t, db)),
        categoryBreakdown,
        monthlyChart,
        dailyTrend,
        goals: db.goals,
        accounts: db.accounts,
        pendingSplitsTotal: roundMoney(pendingSplitsTotal),
        smartInsights: [
          { type: 'success', title: `Safe-to-Spend: ₹${Math.round(safeToSpendDaily).toLocaleString('en-IN')}/day`, detail: `${remainingDays} days left in month with ${monthlyBudget > 0 ? `₹${Math.round(budgetLeft).toLocaleString('en-IN')} remaining` : 'budget active'}.` },
          ...(pendingSplitsTotal > 0 ? [{ type: 'warning', title: `₹${Math.round(pendingSplitsTotal).toLocaleString('en-IN')} Owed From Bill Splits`, detail: 'Settle pending friend shares inside History.' }] : []),
        ],
        unreadNotifications: db.notifications.filter((n) => !n.isRead).length,
      },
    };
  }

  // ANALYTICS: STATS, DEEP, REPORTS
  if (pathname === '/api/analytics/stats') {
    const year = Number(params.get('year')) || curYear;
    const month = Number(params.get('month')) || curMonth;
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const daysInMonth = new Date(year, month, 0).getDate();
    const exp = db.transactions.filter((t) => {
      const d = new Date(t.transactionDate);
      return t.type === 'expense' && d.getFullYear() === year && d.getMonth() + 1 === month;
    });
    const totalSpending = roundMoney(exp.reduce((s, t) => s + t.amount, 0));
    const budgetLimit = roundMoney(db.user.monthlyBudget || 0);
    const catMap = {};
    const pmMap = {};
    const dayMap = {};
    for (const t of exp) {
      if (t.categoryId) catMap[t.categoryId] = (catMap[t.categoryId] || 0) + t.amount;
      if (t.paymentMethodId) {
        pmMap[t.paymentMethodId] = pmMap[t.paymentMethodId] || { total: 0, count: 0 };
        pmMap[t.paymentMethodId].total += t.amount;
        pmMap[t.paymentMethodId].count += 1;
      }
      const dom = new Date(t.transactionDate).getDate();
      dayMap[dom] = (dayMap[dom] || 0) + t.amount;
    }
    const byCategory = Object.entries(catMap)
      .map(([id, tot]) => {
        const c = db.categories.find((x) => x._id === id);
        return { _id: id, name: c?.name || 'Other', color: c?.color || '#059669', total: roundMoney(tot), pct: totalSpending > 0 ? Math.round((tot / totalSpending) * 100) : 0 };
      })
      .sort((a, b) => b.total - a.total);
    const byPaymentMethod = Object.entries(pmMap)
      .map(([id, v]) => {
        const p = db.paymentMethods.find((x) => x._id === id);
        return { _id: id, name: p?.name || 'Other', total: roundMoney(v.total), count: v.count, pct: totalSpending > 0 ? Math.round((v.total / totalSpending) * 100) : 0 };
      })
      .sort((a, b) => b.total - a.total);
    let highestDay = null;
    const dailySpending = Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const amount = roundMoney(dayMap[day] || 0);
      if (amount > 0 && (!highestDay || amount > highestDay.amount)) highestDay = { day, amount };
      return { day, amount };
    });
    const isCur = year === curYear && month === curMonth;
    return {
      status: 'success',
      data: {
        year,
        month,
        monthLabel: `${monthNames[month - 1]} ${year}`,
        totalSpending,
        expenseCount: exp.length,
        avgDailySpend: roundMoney(totalSpending / (isCur ? Math.max(1, now.getDate()) : daysInMonth)),
        budgetLimit,
        budgetUsedPct: budgetLimit > 0 ? Number(((totalSpending / budgetLimit) * 100).toFixed(1)) : 0,
        budgetLeft: roundMoney(budgetLimit - totalSpending),
        byCategory,
        byPaymentMethod,
        dailySpending,
        highestDay,
      },
    };
  }

  if (pathname === '/api/analytics/deep') {
    const exp = db.transactions.filter((t) => t.type === 'expense');
    const inc = db.transactions.filter((t) => t.type === 'income');
    const totalExpense = roundMoney(exp.reduce((s, t) => s + t.amount, 0));
    const totalIncome = roundMoney(inc.reduce((s, t) => s + t.amount, 0));
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyTrend = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(curYear, now.getMonth() - i, 1);
      const mT = db.transactions.filter((t) => {
        const td = new Date(t.transactionDate);
        return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear();
      });
      const mInc = roundMoney(mT.filter((x) => x.type === 'income').reduce((s, x) => s + x.amount, 0));
      const mExp = roundMoney(mT.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0));
      monthlyTrend.push({ month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`, income: mInc, expense: mExp, net: roundMoney(mInc - mExp) });
    }
    const catMap = {};
    const merchMap = {};
    for (const t of exp) {
      if (t.categoryId) catMap[t.categoryId] = (catMap[t.categoryId] || 0) + t.amount;
      const m = t.merchant || t.title;
      merchMap[m] = merchMap[m] || { merchant: m, total: 0, count: 0 };
      merchMap[m].total += t.amount;
      merchMap[m].count += 1;
    }
    const spendingByCategory = Object.entries(catMap).map(([id, tot]) => {
      const c = db.categories.find((x) => x._id === id);
      return { name: c?.name || 'Other', color: c?.color || '#059669', total: roundMoney(tot), pct: totalExpense > 0 ? Number(((tot / totalExpense) * 100).toFixed(1)) : 0 };
    }).sort((a, b) => b.total - a.total);
    const weekdaySpend = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => {
      const jsDow = idx === 6 ? 0 : idx + 1;
      const matches = exp.filter((t) => new Date(t.transactionDate).getDay() === jsDow);
      const avg = matches.length ? roundMoney(matches.reduce((s, x) => s + x.amount, 0) / matches.length) : 0;
      return { day, avg };
    });
    const incMap = {};
    for (const t of inc) incMap[t.categoryId || 'other'] = (incMap[t.categoryId || 'other'] || 0) + t.amount;
    const incomeSources = Object.entries(incMap).map(([id, tot]) => {
      const c = db.categories.find((x) => x._id === id);
      return { category: c?.name || 'Income', color: c?.color || '#10b981', total: roundMoney(tot) };
    });
    return {
      status: 'success',
      data: {
        period: 'Overview',
        totalIncome,
        totalExpense,
        savingsRate: totalIncome > 0 ? Number((((totalIncome - totalExpense) / totalIncome) * 100).toFixed(1)) : 0,
        dailyAvg: roundMoney(totalExpense / Math.max(1, new Set(exp.map((t) => t.transactionDate.slice(0, 10))).size)),
        spendingByCategory,
        monthlyTrend,
        weekdaySpend,
        incomeSources,
        topMerchants: Object.values(merchMap).sort((a, b) => b.total - a.total).slice(0, 6),
      },
    };
  }

  if (pathname === '/api/analytics/reports') {
    const year = Number(params.get('year')) || curYear;
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const yTxs = db.transactions.filter((t) => new Date(t.transactionDate).getFullYear() === year);
    const monthlySummaries = monthNames.map((monthName, idx) => {
      const mT = yTxs.filter((t) => new Date(t.transactionDate).getMonth() === idx);
      const income = roundMoney(mT.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0));
      const expense = roundMoney(mT.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0));
      return { year, month: idx + 1, monthName, income, expense, net: roundMoney(income - expense), transactionCount: mT.length };
    });
    const ytdIncome = roundMoney(monthlySummaries.reduce((s, m) => s + m.income, 0));
    const ytdExpense = roundMoney(monthlySummaries.reduce((s, m) => s + m.expense, 0));
    const biggestExpenseRaw = yTxs.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount)[0] || null;
    const biggestIncomeRaw = yTxs.filter((t) => t.type === 'income').sort((a, b) => b.amount - a.amount)[0] || null;
    return {
      status: 'success',
      data: {
        selectedYear: year,
        monthlySummaries,
        ytd: { income: ytdIncome, expense: ytdExpense, net: roundMoney(ytdIncome - ytdExpense), savingsRate: ytdIncome > 0 ? Number((((ytdIncome - ytdExpense) / ytdIncome) * 100).toFixed(1)) : 0 },
        biggestExpense: biggestExpenseRaw ? populateTx(biggestExpenseRaw, db) : null,
        biggestIncome: biggestIncomeRaw ? populateTx(biggestIncomeRaw, db) : null,
      },
    };
  }

  // USERS & NOTIFICATIONS
  if (pathname === '/api/users/profile' && method === 'PATCH') {
    db.user = { ...db.user, ...body };
    saveDb(db);
    return { status: 'success', message: 'Settings saved.', data: db.user };
  }
  if (pathname === '/api/users/brand-logo' && method === 'PATCH') {
    db.user.brandSettings = { ...db.user.brandSettings, ...body };
    saveDb(db);
    return { status: 'success', message: 'Brand appearance updated.', data: db.user };
  }
  if (pathname === '/api/users/password' && method === 'PATCH') {
    if (db.authPassword && body.currentPassword !== db.authPassword) {
      const err = new Error('Current password is incorrect.');
      err.status = 400;
      throw err;
    }
    db.authPassword = String(body.newPassword || '');
    saveDb(db);
    return { status: 'success', message: 'Password updated successfully.' };
  }
  if (pathname === '/api/users/push/status') {
    return { status: 'success', data: { subscribedCount: 0, supported: false } };
  }
  if (pathname === '/api/users/push/public-key') {
    return { status: 'success', data: { publicKey: '', supported: false } };
  }
  if (pathname === '/api/users/notifications' && method === 'GET') {
    const unreadCount = db.notifications.filter((n) => !n.isRead).length;
    return { status: 'success', data: db.notifications, unreadCount };
  }
  if (pathname === '/api/users/notifications/read' && method === 'PATCH') {
    if (body?.id) {
      db.notifications.forEach((n) => {
        if (n._id === body.id) n.isRead = true;
      });
    } else {
      db.notifications.forEach((n) => {
        n.isRead = true;
      });
    }
    saveDb(db);
    return { status: 'success', message: 'Marked read.', unreadCount: db.notifications.filter((n) => !n.isRead).length };
  }
  if (pathname === '/api/users/notifications/test' && method === 'POST') {
    const sample = {
      _id: `n_${Date.now()}`,
      emoji: '☕',
      type: 'fun',
      category: 'roast',
      title: 'Coffee Loyalty Detective',
      message: 'Plot twist: tracking every ₹150 chai & latte builds more wealth than skipping avocados ever could!',
      actionUrl: '/history',
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(sample);
    saveDb(db);
    return { status: 'success', message: 'Alert sent!', data: sample, unreadCount: db.notifications.filter((n) => !n.isRead).length };
  }
  if (pathname.startsWith('/api/users/notifications/') && method === 'DELETE') {
    const id = pathname.split('/').pop();
    db.notifications = db.notifications.filter((n) => n._id !== id);
    saveDb(db);
    return { status: 'success', message: 'Dismissed.', unreadCount: db.notifications.filter((n) => !n.isRead).length };
  }
  if (pathname === '/api/users/notifications' && method === 'DELETE') {
    db.notifications = [];
    saveDb(db);
    return { status: 'success', message: 'Cleared.', unreadCount: 0 };
  }
  if (pathname === '/api/users/reset-data' && method === 'DELETE') {
    db.transactions = [];
    db.budgets = [];
    db.recurring = [];
    db.goals = [];
    db.user.monthlyBudget = 0;
    db.accounts.forEach((a) => { a.currentBalance = a.openingBalance || 0; });
    saveDb(db);
    return { status: 'success', message: 'All financial data cleared.' };
  }

  return { status: 'success', data: {} };
}
