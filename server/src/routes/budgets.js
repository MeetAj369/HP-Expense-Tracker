import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Budget from '../models/Budget.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { roundMoney } from '../utils/financeHelpers.js';

const router = express.Router();
router.use(requireAuth);

const budgetSchema = z.object({
  categoryId: z.string().nullable().optional(),
  amount: z.coerce.number().positive('Budget amount must be greater than zero.'),
  month: z.coerce.number().min(1).max(12).optional(),
  year: z.coerce.number().min(2000).max(2100).optional(),
  alertThreshold: z.coerce.number().min(10).max(100).optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const month = Number(req.query.month) || now.getMonth() + 1;
    const year = Number(req.query.year) || now.getFullYear();
    const userId = new mongoose.Types.ObjectId(req.userId);
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);

    const [budgets, catSpendRaw, totalSpendRaw] = await Promise.all([
      Budget.find({ userId, month, year }).populate('categoryId', 'name icon color').lean(),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: start, $lte: end } } },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: start, $lte: end } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    const spendByCat = Object.fromEntries(catSpendRaw.map((c) => [String(c._id), roundMoney(c.total)]));
    const totalSpent = roundMoney(totalSpendRaw[0]?.total || 0);

    const items = budgets
      .map((b) => {
        const spent = b.categoryId ? spendByCat[String(b.categoryId._id)] || 0 : totalSpent;
        const limit = roundMoney(b.amount);
        const pct = limit > 0 ? Number(((spent / limit) * 100).toFixed(1)) : 0;
        return {
          ...b,
          spent,
          limit,
          remaining: roundMoney(limit - spent),
          pct,
          isOverall: !b.categoryId,
        };
      })
      .sort((a, b) => (a.isOverall === b.isOverall ? b.pct - a.pct : a.isOverall ? -1 : 1));

    return res.json({ status: 'success', data: { month, year, totalSpent, items } });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = budgetSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const now = new Date();
    const d = parsed.data;
    const month = d.month || now.getMonth() + 1;
    const year = d.year || now.getFullYear();
    const catId = d.categoryId && mongoose.isValidObjectId(d.categoryId) ? d.categoryId : null;

    const budget = await Budget.findOneAndUpdate(
      { userId: req.userId, categoryId: catId, month, year },
      {
        $set: {
          amount: roundMoney(d.amount),
          alertThreshold: d.alertThreshold || 80,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).populate('categoryId', 'name icon color');

    // Sync overall monthly budget to user profile as well for Home dashboard
    if (!catId) {
      await User.findByIdAndUpdate(req.userId, { monthlyBudget: roundMoney(d.amount) });
    }

    return res.status(201).json({ status: 'success', message: 'Budget saved.', data: budget });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const budget = await Budget.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!budget) return res.status(404).json({ status: 'error', message: 'Budget not found.' });
    return res.json({ status: 'success', message: 'Budget deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
