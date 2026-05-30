export type TrainingWeightTrend = "up" | "down" | "stable" | "unknown";

export type ReadinessInput = {
  sleep_hours: number | null;
  energy_rating: number | null;
  kcal_today: number;
  target_calories: number;
  latest_weight: number | null;
  weight_trend: TrainingWeightTrend;
  training_stalled: boolean;
  last_workout_notes: string;
  workout_soon: boolean;
};

export type ReadinessScore = {
  score: number;
  label: "high" | "medium" | "low";
  message: string;
};

function clampScore(score: number) {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function calculateReadinessScore(input: ReadinessInput): ReadinessScore {
  let score = 55;
  const kcalRatio =
    input.target_calories > 0 ? input.kcal_today / input.target_calories : 0;
  const notes = input.last_workout_notes.toLowerCase();

  if (input.sleep_hours !== null) {
    if (input.sleep_hours >= 7) {
      score += 18;
    } else if (input.sleep_hours >= 6) {
      score += 6;
    } else {
      score -= 20;
    }
  }

  if (input.energy_rating !== null) {
    if (input.energy_rating >= 4) {
      score += 15;
    } else if (input.energy_rating === 3) {
      score += 3;
    } else {
      score -= 18;
    }
  }

  if (input.workout_soon && kcalRatio < 0.45) {
    score -= 16;
  } else if (kcalRatio >= 0.7) {
    score += 8;
  } else if (kcalRatio < 0.35) {
    score -= 8;
  }

  if (input.weight_trend === "stable" && input.training_stalled) {
    score -= 10;
  }

  if (
    notes.includes("tired") ||
    notes.includes("zmecz") ||
    notes.includes("slabo") ||
    notes.includes("ciezko") ||
    notes.includes("bol")
  ) {
    score -= 5;
  }

  const finalScore = clampScore(score);
  const label = finalScore >= 75 ? "high" : finalScore >= 50 ? "medium" : "low";

  let message = "Readiness wyglada stabilnie. Trenuj normalnie, ale trzymaj technike i RIR.";

  if (
    input.sleep_hours !== null &&
    input.sleep_hours < 6 &&
    input.energy_rating !== null &&
    input.energy_rating <= 2
  ) {
    message = "Sen i energia sa nisko. Nie cisnij rekordow, zostaw wiecej zapasu.";
  } else if (input.workout_soon && kcalRatio < 0.45) {
    message = "Masz trening niedlugo i malo kcal. Zjedz 400-700 kcal: wegle + bialko.";
  } else if (input.weight_trend === "stable" && input.training_stalled) {
    message = "Masa i trening stoja. Sprawdz kcal, sen i regeneracje przed dokladaniem objetosci.";
  } else if (label === "high") {
    message = "Readiness wysokie. To dobry dzien na solidny trening bez lamania techniki.";
  } else if (label === "low") {
    message = "Readiness niskie. Utrzymaj plan, ale nie dokladaj agresywnie ciezaru.";
  }

  return {
    label,
    message,
    score: finalScore,
  };
}
