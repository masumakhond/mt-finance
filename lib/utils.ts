import { ExpenseCategory, ExpenseEntry, SpenderSummary, CategorySummary, LoanEntry, LoanSummary, IncomeEntry, IncomeSummary } from './types';
import { MONTHS, DEFAULT_CATEGORIES } from './constants';

export function formatAmount(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) || 0 : amount;
  return `৳${Math.round(num).toLocaleString('en-IN')}`;
}

export function getCurrentYearMonth() {
  const now = new Date();
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, '0'),
  };
}

export function getLastMonthYearMonth() {
  const now = new Date();
  now.setDate(1);
  now.setMonth(now.getMonth() - 1);
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, '0'),
  };
}

export function monthLabel(monthId: string): string {
  const parts = monthId.split('-');
  const month = parts[1] || '01';
  const year = parts[0] || '';
  const label = MONTHS.find((item) => item.value === month)?.label ?? month;
  return `${label} ${year}`;
}

export function getSpenderBadgeClass(spentBy: string): string {
  switch (spentBy) {
    case 'Masum':
      return 'bg-teal-50 text-teal-700';
    case 'Toyeeba':
      return 'bg-pink-50 text-pink-700';
    case 'Nida':
      return 'bg-purple-50 text-purple-700';
    case 'Parents':
      return 'bg-amber-50 text-amber-800';
    default:
      return 'bg-indigo-50 text-indigo-700';
  }
}

export function buildSpenderSummary(entries: ExpenseEntry[]): SpenderSummary {
  let masum = 0;
  let toyeeba = 0;
  let shared = 0;
  let nida = 0;
  let parents = 0;

  entries.forEach((e) => {
    const amt = Number(e.amount) || 0;
    if (e.spentBy === 'Masum') masum += amt;
    else if (e.spentBy === 'Toyeeba') toyeeba += amt;
    else if (e.spentBy === 'Shared') shared += amt;
    else if (e.spentBy === 'Nida') nida += amt;
    else if (e.spentBy === 'Parents') parents += amt;
  });

  return {
    masum,
    toyeeba,
    shared,
    nida,
    parents,
    total: masum + toyeeba + shared + nida + parents,
  };
}

export function buildIncomeSummary(entries: IncomeEntry[]): IncomeSummary {
  let masum = 0;
  let toyeeba = 0;
  let shared = 0;

  entries.forEach((e) => {
    const amt = Number(e.amount) || 0;
    if (e.earnedBy === 'Masum') masum += amt;
    else if (e.earnedBy === 'Toyeeba') toyeeba += amt;
    else shared += amt;
  });

  return {
    masum,
    toyeeba,
    shared,
    total: masum + toyeeba + shared,
  };
}

export function buildCategorySummary(
  entries: Array<{ amount: number; category: string }>,
  categories: ExpenseCategory[] = DEFAULT_CATEGORIES
): CategorySummary[] {
  const total = entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const catMap: Record<string, { amount: number; count: number }> = {};

  entries.forEach((e) => {
    const catId = e.category || 'other';
    if (!catMap[catId]) {
      catMap[catId] = { amount: 0, count: 0 };
    }
    catMap[catId].amount += Number(e.amount) || 0;
    catMap[catId].count += 1;
  });

  return categories
    .map((cat) => {
      const data = catMap[cat.id] || { amount: 0, count: 0 };
      return {
        category: cat,
        amount: data.amount,
        count: data.count,
        percentage: total > 0 ? Math.round((data.amount / total) * 100) : 0,
      };
    })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Returns true if the loan is settled either explicitly by status or because paidAmount covers principal.
 */
export function isLoanSettled(loan: LoanEntry): boolean {
  const principal = Number(loan.amount) || 0;
  const paid = Number(loan.paidAmount) || 0;
  return loan.status === 'settled' || principal - paid <= 0;
}

/**
 * Returns remaining balance for a loan (0 if settled).
 */
export function getLoanRemaining(loan: LoanEntry): number {
  if (loan.status === 'settled') return 0;
  const principal = Number(loan.amount) || 0;
  const paid = Number(loan.paidAmount) || 0;
  return Math.max(0, principal - paid);
}

export function buildLoanSummary(loans: LoanEntry[]): LoanSummary {
  let totalLent = 0;
  let totalLentRemaining = 0;
  let totalBorrowed = 0;
  let totalBorrowedRemaining = 0;
  let activeCount = 0;
  let settledCount = 0;

  loans.forEach((loan) => {
    const principal = Number(loan.amount) || 0;
    const remaining = getLoanRemaining(loan);

    if (loan.type === 'lent') {
      totalLent += principal;
      totalLentRemaining += remaining;
    } else {
      totalBorrowed += principal;
      totalBorrowedRemaining += remaining;
    }

    if (isLoanSettled(loan)) {
      settledCount += 1;
    } else {
      activeCount += 1;
    }
  });

  return {
    totalLent,
    totalLentRemaining,
    totalBorrowed,
    totalBorrowedRemaining,
    netBalance: totalLentRemaining - totalBorrowedRemaining,
    activeCount,
    settledCount,
  };
}

/**
 * Counts how many times each category ID appears in the given entries.
 */
export function countCategoriesByUsage(entries: Array<{ category: string }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.category) continue;
    counts.set(entry.category, (counts.get(entry.category) || 0) + 1);
  }
  return counts;
}

/**
 * Returns a new category array ordered from most-used to least-used based on primary
 * counts, breaking ties with secondary counts and then original order.
 */
export function sortCategoriesByUsage(
  categories: ExpenseCategory[],
  primaryCounts: Map<string, number>,
  secondaryCounts?: Map<string, number>
): ExpenseCategory[] {
  return [...categories].sort((a, b) => {
    const primaryDiff = (primaryCounts.get(b.id) || 0) - (primaryCounts.get(a.id) || 0);
    if (primaryDiff !== 0) return primaryDiff;
    if (secondaryCounts) {
      return (secondaryCounts.get(b.id) || 0) - (secondaryCounts.get(a.id) || 0);
    }
    return 0;
  });
}

export interface ExpenseTitleSuggestion {
  title: string;
  category: string;
  amounts: number[];
  count: number;
  lastDate: string;
}

/**
 * Aggregates unique previously added expense/income titles ordered by most-used first,
 * breaking ties by most recent date, along with primary category and top quick amounts.
 */
export function buildExpenseTitleSuggestions(
  entries: Array<{ title: string; date: string; category: string; amount?: number }>
): ExpenseTitleSuggestion[] {
  const map = new Map<
    string,
    {
      title: string;
      count: number;
      lastDate: string;
      lastCategory: string;
      categoryCounts: Record<string, number>;
      amountStats: Map<number, { count: number; lastDate: string }>;
    }
  >();

  for (const entry of entries) {
    const cleanTitle = (entry.title || '').trim().replace(/\s+/g, ' ');
    if (!cleanTitle) continue;
    const key = cleanTitle.toLowerCase();
    const existing = map.get(key);
    const entryDate = entry.date || '';
    const entryCategory = entry.category || '';
    const amt = Number(entry.amount) || 0;

    if (!existing) {
      const amountStats = new Map<number, { count: number; lastDate: string }>();
      if (amt > 0) amountStats.set(amt, { count: 1, lastDate: entryDate });
      map.set(key, {
        title: cleanTitle,
        count: 1,
        lastDate: entryDate,
        lastCategory: entryCategory,
        categoryCounts: entryCategory ? { [entryCategory]: 1 } : {},
        amountStats,
      });
    } else {
      existing.count += 1;
      if (entryCategory) {
        existing.categoryCounts[entryCategory] = (existing.categoryCounts[entryCategory] || 0) + 1;
      }
      if (amt > 0) {
        const prevAmt = existing.amountStats.get(amt);
        if (!prevAmt) {
          existing.amountStats.set(amt, { count: 1, lastDate: entryDate });
        } else {
          prevAmt.count += 1;
          if (entryDate >= prevAmt.lastDate) prevAmt.lastDate = entryDate;
        }
      }
      if (entryDate >= existing.lastDate) {
        existing.lastDate = entryDate;
        existing.title = cleanTitle;
        if (entryCategory) {
          existing.lastCategory = entryCategory;
        }
      }
    }
  }

  return Array.from(map.values())
    .map((item) => {
      let bestCategory = item.lastCategory;
      let bestCatCount = bestCategory ? item.categoryCounts[bestCategory] || 0 : 0;

      for (const [catId, catCount] of Object.entries(item.categoryCounts)) {
        if (catCount > bestCatCount) {
          bestCategory = catId;
          bestCatCount = catCount;
        }
      }

      const topAmounts = Array.from(item.amountStats.entries())
        .sort((a, b) => {
          if (b[1].count !== a[1].count) return b[1].count - a[1].count;
          return b[1].lastDate.localeCompare(a[1].lastDate);
        })
        .slice(0, 4)
        .map(([val]) => val);

      return {
        title: item.title,
        category: bestCategory,
        amounts: topAmounts,
        count: item.count,
        lastDate: item.lastDate,
      };
    })
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.lastDate.localeCompare(a.lastDate);
    });
}

/**
 * Returns the previous YYYY-MM month ID for month-over-month comparisons.
 */
export function getPrevMonthId(monthId: string): string {
  const [yStr, mStr] = monthId.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10) - 1;
  if (isNaN(y) || isNaN(m)) return monthId;
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Returns 'overdue' if active loan's dueDate is past today, 'soon' if within 3 days, else null.
 */
export function getLoanDueStatus(loan: LoanEntry): 'overdue' | 'soon' | null {
  if (!loan.dueDate || isLoanSettled(loan)) return null;
  const parts = loan.dueDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const dueUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.round((dueUtc - todayUtc) / 86400000);

  if (diffDays < 0) return 'overdue';
  if (diffDays <= 3) return 'soon';
  return null;
}

/**
 * Formats YYYY-MM-DD into a human-friendly date group label (Today, Yesterday, or DD MMM YYYY • Weekday).
 */
export function formatDateLabel(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;

    const dateObj = new Date(y, m - 1, d);
    const today = new Date();
    const isToday =
      today.getFullYear() === y &&
      today.getMonth() === m - 1 &&
      today.getDate() === d;

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday =
      yesterday.getFullYear() === y &&
      yesterday.getMonth() === m - 1 &&
      yesterday.getDate() === d;

    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
    const monthName = dateObj.toLocaleDateString('en-US', { month: 'short' });

    if (isToday) return `Today • ${d} ${monthName}`;
    if (isYesterday) return `Yesterday • ${d} ${monthName}`;
    return `${d} ${monthName} ${y} • ${dayName}`;
  } catch {
    return dateStr;
  }
}

export const CATEGORY_COLOR_PALETTE = [
  '#10b981', // emerald
  '#06b6d4', // cyan
  '#3b82f6', // blue
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#f43f5e', // rose
  '#f97316', // orange
  '#f59e0b', // amber
  '#84cc16', // lime
  '#14b8a6', // teal
  '#0ea5e9', // sky
  '#d946ef', // fuchsia
  '#a855f7', // purple
  '#e11d48', // crimson
  '#ea580c', // deep orange
  '#65a30d', // olive lime
  '#059669', // dark emerald
  '#0284c7', // ocean blue
  '#4f46e5', // deep indigo
  '#7c3aed', // royal violet
  '#db2777', // magenta
  '#b45309', // ochre amber
  '#475569', // slate
];

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) =>
    lNorm - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`.toLowerCase();
}

export function isCategoryColorUsed(
  color: string,
  categories: Pick<ExpenseCategory, 'color'>[]
): boolean {
  const target = color.trim().toLowerCase();
  if (!target) return false;
  return categories.some((c) => (c.color || '').trim().toLowerCase() === target);
}

/**
 * Picks a unique color for a new category that is not used by any existing category.
 * Uses preferredColor if unused, then curated palette, then golden-angle HSL hues.
 */
export function pickUniqueCategoryColor(
  categories: Pick<ExpenseCategory, 'color'>[],
  preferredColor?: string
): string {
  const used = new Set(
    categories
      .map((c) => (c.color || '').trim().toLowerCase())
      .filter(Boolean)
  );

  if (preferredColor) {
    const pref = preferredColor.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(pref) && !used.has(pref)) {
      return pref;
    }
  }

  for (const hex of CATEGORY_COLOR_PALETTE) {
    if (!used.has(hex.toLowerCase())) {
      return hex;
    }
  }

  // Fallback beyond curated palette: golden-angle distribution for infinite distinct colors
  const tiers = [
    { s: 70, l: 46 },
    { s: 64, l: 38 },
    { s: 76, l: 54 },
  ];
  for (let i = 0; i < 360; i++) {
    const tier = tiers[i % tiers.length];
    const hue = (i * 137.508 + 23) % 360;
    const hex = hslToHex(hue, tier.s, tier.l);
    if (!used.has(hex)) {
      return hex;
    }
  }

  return '#14b8a6';
}

