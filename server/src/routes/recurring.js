import express from 'express';
import { z } from 'zod';
import RecurringTransaction from '../models/RecurringTransaction.js';
import Transaction from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeToMonthly, roundMoney } from '../utils/financeHelpers.js';

const router = express.Router();
router.use(requireAuth);

const recurringSchema = z.object({
  kind: z.enum(['fixed', 'subscription', 'income']).optional(),
  type: z.enum(['expense', 'income']).default('expense'),
  title: z.string().trim().min(1, 'Name is required.').max(200),
  amount: z.coerce.number().positive('Amount must be greater than zero.'),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'yearly']).default('monthly'),
  paymentDay: z.coerce.number().min(1).max(31).optional(),
  startDate: z.string().optional(),
  endDate: z.string().nullable().optional(),
  nextDate: z.string().optional(),
  accountId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  paymentMethodId: z.string().nullable().optional(),
  icon: z.string().max(50).optional(),
  color: z.string().max(20).optional(),
  isActive: z.boolean().optional(),
  note: z.string().max(500).optional(),
});

function parseDateSafe(s, fallback = new Date()) {
  if (!s) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? fallback : dt;
}

router.get('/', async (req, res, next) => {
  try {
    const filter = { userId: req.userId };
    if (req.query.kind && ['fixed', 'subscription', 'income'].includes(req.query.kind)) {
      filter.kind = req.query.kind;
    }

    const now = new Date();
    const startOfCurMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const endOfCurMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const in30Days = new Date(now);
    in30Days.setDate(in30Days.getDate() + 30);
    in30Days.setHours(23, 59, 59, 999);

    const [items, recordedThisMonth] = await Promise.all([
      RecurringTransaction.find(filter)
        .sort({ isActive: -1, nextDate: 1 })
        .populate('categoryId', 'name icon color')
        .populate('accountId', 'name icon color')
        .populate('paymentMethodId', 'name icon')
        .lean(),
      Transaction.find({
        userId: req.userId,
        recurringId: { $ne: null },
        transactionDate: { $gte: startOfCurMonth, $lte: endOfCurMonth },
      })
        .select('recurringId')
        .lean(),
    ]);

    const recordedSet = new Set(recordedThisMonth.map((t) => String(t.recurringId)));

    const enriched = items.map((item) => ({
      ...item,
      monthlyEquivalent: normalizeToMonthly(item.amount, item.frequency),
      isRecordedThisCycle: recordedSet.has(String(item._id)),
    }));

    const activeExpenses = enriched.filter((i) => i.isActive && i.type === 'expense');
    const estimatedMonthlyCommitment = roundMoney(
      activeExpenses.reduce((s, i) => s + i.monthlyEquivalent, 0)
    );
    const estimatedYearlyCommitment = roundMoney(estimatedMonthlyCommitment * 12);

    const subscriptionItems = enriched.filter((i) => i.kind === 'subscription');
    const activeSubsMonthly = roundMoney(
      subscriptionItems.filter((i) => i.isActive).reduce((s, i) => s + i.monthlyEquivalent, 0)
    );

    const upcoming30Days = enriched.filter(
      (i) => i.isActive && new Date(i.nextDate) <= in30Days
    );

    return res.json({
      status: 'success',
      data: {
        items: enriched,
        upcoming30Days,
        summary: {
          estimatedMonthlyCommitment,
          estimatedYearlyCommitment,
          activeCount: enriched.filter((i) => i.isActive).length,
          activeExpensesCount: activeExpenses.length,
          activeSubsMonthly,
          dueSoonCount: upcoming30Days.length,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await RecurringTransaction.findOne({ _id: req.params.id, userId: req.userId })
      .populate('categoryId', 'name icon color')
      .populate('accountId', 'name icon color')
      .populate('paymentMethodId', 'name icon')
      .lean();
    if (!item) return res.status(404).json({ status: 'error', message: 'Item not found.' });
    return res.json({ status: 'success', data: item });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = recurringSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const startDate = parseDateSafe(d.startDate);
    const paymentDay = d.paymentDay || startDate.getDate();
    const nextDate = d.nextDate ? parseDateSafe(d.nextDate, startDate) : startDate;

    const item = await RecurringTransaction.create({
      userId: req.userId,
      kind: d.kind || (d.type === 'income' ? 'income' : 'fixed'),
      type: d.type,
      title: d.title,
      amount: roundMoney(d.amount),
      frequency: d.frequency,
      paymentDay,
      startDate,
      endDate: d.endDate ? parseDateSafe(d.endDate) : null,
      nextDate,
      accountId: d.accountId || null,
      categoryId: d.categoryId || null,
      paymentMethodId: d.paymentMethodId || null,
      icon: d.icon || (d.kind === 'subscription' ? 'tv' : 'repeat'),
      color: d.color || '#059669',
      isActive: d.isActive ?? true,
      note: d.note || '',
    });

    return res.status(201).json({ status: 'success', message: 'Recurring item saved.', data: item });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const item = await RecurringTransaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!item) return res.status(404).json({ status: 'error', message: 'Recurring item not found.' });

    const parsed = recurringSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    item.kind = d.kind || item.kind;
    item.type = d.type;
    item.title = d.title;
    item.amount = roundMoney(d.amount);
    item.frequency = d.frequency;
    item.paymentDay = d.paymentDay || item.paymentDay;
    if (d.startDate) item.startDate = parseDateSafe(d.startDate);
    item.endDate = d.endDate ? parseDateSafe(d.endDate) : null;
    if (d.nextDate) item.nextDate = parseDateSafe(d.nextDate);
    item.accountId = d.accountId || null;
    item.categoryId = d.categoryId || null;
    item.paymentMethodId = d.paymentMethodId || null;
    if (d.icon) item.icon = d.icon;
    if (d.color) item.color = d.color;
    if (d.isActive !== undefined) item.isActive = d.isActive;
    item.note = d.note || '';

    await item.save();
    return res.json({ status: 'success', message: 'Recurring item updated.', data: item });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/toggle', async (req, res, next) => {
  try {
    const item = await RecurringTransaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!item) return res.status(404).json({ status: 'error', message: 'Item not found.' });

    item.isActive = !item.isActive;
    await item.save();
    return res.json({ status: 'success', message: item.isActive ? 'Activated.' : 'Paused.', data: item });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const item = await RecurringTransaction.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!item) return res.status(404).json({ status: 'error', message: 'Item not found.' });
    return res.json({ status: 'success', message: 'Deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
