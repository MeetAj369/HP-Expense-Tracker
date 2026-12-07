import express from 'express';
import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Transaction from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';
import { roundMoney } from '../utils/financeHelpers.js';

const router = express.Router();
router.use(requireAuth);

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Monthly focused stats view (supports < Month Year > switcher like reference app + Payment Methods + Daily Bars)
router.get('/stats', async (req, res, next) => {
  try {
    const now = new Date();
    const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getFullYear()));
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getMonth() + 1));
    const userId = new mongoose.Types.ObjectId(req.userId);

    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    const daysInMonth = new Date(year, month, 0).getDate();

    const [totalsAgg, catAgg, pmAgg, dailyAgg, overallBudgetDoc] = await Promise.all([
      Transaction.aggregate([
        { $match: { userId, type: { $in: ['income', 'expense'] }, transactionDate: { $gte: start, $lte: end } } },
        { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: start, $lte: end }, categoryId: { $ne: null } } },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
        { $unwind: '$cat' },
        { $project: { _id: 1, name: '$cat.name', icon: '$cat.icon', color: '$cat.color', total: 1, count: 1 } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: start, $lte: end }, paymentMethodId: { $ne: null } } },
        { $group: { _id: '$paymentMethodId', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $lookup: { from: 'paymentmethods', localField: '_id', foreignField: '_id', as: 'pm' } },
        { $unwind: '$pm' },
        { $project: { _id: 1, name: '$pm.name', icon: '$pm.icon', total: 1, count: 1 } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: start, $lte: end } } },
        { $group: { _id: { $dayOfMonth: '$transactionDate' }, total: { $sum: '$amount' } } },
        { $sort: { _id: 1 } },
      ]),
      Budget.findOne({ userId, categoryId: null, month, year }).lean(),
    ]);

    const tMap = Object.fromEntries(totalsAgg.map((t) => [t._id, t]));
    const totalSpending = roundMoney(tMap.expense?.total || 0);
    const expenseCount = tMap.expense?.count || 0;
    const totalIncome = roundMoney(tMap.income?.total || 0);

    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
    const divisorDays = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;
    const avgDailySpend = roundMoney(totalSpending / divisorDays);

    const budgetLimit = roundMoney(overallBudgetDoc?.amount || req.user.monthlyBudget || 0);
    const budgetUsedPct = budgetLimit > 0 ? Number(Math.min(999, (totalSpending / budgetLimit) * 100).toFixed(1)) : 0;
    const budgetLeft = budgetLimit > 0 ? roundMoney(budgetLimit - totalSpending) : 0;

    const byCategory = catAgg.map((c) => ({
      ...c,
      total: roundMoney(c.total),
      pct: totalSpending > 0 ? Math.round((c.total / totalSpending) * 100) : 0,
    }));

    const byPaymentMethod = pmAgg.map((p) => ({
      ...p,
      total: roundMoney(p.total),
      pct: totalSpending > 0 ? Math.round((p.total / totalSpending) * 100) : 0,
    }));

    const dailyMap = Object.fromEntries(dailyAgg.map((d) => [d._id, roundMoney(d.total)]));
    let highestDay = null;
    const dailySpending = Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const amount = dailyMap[day] || 0;
      if (amount > 0 && (!highestDay || amount > highestDay.amount)) {
        highestDay = { day, amount };
      }
      return { day, amount };
    });

    return res.json({
      status: 'success',
      data: {
        year,
        month,
        monthLabel: `${MONTH_NAMES[month - 1]} ${year}`,
        totalSpending,
        totalIncome,
        expenseCount,
        avgDailySpend,
        budgetLimit,
        budgetUsedPct,
        budgetLeft,
        byCategory,
        byPaymentMethod,
        dailySpending,
        highestDay,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Multi-period Deep Analytics (Cashflow trend, Weekday average, Top Merchants, Income Sources)
router.get('/deep', async (req, res, next) => {
  try {
    const period = req.query.period || 'this_month';
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const userId = new mongoose.Types.ObjectId(req.userId);

    let from;
    let to;
    let periodLabel;
    switch (period) {
      case 'last_month':
        from = new Date(y, m - 1, 1, 0, 0, 0, 0);
        to = new Date(y, m, 0, 23, 59, 59, 999);
        periodLabel = `${MONTH_NAMES[from.getMonth()]} ${from.getFullYear()}`;
        break;
      case 'last_3_months':
        from = new Date(y, m - 2, 1, 0, 0, 0, 0);
        to = new Date(y, m + 1, 0, 23, 59, 59, 999);
        periodLabel = 'Last 3 Months';
        break;
      case 'this_year':
        from = new Date(y, 0, 1, 0, 0, 0, 0);
        to = new Date(y, 11, 31, 23, 59, 59, 999);
        periodLabel = `Year ${y}`;
        break;
      case 'this_month':
      default:
        from = new Date(y, m, 1, 0, 0, 0, 0);
        to = new Date(y, m + 1, 0, 23, 59, 59, 999);
        periodLabel = `${MONTH_NAMES[m]} ${y}`;
        break;
    }

    const [catRaw, monthlyRaw, merchantRaw, dowRaw, totalsRaw, incomeSourcesRaw] = await Promise.all([
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: from, $lte: to }, categoryId: { $ne: null } } },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
        { $sort: { total: -1 } },
        { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
        { $unwind: '$cat' },
        { $project: { name: '$cat.name', color: '$cat.color', icon: '$cat.icon', total: 1 } },
      ]),
      Transaction.aggregate([
        {
          $match: {
            userId,
            type: { $in: ['income', 'expense'] },
            transactionDate: { $gte: new Date(y, m - 5, 1, 0, 0, 0, 0) },
          },
        },
        {
          $group: {
            _id: { year: { $year: '$transactionDate' }, month: { $month: '$transactionDate' }, type: '$type' },
            total: { $sum: '$amount' },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: from, $lte: to } } },
        {
          $group: {
            _id: {
              $cond: [{ $ne: ['$merchant', ''] }, '$merchant', '$title'],
            },
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 6 },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: from, $lte: to } } },
        { $group: { _id: { $dayOfWeek: '$transactionDate' }, avg: { $avg: '$amount' }, total: { $sum: '$amount' } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: { $in: ['income', 'expense'] }, transactionDate: { $gte: from, $lte: to } } },
        { $group: { _id: '$type', total: { $sum: '$amount' }, distinctDays: { $addToSet: { $dateToString: { format: '%Y-%m-%d', date: '$transactionDate' } } } } },
      ]),
      Transaction.aggregate([
        { $match: { userId, type: 'income', transactionDate: { $gte: from, $lte: to } } },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
        { $sort: { total: -1 } },
        { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
        { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
        { $project: { category: { $ifNull: ['$cat.name', 'Uncategorized'] }, color: { $ifNull: ['$cat.color', '#10b981'] }, total: 1 } },
      ]),
    ]);

    const tMap = Object.fromEntries(totalsRaw.map((t) => [t._id, t]));
    const totalIncome = roundMoney(tMap.income?.total || 0);
    const totalExpense = roundMoney(tMap.expense?.total || 0);
    const activeSpendDays = tMap.expense?.distinctDays?.length || 0;
    const dailyAvg = activeSpendDays > 0 ? roundMoney(totalExpense / activeSpendDays) : 0;
    const savingsRate = totalIncome > 0 ? Number((((totalIncome - totalExpense) / totalIncome) * 100).toFixed(1)) : 0;

    const spendingByCategory = catRaw.map((c) => ({
      name: c.name,
      color: c.color || '#059669',
      icon: c.icon || 'tag',
      total: roundMoney(c.total),
      pct: totalExpense > 0 ? Number(((c.total / totalExpense) * 100).toFixed(1)) : 0,
    }));

    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const trendMap = {};
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(y, m - i, 1);
      const k = `${d.getFullYear()}-${d.getMonth() + 1}`;
      trendMap[k] = { month: `${shortMonths[d.getMonth()]} ${d.getFullYear()}`, income: 0, expense: 0, net: 0 };
    }
    for (const row of monthlyRaw) {
      const k = `${row._id.year}-${row._id.month}`;
      if (trendMap[k]) trendMap[k][row._id.type] = roundMoney(row.total);
    }
    const monthlyTrend = Object.values(trendMap).map((tm) => ({
      ...tm,
      net: roundMoney(tm.income - tm.expense),
    }));

    // MongoDB $dayOfWeek: 1=Sun, 2=Mon .. 7=Sat
    const dowLabels = [
      { dow: 2, day: 'Mon' },
      { dow: 3, day: 'Tue' },
      { dow: 4, day: 'Wed' },
      { dow: 5, day: 'Thu' },
      { dow: 6, day: 'Fri' },
      { dow: 7, day: 'Sat' },
      { dow: 1, day: 'Sun' },
    ];
    const dowMap = Object.fromEntries(dowRaw.map((r) => [r._id, r]));
    const weekdaySpend = dowLabels.map(({ dow, day }) => ({
      day,
      avg: roundMoney(dowMap[dow]?.avg || 0),
      total: roundMoney(dowMap[dow]?.total || 0),
    }));

    return res.json({
      status: 'success',
      data: {
        period: periodLabel,
        totalIncome,
        totalExpense,
        savingsRate,
        dailyAvg,
        topCategory: spendingByCategory[0] || null,
        spendingByCategory,
        monthlyTrend,
        topMerchants: merchantRaw.map((mr) => ({
          merchant: mr._id,
          total: roundMoney(mr.total),
          count: mr.count,
        })),
        weekdaySpend,
        incomeSources: incomeSourcesRaw.map((ir) => ({ ...ir, total: roundMoney(ir.total) })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Yearly Financial Reports & Printable Statement
router.get('/reports', async (req, res, next) => {
  try {
    const now = new Date();
    const selectedYear = Math.min(now.getFullYear() + 1, Math.max(2000, Number(req.query.year) || now.getFullYear()));
    const userId = new mongoose.Types.ObjectId(req.userId);
    const startYear = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
    const endYear = new Date(selectedYear, 11, 31, 23, 59, 59, 999);

    const [monthlyAgg, biggestExpense, biggestIncome, yearCatAgg] = await Promise.all([
      Transaction.aggregate([
        { $match: { userId, type: { $in: ['income', 'expense'] }, transactionDate: { $gte: startYear, $lte: endYear } } },
        {
          $group: {
            _id: { month: { $month: '$transactionDate' }, type: '$type' },
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
      Transaction.findOne({ userId, type: 'expense', transactionDate: { $gte: startYear, $lte: endYear } })
        .sort({ amount: -1 })
        .populate('categoryId', 'name color')
        .lean(),
      Transaction.findOne({ userId, type: 'income', transactionDate: { $gte: startYear, $lte: endYear } })
        .sort({ amount: -1 })
        .populate('categoryId', 'name color')
        .lean(),
      Transaction.aggregate([
        { $match: { userId, type: 'expense', transactionDate: { $gte: startYear, $lte: endYear }, categoryId: { $ne: null } } },
        { $group: { _id: '$categoryId', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
        { $unwind: '$cat' },
        { $project: { name: '$cat.name', color: '$cat.color', total: 1, count: 1 } },
      ]),
    ]);

    const monthlySummaries = Array.from({ length: 12 }, (_, idx) => ({
      year: selectedYear,
      month: idx + 1,
      monthName: MONTH_NAMES[idx],
      income: 0,
      expense: 0,
      net: 0,
      transactionCount: 0,
    }));

    for (const row of monthlyAgg) {
      const mIdx = row._id.month - 1;
      if (monthlySummaries[mIdx]) {
        monthlySummaries[mIdx][row._id.type] = roundMoney(row.total);
        monthlySummaries[mIdx].transactionCount += row.count;
      }
    }

    let ytdIncome = 0;
    let ytdExpense = 0;
    for (const ms of monthlySummaries) {
      ms.net = roundMoney(ms.income - ms.expense);
      ytdIncome += ms.income;
      ytdExpense += ms.expense;
    }

    const ytdNet = roundMoney(ytdIncome - ytdExpense);
    const ytdSavingsRate = ytdIncome > 0 ? Number(((ytdNet / ytdIncome) * 100).toFixed(1)) : 0;

    return res.json({
      status: 'success',
      data: {
        selectedYear,
        monthlySummaries,
        ytd: {
          income: roundMoney(ytdIncome),
          expense: roundMoney(ytdExpense),
          net: ytdNet,
          savingsRate: ytdSavingsRate,
        },
        biggestExpense,
        biggestIncome,
        yearCategories: yearCatAgg.map((c) => ({
          ...c,
          total: roundMoney(c.total),
          pct: ytdExpense > 0 ? Number(((c.total / ytdExpense) * 100).toFixed(1)) : 0,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
