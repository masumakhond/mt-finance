import { ExpenseCategory, PaymentMethodType, SpenderType } from './types';
import { ExpenseTitleSuggestion } from './utils';

export type SmartCategorySuggestion =
  | {
      kind: 'existing';
      category: ExpenseCategory;
      reason: string;
    }
  | {
      kind: 'new';
      suggestedLabel: string;
      suggestedEnglishLabel: string;
      suggestedColor: string;
      suggestedIcon: string;
      reason: string;
    };

export interface ParsedSmartExpense {
  raw: string;
  title: string;
  amount: number | null;
  spentBy: SpenderType | null;
  paymentMethod: PaymentMethodType | null;
  categorySuggestion: SmartCategorySuggestion | null;
}

const BENGALI_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeBengaliDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] ?? d);
}

interface KeywordCategoryRule {
  keywords: string[];
  categoryHints: string[];
  fallbackNew: {
    label: string;
    englishLabel: string;
    color: string;
    icon: string;
  };
  displayReason: string;
}

const KEYWORD_RULES: KeywordCategoryRule[] = [
  {
    keywords: [
      'রিক্সা', 'রিকশা', 'অটো', 'সিএনজি', 'বাস', 'মেট্রো', 'উবার', 'পাঠাও', 'ইনড্রাইভ',
      'ভ্যান', 'নৌকা', 'লঞ্চ', 'ট্রেন', 'টিকিট', 'গাড়ি', 'পেট্রোল', 'অকটেন', 'পার্কিং',
      'যাতায়াত', 'যাতায়াত', 'ভাড়া', 'ভাড়া',
      'rickshaw', 'cng', 'bus', 'metro', 'uber', 'pathao', 'indrive', 'fuel', 'petrol', 'transport', 'fare',
    ],
    categoryHints: ['transport', 'যাতায়াত', 'যাতায়াত', 'ভাড়া', 'ভাড়া', 'রিক্সা', 'গাড়ি'],
    fallbackNew: {
      label: 'যাতায়াত (Transport)',
      englishLabel: 'Transport',
      color: '#06b6d4',
      icon: 'Car',
    },
    displayReason: 'যাতায়াত সম্পর্কিত',
  },
  {
    keywords: [
      'নাস্তা', 'নাশতা', 'চা', 'কফি', 'বিস্কুট', 'কেক', 'সিঙ্গারা', 'সমুচা', 'পিঠা',
      'পুরি', 'রোল', 'স্যান্ডউইচ', 'বার্গার', 'পিজ্জা', 'চটপটি', 'ফুচকা', 'আইসক্রিম',
      'বিরিয়ানি', 'কাচ্চি', 'তেহারি', 'খিচুড়ি', 'রেস্টুরেন্ট', 'হোটেল', 'ফুডপান্ডা',
      'লাঞ্চ', 'ডিনার', 'নুডলস', 'পাস্তা', 'মিষ্টি', 'দই', 'পান',
      'tea', 'coffee', 'snacks', 'nasta', 'breakfast', 'lunch', 'dinner', 'biryani', 'restaurant', 'foodpanda', 'cafe',
    ],
    categoryHints: ['নাস্তা', 'নাশতা', 'dining', 'খাবার', 'রেস্টুরেন্ট', 'চা', 'snacks'],
    fallbackNew: {
      label: 'নাস্তা ও খাবার (Snacks & Dining)',
      englishLabel: 'Snacks & Dining',
      color: '#f97316',
      icon: 'Utensils',
    },
    displayReason: 'নাস্তা ও খাবার সম্পর্কিত',
  },
  {
    keywords: [
      'বাজার', 'মুদি', 'চাল', 'ডাল', 'তেল', 'সয়াবিন', 'সরিষা', 'লবণ', 'চিনি', 'পেঁয়াজ', 'পেয়াজ',
      'রসুন', 'আদা', 'আলু', 'সবজি', 'শাক', 'মাছ', 'মাংস', 'মুরগি', 'গরু', 'খাসি', 'ইলিশ',
      'ডিম', 'দুধ', 'মসলা', 'আটা', 'ময়দা', 'সুজি', 'সেমাই', 'পানি', 'মিনারেল',
      'ফল', 'আম', 'কলা', 'আপেল', 'কমলা', 'মাল্টা', 'খেজুর', 'তরমুজ', 'শসা', 'টমেটো', 'মরিচ',
      'grocery', 'groceries', 'bajar', 'bazaar', 'fish', 'meat', 'chicken', 'egg', 'milk', 'rice', 'veg', 'fruit',
    ],
    categoryHints: ['groceries', 'বাজার', 'মুদি', 'সবজি', 'ফল'],
    fallbackNew: {
      label: 'বাজার ও মুদি (Groceries)',
      englishLabel: 'Groceries',
      color: '#10b981',
      icon: 'ShoppingCart',
    },
    displayReason: 'বাজার ও মুদি সম্পর্কিত',
  },
  {
    keywords: [
      'ওষুধ', 'ঔষধ', 'ডাক্তার', 'হাসপাতাল', 'ক্লিনিক', 'ফার্মেসি', 'টেস্ট', 'রক্ত', 'এক্সরে',
      'নাপা', 'প্যারাসিটামল', 'সিরাপ', 'ইনসুলিন', 'চশমা', 'দাঁত', 'চেকআপ', 'চিকিৎসা', 'সার্জারি',
      'medicine', 'doctor', 'pharmacy', 'hospital', 'clinic', 'medical', 'health', 'checkup', 'test',
    ],
    categoryHints: ['medical', 'স্বাস্থ্য', 'ওষুধ', 'ঔষধ', 'চিকিৎসা', 'ডাক্তার'],
    fallbackNew: {
      label: 'স্বাস্থ্য ও ওষুধ (Healthcare)',
      englishLabel: 'Healthcare & Medicine',
      color: '#ef4444',
      icon: 'HeartPulse',
    },
    displayReason: 'স্বাস্থ্য ও চিকিৎসা সম্পর্কিত',
  },
  {
    keywords: [
      'ডায়াপার', 'ডায়াপার', 'প্যাম্পার্স', 'ল্যাকটোজেন', 'ফর্মুলা', 'সেরেলাক', 'বেবি', 'বাচ্চা',
      'খেলনা', 'খাতা', 'কলম', 'পেন্সিল', 'বই', 'স্কুল', 'কলেজ', 'টিউশন', 'কোচিং', 'ভর্তি',
      'নিদা', 'নিদার', 'diaper', 'pampers', 'lactogen', 'baby', 'toy', 'school', 'book', 'pen', 'tuition', 'education',
    ],
    categoryHints: ['education', 'বাচ্চা', 'শিক্ষা', 'নিদা', 'শিশু', 'child'],
    fallbackNew: {
      label: 'বাচ্চা ও শিক্ষা (Child & Edu)',
      englishLabel: 'Child & Education',
      color: '#8b5cf6',
      icon: 'GraduationCap',
    },
    displayReason: 'বাচ্চা ও শিক্ষা সম্পর্কিত',
  },
  {
    keywords: [
      'বিদ্যুৎ', 'কারেন্ট', 'ডেসকো', 'নেসকো', 'পল্লী', 'গ্যাস', 'তিতাস', 'ওয়াসা', 'পানির বিল',
      'ইন্টারনেট', 'ওয়াইফাই', 'ব্রডব্যান্ড', 'রিচার্জ', 'ফ্লেক্সিলোড', 'এমবি', 'মিনিট', 'সার্ভিস চার্জ', 'বিল',
      'electricity', 'desco', 'gas', 'titas', 'wasa', 'wifi', 'internet', 'recharge', 'bill', 'utility', 'mobile',
    ],
    categoryHints: ['utilities', 'ইউটিলিটি', 'বিল', 'ইন্টারনেট', 'রিচার্জ', 'electricity'],
    fallbackNew: {
      label: 'ইউটিলিটি ও বিল (Utilities)',
      englishLabel: 'Utilities & Bills',
      color: '#f59e0b',
      icon: 'Zap',
    },
    displayReason: 'বিল ও রিচার্জ সম্পর্কিত',
  },
  {
    keywords: [
      'সেলুন', 'চুল কাটা', 'চুল', 'দাড়ি', 'দাড়ি', 'শেভ', 'পার্লার', 'ফেসিয়াল', 'থ্রেডিং', 'মেহেদী',
      'salon', 'haircut', 'barber', 'shave', 'parlor', 'parlour', 'grooming', 'facial',
    ],
    categoryHints: ['সেলুন', 'গ্রুমিং', 'পার্লার', 'salon', 'grooming', 'personal'],
    fallbackNew: {
      label: 'সেলুন ও গ্রুমিং (Grooming)',
      englishLabel: 'Grooming & Salon',
      color: '#8b5cf6',
      icon: 'Scissors',
    },
    displayReason: 'গ্রুমিং ও সেলুন সম্পর্কিত',
  },
  {
    keywords: [
      'লন্ড্রি', 'ইস্ত্রি', 'আয়রন', 'ধোয়া', 'ডিটারজেন্ট', 'সার্ফ', 'ভিম', 'হারপিক', 'সাবান',
      'বুয়া', 'কাজের লোক', 'পরিষ্কার', 'ময়লা', 'ডাস্টবিন',
      'laundry', 'iron', 'detergent', 'cleaner', 'maid', 'cleaning',
    ],
    categoryHints: ['লন্ড্রি', 'পরিষ্কার', 'গৃহস্থালি', 'laundry', 'clean', 'household'],
    fallbackNew: {
      label: 'লন্ড্রি ও গৃহস্থালি (Household)',
      englishLabel: 'Laundry & Household',
      color: '#14b8a6',
      icon: 'Sparkles',
    },
    displayReason: 'গৃহস্থালি ও পরিষ্কার সম্পর্কিত',
  },
  {
    keywords: [
      'বিড়াল', 'বিড়াল', 'কুকুর', 'পাখি', 'মাছের খাবার', 'লিটার', 'ভেট', 'পোষা',
      'cat', 'kitten', 'pet', 'vet', 'litter', 'dog',
    ],
    categoryHints: ['পোষা', 'বিড়াল', 'pet'],
    fallbackNew: {
      label: 'পোষা প্রাণী (Pet Care)',
      englishLabel: 'Pet Care',
      color: '#f59e0b',
      icon: 'PawPrint',
    },
    displayReason: 'পোষা প্রাণী সম্পর্কিত',
  },
  {
    keywords: [
      'বাসা ভাড়া', 'বাসা ভাড়া', 'ফ্ল্যাট', 'বাড়ি ভাড়া', 'মেরামত', 'মিস্ত্রি', 'প্লাম্বার', 'তালা', 'চাবি', 'রং',
      'rent', 'flat', 'house', 'repair', 'plumber', 'electrician', 'maintenance',
    ],
    categoryHints: ['rent', 'বাসা', 'ফ্ল্যাট', 'মেরামত', 'house'],
    fallbackNew: {
      label: 'বাসা ও মেরামত (Home & Rent)',
      englishLabel: 'Home & Rent',
      color: '#6366f1',
      icon: 'Home',
    },
    displayReason: 'বাসা ও মেরামত সম্পর্কিত',
  },
  {
    keywords: [
      'জামা', 'শার্ট', 'প্যান্ট', 'জুতা', 'স্যান্ডেল', 'শাড়ি', 'পাঞ্জাবি', 'বোরকা', 'হিজাব', 'ওড়না',
      'কাপড়', 'দর্জি', 'টেইলার', 'কসমেটিক্স', 'শ্যাম্পু', 'লোশন', 'ক্রিম', 'পারফিউম', 'চার্জার', 'হেডফোন',
      'shopping', 'shirt', 'pant', 'shoe', 'sandal', 'dress', 'clothes', 'tailor', 'charger', 'gadget',
    ],
    categoryHints: ['shopping', 'কেনাকাটা', 'শপিং', 'কাপড়', 'clothes'],
    fallbackNew: {
      label: 'কেনাকাটা ও পোশাক (Shopping)',
      englishLabel: 'Shopping',
      color: '#ec4899',
      icon: 'ShoppingBag',
    },
    displayReason: 'কেনাকাটা ও পোশাক সম্পর্কিত',
  },
  {
    keywords: [
      'গিফট', 'উপহার', 'হাদিয়া', 'সালামি', 'দান', 'সদকা', 'যাকাত', 'ফিতরা', 'মসজিদ', 'মাদ্রাসা', 'ভিক্ষা',
      'gift', 'present', 'charity', 'zakat', 'sadaqah', 'donation',
    ],
    categoryHints: ['charity', 'গিফট', 'উপহার', 'দান', 'সদকা', 'হাদিয়া', 'gift'],
    fallbackNew: {
      label: 'উপহার ও দান (Gift & Charity)',
      englishLabel: 'Gift & Charity',
      color: '#84cc16',
      icon: 'Gift',
    },
    displayReason: 'উপহার ও দান সম্পর্কিত',
  },
  {
    keywords: [
      'ঘোরা', 'ভ্রমণ', 'ট্যুর', 'সিনেমা', 'পার্ক', 'পিকনিক', 'রিসোর্ট', 'চিড়িয়াখানা',
      'travel', 'tour', 'outing', 'movie', 'park', 'picnic', 'resort', 'entertainment',
    ],
    categoryHints: ['entertainment', 'বিনোদন', 'ভ্রমণ', 'ট্যুর', 'outing'],
    fallbackNew: {
      label: 'বিনোদন ও ভ্রমণ (Outing)',
      englishLabel: 'Entertainment & Travel',
      color: '#14b8a6',
      icon: 'Plane',
    },
    displayReason: 'ভ্রমণ ও বিনোদন সম্পর্কিত',
  },
];

const PAYMENT_KEYWORDS: { pattern: RegExp; method: PaymentMethodType }[] = [
  { pattern: /(?:^|\s)(?:বিকাশ|bkash|b-kash)(?=\s|$)/i, method: 'bKash' },
  { pattern: /(?:^|\s)(?:নগদে|nagad|নগদ)(?=\s|$)/i, method: 'Nagad' },
  { pattern: /(?:^|\s)(?:ক্রেডিট\s*কার্ড|ডেবিট\s*কার্ড|কার্ড|card|visa|mastercard)(?=\s|$)/i, method: 'Credit Card' },
  { pattern: /(?:^|\s)(?:ব্যাংক|ব্যাংক\s*ট্রান্সফার|bank|transfer|npsb|beftn)(?=\s|$)/i, method: 'Bank Transfer' },
  { pattern: /(?:^|\s)(?:ক্যাশ|নগদ\s*টাকা|হাতে|cash)(?=\s|$)/i, method: 'Cash' },
];

const SPENDER_KEYWORDS: { pattern: RegExp; spender: SpenderType }[] = [
  { pattern: /(?:^|\s)(?:নিদার|নিদা|nida|বাচ্চা|বেবি|baby)(?=\s|$)/i, spender: 'Nida' },
  { pattern: /(?:^|\s)(?:বাবার|বাবা|মায়ের|মা|আব্বুর|আব্বু|আম্মুর|আম্মু|আব্বা|আম্মা|parents)(?=\s|$)/i, spender: 'Parents' },
  { pattern: /(?:^|\s)(?:তয়িবার|তয়িবা|তোয়িবা|তইবা|toyeeba)(?=\s|$)/i, spender: 'Toyeeba' },
  { pattern: /(?:^|\s)(?:মাসুমের|মাসুম|masum)(?=\s|$)/i, spender: 'Masum' },
  { pattern: /(?:^|\s)(?:শেয়ার্ড|শেয়ার|shared|সংসার|ফ্যামিলি|family)(?=\s|$)/i, spender: 'Shared' },
];

const SUGGESTION_COLOR_PALETTE = [
  '#14b8a6',
  '#06b6d4',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#10b981',
];

function findMatchingCategoryByHints(
  categories: ExpenseCategory[],
  hints: string[]
): ExpenseCategory | undefined {
  for (const cat of categories) {
    const idLower = cat.id.toLowerCase();
    const labelLower = cat.label.toLowerCase();
    const engLower = (cat.englishLabel || '').toLowerCase();
    for (const hint of hints) {
      const h = hint.toLowerCase();
      if (idLower === h || labelLower.includes(h) || engLower.includes(h)) {
        return cat;
      }
    }
  }
  return undefined;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[(),/\\\-_.৳+]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Suggests either an existing category (from past title history, category labels, or Bangla/English keywords)
 * or proposes creating a new category when no existing category fits.
 */
export function suggestCategoryForTitle(
  rawTitle: string,
  categories: ExpenseCategory[],
  titleSuggestions: ExpenseTitleSuggestion[] = []
): SmartCategorySuggestion | null {
  const cleanTitle = rawTitle.trim().replace(/\s+/g, ' ');
  if (cleanTitle.length < 2) return null;

  const lowerTitle = cleanTitle.toLowerCase();
  const catMap = new Map(categories.map((c) => [c.id, c]));

  // 1. Direct or strong match from previously logged titles
  const exactHistory = titleSuggestions.find((s) => s.title.toLowerCase() === lowerTitle);
  if (exactHistory?.category && catMap.has(exactHistory.category)) {
    return {
      kind: 'existing',
      category: catMap.get(exactHistory.category)!,
      reason: 'আগের হিস্টোরি থেকে ম্যাচ করেছে',
    };
  }

  const titleTokens = tokenize(cleanTitle);
  for (const item of titleSuggestions) {
    if (!item.category || !catMap.has(item.category)) continue;
    const itemLower = item.title.toLowerCase();
    if (
      itemLower.includes(lowerTitle) ||
      (titleTokens.length > 0 && titleTokens.some((tok) => itemLower === tok || itemLower.startsWith(`${tok} `)))
    ) {
      return {
        kind: 'existing',
        category: catMap.get(item.category)!,
        reason: `"${item.title}" এর ক্যাটাগরি`,
      };
    }
  }

  // 2. Direct token match against existing category names
  for (const cat of categories) {
    const catTokens = tokenize(`${cat.label} ${cat.englishLabel || ''}`);
    if (titleTokens.some((tok) => catTokens.some((ct) => ct === tok || (tok.length >= 3 && ct.includes(tok))))) {
      return {
        kind: 'existing',
        category: cat,
        reason: 'ক্যাটাগরির নামের সাথে মিলেছে',
      };
    }
  }

  // 3. Bangla + Banglish + English keyword rules
  let bestRule: KeywordCategoryRule | null = null;
  let bestScore = 0;

  for (const rule of KEYWORD_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      const kwLower = kw.toLowerCase();
      if (lowerTitle === kwLower) {
        score += 3;
      } else if (lowerTitle.includes(kwLower)) {
        score += kwLower.length >= 4 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (bestRule && bestScore > 0) {
    const matchedCat = findMatchingCategoryByHints(categories, bestRule.categoryHints);
    if (matchedCat) {
      return {
        kind: 'existing',
        category: matchedCat,
        reason: bestRule.displayReason,
      };
    }
    return {
      kind: 'new',
      suggestedLabel: bestRule.fallbackNew.label,
      suggestedEnglishLabel: bestRule.fallbackNew.englishLabel,
      suggestedColor: bestRule.fallbackNew.color,
      suggestedIcon: bestRule.fallbackNew.icon,
      reason: `${bestRule.displayReason} — এখনো এই ক্যাটাগরি নেই`,
    };
  }

  // 4. Unrecognized item: propose creating a clean custom category named after the title
  const words = cleanTitle.split(' ').slice(0, 2).join(' ');
  const colorIdx = cleanTitle.length % SUGGESTION_COLOR_PALETTE.length;
  return {
    kind: 'new',
    suggestedLabel: words,
    suggestedEnglishLabel: words,
    suggestedColor: SUGGESTION_COLOR_PALETTE[colorIdx],
    suggestedIcon: 'Tag',
    reason: 'আগের কোনো ক্যাটাগরিতে পাওয়া যায়নি',
  };
}

/**
 * Parses a natural-language expense string like:
 * - "রিক্সা ভাড়া ৫০"
 * - "নিদার ডায়াপার ৬৫০ বিকাশ"
 * - "চা বিস্কুট 40 cash"
 */
export function parseSmartExpenseInput(
  rawInput: string,
  categories: ExpenseCategory[],
  titleSuggestions: ExpenseTitleSuggestion[] = []
): ParsedSmartExpense {
  const raw = rawInput.trim().replace(/\s+/g, ' ');
  if (!raw) {
    return {
      raw: '',
      title: '',
      amount: null,
      spentBy: null,
      paymentMethod: null,
      categorySuggestion: null,
    };
  }

  // Check "নগদ টাকা" first so it maps to Cash rather than Nagad
  let paymentMethod: PaymentMethodType | null = null;
  let working = ` ${raw} `;

  if (/(?:^|\s)নগদ\s*টাকা(?=\s|$)/i.test(working)) {
    paymentMethod = 'Cash';
    working = working.replace(/(?:^|\s)নগদ\s*টাকা(?=\s|$)/gi, ' ');
  } else {
    for (const rule of PAYMENT_KEYWORDS) {
      if (rule.pattern.test(working)) {
        paymentMethod = rule.method;
        working = working.replace(rule.pattern, ' ');
        break;
      }
    }
  }

  // Detect Spender (only strip trailing/standalone tag words like "@মাসুম" or trailing "মাসুম"/"shared";
  // keep possessives like "নিদার ডায়াপার" or "বাবার ওষুধ" inside title!)
  let spentBy: SpenderType | null = null;
  for (const rule of SPENDER_KEYWORDS) {
    if (rule.pattern.test(working)) {
      spentBy = rule.spender;
      break;
    }
  }

  // Strip @tag or standalone trailing spender tag if there are other words for the title
  working = working.replace(/\s+@(?:masum|toyeeba|nida|parents|shared|মাসুম|তয়িবা|নিদা|বাবা|মা)\b/gi, ' ');

  // Normalize Bengali digits on a parallel copy to detect amount accurately
  const normalizedWorking = normalizeBengaliDigits(working);
  let amount: number | null = null;
  let titleWithoutAmount = working;

  const currencyAmountRegex =
    /(?:৳|tk|bdt|টাকা)\s*(\d+(?:,\d{3})*(?:\.\d+)?)|(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:৳|tk|bdt|টাকা)/i;
  const currencyMatch = normalizedWorking.match(currencyAmountRegex);

  if (currencyMatch) {
    const numStr = (currencyMatch[1] || currencyMatch[2] || '').replace(/,/g, '');
    const parsed = parseFloat(numStr);
    if (!isNaN(parsed) && parsed > 0) {
      amount = parsed;
      // Remove corresponding Bengali/English number + currency token from original text
      titleWithoutAmount = working.replace(
        /(?:৳|tk|bdt|টাকা)\s*[0-9০-৯]+(?:,[0-9০-৯]{3})*(?:\.[0-9০-৯]+)?|[0-9০-৯]+(?:,[0-9০-৯]{3})*(?:\.[0-9০-৯]+)?\s*(?:৳|tk|bdt|টাকা)/i,
        ' '
      );
    }
  } else {
    // Match the last standalone numeric token in the text
    const numberTokens = Array.from(normalizedWorking.matchAll(/(?:^|\s)(\d+(?:,\d{3})*(?:\.\d+)?)(?=\s|$)/g));
    if (numberTokens.length > 0) {
      const lastMatch = numberTokens[numberTokens.length - 1];
      const parsed = parseFloat(lastMatch[1].replace(/,/g, ''));
      if (!isNaN(parsed) && parsed > 0) {
        amount = parsed;
        // Remove the last Bengali/English number token
        const origTokens = Array.from(working.matchAll(/(?:^|\s)([0-9০-৯]+(?:,[0-9০-৯]{3})*(?:\.[0-9০-৯]+)?)(?=\s|$)/g));
        const target = origTokens[origTokens.length - 1];
        if (target && typeof target.index === 'number') {
          const start = target.index;
          const end = start + target[0].length;
          titleWithoutAmount = `${working.slice(0, start)} ${working.slice(end)}`;
        }
      }
    }
  }

  // Strip standalone currency words left behind
  let cleanTitle = titleWithoutAmount
    .replace(/(?:^|\s)(?:৳|tk|bdt|টাকা)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // If cleanTitle ends with a standalone non-possessive spender tag (e.g. "রিক্সা ভাড়া ৫০ মাসুম"), trim trailing tag
  cleanTitle = cleanTitle
    .replace(/\s+(?:masum|toyeeba|nida|parents|shared|মাসুম|তয়িবা|তোয়িবা|শেয়ার|শেয়ার্ড)$/i, '')
    .trim();

  const categorySuggestion = cleanTitle
    ? suggestCategoryForTitle(cleanTitle, categories, titleSuggestions)
    : null;

  return {
    raw,
    title: cleanTitle,
    amount,
    spentBy,
    paymentMethod,
    categorySuggestion,
  };
}
