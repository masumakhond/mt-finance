'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Check, History } from 'lucide-react';
import { IncomeEntry, ExpenseCategory, IncomeEarnerType, PaymentMethodType } from '@/lib/types';
import { ExpenseTitleSuggestion } from '@/lib/utils';
import { PAYMENT_METHODS } from '@/lib/constants';
import { SpenderIcon } from '@/components/SpenderIcon';

interface IncomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (income: Omit<IncomeEntry, 'id'>) => void;
  initialData?: IncomeEntry | null;
  categories: ExpenseCategory[];
  currentMonthId: string;
  titleSuggestions?: ExpenseTitleSuggestion[];
}

export function IncomeModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  categories,
  currentMonthId,
  titleSuggestions = [],
}: IncomeModalProps) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState(`${currentMonthId}-01`);
  const [category, setCategory] = useState(initialData?.category || '');
  const [earnedBy, setEarnedBy] = useState<IncomeEarnerType>('Masum');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('Bank Transfer');
  const [note, setNote] = useState('');

  // Title autocomplete states
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setShowTitleSuggestions(false);
      setActiveSuggestionIdx(-1);
      return;
    }

    if (initialData) {
      setTitle(initialData.title);
      setAmount(String(initialData.amount));
      setDate(initialData.date);
      setCategory(initialData.category || '');
      setEarnedBy(initialData.earnedBy);
      setPaymentMethod(initialData.paymentMethod);
      setNote(initialData.note || '');
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setTitle('');
      setAmount('');
      setDate(today.startsWith(currentMonthId) ? today : `${currentMonthId}-01`);
      setCategory('');
      setEarnedBy('Masum');
      setPaymentMethod('Bank Transfer');
      setNote('');
    }
    setShowTitleSuggestions(false);
    setActiveSuggestionIdx(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, isOpen]);

  const matchingSuggestions = useMemo(() => {
    const query = title.trim().toLowerCase();
    if (!query) {
      return titleSuggestions.slice(0, 12);
    }

    const prefixMatches: ExpenseTitleSuggestion[] = [];
    const substringMatches: ExpenseTitleSuggestion[] = [];

    for (const item of titleSuggestions) {
      const lower = item.title.toLowerCase();
      if (lower === query) continue;
      if (lower.startsWith(query)) {
        prefixMatches.push(item);
      } else if (lower.includes(query)) {
        substringMatches.push(item);
      }
    }

    return [...prefixMatches, ...substringMatches].slice(0, 10);
  }, [title, titleSuggestions]);

  const topQuickTitles = useMemo(() => titleSuggestions.slice(0, 8), [titleSuggestions]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const quickAmounts = useMemo(() => {
    const clean = title.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!clean) return [];
    const match = titleSuggestions.find((s) => s.title.toLowerCase() === clean);
    return match?.amounts || [];
  }, [title, titleSuggestions]);

  if (!isOpen) return null;

  const handleSelectTitleSuggestion = (item: ExpenseTitleSuggestion) => {
    setTitle(item.title);
    if (item.category && categoryMap.has(item.category)) {
      setCategory(item.category);
    }
    setShowTitleSuggestions(false);
    setActiveSuggestionIdx(-1);
    if (!amount) {
      window.setTimeout(() => amountInputRef.current?.focus(), 0);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!title.trim() || isNaN(parsedAmount) || parsedAmount <= 0) return;
    if (!category.trim()) {
      alert('Please select a category for this income.');
      return;
    }

    onSave({
      monthId: date.slice(0, 7),
      date,
      title: title.trim(),
      amount: parsedAmount,
      category,
      earnedBy,
      paymentMethod,
      note: note.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 p-0 sm:p-4 backdrop-blur-md transition-all">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl ios-glass-sheet px-4 pt-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:p-6 max-h-[94vh] overflow-y-auto">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300 sm:hidden" />

        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-bold text-slate-800">
            {initialData ? 'Edit Income Entry' : 'Add New Income'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 transition active:scale-90"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-2.5 sm:mt-4 space-y-2.5 sm:space-y-3.5">
          {/* Row 1: Source Title (55%) & Category (45%) on the same line */}
          <div className="grid grid-cols-[55fr_45fr] gap-2 sm:gap-3.5">
            <div className="relative min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
                  Source *
                </label>
                {titleSuggestions.length > 0 && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setShowTitleSuggestions((prev) => !prev);
                      setActiveSuggestionIdx(-1);
                    }}
                    className="shrink-0 text-[10px] sm:text-[11px] font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-0.5 hover:underline"
                    title="Show previously used income sources"
                  >
                    <History size={11} />
                    <span>({titleSuggestions.length})</span>
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                autoFocus
                autoComplete="off"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setShowTitleSuggestions(true);
                  setActiveSuggestionIdx(-1);
                }}
                onFocus={() => {
                  if (title.trim().length > 0) {
                    setShowTitleSuggestions(true);
                  }
                }}
                onBlur={() => {
                  window.setTimeout(() => setShowTitleSuggestions(false), 150);
                }}
                onKeyDown={(e) => {
                  if (!showTitleSuggestions || matchingSuggestions.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveSuggestionIdx((prev) =>
                      prev < matchingSuggestions.length - 1 ? prev + 1 : 0
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveSuggestionIdx((prev) =>
                      prev > 0 ? prev - 1 : matchingSuggestions.length - 1
                    );
                  } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                    e.preventDefault();
                    handleSelectTitleSuggestion(matchingSuggestions[activeSuggestionIdx]);
                  } else if (e.key === 'Escape') {
                    setShowTitleSuggestions(false);
                  }
                }}
                placeholder="e.g. Salary, Tuition..."
                className="w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-3 sm:px-4 py-3 text-[15px] sm:text-sm text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 transition"
              />

              {showTitleSuggestions && matchingSuggestions.length > 0 && (
                <div className="absolute left-0 top-full z-30 mt-1.5 w-[min(88vw,360px)] sm:w-full max-h-48 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Previously Added Sources
                  </div>
                  {matchingSuggestions.map((item, idx) => {
                    const matchedCat = item.category ? categoryMap.get(item.category) : undefined;
                    const catShortName = matchedCat
                      ? matchedCat.englishLabel || matchedCat.label.split('(')[0].trim()
                      : null;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectTitleSuggestion(item);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs sm:text-sm transition ${
                          idx === activeSuggestionIdx
                            ? 'bg-emerald-50 text-emerald-900 font-bold'
                            : 'text-slate-700 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {matchedCat && catShortName && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold max-w-[110px] truncate"
                              style={{
                                backgroundColor: `${matchedCat.color}15`,
                                color: matchedCat.color,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: matchedCat.color }}
                              />
                              <span className="truncate">{catShortName}</span>
                            </span>
                          )}
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                            {item.count}×
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mb-1 truncate">
                Category *
              </label>
              <select
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={`w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-2 sm:px-3 py-3 text-[15px] sm:text-sm font-medium outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 transition ${
                  !category ? 'text-slate-400 font-normal' : 'text-slate-800'
                }`}
              >
                <option value="" disabled className="text-slate-400">
                  Select *
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id} className="text-slate-800 font-medium">
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!title.trim() && topQuickTitles.length > 0 && (
            <div className="-mt-1.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Frequent:
                </span>
                {topQuickTitles.map((item) => {
                  const matchedCat = item.category ? categoryMap.get(item.category) : undefined;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => handleSelectTitleSuggestion(item)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 active:scale-95 transition"
                    >
                      {matchedCat && (
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: matchedCat.color }}
                        />
                      )}
                      <span>{item.title}</span>
                      <span className="text-[9px] font-bold text-slate-400">{item.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Row 2: Amount & Date side by side */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            <div className="min-w-0">
              <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Amount (৳) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 font-bold text-lg text-emerald-600">৳</span>
                <input
                  ref={amountInputRef}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-8 sm:pl-9 pr-3 sm:pr-4 text-lg font-extrabold text-emerald-700 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 transition"
                />
              </div>
              {quickAmounts.length > 0 && (
                <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Usual:
                  </span>
                  {quickAmounts.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(String(val))}
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition active:scale-95 ${
                        Number(amount) === val
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'border border-slate-200 bg-white/80 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                      }`}
                    >
                      ৳{val.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-2.5 sm:px-4 py-3 text-[15px] sm:text-sm text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 transition"
              />
            </div>
          </div>

          {/* Earner & Payment Method Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Earned By *
              </label>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {(['Masum', 'Toyeeba', 'Shared'] as IncomeEarnerType[]).map((person) => (
                  <button
                    key={person}
                    type="button"
                    onClick={() => setEarnedBy(person)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 sm:py-2.5 text-xs font-bold transition active:scale-95 ${
                      earnedBy === person
                        ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 ring-2 ring-emerald-600 ring-offset-1'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <SpenderIcon spender={person} size={18} />
                    <span>{person}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Received Via
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethodType)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base sm:text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 transition"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Received via DBBL, October tuition..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base sm:text-sm text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 transition"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-shrink-0 rounded-2xl border border-slate-200 bg-slate-50 px-5 sm:px-6 py-3 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition active:scale-95"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 sm:px-8 py-3 text-xs sm:text-sm font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700 transition active:scale-95"
            >
              <Check size={18} />
              <span>{initialData ? 'Save Changes' : 'Add Income'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
