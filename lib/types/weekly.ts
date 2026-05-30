export type LifeGoalType = "bodyweight" | "strength" | "money" | "habit" | "custom";
export type LifeGoalStatus = "active" | "completed" | "paused";
export type WeeklyReviewGoalStatus = "todo" | "done" | "skipped";

export type LifeGoal = {
  id: string;
  user_id?: string | null;
  goal_type: LifeGoalType;
  title: string;
  target_value: number;
  current_value?: number | null;
  unit: "kg" | "reps" | "PLN" | "days" | "kcal" | "custom";
  deadline?: string | null;
  status: LifeGoalStatus;
  created_at: string;
  updated_at: string;
};

export type WeeklyReviewGoal = {
  id: string;
  user_id?: string | null;
  week_start: string;
  title: string;
  category: "nutrition" | "training" | "money" | "sleep" | "bodyweight" | "custom";
  target_value?: number | null;
  status: WeeklyReviewGoalStatus;
  created_at: string;
};

export const LIFE_GOALS_STORAGE_KEY = "masscoach:life-goals";
export const WEEKLY_REVIEW_GOALS_STORAGE_KEY = "masscoach:weekly-review-goals";
export const WEEKLY_REVIEW_QUESTION_STORAGE_KEY = "masscoach:weekly-review-question";
