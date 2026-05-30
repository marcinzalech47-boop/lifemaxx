export type WeeklyStreak = {
  name: string;
  value: number;
  unit: "days" | "weeks";
  status: "active" | "broken" | "needs_data";
  message: string;
};

function toDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function countDailyStreak(days: Set<string>, threshold = 1, dayValues?: Map<string, number>) {
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  for (let index = 0; index < 30; index += 1) {
    const day = toDay(cursor);
    const hit = dayValues ? (dayValues.get(day) ?? 0) >= threshold : days.has(day);
    if (!hit) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export function buildWeeklyStreaks(input: {
  daily_kcal_totals: Map<string, number>;
  target_calories: number;
  workout_weeks_completed: number;
  money_action_days: Set<string>;
  weight_log_days: Set<string>;
  sleep_days_7h: Set<string>;
}): WeeklyStreak[] {
  const kcalThreshold = input.target_calories * 0.9;
  const kcalStreak = countDailyStreak(new Set(), kcalThreshold, input.daily_kcal_totals);
  const moneyStreak = countDailyStreak(input.money_action_days);
  const sleepStreak = countDailyStreak(input.sleep_days_7h);

  return [
    {
      name: "Kcal streak",
      value: kcalStreak,
      unit: "days",
      status: input.daily_kcal_totals.size === 0 ? "needs_data" : kcalStreak > 0 ? "active" : "broken",
      message:
        input.daily_kcal_totals.size === 0
          ? "brak danych kcal do streaka"
          : kcalStreak > 0
            ? `${kcalStreak} days — masa lubi regularność.`
            : "broken — wróć do 90% celu kcal.",
    },
    {
      name: "Gym streak",
      value: input.workout_weeks_completed,
      unit: "weeks",
      status: input.workout_weeks_completed > 0 ? "active" : "needs_data",
      message:
        input.workout_weeks_completed > 0
          ? `${input.workout_weeks_completed} weeks — plan dowieziony.`
          : "brak danych tygodni treningowych",
    },
    {
      name: "Money streak",
      value: moneyStreak,
      unit: "days",
      status: input.money_action_days.size === 0 ? "needs_data" : moneyStreak > 0 ? "active" : "broken",
      message:
        input.money_action_days.size === 0
          ? "brak danych money actions"
          : moneyStreak > 0
            ? `${moneyStreak} days — codziennie robisz coś pod zarobek.`
            : "broken — zrób dziś 1 działanie zarobkowe.",
    },
    {
      name: "Weight log",
      value: input.weight_log_days.size,
      unit: "days",
      status: input.weight_log_days.size >= 3 ? "active" : "needs_data",
      message:
        input.weight_log_days.size >= 3
          ? "minimum 3 ważenia w tygodniu — dane są użyteczne."
          : "needs data — wpisuj wagę minimum 3x/tydzień.",
    },
    {
      name: "Sleep streak",
      value: sleepStreak,
      unit: "days",
      status: input.sleep_days_7h.size === 0 ? "needs_data" : sleepStreak > 0 ? "active" : "broken",
      message:
        input.sleep_days_7h.size === 0
          ? "brak danych snu"
          : sleepStreak > 0
            ? `${sleepStreak} days — sen wspiera progres.`
            : "broken — celuj w 7h.",
    },
  ];
}
