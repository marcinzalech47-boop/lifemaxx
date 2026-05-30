export type NextBestActionInput = {
  current_time: Date;
  target_calories: number;
  today_total_kcal: number;
  kcal_left: number;
  meals_today_count: number;
  next_timing_block?: {
    label?: string | null;
    target_kcal?: number | null;
    time?: string | null;
  } | null;
  gym_time?: string | null;
  sleep_time?: string | null;
  training_today?: string | null;
  readiness?: {
    label: "high" | "medium" | "low";
    score: number;
  } | null;
  sleep_energy?: {
    sleep_hours?: number | null;
    energy_rating?: number | null;
  } | null;
  latest_weight?: number | null;
  weight_trend?: string | null;
  days_since_weight_log?: number | null;
};

export type NextBestAction = {
  title: string;
  message: string;
  priority: "low" | "medium" | "high";
  action_type: "eat" | "train" | "study" | "sleep" | "recover" | "log_data" | "none";
  suggested_kcal?: number;
  reason: string;
};

function timeToMinutes(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [hours = "0", minutes = "0"] = value.slice(0, 5).split(":");
  return Number(hours) * 60 + Number(minutes);
}

export function getNextBestAction(input: NextBestActionInput): NextBestAction {
  const currentMinutes = input.current_time.getHours() * 60 + input.current_time.getMinutes();
  const currentHour = input.current_time.getHours();
  const gymMinutes = timeToMinutes(input.gym_time);
  const minutesToGym = gymMinutes === null ? null : gymMinutes - currentMinutes;
  const minutesSinceGym = gymMinutes === null ? null : currentMinutes - gymMinutes;
  const sleepHours = input.sleep_energy?.sleep_hours ?? null;
  const energy = input.sleep_energy?.energy_rating ?? null;

  if (sleepHours !== null && sleepHours < 6 && energy !== null && energy <= 2) {
    return {
      action_type: "recover",
      message: "Slaba regeneracja. Nie cisnij rekordow, zadbaj o jedzenie i sen.",
      priority: "high",
      reason: "Sen jest ponizej 6h, a energia 1-2/5.",
      title: "Recovery first",
    };
  }

  if (minutesToGym !== null && minutesToGym >= 60 && minutesToGym <= 120) {
    return {
      action_type: "eat",
      message: "Silownia niedlugo. Zjedz 400-700 kcal: wegle + bialko, mniej tluszczu.",
      priority: "high",
      reason: "Trening jest za 1-2h, wiec jedzenie teraz poprawi energie bez ciezkiego brzucha.",
      suggested_kcal: 600,
      title: "Pre-workout meal",
    };
  }

  if (minutesToGym !== null && minutesToGym >= 30 && minutesToGym < 60) {
    return {
      action_type: "eat",
      message: "Trening blisko. Wybierz lekkie 150-350 kcal, glownie wegle.",
      priority: "high",
      reason: "Do treningu zostalo 30-60 min, wiec duzy tlusty posilek moze siedziec na brzuchu.",
      suggested_kcal: 300,
      title: "Light fuel",
    };
  }

  if (minutesSinceGym !== null && minutesSinceGym >= 0 && input.kcal_left > 1000) {
    return {
      action_type: "eat",
      message: "Po treningu zaplanuj wiekszy posilek 700-1100 kcal.",
      priority: "high",
      reason: "Jestes po czasie treningu i zostalo ponad 1000 kcal do celu.",
      suggested_kcal: 900,
      title: "Post-workout meal",
    };
  }

  if (currentHour >= 15 && input.today_total_kcal < 2000) {
    return {
      action_type: "eat",
      message: "Musisz przyspieszyc z kaloriami. Zjedz wiekszy posilek 700-1000 kcal.",
      priority: "high",
      reason: "Po 15:00 masz mniej niz polowe celu 4000 kcal.",
      suggested_kcal: 850,
      title: "Catch up calories",
    };
  }

  if (currentHour >= 20 && input.kcal_left > 1000) {
    return {
      action_type: "eat",
      message:
        "Zostalo duzo kcal. Wybierz latwe 500-900 kcal, ale nie wciskaj bardzo ciezkiego posilku przed snem.",
      priority: "high",
      reason: "Jest wieczor i zostalo ponad 1000 kcal do celu.",
      suggested_kcal: 700,
      title: "Evening catch-up",
    };
  }

  if (
    input.days_since_weight_log !== null &&
    input.days_since_weight_log !== undefined &&
    input.days_since_weight_log > 3
  ) {
    return {
      action_type: "log_data",
      message: "Dodaj wage, zeby lepiej ocenic progres.",
      priority: "medium",
      reason: "Ostatni wpis masy jest starszy niz 3 dni.",
      title: "Log weight",
    };
  }

  if (!input.next_timing_block && input.meals_today_count === 0) {
    return {
      action_type: "eat",
      message: "Zacznij dzien od konkretnego posilku 700-1000 kcal.",
      priority: "medium",
      reason: "Nie ma jeszcze posilkow ani aktywnego bloku timingu.",
      suggested_kcal: 800,
      title: "Start eating",
    };
  }

  return {
    action_type: "none",
    message: "Jestes na dobrej drodze. Trzymaj plan dnia.",
    priority: "low",
    reason: input.next_timing_block?.label
      ? `Nastepny blok: ${input.next_timing_block.label}.`
      : "Brak duzych problemow w danych dnia.",
    title: "Stay on plan",
  };
}
