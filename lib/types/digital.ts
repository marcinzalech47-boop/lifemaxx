export type DigitalTrigger =
  | "boredom"
  | "stress"
  | "tired"
  | "procrastination"
  | "habit"
  | "before_sleep"
  | "after_school"
  | "after_training"
  | "after_eating"
  | "low_energy"
  | "other";

export type DigitalAppName = "tiktok" | "instagram" | "youtube" | "browser" | "other";

export type DigitalQuestCategory =
  | "no_night_scroll"
  | "no_morning_scroll"
  | "replacement"
  | "under_limit"
  | "money_before_scroll"
  | "meal_before_scroll"
  | "custom";

export type DigitalQuestStatus = "todo" | "done" | "skipped";

export type DigitalLog = {
  id: string;
  log_date: string;
  total_screen_time_minutes: number | null;
  social_scroll_minutes: number | null;
  tiktok_minutes: number | null;
  instagram_minutes: number | null;
  youtube_minutes: number | null;
  other_scroll_minutes: number | null;
  night_scroll: boolean;
  morning_scroll: boolean;
  urge_rating: number | null;
  mood_before: string | null;
  main_trigger: DigitalTrigger | null;
  replacement_action: string | null;
  recovered_minutes: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type DigitalScrollSession = {
  id: string;
  started_at: string;
  duration_minutes: number | null;
  app_name: DigitalAppName | null;
  trigger: DigitalTrigger | null;
  urge_rating: number | null;
  was_replaced: boolean;
  replacement_action: string | null;
  notes: string | null;
  created_at: string;
};

export type DigitalReplacementAction = {
  id: string;
  title: string;
  category: "mass" | "training" | "money" | "sleep" | "energy" | "life" | "custom";
  estimated_minutes: number | null;
  difficulty: number | null;
  is_default: boolean;
  created_at: string;
};

export type DigitalDailyQuest = {
  id: string;
  quest_date: string;
  title: string;
  category: DigitalQuestCategory;
  status: DigitalQuestStatus;
  created_at: string;
  updated_at: string;
};

export type DigitalSettings = {
  social_scroll_limit_minutes: number;
  night_scroll_cutoff_time: string;
  morning_scroll_cutoff_time: string;
};

export const DIGITAL_LOGS_STORAGE_KEY = "masscoach:digital-logs";
export const DIGITAL_SESSIONS_STORAGE_KEY = "masscoach:digital-scroll-sessions";
export const DIGITAL_ACTIONS_STORAGE_KEY = "masscoach:digital-replacement-actions";
export const DIGITAL_QUESTS_STORAGE_KEY = "masscoach:digital-daily-quests";
export const DIGITAL_SETTINGS_STORAGE_KEY = "masscoach:digital-settings";
export const DIGITAL_QUESTION_STORAGE_KEY = "masscoach:digital-chatgpt-question";

export const DEFAULT_DIGITAL_SETTINGS: DigitalSettings = {
  social_scroll_limit_minutes: 120,
  night_scroll_cutoff_time: "22:00",
  morning_scroll_cutoff_time: "09:00",
};

export const triggerLabels: Record<DigitalTrigger, string> = {
  boredom: "nuda",
  stress: "stres",
  tired: "zmeczenie",
  procrastination: "prokrastynacja",
  habit: "nawyk",
  before_sleep: "przed snem",
  after_school: "po szkole",
  after_training: "po treningu",
  after_eating: "po jedzeniu",
  low_energy: "niska energia",
  other: "inne",
};
