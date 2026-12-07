import express from 'express';
import { z } from 'zod';
import Category from '../models/Category.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required.').max(80),
  type: z.enum(['expense', 'income', 'both']).default('expense'),
  icon: z.string().max(50).optional(),
  color: z.string().max(20).optional(),
  keywords: z.array(z.string()).optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const items = await Category.find({
      $or: [{ userId: null }, { userId: req.userId }],
    })
      .sort({ isDefault: -1, name: 1 })
      .lean();
    return res.json({ status: 'success', data: items });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const cat = await Category.create({
      userId: req.userId,
      name: d.name,
      type: d.type,
      icon: d.icon || 'tag',
      color: d.color || '#059669',
      isDefault: false,
      keywords: d.keywords || [d.name.toLowerCase()],
    });
    return res.status(201).json({ status: 'success', message: 'Category created.', data: cat });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const cat = await Category.findOne({ _id: req.params.id, userId: req.userId, isDefault: false });
    if (!cat) {
      return res.status(404).json({ status: 'error', message: 'Custom category not found or protected.' });
    }
    await cat.deleteOne();
    return res.json({ status: 'success', message: 'Category deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
