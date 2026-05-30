export type MoneyGoalStatus = "active" | "completed" | "paused";
export type MoneyActionStatus = "planned" | "done" | "paid" | "cancelled";
export type MoneyLockInLabel = "locked_in" | "building" | "stagnating" | "slipping";

export type MoneyGoal = {
  id: string;
  user_id?: string | null;
  title: string;
  target_amount: number;
  current_amount: number;
  currency: string;
  deadline?: string | null;
  status: MoneyGoalStatus;
  created_at: string;
  updated_at: string;
};

export type MoneyIncome = {
  id: string;
  user_id?: string | null;
  amount: number;
  currency: string;
  source: string;
  title: string;
  earned_at: string;
  notes?: string | null;
  linked_action_id?: string | null;
  created_at: string;
};

export type MoneyAction = {
  id: string;
  user_id?: string | null;
  title: string;
  action_type: string;
  expected_value?: number | null;
  actual_value?: number | null;
  status: MoneyActionStatus;
  effort_rating?: number | null;
  impact_rating?: number | null;
  done_at: string;
  notes?: string | null;
  created_at: string;
};

export type MoneyExpense = {
  id: string;
  user_id?: string | null;
  amount: number;
  currency: string;
  category: string;
  title: string;
  spent_at: string;
  is_impulse: boolean;
  notes?: string | null;
  created_at: string;
};

export type MoneyMilestone = {
  id: string;
  user_id?: string | null;
  goal_id?: string | null;
  title: string;
  amount?: number | null;
  percent?: number | null;
  reached_at?: string | null;
  created_at: string;
};

export const MONEY_GOALS_STORAGE_KEY = "masscoach:money-goals";
export const MONEY_INCOMES_STORAGE_KEY = "masscoach:money-incomes";
export const MONEY_ACTIONS_STORAGE_KEY = "masscoach:money-actions";
export const MONEY_EXPENSES_STORAGE_KEY = "masscoach:money-expenses";
export const MONEY_QUESTION_STORAGE_KEY = "masscoach:money-chatgpt-question";
