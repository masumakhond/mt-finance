'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  HandCoins,
  Plus,
  Download,
  Search,
  LogOut,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Receipt,
  ArrowLeftRight,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { LoanEntry, LoanPayment, LoanType, LoanStatus } from '@/lib/types';
import { formatAmount, buildLoanSummary, getLoanDueStatus, getLoanRemaining, isLoanSettled } from '@/lib/utils';
import { getSupabaseClient, isCloudEnabled } from '@/lib/supabase';
import { downloadLoanStatementPdf } from '@/lib/pdf';
import { LoanCard } from '@/components/LoanCard';
import { LoanModal } from '@/components/LoanModal';
import { RecordPaymentModal } from '@/components/RecordPaymentModal';
import { LoanDetailsModal } from '@/components/LoanDetailsModal';

const STORAGE_LOANS = 'cost-loans-v1';
const STORAGE_LOANS_MIGRATED = 'cost-loans-migrated-v2';

const supabase = getSupabaseClient();

function formatCloudLoanRow(item: any): LoanEntry {
  return {
    id: String(item.id),
    type: item.type as LoanType,
    personName: String(item.person_name),
    amount: Number(item.amount) || 0,
    paidAmount: Number(item.paid_amount) || 0,
    date: String(item.date).slice(0, 10),
    dueDate: item.due_date ? String(item.due_date).slice(0, 10) : undefined,
    paymentMethod: item.payment_method ? String(item.payment_method) : undefined,
    note: item.note ? String(item.note) : undefined,
    status: (item.status as LoanStatus) || 'active',
    payments: Array.isArray(item.payments) ? item.payments : [],
    createdAt: item.created_at || new Date().toISOString(),
  };
}

// Initial sample loans if empty
const SAMPLE_LOANS: LoanEntry[] = [
  {
    id: 'loan-sample-1',
    type: 'lent',
    personName: 'Tanvir Hossain',
    amount: 15000,
    paidAmount: 5000,
    date: '2026-11-10',
    dueDate: '2026-12-15',
    note: 'Emergency personal loan, promised by mid-December',
    paymentMethod: 'bKash',
    status: 'partial',
    payments: [
      { id: 'pay-1', date: '2026-11-20', amount: 5000, note: '1st installment via bKash' },
    ],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'loan-sample-2',
    type: 'borrowed',
    personName: 'Rahim Uddin (Uncle)',
    amount: 25000,
    paidAmount: 0,
    date: '2026-11-05',
    dueDate: '2026-12-30',
    note: 'For home renovation advances',
    paymentMethod: 'Bank Transfer',
    status: 'active',
    payments: [],
    createdAt: new Date().toISOString(),
  },
];

export default function LoansPage() {
  const [loans, setLoans] = useState<LoanEntry[]>([]);
  const [userName, setUserName] = useState('Admin');
  const [isLoaded, setIsLoaded] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(!isCloudEnabled);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const isFetchingRef = useRef(false);

  // Filters
  const [typeFilter, setTypeFilter] = useState<'all' | 'lent' | 'borrowed' | 'settled'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanEntry | null>(null);

  const [paymentLoan, setPaymentLoan] = useState<LoanEntry | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const [detailsLoan, setDetailsLoan] = useState<LoanEntry | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Persist local cache cleanly
  const persistLoans = useCallback((next: LoanEntry[]) => {
    setLoans(next);
    try {
      localStorage.setItem(STORAGE_LOANS, JSON.stringify(next));
    } catch {}
  }, []);

  // Load user profile
  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user?.name) setUserName(data.user.name);
      })
      .catch(() => undefined);
  }, []);

  // Fetch Cloud Data (Supabase is the single source of truth across phone & laptop)
  const fetchCloudLoans = useCallback(async (showSpinner = false) => {
    if (!isCloudEnabled || !supabase) return false;
    if (isFetchingRef.current) return true;
    isFetchingRef.current = true;
    if (showSpinner) setIsSyncing(true);

    try {
      const { data, error } = await supabase
        .from('loan_entries')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error || !data) {
        setUsingLocalFallback(true);
        setSyncError(error?.message || 'Unable to sync loans with cloud.');
        return false;
      }

      let formatted: LoanEntry[] = data.map(formatCloudLoanRow);

      // Only perform legacy one-time migration when cloud table is still empty
      const alreadyMigrated = localStorage.getItem(STORAGE_LOANS_MIGRATED);
      if (!alreadyMigrated) {
        if (formatted.length === 0) {
          const saved = localStorage.getItem(STORAGE_LOANS);
          if (saved) {
            try {
              const localList: LoanEntry[] = JSON.parse(saved);
              const nonSample = localList.filter((l) => !l.id.startsWith('loan-sample-'));
              if (nonSample.length > 0) {
                const payload = nonSample.map((l) => ({
                  id: l.id,
                  type: l.type,
                  person_name: l.personName,
                  amount: l.amount,
                  paid_amount: l.paidAmount || 0,
                  date: l.date,
                  due_date: l.dueDate || '',
                  payment_method: l.paymentMethod || 'Cash',
                  note: l.note || '',
                  status: l.status || 'active',
                  payments: l.payments || [],
                }));
                const { error: migrateErr } = await supabase.from('loan_entries').upsert(payload);
                if (!migrateErr) {
                  formatted = nonSample;
                }
              }
            } catch {}
          }
        }
        localStorage.setItem(STORAGE_LOANS_MIGRATED, '1');
      }

      persistLoans(formatted);
      setUsingLocalFallback(false);
      setSyncError(null);
      return true;
    } catch (e: any) {
      console.error('Cloud loans fetch failed:', e);
      setUsingLocalFallback(true);
      setSyncError(e?.message || 'Cloud sync failed.');
      return false;
    } finally {
      isFetchingRef.current = false;
      if (showSpinner) setIsSyncing(false);
    }
  }, [persistLoans]);

  // Initialize Data
  useEffect(() => {
    const initData = async () => {
      const saved = localStorage.getItem(STORAGE_LOANS);
      if (saved) {
        try {
          setLoans(JSON.parse(saved));
          setIsLoaded(true);
        } catch {}
      }

      if (isCloudEnabled && supabase) {
        const synced = await fetchCloudLoans();
        if (!synced && !saved) {
          persistLoans(SAMPLE_LOANS);
        }
      } else if (!saved) {
        persistLoans(SAMPLE_LOANS);
      }

      setIsLoaded(true);
    };

    initData();
  }, [fetchCloudLoans, persistLoans]);

  // Realtime subscription + mobile visibility/wake-up/online listeners + visible polling fallback
  useEffect(() => {
    if (!isCloudEnabled || !supabase) return;

    const channel = supabase
      .channel('cost-tracker-loans-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'loan_entries' },
        (payload) => {
          // Immediately reflect INSERT / UPDATE / DELETE in local state before background re-fetch
          if (payload.eventType === 'DELETE' && payload.old?.id) {
            const deletedId = String(payload.old.id);
            setLoans((prev) => {
              const next = prev.filter((l) => l.id !== deletedId);
              localStorage.setItem(STORAGE_LOANS, JSON.stringify(next));
              return next;
            });
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const updatedRow = formatCloudLoanRow(payload.new);
            setLoans((prev) => {
              const exists = prev.some((l) => l.id === updatedRow.id);
              const next = exists
                ? prev.map((l) => (l.id === updatedRow.id ? updatedRow : l))
                : [updatedRow, ...prev];
              localStorage.setItem(STORAGE_LOANS, JSON.stringify(next));
              return next;
            });
          } else if (payload.eventType === 'INSERT' && payload.new) {
            const insertedRow = formatCloudLoanRow(payload.new);
            setLoans((prev) => {
              const next = prev.some((l) => l.id === insertedRow.id)
                ? prev.map((l) => (l.id === insertedRow.id ? insertedRow : l))
                : [insertedRow, ...prev];
              localStorage.setItem(STORAGE_LOANS, JSON.stringify(next));
              return next;
            });
          }
          fetchCloudLoans();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchCloudLoans();
        }
      });

    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchCloudLoans();
      }
    };

    const syncImmediate = () => {
      fetchCloudLoans();
    };

    window.addEventListener('focus', syncImmediate);
    window.addEventListener('pageshow', syncImmediate);
    window.addEventListener('online', syncImmediate);
    document.addEventListener('visibilitychange', syncWhenVisible);

    // Lightweight safety poll while page is open & visible so mobile carrier NAT drops still sync immediately
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchCloudLoans();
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
  }, [fetchCloudLoans]);

  // Add / Edit Loan
  const handleSaveLoan = async (
    data: Omit<LoanEntry, 'id' | 'createdAt' | 'paidAmount' | 'status' | 'payments'>
  ) => {
    if (editingLoan) {
      const targetId = editingLoan.id;
      const updated = loans.map((l) =>
        l.id === targetId ? { ...l, ...data } : l
      );
      persistLoans(updated);
      setEditingLoan(null);

      if (isCloudEnabled && supabase) {
        const { error } = await supabase
          .from('loan_entries')
          .update({
            type: data.type,
            person_name: data.personName,
            amount: data.amount,
            date: data.date,
            due_date: data.dueDate || '',
            payment_method: data.paymentMethod || 'Cash',
            note: data.note || '',
          })
          .eq('id', targetId);

        if (error) {
          setSyncError(`Failed to sync edit: ${error.message}`);
        } else {
          setSyncError(null);
        }
      }
    } else {
      const newLoan: LoanEntry = {
        ...data,
        id: `loan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        paidAmount: 0,
        status: 'active',
        payments: [],
        createdAt: new Date().toISOString(),
      };
      const updated = [newLoan, ...loans];
      persistLoans(updated);

      if (isCloudEnabled && supabase) {
        const { error } = await supabase.from('loan_entries').insert({
          id: newLoan.id,
          type: newLoan.type,
          person_name: newLoan.personName,
          amount: newLoan.amount,
          paid_amount: 0,
          date: newLoan.date,
          due_date: newLoan.dueDate || '',
          payment_method: newLoan.paymentMethod || 'Cash',
          note: newLoan.note || '',
          status: 'active',
          payments: [],
        });

        if (error) {
          setSyncError(`Failed to save loan to cloud: ${error.message}`);
        } else {
          setSyncError(null);
        }
      }
    }
  };

  // Helper to commit repayment or settlement updates to state + Supabase
  const applyLoanSettlementUpdate = async (
    loanId: string,
    newPaidAmount: number,
    newStatus: LoanStatus,
    newPayments: LoanPayment[]
  ) => {
    const updated = loans.map((l) =>
      l.id === loanId
        ? {
            ...l,
            paidAmount: newPaidAmount,
            status: newStatus,
            payments: newPayments,
          }
        : l
    );
    persistLoans(updated);

    if (isCloudEnabled && supabase) {
      const { error } = await supabase
        .from('loan_entries')
        .update({
          paid_amount: newPaidAmount,
          status: newStatus,
          payments: newPayments,
        })
        .eq('id', loanId);

      if (error) {
        setSyncError(`Failed to sync settlement: ${error.message}`);
      } else {
        setSyncError(null);
      }
    }
  };

  // Record Repayment / Collection
  const handleSavePayment = async (
    loanId: string,
    payment: Omit<LoanPayment, 'id'>,
    isFullSettlement: boolean
  ) => {
    const targetLoan = loans.find((l) => l.id === loanId);
    if (!targetLoan) return;

    const newPaidAmount = (Number(targetLoan.paidAmount) || 0) + payment.amount;
    const newStatus: LoanStatus =
      isFullSettlement || newPaidAmount >= (Number(targetLoan.amount) || 0) ? 'settled' : 'partial';

    const newPayments =
      payment.amount > 0
        ? [
            ...(targetLoan.payments || []),
            {
              ...payment,
              id: `pay-${Date.now()}`,
            },
          ]
        : targetLoan.payments || [];

    await applyLoanSettlementUpdate(loanId, newPaidAmount, newStatus, newPayments);
  };

  // Quick 1-Tap Mark Paid / Settled (removes from active view immediately & syncs)
  const handleMarkSettled = async (loan: LoanEntry) => {
    const remaining = getLoanRemaining(loan);
    const actionLabel = loan.type === 'lent' ? 'received & settled' : 'paid & settled';
    if (
      !confirm(
        `Mark ${loan.personName}'s loan (${formatAmount(loan.amount)}) as ${actionLabel}? It will be removed from your active loans.`
      )
    ) {
      return;
    }

    const newPaidAmount = Math.max(Number(loan.paidAmount) || 0, Number(loan.amount) || 0);
    const newPayments: LoanPayment[] =
      remaining > 0
        ? [
            ...(loan.payments || []),
            {
              id: `pay-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              amount: remaining,
              note: loan.type === 'lent' ? 'Marked as received & settled' : 'Marked as paid & settled',
            },
          ]
        : loan.payments || [];

    await applyLoanSettlementUpdate(loan.id, newPaidAmount, 'settled', newPayments);
  };

  // Delete Loan
  const handleDeleteLoan = async (id: string) => {
    if (!confirm('Are you sure you want to delete this loan record?')) return;
    const updated = loans.filter((l) => l.id !== id);
    persistLoans(updated);

    if (isCloudEnabled && supabase) {
      const { error } = await supabase.from('loan_entries').delete().eq('id', id);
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

  // Calculations & Filtering
  const loanSummary = useMemo(() => buildLoanSummary(loans), [loans]);

  const activeLentCount = useMemo(
    () => loans.filter((l) => l.type === 'lent' && !isLoanSettled(l)).length,
    [loans]
  );
  const activeBorrowedCount = useMemo(
    () => loans.filter((l) => l.type === 'borrowed' && !isLoanSettled(l)).length,
    [loans]
  );
  const overdueCount = useMemo(
    () => loans.filter((l) => getLoanDueStatus(l) === 'overdue').length,
    [loans]
  );

  const displayedLoans = useMemo(() => {
    return loans.filter((loan) => {
      const settled = isLoanSettled(loan);

      // Settled loans are removed from Active / Borrowers / Lenders tabs and appear only in the Settled tab
      if (typeFilter === 'settled') {
        if (!settled) return false;
      } else {
        if (settled) return false;
        if (typeFilter === 'lent' && loan.type !== 'lent') return false;
        if (typeFilter === 'borrowed' && loan.type !== 'borrowed') return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = loan.personName.toLowerCase().includes(q);
        const matchNote = (loan.note || '').toLowerCase().includes(q);
        return matchName || matchNote;
      }

      return true;
    });
  }, [loans, typeFilter, searchQuery]);

  const activeDetailsLoan = detailsLoan
    ? loans.find((l) => l.id === detailsLoan.id) || detailsLoan
    : null;

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3 rounded-3xl ios-glass-card px-8 py-6">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
          <p className="text-sm font-semibold text-slate-700">Loading Loan Tracker...</p>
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
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white shadow-md shadow-teal-500/20">
              <HandCoins size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 truncate">
                  MT Finance
                </h1>
                {isCloudEnabled && !usingLocalFallback ? (
                  <button
                    type="button"
                    onClick={() => fetchCloudLoans(true)}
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
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 truncate max-w-[140px] xs:max-w-[200px] sm:max-w-none">
                Loans & Debts • Masum & Toyeeba
              </p>
            </div>
          </div>

          {/* Navigation Route Switcher & User Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Desktop / Tablet & Mobile Balanced Mode Switcher */}
            <div className="flex items-center rounded-2xl bg-slate-900/[0.06] p-1 border border-white/70 backdrop-blur-md shadow-xs">
              <Link
                href="/"
                className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 active:scale-95 transition min-h-[38px] sm:min-h-[40px]"
                title="Expenses Ledger"
              >
                <Receipt size={17} className="shrink-0 text-slate-500" strokeWidth={2} />
                <span className="hidden min-[520px]:inline">Expenses</span>
              </Link>
              <Link
                href="/income"
                className="flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-white/60 active:scale-95 transition min-h-[38px] sm:min-h-[40px]"
                title="Income Tracker"
              >
                <TrendingUp size={17} className="shrink-0 text-slate-500" strokeWidth={2} />
                <span className="hidden min-[520px]:inline">Income</span>
              </Link>
              <span
                className="flex items-center justify-center gap-1.5 rounded-xl bg-white/90 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-teal-800 shadow-xs ring-1 ring-white transition min-h-[38px] sm:min-h-[40px]"
                title="Loans Tracker"
              >
                <HandCoins size={17} className="shrink-0 text-teal-700" strokeWidth={2.4} />
                <span className="hidden min-[520px]:inline">Loans</span>
              </span>
            </div>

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
              onClick={() => fetchCloudLoans(true)}
              className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 transition"
            >
              Retry Sync
            </button>
          </div>
        )}

        {/* Supabase Cloud Sync Pending Notice */}
        {usingLocalFallback && isCloudEnabled && (
          <div className="rounded-2xl border border-amber-200/90 bg-amber-50/90 p-3.5 sm:p-4 text-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white mt-0.5">
                <AlertCircle size={18} />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                  Supabase Cloud Sync Pending for Loans
                </h4>
                <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5">
                  The <code className="bg-amber-100 px-1 py-0.5 rounded text-amber-900 font-mono font-bold">loan_entries</code> table hasn&apos;t been created in your Supabase project yet. Data is currently saved to this device only. Run the SQL schema once in Supabase SQL Editor to enable real-time sync across mobile &amp; laptop.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const sql = `-- ==============================================================================
-- Run this in your Supabase Project: SQL Editor -> New Query -> Run
-- ==============================================================================

create table if not exists public.loan_entries (
  id text primary key,
  type text not null default 'lent',
  person_name text not null,
  amount numeric(12, 2) not null default 0,
  paid_amount numeric(12, 2) not null default 0,
  date text not null,
  due_date text default '',
  payment_method text default 'Cash',
  note text default '',
  status text not null default 'active',
  payments jsonb default '[]'::jsonb,
  created_at timestamptz default now() not null
);

create index if not exists idx_loans_type on public.loan_entries(type);
create index if not exists idx_loans_status on public.loan_entries(status);

alter table public.loan_entries enable row level security;

create policy "Allow all operations on loan_entries"
  on public.loan_entries for all
  using (true)
  with check (true);

alter publication supabase_realtime add table public.loan_entries;`;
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
        {/* KPI Summary Cards Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {/* Card 1: Total Lent (To Receive from Borrowers / পাওনা) */}
          <div className="rounded-2xl ios-glass-card p-3.5 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                To Receive (Lent)
              </span>
              <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ArrowUpRight size={16} />
              </div>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-black text-emerald-700 tracking-tight">
              {formatAmount(loanSummary.totalLentRemaining)}
            </p>
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 mt-0.5">
              Total Lent: {formatAmount(loanSummary.totalLent)}
            </p>
          </div>

          {/* Card 2: Total Borrowed (To Pay to Lenders / দেনা) */}
          <div className="rounded-2xl ios-glass-card p-3.5 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                To Pay (Borrowed)
              </span>
              <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <ArrowDownLeft size={16} />
              </div>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-black text-rose-700 tracking-tight">
              {formatAmount(loanSummary.totalBorrowedRemaining)}
            </p>
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 mt-0.5">
              Total Borrowed: {formatAmount(loanSummary.totalBorrowed)}
            </p>
          </div>

          {/* Card 3: Net Asset / Debt Position */}
          <div className="rounded-2xl ios-glass-card p-3.5 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                Net Position
              </span>
              <div className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl ${
                loanSummary.netBalance >= 0 ? 'bg-teal-50 text-teal-600' : 'bg-amber-50 text-amber-600'
              }`}>
                <ArrowLeftRight size={16} />
              </div>
            </div>
            <p className={`mt-2 text-lg sm:text-2xl font-black tracking-tight ${
              loanSummary.netBalance >= 0 ? 'text-teal-700' : 'text-amber-700'
            }`}>
              {loanSummary.netBalance >= 0 ? '+' : ''}{formatAmount(loanSummary.netBalance)}
            </p>
            <p className="text-[10px] sm:text-[11px] font-medium text-slate-400 mt-0.5">
              {loanSummary.netBalance >= 0 ? 'Net Surplus (পাওনা বেশি)' : 'Net Debt (দেনা বেশি)'}
            </p>
          </div>

          {/* Card 4: Active vs Settled Loans Count */}
          <div className="rounded-2xl ios-glass-card p-3.5 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                Loan Records
              </span>
              <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <CheckCircle2 size={16} />
              </div>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
              {loanSummary.activeCount} <span className="text-xs font-bold text-slate-400">Active</span>
            </p>
            <p className="text-[10px] sm:text-[11px] font-medium text-emerald-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>{loanSummary.settledCount} Settled</span>
              {overdueCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-rose-100 border border-rose-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                  {overdueCount} Overdue
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Filter Bar & Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl sm:rounded-3xl ios-glass-card p-3 sm:p-4">
          {/* Segmented Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap active:scale-95 ${
                typeFilter === 'all'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Active ({loanSummary.activeCount})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('lent')}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap active:scale-95 ${
                typeFilter === 'lent'
                  ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-600/25'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100'
              }`}
            >
              Borrowers ({activeLentCount})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('borrowed')}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap active:scale-95 ${
                typeFilter === 'borrowed'
                  ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-600/25'
                  : 'bg-rose-50 text-rose-700 border border-rose-200/80 hover:bg-rose-100'
              }`}
            >
              Lenders ({activeBorrowedCount})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('settled')}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap active:scale-95 ${
                typeFilter === 'settled'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Settled ({loanSummary.settledCount})
            </button>
          </div>

          {/* Action Buttons: Add Loan & Download Statement */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingLoan(null);
                setIsAddEditModalOpen(true);
              }}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-teal-600/25 transition hover:bg-teal-700 active:scale-98"
            >
              <Plus size={16} />
              <span>Record Loan</span>
            </button>

            <button
              type="button"
              onClick={() => downloadLoanStatementPdf(loans)}
              disabled={loans.length === 0}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition active:scale-98 disabled:opacity-50"
              title="Download Loan Statement PDF"
            >
              <Download size={14} className="text-teal-600" />
              <span className="hidden sm:inline">PDF Statement</span>
            </button>
          </div>
        </div>

        {/* Search Input Bar */}
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Lender / Borrower name or note..."
            className="w-full rounded-2xl ios-glass-row py-2.5 pl-10 pr-4 text-xs font-medium text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 transition"
          />
        </div>

        {/* Loan Cards List View */}
        {displayedLoans.length === 0 ? (
          <div className="rounded-3xl ios-glass-card p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 mb-3">
              <HandCoins size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-800">No loan records found</h3>
            <p className="mt-1 text-xs text-slate-400 max-w-xs mx-auto">
              {searchQuery || typeFilter !== 'all'
                ? 'Try clearing the search or filter tab.'
                : 'Keep clear track of money you lent to borrowers and money you borrowed from lenders.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingLoan(null);
                setIsAddEditModalOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-2xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700 active:scale-95 transition"
            >
              <Plus size={16} /> Record First Loan
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
            {displayedLoans.map((loan) => (
              <LoanCard
                key={loan.id}
                loan={loan}
                onOpenDetails={(l) => {
                  setDetailsLoan(l);
                  setIsDetailsModalOpen(true);
                }}
                onOpenPayment={(l) => {
                  setPaymentLoan(l);
                  setIsPaymentModalOpen(true);
                }}
                onMarkSettled={handleMarkSettled}
                onEdit={(l) => {
                  setEditingLoan(l);
                  setIsAddEditModalOpen(true);
                }}
                onDelete={handleDeleteLoan}
              />
            ))}
          </div>
        )}
      </main>

      {/* Floating Liquid-Glass Action Button (+) for 1-thumb Add on Mobile */}
      <button
        type="button"
        onClick={() => {
          setEditingLoan(null);
          setIsAddEditModalOpen(true);
        }}
        className="sm:hidden fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-teal-500/90 to-emerald-600/90 text-white backdrop-blur-xl ring-1 ring-white/60 shadow-[0_12px_28px_-6px_rgba(13,148,136,0.55),inset_0_1px_1px_rgba(255,255,255,0.65)] active:scale-90 transition"
        title="Record Loan"
      >
        <Plus size={26} />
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

          <Link
            href="/income"
            className="flex min-w-[56px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-slate-600 hover:text-emerald-700 active:scale-90 transition"
          >
            <TrendingUp size={20} />
            <span className="mt-1 text-[10px] tracking-tight">Income</span>
          </Link>

          <div className="flex min-w-[56px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 bg-white/80 text-teal-700 font-bold shadow-xs ring-1 ring-white active:scale-90 transition">
            <HandCoins size={20} strokeWidth={2.5} className="scale-105" />
            <span className="mt-1 text-[10px] tracking-tight">Loans</span>
          </div>
        </div>
      </nav>

      {/* Add / Edit Modal */}
      <LoanModal
        isOpen={isAddEditModalOpen}
        onClose={() => {
          setIsAddEditModalOpen(false);
          setEditingLoan(null);
        }}
        onSave={handleSaveLoan}
        initialData={editingLoan}
        defaultType={typeFilter === 'lent' ? 'lent' : 'borrowed'}
      />

      {/* Record Repayment Modal */}
      <RecordPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setPaymentLoan(null);
        }}
        loan={paymentLoan}
        onSavePayment={handleSavePayment}
      />

      {/* Loan Details Modal */}
      <LoanDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => {
          setIsDetailsModalOpen(false);
          setDetailsLoan(null);
        }}
        loan={activeDetailsLoan}
        onOpenPaymentModal={(l) => {
          setPaymentLoan(l);
          setIsPaymentModalOpen(true);
        }}
        onMarkSettled={handleMarkSettled}
        onEdit={(l) => {
          setEditingLoan(l);
          setIsAddEditModalOpen(true);
        }}
        onDelete={handleDeleteLoan}
      />
    </div>
  );
}
