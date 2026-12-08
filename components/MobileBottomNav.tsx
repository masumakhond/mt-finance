'use client';

import React from 'react';
import Link from 'next/link';
import { Receipt, HandCoins, PieChart, Target, Download, TrendingUp } from 'lucide-react';

export type MobileTab = 'expenses' | 'analytics' | 'budget' | 'categories' | 'pdf';

interface MobileBottomNavProps {
  activeTab: MobileTab;
  onChangeTab: (tab: MobileTab) => void;
  expenseCount: number;
}

export function MobileBottomNav({
  activeTab,
  onChangeTab,
  expenseCount,
}: MobileBottomNavProps) {
  return (
    <nav className="sm:hidden fixed bottom-3 left-3 right-3 z-40 rounded-[28px] ios-glass-dock px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-around">
        {/* Expenses Tab */}
        <button
          onClick={() => onChangeTab('expenses')}
          className={`relative flex min-w-[48px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-all active:scale-90 ${
            activeTab === 'expenses'
              ? 'bg-white/80 text-teal-700 font-bold shadow-xs ring-1 ring-white'
              : 'text-slate-600 font-medium hover:text-slate-900'
          }`}
        >
          <div className="relative">
            <Receipt
              size={20}
              strokeWidth={activeTab === 'expenses' ? 2.5 : 1.8}
              className={`transition-transform duration-200 ${activeTab === 'expenses' ? 'scale-105' : ''}`}
            />
            {expenseCount > 0 && (
              <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-600 px-1 text-[9px] font-extrabold text-white shadow-xs">
                {expenseCount}
              </span>
            )}
          </div>
          <span className="mt-1 text-[10px] tracking-tight leading-none">Expenses</span>
        </button>

        {/* Income Sub-page Link */}
        <Link
          href="/income"
          className="relative flex min-w-[48px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-all active:scale-90 text-slate-600 font-medium hover:text-emerald-700"
        >
          <div className="relative">
            <TrendingUp size={20} strokeWidth={1.8} />
          </div>
          <span className="mt-1 text-[10px] tracking-tight leading-none">Income</span>
        </Link>

        {/* Loans Sub-page Link */}
        <Link
          href="/loans"
          className="relative flex min-w-[48px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-all active:scale-90 text-slate-600 font-medium hover:text-teal-700"
        >
          <div className="relative">
            <HandCoins size={20} strokeWidth={1.8} />
          </div>
          <span className="mt-1 text-[10px] tracking-tight leading-none">Loans</span>
        </Link>

        {/* Analytics Tab */}
        <button
          onClick={() => onChangeTab('analytics')}
          className={`relative flex min-w-[48px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-all active:scale-90 ${
            activeTab === 'analytics'
              ? 'bg-white/80 text-teal-700 font-bold shadow-xs ring-1 ring-white'
              : 'text-slate-600 font-medium hover:text-slate-900'
          }`}
        >
          <div className="relative">
            <PieChart
              size={20}
              strokeWidth={activeTab === 'analytics' ? 2.5 : 1.8}
              className={`transition-transform duration-200 ${activeTab === 'analytics' ? 'scale-105' : ''}`}
            />
          </div>
          <span className="mt-1 text-[10px] tracking-tight leading-none">Analytics</span>
        </button>

        {/* Budget Tab */}
        <button
          onClick={() => onChangeTab('budget')}
          className={`relative flex min-w-[48px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-all active:scale-90 ${
            activeTab === 'budget'
              ? 'bg-white/80 text-teal-700 font-bold shadow-xs ring-1 ring-white'
              : 'text-slate-600 font-medium hover:text-slate-900'
          }`}
        >
          <div className="relative">
            <Target
              size={20}
              strokeWidth={activeTab === 'budget' ? 2.5 : 1.8}
              className={`transition-transform duration-200 ${activeTab === 'budget' ? 'scale-105' : ''}`}
            />
          </div>
          <span className="mt-1 text-[10px] tracking-tight leading-none">Budget</span>
        </button>

        {/* Statements Tab */}
        <button
          onClick={() => onChangeTab('pdf')}
          className={`relative flex min-w-[48px] flex-col items-center justify-center rounded-2xl px-2 py-1.5 transition-all active:scale-90 ${
            activeTab === 'pdf'
              ? 'bg-white/80 text-teal-700 font-bold shadow-xs ring-1 ring-white'
              : 'text-slate-600 font-medium hover:text-slate-900'
          }`}
        >
          <div className="relative">
            <Download
              size={20}
              strokeWidth={activeTab === 'pdf' ? 2.5 : 1.8}
              className={`transition-transform duration-200 ${activeTab === 'pdf' ? 'scale-105' : ''}`}
            />
          </div>
          <span className="mt-1 text-[10px] tracking-tight leading-none">Reports</span>
        </button>
      </div>
    </nav>
  );
}
