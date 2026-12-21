import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import Account from '../models/Account.js';
import Budget from '../models/Budget.js';
import Notification from '../models/Notification.js';
import PushSubscription from '../models/PushSubscription.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import SavingsGoal from '../models/SavingsGoal.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { roundMoney } from '../utils/financeHelpers.js';
import { createRandomFunNotification, ensureDailySmartNotifications } from '../utils/notificationEngine.js';
import { getPublicVapidKey, sendWebPushToUser } from '../utils/webPushService.js';

const router = express.Router();
router.use(requireAuth);

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY']).optional(),
  monthlyBudget: z.coerce.number().min(0).optional(),
  themePreference: z.enum(['system', 'light', 'dark']).optional(),
  profilePhoto: z
    .string()
    .max(1_000_000, 'Profile photo must be smaller than 1 MB.')
    .refine(
      (v) => v === '' || /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(v) || /^https:\/\//i.test(v),
      'Unsupported image format.'
    )
    .optional(),
  avatarPreset: z.enum(['emerald', 'sky', 'indigo', 'amber', 'rose', 'slate']).optional(),
  upiId: z
    .string()
    .trim()
    .max(100)
    .refine((v) => v === '' || /^[a-z0-9._-]{2,}@[a-z0-9.-]{2,}$/i.test(v), 'Enter a valid UPI ID (e.g. name@okaxis).')
    .optional(),
  dailyReminder: z
    .object({
      enabled: z.boolean(),
      time: z.string().max(10),
      timezone: z.string().max(64).optional(),
    })
    .optional(),
  notificationPrefs: z
    .object({
      funAlerts: z.boolean().optional(),
      soundEnabled: z.boolean().optional(),
    })
    .optional(),
});

router.patch('/profile', async (req, res, next) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'error', message: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ status: 'error', message: 'User not found.' });

    if (d.email && d.email.toLowerCase() !== user.email) {
      const taken = await User.exists({ email: d.email.toLowerCase(), _id: { $ne: req.userId } });
      if (taken) return res.status(409).json({ status: 'error', message: 'Email is already in use.' });
      user.email = d.email.toLowerCase();
    }
    if (d.name !== undefined) user.name = d.name;
    if (d.currency !== undefined) user.currency = d.currency;
    if (d.monthlyBudget !== undefined) {
      user.monthlyBudget = roundMoney(d.monthlyBudget);
      const now = new Date();
      if (user.monthlyBudget > 0) {
        await Budget.findOneAndUpdate(
          { userId: req.userId, categoryId: null, month: now.getMonth() + 1, year: now.getFullYear() },
          { $set: { amount: user.monthlyBudget } },
          { upsert: true }
        );
      } else {
        await Budget.deleteOne({ userId: req.userId, categoryId: null, month: now.getMonth() + 1, year: now.getFullYear() });
      }
    }
    if (d.themePreference !== undefined) user.themePreference = d.themePreference;
    if (d.profilePhoto !== undefined) user.profilePhoto = d.profilePhoto;
    if (d.avatarPreset !== undefined) user.avatarPreset = d.avatarPreset;
    if (d.upiId !== undefined) user.upiId = d.upiId;
    if (d.dailyReminder !== undefined) user.dailyReminder = d.dailyReminder;
    if (d.notificationPrefs !== undefined) {
      user.notificationPrefs = {
        funAlerts: d.notificationPrefs.funAlerts ?? user.notificationPrefs?.funAlerts ?? true,
        soundEnabled: d.notificationPrefs.soundEnabled ?? user.notificationPrefs?.soundEnabled ?? true,
      };
    }

    await user.save();
    return res.json({ status: 'success', message: 'Settings saved.', data: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.patch('/brand-logo', async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ status: 'error', message: 'User not found.' });

    const {
      appName,
      subtitle,
      logoMode,
      singleLogoUrl,
      lightLogoUrl,
      darkLogoUrl,
      autoInvertDark,
      autoInvertLight,
    } = req.body;

    if (appName !== undefined) user.brandSettings.appName = String(appName).slice(0, 60);
    if (subtitle !== undefined) user.brandSettings.subtitle = String(subtitle).slice(0, 100);
    if (['system', 'light', 'dark', 'single-auto'].includes(logoMode)) {
      user.brandSettings.logoMode = logoMode;
    }
    if (singleLogoUrl !== undefined) user.brandSettings.singleLogoUrl = String(singleLogoUrl);
    if (lightLogoUrl !== undefined) user.brandSettings.lightLogoUrl = String(lightLogoUrl);
    if (darkLogoUrl !== undefined) user.brandSettings.darkLogoUrl = String(darkLogoUrl);
    if (autoInvertDark !== undefined) user.brandSettings.autoInvertDark = Boolean(autoInvertDark);
    if (autoInvertLight !== undefined) user.brandSettings.autoInvertLight = Boolean(autoInvertLight);

    await user.save();
    return res.json({ status: 'success', message: 'Brand appearance updated.', data: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.patch('/password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ status: 'error', message: 'Provide current password and new password (6+ chars).' });
    }
    const user = await User.findById(req.userId);
    const ok = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!ok) return res.status(400).json({ status: 'error', message: 'Current password is incorrect.' });

    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await user.save();
    return res.json({ status: 'success', message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
});

router.get('/notifications', async (req, res, next) => {
  try {
    await ensureDailySmartNotifications(req.userId, req.user);
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(40).lean(),
      Notification.countDocuments({ userId: req.userId, isRead: false }),
    ]);
    return res.json({ status: 'success', data: items, unreadCount });
  } catch (err) {
    return next(err);
  }
});

router.patch('/notifications/read', async (req, res, next) => {
  try {
    const targetId = req.body?.id;
    if (targetId) {
      await Notification.findOneAndUpdate({ _id: targetId, userId: req.userId }, { $set: { isRead: true } });
    } else {
      await Notification.updateMany({ userId: req.userId, isRead: false }, { $set: { isRead: true } });
    }
    const unreadCount = await Notification.countDocuments({ userId: req.userId, isRead: false });
    return res.json({ status: 'success', message: 'Notifications updated.', unreadCount });
  } catch (err) {
    return next(err);
  }
});

router.get('/push/public-key', (req, res) => {
  const publicKey = getPublicVapidKey();
  return res.json({ status: 'success', data: { publicKey, supported: Boolean(publicKey) } });
});

router.get('/push/status', async (req, res, next) => {
  try {
    const subscribedCount = await PushSubscription.countDocuments({ userId: req.userId });
    return res.json({ status: 'success', data: { subscribedCount, supported: Boolean(getPublicVapidKey()) } });
  } catch (err) {
    return next(err);
  }
});

router.post('/push/subscribe', async (req, res, next) => {
  try {
    const sub = req.body?.subscription;
    const timezone = typeof req.body?.timezone === 'string' && req.body.timezone.trim() ? req.body.timezone.trim().slice(0, 64) : 'Asia/Kolkata';
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return res.status(400).json({ status: 'error', message: 'Invalid push subscription payload.' });
    }
    await PushSubscription.findOneAndUpdate(
      { endpoint: String(sub.endpoint) },
      {
        $set: {
          userId: req.userId,
          endpoint: String(sub.endpoint),
          keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) },
          timezone,
          userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
        },
      },
      { upsert: true, new: true }
    );
    await User.findByIdAndUpdate(req.userId, { $set: { 'dailyReminder.timezone': timezone } });
    const subscribedCount = await PushSubscription.countDocuments({ userId: req.userId });
    return res.status(201).json({ status: 'success', message: 'Background push enabled on this device.', data: { subscribedCount } });
  } catch (err) {
    return next(err);
  }
});

router.delete('/push/subscribe', async (req, res, next) => {
  try {
    const endpoint = req.body?.endpoint;
    if (endpoint) {
      await PushSubscription.deleteOne({ userId: req.userId, endpoint: String(endpoint) });
    } else {
      await PushSubscription.deleteMany({ userId: req.userId });
    }
    const subscribedCount = await PushSubscription.countDocuments({ userId: req.userId });
    return res.json({ status: 'success', message: 'Background push disabled.', data: { subscribedCount } });
  } catch (err) {
    return next(err);
  }
});

router.post('/notifications/test', async (req, res, next) => {
  try {
    const notif = await createRandomFunNotification(req.userId);
    const pushResult = await sendWebPushToUser(req.userId, {
      title: `${notif.emoji || '🔔'} ${notif.title}`,
      body: notif.message,
      url: notif.actionUrl || '/',
      tag: String(notif._id),
    });
    const unreadCount = await Notification.countDocuments({ userId: req.userId, isRead: false });
    return res.status(201).json({
      status: 'success',
      message: pushResult.sent > 0 ? `Alert & background push sent to ${pushResult.sent} device(s)!` : 'In-app alert sent!',
      data: notif,
      pushSentCount: pushResult.sent,
      unreadCount,
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/notifications/:id', async (req, res, next) => {
  try {
    await Notification.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    const unreadCount = await Notification.countDocuments({ userId: req.userId, isRead: false });
    return res.json({ status: 'success', message: 'Notification dismissed.', unreadCount });
  } catch (err) {
    return next(err);
  }
});

router.delete('/notifications', async (req, res, next) => {
  try {
    await Notification.deleteMany({ userId: req.userId });
    return res.json({ status: 'success', message: 'All notifications cleared.', unreadCount: 0 });
  } catch (err) {
    return next(err);
  }
});

router.delete('/reset-data', async (req, res, next) => {
  try {
    await Promise.all([
      Transaction.deleteMany({ userId: req.userId }),
      Budget.deleteMany({ userId: req.userId }),
      RecurringTransaction.deleteMany({ userId: req.userId }),
      SavingsGoal.deleteMany({ userId: req.userId }),
      Notification.deleteMany({ userId: req.userId }),
    ]);

    const accounts = await Account.find({ userId: req.userId });
    for (const acc of accounts) {
      acc.currentBalance = acc.openingBalance || 0;
      await acc.save();
    }

    await User.findByIdAndUpdate(req.userId, { monthlyBudget: 0 });
    return res.json({ status: 'success', message: 'All financial data reset cleanly.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
