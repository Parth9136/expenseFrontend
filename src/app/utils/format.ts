export interface Transaction {
  external_id?: string;
  amount: number;
  merchant: string;
  currency?: string;
  user_id?: string;
  transaction_type?: string;
  platform?: string;
  category?: string;
  created_at?: string | number | Date;
}

/** Formats a number in Indian numbering (1,00,000) with optional decimals. */
export const formatINR = (value: number | string | undefined | null, decimals = 0): string => {
  const num = typeof value === 'string' ? parseFloat(value) : value ?? 0;
  if (!isFinite(num)) return '₹0';
  const abs = Math.abs(num);
  const fixed = abs.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  let lastThree = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  if (rest) {
    lastThree = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
  }
  const formatted = decPart ? `${lastThree}.${decPart}` : lastThree;
  return `${num < 0 ? '-' : ''}₹${formatted}`;
};

export const formatCompactINR = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 10000000) return `₹${(value / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `₹${(value / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return formatINR(value);
};

/** Parses strings like '60k', '10 lakh', '1.5 cr', 'Rs. 15,000' to numbers. */
export const parseIndianAmount = (input: string | number | undefined | null): number => {
  if (input === undefined || input === null) return 0;
  if (typeof input === 'number') return isNaN(input) || input < 0 ? 0 : input;
  const text = String(input).toLowerCase().replace(/,/g, '').replace(/rs\.?|inr|₹/g, '').trim();
  const m = text.match(/(\d+(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|l|thousand|k)?/);
  if (!m) return 0;
  const base = parseFloat(m[1]);
  const unit = (m[2] || '').trim();
  let mult = 1;
  if (/^(cr|crore|crores)$/.test(unit)) mult = 10000000;
  else if (/^(l|lac|lakh|lacs|lakhs)$/.test(unit)) mult = 100000;
  else if (/^(k|thousand)$/.test(unit)) mult = 1000;
  const res = base * mult;
  return isFinite(res) && res >= 0 ? res : 0;
};

export const toNumberAmount = (v: any): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return isNaN(n) ? 0 : n;
};

export const isDebit = (t: Transaction): boolean =>
  String(t.transaction_type || 'debit').toLowerCase() !== 'credit';

export const toDateObj = (t: Transaction | string | number | Date): Date => {
  const raw = (t as Transaction)?.created_at !== undefined ? (t as Transaction).created_at : t;
  if (raw instanceof Date) return raw;
  if (typeof raw === 'number') return new Date(raw);
  return new Date(String(raw));
};

export const toLocalDateKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const monthKeyOf = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

export const getMonthlyTotal = (expenses: Transaction[], monthKey: string): number =>
  expenses
    .filter(e => isDebit(e) && toLocalDateKey(toDateObj(e)).startsWith(monthKey))
    .reduce((sum, e) => sum + toNumberAmount(e.amount), 0);

export const getDailyTotals = (expenses: Transaction[]): Record<string, number> => {
  const map: Record<string, number> = {};
  for (const e of expenses) {
    if (!isDebit(e)) continue;
    const d = toDateObj(e);
    if (isNaN(d.getTime())) continue;
    const key = toLocalDateKey(d);
    map[key] = (map[key] || 0) + toNumberAmount(e.amount);
  }
  return map;
};

export const formatShortDate = (d: Date): string => {
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'short'});
};

export const formatFullDate = (d: Date): string => {
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {day: 'numeric', month: 'long', year: 'numeric'});
};

export const computeMonthlySpendBudget = (
  profile: {monthly_income?: number; rent_amount?: number; family_support_amount?: number; other_fixed_amount?: number; goal_amount?: number; target_date?: string} | null,
  referenceDate: Date = new Date(),
): {fixedTotal: number; goalMonthly: number; monthlySpendBudget: number; dailyBudget: number} => {
  const todayStart = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const daysInMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0).getDate();
  if (!profile || !profile.monthly_income || profile.monthly_income <= 0) {
    return {fixedTotal: 0, goalMonthly: 0, monthlySpendBudget: 0, dailyBudget: 0};
  }
  const fixedTotal =
    (Number(profile.rent_amount) || 0) +
    (Number(profile.family_support_amount) || 0) +
    (Number(profile.other_fixed_amount) || 0);
  const disposable = Math.max(0, profile.monthly_income - fixedTotal);
  const goalAmount = Number(profile.goal_amount) || 0;
  let goalRequired = 0;
  if (goalAmount > 0) {
    let daysLeft = 365;
    if (profile.target_date) {
      const td = new Date(`${profile.target_date.slice(0, 10)}T00:00:00`);
      if (!isNaN(td.getTime())) {
        daysLeft = Math.max(1, Math.round((td.getTime() - todayStart.getTime()) / (1000 * 86400)));
      }
    }
    const months = Math.max(1, daysLeft / 30.44);
    goalRequired = goalAmount / months;
  }
  const goalFeasible = goalRequired <= disposable;
  // Mirrors dsService plannerService.py: realistic 40% (goal) / 20% (no goal) savings when goal is ambitious
  const goalMonthly = goalRequired > 0 && goalFeasible ? goalRequired : goalAmount > 0 ? disposable * 0.4 : disposable * 0.2;
  const monthlySpendBudget = Math.max(0, disposable - goalMonthly);
  return {
    fixedTotal,
    goalMonthly,
    monthlySpendBudget,
    dailyBudget: monthlySpendBudget > 0 ? monthlySpendBudget / daysInMonth : 0,
  };
};

export const platformBucket = (raw?: string): string => {
  const p = (raw || '').toLowerCase();
  if (p.includes('phonepe')) return 'PhonePe';
  if (p.includes('paytm')) return 'Paytm';
  if (p.includes('google') || p.includes('gpay')) return 'Google Pay';
  if (p.includes('bhim')) return 'BHIM';
  if (p.includes('amazon')) return 'Amazon Pay';
  if (p.includes('credit') || p.includes('card')) return 'Credit Card';
  if (p.includes('icici')) return 'ICICI Bank';
  if (p.includes('hdfc')) return 'HDFC Bank';
  if (p.includes('sbi') || p.includes('state bank')) return 'SBI';
  return raw && raw.trim() ? raw : 'Bank';
};
