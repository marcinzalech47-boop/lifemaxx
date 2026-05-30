export function getBiggestWins(input: {
  best_kcal_day: string | null;
  weight_change_kg: number | null;
  workouts_completed: number;
  bench_progressed: boolean;
  income_this_week: number;
  money_actions_this_week: number;
  sleep_improved: boolean;
}) {
  const wins: string[] = [];

  if (input.best_kcal_day) wins.push(`Najlepszy kcal day: ${input.best_kcal_day}`);
  if (input.weight_change_kg !== null && input.weight_change_kg > 0.1) {
    wins.push(`Weight up: +${input.weight_change_kg.toFixed(1)} kg`);
  }
  if (input.workouts_completed > 0) wins.push(`${input.workouts_completed} workouts completed`);
  if (input.bench_progressed) wins.push("Bench improved this week");
  if (input.income_this_week > 0) wins.push(`Income this week: ${input.income_this_week.toFixed(0)} PLN`);
  if (input.money_actions_this_week > 0) wins.push(`Money actions: ${input.money_actions_this_week}`);
  if (input.sleep_improved) wins.push("Sleep average improved");

  return wins.length > 0
    ? wins.slice(0, 5)
    : ["Za mało danych — loguj kcal, wagę, treningi i money actions."];
}
