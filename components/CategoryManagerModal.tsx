'use client';

import React, { useState } from 'react';
import { X, Plus, Trash2, Palette, Edit2, GitMerge, Check } from 'lucide-react';
import { ExpenseCategory } from '@/lib/types';

interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: ExpenseCategory[];
  categoryCounts?: Map<string, number>;
  onAddCategory: (newCategory: ExpenseCategory) => void;
  onRenameCategory?: (categoryId: string, newLabel: string) => void;
  onMergeCategory?: (sourceId: string, targetId: string) => void;
  onDeleteCategory: (categoryId: string) => void;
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

export function CategoryManagerModal({
  isOpen,
  onClose,
  categories,
  categoryCounts,
  onAddCategory,
  onRenameCategory,
  onMergeCategory,
  onDeleteCategory,
}: CategoryManagerModalProps) {
  const [label, setLabel] = useState('');
  const [color, setColor] = useState(COLOR_OPTIONS[0]);
  const [duplicateWarning, setDuplicateWarning] = useState('');

  // Inline rename & merge states
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [mergingId, setMergingId] = useState<string | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState('');

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;

    const existing = categories.find(
      (c) =>
        c.label.trim().toLowerCase() === trimmed.toLowerCase() ||
        (c.englishLabel && c.englishLabel.trim().toLowerCase() === trimmed.toLowerCase())
    );
    if (existing) {
      setDuplicateWarning(`"${existing.label}" already exists!`);
      return;
    }

    setDuplicateWarning('');
    const id = `custom-${trimmed.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`;
    const newCat: ExpenseCategory = {
      id,
      label: trimmed,
      englishLabel: trimmed,
      color,
      icon: 'Tag',
      isCustom: true,
    };

    onAddCategory(newCat);
    setLabel('');
    setColor(COLOR_OPTIONS[0]);
  };

  const handleConfirmRename = (catId: string) => {
    const trimmed = renameVal.trim().replace(/\s+/g, ' ');
    if (!trimmed || !onRenameCategory) return;
    onRenameCategory(catId, trimmed);
    setRenamingId(null);
    setRenameVal('');
  };

  const handleConfirmMerge = (sourceId: string) => {
    if (!mergeTargetId || sourceId === mergeTargetId || !onMergeCategory) return;
    onMergeCategory(sourceId, mergeTargetId);
    setMergingId(null);
    setMergeTargetId('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/35 p-0 sm:p-4 backdrop-blur-md transition-all">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl ios-glass-sheet p-5 sm:p-6 max-h-[92vh] overflow-y-auto pb-[env(safe-area-inset-bottom,20px)] sm:pb-6">
        {/* Mobile Pull Handle */}
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300 sm:hidden" />

        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-slate-800">
            <Palette size={20} className="text-teal-600" />
            <h3 className="text-base font-bold">Customize Categories</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 transition active:scale-90"
          >
            <X size={20} />
          </button>
        </div>

        {/* Add New Category Form */}
        <form onSubmit={handleAdd} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Category Name
            </label>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (duplicateWarning) setDuplicateWarning('');
              }}
              placeholder="e.g. Gym & Fitness, Pet Care..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base sm:text-sm text-slate-800 outline-none focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-100 transition"
            />
            {duplicateWarning && (
              <p className="mt-1 text-[11px] font-semibold text-amber-700">{duplicateWarning}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Choose Color
            </label>
            <div className="flex flex-wrap gap-2.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-8 w-8 sm:h-7 sm:w-7 rounded-full transition-all active:scale-90 ${
                    color === c ? 'scale-115 ring-3 ring-slate-900 ring-offset-2' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 py-3.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-teal-600/30 hover:bg-teal-700 transition active:scale-95"
          >
            <Plus size={18} /> Add Category
          </button>
        </form>

        {/* Category List */}
        <div className="mt-5 border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Active Categories ({categories.length})
            </h4>
            {onMergeCategory && (
              <span className="text-[10px] text-slate-400 font-medium">
                Use Merge to clean duplicates
              </span>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {categories.map((cat) => {
              const count = categoryCounts?.get(cat.id) || 0;
              const isRenaming = renamingId === cat.id;
              const isMerging = mergingId === cat.id;
              const otherCategories = categories.filter((c) => c.id !== cat.id);

              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/90 p-2.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className="h-3.5 w-3.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameVal}
                          onChange={(e) => setRenameVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleConfirmRename(cat.id);
                            } else if (e.key === 'Escape') {
                              setRenamingId(null);
                            }
                          }}
                          className="w-full rounded-lg border border-teal-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none"
                        />
                      ) : (
                        <span className="font-semibold text-slate-700 truncate">{cat.label}</span>
                      )}
                      <span className="shrink-0 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {count}
                      </span>
                    </div>

                    {cat.isCustom && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {isRenaming ? (
                          <button
                            type="button"
                            onClick={() => handleConfirmRename(cat.id)}
                            className="rounded-lg p-1.5 bg-teal-600 text-white hover:bg-teal-700 transition"
                            title="Save name"
                          >
                            <Check size={14} />
                          </button>
                        ) : (
                          onRenameCategory && (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(cat.id);
                                setRenameVal(cat.label);
                                setMergingId(null);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition"
                              title="Rename category"
                            >
                              <Edit2 size={14} />
                            </button>
                          )
                        )}

                        {onMergeCategory && otherCategories.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isMerging) {
                                setMergingId(null);
                              } else {
                                setMergingId(cat.id);
                                setMergeTargetId(otherCategories[0]?.id || '');
                                setRenamingId(null);
                              }
                            }}
                            className={`rounded-lg p-1.5 transition ${
                              isMerging
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'text-slate-400 hover:bg-indigo-50 hover:text-indigo-600'
                            }`}
                            title="Merge into another category"
                          >
                            <GitMerge size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (
                              count > 0 &&
                              !confirm(
                                `"${cat.label}" is used by ${count} expense(s). Tip: Use Merge instead to move them! Delete anyway?`
                              )
                            ) {
                              return;
                            }
                            onDeleteCategory(cat.id);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition active:scale-90"
                          title="Delete category"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {isMerging && otherCategories.length > 0 && (
                    <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-200/70">
                      <select
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                        className="flex-1 rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 outline-none"
                      >
                        {otherCategories.map((target) => (
                          <option key={target.id} value={target.id}>
                            Move {count} item(s) → {target.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleConfirmMerge(cat.id)}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 active:scale-95 transition"
                      >
                        Merge
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
