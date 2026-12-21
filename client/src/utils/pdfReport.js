import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { triggerBlobDownload } from './api';

// Use ASCII currency prefix (e.g. INR 18,005.00) because jsPDF Helvetica lacks the ₹ Unicode glyph
function fmtPdfMoney(amount, currency = 'INR') {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency} ${formatted}`;
}

export async function downloadAnnualPdfReport({ report, user, year, transactions = [] }) {
  if (!report) throw new Error('Report data not ready yet.');
  const currency = user?.currency || 'INR';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Branded Header Banner
  doc.setFillColor(10, 25, 47);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 82, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('HP Personal Expense Tracker', 40, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`Annual Financial Statement — ${year}`, 40, 58);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text(`${user?.name || 'Account Holder'}`, pageWidth - 40, 36, { align: 'right' });
  doc.setTextColor(148, 163, 184);
  doc.text(`${user?.email || ''}`, pageWidth - 40, 51, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - 40, 66, { align: 'right' });

  // YTD KPI Summary Strip
  const kpis = [
    { label: 'YTD INCOME', value: fmtPdfMoney(report.ytd?.income, currency), color: [5, 150, 105] },
    { label: 'YTD EXPENSES', value: fmtPdfMoney(report.ytd?.expense, currency), color: [225, 29, 72] },
    { label: 'NET SAVINGS', value: fmtPdfMoney(report.ytd?.net, currency), color: [15, 23, 42] },
    { label: 'SAVINGS RATE', value: `${report.ytd?.savingsRate ?? 0}%`, color: [79, 70, 229] },
  ];
  const cardGap = 10;
  const cardW = (pageWidth - 80 - cardGap * 3) / 4;
  kpis.forEach((k, idx) => {
    const x = 40 + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 106, cardW, 56, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 10, 124);

    doc.setFontSize(10.5);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.text(k.value, x + 10, 146);
  });

  // Highlights Row
  let nextY = 182;
  if (report.biggestExpense || report.biggestIncome) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text('KEY HIGHLIGHTS', 40, nextY);
    nextY += 10;

    const highlightRows = [];
    if (report.biggestExpense) {
      highlightRows.push([
        'Biggest Expense',
        report.biggestExpense.title || '-',
        report.biggestExpense.categoryId?.name || '-',
        new Date(report.biggestExpense.transactionDate).toLocaleDateString('en-IN'),
        fmtPdfMoney(report.biggestExpense.amount, currency),
      ]);
    }
    if (report.biggestIncome) {
      highlightRows.push([
        'Biggest Income',
        report.biggestIncome.title || '-',
        report.biggestIncome.categoryId?.name || '-',
        new Date(report.biggestIncome.transactionDate).toLocaleDateString('en-IN'),
        fmtPdfMoney(report.biggestIncome.amount, currency),
      ]);
    }

    autoTable(doc, {
      startY: nextY,
      head: [['Highlight', 'Title', 'Category', 'Date', 'Amount']],
      body: highlightRows,
      theme: 'grid',
      margin: { left: 40, right: 40 },
      headStyles: { fillColor: [30, 41, 59], fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8.5, cellPadding: 5 },
      columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
    });
    nextY = doc.lastAutoTable.finalY + 20;
  }

  // Monthly Summary Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`12-MONTH CASHFLOW SUMMARY (${year})`, 40, nextY);

  const monthRows = (report.monthlySummaries || []).map((m) => [
    m.monthName,
    fmtPdfMoney(m.income, currency),
    fmtPdfMoney(m.expense, currency),
    fmtPdfMoney(m.net, currency),
    String(m.transactionCount || 0),
  ]);
  const totalTxCount = (report.monthlySummaries || []).reduce((s, m) => s + (m.transactionCount || 0), 0);

  autoTable(doc, {
    startY: nextY + 8,
    head: [['Month', 'Income', 'Expenses', 'Net Savings', 'Entries']],
    body: monthRows,
    foot: [[
      'TOTAL',
      fmtPdfMoney(report.ytd?.income, currency),
      fmtPdfMoney(report.ytd?.expense, currency),
      fmtPdfMoney(report.ytd?.net, currency),
      String(totalTxCount),
    ]],
    theme: 'striped',
    margin: { left: 40, right: 40 },
    headStyles: { fillColor: [5, 150, 105], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 8.5, fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 5 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'center' },
    },
  });

  // Optional Transaction Ledger Appendix
  const yearTxs = (transactions || []).filter((t) => new Date(t.transactionDate).getFullYear() === Number(year)).slice(0, 60);
  if (yearTxs.length > 0) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(`Transaction Ledger (${year})`, 40, 46);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Showing latest ${yearTxs.length} entries`, 40, 60);

    autoTable(doc, {
      startY: 72,
      head: [['Date', 'Type', 'Title', 'Category', 'Mode', 'Amount']],
      body: yearTxs.map((t) => [
        new Date(t.transactionDate).toLocaleDateString('en-IN'),
        String(t.type || '').toUpperCase(),
        String(t.title || '').slice(0, 32),
        t.categoryId?.name || (t.type === 'transfer' ? 'Transfer' : '-'),
        t.paymentMethodId?.name || '-',
        fmtPdfMoney(t.amount, currency),
      ]),
      theme: 'striped',
      margin: { left: 40, right: 40 },
      headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 4 },
      columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  // Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `HP Personal Expense Tracker  •  Page ${p} of ${totalPages}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 22,
      { align: 'center' }
    );
  }

  const fileName = `hp-financial-statement-${year}.pdf`;
  const pdfBlob = doc.output('blob');

  if (typeof navigator !== 'undefined' && navigator.share && typeof File !== 'undefined' && /iphone|ipad|ipod|android/i.test(navigator.userAgent || '')) {
    const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title: `HP Statement ${year}`, files: [file] });
        return { method: 'share', fileName };
      } catch (err) {
        if (err?.name === 'AbortError') return { method: 'cancelled', fileName };
      }
    }
  }

  triggerBlobDownload(pdfBlob, fileName);
  return { method: 'download', fileName };
}
