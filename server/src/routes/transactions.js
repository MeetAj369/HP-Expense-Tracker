import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Account from '../models/Account.js';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Notification from '../models/Notification.js';
import PaymentMethod from '../models/PaymentMethod.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import SavingsGoal from '../models/SavingsGoal.js';
import Transaction from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';
import { applyTransactionBalance, computeNextOccurrence, roundMoney } from '../utils/financeHelpers.js';

const router = express.Router();
router.use(requireAuth);

const splitSchema = z.object({
  personName: z.string().trim().min(1).max(80),
  amount: z.coerce.number().positive(),
  isPaid: z.boolean().optional(),
});

const txPayloadSchema = z.object({
  type: z.enum(['expense', 'income', 'transfer']).default('expense'),
  title: z.string().trim().min(1, 'Title or note is required.').max(200),
  amount: z.coerce.number().positive('Amount must be greater than zero.'),
  transactionDate: z.string().min(4, 'Valid date is required.'),
  accountId: z.string().nullable().optional(),
  toAccountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  paymentMethodId: z.string().nullable().optional(),
  merchant: z.string().max(160).optional(),
  note: z.string().max(1000).optional(),
  tags: z.array(z.string()).optional(),
  recurringId: z.string().nullable().optional(),
  receiptDataUrl: z.string().max(2_000_000).optional(),
  splits: z.array(splitSchema).optional(),
  clientOfflineId: z.string().optional(),
});

function parseDateSafe(dateStr) {
  if (!dateStr) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

async function checkBudgetThresholdAlerts(userId, tx) {
  if (tx.type !== 'expense') return;
  const d = new Date(tx.transactionDate);
  const month = d.getMonth() + 1;
  const year = d.getFullYear();
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);

  if (tx.categoryId) {
    const budget = await Budget.findOne({ userId, categoryId: tx.categoryId, month, year }).populate('categoryId', 'name');
    if (budget) {
      const agg = await Transaction.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(userId),
            type: 'expense',
            categoryId: new mongoose.Types.ObjectId(tx.categoryId),
            transactionDate: { $gte: start, $lte: end },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const spent = agg[0]?.total || 0;
      const pct = budget.amount > 0 ? Math.round((spent / budget.amount) * 100) : 0;
      if (pct >= budget.alertThreshold) {
        const catName = budget.categoryId?.name || 'Category';
        await Notification.create({
          userId,
          title: pct >= 100 ? `Budget Exceeded: ${catName}` : `Budget Alert: ${catName} at ${pct}%`,
          message: `You have spent ₹${Math.round(spent).toLocaleString('en-IN')} of ₹${Math.round(budget.amount).toLocaleString('en-IN')} budgeted for ${catName}.`,
          type: pct >= 100 ? 'danger' : 'warning',
          actionUrl: '/budgets',
        });
      }
    }
  }
}

router.get('/', async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.userId);
    const {
      type = '',
      categoryId = '',
      accountId = '',
      paymentMethodId = '',
      dateFrom = '',
      dateTo = '',
      minAmount = '',
      maxAmount = '',
      search = '',
      hasSplits = '',
      sort = 'transactionDate',
      order = 'desc',
      page = 1,
      limit = 50,
    } = req.query;

    const filter = { userId };

    if (['expense', 'income', 'transfer'].includes(type)) {
      filter.type = type;
    }
    if (categoryId && mongoose.isValidObjectId(categoryId)) {
      filter.categoryId = new mongoose.Types.ObjectId(categoryId);
    }
    if (accountId && mongoose.isValidObjectId(accountId)) {
      const accObj = new mongoose.Types.ObjectId(accountId);
      filter.$or = [{ accountId: accObj }, { toAccountId: accObj }];
    }
    if (paymentMethodId && mongoose.isValidObjectId(paymentMethodId)) {
      filter.paymentMethodId = new mongoose.Types.ObjectId(paymentMethodId);
    }
    if (hasSplits === 'true') {
      filter['splits.0'] = { $exists: true };
    }
    if (dateFrom || dateTo) {
      filter.transactionDate = {};
      if (dateFrom) filter.transactionDate.$gte = new Date(`${dateFrom}T00:00:00`);
      if (dateTo) filter.transactionDate.$lte = new Date(`${dateTo}T23:59:59.999`);
    }
    if (minAmount !== '' || maxAmount !== '') {
      filter.amount = {};
      if (minAmount !== '') filter.amount.$gte = Number(minAmount);
      if (maxAmount !== '') filter.amount.$lte = Number(maxAmount);
    }

    if (search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const numVal = Number(q.replace(/[₹,$€£,\s]/g, ''));
      const searchConds = [{ title: regex }, { merchant: regex }, { note: regex }];
      if (!Number.isNaN(numVal) && numVal > 0) {
        searchConds.push({ amount: numVal });
      }
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConds }];
        delete filter.$or;
      } else {
        filter.$or = searchConds;
      }
    }

    const allowedSort = ['transactionDate', 'amount', 'title', 'createdAt'].includes(sort) ? sort : 'transactionDate';
    const sortDir = order === 'asc' ? 1 : -1;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(200, Math.max(1, Number(limit) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [items, total, summaryAgg] = await Promise.all([
      Transaction.find(filter)
        .sort({ [allowedSort]: sortDir, createdAt: sortDir })
        .skip(skip)
        .limit(limitNum)
        .populate('categoryId', 'name icon color type')
        .populate('accountId', 'name icon color type')
        .populate('toAccountId', 'name icon color')
        .populate('paymentMethodId', 'name icon')
        .lean(),
      Transaction.countDocuments(filter),
      Transaction.aggregate([
        { $match: filter },
        { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    const sumMap = Object.fromEntries(summaryAgg.map((s) => [s._id, { total: roundMoney(s.total), count: s.count }]));
    return res.json({
      status: 'success',
      data: {
        items,
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum),
        summary: {
          totalExpense: sumMap.expense?.total || 0,
          totalIncome: sumMap.income?.total || 0,
          totalTransfer: sumMap.transfer?.total || 0,
          expenseCount: sumMap.expense?.count || 0,
          incomeCount: sumMap.income?.count || 0,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Export CSV & JSON routes BEFORE /:id to avoid conflict
router.get('/export/csv', async (req, res, next) => {
  try {
    const items = await Transaction.find({ userId: req.userId })
      .sort({ transactionDate: -1 })
      .populate('categoryId', 'name')
      .populate('accountId', 'name')
      .populate('toAccountId', 'name')
      .populate('paymentMethodId', 'name')
      .lean();

    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Date', 'Type', 'Title', 'Amount', 'Category', 'Account', 'ToAccount', 'PaymentMethod', 'Merchant', 'Note'].join(','),
    ];
    for (const tx of items) {
      const dStr = new Date(tx.transactionDate).toISOString().slice(0, 10);
      rows.push(
        [
          esc(dStr),
          esc(tx.type),
          esc(tx.title),
          Number(tx.amount).toFixed(2),
          esc(tx.categoryId?.name || ''),
          esc(tx.accountId?.name || ''),
          esc(tx.toAccountId?.name || ''),
          esc(tx.paymentMethodId?.name || ''),
          esc(tx.merchant || ''),
          esc(tx.note || ''),
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="hp-expense-tracker-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send(rows.join('\n'));
  } catch (err) {
    return next(err);
  }
});

router.get('/export/json', async (req, res, next) => {
  try {
    const [accounts, categories, paymentMethods, transactions, budgets, recurring, goals] = await Promise.all([
      Account.find({ userId: req.userId }).lean(),
      Category.find({ userId: req.userId }).lean(),
      PaymentMethod.find({ userId: req.userId }).lean(),
      Transaction.find({ userId: req.userId }).lean(),
      Budget.find({ userId: req.userId }).lean(),
      RecurringTransaction.find({ userId: req.userId }).lean(),
      SavingsGoal.find({ userId: req.userId }).lean(),
    ]);

    const backup = {
      app: 'HP Personal Expense Tracker (MERN WealthPulse)',
      version: '3.0',
      exportedAt: new Date().toISOString(),
      settings: {
        currency: req.user.currency,
        monthlyBudget: req.user.monthlyBudget,
        themePreference: req.user.themePreference,
      },
      accounts,
      categories,
      paymentMethods,
      transactions,
      budgets,
      recurring,
      goals,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="hp-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    return next(err);
  }
});

router.post('/import', async (req, res, next) => {
  try {
    const { format = 'json', payload } = req.body;
    const cats = await Category.find({ $or: [{ userId: null }, { userId: req.userId }] }).lean();
    const pms = await PaymentMethod.find({ $or: [{ userId: null }, { userId: req.userId }] }).lean();
    const accounts = await Account.find({ userId: req.userId }).lean();
    const defaultAcc = accounts[0]?._id || null;
    const catByName = Object.fromEntries(cats.map((c) => [c.name.toLowerCase(), c._id]));
    const pmByName = Object.fromEntries(pms.map((p) => [p.name.toLowerCase(), p._id]));
    const accByName = Object.fromEntries(accounts.map((a) => [a.name.toLowerCase(), a._id]));

    let importedCount = 0;

    if (format === 'csv' && typeof payload === 'string') {
      const lines = payload.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        return res.status(400).json({ status: 'error', message: 'CSV file is empty or missing rows.' });
      }
      const parseRow = (line) => {
        const resCols = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i];
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i += 1;
          } else if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === ',' && !inQuotes) {
            resCols.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        resCols.push(cur.trim());
        return resCols;
      };

      const headers = parseRow(lines[0]).map((h) => h.toLowerCase());
      const isV1Csv = headers.includes('name') && !headers.includes('title');

      for (let i = 1; i < lines.length; i += 1) {
        const cols = parseRow(lines[i]);
        const rowObj = Object.fromEntries(headers.map((h, idx) => [h, cols[idx] || '']));
        const title = (isV1Csv ? rowObj.name : rowObj.title) || 'Imported Item';
        const amount = Number(rowObj.amount);
        if (!title || Number.isNaN(amount) || amount <= 0) continue;

        const type = ['expense', 'income', 'transfer'].includes(rowObj.type?.toLowerCase())
          ? rowObj.type.toLowerCase()
          : 'expense';
        const tx = await Transaction.create({
          userId: req.userId,
          type,
          title,
          amount: roundMoney(amount),
          transactionDate: parseDateSafe(rowObj.date),
          categoryId: catByName[rowObj.category?.toLowerCase()] || catByName.other || null,
          paymentMethodId: pmByName[rowObj.paymentmethod?.toLowerCase()] || pmByName.upi || null,
          accountId: accByName[rowObj.account?.toLowerCase()] || defaultAcc,
          merchant: rowObj.merchant || '',
          note: rowObj.note || (isV1Csv ? 'Migrated from v1 CSV' : 'Imported from CSV'),
        });
        await applyTransactionBalance(tx, 1);
        importedCount += 1;
      }
    } else if (format === 'json' && payload && typeof payload === 'object') {
      const txList = Array.isArray(payload.transactions) ? payload.transactions : [];
      for (const raw of txList) {
        const amount = Number(raw.amount);
        if (!raw.title || Number.isNaN(amount) || amount <= 0) continue;
        const tx = await Transaction.create({
          userId: req.userId,
          type: ['expense', 'income', 'transfer'].includes(raw.type) ? raw.type : 'expense',
          title: String(raw.title).slice(0, 200),
          amount: roundMoney(amount),
          transactionDate: parseDateSafe(raw.transactionDate),
          accountId: defaultAcc,
          categoryId: catByName.other || null,
          paymentMethodId: pmByName.upi || null,
          merchant: raw.merchant || '',
          note: raw.note || 'Restored from JSON backup',
        });
        await applyTransactionBalance(tx, 1);
        importedCount += 1;
      }
    } else {
      return res.status(400).json({ status: 'error', message: 'Unsupported import format.' });
    }

    return res.json({
      status: 'success',
      message: `Imported ${importedCount} transaction(s) cleanly.`,
      data: { importedCount },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/batch-sync', async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const synced = [];
    for (const raw of items) {
      const parsed = txPayloadSchema.safeParse(raw);
      if (!parsed.success) continue;
      const d = parsed.data;
      if (d.clientOfflineId) {
        const existing = await Transaction.findOne({ userId: req.userId, clientOfflineId: d.clientOfflineId });
        if (existing) {
          synced.push(existing);
          continue;
        }
      }
      const tx = await Transaction.create({
        ...d,
        userId: req.userId,
        amount: roundMoney(d.amount),
        transactionDate: parseDateSafe(d.transactionDate),
        accountId: d.accountId || null,
        toAccountId: d.type === 'transfer' ? d.toAccountId || null : null,
        categoryId: d.type === 'transfer' ? null : d.categoryId || null,
        paymentMethodId: d.type === 'transfer' ? null : d.paymentMethodId || null,
      });
      await applyTransactionBalance(tx, 1);
      synced.push(tx);
    }

    return res.json({
      status: 'success',
      message: `Synced ${synced.length} offline transaction(s).`,
      data: { syncedCount: synced.length, items: synced },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ status: 'error', message: 'Invalid transaction ID.' });
    }
    const tx = await Transaction.findOne({ _id: req.params.id, userId: req.userId })
      .populate('categoryId', 'name icon color type')
      .populate('accountId', 'name icon color type')
      .populate('toAccountId', 'name icon color')
      .populate('paymentMethodId', 'name icon')
      .lean();
    if (!tx) {
      return res.status(404).json({ status: 'error', message: 'Transaction not found.' });
    }
    return res.json({ status: 'success', data: tx });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = txPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;

    if (d.type === 'transfer' && (!d.accountId || !d.toAccountId || d.accountId === d.toAccountId)) {
      return res.status(400).json({ status: 'error', message: 'Transfers require two distinct accounts.' });
    }

    const [ownsFrom, ownsTo, duplicate] = await Promise.all([
      d.accountId ? Account.exists({ _id: d.accountId, userId: req.userId }) : Promise.resolve(true),
      d.toAccountId ? Account.exists({ _id: d.toAccountId, userId: req.userId }) : Promise.resolve(true),
      d.clientOfflineId ? Transaction.findOne({ userId: req.userId, clientOfflineId: d.clientOfflineId }).lean() : Promise.resolve(null),
    ]);

    if (d.accountId && !ownsFrom) return res.status(400).json({ status: 'error', message: 'Invalid source account.' });
    if (d.toAccountId && !ownsTo) return res.status(400).json({ status: 'error', message: 'Invalid destination account.' });
    if (duplicate) {
      return res.status(200).json({ status: 'success', message: 'Transaction already synced.', data: duplicate });
    }

    const txDate = parseDateSafe(d.transactionDate);
    const tx = await Transaction.create({
      userId: req.userId,
      type: d.type,
      title: d.title,
      amount: roundMoney(d.amount),
      transactionDate: txDate,
      accountId: d.accountId || null,
      toAccountId: d.type === 'transfer' ? d.toAccountId || null : null,
      categoryId: d.type === 'transfer' ? null : d.categoryId || null,
      paymentMethodId: d.type === 'transfer' ? null : d.paymentMethodId || null,
      merchant: d.merchant || '',
      note: d.note || '',
      tags: d.tags || [],
      recurringId: d.recurringId || null,
      receiptDataUrl: d.receiptDataUrl || '',
      splits: d.splits || [],
      clientOfflineId: d.clientOfflineId || undefined,
    });

    const recurringUpdatePromise =
      d.recurringId && mongoose.isValidObjectId(d.recurringId)
        ? RecurringTransaction.findOne({ _id: d.recurringId, userId: req.userId }).then((rec) => {
            if (rec) {
              rec.lastRecordedDate = txDate;
              rec.nextDate = computeNextOccurrence(txDate, rec.frequency, rec.paymentDay);
              return rec.save();
            }
            return null;
          })
        : Promise.resolve();

    const [, , populated] = await Promise.all([
      applyTransactionBalance(tx, 1),
      recurringUpdatePromise,
      Transaction.findById(tx._id)
        .populate('categoryId', 'name icon color type')
        .populate('accountId', 'name icon color type')
        .populate('toAccountId', 'name icon color')
        .populate('paymentMethodId', 'name icon')
        .lean(),
    ]);

    // Check budget threshold alerts in the background so save returns immediately
    checkBudgetThresholdAlerts(req.userId, tx).catch(() => {});

    return res.status(201).json({
      status: 'success',
      message: 'Transaction saved.',
      data: populated,
    });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ status: 'error', message: 'Invalid transaction ID.' });
    }
    const existing = await Transaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!existing) {
      return res.status(404).json({ status: 'error', message: 'Transaction not found.' });
    }

    const parsed = txPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    if (d.type === 'transfer' && (!d.accountId || !d.toAccountId || d.accountId === d.toAccountId)) {
      return res.status(400).json({ status: 'error', message: 'Transfers require two distinct accounts.' });
    }

    // Reverse old balance first
    await applyTransactionBalance(existing, -1);

    existing.type = d.type;
    existing.title = d.title;
    existing.amount = roundMoney(d.amount);
    existing.transactionDate = parseDateSafe(d.transactionDate);
    existing.accountId = d.accountId || null;
    existing.toAccountId = d.type === 'transfer' ? d.toAccountId || null : null;
    existing.categoryId = d.type === 'transfer' ? null : d.categoryId || null;
    existing.paymentMethodId = d.type === 'transfer' ? null : d.paymentMethodId || null;
    existing.merchant = d.merchant || '';
    existing.note = d.note || '';
    if (d.tags !== undefined) existing.tags = d.tags;
    if (d.receiptDataUrl !== undefined) existing.receiptDataUrl = d.receiptDataUrl;
    if (d.splits !== undefined) existing.splits = d.splits;

    await existing.save();

    const [, populated] = await Promise.all([
      applyTransactionBalance(existing, 1),
      Transaction.findById(existing._id)
        .populate('categoryId', 'name icon color type')
        .populate('accountId', 'name icon color type')
        .populate('toAccountId', 'name icon color')
        .populate('paymentMethodId', 'name icon')
        .lean(),
    ]);

    return res.json({ status: 'success', message: 'Transaction updated.', data: populated });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/splits/:splitId', async (req, res, next) => {
  try {
    const tx = await Transaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!tx) return res.status(404).json({ status: 'error', message: 'Transaction not found.' });

    const split = tx.splits.id(req.params.splitId);
    if (!split) return res.status(404).json({ status: 'error', message: 'Split record not found.' });

    split.isPaid = typeof req.body.isPaid === 'boolean' ? req.body.isPaid : !split.isPaid;
    await tx.save();

    return res.json({ status: 'success', message: 'Split status updated.', data: tx });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ status: 'error', message: 'Invalid transaction ID.' });
    }
    const existing = await Transaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!existing) {
      return res.status(404).json({ status: 'error', message: 'Transaction not found.' });
    }

    await applyTransactionBalance(existing, -1);
    await existing.deleteOne();

    return res.json({ status: 'success', message: 'Transaction deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
