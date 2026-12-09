import express from 'express';
import mongoose from 'mongoose';
import Account from '../models/Account.js';
import Budget from '../models/Budget.js';
import Notification from '../models/Notification.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import SavingsGoal from '../models/SavingsGoal.js';
import Transaction from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';
import { computeFinancialPulse, normalizeToMonthly, roundMoney } from '../utils/financeHelpers.js';

const router = express.Router();
router.use(requireAuth);

function resolveRange(range, dateFromParam, dateToParam) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  let from;
  let to;
  switch (range) {
    case 'last_month':
      from = new Date(y, m - 1, 1, 0, 0, 0, 0);
      to = new Date(y, m, 0, 23, 59, 59, 999);
      break;
    case 'last_3_months':
      from = new Date(y, m - 2, 1, 0, 0, 0, 0);
      to = new Date(y, m + 1, 0, 23, 59, 59, 999);
      break;
    case 'this_year':
      from = new Date(y, 0, 1, 0, 0, 0, 0);
      to = new Date(y, 11, 31, 23, 59, 59, 999);
      break;
    case 'custom':
      if (dateFromParam && dateToParam) {
        from = new Date(`${dateFromParam}T00:00:00`);
        to = new Date(`${dateToParam}T23:59:59.999`);
        break;
      }
      from = new Date(y, m, 1, 0, 0, 0, 0);
      to = new Date(y, m + 1, 0, 23, 59, 59, 999);
      break;
    case 'this_month':
    default:
      from = new Date(y, m, 1, 0, 0, 0, 0);
      to = new Date(y, m + 1, 0, 23, 59, 59, 999);
      range = 'this_month';
      break;
  }

  const durationMs = Math.max(86400000, to.getTime() - from.getTime() + 1);
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - durationMs + 1);
  return { range, from, to, prevFrom, prevTo };
}

router.get('/summary', async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.userId);
    const { range, from, to, prevFrom, prevTo } = resolveRange(
      req.query.range || 'this_month',
      req.query.dateFrom,
      req.query.dateTo
    );

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const curMonth = now.getMonth() + 1;
    const curYear = now.getFullYear();
    const startOfCurMonth = new Date(curYear, now.getMonth(), 1, 0, 0, 0, 0);
    const endOfCurMonth = new Date(curYear, now.getMonth() + 1, 0, 23, 59, 59, 999);

    const [
      periodAgg,
      prevAgg,
      todayAgg,
      curMonthExpenseAgg,
      accounts,
      recentTransactions,
      categoryBreakdown,
      monthlyRaw,
      dailyRaw,
      paymentRaw,
      budgets,
      recurringItems,
      goals,
      splitTxs,
      unreadCount,
      recordedThisMonthTxs,
      catSpendThisMonth,
    ] = await Promise.all([
      Transaction.aggregate([
        { $match: { userId, type: { $in: ['income', 'expense'] }, transactionDate: { $gte: from, $lte: to } } },
        { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: { $in: ['income', 'expense'] }, transactionDate: { $gte: prevFrom, $lte: prevTo } } },
        { $group: { _id: '$type', total: { $sum: '$amount' } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: startOfToday, $lte: endOfToday } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: startOfCurMonth, $lte: endOfCurMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Account.find({ userId, isActive: true }).sort({ createdAt: 1 }).lean(),
      Transaction.find({ userId })
        .sort({ transactionDate: -1, createdAt: -1 })
        .limit(8)
        .populate('categoryId', 'name icon color')
        .populate('accountId', 'name color icon')
        .populate('toAccountId', 'name')
        .populate('paymentMethodId', 'name icon')
        .lean(),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: from, $lte: to }, categoryId: { $ne: null } } },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: 6 },
        { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
        { $unwind: '$cat' },
        { $project: { _id: 1, name: '$cat.name', icon: '$cat.icon', color: '$cat.color', total: 1, count: 1 } },
      ]),
      Transaction.aggregate([
        {
          $match: {
            userId,
            type: { $in: ['income', 'expense'] },
            transactionDate: { $gte: new Date(curYear, now.getMonth() - 5, 1, 0, 0, 0, 0) },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$transactionDate' },
              month: { $month: '$transactionDate' },
              type: '$type',
            },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      Transaction.aggregate([
        {
          $match: {
            userId,
            type: 'expense',
            transactionDate: { $gte: startOfCurMonth, $lte: endOfCurMonth },
          },
        },
        {
          $group: {
            _id: { $dayOfMonth: '$transactionDate' },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Transaction.aggregate([
        {
          $match: {
            userId,
            type: 'expense',
            transactionDate: { $gte: from, $lte: to },
            paymentMethodId: { $ne: null },
          },
        },
        { $group: { _id: '$paymentMethodId', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'paymentmethods', localField: '_id', foreignField: '_id', as: 'pm' } },
        { $unwind: '$pm' },
        { $project: { _id: 1, name: '$pm.name', icon: '$pm.icon', total: 1, count: 1 } },
      ]),
      Budget.find({ userId, month: curMonth, year: curYear }).populate('categoryId', 'name icon color').lean(),
      RecurringTransaction.find({ userId, isActive: true })
        .populate('categoryId', 'name icon color')
        .populate('paymentMethodId', 'name')
        .lean(),
      SavingsGoal.find({ userId }).sort({ createdAt: -1 }).limit(4).lean(),
      Transaction.find({ userId, 'splits.0': { $exists: true } })
        .select('title transactionDate splits')
        .lean(),
      Notification.countDocuments({ userId, isRead: false }),
      Transaction.find({
        userId,
        recurringId: { $ne: null },
        transactionDate: { $gte: startOfCurMonth, $lte: endOfCurMonth },
      })
        .select('recurringId')
        .lean(),
      Transaction.aggregate([
        {
          $match: {
            userId,
            type: 'expense',
            transactionDate: { $gte: startOfCurMonth, $lte: endOfCurMonth },
          },
        },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
      ]),
    ]);

    const periodMap = Object.fromEntries(periodAgg.map((r) => [r._id, r]));
    const prevMap = Object.fromEntries(prevAgg.map((r) => [r._id, r.total]));
    const totalIncome = roundMoney(periodMap.income?.total || 0);
    const totalExpense = roundMoney(periodMap.expense?.total || 0);
    const netCashflow = roundMoney(totalIncome - totalExpense);
    const todaySpend = roundMoney(todayAgg[0]?.total || 0);
    const curMonthSpend = roundMoney(curMonthExpenseAgg[0]?.total || 0);

    const incomeChangePct =
      prevMap.income > 0 ? Number((((totalIncome - prevMap.income) / prevMap.income) * 100).toFixed(1)) : null;
    const expenseChangePct =
      prevMap.expense > 0 ? Number((((totalExpense - prevMap.expense) / prevMap.expense) * 100).toFixed(1)) : null;

    const totalAccountBalance = roundMoney(accounts.reduce((acc, a) => acc + (Number(a.currentBalance) || 0), 0));

    // Fixed monthly commitment (expenses only)
    const fixedExpenses = recurringItems.filter((r) => r.type === 'expense');
    const fixedMonthlyCommitment = roundMoney(
      fixedExpenses.reduce((sum, item) => sum + normalizeToMonthly(item.amount, item.frequency), 0)
    );

    // Upcoming payments within next 30 days
    const in30Days = new Date(startOfToday);
    in30Days.setDate(in30Days.getDate() + 30);
    in30Days.setHours(23, 59, 59, 999);

    const recordedThisMonthIds = new Set(recordedThisMonthTxs.map((t) => String(t.recurringId)));

    const upcomingPayments = fixedExpenses
      .filter((r) => new Date(r.nextDate) <= in30Days || recordedThisMonthIds.has(String(r._id)))
      .sort((a, b) => new Date(a.nextDate) - new Date(b.nextDate))
      .slice(0, 5)
      .map((r) => ({
        ...r,
        isRecordedThisCycle: recordedThisMonthIds.has(String(r._id)),
      }));

    // Budgets with current-month spending per category
    const catSpendMap = Object.fromEntries(catSpendThisMonth.map((c) => [String(c._id), roundMoney(c.total)]));

    const overallBudgetDoc = budgets.find((b) => !b.categoryId);
    const monthlyBudget = roundMoney(overallBudgetDoc?.amount || req.user.monthlyBudget || 0);
    const budgetLeft = monthlyBudget > 0 ? roundMoney(monthlyBudget - curMonthSpend) : 0;
    const budgetPct = monthlyBudget > 0 ? Number(Math.min(999, (curMonthSpend / monthlyBudget) * 100).toFixed(1)) : 0;

    const categoryBudgets = budgets
      .filter((b) => b.categoryId)
      .map((b) => {
        const spent = catSpendMap[String(b.categoryId._id)] || 0;
        const pct = b.amount > 0 ? Number(((spent / b.amount) * 100).toFixed(1)) : 0;
        return {
          _id: b._id,
          category: b.categoryId,
          limit: roundMoney(b.amount),
          spent,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct);

    // 6-month chart fill
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyMap = {};
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(curYear, now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      monthlyMap[key] = { label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`, income: 0, expense: 0 };
    }
    for (const row of monthlyRaw) {
      const key = `${row._id.year}-${row._id.month}`;
      if (monthlyMap[key]) {
        monthlyMap[key][row._id.type] = roundMoney(row.total);
      }
    }

    // Daily trend 1..daysInMonth
    const daysInMonth = new Date(curYear, now.getMonth() + 1, 0).getDate();
    const dailyMap = Object.fromEntries(dailyRaw.map((d) => [d._id, roundMoney(d.total)]));
    const dailyTrend = Array.from({ length: daysInMonth }, (_, idx) => ({
      day: idx + 1,
      amount: dailyMap[idx + 1] || 0,
    }));

    // Splits owed to user
    let pendingSplitsTotal = 0;
    const pendingSplits = [];
    for (const tx of splitTxs) {
      for (const s of tx.splits || []) {
        if (!s.isPaid) {
          pendingSplitsTotal += s.amount;
          pendingSplits.push({
            transactionId: tx._id,
            title: tx.title,
            date: tx.transactionDate,
            splitId: s._id,
            personName: s.personName,
            amount: s.amount,
          });
        }
      }
    }

    const totalGoalSaved = goals.reduce((s, g) => s + (g.currentAmount || 0), 0);
    const totalGoalTarget = goals.reduce((s, g) => s + (g.targetAmount || 0), 0);

    const healthPulse = computeFinancialPulse({
      totalIncome,
      totalExpense,
      monthlyBudget,
      fixedMonthly: fixedMonthlyCommitment,
      totalGoalSaved,
      totalGoalTarget,
      totalAccountBalance,
      dayOfMonth: now.getDate(),
      daysInMonth,
    });

    // Smart Money Insights
    const smartInsights = [];
    if (monthlyBudget > 0) {
      if (budgetLeft >= 0) {
        smartInsights.push({
          type: 'success',
          title: `Safe-to-Spend: ₹${Math.round(healthPulse.safeToSpendDaily).toLocaleString('en-IN')}/day`,
          detail: `You have ${healthPulse.remainingDays} days left this month and ₹${Math.round(budgetLeft).toLocaleString('en-IN')} remaining in your budget.`,
        });
      } else {
        smartInsights.push({
          type: 'danger',
          title: `Budget Exceeded by ₹${Math.abs(Math.round(budgetLeft)).toLocaleString('en-IN')}`,
          detail: `Your current month spending passed your ₹${monthlyBudget.toLocaleString('en-IN')} cap.`,
        });
      }
    }
    if (categoryBreakdown[0]) {
      const share = totalExpense > 0 ? Math.round((categoryBreakdown[0].total / totalExpense) * 100) : 0;
      smartInsights.push({
        type: 'info',
        title: `Top Spend: ${categoryBreakdown[0].name} (${share}%)`,
        detail: `${categoryBreakdown[0].count} transactions totaling ₹${Math.round(categoryBreakdown[0].total).toLocaleString('en-IN')} in this period.`,
      });
    }
    if (pendingSplitsTotal > 0) {
      smartInsights.push({
        type: 'warning',
        title: `₹${Math.round(pendingSplitsTotal).toLocaleString('en-IN')} Owed From Bill Splits`,
        detail: `${pendingSplits.length} friend share(s) pending settlement in History.`,
      });
    }

    return res.json({
      status: 'success',
      data: {
        range,
        dateFrom: from,
        dateTo: to,
        totalIncome,
        totalExpense,
        netCashflow,
        totalAccountBalance,
        todaySpend,
        curMonthSpend,
        monthlyBudget,
        budgetLeft,
        budgetPct,
        fixedMonthlyCommitment,
        incomeChangePct,
        expenseChangePct,
        healthPulse,
        upcomingPayments,
        recentTransactions,
        categoryBreakdown,
        monthlyChart: Object.values(monthlyMap),
        dailyTrend,
        paymentMethodBreakdown: paymentRaw,
        categoryBudgets,
        goals,
        accounts,
        pendingSplitsTotal: roundMoney(pendingSplitsTotal),
        pendingSplits,
        smartInsights,
        unreadNotifications: unreadCount,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
