export type TrainingExercise = {
  id: string;
  name: string;
  target_sets: number;
  rep_min: number;
  rep_max: number;
  target_rir_min: number;
  target_rir_max: number;
  load_increment_kg: number;
  rest_seconds: number;
  notes: string;
  exercise_order: number;
};

export type TrainingDay = {
  id: string;
  name: string;
  day_order: number;
  exercises: TrainingExercise[];
};

export type TrainingPlan = {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  days: TrainingDay[];
};

export type WorkoutSession = {
  id: string;
  plan_id: string | null;
  training_day_id: string | null;
  name: string;
  started_at: string;
  completed_at: string;
  notes: string;
  created_at: string;
};

export type WorkoutSet = {
  id: string;
  session_id: string;
  exercise_id: string | null;
  exercise_name: string;
  set_order: number;
  weight_kg: number | null;
  reps: number | null;
  rir: number | null;
  notes: string;
  created_at: string;
};

export type ReadinessContext = {
  sleep_hours?: number | null;
  energy_rating?: number | null;
  kcal_today?: number | null;
  target_calories?: number | null;
  workout_quality_declining?: boolean;
};

export type ProgressionStatus =
  | "progressing"
  | "stalled"
  | "too_easy"
  | "too_hard"
  | "maintain"
  | "deload_recommended";

export type TrainingSuggestionType =
  | "increase_weight"
  | "keep_weight"
  | "decrease_weight"
  | "deload"
  | "add_set"
  | "remove_set"
  | "none";

export type ProgressionSet = {
  session_id: string;
  completed_at: string;
  set_order: number;
  weight_kg: number | null;
  reps: number | null;
  rir: number | null;
};

export type ProgressionAnalysis = {
  status: ProgressionStatus;
  suggestion_type: TrainingSuggestionType;
  suggestion_text: string;
  reason: string;
  proposed_changes: Record<string, unknown>;
};

export type TrainingSuggestion = ProgressionAnalysis & {
  id: string;
  exercise_id: string;
  exercise_name: string;
  session_id: string;
  status_state: "pending" | "applied" | "ignored";
  created_at: string;
};
