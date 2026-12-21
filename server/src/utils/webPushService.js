import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import AppConfig from '../models/AppConfig.js';
import Notification from '../models/Notification.js';
import PushSubscription from '../models/PushSubscription.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import User from '../models/User.js';

let vapidKeys = null;
let schedulerStarted = false;

function getLocalClockParts(timezone = 'Asia/Kolkata', date = new Date()) {
  let tz = timezone;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
  } catch {
    tz = 'Asia/Kolkata';
  }
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour === '24' ? 0 : parts.hour);
  const minute = Number(parts.minute);
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
    tz,
  };
}

export async function initWebPush() {
  try {
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      vapidKeys = {
        publicKey: process.env.VAPID_PUBLIC_KEY.trim(),
        privateKey: process.env.VAPID_PRIVATE_KEY.trim(),
      };
    } else {
      const existing = await AppConfig.findOne({ key: 'vapid_keys' }).lean();
      if (existing?.value?.publicKey && existing?.value?.privateKey) {
        vapidKeys = existing.value;
      } else {
        const generated = generateVAPIDKeys();
        await AppConfig.create({ key: 'vapid_keys', value: generated });
        vapidKeys = generated;
      }
    }

    const subject = process.env.VAPID_SUBJECT || 'mailto:support@hp-expense-tracker.app';
    setVapidDetails(subject, vapidKeys.publicKey, vapidKeys.privateKey);
    console.log('[WebPush] VAPID keys ready for background notifications.');
    return true;
  } catch (err) {
    console.error('[WebPush] Initialization failed:', err.message);
    return false;
  }
}

export function getPublicVapidKey() {
  return vapidKeys?.publicKey || '';
}

export async function sendWebPushToUser(userId, payload) {
  if (!vapidKeys?.publicKey || !userId) return { sent: 0, failed: 0 };
  try {
    const subs = await PushSubscription.find({ userId }).lean();
    if (!subs.length) return { sent: 0, failed: 0 };

    const body = JSON.stringify({
      title: payload.title || 'HP Personal Expense Tracker',
      body: payload.body || payload.message || '',
      url: payload.url || payload.actionUrl || '/',
      tag: payload.tag || payload.dedupeKey || `hp-push-${Date.now()}`,
    });

    let sent = 0;
    let failed = 0;
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: sub.keys,
            },
            body,
            { TTL: 3600 }
          );
          sent += 1;
        } catch (err) {
          failed += 1;
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
          }
        }
      })
    );
    return { sent, failed };
  } catch {
    return { sent: 0, failed: 0 };
  }
}

async function runScheduledPushChecks() {
  if (!vapidKeys?.publicKey) return;
  try {
    // Only query users who actually have at least one subscribed push device
    const activeUserIds = await PushSubscription.distinct('userId');
    if (!activeUserIds.length) return;

    const users = await User.find({ _id: { $in: activeUserIds } })
      .select('name currency dailyReminder notificationPrefs')
      .lean();

    for (const u of users) {
      const firstSub = await PushSubscription.findOne({ userId: u._id }).sort({ updatedAt: -1 }).select('timezone').lean();
      const tz = u.dailyReminder?.timezone || firstSub?.timezone || 'Asia/Kolkata';
      const clock = getLocalClockParts(tz);

      // 1. Scheduled Daily Check-In Reminder
      if (u.dailyReminder?.enabled) {
        const [rh = 21, rm = 0] = String(u.dailyReminder.time || '21:00').split(':').map(Number);
        const targetMins = rh * 60 + rm;
        if (clock.minutesOfDay >= targetMins && clock.minutesOfDay <= targetMins + 180) {
          const dedupeKey = `daily_push_${clock.dateKey}`;
          const exists = await Notification.exists({ userId: u._id, dedupeKey });
          if (!exists) {
            const created = await Notification.create({
              userId: u._id,
              emoji: '🧘',
              type: 'reminder',
              category: 'reminder',
              title: 'Daily Check-In: Did Any Chai Slip By?',
              message: 'Quick 10-second log keeps your budget streak sharp even while you chill!',
              actionUrl: '/add',
              dedupeKey,
            });
            await sendWebPushToUser(u._id, {
              title: `${created.emoji} ${created.title}`,
              body: created.message,
              url: created.actionUrl,
              tag: dedupeKey,
            });
          }
        }
      }

      // 2. Morning Upcoming Bills Check (between 9:00 AM and 12:00 PM user local time)
      if (clock.hour >= 9 && clock.hour < 12) {
        const startToday = new Date();
        startToday.setHours(0, 0, 0, 0);
        const endToday = new Date();
        endToday.setHours(23, 59, 59, 999);
        const dueBills = await RecurringTransaction.find({
          userId: u._id,
          isActive: true,
          nextDate: { $gte: startToday, $lte: endToday },
        }).lean();

        for (const bill of dueBills) {
          const dedupeKey = `bill_push_${bill._id}_${clock.dateKey}`;
          const exists = await Notification.exists({ userId: u._id, dedupeKey });
          if (!exists) {
            const msg = `Due today: ₹${Math.round(Number(bill.amount) || 0).toLocaleString('en-IN')} — tap to record before late fees say hi!`;
            await Notification.create({
              userId: u._id,
              emoji: '📅',
              type: 'bill',
              category: 'bill',
              title: `Bill Due Today: ${bill.title}`,
              message: msg,
              actionUrl: '/fixed',
              dedupeKey,
            });
            await sendWebPushToUser(u._id, {
              title: `📅 Bill Due Today: ${bill.title}`,
              body: msg,
              url: '/fixed',
              tag: dedupeKey,
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('[WebPush Scheduler] tick error:', err.message);
  }
}

export function startWebPushScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  setTimeout(runScheduledPushChecks, 15_000);
  setInterval(runScheduledPushChecks, 60_000);
}
