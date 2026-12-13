'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  Plus,
  Download,
  Calendar,
  Search,
  Trash2,
  Edit2,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Wallet,
  LayoutGrid,
  List,
  Receipt,
  HandCoins,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  PiggyBank,
} from 'lucide-react';
import {
  IncomeEntry,
  IncomeEarnerType,
  PaymentMethodType,
} from '@/lib/types';
import {
  MONTHS,
  YEARS,
  DEFAULT_INCOME_CATEGORIES,
} from '@/lib/constants';
import {
  formatAmount,
  getCurrentYearMonth,
  getPrevMonthId,
  monthLabel,
  buildIncomeSummary,
  buildCategorySummary,
  countCategoriesByUsage,
  sortCategoriesByUsage,
  buildExpenseTitleSuggestions,
  formatDateLabel,
  getSpenderBadgeClass,
} from '@/lib/utils';
import { getSupabaseClient, isCloudEnabled } from '@/lib/supabase';
import { downloadMonthlyIncomePdf, downloadAnnualIncomePdf } from '@/lib/pdf';
import { CategoryBreakdownChart } from '@/components/CategoryBreakdownChart';
import { IncomeModal } from '@/components/IncomeModal';
import { IncomeCard } from '@/components/IncomeCard';
import { SpenderIcon } from '@/components/SpenderIcon';

const STORAGE_INCOME = 'cost-income-v1';
const STORAGE_EXPENSES_CACHE = 'cost-entries-v1';
const STORAGE_INCOME_MIGRATED = 'cost-income-migrated-v1';

const supabase = getSupabaseClient();

function formatCloudIncomeRow(item: any): IncomeEntry {
  return {
    id: String(item.id),
    monthId: String(item.month_id),
    date: String(item.date).slice(0, 10),
    title: String(item.title),
    amount: Number(item.amount) || 0,
    category: String(item.category || 'salary'),
    earnedBy: (item.earned_by as IncomeEarnerType) || 'Masum',
    paymentMethod: (item.payment_method as PaymentMethodType) || 'Bank Transfer',
    note: String(item.note || ''),
    createdAt: item.created_at || new Date().toISOString(),
  };
}

export default function IncomePage() {
  const currentYM = getCurrentYearMonth();
  const [selectedYear, setSelectedYear] = useState(currentYM.year);
  const [selectedMonth, setSelectedMonth] = useState(currentYM.month);

  const [entries, setEntries] = useState<IncomeEntry[]>([]);
  const [monthExpensesTotal, setMonthExpensesTotal] = useState<number>(0);
  const [userName, setUserName] = useState('Admin');
  const [isLoaded, setIsLoaded] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(!isCloudEnabled);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const isFetchingRef = useRef(false);

  // Filters & View Mode
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterEarner, setFilterEarner] = useState<string>('all');

  // Modal
  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<IncomeEntry | null>(null);

  const currentMonthId = `${selectedYear}-${selectedMonth}`;
  const categories = DEFAULT_INCOME_CATEGORIES;

  // Adapt view mode cleanly on resize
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

  const persistIncome = useCallback((next: IncomeEntry[]) => {
    setEntries(next);
    try {
      localStorage.setItem(STORAGE_INCOME, JSON.stringify(next));
    } catch {}
  }, []);

  // Fetch matching month's expense total for Net Savings insight
  const refreshMonthExpensesTotal = useCallback(async (monthId: string) => {
    try {
      if (isCloudEnabled && supabase) {
        const { data, error } = await supabase
          .from('expense_entries')
          .select('amount, month_id, date')
          .eq('month_id', monthId);
        if (!error && data) {
          const sum = data.reduce((acc, row: any) => acc + (Number(row.amount) || 0), 0);
          setMonthExpensesTotal(sum);
          return;
        }
      }
      const cached = localStorage.getItem(STORAGE_EXPENSES_CACHE);
      if (cached) {
        const parsed = JSON.parse(cached) as Array<{ monthId?: string; date?: string; amount?: number }>;
        const sum = parsed
          .filter((e) => e.monthId === monthId || (e.date || '').startsWith(monthId))
          .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
        setMonthExpensesTotal(sum);
      }
    } catch {}
  }, []);

  useEffect(() => {
    refreshMonthExpensesTotal(currentMonthId);
  }, [currentMonthId, refreshMonthExpensesTotal]);

  // Fetch Cloud Income Data
  const fetchCloudIncome = useCallback(async (showSpinner = false) => {
    if (!isCloudEnabled || !supabase) return false;
    if (isFetchingRef.current) return true;
    isFetchingRef.current = true;
    if (showSpinner) setIsSyncing(true);

    try {
      const { data, error } = await supabase
        .from('income_entries')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error || !data) {
        setUsingLocalFallback(true);
        if (error?.code !== 'PGRST205') {
          setSyncError(error?.message || 'Unable to sync income with cloud.');
        }
        return false;
      }

      let formatted: IncomeEntry[] = data.map(formatCloudIncomeRow);

      // One-time migration if user added local income entries before creating the cloud table
      const alreadyMigrated = localStorage.getItem(STORAGE_INCOME_MIGRATED);
      if (!alreadyMigrated) {
        if (formatted.length === 0) {
          const saved = localStorage.getItem(STORAGE_INCOME);
          if (saved) {
            try {
              const localList: IncomeEntry[] = JSON.parse(saved);
              if (localList.length > 0) {
                const payload = localList.map((e) => ({
                  id: e.id,
                  month_id: e.monthId,
                  date: e.date,
                  title: e.title,
                  amount: e.amount,
                  category: e.category,
                  earned_by: e.earnedBy,
                  payment_method: e.paymentMethod,
                  note: e.note || '',
                }));
                const { error: migrateErr } = await supabase.from('income_entries').upsert(payload);
                if (!migrateErr) {
                  formatted = localList;
                }
              }
            } catch {}
          }
        }
        localStorage.setItem(STORAGE_INCOME_MIGRATED, '1');
      }

      persistIncome(formatted);
      setUsingLocalFallback(false);
      setSyncError(null);
      return true;
    } catch (e: any) {
      console.error('Cloud income fetch failed:', e);
      setUsingLocalFallback(true);
      setSyncError(e?.message || 'Cloud sync failed.');
      return false;
    } finally {
      isFetchingRef.current = false;
      if (showSpinner) setIsSyncing(false);
    }
  }, [persistIncome]);

  // Initialize Data
  useEffect(() => {
    const initData = async () => {
      const saved = localStorage.getItem(STORAGE_INCOME);
      if (saved) {
        try {
          setEntries(JSON.parse(saved));
          setIsLoaded(true);
        } catch {}
      }

      if (isCloudEnabled && supabase) {
        await fetchCloudIncome();
      }
      setIsLoaded(true);
    };

    initData();
  }, [fetchCloudIncome]);

  // Realtime sync + mobile wake-up/visibility listeners + visible fallback poll
  useEffect(() => {
    if (!isCloudEnabled || !supabase) return;

    const channel = supabase
      .channel('cost-tracker-income-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'income_entries' },
        (payload) => {
          if (payload.eventType === 'DELETE' && payload.old?.id) {
            const deletedId = String(payload.old.id);
            setEntries((prev) => {
              const next = prev.filter((item) => item.id !== deletedId);
              localStorage.setItem(STORAGE_INCOME, JSON.stringify(next));
              return next;
            });
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const updatedRow = formatCloudIncomeRow(payload.new);
            setEntries((prev) => {
              const next = prev.some((item) => item.id === updatedRow.id)
                ? prev.map((item) => (item.id === updatedRow.id ? updatedRow : item))
                : [updatedRow, ...prev];
              localStorage.setItem(STORAGE_INCOME, JSON.stringify(next));
              return next;
            });
          } else if (payload.eventType === 'INSERT' && payload.new) {
            const insertedRow = formatCloudIncomeRow(payload.new);
            setEntries((prev) => {
              const next = prev.some((item) => item.id === insertedRow.id)
                ? prev.map((item) => (item.id === insertedRow.id ? insertedRow : item))
                : [insertedRow, ...prev];
              localStorage.setItem(STORAGE_INCOME, JSON.stringify(next));
              return next;
            });
          }
          fetchCloudIncome();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchCloudIncome();
        }
      });

    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchCloudIncome();
        refreshMonthExpensesTotal(currentMonthId);
      }
    };

    const syncImmediate = () => {
      fetchCloudIncome();
      refreshMonthExpensesTotal(currentMonthId);
    };

    window.addEventListener('focus', syncImmediate);
    window.addEventListener('pageshow', syncImmediate);
    window.addEventListener('online', syncImmediate);
    document.addEventListener('visibilitychange', syncWhenVisible);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchCloudIncome();
      }
    }, 8000);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', syncImmediate);
      window.removeEventListener('pageshow', syncImmediate);
      window.removeEventListener('online', syncImmediate);
      document.removeEventListener('visibilitychange', syncWhenVisible);
      window.clearInterval(pollInterval);
    };
  }, [fetchCloudIncome, refreshMonthExpensesTotal, currentMonthId]);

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

  // Current Month Income
  const monthEntries = useMemo(() => {
    return entries.filter(
      (e) => e.monthId === currentMonthId || (e.date || '').startsWith(currentMonthId)
    );
  }, [entries, currentMonthId]);

  // Filtered entries
  const displayedEntries = useMemo(() => {
    return monthEntries
      .filter((e) => {
        const matchSearch =
          !searchQuery.trim() ||
          e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.note.toLowerCase().includes(searchQuery.toLowerCase());
        const matchCat = filterCategory === 'all' || e.category === filterCategory;
        const matchEarner = filterEarner === 'all' || e.earnedBy === filterEarner;
        return matchSearch && matchCat && matchEarner;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [monthEntries, searchQuery, filterCategory, filterEarner]);

  const groupedEntriesByDate = useMemo(() => {
    const groups: Record<string, IncomeEntry[]> = {};
    for (const entry of displayedEntries) {
      const d = entry.date || 'Unknown Date';
      if (!groups[d]) groups[d] = [];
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

  // Summaries & Usage-Based Category Sorting
  const incomeSummary = useMemo(() => buildIncomeSummary(monthEntries), [monthEntries]);
  const prevMonthId = getPrevMonthId(currentMonthId);
  const prevTotalEarned = useMemo(() => {
    return entries
      .filter((e) => e.monthId === prevMonthId || (e.date || '').startsWith(prevMonthId))
      .reduce((sum, e) => sum + e.amount, 0);
  }, [entries, prevMonthId]);
  const incomeDeltaPct =
    prevTotalEarned > 0
      ? Math.round(((incomeSummary.total - prevTotalEarned) / prevTotalEarned) * 100)
      : null;

  const categorySummary = useMemo(
    () => buildCategorySummary(monthEntries, categories),
    [monthEntries, categories]
  );
  const netSavings = incomeSummary.total - monthExpensesTotal;

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const totalCategoryUsageCounts = useMemo(() => countCategoriesByUsage(entries), [entries]);
  const monthCategoryUsageCounts = useMemo(
    () => countCategoriesByUsage(monthEntries),
    [monthEntries]
  );

  const filterCategories = useMemo(
    () => sortCategoriesByUsage(categories, monthCategoryUsageCounts, totalCategoryUsageCounts),
    [categories, monthCategoryUsageCounts, totalCategoryUsageCounts]
  );
  const modalCategories = useMemo(
    () => sortCategoriesByUsage(categories, totalCategoryUsageCounts, monthCategoryUsageCounts),
    [categories, totalCategoryUsageCounts, monthCategoryUsageCounts]
  );
  const titleSuggestions = useMemo(() => buildExpenseTitleSuggestions(entries), [entries]);

  // Add / Edit Income
  const handleSaveIncome = async (data: Omit<IncomeEntry, 'id'>) => {
    if (editingIncome) {
      const targetId = editingIncome.id;
      const updated = entries.map((e) =>
        e.id === targetId ? { ...data, id: targetId } : e
      );
      persistIncome(updated);
      setEditingIncome(null);

      if (isCloudEnabled && supabase && !usingLocalFallback) {
        const { error } = await supabase
          .from('income_entries')
          .update({
            month_id: data.monthId,
            date: data.date,
            title: data.title,
            amount: data.amount,
            category: data.category,
            earned_by: data.earnedBy,
            payment_method: data.paymentMethod,
            note: data.note,
          })
          .eq('id', targetId);

        if (error) {
          setSyncError(`Failed to sync income update: ${error.message}`);
        } else {
          setSyncError(null);
        }
      }
    } else {
      const newEntry: IncomeEntry = {
        ...data,
        id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      const updated = [newEntry, ...entries];
      persistIncome(updated);

      if (isCloudEnabled && supabase && !usingLocalFallback) {
        const { error } = await supabase.from('income_entries').insert({
          id: newEntry.id,
          month_id: newEntry.monthId,
          date: newEntry.date,
          title: newEntry.title,
          amount: newEntry.amount,
          category: newEntry.category,
          earned_by: newEntry.earnedBy,
          payment_method: newEntry.paymentMethod,
          note: newEntry.note,
        });

        if (error) {
          setSyncError(`Failed to save income to cloud: ${error.message}`);
        } else {
          setSyncError(null);
        }
      }
    }
  };

  // Delete Income
  const handleDeleteIncome = async (id: string) => {
    if (!confirm('Are you sure you want to delete this income entry?')) return;
    const updated = entries.filter((e) => e.id !== id);
    persistIncome(updated);

    if (isCloudEnabled && supabase && !usingLocalFallback) {
      const { error } = await supabase.from('income_entries').delete().eq('id', id);
      if (error) {
        setSyncError(`Failed to delete from cloud: ${error.message}`);
      } else {
        setSyncError(null);
      }
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  };

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3 rounded-3xl ios-glass-card px-8 py-6">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
          <p className="text-sm font-semibold text-slate-700">Loading Income Tracker...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-900 pb-32 sm:pb-16">
      {/* Top Navbar with 3-way iOS Glass Switcher */}
      <header className="sticky top-0 z-30 ios-glass-header">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/20">
              <TrendingUp size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 truncate">
                  MT Finance
                </h1>
                {isCloudEnabled && !usingLocalFallback ? (
                  <button
                    type="button"
                    onClick={() => fetchCloudIncome(true)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 hover:bg-emerald-100 active:scale-95 transition"
                    title="Tap to sync now"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Cloud</span>
                    <span className="hidden sm:inline">Synced</span>
                    <RefreshCw size={10} className={isSyncing ? 'animate-spin' : ''} />
                  </button>
                ) : (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                    <span>Local</span>
                    <span className="hidden sm:inline">Only</span>
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate max-w-[120px] sm:max-w-none">
                Income • {monthLabel(currentMonthId)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* 3-Way Switcher: Expenses | Income | Loans */}
            <div className="flex items-center rounded-2xl bg-slate-900/[0.06] p-1 border border-white/70 backdrop-blur-md shadow-xs">
              <Link
                href="/"
                className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 active:scale-95 transition min-h-[38px] sm:min-h-[40px]"
                title="Expenses Ledger"
              >
                <Receipt size={17} className="shrink-0 text-slate-500" strokeWidth={2} />
                <span className="hidden min-[520px]:inline">Expenses</span>
              </Link>
              <span
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/90 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-emerald-700 shadow-xs ring-1 ring-white transition min-h-[38px] sm:min-h-[40px]"
                title="Income Tracker"
              >
                <TrendingUp size={17} className="shrink-0 text-emerald-600" strokeWidth={2.4} />
                <span className="hidden min-[520px]:inline">Income</span>
              </span>
              <Link
                href="/loans"
                className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 active:scale-95 transition min-h-[38px] sm:min-h-[40px]"
                title="Loans Tracker"
              >
                <HandCoins size={17} className="shrink-0 text-slate-500" strokeWidth={2} />
                <span className="hidden min-[520px]:inline">Loans</span>
              </Link>
            </div>

            <div className="hidden md:flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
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

      <main className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* Sync Error Alert */}
        {syncError && !usingLocalFallback && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="text-rose-600 shrink-0" />
              <span>{syncError}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchCloudIncome(true)}
              className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 transition"
            >
              Retry Sync
            </button>
          </div>
        )}

        {/* Supabase Cloud Sync Setup Banner */}
        {usingLocalFallback && isCloudEnabled && (
          <div className="rounded-2xl border border-amber-200/90 bg-amber-50/90 p-3.5 sm:p-4 text-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white mt-0.5">
                <AlertCircle size={18} />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                  Supabase Cloud Sync Pending for Income
                </h4>
                <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5">
                  The <code className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-mono font-bold">income_entries</code> table hasn&apos;t been created in your Supabase project yet. Data is saved locally on this device. Run this SQL once in Supabase SQL Editor to enable real-time Phone ↔ Laptop sync.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const sql = `create table if not exists public.income_entries (
  id text primary key,
  month_id text not null,
  date text not null,
  title text not null,
  amount numeric(12, 2) not null default 0,
  category text not null default 'salary',
  earned_by text not null default 'Masum',
  payment_method text not null default 'Bank Transfer',
  note text default '',
  created_at timestamptz default now() not null
);

create index if not exists idx_income_month on public.income_entries(month_id, date desc);
create index if not exists idx_income_category on public.income_entries(category);
create index if not exists idx_income_earned_by on public.income_entries(earned_by);

alter table public.income_entries enable row level security;

create policy "Allow all operations on income_entries"
  on public.income_entries for all
  using (true)
  with check (true);

alter publication supabase_realtime add table public.income_entries;`;
                navigator.clipboard.writeText(sql);
                setCopiedSql(true);
                setTimeout(() => setCopiedSql(false), 3000);
              }}
              className="shrink-0 flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 active:scale-95 transition"
            >
              {copiedSql ? (
                <>
                  <Check size={14} className="text-white" />
                  <span>Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy SQL Script</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Month Selector Bar & Desktop Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl sm:rounded-3xl ios-glass-card p-3 sm:p-4">
          <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 transition"
              title="Previous Month"
            >
              <ChevronLeft size={20} />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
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
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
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
              className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 transition"
              title="Next Month"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingIncome(null);
                setIsIncomeModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-98"
            >
              <Plus size={16} />
              <span>Add Income</span>
            </button>

            <button
              type="button"
              onClick={() => downloadMonthlyIncomePdf(currentMonthId, monthEntries, categories)}
              disabled={monthEntries.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition active:scale-98 disabled:opacity-50"
            >
              <Download size={14} className="text-emerald-600" />
              <span>Month PDF</span>
            </button>

            <button
              type="button"
              onClick={() => downloadAnnualIncomePdf(selectedYear, entries)}
              disabled={entries.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition active:scale-98 disabled:opacity-50"
            >
              <Calendar size={14} className="text-teal-600" />
              <span>Year PDF</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
          {/* Card 1: Total Income */}
          <button
            type="button"
            onClick={() => setFilterEarner('all')}
            className={`text-left rounded-2xl ios-glass-card p-3.5 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterEarner === 'all' ? 'ring-2 ring-emerald-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Income
              </span>
              <div className="rounded-xl bg-emerald-50 p-1.5 sm:p-2 text-emerald-600">
                <Wallet size={16} />
              </div>
            </div>
            <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-black text-emerald-700 leading-tight">
              {formatAmount(incomeSummary.total)}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 flex-wrap text-[10px] sm:text-xs text-slate-400">
              <span>{monthEntries.length} {monthEntries.length === 1 ? 'entry' : 'entries'}</span>
              {incomeDeltaPct !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold ${
                    incomeDeltaPct > 0
                      ? 'bg-emerald-50 text-emerald-700'
                      : incomeDeltaPct < 0
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {incomeDeltaPct > 0 ? `+${incomeDeltaPct}%` : `${incomeDeltaPct}%`} vs prev
                </span>
              )}
            </div>
          </button>

          {/* Card 2: Masum */}
          <button
            type="button"
            onClick={() => setFilterEarner((p) => (p === 'Masum' ? 'all' : 'Masum'))}
            className={`text-left rounded-2xl ios-glass-card p-3.5 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterEarner === 'Masum' ? 'ring-2 ring-teal-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                <SpenderIcon spender="Masum" size={20} />
                <span>Masum</span>
              </span>
              <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-teal-800">
                {incomeSummary.total > 0 ? Math.round((incomeSummary.masum / incomeSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-black text-slate-900 leading-tight">
              {formatAmount(incomeSummary.masum)}
            </p>
            <p className="mt-0.5 text-[10px] sm:text-xs text-slate-400">Masum earned</p>
          </button>

          {/* Card 3: Toyeeba */}
          <button
            type="button"
            onClick={() => setFilterEarner((p) => (p === 'Toyeeba' ? 'all' : 'Toyeeba'))}
            className={`text-left rounded-2xl ios-glass-card p-3.5 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterEarner === 'Toyeeba' ? 'ring-2 ring-pink-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                <SpenderIcon spender="Toyeeba" size={20} />
                <span>Toyeeba</span>
              </span>
              <span className="rounded-full bg-pink-100 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-pink-800">
                {incomeSummary.total > 0 ? Math.round((incomeSummary.toyeeba / incomeSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-black text-slate-900 leading-tight">
              {formatAmount(incomeSummary.toyeeba)}
            </p>
            <p className="mt-0.5 text-[10px] sm:text-xs text-slate-400">Toyeeba earned</p>
          </button>

          {/* Card 4: Shared */}
          <button
            type="button"
            onClick={() => setFilterEarner((p) => (p === 'Shared' ? 'all' : 'Shared'))}
            className={`text-left rounded-2xl ios-glass-card p-3.5 sm:p-5 transition hover:brightness-[1.02] active:scale-[0.98] ${
              filterEarner === 'Shared' ? 'ring-2 ring-indigo-500/70' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                <SpenderIcon spender="Shared" size={20} />
                <span>Shared</span>
              </span>
              <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-indigo-800">
                {incomeSummary.total > 0 ? Math.round((incomeSummary.shared / incomeSummary.total) * 100) : 0}%
              </span>
            </div>
            <p className="mt-1.5 sm:mt-2 text-lg sm:text-2xl font-black text-slate-900 leading-tight">
              {formatAmount(incomeSummary.shared)}
            </p>
            <p className="mt-0.5 text-[10px] sm:text-xs text-slate-400">Joint income</p>
          </button>

          {/* Card 5: Net Monthly Savings (Income - Expenses) */}
          <div className="rounded-2xl ios-glass-card p-3.5 sm:p-5 col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                Net Savings
              </span>
              <div className={`rounded-xl p-1.5 sm:p-2 ${
                netSavings >= 0 ? 'bg-teal-50 text-teal-600' : 'bg-rose-50 text-rose-600'
              }`}>
                <PiggyBank size={16} />
              </div>
            </div>
            <p className={`mt-1.5 sm:mt-2 text-lg sm:text-2xl font-black leading-tight ${
              netSavings >= 0 ? 'text-teal-700' : 'text-rose-600'
            }`}>
              {netSavings >= 0 ? '+' : '-'}{formatAmount(Math.abs(netSavings))}
            </p>
            <p className="mt-0.5 text-[10px] sm:text-xs text-slate-400">
              After {formatAmount(monthExpensesTotal)} spent
            </p>
          </div>
        </div>

        {/* Income Breakdown Chart */}
        {categorySummary.length > 0 && (
          <CategoryBreakdownChart categories={categorySummary} />
        )}

        {/* Search, Filter Chips & View Mode Toggle */}
        <div className="rounded-2xl sm:rounded-3xl ios-glass-card p-3 sm:p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search income by source or note..."
                className="w-full rounded-xl sm:rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs sm:text-sm text-slate-800 outline-none focus:border-emerald-500 focus:bg-white transition"
              />
            </div>

            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  viewMode === 'cards'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="Card View"
              >
                <LayoutGrid size={16} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  viewMode === 'table'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="Table View"
              >
                <List size={16} />
              </button>
            </div>
          </div>

          {/* Most-Used Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            <button
              type="button"
              onClick={() => setFilterCategory('all')}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                filterCategory === 'all'
                  ? 'bg-emerald-600 text-white shadow-xs'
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
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-xs'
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

          {/* Earner Segmented Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              Earner:
            </span>
            {(['all', 'Masum', 'Toyeeba', 'Shared'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFilterEarner(s)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition active:scale-95 ${
                  filterEarner === s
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

        {/* Income Entries Display */}
        {displayedEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl sm:rounded-3xl ios-glass-card p-12 text-center">
            <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
              <TrendingUp size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-800">No income records found</h3>
            <p className="mt-1 text-xs text-slate-400 max-w-xs">
              {searchQuery || filterCategory !== 'all' || filterEarner !== 'all'
                ? 'Try clearing the search or filter.'
                : 'Click the + button to log your first income entry for this month.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingIncome(null);
                setIsIncomeModalOpen(true);
              }}
              className="mt-4 flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-95 transition"
            >
              <Plus size={16} /> Add Income
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="space-y-4">
            {groupedEntriesByDate.map((group) => (
              <div key={group.date} className="space-y-1.5">
                <div className="flex items-center justify-between px-2 pt-1 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-slate-700">
                    <Calendar size={13} className="text-emerald-600" />
                    <span>{formatDateLabel(group.date)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <span className="text-slate-400">
                      {group.entries.length} {group.entries.length === 1 ? 'item' : 'items'}
                    </span>
                    <span>•</span>
                    <span className="font-extrabold text-emerald-700">
                      +{formatAmount(group.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-2.5">
                  {group.entries.map((entry) => (
                    <IncomeCard
                      key={entry.id}
                      entry={entry}
                      category={catMap.get(entry.category)}
                      onEdit={(it) => {
                        setEditingIncome(it);
                        setIsIncomeModalOpen(true);
                      }}
                      onDelete={handleDeleteIncome}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl sm:rounded-3xl ios-glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 font-bold border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Income Source</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Earned By</th>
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
                      color: '#10b981',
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
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${getSpenderBadgeClass(entry.earnedBy)}`}
                          >
                            <SpenderIcon spender={entry.earnedBy} size={15} />
                            <span>{entry.earnedBy}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {entry.paymentMethod}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-emerald-700 whitespace-nowrap">
                          +{formatAmount(entry.amount)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIncome(entry);
                                setIsIncomeModalOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                              title="Edit"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteIncome(entry.id)}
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
      </main>

      {/* Mobile Floating Liquid-Glass Add Button */}
      <button
        type="button"
        onClick={() => {
          setEditingIncome(null);
          setIsIncomeModalOpen(true);
        }}
        className="sm:hidden fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/90 to-teal-600/90 text-white backdrop-blur-xl ring-1 ring-white/60 shadow-[0_12px_28px_-6px_rgba(16,185,129,0.55),inset_0_1px_1px_rgba(255,255,255,0.65)] transition active:scale-90"
        title="Add Income"
      >
        <Plus size={28} />
      </button>

      {/* Mobile Floating iPhone Glass Dock */}
      <nav className="sm:hidden fixed bottom-3 left-3 right-3 z-40 rounded-[28px] ios-glass-dock px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-around">
          <Link
            href="/"
            className="flex min-w-[56px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-slate-600 hover:text-slate-900 active:scale-90 transition"
          >
            <Receipt size={20} />
            <span className="mt-1 text-[10px] tracking-tight">Expenses</span>
          </Link>

          <div className="flex min-w-[56px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 bg-white/80 text-emerald-700 font-bold shadow-xs ring-1 ring-white active:scale-90 transition">
            <TrendingUp size={20} strokeWidth={2.5} className="scale-105" />
            <span className="mt-1 text-[10px] tracking-tight">Income</span>
          </div>

          <Link
            href="/loans"
            className="flex min-w-[56px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-slate-600 hover:text-slate-900 active:scale-90 transition"
          >
            <HandCoins size={20} />
            <span className="mt-1 text-[10px] tracking-tight">Loans</span>
          </Link>

          <button
            type="button"
            onClick={() => downloadMonthlyIncomePdf(currentMonthId, monthEntries, categories)}
            disabled={monthEntries.length === 0}
            className="flex min-w-[56px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-slate-600 hover:text-slate-900 active:scale-90 transition disabled:opacity-40"
          >
            <Download size={20} />
            <span className="mt-1 text-[10px] tracking-tight">PDF</span>
          </button>
        </div>
      </nav>

      {/* Add / Edit Income Modal */}
      <IncomeModal
        isOpen={isIncomeModalOpen}
        onClose={() => {
          setIsIncomeModalOpen(false);
          setEditingIncome(null);
        }}
        onSave={handleSaveIncome}
        initialData={editingIncome}
        categories={modalCategories}
        currentMonthId={currentMonthId}
        titleSuggestions={titleSuggestions}
      />
    </div>
  );
}

