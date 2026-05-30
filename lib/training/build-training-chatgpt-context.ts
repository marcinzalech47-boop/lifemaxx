import type { TrainingDay, TrainingPlan, TrainingSuggestion, WorkoutSet } from "@/lib/types/training";

type ReadinessSnapshot = {
  sleep_hours: string;
  energy_rating: string;
  kcal_today: number;
  target_calories: number;
  latest_weight: number | null;
  weight_trend: string;
};

type TrainingContextData = {
  active_plan: TrainingPlan | null;
  selected_day: TrainingDay | null;
  readiness: ReadinessSnapshot;
  last_session_summary: string;
  recent_exercise_results: string;
  suggestions: TrainingSuggestion[];
  question: string;
  now?: Date;
};

function fallback(value: string | null | undefined, text: string) {
  return value && value.trim() ? value : text;
}

function formatDate(date: Date) {
  return date.toLocaleDateString("pl-PL");
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function inferSplitType(plan: TrainingPlan | null) {
  if (!plan || plan.days.length === 0) {
    return "brak planu";
  }

  const names = plan.days.map((day) => day.name.toLowerCase());
  if (
    names.some((name) => name.includes("push")) &&
    names.some((name) => name.includes("pull")) &&
    names.some((name) => name.includes("legs"))
  ) {
    return "PPL";
  }

  return plan.days.map((day) => day.name).join(" / ");
}

function formatExercises(day: TrainingDay | null) {
  if (!day || day.exercises.length === 0) {
    return "brak treningu";
  }

  return day.exercises
    .map(
      (exercise) =>
        `- ${exercise.name}: ${exercise.target_sets} sets, ${exercise.rep_min}-${exercise.rep_max} reps, RIR ${exercise.target_rir_min}-${exercise.target_rir_max}, rest ${exercise.rest_seconds}s`,
    )
    .join("\n");
}

function formatSuggestions(suggestions: TrainingSuggestion[]) {
  const visible = suggestions.filter((suggestion) => suggestion.status_state === "pending");

  if (visible.length === 0) {
    return "brak lokalnych sugestii";
  }

  return visible
    .slice(0, 8)
    .map(
      (suggestion) =>
        `- ${suggestion.exercise_name}: ${suggestion.suggestion_text} Powod: ${suggestion.reason}`,
    )
    .join("\n");
}

export function summarizeWorkoutSession(
  sessionName: string | null,
  completedAt: string | null,
  notes: string,
  sets: WorkoutSet[],
) {
  if (!sessionName || sets.length === 0) {
    return "brak zapisanego treningu";
  }

  const lines = sets.map((set) => {
    const weight = set.weight_kg !== null ? `${set.weight_kg} kg` : "brak ciezaru";
    const reps = set.reps !== null ? `${set.reps} reps` : "brak reps";
    const rir = set.rir !== null ? `RIR ${set.rir}` : "brak RIR";
    return `- ${set.exercise_name}: ${weight}, ${reps}, ${rir}`;
  });

  return [
    `${sessionName}${completedAt ? ` (${completedAt.slice(0, 10)})` : ""}`,
    ...lines,
    notes.trim() ? `Notatki: ${notes.trim()}` : null,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

export function buildTrainingChatGptContext(data: TrainingContextData) {
  const now = data.now ?? new Date();
  const sleep = fallback(data.readiness.sleep_hours, "nie ustawiono");
  const energy = fallback(data.readiness.energy_rating, "nie ustawiono");
  const kcal =
    data.readiness.kcal_today > 0
      ? `${data.readiness.kcal_today}/${data.readiness.target_calories}`
      : "brak danych";
  const weight =
    data.readiness.latest_weight !== null
      ? `${data.readiness.latest_weight.toFixed(1)} kg`
      : "brak danych";
  const question = fallback(data.question, "czy dobrze progresuje i co zmienic?");

  return [
    "Subject: Training",
    "",
    `Data: ${formatDate(now)}`,
    `Godzina: ${formatTime(now)}`,
    "",
    `Plan aktywny: ${data.active_plan?.name ?? "brak planu"}`,
    `Split: ${inferSplitType(data.active_plan)}`,
    `Dzisiejszy trening: ${data.selected_day?.name ?? "brak treningu"}`,
    "",
    "Readiness:",
    `- Sen: ${sleep}`,
    `- Energia: ${energy}/5`,
    `- Kcal dziś: ${kcal}`,
    `- Masa: ${weight}`,
    `- Trend masy: ${data.readiness.weight_trend || "brak danych"}`,
    "",
    "Ostatni trening:",
    data.last_session_summary || "brak zapisanego treningu",
    "",
    "Aktualny plan dnia treningowego:",
    formatExercises(data.selected_day),
    "",
    "Ostatnie wyniki cwiczen:",
    data.recent_exercise_results || "brak zapisanego treningu",
    "",
    "Lokalne sugestie aplikacji:",
    formatSuggestions(data.suggestions),
    "",
    "Moje pytanie:",
    question,
    "",
    "Chce budowac mase i progresowac na silowni. Pomoz mi ocenic trening i plan. Powiedz konkretnie:",
    "1. czy progres wyglada dobrze,",
    "2. czy dokladac ciezar,",
    "3. czy zmienic cwiczenia,",
    "4. czy RIR jest dobrze dobrany,",
    "5. co poprawic w planie,",
    "6. co zjesc przed/po treningu,",
    "7. czy sen/kcal/energia moga blokowac progres.",
  ].join("\n");
}
