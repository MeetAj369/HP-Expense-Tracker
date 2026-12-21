import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Account from '../models/Account.js';
import Category from '../models/Category.js';
import PaymentMethod from '../models/PaymentMethod.js';
import Transaction from '../models/Transaction.js';
import Budget from '../models/Budget.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import SavingsGoal from '../models/SavingsGoal.js';
import Notification from '../models/Notification.js';
import { applyTransactionBalance } from '../utils/financeHelpers.js';

export const DEFAULT_CATEGORIES = [
  { name: 'Food', type: 'expense', icon: 'utensils', color: '#ef4444', keywords: ['food', 'swiggy', 'zomato', 'dinner', 'lunch', 'breakfast', 'cafe', 'coffee', 'tea', 'chai', 'pizza', 'burger', 'biryani', 'snacks', 'snack', 'noodles', 'momos', 'restaurant', 'canteen', 'juice', 'bakery', 'ice cream', 'icecream', 'meal', 'tiffin', 'dosa', 'idli', 'paratha', 'vada', 'samosa', 'maggi', 'kfc', 'mcdonald', 'dominos', 'subway', 'starbucks', 'blinkit food', 'eat', 'dining'] },
  { name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#8b5cf6', keywords: ['shopping', 'amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'nykaa', 'clothes', 'shirt', 'jeans', 'shoes', 'dress', 'mall', 'watch', 'bag', 'electronics', 'gadget', 'accessories', 'decathlon', 'ikea', 'zara', 'uniqlo', 'h&m', 'buy', 'purchase'] },
  { name: 'Transport', type: 'expense', icon: 'car', color: '#f97316', keywords: ['uber', 'ola', 'rapido', 'auto', 'rickshaw', 'metro', 'bus', 'train', 'irctc', 'cab', 'transport', 'taxi', 'commute', 'ride', 'parking', 'toll', 'fastag', 'bike service', 'car wash', 'local'] },
  { name: 'Fuel', type: 'expense', icon: 'fuel', color: '#eab308', keywords: ['fuel', 'petrol', 'diesel', 'cng', 'shell', 'pump', 'hpcl', 'bpcl', 'indian oil', 'iocl', 'gas station', 'tank'] },
  { name: 'Bills', type: 'expense', icon: 'receipt', color: '#0ea5e9', keywords: ['bill', 'bills', 'electricity', 'light bill', 'water', 'gas', 'cylinder', 'recharge', 'broadband', 'wifi', 'fiber', 'mobile', 'postpaid', 'prepaid', 'jio', 'airtel', 'bsnl', 'vi', 'dth', 'tata sky', 'emi', 'loan', 'insurance', 'tax', 'credit bill', 'card bill'] },
  { name: 'Investment', type: 'expense', icon: 'trending-up', color: '#059669', keywords: ['sip', 'mutual', 'mutual fund', 'stock', 'stocks', 'share', 'shares', 'investment', 'invest', 'ppf', 'fd', 'rd', 'nps', 'etf', 'gold', 'zerodha', 'groww', 'upstox', 'angel', 'crypto', 'coin'] },
  { name: 'Entertainment', type: 'expense', icon: 'film', color: '#f59e0b', keywords: ['movie', 'movies', 'cinema', 'pvr', 'inox', 'bookmyshow', 'entertainment', 'concert', 'event', 'game', 'games', 'gaming', 'steam', 'playstation', 'bowling', 'outing', 'party', 'club', 'fun'] },
  { name: 'Health', type: 'expense', icon: 'heart-pulse', color: '#ec4899', keywords: ['doctor', 'medicine', 'medicines', 'med', 'pharmacy', 'chemist', 'hospital', 'clinic', 'dental', 'dentist', 'lab', 'test', 'checkup', 'gym', 'fitness', 'protein', 'supplement', 'vitamins', 'health', 'medical', 'apollo', 'pharmeasy', '1mg', 'medplus'] },
  { name: 'Home', type: 'expense', icon: 'home', color: '#64748b', keywords: ['rent', 'home', 'house', 'flat', 'pg', 'hostel', 'maintenance', 'society', 'maid', 'cook', 'laundry', 'ironing', 'cleaning', 'repair', 'plumber', 'electrician', 'furniture', 'hardware', 'paint'] },
  { name: 'Groceries', type: 'expense', icon: 'shopping-cart', color: '#10b981', keywords: ['grocery', 'groceries', 'milk', 'dairy', 'curd', 'bread', 'eggs', 'egg', 'fruit', 'fruits', 'vegetable', 'vegetables', 'veggies', 'sabzi', 'kirana', 'ration', 'rice', 'atta', 'oil', 'blinkit', 'zepto', 'dmart', 'instamart', 'bigbasket', 'reliance fresh', 'supermarket', 'mart'] },
  { name: 'Education', type: 'expense', icon: 'book-open', color: '#6366f1', keywords: ['course', 'books', 'book', 'stationery', 'pen', 'notebook', 'tuition', 'coaching', 'college', 'school', 'university', 'fees', 'exam', 'form', 'udemy', 'coursera', 'certification', 'xerox', 'print', 'education', 'study'] },
  { name: 'Travel', type: 'expense', icon: 'plane', color: '#06b6d4', keywords: ['flight', 'airline', 'indigo', 'air india', 'hotel', 'stay', 'airbnb', 'oyo', 'trip', 'travel', 'tour', 'vacation', 'holiday', 'makemytrip', 'goibibo', 'luggage', 'resort'] },
  { name: 'Subscriptions', type: 'expense', icon: 'tv', color: '#7c3aed', keywords: ['subscription', 'sub', 'netflix', 'spotify', 'prime', 'hotstar', 'disney', 'sonyliv', 'zee5', 'youtube', 'yt', 'icloud', 'google one', 'chatgpt', 'claude', 'notion', 'adobe', 'canva', 'membership'] },
  { name: 'Personal Care', type: 'expense', icon: 'sparkles', color: '#db2777', keywords: ['salon', 'haircut', 'barber', 'shave', 'skincare', 'cosmetics', 'perfume', 'grooming', 'spa', 'facial', 'beauty', 'soap', 'shampoo', 'care'] },
  { name: 'Other', type: 'expense', icon: 'more-horizontal', color: '#6b7280', keywords: ['other', 'misc', 'donation', 'charity', 'tip', 'fine', 'penalty'] },
  { name: 'Salary', type: 'income', icon: 'briefcase', color: '#10b981', keywords: ['salary', 'payroll', 'stipend', 'wages', 'paycheck', 'ctc', 'income'] },
  { name: 'Freelance', type: 'income', icon: 'laptop', color: '#0ea5e9', keywords: ['freelance', 'client', 'project', 'consulting', 'gig', 'commission', 'upwork', 'fiverr'] },
  { name: 'Business', type: 'income', icon: 'store', color: '#f59e0b', keywords: ['business', 'sales', 'revenue', 'profit', 'invoice', 'payment received'] },
  { name: 'Gift', type: 'income', icon: 'gift', color: '#ec4899', keywords: ['gift', 'bonus', 'cashback', 'reward', 'rewards', 'allowance', 'pocket money', 'family'] },
  { name: 'Interest', type: 'income', icon: 'landmark', color: '#6366f1', keywords: ['interest', 'dividend', 'returns', 'yield', 'maturity'] },
  { name: 'Other Income', type: 'income', icon: 'plus-circle', color: '#6b7280', keywords: ['refund', 'reimbursement', 'reimburse', 'split back', 'settled', 'received', 'return'] },
];

export const DEFAULT_PAYMENT_METHODS = [
  { name: 'UPI', icon: 'smartphone', aliases: ['upi', 'gpay', 'phonepe', 'paytm', 'bhim', 'google pay'] },
  { name: 'Credit Card UPI', icon: 'credit-card', aliases: ['credit card upi', 'cc upi', 'rupay upi', 'upi credit', 'rupay credit', 'rupay', 'credit upi'] },
  { name: 'Cash', icon: 'banknote', aliases: ['cash', 'notes'] },
  { name: 'Debit Card', icon: 'credit-card', aliases: ['debit card', 'debit', 'atm'] },
  { name: 'Credit Card', icon: 'credit-card', aliases: ['credit card', 'credit', 'cc', 'visa', 'mastercard', 'amex'] },
  { name: 'Bank Transfer', icon: 'landmark', aliases: ['bank transfer', 'bank', 'neft', 'imps', 'rtgs'] },
  { name: 'Net Banking', icon: 'globe', aliases: ['net banking', 'netbanking'] },
  { name: 'Mobile Wallet', icon: 'wallet', aliases: ['mobile wallet', 'wallet', 'amazon pay', 'mobikwik'] },
  { name: 'Auto Debit', icon: 'repeat', aliases: ['auto debit', 'autopay', 'ecs', 'mandate', 'nach'] },
  { name: 'Cheque', icon: 'file-text', aliases: ['cheque', 'check'] },
  { name: 'Other', icon: 'more-horizontal', aliases: ['other'] },
];

export async function ensureSystemDefaults() {
  for (const cat of DEFAULT_CATEGORIES) {
    await Category.updateOne(
      { userId: null, name: cat.name },
      {
        $setOnInsert: { userId: null, isDefault: true, name: cat.name, type: cat.type, icon: cat.icon, color: cat.color },
        $addToSet: { keywords: { $each: cat.keywords } },
      },
      { upsert: true }
    );
  }

  for (const pm of DEFAULT_PAYMENT_METHODS) {
    await PaymentMethod.updateOne(
      { userId: null, name: pm.name },
      {
        $setOnInsert: { userId: null, isDefault: true, name: pm.name, icon: pm.icon },
        $addToSet: { aliases: { $each: pm.aliases } },
      },
      { upsert: true }
    );
  }
}

export async function createStarterAccountsForUser(userId, currency = 'INR') {
  const count = await Account.countDocuments({ userId });
  if (count > 0) return;
  await Account.insertMany([
    { userId, name: 'Primary Bank', type: 'bank', openingBalance: 0, currentBalance: 0, currency, icon: 'landmark', color: '#059669' },
    { userId, name: 'Cash Wallet', type: 'cash', openingBalance: 0, currentBalance: 0, currency, icon: 'banknote', color: '#f59e0b' },
  ]);
}

function daysAgo(n) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

function sameMonthDayOrDaysAgo(daysBack) {
  const now = new Date();
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysBack);
  return d;
}

function monthsBackDate(monthsBack, day = 10) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setMonth(d.getMonth() - monthsBack);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, maxDay));
  return d;
}

async function seedRichUserPortfolio(user) {
  const userId = user._id;
  const existingTx = await Transaction.countDocuments({ userId });
  if (existingTx > 0) return;

  const cats = await Category.find({ userId: null });
  const pms = await PaymentMethod.find({ userId: null });
  const catByName = Object.fromEntries(cats.map((c) => [c.name, c._id]));
  const pmByName = Object.fromEntries(pms.map((p) => [p.name, p._id]));

  // Create rich multi-account setup
  const accounts = await Account.insertMany([
    { userId, name: 'SBI Savings Bank', type: 'bank', openingBalance: 32500, currentBalance: 32500, currency: user.currency, icon: 'landmark', color: '#4c6fff' },
    { userId, name: 'Paytm UPI Wallet', type: 'wallet', openingBalance: 6400, currentBalance: 6400, currency: user.currency, icon: 'smartphone', color: '#059669' },
    { userId, name: 'Cash Wallet', type: 'cash', openingBalance: 4200, currentBalance: 4200, currency: user.currency, icon: 'banknote', color: '#f59e0b' },
    { userId, name: 'HDFC Millennia Card', type: 'credit', openingBalance: 0, currentBalance: 0, creditLimit: 75000, currency: user.currency, icon: 'credit-card', color: '#8b5cf6' },
  ]);
  const accByName = Object.fromEntries(accounts.map((a) => [a.name, a._id]));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueSoonDate = new Date(today);
  dueSoonDate.setDate(today.getDate() + 4);
  const nextWeekDate = new Date(today);
  nextWeekDate.setDate(today.getDate() + 9);
  const inTwelveDays = new Date(today);
  inTwelveDays.setDate(today.getDate() + 14);

  // Seed Fixed Bills & Subscriptions
  const recurringDocs = await RecurringTransaction.insertMany([
    {
      userId,
      kind: 'fixed',
      type: 'expense',
      title: 'Mutual Fund SIP (Nifty 50)',
      amount: 5000,
      frequency: 'monthly',
      paymentDay: today.getDate(),
      startDate: monthsBackDate(4, today.getDate()),
      nextDate: today,
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Investment'],
      paymentMethodId: pmByName['Auto Debit'],
      icon: 'trending-up',
      color: '#059669',
      isActive: true,
      note: 'Automated index SIP mandate',
    },
    {
      userId,
      kind: 'fixed',
      type: 'expense',
      title: 'Apartment Rent',
      amount: 9500,
      frequency: 'monthly',
      paymentDay: 1,
      startDate: monthsBackDate(5, 1),
      nextDate: new Date(today.getFullYear(), today.getMonth() + 1, 1),
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Home'],
      paymentMethodId: pmByName['Bank Transfer'],
      icon: 'home',
      color: '#64748b',
      isActive: true,
      note: 'Monthly flat rent',
    },
    {
      userId,
      kind: 'subscription',
      type: 'expense',
      title: 'JioFiber Broadband',
      amount: 799,
      frequency: 'monthly',
      paymentDay: dueSoonDate.getDate(),
      startDate: monthsBackDate(3, dueSoonDate.getDate()),
      nextDate: dueSoonDate,
      accountId: accByName['Paytm UPI Wallet'],
      categoryId: catByName['Bills'],
      paymentMethodId: pmByName['UPI'],
      icon: 'wifi',
      color: '#0ea5e9',
      isActive: true,
      note: '150 Mbps unlimited fiber plan',
    },
    {
      userId,
      kind: 'subscription',
      type: 'expense',
      title: 'Netflix Standard',
      amount: 649,
      frequency: 'monthly',
      paymentDay: nextWeekDate.getDate(),
      startDate: monthsBackDate(4, nextWeekDate.getDate()),
      nextDate: nextWeekDate,
      accountId: accByName['HDFC Millennia Card'],
      categoryId: catByName['Subscriptions'],
      paymentMethodId: pmByName['Credit Card'],
      icon: 'tv',
      color: '#ef4444',
      isActive: true,
      note: 'Streaming HD plan',
    },
    {
      userId,
      kind: 'subscription',
      type: 'expense',
      title: 'Spotify Premium',
      amount: 119,
      frequency: 'monthly',
      paymentDay: inTwelveDays.getDate(),
      startDate: monthsBackDate(6, inTwelveDays.getDate()),
      nextDate: inTwelveDays,
      accountId: accByName['Paytm UPI Wallet'],
      categoryId: catByName['Subscriptions'],
      paymentMethodId: pmByName['UPI'],
      icon: 'music',
      color: '#10b981',
      isActive: true,
      note: 'Music streaming',
    },
    {
      userId,
      kind: 'subscription',
      type: 'expense',
      title: 'Amazon Prime Annual',
      amount: 1499,
      frequency: 'yearly',
      paymentDay: 15,
      startDate: monthsBackDate(2, 15),
      nextDate: new Date(today.getFullYear() + 1, today.getMonth() - 2, 15),
      accountId: accByName['HDFC Millennia Card'],
      categoryId: catByName['Subscriptions'],
      paymentMethodId: pmByName['Credit Card'],
      icon: 'package',
      color: '#f59e0b',
      isActive: true,
      note: 'Yearly Prime membership',
    },
    {
      userId,
      kind: 'income',
      type: 'income',
      title: 'Monthly Salary Credit',
      amount: 46000,
      frequency: 'monthly',
      paymentDay: 1,
      startDate: monthsBackDate(4, 1),
      nextDate: new Date(today.getFullYear(), today.getMonth() + 1, 1),
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Salary'],
      paymentMethodId: pmByName['Bank Transfer'],
      icon: 'briefcase',
      color: '#10b981',
      isActive: true,
      note: 'Primary monthly paycheck',
    },
  ]);

  const sipRecurring = recurringDocs[0];

  const txSeeds = [
    // Today & Yesterday (current month prominent entries)
    {
      type: 'expense',
      title: 'Shell Petrol Refill',
      amount: 595,
      transactionDate: sameMonthDayOrDaysAgo(0),
      accountId: accByName['Paytm UPI Wallet'],
      categoryId: catByName['Fuel'],
      paymentMethodId: pmByName['UPI'],
      merchant: 'Shell Pump',
      note: 'Full tank commute fuel',
      tags: ['commute'],
    },
    {
      type: 'expense',
      title: 'Team Dinner at Barbeque',
      amount: 1350,
      transactionDate: sameMonthDayOrDaysAgo(0),
      accountId: accByName['HDFC Millennia Card'],
      categoryId: catByName['Food'],
      paymentMethodId: pmByName['Credit Card'],
      merchant: 'Barbeque Nation',
      note: 'Split dinner with 2 friends',
      tags: ['social', 'split'],
      splits: [
        { personName: 'Rahul', amount: 450, isPaid: false },
        { personName: 'Priya', amount: 450, isPaid: true },
      ],
    },
    {
      type: 'expense',
      title: 'Swiggy Lunch Bowl',
      amount: 340,
      transactionDate: sameMonthDayOrDaysAgo(1),
      accountId: accByName['Paytm UPI Wallet'],
      categoryId: catByName['Food'],
      paymentMethodId: pmByName['UPI'],
      merchant: 'Swiggy',
      note: 'Quick lunch order',
    },
    {
      type: 'expense',
      title: 'DMart Weekly Groceries',
      amount: 1840,
      transactionDate: sameMonthDayOrDaysAgo(1),
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Groceries'],
      paymentMethodId: pmByName['Debit Card'],
      merchant: 'DMart Supermarket',
      note: 'Fresh produce, dairy and staples',
    },
    // Earlier this month (clamped within current month by picking min(day-1, 2..6))
    {
      type: 'income',
      title: 'Monthly Salary Credit',
      amount: 46000,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), 1, 10, 0, 0),
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Salary'],
      paymentMethodId: pmByName['Bank Transfer'],
      merchant: 'TechCorp India Pvt Ltd',
      note: 'Monthly salary direct deposit',
      recurringId: recurringDocs[6]._id,
    },
    {
      type: 'income',
      title: 'UI/UX Freelance Milestone',
      amount: 12500,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), Math.min(3, today.getDate()), 14, 0, 0),
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Freelance'],
      paymentMethodId: pmByName['Bank Transfer'],
      merchant: 'Studio Pixel',
      note: 'Landing page design sprint',
    },
    {
      type: 'expense',
      title: 'Apartment Rent',
      amount: 9500,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), 1, 11, 0, 0),
      accountId: accByName['SBI Savings Bank'],
      categoryId: catByName['Home'],
      paymentMethodId: pmByName['Bank Transfer'],
      merchant: 'Greenview Residency',
      note: 'Monthly flat rent',
      recurringId: recurringDocs[1]._id,
    },
    {
      type: 'transfer',
      title: 'Top-up Paytm UPI Wallet',
      amount: 5000,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), Math.min(2, today.getDate()), 12, 0, 0),
      accountId: accByName['SBI Savings Bank'],
      toAccountId: accByName['Paytm UPI Wallet'],
      merchant: 'Self Transfer',
      note: 'Monthly UPI spending float',
    },
    {
      type: 'expense',
      title: 'Electricity & Maintenance Bill',
      amount: 1620,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), Math.min(4, today.getDate()), 15, 0, 0),
      accountId: accByName['Paytm UPI Wallet'],
      categoryId: catByName['Bills'],
      paymentMethodId: pmByName['UPI'],
      merchant: 'MGVCL Power',
      note: 'Bi-monthly electric utility',
    },
    {
      type: 'expense',
      title: 'Apollo Pharmacy Vitamins',
      amount: 480,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), Math.min(5, today.getDate()), 16, 0, 0),
      accountId: accByName['Cash Wallet'],
      categoryId: catByName['Health'],
      paymentMethodId: pmByName['Cash'],
      merchant: 'Apollo Pharmacy',
      note: 'Supplements & first aid',
    },
    {
      type: 'expense',
      title: 'Metro Card & Auto Commute',
      amount: 290,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), Math.min(6, today.getDate()), 9, 30, 0),
      accountId: accByName['Cash Wallet'],
      categoryId: catByName['Transport'],
      paymentMethodId: pmByName['Cash'],
      merchant: 'City Metro',
      note: 'Daily commute recharge',
    },
    {
      type: 'expense',
      title: 'Uniqlo Casual Shirt',
      amount: 1990,
      transactionDate: new Date(today.getFullYear(), today.getMonth(), Math.min(4, today.getDate()), 18, 0, 0),
      accountId: accByName['HDFC Millennia Card'],
      categoryId: catByName['Shopping'],
      paymentMethodId: pmByName['Credit Card'],
      merchant: 'Uniqlo',
      note: 'Work wardrobe refresh',
    },

    // Last 3 months historical ledger for rich trend & yearly reports charts
    { type: 'income', title: 'Monthly Salary Credit', amount: 46000, transactionDate: monthsBackDate(1, 1), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Salary'], paymentMethodId: pmByName['Bank Transfer'], merchant: 'TechCorp India' },
    { type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: monthsBackDate(1, 2), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Home'], paymentMethodId: pmByName['Bank Transfer'], merchant: 'Greenview Residency' },
    { type: 'expense', title: 'Mutual Fund SIP', amount: 5000, transactionDate: monthsBackDate(1, 7), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Investment'], paymentMethodId: pmByName['Auto Debit'], merchant: 'Groww AMC', recurringId: sipRecurring._id },
    { type: 'expense', title: 'Zomato Weekend Treat', amount: 1120, transactionDate: monthsBackDate(1, 12), accountId: accByName['Paytm UPI Wallet'], categoryId: catByName['Food'], paymentMethodId: pmByName['UPI'], merchant: 'Zomato' },
    { type: 'expense', title: 'Blinkit Groceries', amount: 2650, transactionDate: monthsBackDate(1, 16), accountId: accByName['Paytm UPI Wallet'], categoryId: catByName['Groceries'], paymentMethodId: pmByName['UPI'], merchant: 'Blinkit' },
    { type: 'expense', title: 'Shell Fuel Refill', amount: 1200, transactionDate: monthsBackDate(1, 20), accountId: accByName['Paytm UPI Wallet'], categoryId: catByName['Fuel'], paymentMethodId: pmByName['UPI'], merchant: 'Shell Pump' },
    { type: 'expense', title: 'Amazon Tech Accessories', amount: 2499, transactionDate: monthsBackDate(1, 24), accountId: accByName['HDFC Millennia Card'], categoryId: catByName['Shopping'], paymentMethodId: pmByName['Credit Card'], merchant: 'Amazon India' },

    { type: 'income', title: 'Monthly Salary Credit', amount: 44000, transactionDate: monthsBackDate(2, 1), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Salary'], paymentMethodId: pmByName['Bank Transfer'], merchant: 'TechCorp India' },
    { type: 'income', title: 'React Workshop Stipend', amount: 7500, transactionDate: monthsBackDate(2, 14), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Freelance'], paymentMethodId: pmByName['UPI'], merchant: 'DevGuild' },
    { type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: monthsBackDate(2, 2), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Home'], paymentMethodId: pmByName['Bank Transfer'], merchant: 'Greenview Residency' },
    { type: 'expense', title: 'Mutual Fund SIP', amount: 5000, transactionDate: monthsBackDate(2, 7), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Investment'], paymentMethodId: pmByName['Auto Debit'], merchant: 'Groww AMC', recurringId: sipRecurring._id },
    { type: 'expense', title: 'Udemy Cloud Course', amount: 649, transactionDate: monthsBackDate(2, 11), accountId: accByName['HDFC Millennia Card'], categoryId: catByName['Education'], paymentMethodId: pmByName['Credit Card'], merchant: 'Udemy' },
    { type: 'expense', title: 'Cafe & Social Outing', amount: 1850, transactionDate: monthsBackDate(2, 19), accountId: accByName['Paytm UPI Wallet'], categoryId: catByName['Food'], paymentMethodId: pmByName['UPI'], merchant: 'Third Wave Coffee' },
    { type: 'expense', title: 'IMAX Movie Night', amount: 920, transactionDate: monthsBackDate(2, 25), accountId: accByName['Paytm UPI Wallet'], categoryId: catByName['Entertainment'], paymentMethodId: pmByName['UPI'], merchant: 'PVR IMAX' },

    { type: 'income', title: 'Monthly Salary Credit', amount: 44000, transactionDate: monthsBackDate(3, 1), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Salary'], paymentMethodId: pmByName['Bank Transfer'], merchant: 'TechCorp India' },
    { type: 'expense', title: 'Apartment Rent', amount: 9500, transactionDate: monthsBackDate(3, 2), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Home'], paymentMethodId: pmByName['Bank Transfer'], merchant: 'Greenview Residency' },
    { type: 'expense', title: 'Mutual Fund SIP', amount: 5000, transactionDate: monthsBackDate(3, 7), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Investment'], paymentMethodId: pmByName['Auto Debit'], merchant: 'Groww AMC' },
    { type: 'expense', title: 'Flight & Weekend Trip', amount: 6200, transactionDate: monthsBackDate(3, 18), accountId: accByName['HDFC Millennia Card'], categoryId: catByName['Travel'], paymentMethodId: pmByName['Credit Card'], merchant: 'IndiGo' },
    { type: 'expense', title: 'Supermarket Groceries', amount: 3100, transactionDate: monthsBackDate(3, 22), accountId: accByName['SBI Savings Bank'], categoryId: catByName['Groceries'], paymentMethodId: pmByName['Debit Card'], merchant: 'Reliance Fresh' },
  ];

  for (const raw of txSeeds) {
    const tx = await Transaction.create({ userId, ...raw });
    await applyTransactionBalance(tx, 1);
  }

  // Seed Budgets for current month
  const curMonth = today.getMonth() + 1;
  const curYear = today.getFullYear();
  await Budget.insertMany([
    { userId, categoryId: null, amount: 35000, month: curMonth, year: curYear, alertThreshold: 80 },
    { userId, categoryId: catByName['Food'], amount: 4500, month: curMonth, year: curYear, alertThreshold: 80 },
    { userId, categoryId: catByName['Groceries'], amount: 4000, month: curMonth, year: curYear, alertThreshold: 80 },
    { userId, categoryId: catByName['Fuel'], amount: 2500, month: curMonth, year: curYear, alertThreshold: 80 },
    { userId, categoryId: catByName['Shopping'], amount: 5000, month: curMonth, year: curYear, alertThreshold: 80 },
    { userId, categoryId: catByName['Bills'], amount: 3500, month: curMonth, year: curYear, alertThreshold: 85 },
  ]);

  // Seed Savings Goals
  await SavingsGoal.insertMany([
    {
      userId,
      name: 'Emergency Reserve (6M)',
      targetAmount: 150000,
      currentAmount: 92000,
      targetDate: new Date(curYear + 1, 5, 30),
      icon: 'shield-check',
      color: '#059669',
      contributions: [{ amount: 15000, date: daysAgo(20), note: 'Monthly transfer' }],
    },
    {
      userId,
      name: 'MacBook Pro M4 Upgrade',
      targetAmount: 165000,
      currentAmount: 68500,
      targetDate: new Date(curYear + 1, 8, 15),
      icon: 'laptop',
      color: '#4c6fff',
      contributions: [{ amount: 10000, date: daysAgo(12), note: 'Freelance bonus allocation' }],
    },
    {
      userId,
      name: 'Himalayan Road Trip',
      targetAmount: 35000,
      currentAmount: 24500,
      targetDate: new Date(curYear + 1, 3, 10),
      icon: 'mountain',
      color: '#f59e0b',
      contributions: [{ amount: 4500, date: daysAgo(7), note: 'Travel jar' }],
    },
  ]);

  // Seed Notifications
  await Notification.insertMany([
    {
      userId,
      title: 'Mutual Fund SIP Due Today',
      message: '₹5,000 Mutual Fund SIP (Nifty 50) is scheduled today. Tap Record to post to ledger.',
      type: 'warning',
      actionUrl: '/fixed',
    },
    {
      userId,
      title: 'Split Reminder: Rahul owes ₹450',
      message: 'Pending split share from Team Dinner at Barbeque Nation.',
      type: 'info',
      actionUrl: '/history',
    },
    {
      userId,
      title: 'Himalayan Road Trip at 70%',
      message: 'Only ₹10,500 left to reach your ₹35,000 goal!',
      type: 'success',
      actionUrl: '/goals',
    },
  ]);
}

export async function runSeedIfNeeded() {
  await ensureSystemDefaults();

  const demoEmail = 'hp@demo.com';
  let demoUser = await User.findOne({ email: demoEmail });
  if (!demoUser) {
    const passwordHash = await bcrypt.hash('demo123', 10);
    demoUser = await User.create({
      name: 'Harsh Patel',
      email: demoEmail,
      passwordHash,
      currency: 'INR',
      monthlyBudget: 35000,
      themePreference: 'system',
      isDemo: true,
    });
  }
  await seedRichUserPortfolio(demoUser);

  const meetEmail = 'meetaj036900@gmail.com';
  let meetUser = await User.findOne({ email: meetEmail });
  if (!meetUser) {
    const passwordHash = await bcrypt.hash('meet123', 10);
    meetUser = await User.create({
      name: 'Meet Chauhan',
      email: meetEmail,
      passwordHash,
      currency: 'INR',
      monthlyBudget: 35000,
      themePreference: 'system',
      isDemo: false,
    });
  }
  await seedRichUserPortfolio(meetUser);

  return { demoUser, meetUser };
}
