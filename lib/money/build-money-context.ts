import type { MoneyAction, MoneyExpense, MoneyGoal, MoneyIncome } from "@/lib/types/money";
import type { MoneyLockInScore } from "@/lib/money/money-lock-in-score";

type MoneyContextData = {
  goal: MoneyGoal | null;
  progress_percent: number;
  remaining_amount: number;
  next_milestone: string;
  amount_to_next_milestone: number | null;
  income_today: number;
  income_this_week: number;
  income_this_month: number;
  best_earning_day: string;
  actions_today_count: number;
  actions_this_week_count: number;
  planned_pipeline_value: number;
  done_unpaid_value: number;
  paid_value_this_week: number;
  recent_income: MoneyIncome[];
  recent_actions: MoneyAction[];
  expenses: MoneyExpense[];
  spent_today: number;
  spent_this_week: number;
  impulse_spending: number;
  lock_in_score: MoneyLockInScore;
  question: string;
  now?: Date;
};

function money(value: number, currency = "PLN") {
  return `${value.toFixed(0)} ${currency}`;
}

function fallback(value: string | null | undefined, text: string) {
  return value && value.trim() ? value : text;
}

function formatIncome(items: MoneyIncome[]) {
  if (items.length === 0) return "brak wpisanych zarobków";

  return items
    .slice(0, 10)
    .map((item) => `- ${item.earned_at.slice(0, 10)}: ${item.title} — ${money(item.amount, item.currency)} (${item.source})`)
    .join("\n");
}

function formatActions(items: MoneyAction[]) {
  if (items.length === 0) return "brak wpisanych działań zarobkowych";

  return items
    .slice(0, 10)
    .map((item) => {
      const value = item.actual_value ?? item.expected_value;
      return `- ${item.done_at.slice(0, 10)}: ${item.title} — ${item.status}${
        value ? `, wartość ${money(value)}` : ""
      }`;
    })
    .join("\n");
}

function formatList(items: string[], fallbackText: string) {
  if (items.length === 0) return fallbackText;
  return items.map((item) => `- ${item}`).join("\n");
}

export function buildMoneyContext(data: MoneyContextData) {
  const now = data.now ?? new Date();
  const currency = data.goal?.currency ?? "PLN";
  const question = fallback(
    data.question,
    "co powinienem zrobić teraz, żeby przybliżyć się do celu?",
  );

  return [
    "Subject: Money / Earnings Lock-in",
    "",
    `Data: ${now.toLocaleDateString("pl-PL")}`,
    `Godzina: ${now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`,
    "",
    "Main goal:",
    `- Goal: ${data.goal?.title ?? "nie ustawiono celu"}`,
    `- Target: ${data.goal ? money(data.goal.target_amount, currency) : "nie ustawiono celu"}`,
    `- Current: ${data.goal ? money(data.goal.current_amount, currency) : "nie ustawiono celu"}`,
    `- Progress: ${data.goal ? `${data.progress_percent.toFixed(1)}%` : "nie ustawiono celu"}`,
    `- Remaining: ${data.goal ? money(data.remaining_amount, currency) : "nie ustawiono celu"}`,
    `- Deadline: ${data.goal?.deadline ?? "nie ustawiono"}`,
    `- Next milestone: ${data.next_milestone}`,
    `- Amount to next milestone: ${
      data.amount_to_next_milestone !== null
        ? money(data.amount_to_next_milestone, currency)
        : "brak danych"
    }`,
    "",
    "Earnings:",
    `- Income today: ${money(data.income_today, currency)}`,
    `- Income this week: ${money(data.income_this_week, currency)}`,
    `- Income this month: ${money(data.income_this_month, currency)}`,
    `- Best earning day: ${data.best_earning_day}`,
    "",
    "Money actions:",
    `- Actions today: ${data.actions_today_count}`,
    `- Actions this week: ${data.actions_this_week_count}`,
    `- Planned pipeline value: ${money(data.planned_pipeline_value, currency)}`,
    `- Done but unpaid value: ${money(data.done_unpaid_value, currency)}`,
    `- Paid value this week: ${money(data.paid_value_this_week, currency)}`,
    "",
    "Recent income:",
    formatIncome(data.recent_income),
    "",
    "Recent money actions:",
    formatActions(data.recent_actions),
    "",
    "Optional spending:",
    `- Spent today: ${money(data.spent_today, currency)}`,
    `- Spent this week: ${money(data.spent_this_week, currency)}`,
    `- Impulse spending this week: ${money(data.impulse_spending, currency)}`,
    data.expenses.length > 0
      ? data.expenses
          .slice(0, 8)
          .map((expense) => `- ${expense.spent_at.slice(0, 10)}: ${expense.title} — ${money(expense.amount, expense.currency)}`)
          .join("\n")
      : "brak wpisanych wydatków",
    "",
    "Lock-in score:",
    `- Score: ${data.lock_in_score.score}/100`,
    `- Status: ${data.lock_in_score.label}`,
    "- Positives:",
    formatList(data.lock_in_score.positives, "brak"),
    "- Warnings:",
    formatList(data.lock_in_score.warnings, "brak"),
    `- Next action: ${data.lock_in_score.next_action}`,
    "",
    "Moje pytanie:",
    question,
    "",
    "Chcę zrobić finansowy lock-in. Najważniejsze dla mnie jest zwiększanie zarobków, progres do celu i robienie codziennie działań, które mogą dać pieniądze. Pomóż mi:",
    "1. ocenić, czy idę w dobrą stronę,",
    "2. wskazać, co daje mi największy progres,",
    "3. powiedzieć, co mam zrobić dzisiaj, żeby zwiększyć zarobek,",
    "4. ocenić, czy pipeline działa,",
    "5. powiedzieć, czy jakiś zakup/wydatek ma sens,",
    "6. dać 3 konkretne działania na najbliższe 24h.",
  ].join("\n");
}
