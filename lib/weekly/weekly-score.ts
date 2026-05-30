export type WeeklyScoreInput = {
  average_kcal: number | null;
  target_calories: number;
  weight_change_kg: number | null;
  workouts_completed: number;
  planned_workouts: number;
  bench_progressed: boolean;
  money_actions_this_week: number;
  income_this_week: number;
  average_sleep_hours: number | null;
  streak_maintained: boolean;
  missing_log_days: number;
  impulse_spending_high?: boolean;
};

export type WeeklyScore = {
  score: number;
  label: "locked_in" | "good" | "mixed" | "needs_work";
  message: string;
  biggest_win: string;
  biggest_bottleneck: string;
  next_week_focus: string;
};

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function calculateWeeklyScore(input: WeeklyScoreInput): WeeklyScore {
  let score = 50;
  const wins: string[] = [];
  const bottlenecks: string[] = [];
  const focus: string[] = [];
  const kcalRatio =
    input.average_kcal !== null && input.target_calories > 0
      ? input.average_kcal / input.target_calories
      : null;

  if (kcalRatio !== null && kcalRatio >= 0.9) {
    score += 10;
    wins.push("kcal były blisko celu");
  }

  if (kcalRatio !== null && kcalRatio < 0.85) {
    score -= 10;
    bottlenecks.push("średnia kcal była za niska");
    focus.push("4000 kcal minimum 5/7 dni");
  }

  if (input.weight_change_kg !== null && input.weight_change_kg >= 0.25 && input.weight_change_kg <= 0.5) {
    score += 10;
    wins.push(`masa +${input.weight_change_kg.toFixed(1)} kg`);
  }

  if (input.weight_change_kg !== null && input.weight_change_kg < 0.1 && kcalRatio !== null && kcalRatio < 0.9) {
    score -= 10;
    bottlenecks.push("masa stoi i kcal też były nisko");
  }

  if (input.workouts_completed >= input.planned_workouts && input.planned_workouts > 0) {
    score += 10;
    wins.push(`${input.workouts_completed} treningi dowiezione`);
  } else if (input.planned_workouts > 0) {
    score -= 10;
    bottlenecks.push("za mało treningów względem planu");
    focus.push("dowiezienie planu treningowego");
  }

  if (input.bench_progressed) {
    score += 10;
    wins.push("ława ruszyła do przodu");
  }

  if (input.money_actions_this_week >= 5) {
    score += 10;
    wins.push("money actions 5+");
  } else {
    score -= 10;
    bottlenecks.push("za mało działań zarobkowych");
    focus.push("minimum 5 money actions");
  }

  if (input.income_this_week > 0) {
    score += 10;
    wins.push("income pojawił się w tym tygodniu");
  }

  if (input.average_sleep_hours !== null && input.average_sleep_hours >= 7) {
    score += 5;
    wins.push("sen wspierał progres");
  } else if (input.average_sleep_hours !== null && input.average_sleep_hours < 6) {
    score -= 10;
    bottlenecks.push("sen poniżej 6h średnio");
    focus.push("sen 7h minimum 3 noce");
  }

  if (input.streak_maintained) {
    score += 5;
  }

  if (input.missing_log_days >= 3) {
    score -= 10;
    bottlenecks.push("brakuje logowania danych");
  }

  if (input.impulse_spending_high) {
    score -= 5;
    bottlenecks.push("impulsowe wydatki zjadały momentum");
  }

  const finalScore = clamp(score);
  const label =
    finalScore >= 85 ? "locked_in" : finalScore >= 70 ? "good" : finalScore >= 50 ? "mixed" : "needs_work";

  return {
    score: finalScore,
    label,
    message:
      label === "locked_in"
        ? "Bardzo mocny tydzień. Momentum jest realne."
        : label === "good"
          ? "Dobry tydzień, ale widać jeden główny bottleneck."
          : label === "mixed"
            ? "Tydzień mieszany. Jest progres, ale regularność blokuje wynik."
            : "Ten tydzień wymaga resetu planu i prostych codziennych działań.",
    biggest_win: wins[0] ?? "za mało danych na wygraną tygodnia",
    biggest_bottleneck: bottlenecks[0] ?? "brak dużego bottlenecku",
    next_week_focus: focus[0] ?? "utrzymaj kcal, trening i money actions",
  };
}
