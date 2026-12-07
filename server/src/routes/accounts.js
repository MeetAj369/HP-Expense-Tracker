import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Account from '../models/Account.js';
import Transaction from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';
import { roundMoney } from '../utils/financeHelpers.js';

const router = express.Router();
router.use(requireAuth);

const accountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required.').max(100),
  type: z.enum(['cash', 'bank', 'credit', 'debit', 'wallet', 'other']).default('bank'),
  openingBalance: z.coerce.number().default(0),
  creditLimit: z.coerce.number().min(0).optional(),
  currency: z.string().max(5).optional(),
  icon: z.string().max(50).optional(),
  color: z.string().max(20).optional(),
  isActive: z.boolean().optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.userId);
    const [accounts, counts] = await Promise.all([
      Account.find({ userId }).sort({ createdAt: 1 }).lean(),
      Transaction.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: '$accountId',
            txCount: { $sum: 1 },
            lastTxDate: { $max: '$transactionDate' },
          },
        },
      ]),
    ]);

    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c]));
    const items = accounts.map((acc) => ({
      ...acc,
      txCount: countMap[String(acc._id)]?.txCount || 0,
      lastTxDate: countMap[String(acc._id)]?.lastTxDate || null,
    }));

    const totalBalance = roundMoney(
      items.filter((a) => a.isActive).reduce((s, a) => s + (Number(a.currentBalance) || 0), 0)
    );

    return res.json({ status: 'success', data: { items, totalBalance } });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = accountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const balance = roundMoney(d.openingBalance);

    const acc = await Account.create({
      userId: req.userId,
      name: d.name,
      type: d.type,
      openingBalance: balance,
      currentBalance: balance,
      creditLimit: roundMoney(d.creditLimit || 0),
      currency: d.currency || req.user.currency || 'INR',
      icon: d.icon || 'wallet',
      color: d.color || '#059669',
      isActive: d.isActive ?? true,
    });

    return res.status(201).json({ status: 'success', message: 'Account created.', data: acc });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const acc = await Account.findOne({ _id: req.params.id, userId: req.userId });
    if (!acc) return res.status(404).json({ status: 'error', message: 'Account not found.' });

    const { name, type, color, icon, creditLimit, isActive, currentBalance } = req.body;
    if (name) acc.name = String(name).trim();
    if (type) acc.type = type;
    if (color) acc.color = color;
    if (icon) acc.icon = icon;
    if (creditLimit !== undefined) acc.creditLimit = roundMoney(creditLimit);
    if (isActive !== undefined) acc.isActive = Boolean(isActive);
    if (currentBalance !== undefined && !Number.isNaN(Number(currentBalance))) {
      acc.currentBalance = roundMoney(currentBalance);
    }

    await acc.save();
    return res.json({ status: 'success', message: 'Account updated.', data: acc });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const acc = await Account.findOne({ _id: req.params.id, userId: req.userId });
    if (!acc) return res.status(404).json({ status: 'error', message: 'Account not found.' });

    await acc.deleteOne();
    return res.json({ status: 'success', message: 'Account deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
