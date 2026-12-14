'use client';

import React, { useMemo } from 'react';
import { Palette, RotateCcw, Sparkles } from 'lucide-react';
import { ExpenseCategory } from '@/lib/types';
import {
  CATEGORY_COLOR_PALETTE,
  isCategoryColorUsed,
  pickUniqueCategoryColor,
} from '@/lib/utils';

interface CategoryColorPickerProps {
  categories: ExpenseCategory[];
  isCustom: boolean;
  onToggleCustom: (next: boolean) => void;
  color: string;
  onChangeColor: (nextColor: string) => void;
}

/**
 * Displays an automatic unique color badge by default with an opt-in Custom Color picker
 * that hides already-used preset colors and warns against duplicate selections.
 */
export function CategoryColorPicker({
  categories,
  isCustom,
  onToggleCustom,
  color,
  onChangeColor,
}: CategoryColorPickerProps) {
  const autoColor = useMemo(() => pickUniqueCategoryColor(categories), [categories]);

  const unusedPresets = useMemo(
    () => CATEGORY_COLOR_PALETTE.filter((c) => !isCategoryColorUsed(c, categories)).slice(0, 12),
    [categories]
  );

  const isDuplicateCustom = isCustom && isCategoryColorUsed(color, categories);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-5 w-5 rounded-full shrink-0 ring-2 ring-white shadow-xs"
            style={{ backgroundColor: isCustom ? color : autoColor }}
          />
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
              {!isCustom && <Sparkles size={11} className="text-teal-600 shrink-0" />}
              <span className="truncate">
                {isCustom ? 'Custom Color' : 'Auto Unique Color'}
              </span>
            </span>
            <span className="ml-1.5 text-[10px] font-mono text-slate-400">
              {(isCustom ? color : autoColor).toUpperCase()}
            </span>
          </div>
        </div>

        {isCustom ? (
          <button
            type="button"
            onClick={() => {
              onToggleCustom(false);
              onChangeColor(autoColor);
            }}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 transition active:scale-95"
          >
            <RotateCcw size={11} />
            <span>Auto</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onChangeColor(autoColor);
              onToggleCustom(true);
            }}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 hover:bg-teal-100 transition active:scale-95"
          >
            <Palette size={11} />
            <span>Custom Color</span>
          </button>
        )}
      </div>

      {isCustom && (
        <div className="rounded-xl border border-slate-200 bg-white/90 p-2.5 space-y-2 animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(color) ? color : autoColor}
                onChange={(e) => onChangeColor(e.target.value.toLowerCase())}
                className="h-7 w-9 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5"
              />
              <span>কালার পিকার থেকে পছন্দ করুন</span>
            </label>
          </div>

          {unusedPresets.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
              {unusedPresets.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChangeColor(c)}
                  className={`h-6 w-6 rounded-full transition-transform active:scale-90 ${
                    color.toLowerCase() === c.toLowerCase()
                      ? 'ring-2 ring-slate-900 ring-offset-2 scale-110'
                      : 'hover:scale-105 opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
            </div>
          )}

          {isDuplicateCustom && (
            <p className="text-[11px] font-semibold text-rose-600">
              এই কালারটি অন্য ক্যাটাগরিতে ব্যবহৃত হচ্ছে — অনুগ্রহ করে ভিন্ন কালার বেছে নিন অথবা Auto চাপুন।
            </p>
          )}
        </div>
      )}
    </div>
  );
}
