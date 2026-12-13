'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Plus,
  Download,
  Calendar,
  Search,
  Filter,
  Trash2,
  Edit2,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Database,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Receipt,
  PieChart,
  Target,
  Sparkles,
  HandCoins,
  TrendingUp,
} from 'lucide-react';
import { getSupabaseClient, isCloudEnabled } from '@/lib/supabase';
import {
  ExpenseEntry,
  ExpenseCategory,
  SpenderType,
  PaymentMethodType,
} from '@/lib/types';
import {
  MONTHS,
  YEARS,
  DEFAULT_CATEGORIES,
  PREFILLED_EXPENSES,
} from '@/lib/constants';
import {
  formatAmount,
  getCurrentYearMonth,
  getPrevMonthId,
  monthLabel,
  buildSpenderSummary,
  buildCategorySummary,
  countCategoriesByUsage,
  sortCategoriesByUsage,
  buildExpenseTitleSuggestions,
  getSpenderBadgeClass,
} from '@/lib/utils';
import { downloadMonthlyCostPdf, downloadAnnualCostPdf } from '@/lib/pdf';
import { BudgetCard } from '@/components/BudgetCard';
import { CategoryBreakdownChart } from '@/components/CategoryBreakdownChart';
import { ExpenseModal } from '@/components/ExpenseModal';
import { CategoryManagerModal } from '@/components/CategoryManagerModal';
import { MobileExpenseCard } from '@/components/MobileExpenseCard';
import { MobileBottomNav, MobileTab } from '@/components/MobileBottomNav';
import { SpenderIcon } from '@/components/SpenderIcon';

// Storage keys
const STORAGE_ENTRIES = 'cost-entries-v1';
const STORAGE_BUDGETS = 'cost-budgets-v1';
const STORAGE_CATEGORIES = 'cost-categories-v1';

const supabase = getSupabaseClient();

export default function CostTrackerDashboard() {
  const currentYM = getCurrentYearMonth();
  const [selectedYear, setSelectedYear] = useState(currentYM.year);
  const [selectedMonth, setSelectedMonth] = useState(currentYM.month);

  // Core Data States
  const [entries, setEntries] = useState<ExpenseEntry[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>(DEFAULT_CATEGORIES);
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [userName, setUserName] = useState('Admin');
  const [isLoaded, setIsLoaded] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(!isCloudEnabled);
  const [incomeSummaryEntries, setIncomeSummaryEntries] = useState<
    { monthId: string; date: string; amount: number }[]
  >([]);
  const [loanSummaryRows, setLoanSummaryRows] = useState<
    { type: string; amount: number; paidAmount: number }[]
  >([]);

  // Mobile navigation & view states
  const [mobileTab, setMobileTab] = useState<MobileTab>('expenses');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterSpender, setFilterSpender] = useState<string>('all');

  // Modals
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseEntry | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  const currentMonthId = `${selectedYear}-${selectedMonth}`;

  // Automatically adapt view mode on window resize
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setViewMode('cards');
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Load user session
  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user?.name) setUserName(data.user.name);
      })
      .catch(() => undefined);
  }, []);

  // Core Cloud Fetcher
  const fetchCloudData = async () => {
    if (!isCloudEnabled || !supabase) return;
    try {
      // 1. Fetch Expenses
      const { data, error } = await supabase
        .from('expense_entries')
        .select('*')
        .order('date', { ascending: false });

      if (!error && data) {
        const formatted: ExpenseEntry[] = data.map((item: any) => ({
          id: String(item.id),
          monthId: String(item.month_id),
          date: String(item.date).slice(0, 10),
          title: String(item.title),
          amount: Number(item.amount) || 0,
          category: String(item.category),
          spentBy: item.spent_by as SpenderType,
          paymentMethod: item.payment_method as PaymentMethodType,
          note: String(item.note || ''),
          isRecurring: Boolean(item.is_recurring),
        }));
        setEntries(formatted);
        localStorage.setItem(STORAGE_ENTRIES, JSON.stringify(formatted));
        setUsingLocalFallback(false);
      }

      // 2. Fetch Budgets
      const { data: budgetData } = await supabase.from('monthly_budgets').select('*');
      if (budgetData && budgetData.length > 0) {
        const budgetMap: Record<string, number> = {};
        budgetData.forEach((b: any) => {
          budgetMap[b.month_id] = Number(b.limit_amount);
        });
        setBudgets((prev) => ({ ...prev, ...budgetMap }));
        localStorage.setItem(STORAGE_BUDGETS, JSON.stringify(budgetMap));
      }

      // 3. Fetch Categories
      const { data: catData } = await supabase.from('expense_categories').select('*');
      if (catData && catData.length > 0) {
        const formattedCats: ExpenseCategory[] = catData.map((c: any) => ({
          id: c.id,
          label: c.label,
          color: c.color,
          icon: c.icon || 'Tag',
          isCustom: Boolean(c.is_custom),
        }));
        setCategories(formattedCats);
        localStorage.setItem(STORAGE_CATEGORIES, JSON.stringify(formattedCats));
      }

      // 4. Lightweight cross-module cashflow summary (income + active loans)
      const [{ data: incData }, { data: loanData }] = await Promise.all([
        supabase.from('income_entries').select('month_id, date, amount'),
        supabase.from('loans').select('type, amount, paid_amount'),
      ]);
      if (incData) {
        setIncomeSummaryEntries(
          incData.map((i: any) => ({
            monthId: String(i.month_id),
            date: String(i.date).slice(0, 10),
            amount: Number(i.amount) || 0,
          }))
        );
      }
      if (loanData) {
        setLoanSummaryRows(
          loanData.map((l: any) => ({
            type: String(l.type),
            amount: Number(l.amount) || 0,
            paidAmount: Number(l.paid_amount) || 0,
          }))
        );
      }
    } catch (err) {
      console.error('Cloud fetch failed, using local storage', err);
    }
  };

  // Initialize Data
  useEffect(() => {
    const initData = async () => {
      // Load Categories from local first
      const savedCats = localStorage.getItem(STORAGE_CATEGORIES);
      if (savedCats) {
        try {
          setCategories(JSON.parse(savedCats));
        } catch {}
      }

      // Load Budgets from local first
      const savedBudgets = localStorage.getItem(STORAGE_BUDGETS);
      if (savedBudgets) {
        try {
          setBudgets(JSON.parse(savedBudgets));
        } catch {}
      }

      // Load cached Income & Loans for quick cashflow overview
      const savedIncomeCache = localStorage.getItem('cost-income-v1');
      if (savedIncomeCache) {
        try {
          const parsed = JSON.parse(savedIncomeCache);
          if (Array.isArray(parsed)) {
            setIncomeSummaryEntries(
              parsed.map((i: any) => ({
                monthId: String(i.monthId || ''),
                date: String(i.date || '').slice(0, 10),
                amount: Number(i.amount) || 0,
              }))
            );
          }
        } catch {}
      }
      const savedLoansCache = localStorage.getItem('cost-loans-v1');
      if (savedLoansCache) {
        try {
          const parsed = JSON.parse(savedLoansCache);
          if (Array.isArray(parsed)) {
            setLoanSummaryRows(
              parsed.map((l: any) => ({
                type: String(l.type || ''),
                amount: Number(l.amount) || 0,
                paidAmount: Number(l.paidAmount) || 0,
              }))
            );
          }
        } catch {}
      }

      // Check cloud or local storage
      if (isCloudEnabled && supabase) {
        try {
          const { data, error } = await supabase
            .from('expense_entries')
            .select('*')
            .order('date', { ascending: false });

          if (!error && data) {
            const formatted: ExpenseEntry[] = data.map((item: any) => ({
              id: String(item.id),
              monthId: String(item.month_id),
              date: String(item.date).slice(0, 10),
              title: String(item.title),
              amount: Number(item.amount) || 0,
              category: String(item.category),
              spentBy: item.spent_by as SpenderType,
              paymentMethod: item.payment_method as PaymentMethodType,
              note: String(item.note || ''),
              isRecurring: Boolean(item.is_recurring),
            }));
            setEntries(formatted);
            localStorage.setItem(STORAGE_ENTRIES, JSON.stringify(formatted));
            setUsingLocalFallback(false);
            setIsLoaded(true);

            // Fetch other cloud records
            fetchCloudData();
            return;
          }
        } catch (err) {
          console.error('Cloud load failed, falling back to local storage', err);
        }
      }

      // Local storage fallback
      const saved = localStorage.getItem(STORAGE_ENTRIES);
      if (saved) {
        try {
          setEntries(JSON.parse(saved));
        } catch {
          seedInitial();
        }
      } else {
        seedInitial();
      }
      setUsingLocalFallback(true);
      setIsLoaded(true);
    };

    const seedInitial = () => {
      const seeded: ExpenseEntry[] = PREFILLED_EXPENSES.map((e, idx) => ({
        ...e,
        id: `cost-${Date.now()}-${idx}`,
      }));
      setEntries(seeded);
      localStorage.setItem(STORAGE_ENTRIES, JSON.stringify(seeded));
    };

    initData();
  }, []);

  // Set up Supabase Realtime channel for instant cross-device sync
  useEffect(() => {
    if (!isCloudEnabled || !supabase) return;

    const channel = supabase
      .channel('cost-tracker-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expense_entries' },
        () => {
          fetchCloudData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'monthly_budgets' },
        () => {
          fetchCloudData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expense_categories' },
        () => {
          fetchCloudData();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchCloudData();
        }
      });

    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchCloudData();
      }
    };

    const syncImmediate = () => {
      fetchCloudData();
    };

    window.addEventListener('focus', syncImmediate);
    window.addEventListener('pageshow', syncImmediate);
    window.addEventListener('online', syncImmediate);
    document.addEventListener('visibilitychange', syncWhenVisible);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchCloudData();
      }
    }, 10000);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', syncImmediate);
      window.removeEventListener('pageshow', syncImmediate);
      window.removeEventListener('online', syncImmediate);
      document.removeEventListener('visibilitychange', syncWhenVisible);
      window.clearInterval(pollInterval);
    };
  }, []);

  // Persist entries locally
  const persistEntries = (next: ExpenseEntry[]) => {
    setEntries(next);
    localStorage.setItem(STORAGE_ENTRIES, JSON.stringify(next));
  };

  // Month navigation
  const handlePrevMonth = () => {
    let m = parseInt(selectedMonth, 10) - 1;
    let y = parseInt(selectedYear, 10);
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    setSelectedYear(String(y));
    setSelectedMonth(String(m).padStart(2, '0'));
  };

  const handleNextMonth = () => {
    let m = parseInt(selectedMonth, 10) + 1;
    let y = parseInt(selectedYear, 10);
    if (m > 12) {
      m = 1;
      y += 1;
    }
    setSelectedYear(String(y));
    setSelectedMonth(String(m).padStart(2, '0'));
  };

  // Current Month Entries
  const monthEntries = useMemo(() => {
    return entries.filter(
      (e) => e.monthId === currentMonthId || (e.date || '').startsWith(currentMonthId)
    );
  }, [entries, currentMonthId]);

  // Filtered entries for table/cards (sorted by date descending)
  const displayedEntries = useMemo(() => {
    return monthEntries
      .filter((e) => {
        const matchSearch =
          !searchQuery.trim() ||
          e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.note.toLowerCase().includes(searchQuery.toLowerCase());
        const matchCat = filterCategory === 'all' || e.category === filterCategory;
        const matchSpender = filterSpender === 'all' || e.spentBy === filterSpender;
        return matchSearch && matchCat && matchSpender;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [monthEntries, searchQuery, filterCategory, filterSpender]);

  // Helper to format date header
  const formatDateLabel = (dateStr: string): string => {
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

      if (isToday) {
        return `Today • ${d} ${monthName}`;
      }
      if (isYesterday) {
        return `Yesterday • ${d} ${monthName}`;
      }
      return `${d} ${monthName} ${y} • ${dayName}`;
    } catch {
      return dateStr;
    }
  };

  // Group displayed entries by Date for same-date rows
  const groupedEntriesByDate = useMemo(() => {
    const groups: Record<string, ExpenseEntry[]> = {};
    for (const entry of displayedEntries) {
      const d = entry.date || 'Unknown Date';
      if (!groups[d]) {
        groups[d] = [];
      }
      groups[d].push(entry);
    }

    return Object.entries(groups)
      .map(([date, items]) => ({
        date,
        totalAmount: items.reduce((sum, item) => sum + item.amount, 0),
        entries: items,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [displayedEntries]);

  // Calculations
  const spenderSummary = useMemo(() => buildSpenderSummary(monthEntries), [monthEntries]);
  const prevMonthId = getPrevMonthId(currentMonthId);
  const prevTotalSpent = useMemo(() => {
    return entries
      .filter((e) => e.monthId === prevMonthId || (e.date || '').startsWith(prevMonthId))
      .reduce((sum, e) => sum + e.amount, 0);
  }, [entries, prevMonthId]);
  const expenseDeltaPct =
    prevTotalSpent > 0
      ? Math.round(((spenderSummary.total - prevTotalSpent) / prevTotalSpent) * 100)
      : null;

  const monthIncomeTotal = useMemo(() => {
    return incomeSummaryEntries
      .filter((i) => i.monthId === currentMonthId || (i.date || '').startsWith(currentMonthId))
      .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  }, [incomeSummaryEntries, currentMonthId]);

  const loanNetDue = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    for (const l of loanSummaryRows) {
      const rem = Math.max(0, (Number(l.amount) || 0) - (Number(l.paidAmount) || 0));
      if (rem <= 0.01) continue;
      if (l.type === 'lent') receivable += rem;
      else payable += rem;
    }
    return { receivable, payable };
  }, [loanSummaryRows]);

  const categorySummary = useMemo(
    () => buildCategorySummary(monthEntries, categories),
    [monthEntries, categories]
  );
  const currentBudget = budgets[currentMonthId] || 50000;

  // Add / Edit Entry
  const handleSaveExpense = async (data: Omit<ExpenseEntry, 'id'>) => {
    if (editingExpense) {
      const updated = entries.map((e) =>
        e.id === editingExpense.id ? { ...data, id: editingExpense.id } : e
      );
      persistEntries(updated);

      if (isCloudEnabled && supabase) {
        await supabase
          .from('expense_entries')
          .update({
            month_id: data.monthId,
            date: data.date,
            title: data.title,
            amount: data.amount,
            category: data.category,
            spent_by: data.spentBy,
            payment_method: data.paymentMethod,
            note: data.note,
          })
          .eq('id', editingExpense.id);
      }
      setEditingExpense(null);
    } else {
      const newEntry: ExpenseEntry = {
        ...data,
        id: `cost-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      const updated = [newEntry, ...entries];
      persistEntries(updated);

      if (isCloudEnabled && supabase) {
        await supabase.from('expense_entries').insert({
          id: newEntry.id,
          month_id: newEntry.monthId,
          date: newEntry.date,
          title: newEntry.title,
          amount: newEntry.amount,
          category: newEntry.category,
          spent_by: newEntry.spentBy,
          payment_method: newEntry.paymentMethod,
          note: newEntry.note,
        });
      }
    }
  };

  // Delete Entry
  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Are you sure you want to delete this expense?')) return;
    const updated = entries.filter((e) => e.id !== id);
    persistEntries(updated);

    if (isCloudEnabled && supabase) {
      await supabase.from('expense_entries').delete().eq('id', id);
    }
  };

  // Update Budget
  const handleUpdateBudget = async (newLimit: number) => {
    const updated = { ...budgets, [currentMonthId]: newLimit };
    setBudgets(updated);
    localStorage.setItem(STORAGE_BUDGETS, JSON.stringify(updated));

    if (isCloudEnabled && supabase) {
      await supabase.from('monthly_budgets').upsert({
        month_id: currentMonthId,
        limit_amount: newLimit,
      });
    }
  };

  // Category Management
  const handleAddCategory = async (newCat: ExpenseCategory) => {
    const updated = [...categories, newCat];
    setCategories(updated);
    localStorage.setItem(STORAGE_CATEGORIES, JSON.stringify(updated));

    if (isCloudEnabled && supabase) {
      await supabase.from('expense_categories').upsert({
        id: newCat.id,
        label: newCat.label,
        color: newCat.color,
        icon: newCat.icon,
        is_custom: newCat.isCustom,
      });
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    const updated = categories.filter((c) => c.id !== catId);
    setCategories(updated);
    localStorage.setItem(STORAGE_CATEGORIES, JSON.stringify(updated));

    if (isCloudEnabled && supabase) {
      await supabase.from('expense_categories').delete().eq('id', catId);
    }
  };

  const handleRenameCategory = async (catId: string, newLabel: string) => {
    const updated = categories.map((c) => (c.id === catId ? { ...c, label: newLabel } : c));
    setCategories(updated);
    localStorage.setItem(STORAGE_CATEGORIES, JSON.stringify(updated));

    if (isCloudEnabled && supabase) {
      await supabase.from('expense_categories').update({ label: newLabel }).eq('id', catId);
    }
  };

  const handleMergeCategory = async (sourceId: string, targetId: string) => {
    const updatedEntries = entries.map((e) =>
      e.category === sourceId ? { ...e, category: targetId } : e
    );
    persistEntries(updatedEntries);
    if (filterCategory === sourceId) {
      setFilterCategory(targetId);
    }

    if (isCloudEnabled && supabase) {
      await supabase
        .from('expense_entries')
        .update({ category: targetId })
        .eq('category', sourceId);
    }

    await handleDeleteCategory(sourceId);
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Usage counts for automatically placing most-used categories at the top
  const totalCategoryUsageCounts = useMemo(() => countCategoriesByUsage(entries), [entries]);
  const monthCategoryUsageCounts = useMemo(
    () => countCategoriesByUsage(monthEntries),
    [monthEntries]
  );

  // Filter chips sort primarily by selected month usage, then overall usage
  const filterCategories = useMemo(
    () => sortCategoriesByUsage(categories, monthCategoryUsageCounts, totalCategoryUsageCounts),
    [categories, monthCategoryUsageCounts, totalCategoryUsageCounts]
  );

  // Add/Edit Expense dropdown sorts primarily by overall usage across all entries
  const modalCategories = useMemo(
    () => sortCategoriesByUsage(categories, totalCategoryUsageCounts, monthCategoryUsageCounts),
    [categories, totalCategoryUsageCounts, monthCategoryUsageCounts]
  );

  // Deduplicated, most-frequently-used expense titles across all recorded entries
  const titleSuggestions = useMemo(() => buildExpenseTitleSuggestions(entries), [entries]);

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3 rounded-3xl ios-glass-card px-8 py-6">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
          <p className="text-sm font-semibold text-slate-700">Loading MT Finance...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-900 pb-32 sm:pb-16">
      {/* Top Mobile-Friendly iOS Glass Navbar */}
      <header className="sticky top-0 z-30 ios-glass-header">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-tr from-teal-600 to-cyan-500 text-white shadow-md shadow-teal-500/20">
              <CreditCard size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 truncate">
                  MT Finance
                </h1>
                {isCloudEnabled && !usingLocalFallback ? (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Cloud</span>
                    <span className="hidden sm:inline">Synced</span>
                  </span>
                ) : (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                    <span>Local</span>
                    <span className="hidden sm:inline">Only</span>
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate max-w-[140px] xs:max-w-[200px] sm:max-w-none">
                Expenses • {monthLabel(currentMonthId)}
              </p>
            </div>
          </div>

          {/* User Profile & Quick Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Mode Switcher: Expenses | Income | Loans */}
            <div className="flex items-center rounded-2xl bg-slate-900/[0.06] p-1 border border-white/70 backdrop-blur-md shadow-xs">
              <span
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/90 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-teal-800 shadow-xs ring-1 ring-white transition min-h-[38px] sm:min-h-[40px]"
                title="Expenses Ledger"
              >
                <Receipt size={17} className="shrink-0 text-teal-700" strokeWidth={2.4} />
                <span className="hidden min-[520px]:inline">Expenses</span>
              </span>
              <Link
                href="/income"
                className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 active:scale-95 transition min-h-[38px] sm:min-h-[40px]"
                title="Income Tracker"
              >
                <TrendingUp size={17} className="shrink-0 text-slate-500" strokeWidth={2} />
                <span className="hidden min-[520px]:inline">Income</span>
              </Link>
              <Link
                href="/loans"
                className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 active:scale-95 transition min-h-[38px] sm:min-h-[40px]"
                title="Loans Tracker"
              >
                <HandCoins size={17} className="shrink-0 text-slate-500" strokeWidth={2} />
                <span className="hidden min-[520px]:inline">Loans</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
              title="Customize categories"
            >
              <SlidersHorizontal size={14} className="text-teal-600" />
              <span>Categories</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[10px] font-bold text-white">
                {userName.charAt(0)}
              </span>
              <span>{userName}</span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl p-1.5 sm:p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition active:scale-90"
              title="Sign Out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-3 sm:px-6 py-2 sm:py-6 space-y-2 sm:space-y-6">
        {/* Month Selector Bar & Desktop Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 rounded-2xl sm:rounded-3xl ios-glass-card p-2 sm:p-4">
          {/* Month & Year Navigation */}
          <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 transition"
              title="Previous Month"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-slate-800 outline-none focus:border-teal-500 focus:bg-white"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-slate-800 outline-none focus:border-teal-500 focus:bg-white"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 transition"
              title="Next Month"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Desktop Actions Row */}
          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setIsExpenseModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-teal-600/25 transition hover:bg-teal-700 active:scale-98"
            >
              <Plus size={16} />
              <span>Add Expense</span>
            </button>

            <button
              type="button"
              onClick={() => downloadMonthlyCostPdf(currentMonthId, monthEntries, categories)}
              disabled={monthEntries.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition active:scale-98 disabled:opacity-50"
            >
              <Download size={14} className="text-teal-600" />
              <span>Month PDF</span>
            </button>

            <button
              type="button"
              onClick={() => downloadAnnualCostPdf(selectedYear, entries, categories)}
              disabled={entries.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition active:scale-98 disabled:opacity-50"
            >
              <Calendar size={14} className="text-cyan-600" />
              <span>Year PDF</span>
            </button>
          </div>
        </div>

        {/* Sync Mode Banner */}
        {usingLocalFallback && (
          <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <Database size={15} className="text-amber-600 flex-shrink-0" />
              <span className="text-[11px] sm:text-xs">
                <strong>Local Storage Active:</strong> All changes save instantly on this phone.
              </span>
            </div>
            <span className="rounded-md bg-amber-200 px-2 py-0.5 font-bold text-amber-800 text-[10px]">
              Offline
            </span>
          </div>
        )}

        {/* Metric Cards Grid for Mobile (3x2 compact) & Desktop (6 cols) */}
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-4">
          {/* Card 1: Total Spent */}
          <button
            type="button"
            onClick={() => setFilterSpender('all')}
            className={`text-left rounded-xl sm:rounded-2xl ios-glass-card p-2 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterSpender === 'all' ? 'ring-2 ring-teal-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
                Total
              </span>
              <div className="rounded-lg sm:rounded-xl bg-teal-50 p-1 sm:p-2 text-teal-600 shrink-0">
                <Wallet size={13} className="sm:w-4 sm:h-4" />
              </div>
            </div>
            <p className="mt-1 sm:mt-2 text-sm sm:text-2xl font-black text-slate-900 leading-tight truncate">
              {formatAmount(spenderSummary.total)}
            </p>
            <div className="mt-0.5 flex items-center gap-1 flex-wrap text-[9px] sm:text-xs text-slate-400">
              <span>{monthEntries.length} items</span>
              {expenseDeltaPct !== null && (
                <span
                  className={`hidden sm:inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    expenseDeltaPct > 0
                      ? 'bg-rose-50 text-rose-700'
                      : expenseDeltaPct < 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {expenseDeltaPct > 0 ? `+${expenseDeltaPct}%` : `${expenseDeltaPct}%`} vs prev
                </span>
              )}
            </div>
          </button>

          {/* Card 2: Shared Household */}
          <button
            type="button"
            onClick={() => setFilterSpender((p) => (p === 'Shared' ? 'all' : 'Shared'))}
            className={`text-left rounded-xl sm:rounded-2xl ios-glass-card p-2 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterSpender === 'Shared' ? 'ring-2 ring-indigo-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0">
                <SpenderIcon spender="Shared" size={14} className="sm:w-5 sm:h-5 shrink-0" />
                <span className="truncate">Shared</span>
              </span>
              <span className="rounded-full bg-indigo-100 px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[10px] font-bold text-indigo-800 shrink-0">
                {spenderSummary.total > 0 ? Math.round((spenderSummary.shared / spenderSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1 sm:mt-2 text-sm sm:text-2xl font-black text-slate-900 leading-tight truncate">
              {formatAmount(spenderSummary.shared)}
            </p>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-400">Joint family</p>
          </button>

          {/* Card 3: Masum's Share */}
          <button
            type="button"
            onClick={() => setFilterSpender((p) => (p === 'Masum' ? 'all' : 'Masum'))}
            className={`text-left rounded-xl sm:rounded-2xl ios-glass-card p-2 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterSpender === 'Masum' ? 'ring-2 ring-teal-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0">
                <SpenderIcon spender="Masum" size={14} className="sm:w-5 sm:h-5 shrink-0" />
                <span className="truncate">Masum</span>
              </span>
              <span className="rounded-full bg-teal-100 px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[10px] font-bold text-teal-800 shrink-0">
                {spenderSummary.total > 0 ? Math.round((spenderSummary.masum / spenderSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1 sm:mt-2 text-sm sm:text-2xl font-black text-slate-900 leading-tight truncate">
              {formatAmount(spenderSummary.masum)}
            </p>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-400">Masum paid</p>
          </button>

          {/* Card 4: Toyeeba's Share */}
          <button
            type="button"
            onClick={() => setFilterSpender((p) => (p === 'Toyeeba' ? 'all' : 'Toyeeba'))}
            className={`text-left rounded-xl sm:rounded-2xl ios-glass-card p-2 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterSpender === 'Toyeeba' ? 'ring-2 ring-pink-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0">
                <SpenderIcon spender="Toyeeba" size={14} className="sm:w-5 sm:h-5 shrink-0" />
                <span className="truncate">Toyeeba</span>
              </span>
              <span className="rounded-full bg-pink-100 px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[10px] font-bold text-pink-800 shrink-0">
                {spenderSummary.total > 0 ? Math.round((spenderSummary.toyeeba / spenderSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1 sm:mt-2 text-sm sm:text-2xl font-black text-slate-900 leading-tight truncate">
              {formatAmount(spenderSummary.toyeeba)}
            </p>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-400">Toyeeba paid</p>
          </button>

          {/* Card 5: Nida's Share */}
          <button
            type="button"
            onClick={() => setFilterSpender((p) => (p === 'Nida' ? 'all' : 'Nida'))}
            className={`text-left rounded-xl sm:rounded-2xl ios-glass-card p-2 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterSpender === 'Nida' ? 'ring-2 ring-purple-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0">
                <SpenderIcon spender="Nida" size={14} className="sm:w-5 sm:h-5 shrink-0" />
                <span className="truncate">Nida</span>
              </span>
              <span className="rounded-full bg-purple-100 px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[10px] font-bold text-purple-800 shrink-0">
                {spenderSummary.total > 0 ? Math.round((spenderSummary.nida / spenderSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1 sm:mt-2 text-sm sm:text-2xl font-black text-slate-900 leading-tight truncate">
              {formatAmount(spenderSummary.nida)}
            </p>
            <p className="hidden sm:block mt-0.5 text-xs text-purple-600 font-medium">Child&apos;s expenses</p>
          </button>

          {/* Card 6: Parents' Share */}
          <button
            type="button"
            onClick={() => setFilterSpender((p) => (p === 'Parents' ? 'all' : 'Parents'))}
            className={`text-left rounded-xl sm:rounded-2xl ios-glass-card p-2 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterSpender === 'Parents' ? 'ring-2 ring-amber-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0">
                <SpenderIcon spender="Parents" size={14} className="sm:w-5 sm:h-5 shrink-0" />
                <span className="truncate">Parents</span>
              </span>
              <span className="rounded-full bg-amber-100 px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[10px] font-bold text-amber-800 shrink-0">
                {spenderSummary.total > 0 ? Math.round((spenderSummary.parents / spenderSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1 sm:mt-2 text-sm sm:text-2xl font-black text-slate-900 leading-tight truncate">
              {formatAmount(spenderSummary.parents)}
            </p>
            <p className="hidden sm:block mt-0.5 text-xs text-amber-700 font-medium">Parents&apos; expenses</p>
          </button>
        </div>

        {/* Compact Cross-Module Cashflow & Loans Overview Strip */}
        {(monthIncomeTotal > 0 || loanNetDue.payable > 0 || loanNetDue.receivable > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl sm:rounded-2xl ios-glass-card px-3 py-1.5 sm:px-4 sm:py-2.5 text-[11px] sm:text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {monthIncomeTotal > 0 && (
                <>
                  <Link
                    href="/income"
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-emerald-700 transition"
                  >
                    <TrendingUp size={14} className="text-emerald-600" />
                    <span>Income:</span>
                    <strong className="text-emerald-700">{formatAmount(monthIncomeTotal)}</strong>
                  </Link>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                    <span>Net Cashflow:</span>
                    <strong
                      className={
                        monthIncomeTotal - spenderSummary.total >= 0
                          ? 'text-teal-700'
                          : 'text-rose-600'
                      }
                    >
                      {monthIncomeTotal - spenderSummary.total >= 0 ? '+' : '-'}
                      {formatAmount(Math.abs(monthIncomeTotal - spenderSummary.total))}
                    </strong>
                  </span>
                </>
              )}
              {(loanNetDue.payable > 0 || loanNetDue.receivable > 0) && (
                <Link
                  href="/loans"
                  className="inline-flex items-center gap-2 font-semibold text-slate-600 hover:text-teal-700 transition"
                >
                  <HandCoins size={14} className="text-amber-600" />
                  {loanNetDue.receivable > 0 && (
                    <span>
                      To Receive: <strong className="text-emerald-700">{formatAmount(loanNetDue.receivable)}</strong>
                    </span>
                  )}
                  {loanNetDue.payable > 0 && (
                    <span>
                      To Pay: <strong className="text-rose-600">{formatAmount(loanNetDue.payable)}</strong>
                    </span>
                  )}
                </Link>
              )}
            </div>
            {filterSpender !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterSpender('all')}
                className="rounded-lg bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-700 hover:bg-teal-100 transition"
              >
                Filtered: {filterSpender} ✕
              </button>
            )}
          </div>
        )}

        {/* Content Body Based on Mobile Tab or Desktop View */}
        {/* On desktop (sm/md/lg), show Budget & Charts side-by-side */}
        <div className="hidden sm:grid sm:grid-cols-2 gap-6">
          <BudgetCard
            totalSpent={spenderSummary.total}
            budgetLimit={currentBudget}
            onUpdateBudget={handleUpdateBudget}
          />
          <CategoryBreakdownChart categories={categorySummary} />
        </div>

        {/* Mobile View: Tab Content Switcher */}
        <div className="sm:hidden">
          {mobileTab === 'budget' && (
            <div className="space-y-4">
              <BudgetCard
                totalSpent={spenderSummary.total}
                budgetLimit={currentBudget}
                onUpdateBudget={handleUpdateBudget}
              />
            </div>
          )}

          {mobileTab === 'analytics' && (
            <div className="space-y-4">
              <CategoryBreakdownChart categories={categorySummary} />
            </div>
          )}

          {mobileTab === 'categories' && (
            <div className="rounded-2xl ios-glass-card p-5 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                <SlidersHorizontal size={24} />
              </div>
              <h3 className="text-base font-bold text-slate-900">Custom Categories</h3>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Add, customize, and edit expense categories according to your family needs.
              </p>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(true)}
                className="rounded-2xl bg-teal-600 px-5 py-3 text-xs font-bold text-white shadow-md shadow-teal-600/30 hover:bg-teal-700 active:scale-95 transition"
              >
                Open Category Manager
              </button>
            </div>
          )}

          {mobileTab === 'pdf' && (
            <div className="rounded-2xl ios-glass-card p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Download Statements</h3>
                <p className="text-xs text-slate-500">
                  Export high-resolution PDF statements formatted for mobile and printing.
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => downloadMonthlyCostPdf(currentMonthId, monthEntries, categories)}
                  disabled={monthEntries.length === 0}
                  className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:bg-slate-100 active:scale-98 disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                      <Download size={20} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        {monthLabel(currentMonthId)} Statement
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {monthEntries.length} items • {formatAmount(spenderSummary.total)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-teal-600">Download</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadAnnualCostPdf(selectedYear, entries, categories)}
                  disabled={entries.length === 0}
                  className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:bg-slate-100 active:scale-98 disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700">
                      <Calendar size={20} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Full Year {selectedYear} Statement
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        All 12 months comprehensive ledger
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-cyan-600">Download</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Expenses List View (Shown on Desktop always, on Mobile when on 'expenses' tab) */}
        {(mobileTab === 'expenses' || typeof window === 'undefined') && (
          <div className="space-y-2 sm:space-y-3">
            {/* Search, Filter Pills & View Mode Toggle */}
            <div className="rounded-2xl sm:rounded-3xl ios-glass-card p-2 sm:p-4 space-y-1.5 sm:space-y-3">
              {/* Top Search & Toggle Row */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search expenses..."
                    className="w-full rounded-xl sm:rounded-2xl border border-slate-200 bg-slate-50 py-1.5 sm:py-2.5 pl-8 sm:pl-9 pr-3 text-xs sm:text-sm text-slate-800 outline-none focus:border-teal-500 focus:bg-white transition"
                  />
                </div>

                {/* View Mode Switcher (Card vs Table) */}
                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                      viewMode === 'cards'
                        ? 'bg-white text-teal-700 shadow-xs'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                    title="Card View (Mobile Optimized)"
                  >
                    <LayoutGrid size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                      viewMode === 'table'
                        ? 'bg-white text-teal-700 shadow-xs'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                    title="Table View"
                  >
                    <List size={16} />
                  </button>
                </div>
              </div>

              {/* Horizontal Scrollable Category Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 sm:py-1">
                <button
                  type="button"
                  onClick={() => setFilterCategory('all')}
                  className={`rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                    filterCategory === 'all'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All ({monthEntries.length})
                </button>
                {filterCategories.map((c) => {
                  const count = monthCategoryUsageCounts.get(c.id) || 0;
                  if (count === 0 && filterCategory !== c.id) return null;
                  const isSelected = filterCategory === c.id;
                  const name = c.englishLabel || c.label.split('(')[0].trim();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFilterCategory(c.id)}
                      className={`flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                        isSelected
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      <span>{name}</span>
                      <span className="opacity-70 text-[10px]">({count})</span>
                    </button>
                  );
                })}
              </div>

              {/* Spender Segmented Filter */}
              <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                  Spender:
                </span>
                {(['all', 'Shared', 'Masum', 'Toyeeba', 'Nida', 'Parents'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setFilterSpender(s)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition active:scale-95 ${
                      filterSpender === s
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {s !== 'all' && <SpenderIcon spender={s} size={16} />}
                    <span>{s === 'all' ? 'Everyone' : s}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Expenses Display: Cards or Table */}
            {displayedEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl sm:rounded-3xl ios-glass-card p-12 text-center">
                <div className="h-12 w-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3">
                  <Receipt size={24} />
                </div>
                <h3 className="text-base font-bold text-slate-800">No expenses found</h3>
                <p className="mt-1 text-xs text-slate-400 max-w-xs">
                  {searchQuery || filterCategory !== 'all' || filterSpender !== 'all'
                    ? 'Try clearing the search or category filter.'
                    : 'Click the + button to add the first expense for this month.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setIsExpenseModalOpen(true);
                  }}
                  className="mt-4 flex items-center gap-1.5 rounded-2xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700 active:scale-95 transition"
                >
                  <Plus size={16} /> Add Expense
                </button>
              </div>
            ) : viewMode === 'cards' ? (
              /* Mobile Compact Cards Grouped by Date Row */
              <div className="space-y-4">
                {groupedEntriesByDate.map((group) => (
                  <div key={group.date} className="space-y-1.5">
                    {/* Date Row Header: Date, Item Count & Daily Total */}
                    <div className="flex items-center justify-between px-2 pt-1 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-slate-700">
                        <Calendar size={13} className="text-teal-600" />
                        <span>{formatDateLabel(group.date)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        <span className="text-slate-400">
                          {group.entries.length} {group.entries.length === 1 ? 'item' : 'items'}
                        </span>
                        <span>•</span>
                        <span className="font-extrabold text-teal-800">
                          {formatAmount(group.totalAmount)}
                        </span>
                      </div>
                    </div>

                    {/* Expenses for this date */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-2.5">
                      {group.entries.map((entry) => (
                        <MobileExpenseCard
                          key={entry.id}
                          entry={entry}
                          category={catMap.get(entry.category)}
                          onEdit={(it) => {
                            setEditingExpense(it);
                            setIsExpenseModalOpen(true);
                          }}
                          onDelete={handleDeleteExpense}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Desktop Table View */
              <div className="rounded-2xl sm:rounded-3xl ios-glass-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 text-slate-500 font-bold border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Expense Title</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Spender</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {displayedEntries.map((entry) => {
                        const cat = catMap.get(entry.category) || {
                          label: entry.category,
                          englishLabel: entry.category,
                          color: '#64748b',
                        };

                        return (
                          <tr key={entry.id} className="hover:bg-slate-50/60 transition">
                            <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                              {entry.date}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-slate-900">{entry.title}</p>
                              {entry.note && (
                                <p className="text-[11px] text-slate-400 truncate max-w-xs">
                                  {entry.note}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                                style={{
                                  backgroundColor: `${cat.color}15`,
                                  color: cat.color,
                                }}
                              >
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: cat.color }}
                                />
                                <span>{cat.englishLabel || cat.label.split('(')[0].trim()}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${getSpenderBadgeClass(entry.spentBy)}`}
                              >
                                <SpenderIcon spender={entry.spentBy} size={15} />
                                <span>{entry.spentBy}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                              {entry.paymentMethod}
                            </td>
                            <td className="py-3 px-4 text-right font-black text-slate-900 whitespace-nowrap">
                              {formatAmount(entry.amount)}
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpense(entry);
                                    setIsExpenseModalOpen(true);
                                  }}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                                  title="Edit"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteExpense(entry.id)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                  title="Delete"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Floating Liquid-Glass Action Button (+) for instant 1-thumb add on mobile */}
      <button
        type="button"
        onClick={() => {
          setEditingExpense(null);
          setIsExpenseModalOpen(true);
        }}
        className="sm:hidden fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-teal-500/90 to-cyan-600/90 text-white backdrop-blur-xl ring-1 ring-white/60 shadow-[0_12px_28px_-6px_rgba(13,148,136,0.55),inset_0_1px_1px_rgba(255,255,255,0.65)] transition active:scale-90"
        title="Add Expense"
      >
        <Plus size={28} />
      </button>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={mobileTab}
        onChangeTab={(tab) => {
          if (tab === 'categories') {
            setIsCategoryModalOpen(true);
          } else {
            setMobileTab(tab);
          }
        }}
        expenseCount={monthEntries.length}
      />

      {/* Expense Modal (Add / Edit) with Mobile Bottom Sheet Animation */}
      <ExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        onAddCategory={handleAddCategory}
        initialData={editingExpense}
        categories={modalCategories}
        currentMonthId={currentMonthId}
        titleSuggestions={titleSuggestions}
      />

      {/* Category Customizer Modal */}
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onAddCategory={handleAddCategory}
        onDeleteCategory={handleDeleteCategory}
        onRenameCategory={handleRenameCategory}
        onMergeCategory={handleMergeCategory}
        categoryCounts={totalCategoryUsageCounts}
      />
    </div>
  );
}
