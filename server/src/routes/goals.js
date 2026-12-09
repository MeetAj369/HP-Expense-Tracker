import express from 'express';
import { z } from 'zod';
import SavingsGoal from '../models/SavingsGoal.js';
import { requireAuth } from '../middleware/auth.js';
import { roundMoney } from '../utils/financeHelpers.js';
import { generateGoalNotification } from '../utils/notificationEngine.js';

const router = express.Router();
router.use(requireAuth);

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required.').max(200),
  targetAmount: z.coerce.number().positive('Target amount must be greater than zero.'),
  currentAmount: z.coerce.number().min(0).optional(),
  targetDate: z.string().nullable().optional(),
  icon: z.string().max(50).optional(),
  color: z.string().max(20).optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const items = await SavingsGoal.find({ userId: req.userId }).sort({ createdAt: -1 }).lean();
    const totalSaved = roundMoney(items.reduce((s, g) => s + (g.currentAmount || 0), 0));
    const totalTarget = roundMoney(items.reduce((s, g) => s + (g.targetAmount || 0), 0));
    return res.json({ status: 'success', data: { items, totalSaved, totalTarget } });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const goal = await SavingsGoal.create({
      userId: req.userId,
      name: d.name,
      targetAmount: roundMoney(d.targetAmount),
      currentAmount: roundMoney(d.currentAmount || 0),
      targetDate: d.targetDate ? new Date(`${d.targetDate}T00:00:00`) : null,
      icon: d.icon || 'piggy-bank',
      color: d.color || '#059669',
    });
    const notif = await generateGoalNotification({ userId: req.userId, goal, kind: 'created', user: req.user });
    return res.status(201).json({
      status: 'success',
      message: 'Savings goal created.',
      data: goal,
      notifications: notif ? [notif] : [],
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/contribute', async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (Number.isNaN(amount) || amount <= 0) {
      return res.status(400).json({ status: 'error', message: 'Contribution amount must be positive.' });
    }
    const goal = await SavingsGoal.findOne({ _id: req.params.id, userId: req.userId });
    if (!goal) return res.status(404).json({ status: 'error', message: 'Goal not found.' });

    goal.currentAmount = roundMoney(goal.currentAmount + amount);
    goal.contributions.push({ amount: roundMoney(amount), note: String(req.body.note || 'Savings deposit') });
    await goal.save();

    const notif = await generateGoalNotification({ userId: req.userId, goal, kind: 'contribute', user: req.user });

    return res.json({
      status: 'success',
      message: 'Contribution added.',
      data: goal,
      notifications: notif ? [notif] : [],
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const goal = await SavingsGoal.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!goal) return res.status(404).json({ status: 'error', message: 'Goal not found.' });
    return res.json({ status: 'success', message: 'Goal deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
