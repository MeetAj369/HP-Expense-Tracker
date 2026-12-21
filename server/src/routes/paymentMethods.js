import express from 'express';
import { z } from 'zod';
import PaymentMethod from '../models/PaymentMethod.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

const pmSchema = z.object({
  name: z.string().trim().min(1, 'Payment method name is required.').max(80),
  icon: z.string().max(50).optional(),
  aliases: z.array(z.string()).optional(),
});

const PRIORITY_ORDER = ['UPI', 'Credit Card UPI', 'Cash', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Net Banking', 'Mobile Wallet', 'Auto Debit', 'Cheque', 'Other'];

router.get('/', async (req, res, next) => {
  try {
    const items = await PaymentMethod.find({
      $or: [{ userId: null }, { userId: req.userId }],
    }).lean();
    items.sort((a, b) => {
      const ia = PRIORITY_ORDER.indexOf(a.name);
      const ib = PRIORITY_ORDER.indexOf(b.name);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.name.localeCompare(b.name);
    });
    return res.json({ status: 'success', data: items });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = pmSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const pm = await PaymentMethod.create({
      userId: req.userId,
      name: d.name,
      icon: d.icon || 'credit-card',
      isDefault: false,
      aliases: d.aliases || [d.name.toLowerCase()],
    });
    return res.status(201).json({ status: 'success', message: 'Payment method added.', data: pm });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const pm = await PaymentMethod.findOne({ _id: req.params.id, userId: req.userId, isDefault: false });
    if (!pm) {
      return res.status(404).json({ status: 'error', message: 'Custom payment method not found or protected.' });
    }
    await pm.deleteOne();
    return res.json({ status: 'success', message: 'Payment method deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
