import type { MoneyAction, MoneyExpense, MoneyGoal, MoneyIncome } from "@/lib/types/money";

export type NextMoneyAction = {
  title: string;
  message: string;
  priority: "low" | "medium" | "high";
  action_type:
    | "add_income"
    | "do_action"
    | "follow_up"
    | "convert_to_income"
    | "avoid_spending"
    | "set_goal";
  reason: string;
};

function isToday(iso: string, now: Date) {
  return iso.slice(0, 10) === now.toISOString().slice(0, 10);
}

function startOfWeek(now: Date) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return date;
}

function sum(items: number[]) {
  return items.reduce((total, value) => total + value, 0);
}

export function getNextMoneyAction(input: {
  active_goal: MoneyGoal | null;
  incomes: MoneyIncome[];
  actions: MoneyAction[];
  expenses: MoneyExpense[];
  current_time?: Date;
  next_milestone_amount?: number | null;
}) {
  const now = input.current_time ?? new Date();
  const weekStart = startOfWeek(now).getTime();

  if (!input.active_goal) {
    return {
      title: "Set money goal",
      message: "Ustaw cel, np. 10k Lock-in.",
      priority: "high",
      action_type: "set_goal",
      reason: "Bez celu nie widać progresu ani kolejnego milestone.",
    } satisfies NextMoneyAction;
  }

  const actionsToday = input.actions.filter((action) => isToday(action.done_at, now));
  const paidActionWithoutIncome = input.actions.find(
    (action) =>
      action.status === "paid" &&
      !input.incomes.some((income) => income.linked_action_id === action.id),
  );
  const doneUnpaid = input.actions.filter(
    (action) => action.status === "done" && (action.expected_value ?? 0) > 0,
  );
  const impulseThisWeek = sum(
    input.expenses
      .filter(
        (expense) =>
          expense.is_impulse && new Date(expense.spent_at).getTime() >= weekStart,
      )
      .map((expense) => expense.amount),
  );
  const incomeThisWeek = sum(
    input.incomes
      .filter((income) => new Date(income.earned_at).getTime() >= weekStart)
      .map((income) => income.amount),
  );

  if (paidActionWithoutIncome) {
    return {
      title: "Convert paid action",
      message: "Masz zapłacone działanie bez income — zamień je w wpis zarobku.",
      priority: "high",
      action_type: "convert_to_income",
      reason: "Płatność powinna podbić progress celu.",
    };
  }

  if (actionsToday.length === 0) {
    return {
      title: "Do one earning action",
      message: "Zrób dziś 1 rzecz, która może przynieść pieniądze.",
      priority: "high",
      action_type: "do_action",
      reason: "Codzienne działanie buduje pipeline i momentum.",
    };
  }

  if (doneUnpaid.length > 0) {
    return {
      title: "Follow up",
      message: "Masz wykonane działania bez płatności — zrób follow-up.",
      priority: "medium",
      action_type: "follow_up",
      reason: "Najbliżej pieniędzy są rzeczy już wykonane.",
    };
  }

  if (impulseThisWeek > incomeThisWeek && impulseThisWeek > 0) {
    return {
      title: "Protect the streak",
      message: "Nie wydawaj dziś na impulsy. Najpierw działanie zarobkowe.",
      priority: "medium",
      action_type: "avoid_spending",
      reason: "Impulsowe wydatki zjadają progress szybciej niż go budujesz.",
    };
  }

  if (input.next_milestone_amount && input.next_milestone_amount <= 150) {
    return {
      title: "Milestone close",
      message: `Brakuje ${input.next_milestone_amount.toFixed(0)} zł do milestone — spróbuj domknąć mały zarobek.`,
      priority: "medium",
      action_type: "add_income",
      reason: "Mały income da szybki progress i dopaminę.",
    };
  }

  return {
    title: "Keep earning momentum",
    message: "Masz ruch. Dodaj income albo wykonaj kolejne działanie pod zarobek.",
    priority: "low",
    action_type: "do_action",
    reason: "Regularne działania zamieniają się w pipeline i płatności.",
  };
}
