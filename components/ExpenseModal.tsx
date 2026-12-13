'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Check, Plus, Sparkles, History, Wand2 } from 'lucide-react';
import { ExpenseEntry, ExpenseCategory, SpenderType, PaymentMethodType } from '@/lib/types';
import { ExpenseTitleSuggestion } from '@/lib/utils';
import {
  parseSmartExpenseInput,
  suggestCategoryForTitle,
  SmartCategorySuggestion,
} from '@/lib/smartExpense';
import { SpenderIcon } from '@/components/SpenderIcon';

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (expense: Omit<ExpenseEntry, 'id'>) => void;
  initialData?: ExpenseEntry | null;
  categories: ExpenseCategory[];
  currentMonthId: string;
  onAddCategory?: (category: ExpenseCategory) => void;
  titleSuggestions?: ExpenseTitleSuggestion[];
}

const COLOR_OPTIONS = [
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
  '#64748b', // slate
];

export function ExpenseModal({
  isOpen,
  onClose,
  onSave,
  initialData,
  categories,
  currentMonthId,
  onAddCategory,
  titleSuggestions = [],
}: ExpenseModalProps) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState(`${currentMonthId}-01`);
  const [category, setCategory] = useState(initialData?.category || '');
  const [spentBy, setSpentBy] = useState<SpenderType>('Shared');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('Cash');
  const [note, setNote] = useState('');

  // Title autocomplete states
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);

  // Smart Quick-Add, collapsible Note & keyword category suggestion states
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [quickInput, setQuickInput] = useState('');
  const [dismissedSuggestionKey, setDismissedSuggestionKey] = useState('');
  const [batchSavedMessage, setBatchSavedMessage] = useState<string | null>(null);

  // Inline custom category creation states
  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [customCategoryColor, setCustomCategoryColor] = useState(COLOR_OPTIONS[0]);

  useEffect(() => {
    if (!isOpen) {
      setIsCreatingCustom(false);
      setCustomCategoryName('');
      setShowTitleSuggestions(false);
      setActiveSuggestionIdx(-1);
      setShowQuickAdd(false);
      setShowNote(false);
      setQuickInput('');
      setDismissedSuggestionKey('');
      setBatchSavedMessage(null);
      return;
    }

    if (initialData) {
      setTitle(initialData.title);
      setAmount(String(initialData.amount));
      setDate(initialData.date);
      setCategory(initialData.category || '');
      setSpentBy(initialData.spentBy);
      setPaymentMethod(initialData.paymentMethod);
      setNote(initialData.note || '');
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setTitle('');
      setAmount('');
      setDate(today.startsWith(currentMonthId) ? today : `${currentMonthId}-01`);
      setCategory('');
      setSpentBy('Shared');
      setPaymentMethod('Cash');
      setNote('');
    }
    setIsCreatingCustom(false);
    setCustomCategoryName('');
    setShowTitleSuggestions(false);
    setActiveSuggestionIdx(-1);
    setShowQuickAdd(false);
    setShowNote(Boolean(initialData?.note));
    setQuickInput('');
    setDismissedSuggestionKey('');
    setBatchSavedMessage(null);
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
  const overallQuickAmounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const s of titleSuggestions) {
      s.amounts.forEach((val, idx) => {
        counts.set(val, (counts.get(val) || 0) + Math.max(1, s.count - idx));
      });
    }
    const ranked = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([val]) => val)
      .slice(0, 5);
    return ranked.length > 0 ? ranked : [20, 30, 50, 100, 500];
  }, [titleSuggestions]);

  const matchedTitleQuickAmounts = useMemo(() => {
    const clean = title.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!clean) return [];
    const match = titleSuggestions.find((s) => s.title.toLowerCase() === clean);
    return match?.amounts || [];
  }, [title, titleSuggestions]);

  const quickAmounts =
    matchedTitleQuickAmounts.length > 0 ? matchedTitleQuickAmounts : overallQuickAmounts;

  const parsedQuick = useMemo(
    () => parseSmartExpenseInput(quickInput, categories, titleSuggestions),
    [quickInput, categories, titleSuggestions]
  );

  const liveCategorySuggestion = useMemo(() => {
    if (category || isCreatingCustom) return null;
    const cleanKey = title.trim().toLowerCase();
    if (cleanKey.length < 2 || dismissedSuggestionKey === cleanKey) return null;
    return suggestCategoryForTitle(title, categories, titleSuggestions);
  }, [title, category, isCreatingCustom, dismissedSuggestionKey, categories, titleSuggestions]);

  if (!isOpen) return null;

  const createAndSelectCategory = (
    label: string,
    englishLabel: string,
    color: string,
    icon = 'Tag'
  ) => {
    const trimmed = label.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;

    const existing = categories.find(
      (c) =>
        c.label.trim().toLowerCase() === trimmed.toLowerCase() ||
        (c.englishLabel && c.englishLabel.trim().toLowerCase() === trimmed.toLowerCase())
    );
    if (existing) {
      setCategory(existing.id);
      setIsCreatingCustom(false);
      setCustomCategoryName('');
      return;
    }

    const id = `custom-${trimmed.toLowerCase().replace(/[^a-z0-9]/g, '') || 'cat'}-${Date.now().toString(36)}`;
    const newCat: ExpenseCategory = {
      id,
      label: trimmed,
      englishLabel: englishLabel || trimmed,
      color,
      icon,
      isCustom: true,
    };

    if (onAddCategory) {
      onAddCategory(newCat);
    }
    setCategory(id);
    setIsCreatingCustom(false);
    setCustomCategoryName('');
  };

  const handleApplyQuickAdd = () => {
    if (!quickInput.trim()) return;
    const nextTitle = parsedQuick.title || quickInput.trim();
    setTitle(nextTitle);
    if (parsedQuick.amount !== null) {
      setAmount(String(parsedQuick.amount));
    }
    if (parsedQuick.spentBy) {
      setSpentBy(parsedQuick.spentBy);
    }
    if (parsedQuick.paymentMethod) {
      setPaymentMethod(parsedQuick.paymentMethod);
    }
    if (parsedQuick.categorySuggestion?.kind === 'existing') {
      setCategory(parsedQuick.categorySuggestion.category.id);
      setIsCreatingCustom(false);
    } else {
      setCategory('');
    }
    setDismissedSuggestionKey('');
    setShowTitleSuggestions(false);
    setQuickInput('');
    if (parsedQuick.amount === null) {
      window.setTimeout(() => amountInputRef.current?.focus(), 0);
    }
  };

  const handleConfirmSuggestedNewCategory = (
    suggestion: Extract<SmartCategorySuggestion, { kind: 'new' }>
  ) => {
    createAndSelectCategory(
      suggestion.suggestedLabel,
      suggestion.suggestedEnglishLabel,
      suggestion.suggestedColor,
      suggestion.suggestedIcon
    );
  };

  const handleSelectTitleSuggestion = (item: ExpenseTitleSuggestion) => {
    setTitle(item.title);
    if (item.category && categoryMap.has(item.category)) {
      setCategory(item.category);
      setIsCreatingCustom(false);
    }
    setShowTitleSuggestions(false);
    setActiveSuggestionIdx(-1);
    if (!amount) {
      window.setTimeout(() => amountInputRef.current?.focus(), 0);
    }
  };

  const buildValidatedPayload = (): Omit<ExpenseEntry, 'id'> | null => {
    const parsedAmount = parseFloat(amount);
    if (!title.trim() || isNaN(parsedAmount) || parsedAmount <= 0) return null;
    if (!category.trim() || category === '__custom__') {
      alert('Please select a category for this expense.');
      return null;
    }

    return {
      monthId: date.slice(0, 7),
      date,
      title: title.trim(),
      amount: parsedAmount,
      category,
      spentBy,
      paymentMethod,
      note: note.trim(),
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildValidatedPayload();
    if (!payload) return;
    onSave(payload);
    onClose();
  };

  const handleSaveAndAddNext = () => {
    const payload = buildValidatedPayload();
    if (!payload) return;
    onSave(payload);
    setTitle('');
    setAmount('');
    setCategory('');
    setNote('');
    setShowNote(false);
    setQuickInput('');
    setIsCreatingCustom(false);
    setCustomCategoryName('');
    setDismissedSuggestionKey('');
    setBatchSavedMessage(`✓ "${payload.title}" সেভ হয়েছে — পরেরটি লিখুন`);
    window.setTimeout(() => setBatchSavedMessage(null), 2500);
    window.setTimeout(() => {
      if (showQuickAdd) {
        quickInputRef.current?.focus();
      } else {
        titleInputRef.current?.focus();
      }
    }, 0);
  };

  const handleSaveCustomCategory = () => {
    const trimmed = customCategoryName.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;
    createAndSelectCategory(trimmed, trimmed, customCategoryColor, 'Tag');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 p-0 sm:p-4 backdrop-blur-md transition-all">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl ios-glass-sheet px-4 pt-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:p-6 max-h-[94vh] overflow-y-auto">
        {/* Mobile Pull Handle */}
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300 sm:hidden" />

        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-800 truncate">
              {initialData ? 'Edit Expense Entry' : 'Add New Expense'}
            </h3>
            {!initialData && (
              <button
                type="button"
                onClick={() => {
                  setShowQuickAdd((prev) => {
                    const next = !prev;
                    if (next) {
                      window.setTimeout(() => quickInputRef.current?.focus(), 0);
                    } else {
                      window.setTimeout(() => titleInputRef.current?.focus(), 0);
                    }
                    return next;
                  });
                }}
                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                  showQuickAdd
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'border border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100'
                }`}
              >
                <Wand2 size={11} />
                <span>Smart</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 transition active:scale-90 shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-2.5 sm:mt-4 space-y-2.5 sm:space-y-3.5">
          {batchSavedMessage && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2 text-xs font-bold text-emerald-800 animate-in fade-in duration-150">
              {batchSavedMessage}
            </div>
          )}

          {/* Smart Quick-Add 1-Line Parser (shown only when user clicks Smart toggle) */}
          {!initialData && showQuickAdd && (
            <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/80 via-cyan-50/60 to-white/80 p-3 space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-800">
                  <Wand2 size={13} className="text-teal-600" />
                  <span>Smart Quick-Add</span>
                </span>
                <span className="text-[10px] font-medium text-teal-700/80">
                  এক লাইনে লিখুন (বাংলা / English)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={quickInputRef}
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyQuickAdd();
                    }
                  }}
                  placeholder='যেমন: "রিক্সা ভাড়া ৫০" বা "নিদার দুধ ৪৫০ বিকাশ"'
                  className="min-w-0 flex-1 rounded-xl border border-teal-200 bg-white/90 px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 transition"
                />
                <button
                  type="button"
                  onClick={handleApplyQuickAdd}
                  disabled={!quickInput.trim()}
                  className="shrink-0 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-700 transition active:scale-95 disabled:opacity-40"
                >
                  Apply
                </button>
              </div>

              {quickInput.trim() && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-semibold">
                  {parsedQuick.title && (
                    <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-slate-700">
                      Item: <strong>{parsedQuick.title}</strong>
                    </span>
                  )}
                  {parsedQuick.amount !== null && (
                    <span className="rounded-full bg-teal-100 text-teal-800 px-2 py-0.5">
                      ৳{parsedQuick.amount.toLocaleString('en-IN')}
                    </span>
                  )}
                  {parsedQuick.spentBy && (
                    <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5">
                      By: {parsedQuick.spentBy}
                    </span>
                  )}
                  {parsedQuick.paymentMethod && (
                    <span className="rounded-full bg-cyan-100 text-cyan-800 px-2 py-0.5">
                      {parsedQuick.paymentMethod}
                    </span>
                  )}
                  {parsedQuick.categorySuggestion?.kind === 'existing' && (
                    <span
                      className="rounded-full px-2 py-0.5 border"
                      style={{
                        backgroundColor: `${parsedQuick.categorySuggestion.category.color}15`,
                        borderColor: `${parsedQuick.categorySuggestion.category.color}40`,
                        color: parsedQuick.categorySuggestion.category.color,
                      }}
                    >
                      Cat: {parsedQuick.categorySuggestion.category.label.split('(')[0].trim()}
                    </span>
                  )}
                  {parsedQuick.categorySuggestion?.kind === 'new' && (
                    <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5">
                      New Cat: {parsedQuick.categorySuggestion.suggestedLabel.split('(')[0].trim()}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Row 1: Title (55%) & Category (45%) on the same line */}
          <div className="grid grid-cols-[55fr_45fr] gap-2 sm:gap-3.5">
            <div className="relative min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
                  Title *
                </label>
                {titleSuggestions.length > 0 && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setShowTitleSuggestions((prev) => !prev);
                      setActiveSuggestionIdx(-1);
                    }}
                    className="shrink-0 text-[10px] sm:text-[11px] font-bold text-teal-600 hover:text-teal-700 flex items-center gap-0.5 hover:underline"
                    title="Show previously used titles"
                  >
                    <History size={11} />
                    <span>({titleSuggestions.length})</span>
                  </button>
                )}
              </div>

              <input
                ref={titleInputRef}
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
                placeholder="e.g. Grocery, রিক্সা..."
                className="w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-3 sm:px-4 py-2 sm:py-2.5 text-[15px] sm:text-sm text-slate-800 outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 transition"
              />

              {/* Autocomplete Suggestions Dropdown */}
              {showTitleSuggestions && matchingSuggestions.length > 0 && (
                <div className="absolute left-0 top-full z-30 mt-1.5 w-[min(88vw,360px)] sm:w-full max-h-48 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Previously Added Titles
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
                            ? 'bg-teal-50 text-teal-900 font-bold'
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
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
                  Category *
                </label>
                {!isCreatingCustom && (
                  <button
                    type="button"
                    onClick={() => setIsCreatingCustom(true)}
                    className="shrink-0 text-[10px] sm:text-[11px] font-bold text-teal-600 hover:text-teal-700 flex items-center gap-0.5 hover:underline"
                    title="Create custom category"
                  >
                    <Plus size={11} />
                    <span className="hidden sm:inline">Custom</span>
                    <span className="sm:hidden">New</span>
                  </button>
                )}
              </div>

              <select
                required
                value={isCreatingCustom ? '__custom__' : category}
                onChange={(e) => {
                  if (e.target.value === '__custom__') {
                    setIsCreatingCustom(true);
                  } else {
                    setCategory(e.target.value);
                    setIsCreatingCustom(false);
                  }
                }}
                className={`w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-2 sm:px-3 py-2 sm:py-2.5 text-[15px] sm:text-sm font-medium outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 transition ${
                  !category && !isCreatingCustom ? 'text-slate-400 font-normal' : 'text-slate-800'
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
                <option value="__custom__" className="font-bold text-teal-700">
                  ✨ + Custom Category...
                </option>
              </select>
            </div>
          </div>

          {/* Quick-Tap Frequent Title Chips (visible when title is empty) */}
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
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 active:scale-95 transition"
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
          <div className="grid grid-cols-2 gap-2 sm:gap-3.5">
            <div className="min-w-0">
              <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mb-0.5">
                Amount (৳) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 font-bold text-base sm:text-lg text-slate-400">৳</span>
                <input
                  ref={amountInputRef}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 py-2 sm:py-2.5 pl-8 sm:pl-9 pr-3 sm:pr-4 text-base sm:text-lg font-extrabold text-slate-900 outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 transition"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mb-0.5">
                Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-2.5 sm:px-4 py-2 sm:py-2.5 text-[15px] sm:text-sm text-slate-800 outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 transition"
              />
            </div>

            {quickAmounts.length > 0 && (
              <div className="col-span-2 -mt-0.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {matchedTitleQuickAmounts.length > 0 ? 'Usual:' : 'Quick:'}
                </span>
                {quickAmounts.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmount(String(val))}
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition active:scale-95 ${
                      Number(amount) === val
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white/80 text-slate-700 hover:border-teal-300 hover:bg-teal-50'
                    }`}
                  >
                    ৳{val.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Smart Keyword Category Suggestion Banner */}
          {liveCategorySuggestion && (
            <div
              className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-150 ${
                liveCategorySuggestion.kind === 'existing'
                  ? 'border-teal-200 bg-teal-50/75'
                  : 'border-amber-200 bg-amber-50/80'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Sparkles
                    size={13}
                    className={
                      liveCategorySuggestion.kind === 'existing' ? 'text-teal-600' : 'text-amber-600'
                    }
                  />
                  {liveCategorySuggestion.kind === 'existing' ? (
                    <span className="truncate">
                      সাজেস্টেড ক্যাটাগরি:{' '}
                      <span style={{ color: liveCategorySuggestion.category.color }}>
                        {liveCategorySuggestion.category.label}
                      </span>
                    </span>
                  ) : (
                    <span className="truncate">
                      নতুন ক্যাটাগরি সাজেশন:{' '}
                      <span className="text-amber-900">
                        &ldquo;{liveCategorySuggestion.suggestedLabel}&rdquo;
                      </span>
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                  {liveCategorySuggestion.reason}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {liveCategorySuggestion.kind === 'existing' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCategory(liveCategorySuggestion.category.id);
                      setIsCreatingCustom(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-teal-700 transition active:scale-95"
                  >
                    <Check size={12} />
                    <span>Apply</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomCategoryName(liveCategorySuggestion.suggestedLabel);
                        setCustomCategoryColor(liveCategorySuggestion.suggestedColor);
                        setIsCreatingCustom(true);
                      }}
                      className="rounded-xl border border-amber-300 bg-white/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-white transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmSuggestedNewCategory(liveCategorySuggestion)}
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-amber-700 transition active:scale-95"
                    >
                      <Check size={12} />
                      <span>Confirm & Add</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setDismissedSuggestionKey(title.trim().toLowerCase())}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/70 hover:text-slate-600 transition"
                  title="Dismiss suggestion"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )}

          {/* Inline Custom Category Creator Card */}
          {isCreatingCustom && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                  <Sparkles size={13} className="text-teal-600" />
                  Create Custom Category
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreatingCustom(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-teal-100 hover:text-slate-600 transition"
                  title="Close"
                >
                  <X size={14} />
                </button>
              </div>

              <input
                type="text"
                autoFocus
                value={customCategoryName}
                onChange={(e) => setCustomCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCustomCategory();
                  }
                }}
                placeholder="Category name (e.g. Internet, Gym, Pet Care)..."
                className="w-full rounded-xl border border-teal-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 transition"
              />

              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-teal-900/70 mb-1.5">
                  Select Color Accent
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCustomCategoryColor(c)}
                      className={`h-6 w-6 rounded-full transition-transform active:scale-90 ${
                        customCategoryColor === c
                          ? 'ring-2 ring-teal-600 ring-offset-2 scale-110'
                          : 'hover:scale-105 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-teal-200/60">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingCustom(false);
                    setCustomCategoryName('');
                  }}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustomCategory}
                  disabled={!customCategoryName.trim()}
                  className="flex items-center gap-1 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700 transition active:scale-95 disabled:opacity-50"
                >
                  <Plus size={13} />
                  <span>Add & Select</span>
                </button>
              </div>
            </div>
          )}

          {/* Spender Selector + Compact Collapsible Note Toggle */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600">
                Spent By *
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowNote((prev) => {
                    const next = !prev;
                    if (next) {
                      window.setTimeout(() => noteInputRef.current?.focus(), 0);
                    }
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition active:scale-95 ${
                  showNote || note.trim()
                    ? 'bg-teal-100 text-teal-800'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Plus size={10} />
                <span>{showNote ? 'Hide Note' : note.trim() ? 'Note Added' : 'Add Note'}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {(['Shared', 'Masum', 'Toyeeba', 'Nida', 'Parents'] as SpenderType[]).map((person) => (
                <button
                  key={person}
                  type="button"
                  onClick={() => setSpentBy(person)}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold transition active:scale-95 ${
                    spentBy === person
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/30 ring-2 ring-teal-600 ring-offset-1'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <SpenderIcon spender={person} size={16} />
                  <span>{person}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible Notes Field (expands only on tap or when editing a note) */}
          {showNote && (
            <div className="animate-in fade-in duration-150">
              <input
                ref={noteInputRef}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Write optional note..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 sm:py-2.5 text-[15px] sm:text-sm text-slate-800 outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 transition"
              />
            </div>
          )}

          {/* Action Buttons: clean 2-row grid on mobile, inline row on desktop */}
          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 sm:gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="sm:order-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition active:scale-95 whitespace-nowrap"
            >
              Cancel
            </button>
            {!initialData && (
              <button
                type="button"
                onClick={handleSaveAndAddNext}
                className="sm:order-2 flex items-center justify-center gap-1.5 rounded-2xl border border-teal-200 bg-teal-50 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-teal-800 hover:bg-teal-100 transition active:scale-95 whitespace-nowrap"
              >
                <Plus size={15} />
                <span>Save &amp; Next</span>
              </button>
            )}
            <button
              type="submit"
              className={`${
                !initialData ? 'col-span-2 sm:col-span-1' : ''
              } sm:order-3 flex items-center justify-center gap-2 rounded-2xl bg-teal-600 px-5 sm:px-7 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-white shadow-md shadow-teal-600/25 hover:bg-teal-700 transition active:scale-95 whitespace-nowrap`}
            >
              <Check size={17} />
              <span>{initialData ? 'Save Changes' : 'Add Expense'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
