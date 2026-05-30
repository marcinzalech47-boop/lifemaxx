export type WeeklyProblem = {
  title: string;
  reason: string;
  fix: string;
};

export function getBiggestProblems(input: {
  average_kcal: number | null;
  target_calories: number;
  days_below_kcal: number;
  evening_kcal_problem: boolean;
  bench_stalled: boolean;
  average_sleep: number | null;
  money_actions_this_week: number;
  weight_logs_count: number;
  rir_zero_sets: number;
}) {
  const problems: WeeklyProblem[] = [];

  if (input.average_kcal !== null && input.average_kcal < input.target_calories * 0.85) {
    problems.push({
      title: "Kcal za nisko",
      reason: `Średnia ${Math.round(input.average_kcal)} przy celu ${input.target_calories}.`,
      fix: "Dodaj 600 kcal do 15:00 albo stały shake.",
    });
  }

  if (input.days_below_kcal >= 2) {
    problems.push({
      title: "Dni mocno poniżej kcal",
      reason: `${input.days_below_kcal} dni poniżej 90% celu.`,
      fix: "Zaplanuj pierwszy duży posiłek 700–1000 kcal rano.",
    });
  }

  if (input.evening_kcal_problem) {
    problems.push({
      title: "Za późne nadrabianie kcal",
      reason: "Dużo kcal zostaje wieczorem.",
      fix: "Pierwsze 2000 kcal do 15:00.",
    });
  }

  if (input.bench_stalled) {
    problems.push({
      title: "Bench może być stalled",
      reason: "Brak jasnego progresu na ławie.",
      fix: "Sprawdź sen/kcal/RIR i celuj w clean reps.",
    });
  }

  if (input.average_sleep !== null && input.average_sleep < 6) {
    problems.push({
      title: "Sen za niski",
      reason: `Średnio ${input.average_sleep.toFixed(1)}h.`,
      fix: "Ustaw 3 noce z minimum 7h jako priorytet.",
    });
  }

  if (input.money_actions_this_week === 0) {
    problems.push({
      title: "Brak money actions",
      reason: "Nie ma działań, które mogą zamienić się w pieniądze.",
      fix: "Minimum 5 działań zarobkowych w następnym tygodniu.",
    });
  }

  if (input.weight_logs_count < 3) {
    problems.push({
      title: "Za mało ważeń",
      reason: "Mniej niż 3 pomiary w tygodniu.",
      fix: "Wpisz wagę rano minimum 3x.",
    });
  }

  if (input.rir_zero_sets >= 5) {
    problems.push({
      title: "Dużo serii RIR 0",
      reason: `${input.rir_zero_sets} serii do upadku lub blisko.`,
      fix: "Większość serii trzymaj w RIR 1–3.",
    });
  }

  return problems.length > 0
    ? problems.slice(0, 5)
    : [
        {
          title: "Brak dużych problemów",
          reason: "Dane nie pokazują jednego mocnego bottlenecku.",
          fix: "Utrzymaj kcal, trening i money actions.",
        },
      ];
}
