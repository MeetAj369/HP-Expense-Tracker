import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Notification from '../models/Notification.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import Transaction from '../models/Transaction.js';
import { sendWebPushToUser } from './webPushService.js';

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'د.إ',
  SGD: 'S$',
  AUD: 'A$',
  CAD: 'C$',
  JPY: '¥',
};

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function fmtINR(amount, currency = 'INR') {
  const sym = CURRENCY_SYMBOLS[currency] || '₹';
  return `${sym}${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const TEST_FUN_QUIPS = [
  {
    emoji: '☕',
    type: 'fun',
    category: 'roast',
    title: 'Coffee Loyalty Detective',
    message: 'Plot twist: tracking your ₹150 lattes saves more wealth than skipping avocados ever could.',
    actionUrl: '/history',
  },
  {
    emoji: '🚀',
    type: 'celebration',
    category: 'celebration',
    title: 'Main Character Finance Energy',
    message: 'Look at you checking alerts & keeping every rupee accounted for. Future You says thanks!',
    actionUrl: '/',
  },
  {
    emoji: '🍕',
    type: 'fun',
    category: 'roast',
    title: 'Swiggy vs Kitchen Stove',
    message: 'Your kitchen stove called—it says it misses you. Want to log tonight’s treat anyway?',
    actionUrl: '/add',
  },
  {
    emoji: '🦉',
    type: 'warning',
    category: 'insight',
    title: 'Midnight Checkout Patrol',
    message: 'Reminder: shopping carts after 11 PM carry 94% regret rate. Put the phone down unless it’s chai!',
    actionUrl: '/budgets',
  },
  {
    emoji: '🪙',
    type: 'celebration',
    category: 'goal',
    title: 'Piggy Bank High-Five!',
    message: 'Small daily savings compound faster than unread group-chat memes. Check your goals!',
    actionUrl: '/goals',
  },
  {
    emoji: '🤝',
    type: 'bill',
    category: 'bill',
    title: 'Split-Bill Ninja Tip',
    message: 'Friends "forgetting" dinner splits? Tag them in History and let the app remember politely.',
    actionUrl: '/history',
  },
];

async function createUniqueNotification(userId, payload) {
  if (payload.dedupeKey) {
    const exists = await Notification.exists({ userId, dedupeKey: payload.dedupeKey });
    if (exists) return null;
  }
  const created = await Notification.create({ userId, ...payload });
  // Deliver encrypted background Web Push asynchronously to closed PWAs/phones (non-blocking)
  sendWebPushToUser(userId, {
    title: `${created.emoji || '🔔'} ${created.title}`,
    body: created.message || '',
    url: created.actionUrl || '/',
    tag: created.dedupeKey || String(created._id),
  }).catch(() => {});
  return created;
}

/**
 * Generates contextual, creative & funny notifications immediately upon saving a transaction.
 * Designed to run fast via Promise.all alongside population.
 */
export async function generateTransactionNotifications({ userId, user, tx }) {
  const currency = user?.currency || 'INR';
  const funEnabled = user?.notificationPrefs?.funAlerts !== false;
  const amt = Number(tx.amount) || 0;
  const amtText = fmtINR(amt, currency);
  const created = [];

  try {
    const objUserId = new mongoose.Types.ObjectId(userId);
    const d = new Date(tx.transactionDate || Date.now());
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);

    const [txCount, catDoc, overallBudget, catBudget, overallAgg, catAgg] = await Promise.all([
      Transaction.countDocuments({ userId }),
      tx.categoryId ? Category.findById(tx.categoryId).select('name').lean() : Promise.resolve(null),
      tx.type === 'expense' ? Budget.findOne({ userId, categoryId: null, month, year }).lean() : Promise.resolve(null),
      tx.type === 'expense' && tx.categoryId
        ? Budget.findOne({ userId, categoryId: tx.categoryId, month, year }).populate('categoryId', 'name').lean()
        : Promise.resolve(null),
      tx.type === 'expense'
        ? Transaction.aggregate([
            { $match: { userId: objUserId, type: 'expense', transactionDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ])
        : Promise.resolve([]),
      tx.type === 'expense' && tx.categoryId
        ? Transaction.aggregate([
            {
              $match: {
                userId: objUserId,
                type: 'expense',
                categoryId: new mongoose.Types.ObjectId(tx.categoryId),
                transactionDate: { $gte: start, $lte: end },
              },
            },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ])
        : Promise.resolve([]),
    ]);

    const categoryName = catDoc?.name || '';
    const titleLower = `${tx.title || ''} ${tx.merchant || ''} ${categoryName}`.toLowerCase();

    const pendingCreates = [];

    // 1. Fun, contextual entry personality
    if (funEnabled) {
      const hour = new Date().getHours();
      if (tx.type === 'income') {
        pendingCreates.push({
          emoji: pick(['🎉', '🤑', '💰']),
          type: 'celebration',
          category: 'celebration',
          title: pick(['Ka-Ching! Payday Vibes!', 'Money Landed Safely!', 'Wallet Levelled Up!']),
          message: pick([
            `+${amtText} from ${tx.title}! Quick—stash a slice into Savings Goals before Weekend You notices.`,
            `Sweet! ${amtText} credited (${tx.title}). Your bank balance just smiled back at you.`,
            `${amtText} added! Remember: treating yourself counts, just let the budget keep the steering wheel.`,
          ]),
          actionUrl: '/goals',
        });
      } else if (tx.type === 'transfer') {
        pendingCreates.push({
          emoji: '🔄',
          type: 'info',
          category: 'insight',
          title: 'Smooth Wallet Shuffle',
          message: `Moved ${amtText} cleanly between accounts—net worth untouched, organization +100!`,
          actionUrl: '/accounts',
        });
      } else if (tx.splits?.length > 0) {
        pendingCreates.push({
          emoji: '🤝',
          type: 'bill',
          category: 'bill',
          title: 'Split-Bill Radar Locked In',
          message: `Logged ${amtText} (${tx.title}) split with ${tx.splits.length} friend(s). Nobody escapes settling UPI now!`,
          actionUrl: '/history',
        });
      } else if (/(coffee|cafe|latte|starbucks|chai|tea)/.test(titleLower)) {
        pendingCreates.push({
          emoji: '☕',
          type: 'fun',
          category: 'roast',
          title: pick(['Barista Bestie Alert!', 'Caffeine Fuel Logged']),
          message: pick([
            `${amtText} for ${tx.title}? Pretty sure your cafe is putting your photo on the Employee Wall soon.`,
            `${amtText} on caffeine! Productivity +20%, wallet lightly roasted.`,
          ]),
          actionUrl: '/history',
        });
      } else if (/(swiggy|zomato|pizza|burger|biryani|dinner|lunch|food|restaurant)/.test(titleLower)) {
        pendingCreates.push({
          emoji: pick(['🍔', '🍕', '🍜']),
          type: 'fun',
          category: 'roast',
          title: pick(['Tasty Decision Tracked!', 'Foodie Mode Activated']),
          message: pick([
            `${amtText} on ${tx.title}! Hey, happiness has calories—and now it also has clean accounting.`,
            `${amtText} logged for food. Your kitchen stove is glaring softly from the corner!`,
          ]),
          actionUrl: '/history',
        });
      } else if (hour >= 23 || hour < 5) {
        pendingCreates.push({
          emoji: '🦉',
          type: 'fun',
          category: 'roast',
          title: 'Night-Owl Spending Patrol!',
          message: `${amtText} spent past bedtime (${tx.title})! Late-night receipts still count—glad you logged it.`,
          actionUrl: '/history',
        });
      } else if (amt >= 4000) {
        pendingCreates.push({
          emoji: '💳',
          type: 'warning',
          category: 'roast',
          title: 'Big Move Detected!',
          message: `${amtText} dropped on ${tx.title}! Take a sip of water—tracking big spends puts you in control.`,
          actionUrl: '/stats',
        });
      } else if (amt <= 50) {
        pendingCreates.push({
          emoji: '🪙',
          type: 'fun',
          category: 'insight',
          title: 'Micro-Tracker Pro',
          message: `Even tracking a tiny ${amtText} (${tx.title}) builds millionaire habits. Respect!`,
          actionUrl: '/',
        });
      }
    }

    // 2. Ledger Streak Milestone
    if ([1, 5, 10, 25, 50, 100, 150, 200].includes(txCount)) {
      pendingCreates.push({
        emoji: '🔥',
        type: 'celebration',
        category: 'celebration',
        title: `${txCount}-Transaction Milestone!`,
        message:
          txCount === 1
            ? `First ledger entry logged (${tx.title})! Welcome to zero-guesswork money tracking.`
            : `Boom! ${txCount} money moves recorded seamlessly. Your financial radar is locked in!`,
        actionUrl: '/analytics',
        dedupeKey: `streak_${txCount}`,
      });
    }

    // 3. Budget Watchdogs (Category + Overall Monthly Budget)
    if (tx.type === 'expense') {
      const checkBudget = (limitAmount, spentAmount, label, scopeKey, threshold = 80) => {
        const limit = Number(limitAmount) || 0;
        const spent = Number(spentAmount) || 0;
        if (limit <= 0) return;
        const pct = Math.round((spent / limit) * 100);
        const tier = pct >= 100 ? 100 : pct >= 90 ? 90 : pct >= threshold ? 80 : 0;
        if (!tier) return;

        const remaining = Math.max(0, limit - spent);
        const emoji = tier >= 100 ? '🚨' : tier >= 90 ? '🔥' : '⚠️';
        const title =
          tier >= 100
            ? `${label} Budget Breached (${pct}%)!`
            : tier >= 90
              ? `Danger Zone: ${label} at ${pct}%!`
              : `Heads Up: ${label} at ${pct}%`;
        const message =
          tier >= 100
            ? `${fmtINR(spent, currency)} spent out of ${fmtINR(limit, currency)}. Time for emergency home-cooked noodles mode!`
            : `Only ${fmtINR(remaining, currency)} left in your ${label} budget (${fmtINR(spent, currency)} / ${fmtINR(limit, currency)}). Easy on the checkout button!`;

        pendingCreates.push({
          emoji,
          type: tier >= 100 ? 'danger' : 'warning',
          category: 'budget',
          title,
          message,
          actionUrl: '/budgets',
          dedupeKey: `budget_${year}_${month}_${scopeKey}_${tier}`,
        });
      };

      if (catBudget) {
        const catSpent = catAgg[0]?.total || 0;
        checkBudget(
          catBudget.amount,
          catSpent,
          catBudget.categoryId?.name || categoryName || 'Category',
          `cat_${catBudget.categoryId?._id || tx.categoryId}`,
          catBudget.alertThreshold || 80
        );
      }

      const monthlyLimit = overallBudget?.amount || user?.monthlyBudget || 0;
      if (monthlyLimit > 0) {
        const totalMonthSpent = overallAgg[0]?.total || 0;
        checkBudget(
          monthlyLimit,
          totalMonthSpent,
          'Monthly Overall',
          'overall',
          overallBudget?.alertThreshold || 80
        );
      }
    }

    for (const item of pendingCreates) {
      const saved = await createUniqueNotification(userId, item);
      if (saved) created.push(saved.toObject ? saved.toObject() : saved);
    }
  } catch {
    // never fail the main transaction write
  }

  return created;
}

/**
 * Generates celebration / milestone notifications for Savings Goals.
 */
export async function generateGoalNotification({ userId, goal, kind = 'contribute', user }) {
  const currency = user?.currency || 'INR';
  try {
    if (kind === 'created') {
      return await Notification.create({
        userId,
        emoji: '🎯',
        type: 'celebration',
        category: 'goal',
        title: `New Goal Locked: ${goal.name}!`,
        message: `Target set at ${fmtINR(goal.targetAmount, currency)}. Every small deposit brings it closer!`,
        actionUrl: '/goals',
      });
    }

    const pct = goal.targetAmount > 0 ? Math.round((goal.currentAmount / goal.targetAmount) * 100) : 0;
    if (pct >= 100) {
      return await Notification.create({
        emoji: '🏆',
        type: 'celebration',
        category: 'goal',
        title: `GOAL CRUSHED: ${goal.name}!`,
        message: `Unstoppable! You hit 100% (${fmtINR(goal.targetAmount, currency)}). Treat yourself—within budget!`,
        actionUrl: '/goals',
      });
    }
    if (pct >= 75 || pct >= 50 || pct >= 25) {
      const milestone = pct >= 75 ? 75 : pct >= 50 ? 50 : 25;
      const emoji = milestone === 75 ? '🚀' : milestone === 50 ? '⛰️' : '🌱';
      const created = await createUniqueNotification(userId, {
        emoji,
        type: 'success',
        category: 'goal',
        title: `${milestone}% Reached on ${goal.name}!`,
        message: `You're at ${fmtINR(goal.currentAmount, currency)} of ${fmtINR(goal.targetAmount, currency)} (${pct}%). Keep that momentum rolling!`,
        actionUrl: '/goals',
        dedupeKey: `goal_${goal._id}_${milestone}`,
      });
      if (created) return created;
    }

    return await Notification.create({
      userId,
      emoji: '💰',
      type: 'success',
      category: 'goal',
      title: `Goal Boost: ${goal.name}`,
      message: `Added to your stash—now ${pct}% of the way there (${fmtINR(goal.currentAmount, currency)} saved)!`,
      actionUrl: '/goals',
    });
  } catch {
    return null;
  }
}

/**
 * Generates deduped daily smart alerts when the user checks notifications:
 * upcoming due bills (today/tomorrow), pending friend splits nudge, and daily reminder humor.
 */
export async function ensureDailySmartNotifications(userId, user) {
  const now = new Date();
  const dayStr = todayKey(now);
  const currency = user?.currency || 'INR';

  try {
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const endTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59, 999);

    const [dueBills, todayExpenses, unpaidSplits] = await Promise.all([
      RecurringTransaction.find({
        userId,
        isActive: true,
        type: 'expense',
        nextDate: { $lte: endTomorrow },
      })
        .limit(3)
        .lean(),
      Transaction.countDocuments({
        userId,
        type: 'expense',
        transactionDate: { $gte: startToday, $lte: endToday },
      }),
      Transaction.find({ userId, 'splits.0': { $exists: true } })
        .select('title splits')
        .lean(),
    ]);

    for (const bill of dueBills) {
      const isToday = new Date(bill.nextDate) <= endToday;
      await createUniqueNotification(userId, {
        emoji: isToday ? '📅' : '⏰',
        type: 'bill',
        category: 'bill',
        title: isToday ? `Bill Knock-Knock: ${bill.title}` : `Heads Up Tomorrow: ${bill.title}`,
        message: isToday
          ? `${fmtINR(bill.amount, currency)} is due today! Tap to record it cleanly before late fees wave hello.`
          : `Upcoming ${bill.title} (${fmtINR(bill.amount, currency)}) drops tomorrow—keep wallet ready!`,
        actionUrl: `/add?recurring=${bill._id}&date=${new Date(bill.nextDate).toISOString().slice(0, 10)}`,
        dedupeKey: `bill_${dayStr}_${bill._id}`,
      });
    }

    // Gentle split reminder if unsettled balance > 0
    let owedTotal = 0;
    let owedCount = 0;
    for (const tx of unpaidSplits) {
      for (const s of tx.splits || []) {
        if (!s.isPaid) {
          owedTotal += Number(s.amount) || 0;
          owedCount += 1;
        }
      }
    }
    if (owedTotal > 0) {
      await createUniqueNotification(userId, {
        emoji: '👀',
        type: 'fun',
        category: 'bill',
        title: `Friendly Split Nudge (${fmtINR(owedTotal, currency)})`,
        message: `${owedCount} friend IOU(s) still waiting to settle up. Time to send a polite meme + your UPI QR!`,
        actionUrl: '/history',
        dedupeKey: `splits_${dayStr}`,
      });
    }

    // Daily reminder check (when evening or past scheduled time with 0 logged today)
    if (user?.dailyReminder?.enabled && todayExpenses === 0) {
      const [rh = 21, rm = 0] = String(user.dailyReminder.time || '21:00').split(':').map(Number);
      const isPast = now.getHours() > rh || (now.getHours() === rh && now.getMinutes() >= rm);
      if (isPast) {
        await createUniqueNotification(userId, {
          emoji: '🧘',
          type: 'reminder',
          category: 'reminder',
          title: 'Zero-Spend Zen Day... or Forgot Chai? ☕',
          message: '₹0 expenses logged today! Either your wallet achieved inner peace or you have a quick receipt to log.',
          actionUrl: '/add',
          dedupeKey: `daily_rem_${dayStr}`,
        });
      }
    }
  } catch {
    // non-critical background enrichment
  }
}

export async function createRandomFunNotification(userId) {
  const sample = pick(TEST_FUN_QUIPS);
  return Notification.create({
    userId,
    ...sample,
  });
}
