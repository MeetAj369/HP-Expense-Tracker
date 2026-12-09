import Account from '../models/Account.js';

export const roundMoney = (val) => Math.round((Number(val) + Number.EPSILON) * 100) / 100;

/**
 * Reverses or applies the monetary balance effect of a transaction on associated Account(s).
 * factor = +1 applies the transaction; factor = -1 reverses it.
 */
export async function applyTransactionBalance(tx, factor = 1) {
  const amt = roundMoney(tx.amount) * factor;
  if (!amt) return;

  if (tx.type === 'income' && tx.accountId) {
    await Account.findOneAndUpdate(
      { _id: tx.accountId, userId: tx.userId },
      { $inc: { currentBalance: amt } }
    );
  } else if (tx.type === 'expense' && tx.accountId) {
    await Account.findOneAndUpdate(
      { _id: tx.accountId, userId: tx.userId },
      { $inc: { currentBalance: -amt } }
    );
  } else if (tx.type === 'transfer') {
    const ops = [];
    if (tx.accountId) {
      ops.push(
        Account.findOneAndUpdate(
          { _id: tx.accountId, userId: tx.userId },
          { $inc: { currentBalance: -amt } }
        )
      );
    }
    if (tx.toAccountId) {
      ops.push(
        Account.findOneAndUpdate(
          { _id: tx.toAccountId, userId: tx.userId },
          { $inc: { currentBalance: amt } }
        )
      );
    }
    if (ops.length) await Promise.all(ops);
  }
}

/**
 * Normalizes any recurring cadence to an estimated monthly cost/income value.
 */
export function normalizeToMonthly(amount, frequency) {
  const n = Number(amount) || 0;
  switch (frequency) {
    case 'daily':
      return roundMoney(n * 30);
    case 'weekly':
      return roundMoney((n * 52) / 12);
    case 'quarterly':
      return roundMoney(n / 3);
    case 'yearly':
      return roundMoney(n / 12);
    case 'monthly':
    default:
      return roundMoney(n);
  }
}

/**
 * Advances a recurring payment date safely, clamping days 29-31 to the last day of shorter months.
 */
export function computeNextOccurrence(baseDate, frequency, paymentDay = null) {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);

  if (frequency === 'daily') {
    d.setDate(d.getDate() + 1);
    return d;
  }
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7);
    return d;
  }

  const targetDay = paymentDay || d.getDate();
  const monthsToAdd = frequency === 'quarterly' ? 3 : frequency === 'yearly' ? 12 : 1;

  const targetYear = d.getFullYear();
  const targetMonthZero = d.getMonth() + monthsToAdd;
  const firstOfTargetMonth = new Date(targetYear, targetMonthZero, 1);
  const daysInTargetMonth = new Date(
    firstOfTargetMonth.getFullYear(),
    firstOfTargetMonth.getMonth() + 1,
    0
  ).getDate();

  return new Date(
    firstOfTargetMonth.getFullYear(),
    firstOfTargetMonth.getMonth(),
    Math.min(targetDay, daysInTargetMonth)
  );
}

/**
 * Computes Financial Health Pulse Score (0-100) + plain-English insights.
 */
export function computeFinancialPulse({
  totalIncome = 0,
  totalExpense = 0,
  monthlyBudget = 0,
  fixedMonthly = 0,
  totalGoalSaved = 0,
  totalGoalTarget = 0,
  totalAccountBalance = 0,
  dayOfMonth = 1,
  daysInMonth = 30,
}) {
  // 1. Savings Rate component (0-35 pts)
  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;
  const savingsScore = totalIncome > 0
    ? Math.max(0, Math.min(35, Math.round((savingsRate / 30) * 35)))
    : totalAccountBalance > 0
      ? 18
      : 10;

  // 2. Budget Discipline component (0-30 pts)
  let budgetScore = 20;
  if (monthlyBudget > 0) {
    const usedRatio = totalExpense / monthlyBudget;
    if (usedRatio <= 0.75) budgetScore = 30;
    else if (usedRatio <= 0.95) budgetScore = 24;
    else if (usedRatio <= 1.05) budgetScore = 15;
    else budgetScore = Math.max(4, Math.round(15 - (usedRatio - 1.05) * 25));
  }

  // 3. Fixed Commitment Load component (0-20 pts)
  let fixedScore = 16;
  const referenceBase = totalIncome > 0 ? totalIncome : monthlyBudget;
  if (referenceBase > 0) {
    const fixedRatio = fixedMonthly / referenceBase;
    if (fixedRatio <= 0.35) fixedScore = 20;
    else if (fixedRatio <= 0.55) fixedScore = 14;
    else fixedScore = 7;
  }

  // 4. Savings Goals Progress component (0-15 pts)
  let goalScore = 10;
  if (totalGoalTarget > 0) {
    const goalPct = Math.min(1, totalGoalSaved / totalGoalTarget);
    goalScore = Math.round(5 + goalPct * 10);
  }

  const score = Math.max(10, Math.min(100, savingsScore + budgetScore + fixedScore + goalScore));
  const tier =
    score >= 82 ? 'Excellent' : score >= 65 ? 'Healthy' : score >= 45 ? 'Watchful' : 'Needs Attention';

  // Safe-to-spend today
  const remainingDays = Math.max(1, daysInMonth - dayOfMonth + 1);
  const budgetLeft = monthlyBudget > 0 ? monthlyBudget - totalExpense : 0;
  const safeToSpendDaily =
    monthlyBudget > 0 ? roundMoney(Math.max(0, budgetLeft) / remainingDays) : 0;

  // Daily burn rate & month-end projection
  const elapsedDays = Math.max(1, dayOfMonth);
  const dailyBurnRate = roundMoney(totalExpense / elapsedDays);
  const projectedMonthSpend = roundMoney(dailyBurnRate * daysInMonth);

  return {
    score,
    tier,
    savingsRate: Number(savingsRate.toFixed(1)),
    safeToSpendDaily,
    dailyBurnRate,
    projectedMonthSpend,
    remainingDays,
  };
}
