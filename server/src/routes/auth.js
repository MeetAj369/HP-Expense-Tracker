import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { createStarterAccountsForUser, ensureSystemDefaults } from '../seed/seedData.js';
import { getDbStatus } from '../config/db.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(100),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY']).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(1, 'Password is required.'),
});

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }

    const { name, email, password, currency = 'INR' } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ status: 'error', message: 'An account with this email already exists.' });
    }

    await ensureSystemDefaults();
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      currency,
      monthlyBudget: 25000,
    });

    await createStarterAccountsForUser(user._id, currency);
    await Notification.create({
      userId: user._id,
      title: 'Welcome to HP Personal Expense Tracker',
      message: 'Start by logging your first transaction or customizing your monthly budget in Settings.',
      type: 'info',
      actionUrl: '/settings',
    });

    const token = signToken(user._id);
    return res.status(201).json({
      status: 'success',
      message: 'Account created successfully.',
      data: { token, user: user.toSafeJSON() },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }

    const { email, password } = parsed.data;
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ status: 'error', message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ status: 'error', message: 'Invalid email or password.' });
    }

    const token = signToken(user._id);
    return res.json({
      status: 'success',
      message: 'Logged in successfully.',
      data: { token, user: user.toSafeJSON() },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/demo', async (req, res, next) => {
  try {
    const demoUser = await User.findOne({ email: 'hp@demo.com' });
    if (!demoUser) {
      return res.status(404).json({ status: 'error', message: 'Demo workspace is unavailable.' });
    }
    const token = signToken(demoUser._id);
    return res.json({
      status: 'success',
      message: 'Signed in to Demo Workspace.',
      data: { token, user: demoUser.toSafeJSON() },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const unreadNotifications = await Notification.countDocuments({ userId: req.userId, isRead: false });
    return res.json({
      status: 'success',
      data: {
        user: req.user.toSafeJSON(),
        unreadNotifications,
        db: getDbStatus(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
