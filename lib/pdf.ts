import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ExpenseEntry, ExpenseCategory, SpenderSummary, LoanEntry, IncomeEntry } from './types';
import { monthLabel, buildSpenderSummary, buildCategorySummary, buildIncomeSummary, getLoanRemaining } from './utils';
import { DEFAULT_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from './constants';

// Format currency safely for jsPDF without Unicode glyph corruption
export function formatPdfMoney(value: number | string): string {
  const num = typeof value === 'string' ? parseFloat(value) || 0 : value;
  return `Tk ${Math.round(num).toLocaleString('en-US')}`;
}

// Bengali transliteration map for clean rendering in Standard PDF fonts (Helvetica)
const BENGALI_CHAR_MAP: Record<string, string> = {
  'অ': 'O', 'আ': 'A', 'ই': 'I', 'ঈ': 'I', 'উ': 'U', 'ঊ': 'U', 'ঋ': 'Ri',
  'এ': 'E', 'ঐ': 'Oi', 'ও': 'O', 'ঔ': 'Ou',
  'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng',
  'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'ny',
  'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
  'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n',
  'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm',
  'য': 'j', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
  'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ৎ': 't', 'ং': 'ng', 'ঃ': '', 'ঁ': '',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri',
  'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou', '্': '',
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  '৳': 'Tk ',
};

export function cleanTextForPdf(text: string): string {
  if (!text) return '';

  // 1. If text contains English in parentheses like "বাজার ও মুদি (Groceries)", extract the English part
  const parenMatch = text.match(/\(([^)]+)\)/);
  if (parenMatch && /[A-Za-z]/.test(parenMatch[1])) {
    return parenMatch[1].trim();
  }

  // 2. Check if string has Bengali characters (Unicode range \u0980-\u09FF)
  if (/[\u0980-\u09FF]/.test(text)) {
    let transliterated = '';
    for (const char of text) {
      if (BENGALI_CHAR_MAP[char] !== undefined) {
        transliterated += BENGALI_CHAR_MAP[char];
      } else if (char.charCodeAt(0) < 128) {
        transliterated += char;
      }
    }
    const clean = transliterated.replace(/\s+/g, ' ').trim();
    // Capitalize first letter of each word
    return clean.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // 3. Remove non-ASCII characters that cause mojibake in jsPDF
  return text.replace(/[^\x20-\x7E]/g, '').trim();
}

export function downloadMonthlyCostPdf(
  monthId: string,
  entries: ExpenseEntry[],
  categories: ExpenseCategory[] = DEFAULT_CATEGORIES
) {
  const doc = new jsPDF();
  doc.setFont('helvetica', 'normal');

  const summary: SpenderSummary = buildSpenderSummary(entries);
  const catSummary = buildCategorySummary(entries, categories);
  const title = `Cost Report — ${monthLabel(monthId)}`;

  // Header Banner
  doc.setFillColor(15, 118, 110); // Teal-700
  doc.rect(0, 0, 210, 30, 'F');

  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('FAMILY COST & EXPENSE TRACKER', 14, 15);

  doc.setFontSize(11);
  doc.setTextColor(204, 251, 241); // Teal-100
  doc.text(title, 14, 23);

  doc.setFontSize(9);
  doc.text(
    `Generated on: ${new Date().toLocaleDateString('en-US', { dateStyle: 'medium' })}`,
    140,
    23
  );

  // Summary Metrics Box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 35, 182, 22, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('TOTAL SPENT', 20, 42);
  doc.text("MASUM'S SHARE", 68, 42);
  doc.text("TOYEEBA'S SHARE", 114, 42);
  doc.text('SHARED EXPENSE', 158, 42);

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 118, 110);
  doc.text(formatPdfMoney(summary.total), 20, 51);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(formatPdfMoney(summary.masum), 68, 51);
  doc.text(formatPdfMoney(summary.toyeeba), 114, 51);
  doc.text(formatPdfMoney(summary.shared), 158, 51);

  // Category Breakdown Table
  const catRows = catSummary.map((c) => {
    const label = c.category.englishLabel || cleanTextForPdf(c.category.label);
    return [
      label,
      `${c.count} items`,
      `${c.percentage}%`,
      formatPdfMoney(c.amount),
    ];
  });

  autoTable(doc, {
    startY: 63,
    head: [['Category', 'Count', 'Share', 'Amount']],
    body: catRows,
    theme: 'striped',
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: { fontSize: 8.5, cellPadding: 2.5, font: 'helvetica' },
    columnStyles: {
      0: { cellWidth: 92 },
      1: { cellWidth: 28, halign: 'center' },
      2: { cellWidth: 28, halign: 'center' },
      3: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
  });

  // Detailed Expense Items Table
  const sortedEntries = [...entries].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const catMap = new Map(
    categories.map((c) => [c.id, c.englishLabel || cleanTextForPdf(c.label)])
  );

  const itemRows = sortedEntries.map((e, idx) => [
    idx + 1,
    e.date,
    cleanTextForPdf(e.title) || 'Expense',
    catMap.get(e.category) || cleanTextForPdf(e.category),
    e.spentBy,
    e.paymentMethod,
    formatPdfMoney(e.amount),
    cleanTextForPdf(e.note) || '-',
  ]);

  // @ts-ignore
  const nextY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 120;

  autoTable(doc, {
    startY: nextY,
    head: [['#', 'Date', 'Expense Title', 'Category', 'Spender', 'Method', 'Amount', 'Note']],
    body: itemRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    styles: { fontSize: 8, cellPadding: 2.2, font: 'helvetica' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 22 },
      2: { cellWidth: 42, fontStyle: 'bold' },
      3: { cellWidth: 32 },
      4: { cellWidth: 20 },
      5: { cellWidth: 22 },
      6: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 20 },
    },
  });

  doc.save(`cost-report-${monthId}.pdf`);
}

export function downloadAnnualCostPdf(
  year: string,
  entries: ExpenseEntry[],
  categories: ExpenseCategory[] = DEFAULT_CATEGORIES
) {
  const doc = new jsPDF();
  doc.setFont('helvetica', 'normal');

  const yearEntries = entries.filter(
    (e) => (e.monthId || '').startsWith(year) || (e.date || '').startsWith(year)
  );
  const yearSummary = buildSpenderSummary(yearEntries);

  // Header Banner
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, 210, 30, 'F');

  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(`ANNUAL EXPENSE STATEMENT - ${year}`, 14, 15);

  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`MT Finance Annual Expense Ledger • ${yearEntries.length} entries`, 14, 23);

  // Annual Individual Totals Summary Box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 34, 182, 22, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.text('TOTAL SPENT', 18, 41);
  doc.text('MASUM', 52, 41);
  doc.text('TOYEEBA', 82, 41);
  doc.text('SHARED', 112, 41);
  doc.text('NIDA', 142, 41);
  doc.text('PARENTS', 168, 41);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 118, 110);
  doc.text(formatPdfMoney(yearSummary.total), 18, 50);

  doc.setTextColor(30, 41, 59);
  doc.text(formatPdfMoney(yearSummary.masum), 52, 50);
  doc.text(formatPdfMoney(yearSummary.toyeeba), 82, 50);
  doc.text(formatPdfMoney(yearSummary.shared), 112, 50);
  doc.text(formatPdfMoney(yearSummary.nida), 142, 50);
  doc.text(formatPdfMoney(yearSummary.parents), 168, 50);

  // Month-by-month table
  const monthsData = Array.from({ length: 12 }, (_, i) => {
    const mStr = String(i + 1).padStart(2, '0');
    const mId = `${year}-${mStr}`;
    const mEntries = yearEntries.filter((e) => e.monthId === mId || (e.date || '').startsWith(mId));
    const mSummary = buildSpenderSummary(mEntries);
    return [
      mId,
      mEntries.length,
      formatPdfMoney(mSummary.masum),
      formatPdfMoney(mSummary.toyeeba),
      formatPdfMoney(mSummary.shared),
      formatPdfMoney(mSummary.nida),
      formatPdfMoney(mSummary.parents),
      formatPdfMoney(mSummary.total),
    ];
  });

  autoTable(doc, {
    startY: 62,
    head: [['Month', 'Entries', 'Masum', 'Toyeeba', 'Shared', 'Nida', 'Parents', 'Total Spent']],
    body: monthsData,
    foot: [[
      `Total (${year})`,
      yearEntries.length,
      formatPdfMoney(yearSummary.masum),
      formatPdfMoney(yearSummary.toyeeba),
      formatPdfMoney(yearSummary.shared),
      formatPdfMoney(yearSummary.nida),
      formatPdfMoney(yearSummary.parents),
      formatPdfMoney(yearSummary.total),
    ]],
    showFoot: 'lastPage',
    theme: 'striped',
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    footStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    styles: { fontSize: 7.5, cellPadding: 2, font: 'helvetica' },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 23, halign: 'right' },
      3: { cellWidth: 23, halign: 'right' },
      4: { cellWidth: 23, halign: 'right' },
      5: { cellWidth: 23, halign: 'right' },
      6: { cellWidth: 23, halign: 'right' },
      7: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
    },
  });

  doc.save(`annual-cost-statement-${year}.pdf`);
}

export function downloadLoanStatementPdf(loans: LoanEntry[]) {
  const doc = new jsPDF();
  const todayStr = new Date().toISOString().slice(0, 10);

  // Header Title
  doc.setFontSize(18);
  doc.setTextColor(15, 118, 110);
  doc.text('Loan & Debt Statement', 14, 18);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on: ${todayStr} | Masum & Toyeeba Personal Finance`, 14, 25);

  const lentLoans = loans.filter((l) => l.type === 'lent');
  const borrowedLoans = loans.filter((l) => l.type === 'borrowed');

  const totalLent = lentLoans.reduce((s, l) => s + l.amount, 0);
  const totalLentRemaining = lentLoans.reduce((s, l) => s + getLoanRemaining(l), 0);

  const totalBorrowed = borrowedLoans.reduce((s, l) => s + l.amount, 0);
  const totalBorrowedRemaining = borrowedLoans.reduce((s, l) => s + getLoanRemaining(l), 0);

  // Summary box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 30, 182, 22, 3, 3, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 30, 182, 22, 3, 3, 'S');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 118, 110);
  doc.text(`Total Lent (To Receive): ${formatPdfMoney(totalLentRemaining)}`, 20, 39);
  doc.setTextColor(225, 29, 72);
  doc.text(`Total Borrowed (To Pay): ${formatPdfMoney(totalBorrowedRemaining)}`, 20, 47);

  const net = totalLentRemaining - totalBorrowedRemaining;
  doc.setTextColor(net >= 0 ? 15 : 225, net >= 0 ? 118 : 29, net >= 0 ? 110 : 72);
  doc.text(`Net Position: ${net >= 0 ? '+' : ''}${formatPdfMoney(net)}`, 120, 43);

  let currentY = 60;

  // Section 1: Money Lent (Borrowers)
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 118, 110);
  doc.text(`1. Money Lent to Borrowers (Total: ${formatPdfMoney(totalLent)})`, 14, currentY);

  const lentRows = lentLoans.map((l) => [
    l.date,
    cleanTextForPdf(l.personName),
    formatPdfMoney(l.amount),
    formatPdfMoney(l.paidAmount || 0),
    formatPdfMoney(getLoanRemaining(l)),
    l.status.toUpperCase(),
    cleanTextForPdf(l.note || '-'),
  ]);

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Date', "Borrower's Name", 'Lent Amount', 'Received', 'Remaining Due', 'Status', 'Note']],
    body: lentRows.length > 0 ? lentRows : [['-', 'No lent records', '-', '-', '-', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 2, font: 'helvetica' },
  });

  // Section 2: Money Borrowed (Lenders)
  const lastTable = (doc as any).lastAutoTable;
  currentY = (lastTable ? lastTable.finalY : currentY) + 12;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(225, 29, 72);
  doc.text(`2. Money Borrowed from Lenders (Total: ${formatPdfMoney(totalBorrowed)})`, 14, currentY);

  const borrowedRows = borrowedLoans.map((l) => [
    l.date,
    cleanTextForPdf(l.personName),
    formatPdfMoney(l.amount),
    formatPdfMoney(l.paidAmount || 0),
    formatPdfMoney(getLoanRemaining(l)),
    l.status.toUpperCase(),
    cleanTextForPdf(l.note || '-'),
  ]);

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Date', "Lender's Name", 'Borrowed Amount', 'Repaid', 'Remaining Debt', 'Status', 'Note']],
    body: borrowedRows.length > 0 ? borrowedRows : [['-', 'No borrowed records', '-', '-', '-', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [190, 24, 93], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 2, font: 'helvetica' },
  });

  doc.save(`loan-statement-${todayStr}.pdf`);
}

export function downloadMonthlyIncomePdf(
  monthId: string,
  entries: IncomeEntry[],
  categories: ExpenseCategory[] = DEFAULT_INCOME_CATEGORIES
) {
  const doc = new jsPDF();
  doc.setFont('helvetica', 'normal');

  const summary = buildIncomeSummary(entries);
  const catSummary = buildCategorySummary(entries, categories);

  // Header Banner
  doc.setFillColor(5, 150, 105); // Emerald 600
  doc.rect(0, 0, 210, 30, 'F');

  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('MONTHLY INCOME STATEMENT', 14, 15);

  doc.setFontSize(10);
  doc.setTextColor(209, 250, 229);
  doc.text(`Personal & Family Finance Ledger • ${monthLabel(monthId)}`, 14, 23);

  // Summary Metrics Strip
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 35, 182, 22, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('TOTAL INCOME', 20, 42);
  doc.text("MASUM'S INCOME", 68, 42);
  doc.text("TOYEEBA'S INCOME", 116, 42);
  doc.text('SHARED INCOME', 160, 42);

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text(formatPdfMoney(summary.total), 20, 51);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(formatPdfMoney(summary.masum), 68, 51);
  doc.text(formatPdfMoney(summary.toyeeba), 116, 51);
  doc.text(formatPdfMoney(summary.shared), 160, 51);

  const catRows = catSummary.map((c) => [
    c.category.englishLabel || cleanTextForPdf(c.category.label),
    `${c.count} items`,
    `${c.percentage}%`,
    formatPdfMoney(c.amount),
  ]);

  autoTable(doc, {
    startY: 63,
    head: [['Category', 'Count', 'Share', 'Amount']],
    body: catRows.length > 0 ? catRows : [['-', '0 items', '0%', formatPdfMoney(0)]],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.5, font: 'helvetica' },
  });

  const sortedEntries = [...entries].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const catMap = new Map(
    categories.map((c) => [c.id, c.englishLabel || cleanTextForPdf(c.label)])
  );

  const itemRows = sortedEntries.map((e, idx) => [
    idx + 1,
    e.date,
    cleanTextForPdf(e.title) || 'Income',
    catMap.get(e.category) || cleanTextForPdf(e.category),
    e.earnedBy,
    e.paymentMethod,
    formatPdfMoney(e.amount),
    cleanTextForPdf(e.note) || '-',
  ]);

  const nextY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 8 : 120;

  autoTable(doc, {
    startY: nextY,
    head: [['#', 'Date', 'Income Source', 'Category', 'Earned By', 'Method', 'Amount', 'Note']],
    body: itemRows,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.2, font: 'helvetica' },
  });

  doc.save(`income-report-${monthId}.pdf`);
}

export function downloadAnnualIncomePdf(year: string, entries: IncomeEntry[]) {
  const doc = new jsPDF();
  doc.setFont('helvetica', 'normal');

  const yearEntries = entries.filter(
    (e) => (e.monthId || '').startsWith(year) || (e.date || '').startsWith(year)
  );
  const yearSummary = buildIncomeSummary(yearEntries);

  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, 210, 30, 'F');

  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(`ANNUAL INCOME STATEMENT - ${year}`, 14, 15);

  doc.setFontSize(10);
  doc.setTextColor(209, 250, 229);
  doc.text(`MT Finance Annual Income Ledger • ${yearEntries.length} entries`, 14, 23);

  // Annual Individual Totals Summary Box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 34, 182, 22, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('TOTAL INCOME', 20, 41);
  doc.text("MASUM'S TOTAL", 68, 41);
  doc.text("TOYEEBA'S TOTAL", 116, 41);
  doc.text('SHARED TOTAL', 160, 41);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text(formatPdfMoney(yearSummary.total), 20, 50);

  doc.setTextColor(30, 41, 59);
  doc.text(formatPdfMoney(yearSummary.masum), 68, 50);
  doc.text(formatPdfMoney(yearSummary.toyeeba), 116, 50);
  doc.text(formatPdfMoney(yearSummary.shared), 160, 50);

  const monthsData = Array.from({ length: 12 }, (_, i) => {
    const mStr = String(i + 1).padStart(2, '0');
    const mId = `${year}-${mStr}`;
    const mEntries = yearEntries.filter((e) => e.monthId === mId || (e.date || '').startsWith(mId));
    const mSummary = buildIncomeSummary(mEntries);
    return [
      mId,
      mEntries.length,
      formatPdfMoney(mSummary.masum),
      formatPdfMoney(mSummary.toyeeba),
      formatPdfMoney(mSummary.shared),
      formatPdfMoney(mSummary.total),
    ];
  });

  autoTable(doc, {
    startY: 62,
    head: [['Month', 'Entries', 'Masum', 'Toyeeba', 'Shared', 'Total Income']],
    body: monthsData,
    foot: [[
      `Total (${year})`,
      yearEntries.length,
      formatPdfMoney(yearSummary.masum),
      formatPdfMoney(yearSummary.toyeeba),
      formatPdfMoney(yearSummary.shared),
      formatPdfMoney(yearSummary.total),
    ]],
    showFoot: 'lastPage',
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
    footStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.2, font: 'helvetica' },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold' },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 34, halign: 'right' },
      3: { cellWidth: 34, halign: 'right' },
      4: { cellWidth: 34, halign: 'right' },
      5: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
  });

  doc.save(`annual-income-statement-${year}.pdf`);
}
