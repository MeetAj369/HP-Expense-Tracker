import React, { useEffect, useState } from 'react';
import { Printer, Download, FileDown } from 'lucide-react';
import ChartCanvas from '../components/ChartCanvas';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadExportFile } from '../utils/api';
import { getCachedUrl, setCachedUrl } from '../utils/metaCache';
import { formatMoney } from '../utils/format';
import { downloadAnnualPdfReport } from '../utils/pdfReport';

export default function ReportsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';

  const curYear = new Date().getFullYear();
  const [year, setYear] = useState(curYear);
  const initialReport = getCachedUrl(cacheScope, `/api/analytics/reports?year=${curYear}`);
  const [report, setReport] = useState(() => initialReport);
  const [loading, setLoading] = useState(() => !initialReport);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    const reqUrl = `/api/analytics/reports?year=${year}`;
    const cached = getCachedUrl(cacheScope, reqUrl);
    if (cached) {
      setReport(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    apiFetch(reqUrl)
      .then((res) => {
        if (res.data) {
          setReport(res.data);
          setCachedUrl(cacheScope, reqUrl, res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [cacheScope, year]);

  const handleDownloadCsv = async () => {
    try {
      await downloadExportFile('csv', `hp-statement-${year}.csv`, { year });
      toast.success(`CSV statement (${year}) downloaded!`);
    } catch {
      toast.error('CSV export failed');
    }
  };

  const handleDownloadPdf = async () => {
    if (!report || exportingPdf) return;
    setExportingPdf(true);
    try {
      let txs = [];
      try {
        const txRes = await apiFetch('/api/transactions?limit=200');
        txs = txRes?.data?.items || [];
      } catch {
        // still generate 12-month summary PDF even if ledger fetch fails
      }
      const result = await downloadAnnualPdfReport({ report, user, year, transactions: txs });
      if (result?.method === 'share') {
        toast.success(`PDF statement (${year}) shared!`);
      } else if (result?.method === 'download') {
        toast.success(`PDF statement (${year}) downloaded!`);
      }
    } catch (err) {
      toast.error(err?.message || 'PDF download failed');
    } finally {
      setExportingPdf(false);
    }
  };

  const trendChart = report?.monthlySummaries
    ? {
        labels: report.monthlySummaries.map((m) => m.monthName.slice(0, 3)),
        datasets: [
          { label: 'Income', data: report.monthlySummaries.map((m) => m.income), backgroundColor: '#10b981', borderRadius: 5 },
          { label: 'Expense', data: report.monthlySummaries.map((m) => m.expense), backgroundColor: '#f43f5e', borderRadius: 5 },
        ],
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Print Header */}
      <div className="hidden print:flex items-center justify-between pb-4 border-b border-zinc-300">
        <BrandLogo brandSettings={user?.brandSettings} forceTheme="light" size={40} />
        <div className="text-right text-xs">
          <div className="font-bold">Annual Financial Statement — {year}</div>
          <div>Account Holder: {user?.name} ({user?.email})</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Financial Reports</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            12-month ledger summary, YTD savings performance &amp; printable bank-style statements.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
          >
            {[curYear, curYear - 1, curYear - 2].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            disabled={!report || exportingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60 transition"
          >
            <FileDown className="w-3.5 h-3.5" />
            {exportingPdf ? 'Generating...' : 'Download PDF'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
      </div>

      {loading && !report ? (
        <div className="h-52 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60 animate-pulse" />
      ) : (
        report && (
          <>
            {/* YTD KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 print-card">
                <div className="text-xs text-zinc-500 truncate">YTD Income</div>
                <div className="font-display font-bold text-lg sm:text-2xl text-emerald-600 dark:text-emerald-400 tabular-nums mt-1 truncate">
                  {formatMoney(report.ytd.income, currency)}
                </div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 print-card">
                <div className="text-xs text-zinc-500 truncate">YTD Expenses</div>
                <div className="font-display font-bold text-lg sm:text-2xl text-rose-600 dark:text-rose-400 tabular-nums mt-1 truncate">
                  {formatMoney(report.ytd.expense, currency)}
                </div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 print-card">
                <div className="text-xs text-zinc-500 truncate">YTD Net Savings</div>
                <div className="font-display font-bold text-lg sm:text-2xl tabular-nums mt-1 truncate">
                  {formatMoney(report.ytd.net, currency)}
                </div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 print-card">
                <div className="text-xs text-zinc-500 truncate">YTD Savings Rate</div>
                <div className="font-display font-bold text-lg sm:text-2xl tabular-nums mt-1 truncate">{report.ytd.savingsRate}%</div>
              </div>
            </div>

            {/* Biggest Highlights */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 print-card">
                <div className="text-xs text-zinc-500">Biggest Single Expense ({year})</div>
                {report.biggestExpense ? (
                  <div className="flex items-center justify-between mt-2">
                    <div>
                      <div className="font-bold text-sm">{report.biggestExpense.title}</div>
                      <div className="text-xs text-zinc-400">
                        {report.biggestExpense.categoryId?.name || 'Expense'} &middot;{' '}
                        {new Date(report.biggestExpense.transactionDate).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <div className="font-display font-bold text-lg text-rose-600 tabular-nums">
                      {formatMoney(report.biggestExpense.amount, currency)}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-400 mt-2">None recorded</div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 print-card">
                <div className="text-xs text-zinc-500">Biggest Single Income ({year})</div>
                {report.biggestIncome ? (
                  <div className="flex items-center justify-between mt-2">
                    <div>
                      <div className="font-bold text-sm">{report.biggestIncome.title}</div>
                      <div className="text-xs text-zinc-400">
                        {report.biggestIncome.categoryId?.name || 'Income'} &middot;{' '}
                        {new Date(report.biggestIncome.transactionDate).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <div className="font-display font-bold text-lg text-emerald-600 tabular-nums">
                      {formatMoney(report.biggestIncome.amount, currency)}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-400 mt-2">None recorded</div>
                )}
              </div>
            </div>

            {/* Annual Bar Chart */}
            {trendChart && (
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 print-card">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">
                  Monthly Cashflow ({year})
                </h2>
                <ChartCanvas type="bar" data={trendChart} height={240} />
              </div>
            )}

            {/* 12-Month Table */}
            <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 overflow-hidden print-card">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/70 text-xs text-zinc-500 uppercase">
                    <tr>
                      <th className="text-left px-4 py-3">Month</th>
                      <th className="text-right px-4 py-3">Income</th>
                      <th className="text-right px-4 py-3">Expenses</th>
                      <th className="text-right px-4 py-3">Net</th>
                      <th className="text-right px-4 py-3">Tx</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 tabular-nums">
                    {report.monthlySummaries.map((m) => (
                      <tr key={m.month} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                        <td className="px-4 py-2.5 font-semibold">{m.monthName}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-600 dark:text-emerald-400">
                          {formatMoney(m.income, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-rose-600 dark:text-rose-400">
                          {formatMoney(m.expense, currency)}
                        </td>
                        <td className={`px-4 py-2.5 text-right font-semibold ${m.net >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {formatMoney(m.net, currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-zinc-400">{m.transactionCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
