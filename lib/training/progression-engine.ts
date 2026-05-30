import type {
  ProgressionAnalysis,
  ProgressionSet,
  ReadinessContext,
  TrainingExercise,
} from "@/lib/types/training";

function average(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function groupBySession(sets: ProgressionSet[]) {
  const groups = new Map<string, ProgressionSet[]>();

  sets.forEach((set) => {
    const current = groups.get(set.session_id) ?? [];
    groups.set(set.session_id, [...current, set]);
  });

  return Array.from(groups.values())
    .map((sessionSets) =>
      sessionSets
        .slice()
        .sort((a, b) => a.set_order - b.set_order),
    )
    .sort(
      (a, b) =>
        new Date(b[0]?.completed_at ?? 0).getTime() -
        new Date(a[0]?.completed_at ?? 0).getTime(),
    );
}

function repsScore(sessionSets: ProgressionSet[]) {
  return sessionSets.reduce((sum, set) => sum + (set.reps ?? 0), 0);
}

export function analyzeExerciseProgress(
  exercise: TrainingExercise,
  recentSets: ProgressionSet[],
  readinessContext: ReadinessContext = {},
): ProgressionAnalysis {
  const sessions = groupBySession(recentSets);
  const lastSessionSets = sessions[0] ?? [];
  const loggedReps = lastSessionSets
    .map((set) => set.reps)
    .filter((reps): reps is number => reps !== null);
  const loggedRir = lastSessionSets
    .map((set) => set.rir)
    .filter((rir): rir is number => rir !== null);
  const avgRir = average(loggedRir);
  const latestWeight = lastSessionSets.find((set) => set.weight_kg !== null)?.weight_kg ?? null;
  const lowReadiness =
    (readinessContext.sleep_hours !== null &&
      readinessContext.sleep_hours !== undefined &&
      readinessContext.sleep_hours < 6) ||
    (readinessContext.energy_rating !== null &&
      readinessContext.energy_rating !== undefined &&
      readinessContext.energy_rating <= 2);
  const kcalLow =
    readinessContext.kcal_today !== null &&
    readinessContext.kcal_today !== undefined &&
    readinessContext.target_calories !== null &&
    readinessContext.target_calories !== undefined &&
    readinessContext.kcal_today < readinessContext.target_calories * 0.65;

  if (lastSessionSets.length === 0 || loggedReps.length === 0) {
    return {
      status: "maintain",
      suggestion_type: "none",
      suggestion_text: "Zaloguj jeszcze 1-2 treningi, żeby local coach miał bazę.",
      reason: "Brakuje serii z powtórzeniami dla tego ćwiczenia.",
      proposed_changes: {},
    };
  }

  const allAtRepTop = loggedReps.every((reps) => reps >= exercise.rep_max);
  const belowMinCount = loggedReps.filter((reps) => reps < exercise.rep_min).length;
  const majorityBelowMin = belowMinCount > loggedReps.length / 2;
  const firstReps = loggedReps[0] ?? 0;
  const lastReps = loggedReps[loggedReps.length - 1] ?? firstReps;
  const repsDropHard = firstReps - lastReps >= 4;
  const hardRir = loggedRir.length > 0 && loggedRir.every((rir) => rir <= 1);
  const threeSessionScores = sessions.slice(0, 3).map(repsScore);
  const stalled =
    threeSessionScores.length >= 3 &&
    Math.max(...threeSessionScores) - Math.min(...threeSessionScores) <= 1;

  if (stalled) {
    return {
      status: "stalled",
      suggestion_type: lowReadiness || hardRir ? "deload" : "keep_weight",
      suggestion_text: lowReadiness || hardRir
        ? "Zrób lżejszą sesję albo zostaw ciężar i skup się na technice."
        : "Zostaw ciężar i spróbuj poprawić technikę albo dodać 1 rep w pierwszych seriach.",
      reason: "Ostatnie 3 sesje wyglądają bardzo podobnie, więc progres zwolnił.",
      proposed_changes: lowReadiness || hardRir
        ? { deload_percent: 10, target_rir_min: 1, target_rir_max: 2 }
        : { focus: "technique_or_reps" },
    };
  }

  if (majorityBelowMin) {
    return {
      status: "too_hard",
      suggestion_type: hardRir ? "decrease_weight" : "keep_weight",
      suggestion_text: hardRir
        ? "Zmniejsz ciężar o mały krok i wróć do dolnego zakresu powtórzeń."
        : "Zostaw ciężar, aż większość serii wróci do minimum zakresu reps.",
      reason: "Większość serii jest poniżej minimalnego zakresu powtórzeń.",
      proposed_changes: {
        weight_delta_kg: hardRir ? -exercise.load_increment_kg : 0,
        next_target: `${exercise.rep_min}-${exercise.rep_max} reps`,
      },
    };
  }

  if (repsDropHard && hardRir) {
    return {
      status: "too_hard",
      suggestion_type: "keep_weight",
      suggestion_text: "Nie dokładaj ciężaru. Celuj w RIR 1-2 i równiejsze serie.",
      reason: "Powtórzenia mocno spadają między seriami, a RIR jest bardzo niski.",
      proposed_changes: { target_rir_min: 1, target_rir_max: 2 },
    };
  }

  if (allAtRepTop && avgRir !== null && avgRir >= 4) {
    if (lowReadiness) {
      return {
        status: "too_easy",
        suggestion_type: "keep_weight",
        suggestion_text: "Było łatwo, ale dziś readiness jest niski. Zwiększ dopiero w następnej dobrej sesji.",
        reason: "Reps są na górze zakresu, ale sen/energia nie wspiera agresywnego dokładania.",
        proposed_changes: { next_session_weight_delta_kg: exercise.load_increment_kg },
      };
    }

    return {
      status: "too_easy",
      suggestion_type: "increase_weight",
      suggestion_text: `Zwiększ ciężar o ${exercise.load_increment_kg} kg. Było za łatwo.`,
      reason: "Wszystkie serie osiągnęły górę zakresu reps, a średni RIR jest 4+.",
      proposed_changes: {
        weight_delta_kg: exercise.load_increment_kg,
        next_weight_kg:
          latestWeight !== null ? latestWeight + exercise.load_increment_kg : null,
      },
    };
  }

  if (allAtRepTop && avgRir !== null && avgRir >= 1 && avgRir <= 3) {
    if (lowReadiness) {
      return {
        status: "progressing",
        suggestion_type: "keep_weight",
        suggestion_text: "Forma idzie dobrze, ale dziś nie dokładaj agresywnie przez niski sen/energię.",
        reason: "Zakres reps jest spełniony, ale readiness obniża pewność dokładania.",
        proposed_changes: { next_session_weight_delta_kg: exercise.load_increment_kg },
      };
    }

    return {
      status: "progressing",
      suggestion_type: "increase_weight",
      suggestion_text: `Zwiększ ciężar o ${exercise.load_increment_kg} kg w następnej sesji.`,
      reason: "Wszystkie serie osiągnęły górę zakresu reps przy sensownym RIR 1-3.",
      proposed_changes: {
        weight_delta_kg: exercise.load_increment_kg,
        next_weight_kg:
          latestWeight !== null ? latestWeight + exercise.load_increment_kg : null,
      },
    };
  }

  if (hardRir || readinessContext.workout_quality_declining) {
    return {
      status: hardRir ? "too_hard" : "maintain",
      suggestion_type: "keep_weight",
      suggestion_text: "Zostaw ciężar i trzymaj więcej zapasu: celuj w RIR 1-2.",
      reason: "RIR stale jest blisko 0 albo jakość treningu spada.",
      proposed_changes: { target_rir_min: 1, target_rir_max: 2 },
    };
  }

  if (kcalLow) {
    return {
      status: "maintain",
      suggestion_type: "keep_weight",
      suggestion_text: "Zostaw ciężar i popraw jedzenie przed/po treningu przed dokładaniem.",
      reason: "Kalorie w dzień treningowy są wyraźnie poniżej celu, więc progres może być zaniżony.",
      proposed_changes: { nutrition_focus: "pre_post_workout_calories" },
    };
  }

  return {
    status: "maintain",
    suggestion_type: "keep_weight",
    suggestion_text: "Zostaw ustawienia i spróbuj dodać 1 rep albo poprawić kontrolę ruchu.",
    reason: "Wynik nie spełnia jeszcze jasnych warunków do zwiększenia lub zmniejszenia ciężaru.",
    proposed_changes: {},
  };
}
