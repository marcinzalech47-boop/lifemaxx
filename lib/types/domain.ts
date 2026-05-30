import type { Database, AcneRisk } from "@/lib/supabase/types";

export type { AcneRisk };

export type Meal = Pick<
  Database["public"]["Tables"]["meals"]["Row"],
  | "id"
  | "name"
  | "total_kcal"
  | "protein_g"
  | "carbs_g"
  | "fat_g"
  | "photo_url"
  | "acne_risk"
  | "logged_at"
>;

export type FridgeItem = Omit<
  Database["public"]["Tables"]["fridge_items"]["Row"],
  "user_id"
>;

export type WeightLog = Pick<
  Database["public"]["Tables"]["weight_logs"]["Row"],
  "id" | "weight_kg" | "logged_at" | "created_at"
>;

export type DailySchedule = Omit<
  Database["public"]["Tables"]["daily_schedules"]["Row"],
  "user_id"
>;

export type MealTimingBlock = Omit<
  Database["public"]["Tables"]["meal_timing_blocks"]["Row"],
  "user_id" | "suggested_foods"
>;

export type CoachMessageRole = "user" | "assistant";

export type CoachMessage = {
  id: string;
  role: CoachMessageRole;
  content: string;
  created_at: string;
};

export type CoachMessageRow = Pick<
  Database["public"]["Tables"]["chat_messages"]["Row"],
  "id" | "role" | "content" | "created_at"
>;

export type MealContext =
  | "pre_workout"
  | "post_workout"
  | "breakfast"
  | "school_snack"
  | "lunch"
  | "evening";

export type MealSuggestion = {
  name: string;
  target_context: MealContext;
  calories_estimate: number;
  protein_estimate_g: number;
  carbs_estimate_g: number;
  fat_estimate_g: number;
  prep_minutes: number;
  ingredients_used: string[];
  missing_optional_ingredients: string[];
  acne_risk: AcneRisk;
  why_good_for_goal: string;
  timing_reason: string;
  instructions: string[];
};

export type MealPhotoAnalysis = {
  detected_foods: Array<{
    name: string;
    estimated_amount: string;
    kcal_min: number;
    kcal_max: number;
  }>;
  total_kcal_min: number;
  total_kcal_max: number;
  most_likely_kcal: number;
  protein_estimate_g: number;
  carbs_estimate_g: number;
  fat_estimate_g: number;
  confidence: "low" | "medium" | "high";
  notes: string;
  acne_risk: AcneRisk;
};

export type CoachSuggestedAction = {
  label: string;
  type: "suggest_meal" | "add_meal" | "update_schedule" | "none";
  payload: Record<string, unknown>;
};

export type CoachReply = {
  mode: "ai" | "mock";
  model: string;
  reply: string;
  suggested_actions: CoachSuggestedAction[];
  coach_intent: string;
  used_context: {
    today_total_kcal: number;
    kcal_left: number;
    next_timing_label: string | null;
    energy_focus: string | null;
  };
};
