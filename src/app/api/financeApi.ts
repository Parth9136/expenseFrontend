import {API_CONFIG} from './config';
import {authFetch, readJson} from './http';
import {getUserId} from './session';
import {Transaction, toNumberAmount} from '../utils/format';

export interface FinancialProfile {
  user_id?: string;
  user_name?: string;
  monthly_income?: number;
  rent_amount?: number;
  family_support_amount?: number;
  other_fixed_amount?: number;
  goal_name?: string;
  goal_amount?: number;
  target_date?: string;
  target_description?: string;
  birthday?: string;
  onboarding_completed?: boolean;
  updated_at?: string;
}

export interface BudgetPlan {
  currency: string;
  generated_on: string;
  monthly_income: number;
  rent: number;
  family_support: number;
  other_fixed: number;
  fixed_total: number;
  disposable_income: number;
  monthly_spend_budget: number;
  daily_budget: number;
  weekly_budget: number;
  days_in_month: number;
  day_of_month: number;
  days_remaining_in_month: number;
  goal: {
    name: string | null;
    amount: number;
    target_date: string;
    days_left: number;
    months_left: number;
    monthly_required: number;
    feasible: boolean;
    monthly_shortfall: number;
    planned_monthly_savings?: number;
  };
  spend_snapshot: {
    current_month_spent: number;
    monthly_avg_total: number;
    monthly_avg_essential: number;
    monthly_avg_discretionary: number;
    avg_spend_on_active_weekend_days: number;
    estimated_monthly_weekend_spend: number;
    protected_essentials: Array<{
      merchant: string;
      monthly_total: number;
      avg_per_transaction: number;
      transactions: number;
      category: string;
    }>;
    top_categories: Array<{category: string; monthly_avg: number; share_pct: number}>;
    top_merchants: Array<{merchant: string; total: number; count: number; avg_per_transaction: number; kind: string; category: string}>;
  };
  category_limits: Array<{
    category: string;
    monthly_limit: number;
    current_monthly_avg: number;
    reason: string;
  }>;
  summary: string;
  monthly_budget_advice: string;
  suggestions: string[];
  weekend_tips: string[];
  ai_powered: boolean;
  ai_note?: string | null;
}

export interface SplitParticipant {
  id: number;
  bill_id: number;
  bill_title: string;
  owner_name?: string;
  user_id: string;
  friend_name: string;
  friend_phone?: string;
  share_amount: number;
  paid_amount: number;
  remaining_amount: number;
  status: string;
  overdue: boolean;
  days_until_due?: number | null;
  due_date?: string | null;
  reminder_count: number;
  last_reminder_at?: string | null;
  paid_at?: string | null;
}

export interface SplitBill {
  id: number;
  user_id: string;
  owner_name?: string;
  title: string;
  total_amount: number;
  bill_date: string;
  due_days: number;
  created_at: string;
  participants: SplitParticipant[];
}

export interface SplitSummary {
  total_lent: number;
  total_to_receive: number;
  total_received: number;
  pending_count: number;
  overdue_count: number;
  due_now_count: number;
}

const requireUserId = async (): Promise<string> => {
  const uid = await getUserId();
  if (!uid) throw new Error('No active session. Please log in again.');
  return uid;
};

export const getExpenses = async (userId?: string): Promise<Transaction[]> => {
  const uid = userId || (await requireUserId());
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/getExpense?user_id=${encodeURIComponent(uid)}`);
  if (!res.ok) throw new Error(`Could not load expenses (HTTP ${res.status})`);
  const data = await readJson(res);
  if (!Array.isArray(data)) return [];
  return data
    .map((item: any) => ({
      external_id: item.external_id,
      amount: toNumberAmount(item.amount),
      merchant: item.merchant || 'Merchant',
      currency: item.currency || 'INR',
      user_id: item.user_id,
      transaction_type: item.transaction_type || 'debit',
      platform: item.platform || 'Bank',
      category: item.category || 'Other',
      created_at: item.created_at,
    }))
    .sort((a: Transaction, b: Transaction) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });
};

export const addExpense = async (input: {
  amount: number;
  merchant: string;
  category?: string;
  platform?: string;
  transaction_type?: string;
  date?: Date;
}): Promise<void> => {
  const uid = await requireUserId();
  const date = input.date || new Date();
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/addExpense`, {
    method: 'POST',
    body: JSON.stringify({
      user_id: uid,
      amount: input.amount,
      merchant: input.merchant.trim() || 'Manual entry',
      currency: 'INR',
      category: input.category || 'Other',
      platform: input.platform || 'Manual',
      transaction_type: input.transaction_type || 'debit',
      external_id: `manual_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      created_at: date.toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Could not save expense (HTTP ${res.status})`);
};

export const deleteExpense = async (externalId: string): Promise<void> => {
  const uid = await requireUserId();
  await authFetch(
    `${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/deleteExpense?user_id=${encodeURIComponent(uid)}&external_id=${encodeURIComponent(externalId)}`,
    {method: 'DELETE'},
  );
};

export const getProfile = async (userId?: string): Promise<FinancialProfile | null> => {
  const uid = userId || (await requireUserId());
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/profile?user_id=${encodeURIComponent(uid)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Could not load budget profile (HTTP ${res.status})`);
  return (await readJson(res)) as FinancialProfile;
};

export const saveProfile = async (profile: FinancialProfile): Promise<FinancialProfile> => {
  const uid = await requireUserId();
  const body = {
    user_id: uid,
    user_name: profile.user_name ?? '',
    monthly_income: Number(profile.monthly_income || 0),
    rent_amount: Number(profile.rent_amount || 0),
    family_support_amount: Number(profile.family_support_amount || 0),
    other_fixed_amount: Number(profile.other_fixed_amount || 0),
    goal_name: profile.goal_name ?? '',
    goal_amount: Number(profile.goal_amount || 0),
    target_date: profile.target_date ?? '',
    target_description: profile.target_description ?? '',
    birthday: profile.birthday ?? '',
    onboarding_completed: profile.onboarding_completed ?? true,
  };
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/profile`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error((data && data.error) || `Could not save budget profile (HTTP ${res.status})`);
  return data as FinancialProfile;
};

export const parseBudgetText = async (text: string, birthday?: string): Promise<FinancialProfile> => {
  const res = await fetch(`${API_CONFIG.DS_BASE_URL}/v1/ds/budget/parse`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({text, birthday}),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error((data && data.error) || 'AI could not parse that sentence. Try filling the fields below.');
  return {
    monthly_income: toNumberAmount(data.monthly_income),
    rent_amount: toNumberAmount(data.rent_amount),
    family_support_amount: toNumberAmount(data.family_support_amount),
    other_fixed_amount: toNumberAmount(data.other_fixed_amount),
    goal_name: data.goal_name || '',
    goal_amount: toNumberAmount(data.goal_amount),
    target_date: data.target_date || '',
    target_description: data.target_description || '',
  };
};

export const getBudgetPlan = async (
  profile: FinancialProfile,
  expenses: Transaction[],
  userId?: string,
): Promise<BudgetPlan> => {
  const uid = userId || (await requireUserId());
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);
  try {
    const res = await fetch(`${API_CONFIG.DS_BASE_URL}/v1/ds/budget/plan`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: controller.signal,
      body: JSON.stringify({
        profile: {
          ...profile,
          user_id: uid,
        },
        expenses: expenses.map(e => ({
          amount: e.amount,
          merchant: e.merchant,
          category: e.category,
          transaction_type: e.transaction_type || 'debit',
          platform: e.platform,
          created_at: e.created_at,
        })),
      }),
    });
    const data = await readJson(res);
    if (!res.ok) throw new Error((data && data.error) || 'Could not build your financial plan right now.');
    return data as BudgetPlan;
  } finally {
    clearTimeout(timeout);
  }
};

export const getSplits = async (): Promise<SplitBill[]> => {
  const uid = await requireUserId();
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits?user_id=${encodeURIComponent(uid)}`);
  if (!res.ok) throw new Error(`Could not load splits (HTTP ${res.status})`);
  const data = await readJson(res);
  return Array.isArray(data) ? data : [];
};

export const createSplit = async (input: {
  title: string;
  total_amount: number;
  due_days: number;
  split_with_self: boolean;
  owner_name?: string;
  participants: Array<{friend_name: string; friend_phone?: string; share_amount?: number}>;
}): Promise<SplitBill> => {
  const uid = await requireUserId();
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits`, {
    method: 'POST',
    body: JSON.stringify({
      user_id: uid,
      owner_name: input.owner_name || 'me',
      title: input.title,
      total_amount: input.total_amount,
      due_days: input.due_days,
      split_with_self: input.split_with_self,
      participants: input.participants,
    }),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error((data && data.error) || `Could not create split (HTTP ${res.status})`);
  return data as SplitBill;
};

export const getDueSplits = async (): Promise<SplitParticipant[]> => {
  const uid = await requireUserId();
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits/due?user_id=${encodeURIComponent(uid)}`);
  if (!res.ok) return [];
  const data = await readJson(res);
  return Array.isArray(data) ? data : [];
};

export const getSplitSummary = async (): Promise<SplitSummary> => {
  const uid = await requireUserId();
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits/summary?user_id=${encodeURIComponent(uid)}`);
  if (!res.ok) throw new Error('Could not load split summary');
  return (await readJson(res)) as SplitSummary;
};

export const markReminderSent = async (participantId: number): Promise<void> => {
  const uid = await requireUserId();
  await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits/reminder-sent`, {
    method: 'POST',
    body: JSON.stringify({user_id: uid, participant_id: participantId}),
  });
};

export const recordRepayment = async (participantId: number, amount: number): Promise<SplitParticipant> => {
  const uid = await requireUserId();
  const res = await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits/repay`, {
    method: 'POST',
    body: JSON.stringify({user_id: uid, participant_id: participantId, amount}),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error((data && data.error) || 'Could not record repayment');
  return data as SplitParticipant;
};

export const deleteSplit = async (billId: number): Promise<void> => {
  const uid = await requireUserId();
  await authFetch(`${API_CONFIG.EXPENSE_BASE_URL}/expense/v1/splits/${billId}?user_id=${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
};

export const getCurrentUserInfo = async (): Promise<{
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: number;
  username?: string;
}> => {
  const uid = await requireUserId();
  try {
    const res = await authFetch(`${API_CONFIG.USER_BASE_URL}/api/v1/users/${uid}`);
    if (!res.ok) return {firstName: '', lastName: '', email: '', phoneNumber: 0};
    const data = await readJson(res);
    return {
      firstName: data.first_name || data.firstName || '',
      lastName: data.last_name || data.lastName || '',
      email: data.email || '',
      phoneNumber: Number(data.phone_number || data.phoneNumber || 0),
      username: data.username || '',
    };
  } catch {
    return {firstName: '', lastName: '', email: '', phoneNumber: 0};
  }
};
