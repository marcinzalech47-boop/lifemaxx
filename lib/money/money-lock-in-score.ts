import type { MoneyLockInLabel } from "@/lib/types/money";

export type MoneyLockInScoreInput = {
  income_today: number;
  income_this_week: number;
  income_this_month: number;
  actions_today: number;
  actions_this_week: number;
  pipeline_value: number;
  impulse_expenses_today?: number;
  impulse_expenses_this_week?: number;
  goal_progress_percent: number;
  milestone_hit_this_week: boolean;
  days_since_last_action?: number | null;
  goal_progress_stale_days?: number | null;
  planned_actions: number;
  done_actions: number;
};

export type MoneyLockInScore = {
  score: number;
  label: MoneyLockInLabel;
  message: string;
  positives: string[];
  warnings: string[];
  next_action: string;
};

function clampScore(score: number) {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function labelForScore(score: number, warnings: string[]): MoneyLockInLabel {
  if (score >= 80) return "locked_in";
  if (score >= 60) return "building";
  if (score >= 40 || warnings.length <= 1) return "stagnating";
  return "slipping";
}

export function calculateMoneyLockInScore(input: MoneyLockInScoreInput): MoneyLockInScore {
  const positives: string[] = [];
  const warnings: string[] = [];
  let score = 50;

  if (input.income_today > 0) {
    score += 15;
    positives.push("Dodałeś income dzisiaj.");
  }

  if (input.actions_today > 0) {
    score += 15;
    positives.push("Wykonałeś działanie zarobkowe dzisiaj.");
  }

  if (input.actions_this_week >= 5) {
    score += 10;
    positives.push("Masz minimum 5 działań zarobkowych w tym tygodniu.");
  }

  if (input.income_this_week > 0) {
    score += 10;
    positives.push("W tym tygodniu pojawiły się realne zarobki.");
  }

  if (input.pipeline_value > 0) {
    score += 10;
    positives.push("Masz pipeline, który może zamienić się w pieniądze.");
  }

  if (input.milestone_hit_this_week) {
    score += 10;
    positives.push("Osiągnąłeś milestone w tym tygodniu.");
  }

  if ((input.impulse_expenses_today ?? 0) === 0) {
    score += 5;
    positives.push("Dzisiaj bez impulsowych wydatków.");
  }

  if ((input.days_since_last_action ?? 0) >= 2) {
    score -= 15;
    warnings.push("Brak działania zarobkowego przez 2+ dni.");
  }

  if (input.income_this_week === 0 && input.actions_this_week === 0) {
    score -= 10;
    warnings.push("Brak income i działań w tym tygodniu.");
  }

  if ((input.impulse_expenses_this_week ?? 0) > input.income_this_week) {
    score -= 10;
    warnings.push("Impulsowe wydatki w tym tygodniu są większe niż income.");
  }

  if ((input.goal_progress_stale_days ?? 0) > 7) {
    score -= 10;
    warnings.push("Progress celu stoi ponad tydzień.");
  }

  if (input.planned_actions >= 4 && input.done_actions <= 1) {
    score -= 5;
    warnings.push("Dużo planów, mało wykonania.");
  }

  const finalScore = clampScore(score);
  const label = labelForScore(finalScore, warnings);
  const message =
    label === "locked_in"
      ? "Masz momentum. Dodałeś income i wykonujesz działania zarobkowe."
      : label === "building"
        ? "Dobrze, ale skup się na zamianie działań w płatności."
        : label === "stagnating"
          ? "Brak mocnego ruchu. Zrób dziś 1 konkretną rzecz pod zarobek."
          : "Wydatki albo brak działania dominują nad zarobkiem. Dzisiaj tylko działania zarobkowe.";

  const next_action =
    input.actions_today === 0
      ? "Zrób dziś 1 działanie, które może zamienić się w pieniądze."
      : input.pipeline_value > 0
        ? "Domknij follow-up albo zamień wykonane działanie w płatność."
        : "Dodaj kolejne źródło income albo wystaw coś na sprzedaż.";

  return {
    score: finalScore,
    label,
    message,
    positives: positives.slice(0, 4),
    warnings: warnings.slice(0, 4),
    next_action,
  };
}
