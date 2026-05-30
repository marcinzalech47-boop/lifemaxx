import type { CoachIntent } from "@/lib/coach/detect-coach-intent";
import type {
  AcneRisk,
  DailySchedule,
  FridgeItem,
  Meal,
  MealTimingBlock,
} from "@/lib/types/domain";

type WeightTrend = "up" | "down" | "stable" | "unknown";
type TimeBlock =
  | "morning"
  | "school"
  | "pre_workout"
  | "post_workout"
  | "evening"
  | "late_night";
type RiskLevel = "low" | "medium" | "high";
type MealSize = "small" | "medium" | "large";
type MacroFocus =
  | "carbs"
  | "carbs_protein"
  | "protein_fats"
  | "balanced"
  | "light_digesting";

export type RawCoachContext = {
  today_meals?: Array<Partial<Pick<Meal, "name" | "total_kcal" | "logged_at" | "acne_risk">>>;
  today_total_kcal?: number;
  kcal_left?: number;
  latest_weight?: number | null;
  weight_trend?: string;
  fridge_items?: Array<
    Partial<
      Pick<
        FridgeItem,
        | "name"
        | "quantity_text"
        | "kcal_per_100g"
        | "protein_per_100g"
        | "acne_risk"
      >
    >
  >;
  timing_blocks?: Array<
    Partial<
      Pick<
        MealTimingBlock,
        "time" | "label" | "meal_type" | "target_kcal" | "reason" | "completed"
      >
    >
  >;
  schedule?: Partial<
    Pick<
      DailySchedule,
      | "gym_time"
      | "sleep_time"
      | "school_start_time"
      | "school_end_time"
      | "can_eat_at_school"
    >
  > | null;
  profile_settings?: {
    target_calories?: number;
    max_prep_minutes?: number;
  } | null;
};

export type CoachContext = {
  now: string;
  local_time: string;
  target_calories: number;
  today_total_kcal: number;
  kcal_left: number;
  latest_weight_kg: number | null;
  weight_trend: WeightTrend;
  next_timing_block: {
    time: string;
    label: string;
    meal_type: string;
    target_kcal: number;
    reason: string;
  } | null;
  gym_time: string | null;
  sleep_time: string | null;
  school_context: {
    is_school_day: boolean;
    can_eat_at_school: boolean;
  };
  energy_context: {
    current_time_block: TimeBlock;
    risk_of_energy_crash: RiskLevel;
    digestion_priority: RiskLevel;
    sleep_soon: boolean;
    workout_soon: boolean;
    recommended_meal_size: MealSize;
    recommended_macro_focus: MacroFocus;
  };
  top_fridge_items: Array<{
    name: string;
    quantity_text: string | null;
    kcal_per_100g: number | null;
    protein_per_100g: number | null;
    acne_risk: AcneRisk;
  }>;
  recent_meals_today: Array<{
    name: string;
    total_kcal: number;
    logged_at: string;
    acne_risk: AcneRisk | null;
  }>;
};

function timeToMinutes(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [hours = "0", minutes = "0"] = value.slice(0, 5).split(":");
  return Number(hours) * 60 + Number(minutes);
}

function minutesUntil(fromMinutes: number, toTime: string | null | undefined) {
  const toMinutes = timeToMinutes(toTime);
  if (toMinutes === null) {
    return null;
  }

  return ((toMinutes - fromMinutes) % 1440 + 1440) % 1440;
}

function normalizeTrend(value: string | undefined): WeightTrend {
  if (!value) {
    return "unknown";
  }

  const trend = value.toLowerCase();
  if (trend === "up" || trend.includes("rośnie") || trend.includes("rosnie")) {
    return "up";
  }
  if (trend === "down" || trend.includes("spada")) {
    return "down";
  }
  if (trend === "stable" || trend.includes("stabil")) {
    return "stable";
  }

  return "unknown";
}

function currentTimeBlock(
  hour: number,
  workoutSoon: boolean,
  postWorkout: boolean,
  schoolNow: boolean,
): TimeBlock {
  if (hour >= 23 || hour < 5) {
    return "late_night";
  }
  if (postWorkout) {
    return "post_workout";
  }
  if (workoutSoon) {
    return "pre_workout";
  }
  if (schoolNow) {
    return "school";
  }
  if (hour < 11) {
    return "morning";
  }

  return "evening";
}

function getRecommendedMealSize(
  kcalLeft: number,
  sleepSoon: boolean,
  workoutSoon: boolean,
  hour: number,
): MealSize {
  if (sleepSoon || (workoutSoon && hour >= 0)) {
    return kcalLeft > 800 ? "medium" : "small";
  }
  if (kcalLeft > 1500) {
    return "large";
  }
  if (kcalLeft > 600) {
    return "medium";
  }
  return "small";
}

function getMacroFocus(
  intent: CoachIntent,
  sleepSoon: boolean,
  workoutSoon: boolean,
  postWorkout: boolean,
): MacroFocus {
  if (intent === "digestion" || sleepSoon) {
    return "light_digesting";
  }
  if (workoutSoon || postWorkout) {
    return "carbs_protein";
  }
  if (intent === "energy") {
    return "balanced";
  }
  if (intent === "sleep") {
    return "protein_fats";
  }
  return "balanced";
}

function selectNextBlock(
  blocks: NonNullable<RawCoachContext["timing_blocks"]>,
  currentMinutes: number,
) {
  return blocks
    .filter((block) => !block.completed && block.time)
    .map((block) => ({
      block,
      diff: minutesUntil(currentMinutes, block.time) ?? 1440,
    }))
    .sort((a, b) => a.diff - b.diff)[0]?.block;
}

export function buildCoachContext(
  raw: RawCoachContext,
  intent: CoachIntent,
): CoachContext {
  const now = new Date();
  const localTime = now.toLocaleTimeString("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetCalories = raw.profile_settings?.target_calories ?? 4000;
  const todayTotalKcal = raw.today_total_kcal ?? 0;
  const kcalLeft = raw.kcal_left ?? Math.max(targetCalories - todayTotalKcal, 0);
  const nextBlock = selectNextBlock(raw.timing_blocks ?? [], currentMinutes);
  const gymTime = raw.schedule?.gym_time ?? null;
  const sleepTime = raw.schedule?.sleep_time ?? null;
  const workoutMinutes = minutesUntil(currentMinutes, gymTime);
  const sleepMinutes = minutesUntil(currentMinutes, sleepTime);
  const workoutSoon = workoutMinutes !== null && workoutMinutes <= 120;
  const postWorkout =
    workoutMinutes !== null && workoutMinutes > 20 * 60 && workoutMinutes < 23 * 60;
  const sleepSoon = sleepMinutes !== null && sleepMinutes <= 120;
  const schoolStart = timeToMinutes(raw.schedule?.school_start_time);
  const schoolEnd = timeToMinutes(raw.schedule?.school_end_time);
  const schoolNow =
    schoolStart !== null &&
    schoolEnd !== null &&
    currentMinutes >= schoolStart &&
    currentMinutes <= schoolEnd;
  const timeBlock = currentTimeBlock(now.getHours(), workoutSoon, postWorkout, schoolNow);
  const digestionPriority: RiskLevel =
    sleepSoon || workoutSoon || intent === "digestion" ? "high" : "medium";
  const riskOfEnergyCrash: RiskLevel =
    todayTotalKcal < 1000 && now.getHours() >= 12
      ? "high"
      : todayTotalKcal < 2000 && now.getHours() >= 16
        ? "medium"
        : "low";

  return {
    now: now.toISOString(),
    local_time: localTime,
    target_calories: targetCalories,
    today_total_kcal: todayTotalKcal,
    kcal_left: kcalLeft,
    latest_weight_kg: raw.latest_weight ?? null,
    weight_trend: normalizeTrend(raw.weight_trend),
    next_timing_block: nextBlock
      ? {
          time: String(nextBlock.time ?? "").slice(0, 5),
          label: nextBlock.label ?? "Meal",
          meal_type: nextBlock.meal_type ?? "meal",
          target_kcal: nextBlock.target_kcal ?? 600,
          reason: nextBlock.reason ?? "",
        }
      : null,
    gym_time: gymTime ? gymTime.slice(0, 5) : null,
    sleep_time: sleepTime ? sleepTime.slice(0, 5) : null,
    school_context: {
      is_school_day: schoolStart !== null || schoolEnd !== null,
      can_eat_at_school: raw.schedule?.can_eat_at_school ?? true,
    },
    energy_context: {
      current_time_block: timeBlock,
      risk_of_energy_crash: riskOfEnergyCrash,
      digestion_priority: digestionPriority,
      sleep_soon: sleepSoon,
      workout_soon: workoutSoon,
      recommended_meal_size: getRecommendedMealSize(
        kcalLeft,
        sleepSoon,
        workoutSoon,
        now.getHours(),
      ),
      recommended_macro_focus: getMacroFocus(
        intent,
        sleepSoon,
        workoutSoon,
        postWorkout,
      ),
    },
    top_fridge_items: (raw.fridge_items ?? [])
      .slice(0, 12)
      .map((item) => ({
        name: item.name ?? "product",
        quantity_text: item.quantity_text ?? null,
        kcal_per_100g: item.kcal_per_100g ?? null,
        protein_per_100g: item.protein_per_100g ?? null,
        acne_risk: item.acne_risk ?? "medium",
      })),
    recent_meals_today: (raw.today_meals ?? [])
      .slice(0, 8)
      .map((meal) => ({
        name: meal.name ?? "meal",
        total_kcal: meal.total_kcal ?? 0,
        logged_at: meal.logged_at ? meal.logged_at.slice(11, 16) : "",
        acne_risk: meal.acne_risk ?? null,
      })),
  };
}
