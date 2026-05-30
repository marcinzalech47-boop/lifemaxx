"use client";

import { FormEvent, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { buildMoneyContext } from "@/lib/money/build-money-context";
import { getNextMoneyAction } from "@/lib/money/get-next-money-action";
import { calculateMoneyLockInScore } from "@/lib/money/money-lock-in-score";
import type { MoneyLockInScore } from "@/lib/money/money-lock-in-score";
import type {
  MoneyAction,
  MoneyActionStatus,
  MoneyExpense,
  MoneyGoal,
  MoneyIncome,
} from "@/lib/types/money";
import {
  MONEY_ACTIONS_STORAGE_KEY,
  MONEY_EXPENSES_STORAGE_KEY,
  MONEY_GOALS_STORAGE_KEY,
  MONEY_INCOMES_STORAGE_KEY,
  MONEY_QUESTION_STORAGE_KEY,
} from "@/lib/types/money";

type GoalForm = {
  title: string;
  target_amount: string;
  deadline: string;
};

type IncomeForm = {
  amount: string;
  title: string;
  source: string;
  earned_at: string;
  notes: string;
  linked_action_id: string;
};

type ActionForm = {
  title: string;
  action_type: string;
  expected_value: string;
  actual_value: string;
  status: MoneyActionStatus;
  effort_rating: string;
  impact_rating: string;
  done_at: string;
  notes: string;
};

type ExpenseForm = {
  amount: string;
  title: string;
  category: string;
  spent_at: string;
  is_impulse: boolean;
  notes: string;
};

type PurchaseForm = {
  item: string;
  amount: string;
  category: string;
  does_it_help_goal: boolean;
  can_wait_24h: boolean;
};

type MoneyStats = {
  incomeToday: number;
  incomeThisWeek: number;
  incomeThisMonth: number;
  bestEarningDay: string;
  actionsToday: number;
  actionsThisWeek: number;
  plannedPipelineValue: number;
  doneUnpaidValue: number;
  paidValueThisWeek: number;
  spentToday: number;
  spentThisWeek: number;
  impulseSpendingThisWeek: number;
  impulseSpendingToday: number;
  currentStreak: number;
  daysSinceLastAction: number | null;
  goalProgressStaleDays: number | null;
};

const today = new Date().toISOString().slice(0, 10);
const defaultGoalForm: GoalForm = {
  title: "10k Lock-in",
  target_amount: "10000",
  deadline: "",
};
const defaultIncomeForm: IncomeForm = {
  amount: "",
  title: "",
  source: "Praca",
  earned_at: today,
  notes: "",
  linked_action_id: "",
};
const defaultActionForm: ActionForm = {
  title: "",
  action_type: "listed_item",
  expected_value: "",
  actual_value: "",
  status: "done",
  effort_rating: "3",
  impact_rating: "3",
  done_at: today,
  notes: "",
};
const defaultExpenseForm: ExpenseForm = {
  amount: "",
  title: "",
  category: "Food / Mass",
  spent_at: today,
  is_impulse: false,
  notes: "",
};
const defaultPurchaseForm: PurchaseForm = {
  item: "",
  amount: "",
  category: "Other",
  does_it_help_goal: false,
  can_wait_24h: true,
};

const sources = ["Praca", "Sprzedaż", "Resell", "Biznes", "Usługa", "Brand / Venore", "Inne"];
const actionTypes = [
  ["listed_item", "Wystawiłem rzecz"],
  ["sold_item", "Sprzedałem rzecz"],
  ["contacted_client", "Napisałem do klienta"],
  ["finished_work", "Skończyłem zlecenie"],
  ["created_content", "Dodałem content"],
  ["learned_skill", "Nauczyłem się skillu"],
  ["applied_job", "Aplikowałem"],
  ["brand_work", "Brand / Venore"],
  ["other", "Inne"],
];
const expenseCategories = [
  "Food / Mass",
  "Gym / Training",
  "Transport",
  "Clothes",
  "Tech",
  "Brand / Venore",
  "Entertainment",
  "Impulse / Waste",
  "Other",
];

function id() {
  return crypto.randomUUID();
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function toNumber(value: string) {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function optionalNumber(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function money(value: number, currency = "PLN") {
  return currency === "PLN" ? `${value.toFixed(0)} zł` : `${value.toFixed(0)} ${currency}`;
}

function startOfDay(date = new Date()) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function startOfWeek(date = new Date()) {
  const copy = startOfDay(date);
  const day = copy.getDay() || 7;
  copy.setDate(copy.getDate() - day + 1);
  return copy;
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function isSameDay(iso: string, date = new Date()) {
  return iso.slice(0, 10) === date.toISOString().slice(0, 10);
}

function isAfter(iso: string, date: Date) {
  return new Date(iso).getTime() >= date.getTime();
}

function sortByDateDesc<T>(items: T[], getDate: (item: T) => string) {
  return [...items].sort((a, b) => getDate(b).localeCompare(getDate(a)));
}

function activeGoal(goals: MoneyGoal[]) {
  return goals.find((goal) => goal.status === "active") ?? goals[0] ?? null;
}

function calculateStats(
  incomes: MoneyIncome[],
  actions: MoneyAction[],
  expenses: MoneyExpense[],
  goal: MoneyGoal | null,
): MoneyStats {
  const weekStart = startOfWeek();
  const monthStart = startOfMonth(new Date());
  const todayIncomes = incomes.filter((income) => isSameDay(income.earned_at));
  const weekIncomes = incomes.filter((income) => isAfter(income.earned_at, weekStart));
  const monthIncomes = incomes.filter((income) => isAfter(income.earned_at, monthStart));
  const todayActions = actions.filter((action) => isSameDay(action.done_at));
  const weekActions = actions.filter((action) => isAfter(action.done_at, weekStart));
  const todayExpenses = expenses.filter((expense) => isSameDay(expense.spent_at));
  const weekExpenses = expenses.filter((expense) => isAfter(expense.spent_at, weekStart));
  const paidWeek = weekActions.filter((action) => action.status === "paid");
  const bestDayMap = new Map<string, number>();

  incomes.forEach((income) => {
    const day = income.earned_at.slice(0, 10);
    bestDayMap.set(day, (bestDayMap.get(day) ?? 0) + income.amount);
  });

  const bestDay = Array.from(bestDayMap.entries()).sort((a, b) => b[1] - a[1])[0];
  const sortedActionDays = Array.from(new Set(actions.map((action) => action.done_at.slice(0, 10))))
    .sort()
    .reverse();
  let currentStreak = 0;
  const cursor = startOfDay();

  for (const actionDay of sortedActionDays) {
    const cursorDay = cursor.toISOString().slice(0, 10);
    if (actionDay === cursorDay) {
      currentStreak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  const latestAction = sortByDateDesc(actions, (action) => action.done_at)[0];
  const daysSinceLastAction = latestAction
    ? Math.floor((startOfDay().getTime() - startOfDay(new Date(latestAction.done_at)).getTime()) / 86_400_000)
    : null;
  const latestIncome = sortByDateDesc(incomes, (income) => income.earned_at)[0];
  const goalProgressStaleDays =
    goal && latestIncome
      ? Math.floor((startOfDay().getTime() - startOfDay(new Date(latestIncome.earned_at)).getTime()) / 86_400_000)
      : goal
        ? 99
        : null;

  return {
    incomeToday: sum(todayIncomes.map((income) => income.amount)),
    incomeThisWeek: sum(weekIncomes.map((income) => income.amount)),
    incomeThisMonth: sum(monthIncomes.map((income) => income.amount)),
    bestEarningDay: bestDay ? `${bestDay[0]} — ${money(bestDay[1])}` : "brak wpisanych zarobków",
    actionsToday: todayActions.length,
    actionsThisWeek: weekActions.length,
    plannedPipelineValue: sum(
      actions
        .filter((action) => action.status === "planned")
        .map((action) => action.expected_value ?? 0),
    ),
    doneUnpaidValue: sum(
      actions
        .filter((action) => action.status === "done")
        .map((action) => action.expected_value ?? action.actual_value ?? 0),
    ),
    paidValueThisWeek: sum(paidWeek.map((action) => action.actual_value ?? action.expected_value ?? 0)),
    spentToday: sum(todayExpenses.map((expense) => expense.amount)),
    spentThisWeek: sum(weekExpenses.map((expense) => expense.amount)),
    impulseSpendingToday: sum(todayExpenses.filter((expense) => expense.is_impulse).map((expense) => expense.amount)),
    impulseSpendingThisWeek: sum(
      weekExpenses.filter((expense) => expense.is_impulse).map((expense) => expense.amount),
    ),
    currentStreak,
    daysSinceLastAction,
    goalProgressStaleDays,
  };
}

function milestoneCandidates(goal: MoneyGoal | null) {
  if (!goal) return [];
  const percentMilestones = [5, 10, 25, 50, 75, 90, 100].map((percent) => ({
    title: `${percent}% of ${goal.title}`,
    amount: (goal.target_amount * percent) / 100,
    percent,
  }));
  const amountMilestones = [];

  for (let amount = 100; amount <= goal.target_amount; amount += 100) {
    if (amount % 1000 === 0 || amount % 500 === 0 || amount % 100 === 0) {
      amountMilestones.push({
        title: `+${amount} zł total progress`,
        amount,
        percent: (amount / goal.target_amount) * 100,
      });
    }
  }

  const unique = new Map<number, { title: string; amount: number; percent: number }>();
  [...percentMilestones, ...amountMilestones].forEach((milestone) => {
    if (!unique.has(Math.round(milestone.amount))) {
      unique.set(Math.round(milestone.amount), milestone);
    }
  });

  return Array.from(unique.values()).sort((a, b) => a.amount - b.amount);
}

function getNextMilestone(goal: MoneyGoal | null) {
  const milestones = milestoneCandidates(goal);
  return milestones.find((milestone) => goal && milestone.amount > goal.current_amount) ?? null;
}

function getReachedMilestones(goal: MoneyGoal | null) {
  const milestones = milestoneCandidates(goal);
  return milestones.filter((milestone) => goal && milestone.amount <= goal.current_amount).slice(-5);
}

function getGoalProgress(goal: MoneyGoal | null) {
  if (!goal || goal.target_amount <= 0) return 0;
  return Math.min(100, (goal.current_amount / goal.target_amount) * 100);
}

function purchaseDecision(form: PurchaseForm, amountToNextMilestone: number | null) {
  const amount = toNumber(form.amount);
  const isImpulse = form.category.toLowerCase().includes("impulse");

  if (!form.does_it_help_goal && form.can_wait_24h) return "WAIT 24H";
  if (isImpulse && !form.does_it_help_goal) return amount > 50 ? "SKIP" : "WAIT 24H";
  if (amountToNextMilestone !== null && amountToNextMilestone <= amount && !form.does_it_help_goal) {
    return "WAIT 24H";
  }

  return form.does_it_help_goal ? "BUY" : "WAIT 24H";
}

export function MoneyDashboard() {
  const [goals, setGoals] = useState<MoneyGoal[]>(() =>
    typeof window === "undefined" ? [] : loadLocal(MONEY_GOALS_STORAGE_KEY, [] as MoneyGoal[]),
  );
  const [incomes, setIncomes] = useState<MoneyIncome[]>(() =>
    typeof window === "undefined" ? [] : loadLocal(MONEY_INCOMES_STORAGE_KEY, [] as MoneyIncome[]),
  );
  const [actions, setActions] = useState<MoneyAction[]>(() =>
    typeof window === "undefined" ? [] : loadLocal(MONEY_ACTIONS_STORAGE_KEY, [] as MoneyAction[]),
  );
  const [expenses, setExpenses] = useState<MoneyExpense[]>(() =>
    typeof window === "undefined" ? [] : loadLocal(MONEY_EXPENSES_STORAGE_KEY, [] as MoneyExpense[]),
  );
  const [question, setQuestion] = useState(() =>
    typeof window === "undefined" ? "" : loadLocal(MONEY_QUESTION_STORAGE_KEY, ""),
  );
  const [goalForm, setGoalForm] = useState(defaultGoalForm);
  const [incomeForm, setIncomeForm] = useState(defaultIncomeForm);
  const [actionForm, setActionForm] = useState(defaultActionForm);
  const [expenseForm, setExpenseForm] = useState(defaultExpenseForm);
  const [purchaseForm, setPurchaseForm] = useState(defaultPurchaseForm);
  const [message, setMessage] = useState("");

  const goal = activeGoal(goals);
  const progress = getGoalProgress(goal);
  const remaining = goal ? Math.max(0, goal.target_amount - goal.current_amount) : 0;
  const nextMilestone = getNextMilestone(goal);
  const reachedMilestones = getReachedMilestones(goal);
  const amountToNextMilestone = nextMilestone && goal ? Math.max(0, nextMilestone.amount - goal.current_amount) : null;
  const stats = useMemo(() => calculateStats(incomes, actions, expenses, goal), [actions, expenses, goal, incomes]);
  const lockInScore: MoneyLockInScore = useMemo(
    () =>
      calculateMoneyLockInScore({
        actions_this_week: stats.actionsThisWeek,
        actions_today: stats.actionsToday,
        days_since_last_action: stats.daysSinceLastAction,
        done_actions: actions.filter((action) => action.status === "done").length,
        goal_progress_percent: progress,
        goal_progress_stale_days: stats.goalProgressStaleDays,
        impulse_expenses_this_week: stats.impulseSpendingThisWeek,
        impulse_expenses_today: stats.impulseSpendingToday,
        income_this_month: stats.incomeThisMonth,
        income_this_week: stats.incomeThisWeek,
        income_today: stats.incomeToday,
        milestone_hit_this_week: reachedMilestones.length > 0,
        pipeline_value: stats.plannedPipelineValue + stats.doneUnpaidValue,
        planned_actions: actions.filter((action) => action.status === "planned").length,
      }),
    [actions, progress, reachedMilestones.length, stats],
  );
  const nextMoneyAction = getNextMoneyAction({
    active_goal: goal,
    actions,
    current_time: new Date(),
    expenses,
    incomes,
    next_milestone_amount: amountToNextMilestone,
  });
  const recentIncome = sortByDateDesc(incomes, (income) => income.earned_at).slice(0, 10);
  const recentActions = sortByDateDesc(actions, (action) => action.done_at).slice(0, 10);
  const pendingPaidActions = actions.filter(
    (action) =>
      action.status === "paid" && !incomes.some((income) => income.linked_action_id === action.id),
  );
  const decision = purchaseDecision(purchaseForm, amountToNextMilestone);

  function persistGoals(next: MoneyGoal[]) {
    setGoals(next);
    saveLocal(MONEY_GOALS_STORAGE_KEY, next);
  }

  function persistIncomes(next: MoneyIncome[]) {
    setIncomes(next);
    saveLocal(MONEY_INCOMES_STORAGE_KEY, next);
  }

  function persistActions(next: MoneyAction[]) {
    setActions(next);
    saveLocal(MONEY_ACTIONS_STORAGE_KEY, next);
  }

  function persistExpenses(next: MoneyExpense[]) {
    setExpenses(next);
    saveLocal(MONEY_EXPENSES_STORAGE_KEY, next);
  }

  function createGoal(amount: number, title = amount === 10000 ? "10k Lock-in" : `${money(amount)} Lock-in`) {
    const now = new Date().toISOString();
    const nextGoal: MoneyGoal = {
      id: id(),
      title,
      target_amount: amount,
      current_amount: 0,
      currency: "PLN",
      deadline: goalForm.deadline || null,
      status: "active",
      created_at: now,
      updated_at: now,
    };
    persistGoals([nextGoal, ...goals.map((item) => ({ ...item, status: "paused" as const }))]);
    setMessage(`Goal set: ${nextGoal.title}. Lock in.`);
  }

  function submitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = toNumber(goalForm.target_amount);
    if (amount <= 0) {
      setMessage("Podaj cel większy niż 0 zł.");
      return;
    }
    createGoal(amount, goalForm.title || "Money Lock-in");
  }

  function updateActiveGoal(amountToAdd: number) {
    if (!goal) return;
    persistGoals(
      goals.map((item) =>
        item.id === goal.id
          ? {
              ...item,
              current_amount: item.current_amount + amountToAdd,
              status:
                item.current_amount + amountToAdd >= item.target_amount ? "completed" : item.status,
              updated_at: new Date().toISOString(),
            }
          : item,
      ),
    );
  }

  function addIncome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = toNumber(incomeForm.amount);
    if (amount <= 0 || !incomeForm.title.trim()) {
      setMessage("Podaj kwotę i tytuł income.");
      return;
    }
    if (
      incomeForm.linked_action_id &&
      incomes.some((income) => income.linked_action_id === incomeForm.linked_action_id)
    ) {
      setMessage("To działanie ma już przypisany income.");
      return;
    }

    const beforeProgress = progress;
    const income: MoneyIncome = {
      id: id(),
      amount,
      currency: goal?.currency ?? "PLN",
      source: incomeForm.source,
      title: incomeForm.title,
      earned_at: `${incomeForm.earned_at || today}T12:00:00.000Z`,
      notes: incomeForm.notes || null,
      linked_action_id: incomeForm.linked_action_id || null,
      created_at: new Date().toISOString(),
    };
    persistIncomes([income, ...incomes]);
    updateActiveGoal(amount);
    if (incomeForm.linked_action_id) {
      persistActions(
        actions.map((action) =>
          action.id === incomeForm.linked_action_id ? { ...action, status: "paid" } : action,
        ),
      );
    }
    setIncomeForm(defaultIncomeForm);

    const afterAmount = (goal?.current_amount ?? 0) + amount;
    const afterProgress = goal ? Math.min(100, (afterAmount / goal.target_amount) * 100) : beforeProgress;
    setMessage(
      `Nice. +${money(amount)} closer to ${goal?.title ?? "goal"}. Progress: ${afterProgress.toFixed(
        1,
      )}%. Zostało ${money(goal ? Math.max(0, goal.target_amount - afterAmount) : 0)}.`,
    );
  }

  function addAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actionForm.title.trim()) {
      setMessage("Wpisz działanie zarobkowe.");
      return;
    }
    const action: MoneyAction = {
      id: id(),
      title: actionForm.title,
      action_type: actionForm.action_type,
      expected_value: optionalNumber(actionForm.expected_value),
      actual_value: optionalNumber(actionForm.actual_value),
      status: actionForm.status,
      effort_rating: optionalNumber(actionForm.effort_rating),
      impact_rating: optionalNumber(actionForm.impact_rating),
      done_at: `${actionForm.done_at || today}T12:00:00.000Z`,
      notes: actionForm.notes || null,
      created_at: new Date().toISOString(),
    };
    persistActions([action, ...actions]);
    setActionForm(defaultActionForm);
    setMessage("Działanie zapisane. Pipeline rośnie.");
  }

  function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = toNumber(expenseForm.amount);
    if (amount <= 0 || !expenseForm.title.trim()) {
      setMessage("Podaj kwotę i tytuł wydatku.");
      return;
    }
    const expense: MoneyExpense = {
      id: id(),
      amount,
      currency: goal?.currency ?? "PLN",
      category: expenseForm.category,
      title: expenseForm.title,
      spent_at: `${expenseForm.spent_at || today}T12:00:00.000Z`,
      is_impulse: expenseForm.is_impulse,
      notes: expenseForm.notes || null,
      created_at: new Date().toISOString(),
    };
    persistExpenses([expense, ...expenses]);
    setExpenseForm(defaultExpenseForm);
    setMessage(expense.is_impulse ? "Impulse tracked. Teraz wróć do income." : "Wydatek zapisany.");
  }

  function updateActionStatus(actionId: string, status: MoneyActionStatus) {
    persistActions(actions.map((action) => (action.id === actionId ? { ...action, status } : action)));
    setMessage(status === "paid" ? "Oznaczono jako paid. Możesz zamienić to w income." : "Status zmieniony.");
  }

  function incomeFromAction(action: MoneyAction) {
    const amount = action.actual_value ?? action.expected_value ?? 0;
    if (amount <= 0) {
      setMessage("Dodaj actual_value albo expected_value, żeby utworzyć income.");
      return;
    }
    if (incomes.some((income) => income.linked_action_id === action.id)) {
      setMessage("Income z tego działania już istnieje.");
      return;
    }
    const income: MoneyIncome = {
      id: id(),
      amount,
      currency: goal?.currency ?? "PLN",
      source: "Działanie",
      title: action.title,
      earned_at: new Date().toISOString(),
      notes: action.notes,
      linked_action_id: action.id,
      created_at: new Date().toISOString(),
    };
    persistIncomes([income, ...incomes]);
    updateActiveGoal(amount);
    setMessage(`Nice. +${money(amount)} closer. Zapłacone działanie zamienione w income.`);
  }

  function updateQuestion(value: string) {
    setQuestion(value);
    saveLocal(MONEY_QUESTION_STORAGE_KEY, value);
  }

  async function copyMoneyContext() {
    const context = buildMoneyContext({
      actions_this_week_count: stats.actionsThisWeek,
      actions_today_count: stats.actionsToday,
      amount_to_next_milestone: amountToNextMilestone,
      best_earning_day: stats.bestEarningDay,
      done_unpaid_value: stats.doneUnpaidValue,
      expenses: sortByDateDesc(expenses, (expense) => expense.spent_at),
      goal,
      impulse_spending: stats.impulseSpendingThisWeek,
      income_this_month: stats.incomeThisMonth,
      income_this_week: stats.incomeThisWeek,
      income_today: stats.incomeToday,
      lock_in_score: lockInScore,
      next_milestone: nextMilestone
        ? `${money(nextMilestone.amount)} / ${nextMilestone.percent.toFixed(1)}%`
        : goal
          ? "goal completed"
          : "nie ustawiono celu",
      paid_value_this_week: stats.paidValueThisWeek,
      planned_pipeline_value: stats.plannedPipelineValue,
      progress_percent: progress,
      question,
      recent_actions: recentActions,
      recent_income: recentIncome,
      remaining_amount: remaining,
      spent_this_week: stats.spentThisWeek,
      spent_today: stats.spentToday,
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Money context — wklej do ChatGPT");
    } catch {
      setMessage("Nie udało się skopiować Money context. Sprawdź uprawnienia schowka.");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 px-4 pb-28 pt-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">
          Local money coach — no API cost
        </p>
        <h1 className="text-3xl font-bold tracking-normal">Money Lock-in</h1>
        <p className="text-sm text-slate-400">
          Zarobki, działania i momentum. Nie tylko oszczędzaj — zwiększ income.
        </p>
      </header>

      {message ? (
        <div className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">
          {message}
        </div>
      ) : null}

      <Card className="space-y-5 border-accent/20 bg-gradient-to-br from-surface to-emerald-950/20">
        {goal ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-slate-400">Money Goal Dashboard</p>
                <h2 className="mt-1 text-2xl font-bold">{goal.title}</h2>
              </div>
              <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-slate-950">
                {progress.toFixed(1)}%
              </span>
            </div>
            <div>
              <div className="flex items-end gap-2">
                <span className="text-4xl font-bold">{money(goal.current_amount)}</span>
                <span className="pb-1 text-sm text-slate-400">/ {money(goal.target_amount)}</span>
              </div>
              <p className="mt-1 text-sm text-slate-400">Zostało: {money(remaining)}</p>
            </div>
            <ProgressBar value={progress} />
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Stat label="Income week" value={money(stats.incomeThisWeek)} />
              <Stat label="Income month" value={money(stats.incomeThisMonth)} />
              <Stat label="Best day" value={stats.bestEarningDay} />
              <Stat label="Streak" value={`${stats.currentStreak} dni`} />
            </div>
            <div className="rounded-lg bg-muted p-3">
              <p className="text-xs text-slate-400">Next milestone</p>
              <p className="mt-1 font-semibold">
                {nextMilestone
                  ? `${money(nextMilestone.amount)} / ${nextMilestone.percent.toFixed(1)}%`
                  : "Goal completed"}
              </p>
              <p className="text-sm text-slate-400">
                {amountToNextMilestone !== null
                  ? `Brakuje ${money(amountToNextMilestone)}.`
                  : "+100% locked."}
              </p>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm text-slate-400">Setup</p>
              <h2 className="mt-1 text-2xl font-bold">Set your money goal</h2>
              <p className="mt-1 text-sm text-slate-400">Najlepszy start: 10k Lock-in.</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[1000, 5000, 10000].map((amount) => (
                <Button key={amount} onClick={() => createGoal(amount)} type="button">
                  {money(amount)}
                </Button>
              ))}
            </div>
            <form className="space-y-2" onSubmit={submitGoal}>
              <Input
                placeholder="Goal title"
                value={goalForm.title}
                onChange={(event) => setGoalForm({ ...goalForm, title: event.target.value })}
              />
              <Input
                inputMode="decimal"
                placeholder="Target amount"
                value={goalForm.target_amount}
                onChange={(event) =>
                  setGoalForm({ ...goalForm, target_amount: event.target.value })
                }
              />
              <Button className="w-full" type="submit">
                Create custom goal
              </Button>
            </form>
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Next money action</h2>
          <p className="mt-1 text-sm text-slate-400">{nextMoneyAction.reason}</p>
        </div>
        <div className="rounded-lg bg-muted p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{nextMoneyAction.title}</p>
            <span className="rounded-full bg-white/10 px-2 py-1 text-xs text-slate-300">
              {nextMoneyAction.priority}
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-300">{nextMoneyAction.message}</p>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Quick Add Income</h2>
          <p className="text-sm text-slate-400">Każdy wpis podbija progress celu.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {sources.map((source) => (
            <button
              className={`min-h-10 rounded-lg border px-2 text-xs font-semibold ${
                incomeForm.source === source
                  ? "border-accent bg-accent text-slate-950"
                  : "border-white/10 bg-muted text-slate-300"
              }`}
              key={source}
              onClick={() => setIncomeForm({ ...incomeForm, source })}
              type="button"
            >
              {source}
            </button>
          ))}
        </div>
        <form className="space-y-3" onSubmit={addIncome}>
          <Input
            inputMode="decimal"
            placeholder="Amount, np. 200"
            value={incomeForm.amount}
            onChange={(event) => setIncomeForm({ ...incomeForm, amount: event.target.value })}
          />
          <Input
            placeholder="Title, np. sprzedałem rzecz"
            value={incomeForm.title}
            onChange={(event) => setIncomeForm({ ...incomeForm, title: event.target.value })}
          />
          <Input
            type="date"
            value={incomeForm.earned_at}
            onChange={(event) => setIncomeForm({ ...incomeForm, earned_at: event.target.value })}
          />
          <select
            className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-sm text-white"
            value={incomeForm.linked_action_id}
            onChange={(event) =>
              setIncomeForm({ ...incomeForm, linked_action_id: event.target.value })
            }
          >
            <option value="">No linked action</option>
            {actions
              .filter((action) => !incomes.some((income) => income.linked_action_id === action.id))
              .map((action) => (
                <option key={action.id} value={action.id}>
                  {action.title}
                </option>
              ))}
          </select>
          <Input
            placeholder="Notes optional"
            value={incomeForm.notes}
            onChange={(event) => setIncomeForm({ ...incomeForm, notes: event.target.value })}
          />
          <Button className="w-full" type="submit">
            Add income
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">What did I do to earn money today?</h2>
          <p className="text-sm text-slate-400">
            Loguj działania, nawet jeśli płatność przyjdzie później.
          </p>
        </div>
        <form className="space-y-3" onSubmit={addAction}>
          <Input
            placeholder="Np. napisałem do klienta"
            value={actionForm.title}
            onChange={(event) => setActionForm({ ...actionForm, title: event.target.value })}
          />
          <select
            className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-sm text-white"
            value={actionForm.action_type}
            onChange={(event) => setActionForm({ ...actionForm, action_type: event.target.value })}
          >
            {actionTypes.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              inputMode="decimal"
              placeholder="Expected zł"
              value={actionForm.expected_value}
              onChange={(event) =>
                setActionForm({ ...actionForm, expected_value: event.target.value })
              }
            />
            <Input
              inputMode="decimal"
              placeholder="Actual zł"
              value={actionForm.actual_value}
              onChange={(event) =>
                setActionForm({ ...actionForm, actual_value: event.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm text-white"
              value={actionForm.status}
              onChange={(event) =>
                setActionForm({
                  ...actionForm,
                  status: event.target.value as MoneyActionStatus,
                })
              }
            >
              <option value="planned">planned</option>
              <option value="done">done</option>
              <option value="paid">paid</option>
              <option value="cancelled">cancelled</option>
            </select>
            <Input
              inputMode="numeric"
              placeholder="Effort 1-5"
              value={actionForm.effort_rating}
              onChange={(event) =>
                setActionForm({ ...actionForm, effort_rating: event.target.value })
              }
            />
            <Input
              inputMode="numeric"
              placeholder="Impact 1-5"
              value={actionForm.impact_rating}
              onChange={(event) =>
                setActionForm({ ...actionForm, impact_rating: event.target.value })
              }
            />
          </div>
          <Input
            type="date"
            value={actionForm.done_at}
            onChange={(event) => setActionForm({ ...actionForm, done_at: event.target.value })}
          />
          <Input
            placeholder="Notes optional"
            value={actionForm.notes}
            onChange={(event) => setActionForm({ ...actionForm, notes: event.target.value })}
          />
          <Button className="w-full" type="submit">
            Add money action
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Earnings Pipeline</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Actions today" value={String(stats.actionsToday)} />
          <Stat label="Actions week" value={String(stats.actionsThisWeek)} />
          <Stat label="Planned value" value={money(stats.plannedPipelineValue)} />
          <Stat label="Done unpaid" value={money(stats.doneUnpaidValue)} />
          <Stat label="Paid week" value={money(stats.paidValueThisWeek)} />
          <Stat label="Conversion" value={`${actions.filter((item) => item.status === "paid").length}/${actions.filter((item) => item.status === "done" || item.status === "paid").length}`} />
        </div>
        {pendingPaidActions.length > 0 ? (
          <div className="rounded-lg border border-accent/20 bg-accent/10 p-3">
            <p className="font-semibold text-accent">Paid actions ready</p>
            <p className="mt-1 text-sm text-slate-300">
              Zamień paid action w income, żeby podbić cel.
            </p>
          </div>
        ) : null}
        <div className="space-y-2">
          {recentActions.length === 0 ? (
            <p className="rounded-lg bg-muted p-3 text-sm text-slate-400">
              Brak wpisanych działań zarobkowych.
            </p>
          ) : (
            recentActions.map((action) => (
              <div className="rounded-lg bg-muted p-3" key={action.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{action.title}</p>
                    <p className="text-xs text-slate-400">
                      {action.status} · expected {money(action.expected_value ?? 0)}
                    </p>
                  </div>
                  <span className="rounded-full bg-white/10 px-2 py-1 text-xs">{action.status}</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["planned", "done", "paid"] as MoneyActionStatus[]).map((status) => (
                    <button
                      className="min-h-10 rounded-lg border border-white/10 bg-surface px-2 text-xs font-semibold"
                      key={status}
                      onClick={() => updateActionStatus(action.id, status)}
                      type="button"
                    >
                      {status}
                    </button>
                  ))}
                  {action.status === "paid" &&
                  !incomes.some((income) => income.linked_action_id === action.id) ? (
                    <button
                      className="min-h-10 rounded-lg bg-accent px-2 text-xs font-bold text-slate-950"
                      onClick={() => incomeFromAction(action)}
                      type="button"
                    >
                      Create income
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Dopamine / Milestones</h2>
        <div className="rounded-lg bg-muted p-3">
          <p className="text-xs text-slate-400">Next milestone</p>
          <p className="mt-1 font-semibold">
            {nextMilestone
              ? `${money(nextMilestone.amount)} / ${nextMilestone.percent.toFixed(1)}%`
              : goal
                ? "Goal completed"
                : "nie ustawiono celu"}
          </p>
          <p className="text-sm text-slate-400">
            {amountToNextMilestone !== null
              ? `Brakuje ${money(amountToNextMilestone)}.`
              : "Ustaw cel, żeby widzieć milestone."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {reachedMilestones.length === 0 ? (
            <p className="col-span-2 rounded-lg bg-muted p-3 text-sm text-slate-400">
              Pierwszy dopamine hit czeka na +100 zł albo 5%.
            </p>
          ) : (
            reachedMilestones.map((milestone) => (
              <div className="rounded-lg border border-accent/20 bg-accent/10 p-3" key={milestone.title}>
                <p className="text-xs text-accent">Milestone hit</p>
                <p className="mt-1 text-sm font-semibold">{milestone.title}</p>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Lock-in Score</h2>
        <div className="flex items-end gap-2">
          <span className="text-5xl font-bold">{lockInScore.score}</span>
          <span className="pb-2 text-sm text-slate-400">/ 100 · {lockInScore.label}</span>
        </div>
        <ProgressBar value={lockInScore.score} />
        <p className="text-sm text-slate-300">{lockInScore.message}</p>
        <div className="rounded-lg bg-muted p-3">
          <p className="font-semibold">Next</p>
          <p className="mt-1 text-sm text-slate-300">{lockInScore.next_action}</p>
        </div>
        {lockInScore.warnings.length > 0 ? (
          <div className="space-y-2">
            {lockInScore.warnings.map((warning) => (
              <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 p-3 text-sm text-amber-100" key={warning}>
                {warning}
              </p>
            ))}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Optional Expenses</h2>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Stat label="Today" value={money(stats.spentToday)} />
          <Stat label="Week" value={money(stats.spentThisWeek)} />
          <Stat label="Impulse" value={money(stats.impulseSpendingThisWeek)} />
        </div>
        <form className="space-y-3" onSubmit={addExpense}>
          <div className="grid grid-cols-2 gap-2">
            <Input
              inputMode="decimal"
              placeholder="Amount"
              value={expenseForm.amount}
              onChange={(event) => setExpenseForm({ ...expenseForm, amount: event.target.value })}
            />
            <Input
              type="date"
              value={expenseForm.spent_at}
              onChange={(event) => setExpenseForm({ ...expenseForm, spent_at: event.target.value })}
            />
          </div>
          <Input
            placeholder="Expense title"
            value={expenseForm.title}
            onChange={(event) => setExpenseForm({ ...expenseForm, title: event.target.value })}
          />
          <select
            className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-sm text-white"
            value={expenseForm.category}
            onChange={(event) => setExpenseForm({ ...expenseForm, category: event.target.value })}
          >
            {expenseCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <label className="flex min-h-12 items-center gap-3 rounded-lg bg-muted px-4 text-sm">
            <input
              checked={expenseForm.is_impulse}
              onChange={(event) =>
                setExpenseForm({ ...expenseForm, is_impulse: event.target.checked })
              }
              type="checkbox"
            />
            Impulse / waste
          </label>
          <Button className="w-full border border-white/10 bg-muted text-white hover:bg-slate-700" type="submit">
            Add expense
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Purchase decision</h2>
        <div className="grid grid-cols-2 gap-2">
          <Input
            placeholder="Item"
            value={purchaseForm.item}
            onChange={(event) => setPurchaseForm({ ...purchaseForm, item: event.target.value })}
          />
          <Input
            inputMode="decimal"
            placeholder="Amount"
            value={purchaseForm.amount}
            onChange={(event) => setPurchaseForm({ ...purchaseForm, amount: event.target.value })}
          />
        </div>
        <select
          className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-sm text-white"
          value={purchaseForm.category}
          onChange={(event) => setPurchaseForm({ ...purchaseForm, category: event.target.value })}
        >
          {expenseCategories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-h-12 items-center gap-2 rounded-lg bg-muted px-3 text-xs">
            <input
              checked={purchaseForm.does_it_help_goal}
              onChange={(event) =>
                setPurchaseForm({ ...purchaseForm, does_it_help_goal: event.target.checked })
              }
              type="checkbox"
            />
            Helps goal
          </label>
          <label className="flex min-h-12 items-center gap-2 rounded-lg bg-muted px-3 text-xs">
            <input
              checked={purchaseForm.can_wait_24h}
              onChange={(event) =>
                setPurchaseForm({ ...purchaseForm, can_wait_24h: event.target.checked })
              }
              type="checkbox"
            />
            Can wait 24h
          </label>
        </div>
        <div className="rounded-lg bg-muted p-3">
          <p className="text-xs text-slate-400">Decision</p>
          <p className="mt-1 text-2xl font-bold">{decision}</p>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Copy Money context to ChatGPT</h2>
          <p className="text-sm text-slate-400">
            Bez API: kopiuj krótki kontekst zarobków, pipeline i celu.
          </p>
        </div>
        <Input
          placeholder="Moje pytanie, np. co zrobić dziś pod income?"
          value={question}
          onChange={(event) => updateQuestion(event.target.value)}
        />
        <Button className="w-full" onClick={() => void copyMoneyContext()} type="button">
          Copy Money context to ChatGPT
        </Button>
      </Card>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 line-clamp-2 font-semibold">{value}</p>
    </div>
  );
}
