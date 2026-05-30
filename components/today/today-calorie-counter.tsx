"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SkeletonCard } from "@/components/ui/skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { buildChatGptContext } from "@/lib/chatgpt-context/build-chatgpt-context";
import { calculateDigitalLockInScore } from "@/lib/digital/digital-lock-in-score";
import { buildDigitalStreaks } from "@/lib/digital/digital-streaks";
import { buildMoneyContext } from "@/lib/money/build-money-context";
import { getNextMoneyAction } from "@/lib/money/get-next-money-action";
import { calculateMoneyLockInScore } from "@/lib/money/money-lock-in-score";
import { buildSleepEnergyContext } from "@/lib/sleep-energy/build-sleep-energy-context";
import {
  buildFullDayContext,
} from "@/lib/today/build-full-day-context";
import {
  buildDailyAlerts as buildStructuredDailyAlerts,
} from "@/lib/today/build-daily-alerts";
import { getNextBestAction } from "@/lib/today/get-next-best-action";
import { calculateReadinessScore } from "@/lib/training/readiness-score";
import {
  buildTrainingChatGptContext,
  summarizeWorkoutSession,
} from "@/lib/training/build-training-chatgpt-context";
import { getWeekRange } from "@/lib/weekly/get-week-range";
import { calculateWeeklyScore } from "@/lib/weekly/weekly-score";
import type {
  DigitalDailyQuest,
  DigitalLog,
  DigitalScrollSession,
  DigitalSettings,
} from "@/lib/types/digital";
import {
  DEFAULT_DIGITAL_SETTINGS,
  DIGITAL_LOGS_STORAGE_KEY,
  DIGITAL_QUESTS_STORAGE_KEY,
  DIGITAL_SESSIONS_STORAGE_KEY,
  DIGITAL_SETTINGS_STORAGE_KEY,
} from "@/lib/types/digital";
import type {
  DailySchedule,
  FridgeItem,
  Meal,
  MealContext,
  MealPhotoAnalysis,
  MealSuggestion,
  MealTimingBlock as TimingBlock,
  WeightLog,
} from "@/lib/types/domain";
import type { MoneyAction, MoneyExpense, MoneyGoal, MoneyIncome } from "@/lib/types/money";
import {
  MONEY_ACTIONS_STORAGE_KEY,
  MONEY_EXPENSES_STORAGE_KEY,
  MONEY_GOALS_STORAGE_KEY,
  MONEY_INCOMES_STORAGE_KEY,
  MONEY_QUESTION_STORAGE_KEY,
} from "@/lib/types/money";
import type { SleepEnergyLog } from "@/lib/types/sleep-energy";
import type {
  TrainingDay,
  TrainingPlan,
  TrainingSuggestion,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types/training";

const DAILY_TARGET = 4000;
const LOCAL_STORAGE_KEY = "masscoach:today-meals";
const WEIGHT_STORAGE_KEY = "masscoach:weight-logs";
const FRIDGE_STORAGE_KEY = "masscoach:fridge-items";
const BLOCKS_STORAGE_KEY = "masscoach:meal-timing-blocks";
const SCHEDULE_STORAGE_KEY = "masscoach:daily-schedule";
const SLEEP_ENERGY_STORAGE_KEY = "masscoach:sleep-energy-logs";
const TRAINING_STORAGE_KEY = "masscoach:training-plans";
const WORKOUT_SESSIONS_STORAGE_KEY = "masscoach:workout-sessions";
const WORKOUT_SETS_STORAGE_KEY = "masscoach:workout-sets";
const TRAINING_SUGGESTIONS_STORAGE_KEY = "masscoach:training-suggestions";
const CHAT_STORAGE_KEY = "masscoach:coach-messages";
const FULL_DAY_QUESTION_STORAGE_KEY = "masscoach:full-day-chatgpt-question";
const MEAL_PHOTOS_BUCKET = "meal-photos";
const MAX_PREP_MINUTES = 15;

type WeightTrend = "up" | "down" | "stable" | "unknown";

type FormState = {
  name: string;
  total_kcal: string;
  protein_g: string;
  carbs_g: string;
  fat_g: string;
};

type PhotoDraft = {
  analysis: MealPhotoAnalysis;
  form: FormState;
  photo_url: string | null;
  preview_url: string;
  storage_saved: boolean;
};

const emptyForm: FormState = {
  name: "",
  total_kcal: "",
  protein_g: "",
  carbs_g: "",
  fat_g: "",
};

function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function OverviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 truncate font-semibold">{value}</p>
    </div>
  );
}

function ActionLink({ children, href }: { children: React.ReactNode; href: string }) {
  return (
    <Link
      className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/10 bg-muted px-3 text-center text-sm font-semibold text-white transition hover:bg-slate-700"
      href={href}
    >
      {children}
    </Link>
  );
}

function toOptionalNumber(value: string) {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return { start, end };
}

function loadLocalMeals() {
  try {
    const rawMeals = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!rawMeals) {
      return [];
    }

    const today = new Date().toISOString().slice(0, 10);
    return (JSON.parse(rawMeals) as Meal[]).filter(
      (meal) => meal.logged_at.slice(0, 10) === today,
    );
  } catch {
    return [];
  }
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocalMeals(meals: Meal[]) {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(meals));
}

function getLastLocalCoachUserMessage() {
  const messages = loadLocal(CHAT_STORAGE_KEY, [] as Array<{ role: string; content: string }>);
  return (
    [...messages]
      .reverse()
      .find((item) => item.role === "user" && item.content.trim())?.content.trim() ?? ""
  );
}

function sortBlocks(blocks: TimingBlock[]) {
  return [...blocks].sort((a, b) => a.time.slice(0, 5).localeCompare(b.time.slice(0, 5)));
}

function saveLocalBlocks(blocks: TimingBlock[]) {
  window.localStorage.setItem(BLOCKS_STORAGE_KEY, JSON.stringify(sortBlocks(blocks)));
}

function sortWeights(logs: WeightLog[]) {
  return [...logs].sort((a, b) => b.logged_at.localeCompare(a.logged_at));
}

function getWeightStats(logs: WeightLog[]) {
  const sorted = sortWeights(logs);
  const latest = sorted[0] ?? null;
  const previous = sorted[1] ?? null;

  if (!latest || !previous) {
    return {
      latestWeight: latest?.weight_kg ?? null,
      weightTrend: "unknown" as WeightTrend,
    };
  }

  const delta = latest.weight_kg - previous.weight_kg;
  const weightTrend: WeightTrend =
    delta > 0.15 ? "up" : delta < -0.1 ? "down" : "stable";

  return {
    latestWeight: latest.weight_kg,
    weightTrend,
  };
}

function getDaysSinceWeightLog(logs: WeightLog[]) {
  const latest = sortWeights(logs)[0];
  if (!latest) {
    return null;
  }

  const loggedAt = new Date(`${latest.logged_at}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - loggedAt) / 86_400_000));
}

function getWeeklyWeightAverage(logs: WeightLog[]) {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setHours(0, 0, 0, 0);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const recent = logs.filter(
    (log) => new Date(`${log.logged_at}T00:00:00`).getTime() >= sevenDaysAgo.getTime(),
  );

  if (recent.length < 2) {
    return null;
  }

  return recent.reduce((sum, log) => sum + log.weight_kg, 0) / recent.length;
}

function getSevenDayCaloriesAverage(meals: Meal[]) {
  const byDay = new Map<string, number>();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setHours(0, 0, 0, 0);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  meals.forEach((meal) => {
    const day = meal.logged_at.slice(0, 10);
    const dayTime = new Date(`${day}T00:00:00`).getTime();
    if (dayTime >= sevenDaysAgo.getTime()) {
      byDay.set(day, (byDay.get(day) ?? 0) + meal.total_kcal);
    }
  });

  if (byDay.size < 2) {
    return null;
  }

  return Array.from(byDay.values()).reduce((sum, kcal) => sum + kcal, 0) / byDay.size;
}

function sortTrainingPlans(plans: TrainingPlan[]) {
  return plans.map((plan) => ({
    ...plan,
    days: [...plan.days]
      .sort((a, b) => a.day_order - b.day_order)
      .map((day) => ({
        ...day,
        exercises: [...day.exercises].sort(
          (a, b) => a.exercise_order - b.exercise_order,
        ),
      })),
  }));
}

function getActiveTrainingPlan(plans: TrainingPlan[]) {
  return plans.find((plan) => plan.is_active) ?? plans[0] ?? null;
}

function getTrainingToday(plan: TrainingPlan | null) {
  return plan?.days[0] ?? null;
}

function sortSleepLogs(logs: SleepEnergyLog[]) {
  return [...logs].sort((a, b) => b.logged_at.localeCompare(a.logged_at));
}

function getSleepEnergyRating(log: SleepEnergyLog | null) {
  return log?.workout_energy_rating ?? log?.morning_energy_rating ?? null;
}

function formatTimingBlock(block: TimingBlock | null | undefined) {
  if (!block) {
    return "nie ustawiono";
  }

  return `${formatTime(block.time)} ${block.label} (${block.target_kcal} kcal)`;
}

function formatTrainingDay(day: TrainingDay | null) {
  return day ? day.name : "brak treningu / nie ustawiono";
}

function getLastSessionSets(lastSession: WorkoutSession | undefined, sets: WorkoutSet[]) {
  if (!lastSession) {
    return [];
  }

  return sets
    .filter((set) => set.session_id === lastSession.id)
    .sort((a, b) => a.set_order - b.set_order);
}

function summarizeTrainingSuggestion(suggestions: TrainingSuggestion[]) {
  const pending = suggestions.find((suggestion) => suggestion.status_state === "pending");
  return pending ? `${pending.exercise_name}: ${pending.suggestion_text}` : "Brak pending changes";
}

function getProgressCardMessage(
  weightTrendValue: WeightTrend,
  caloriesAverage: number | null,
  trainingStalled: boolean,
) {
  if (weightTrendValue === "unknown") {
    return "Za mało danych — loguj wagę częściej";
  }

  if (weightTrendValue === "stable" && caloriesAverage !== null && caloriesAverage < DAILY_TARGET) {
    return "Masa stoi — najpierw dobijaj kalorie regularniej.";
  }

  if (weightTrendValue === "stable") {
    return "Masa stoi — sprawdź, czy trafiasz kcal";
  }

  if (weightTrendValue === "up" && trainingStalled) {
    return "Masa rośnie, ale trening stoi — sprawdź sen i progresję.";
  }

  if (weightTrendValue === "up") {
    return "Masa idzie w dobrą stronę";
  }

  return "Masa spada — sprawdź, czy trafiasz kcal";
}

function moneyAmount(value: number) {
  return `${value.toFixed(0)} zł`;
}

function startOfMoneyWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return date;
}

function getActiveMoneyGoal(goals: MoneyGoal[]) {
  return goals.find((goal) => goal.status === "active") ?? goals[0] ?? null;
}

function getMoneyProgress(goal: MoneyGoal | null) {
  if (!goal || goal.target_amount <= 0) {
    return 0;
  }

  return Math.min(100, (goal.current_amount / goal.target_amount) * 100);
}

function getMoneyStats(
  incomes: MoneyIncome[],
  actions: MoneyAction[],
  expenses: MoneyExpense[],
) {
  const todayDate = new Date().toISOString().slice(0, 10);
  const weekStart = startOfMoneyWeek().getTime();
  const incomeThisWeek = incomes
    .filter((income) => new Date(income.earned_at).getTime() >= weekStart)
    .reduce((sum, income) => sum + income.amount, 0);
  const incomeThisMonth = incomes
    .filter((income) => {
      const earned = new Date(income.earned_at);
      const now = new Date();
      return earned.getFullYear() === now.getFullYear() && earned.getMonth() === now.getMonth();
    })
    .reduce((sum, income) => sum + income.amount, 0);
  const incomeToday = incomes
    .filter((income) => income.earned_at.slice(0, 10) === todayDate)
    .reduce((sum, income) => sum + income.amount, 0);
  const actionsToday = actions.filter(
    (action) => action.done_at.slice(0, 10) === todayDate,
  ).length;
  const actionsThisWeek = actions.filter(
    (action) => new Date(action.done_at).getTime() >= weekStart,
  ).length;
  const plannedPipelineValue = actions
    .filter((action) => action.status === "planned")
    .reduce((sum, action) => sum + (action.expected_value ?? 0), 0);
  const doneUnpaidValue = actions
    .filter((action) => action.status === "done")
    .reduce((sum, action) => sum + (action.expected_value ?? action.actual_value ?? 0), 0);
  const paidValueThisWeek = actions
    .filter(
      (action) => action.status === "paid" && new Date(action.done_at).getTime() >= weekStart,
    )
    .reduce((sum, action) => sum + (action.actual_value ?? action.expected_value ?? 0), 0);
  const impulseSpendingThisWeek = expenses
    .filter((expense) => expense.is_impulse && new Date(expense.spent_at).getTime() >= weekStart)
    .reduce((sum, expense) => sum + expense.amount, 0);
  const spentToday = expenses
    .filter((expense) => expense.spent_at.slice(0, 10) === todayDate)
    .reduce((sum, expense) => sum + expense.amount, 0);
  const spentThisWeek = expenses
    .filter((expense) => new Date(expense.spent_at).getTime() >= weekStart)
    .reduce((sum, expense) => sum + expense.amount, 0);
  const latestAction = [...actions].sort((a, b) => b.done_at.localeCompare(a.done_at))[0];
  const daysSinceLastAction = latestAction
    ? Math.floor(
        (new Date(`${todayDate}T00:00:00`).getTime() -
          new Date(`${latestAction.done_at.slice(0, 10)}T00:00:00`).getTime()) /
          86_400_000,
      )
    : null;

  return {
    actionsThisWeek,
    actionsToday,
    daysSinceLastAction,
    doneUnpaidValue,
    incomeThisMonth,
    incomeThisWeek,
    incomeToday,
    impulseSpendingThisWeek,
    paidValueThisWeek,
    plannedPipelineValue,
    spentThisWeek,
    spentToday,
  };
}

function isInRange(iso: string, start: Date, end: Date) {
  const time = new Date(iso).getTime();
  return time >= start.getTime() && time <= end.getTime();
}

function average(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function currentWeekStartTime() {
  return startOfMoneyWeek().getTime();
}

function getDigitalQuestTitle(
  logs: DigitalLog[],
  quests: DigitalDailyQuest[],
  settings: DigitalSettings,
) {
  const todayDate = todayKey();
  const savedQuest = quests.find((quest) => quest.quest_date === todayDate);
  if (savedQuest) {
    return savedQuest.title;
  }

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayLog = logs.find((log) => log.log_date === yesterday.toISOString().slice(0, 10));
  const todayLog = logs.find((log) => log.log_date === todayDate);

  if (yesterdayLog?.night_scroll) return "No night scroll today";
  if (todayLog?.morning_scroll) return "No morning scroll tomorrow";
  if ((todayLog?.social_scroll_minutes ?? 0) > 180) {
    return `Keep social under ${settings.social_scroll_limit_minutes} min`;
  }
  if ((todayLog?.social_scroll_minutes ?? 0) > 90) {
    return "Do 1 money action before social";
  }

  return "Replace one scroll urge";
}

function getDigitalQuestCategory(title: string): DigitalDailyQuest["category"] {
  if (title.includes("night")) return "no_night_scroll";
  if (title.includes("morning")) return "no_morning_scroll";
  if (title.includes("money")) return "money_before_scroll";
  if (title.includes("under") || title.includes("social")) return "under_limit";
  return "replacement";
}

function getDigitalMainTrigger(logs: DigitalLog[]) {
  const counts = new Map<string, number>();
  logs.forEach((log) => {
    if (log.main_trigger) {
      counts.set(log.main_trigger, (counts.get(log.main_trigger) ?? 0) + 1);
    }
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "brak danych";
}

function getBenchMiniGoal(sets: WorkoutSet[]) {
  const best = [...sets]
    .filter(
      (set) =>
        (set.exercise_name ?? "").toLowerCase().includes("bench") && set.weight_kg && set.reps,
    )
    .sort((a, b) => (b.weight_kg ?? 0) * 100 + (b.reps ?? 0) - ((a.weight_kg ?? 0) * 100 + (a.reps ?? 0)))[0];

  if (!best?.weight_kg || !best.reps) {
    return "log bench set";
  }

  if (best.weight_kg >= 65 && best.reps >= 4) {
    return `${best.weight_kg} kg 5/5/5`;
  }

  return `${best.weight_kg} kg x ${Math.min(best.reps + 1, 5)}`;
}

function trendLabel(trend: WeightTrend) {
  if (trend === "up") {
    return "rośnie";
  }

  if (trend === "down") {
    return "spada";
  }

  if (trend === "stable") {
    return "stabilnie";
  }

  return "brak danych";
}

function timeToMinutes(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [hours = "0", minutes = "0"] = value.slice(0, 5).split(":");
  return Number(hours) * 60 + Number(minutes);
}

function minutesNow() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function formatDigitalMinutes(value: number | null | undefined) {
  if (value === null || value === undefined) {
    return "brak danych";
  }

  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours > 0 ? `${hours}h ${minutes}min` : `${minutes} min`;
}

function formatTime(value: string | null | undefined) {
  return value ? value.slice(0, 5) : "not set";
}

function findNextTimingBlock(blocks: TimingBlock[]) {
  const currentMinutes = minutesNow();

  return sortBlocks(blocks)
    .filter((block) => !block.completed)
    .map((block) => {
      const blockMinutes = timeToMinutes(block.time) ?? 0;
      const diff = ((blockMinutes - currentMinutes) % 1440 + 1440) % 1440;
      return { block, diff };
    })
    .sort((a, b) => a.diff - b.diff)[0]?.block;
}

function getGymStatus(schedule: DailySchedule | null) {
  const gymMinutes = timeToMinutes(schedule?.gym_time);
  if (gymMinutes === null) {
    return { gymSoon: false, afterGym: false };
  }

  const currentMinutes = minutesNow();
  const minutesUntilGym = gymMinutes - currentMinutes;

  return {
    gymSoon: minutesUntilGym >= 0 && minutesUntilGym < 60,
    afterGym: currentMinutes > gymMinutes,
  };
}

function getProgressMessage(totalKcal: number, leftKcal: number) {
  const currentHour = new Date().getHours();

  if (currentHour >= 20 && leftKcal > 1000) {
    return "Zostało dużo kcal, zaplanuj większy posiłek";
  }

  if (currentHour >= 15 && totalKcal < 2000) {
    return "Musisz przyspieszyć z kaloriami";
  }

  return "Jesteś na dobrej drodze";
}

function buildLegacyDailyAlerts(
  totalKcal: number,
  leftKcal: number,
  schedule: DailySchedule | null,
  latestSleep: SleepEnergyLog | null,
) {
  const currentHour = new Date().getHours();
  const { gymSoon, afterGym } = getGymStatus(schedule);
  const alerts: string[] = [];

  if (currentHour >= 15 && totalKcal < 2000) {
    alerts.push("Po 15:00 masz mniej niż 2000 kcal. Daj teraz konkretny posiłek.");
  }

  if (currentHour >= 20 && leftKcal > 1000) {
    alerts.push("Po 20:00 zostało ponad 1000 kcal. Wybierz łatwe dobicie kalorii.");
  }

  if (
    currentHour >= 20 &&
    leftKcal > 1000 &&
    latestSleep &&
    (latestSleep.sleep_hours < 6 || latestSleep.sleep_quality_rating <= 2)
  ) {
    alerts.push(
      "Sen byl slaby i zostalo duzo kcal na noc. Dobij lzej, bez ogromnego ciezkiego posilku.",
    );
  }

  if (gymSoon) {
    alerts.push("Do siłowni mniej niż 60 min. Postaw na lekkie węgle.");
  }

  if (afterGym) {
    alerts.push("Jesteś po czasie siłowni. Celuj w większy posiłek z węglami i białkiem.");
  }

  return alerts;
}

function toMealContext(mealType: string): MealContext {
  const allowed: MealContext[] = [
    "pre_workout",
    "post_workout",
    "breakfast",
    "school_snack",
    "lunch",
    "evening",
  ];

  if (allowed.includes(mealType as MealContext)) {
    return mealType as MealContext;
  }

  return mealType === "dinner" ? "evening" : "lunch";
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function safeFileName(file: File) {
  const cleanName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
  return `${crypto.randomUUID()}-${cleanName}`;
}

function analysisToForm(analysis: MealPhotoAnalysis): FormState {
  const firstFood = analysis.detected_foods[0]?.name ?? "Meal from photo";

  return {
    name: firstFood,
    total_kcal: String(Math.round(analysis.most_likely_kcal)),
    protein_g: String(Math.round(analysis.protein_estimate_g)),
    carbs_g: String(Math.round(analysis.carbs_estimate_g)),
    fat_g: String(Math.round(analysis.fat_estimate_g)),
  };
}

export function TodayCalorieCounter() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [allLocalMeals, setAllLocalMeals] = useState<Meal[]>([]);
  const [timingBlocks, setTimingBlocks] = useState<TimingBlock[]>([]);
  const [schedule, setSchedule] = useState<DailySchedule | null>(null);
  const [fridgeItems, setFridgeItems] = useState<FridgeItem[]>([]);
  const [latestSleepEnergy, setLatestSleepEnergy] = useState<SleepEnergyLog | null>(null);
  const [sleepEnergyLogs, setSleepEnergyLogs] = useState<SleepEnergyLog[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [trainingPlans, setTrainingPlans] = useState<TrainingPlan[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [workoutSets, setWorkoutSets] = useState<WorkoutSet[]>([]);
  const [trainingSuggestions, setTrainingSuggestions] = useState<TrainingSuggestion[]>([]);
  const [moneyGoals, setMoneyGoals] = useState<MoneyGoal[]>([]);
  const [moneyIncomes, setMoneyIncomes] = useState<MoneyIncome[]>([]);
  const [moneyActions, setMoneyActions] = useState<MoneyAction[]>([]);
  const [moneyExpenses, setMoneyExpenses] = useState<MoneyExpense[]>([]);
  const [moneyQuestion, setMoneyQuestion] = useState("");
  const [digitalLogs, setDigitalLogs] = useState<DigitalLog[]>([]);
  const [digitalSessions, setDigitalSessions] = useState<DigitalScrollSession[]>([]);
  const [digitalQuests, setDigitalQuests] = useState<DigitalDailyQuest[]>([]);
  const [digitalSettings, setDigitalSettings] = useState<DigitalSettings>(
    DEFAULT_DIGITAL_SETTINGS,
  );
  const [latestWeight, setLatestWeight] = useState<number | null>(null);
  const [weightTrend, setWeightTrend] = useState<WeightTrend>("unknown");
  const [fullDayQuestion, setFullDayQuestion] = useState("");
  const [suggestions, setSuggestions] = useState<MealSuggestion[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isPhotoFormOpen, setIsPhotoFormOpen] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [isSuggestingMeal, setIsSuggestingMeal] = useState(false);
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "mock">(
    "loading",
  );
  const [message, setMessage] = useState("");

  const totalKcal = useMemo(
    () => meals.reduce((sum, meal) => sum + meal.total_kcal, 0),
    [meals],
  );
  const leftKcal = Math.max(DAILY_TARGET - totalKcal, 0);
  const progress = Math.round((totalKcal / DAILY_TARGET) * 100);
  const nextTimingBlock = useMemo(
    () => findNextTimingBlock(timingBlocks),
    [timingBlocks],
  );
  const dailyAlerts = useMemo(
    () => buildLegacyDailyAlerts(totalKcal, leftKcal, schedule, latestSleepEnergy),
    [latestSleepEnergy, leftKcal, schedule, totalKcal],
  );
  const progressMessage = useMemo(
    () => getProgressMessage(totalKcal, leftKcal),
    [leftKcal, totalKcal],
  );
  const activeTrainingPlan = useMemo(
    () => getActiveTrainingPlan(trainingPlans),
    [trainingPlans],
  );
  const trainingToday = useMemo(
    () => getTrainingToday(activeTrainingPlan),
    [activeTrainingPlan],
  );
  const lastWorkoutSession = useMemo(
    () =>
      workoutSessions
        .slice()
        .sort(
          (a, b) =>
            new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime(),
        )[0],
    [workoutSessions],
  );
  const lastWorkoutSets = useMemo(
    () => getLastSessionSets(lastWorkoutSession, workoutSets),
    [lastWorkoutSession, workoutSets],
  );
  const caloriesAverage = useMemo(
    () => getSevenDayCaloriesAverage(allLocalMeals.length > 0 ? allLocalMeals : meals),
    [allLocalMeals, meals],
  );
  const weeklyWeightAverage = useMemo(
    () => getWeeklyWeightAverage(weightLogs),
    [weightLogs],
  );
  const daysSinceWeightLog = useMemo(
    () => getDaysSinceWeightLog(weightLogs),
    [weightLogs],
  );
  const sleepEnergyRating = getSleepEnergyRating(latestSleepEnergy);
  const trainingStalled = trainingSuggestions.some(
    (suggestion) =>
      suggestion.status_state === "pending" && suggestion.status === "stalled",
  );
  const gymMinutes = timeToMinutes(schedule?.gym_time);
  const nowMinutes = minutesNow();
  const workoutSoon =
    gymMinutes !== null && gymMinutes - nowMinutes >= 60 && gymMinutes - nowMinutes <= 120;
  const readiness = calculateReadinessScore({
    energy_rating: sleepEnergyRating,
    kcal_today: totalKcal,
    last_workout_notes: lastWorkoutSession?.notes ?? "",
    latest_weight: latestWeight,
    sleep_hours: latestSleepEnergy?.sleep_hours ?? null,
    target_calories: DAILY_TARGET,
    training_stalled: trainingStalled,
    weight_trend: weightTrend,
    workout_soon: workoutSoon,
  });
  const structuredAlerts = useMemo(
    () =>
      buildStructuredDailyAlerts({
        current_time: new Date(),
        days_since_weight_log: daysSinceWeightLog,
        energy_rating: sleepEnergyRating,
        gym_time: schedule?.gym_time,
        kcal_left: leftKcal,
        sleep_hours: latestSleepEnergy?.sleep_hours ?? null,
        target_calories: DAILY_TARGET,
        today_total_kcal: totalKcal,
        training_stalled: trainingStalled,
      }),
    [
      daysSinceWeightLog,
      latestSleepEnergy,
      leftKcal,
      schedule,
      sleepEnergyRating,
      totalKcal,
      trainingStalled,
    ],
  );
  const nextBestAction = useMemo(
    () =>
      getNextBestAction({
        current_time: new Date(),
        days_since_weight_log: daysSinceWeightLog,
        gym_time: schedule?.gym_time,
        kcal_left: leftKcal,
        latest_weight: latestWeight,
        meals_today_count: meals.length,
        next_timing_block: nextTimingBlock,
        readiness,
        sleep_energy: {
          energy_rating: sleepEnergyRating,
          sleep_hours: latestSleepEnergy?.sleep_hours ?? null,
        },
        sleep_time: schedule?.sleep_time,
        target_calories: DAILY_TARGET,
        today_total_kcal: totalKcal,
        training_today: trainingToday?.name ?? null,
        weight_trend: weightTrend,
      }),
    [
      daysSinceWeightLog,
      latestSleepEnergy,
      leftKcal,
      latestWeight,
      meals.length,
      nextTimingBlock,
      readiness,
      schedule,
      sleepEnergyRating,
      totalKcal,
      trainingToday,
      weightTrend,
    ],
  );
  const progressCardMessage = useMemo(
    () => getProgressCardMessage(weightTrend, caloriesAverage, trainingStalled),
    [caloriesAverage, trainingStalled, weightTrend],
  );
  const activeMoneyGoal = useMemo(() => getActiveMoneyGoal(moneyGoals), [moneyGoals]);
  const moneyProgress = getMoneyProgress(activeMoneyGoal);
  const moneyStats = useMemo(
    () => getMoneyStats(moneyIncomes, moneyActions, moneyExpenses),
    [moneyActions, moneyExpenses, moneyIncomes],
  );
  const moneyLockInScore = useMemo(
    () =>
      calculateMoneyLockInScore({
        actions_this_week: moneyStats.actionsThisWeek,
        actions_today: moneyStats.actionsToday,
        days_since_last_action: moneyStats.daysSinceLastAction,
        done_actions: moneyActions.filter((action) => action.status === "done").length,
        goal_progress_percent: moneyProgress,
        goal_progress_stale_days: null,
        impulse_expenses_this_week: moneyStats.impulseSpendingThisWeek,
        income_this_month: moneyStats.incomeThisMonth,
        income_this_week: moneyStats.incomeThisWeek,
        income_today: moneyStats.incomeToday,
        milestone_hit_this_week: moneyProgress >= 5,
        pipeline_value: moneyStats.plannedPipelineValue + moneyStats.doneUnpaidValue,
        planned_actions: moneyActions.filter((action) => action.status === "planned").length,
      }),
    [moneyActions, moneyProgress, moneyStats],
  );
  const nextMoneyAction = useMemo(
    () =>
      getNextMoneyAction({
        active_goal: activeMoneyGoal,
        actions: moneyActions,
        expenses: moneyExpenses,
        incomes: moneyIncomes,
      }),
    [activeMoneyGoal, moneyActions, moneyExpenses, moneyIncomes],
  );
  const digitalTodayLog = useMemo(
    () => digitalLogs.find((log) => log.log_date === todayKey()) ?? null,
    [digitalLogs],
  );
  const digitalWeekLogs = useMemo(
    () =>
      digitalLogs.filter(
        (log) => new Date(`${log.log_date}T12:00:00`).getTime() >= currentWeekStartTime(),
      ),
    [digitalLogs],
  );
  const digitalWeekSessions = useMemo(
    () =>
      digitalSessions.filter(
        (session) => new Date(session.started_at).getTime() >= currentWeekStartTime(),
      ),
    [digitalSessions],
  );
  const digitalTodaySessions = useMemo(
    () => digitalSessions.filter((session) => session.started_at.slice(0, 10) === todayKey()),
    [digitalSessions],
  );
  const digitalRecoveredWeek =
    digitalWeekLogs.reduce((sum, log) => sum + (log.recovered_minutes ?? 0), 0) +
    digitalWeekSessions
      .filter((session) => session.was_replaced)
      .reduce((sum, session) => sum + (session.duration_minutes ?? 10), 0);
  const digitalRecoveredToday =
    (digitalTodayLog?.recovered_minutes ?? 0) +
    digitalTodaySessions
      .filter((session) => session.was_replaced)
      .reduce((sum, session) => sum + (session.duration_minutes ?? 10), 0);
  const digitalRisingThreeDays = useMemo(() => {
    const recent = [...digitalLogs]
      .sort((a, b) => a.log_date.localeCompare(b.log_date))
      .slice(-3)
      .map((log) => log.social_scroll_minutes ?? 0);
    return recent.length === 3 && recent[0] < recent[1] && recent[1] < recent[2];
  }, [digitalLogs]);
  const digitalScore = useMemo(
    () =>
      calculateDigitalLockInScore({
        total_screen_time_today: digitalTodayLog?.total_screen_time_minutes ?? null,
        social_scroll_minutes_today: digitalTodayLog?.social_scroll_minutes ?? null,
        night_scroll: digitalTodayLog?.night_scroll ?? false,
        morning_scroll: digitalTodayLog?.morning_scroll ?? false,
        urge_rating: digitalTodayLog?.urge_rating ?? null,
        replacement_actions_today: digitalTodaySessions.filter((session) => session.was_replaced)
          .length,
        recovered_minutes_today: digitalRecoveredToday,
        recovered_minutes_week: digitalRecoveredWeek,
        social_scroll_rising_three_days: digitalRisingThreeDays,
        social_scroll_trend_down: false,
        user_social_limit_minutes: digitalSettings.social_scroll_limit_minutes,
      }),
    [
      digitalRecoveredToday,
      digitalRecoveredWeek,
      digitalRisingThreeDays,
      digitalSettings.social_scroll_limit_minutes,
      digitalTodayLog,
      digitalTodaySessions,
    ],
  );
  const digitalStreaks = useMemo(
    () => buildDigitalStreaks(digitalLogs, digitalSessions, digitalSettings.social_scroll_limit_minutes),
    [digitalLogs, digitalSessions, digitalSettings.social_scroll_limit_minutes],
  );
  const digitalBestStreak = digitalStreaks
    .filter((streak) => streak.status === "active")
    .sort((a, b) => b.value - a.value)[0];
  const digitalQuestTitle = getDigitalQuestTitle(digitalLogs, digitalQuests, digitalSettings);
  const weeklySnapshot = useMemo(() => {
    const range = getWeekRange("current");
    const previousRange = getWeekRange("previous", range.start);
    const mealsSource = allLocalMeals.length > 0 ? allLocalMeals : meals;
    const weekMeals = mealsSource.filter((meal) => isInRange(meal.logged_at, range.start, range.end));
    const byDay = new Map<string, number>();
    weekMeals.forEach((meal) => {
      const day = meal.logged_at.slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + meal.total_kcal);
    });
    const averageKcal = average(Array.from(byDay.values()));
    const weekWeights = weightLogs.filter((log) =>
      isInRange(`${log.logged_at}T12:00:00`, range.start, range.end),
    );
    const previousWeights = weightLogs.filter((log) =>
      isInRange(`${log.logged_at}T12:00:00`, previousRange.start, previousRange.end),
    );
    const weekWeightAverage = average(weekWeights.map((log) => log.weight_kg));
    const previousWeightAverage = average(previousWeights.map((log) => log.weight_kg));
    const weightChange =
      weekWeightAverage !== null && previousWeightAverage !== null
        ? weekWeightAverage - previousWeightAverage
        : null;
    const weekSessions = workoutSessions.filter((session) =>
      isInRange(session.completed_at, range.start, range.end),
    );
    const weekSleep = sleepEnergyLogs.filter((log) =>
      isInRange(`${log.logged_at}T12:00:00`, range.start, range.end),
    );
    const score = calculateWeeklyScore({
      average_kcal: averageKcal,
      average_sleep_hours: average(weekSleep.map((log) => log.sleep_hours)),
      bench_progressed: workoutSets.some(
        (set) =>
          (set.exercise_name ?? "").toLowerCase().includes("bench") &&
          set.weight_kg !== null &&
          set.weight_kg >= 65 &&
          (set.reps ?? 0) >= 5,
      ),
      impulse_spending_high:
        moneyStats.impulseSpendingThisWeek > moneyStats.incomeThisWeek &&
        moneyStats.impulseSpendingThisWeek > 0,
      income_this_week: moneyStats.incomeThisWeek,
      missing_log_days: Math.max(0, 7 - byDay.size),
      money_actions_this_week: moneyStats.actionsThisWeek,
      planned_workouts: activeTrainingPlan ? Math.max(3, activeTrainingPlan.days.length) : 3,
      streak_maintained: moneyStats.actionsToday > 0 || totalKcal >= DAILY_TARGET * 0.9,
      target_calories: DAILY_TARGET,
      weight_change_kg: weightChange,
      workouts_completed: weekSessions.length,
    });
    const strongestStreak =
      moneyStats.actionsToday > 0
        ? `Money ${moneyStats.actionsToday} today`
        : totalKcal >= DAILY_TARGET * 0.9
          ? "Kcal active"
          : weekWeights.length >= 3
            ? "Weight log active"
            : "needs data";

    return {
      benchMiniGoal: getBenchMiniGoal(workoutSets),
      bodyweightProgress:
        latestWeight !== null ? `${latestWeight.toFixed(1)} / 85 kg` : "brak danych",
      moneyProgress: activeMoneyGoal
        ? `${activeMoneyGoal.current_amount.toFixed(0)} / ${activeMoneyGoal.target_amount.toFixed(0)} zł`
        : "brak celu",
      score,
      strongestStreak,
      weightChange,
    };
  }, [
    activeMoneyGoal,
    activeTrainingPlan,
    allLocalMeals,
    latestWeight,
    meals,
    moneyStats,
    sleepEnergyLogs,
    totalKcal,
    weightLogs,
    workoutSessions,
    workoutSets,
  ]);

  function loadLocalDailyCheckInData() {
    const localWeights = loadLocal(WEIGHT_STORAGE_KEY, [] as WeightLog[]);
    const weightStats = getWeightStats(localWeights);
    const localSleepLogs = sortSleepLogs(
      loadLocal(SLEEP_ENERGY_STORAGE_KEY, [] as SleepEnergyLog[]),
    );

    setAllLocalMeals(loadLocal(LOCAL_STORAGE_KEY, [] as Meal[]));
    setTimingBlocks(sortBlocks(loadLocal(BLOCKS_STORAGE_KEY, [] as TimingBlock[])));
    setSchedule(loadLocal(SCHEDULE_STORAGE_KEY, null as DailySchedule | null));
    setFridgeItems(loadLocal(FRIDGE_STORAGE_KEY, [] as FridgeItem[]));
    setSleepEnergyLogs(localSleepLogs);
    setLatestSleepEnergy(localSleepLogs[0] ?? null);
    setWeightLogs(localWeights);
    setTrainingPlans(
      sortTrainingPlans(loadLocal(TRAINING_STORAGE_KEY, [] as TrainingPlan[])),
    );
    setWorkoutSessions(loadLocal(WORKOUT_SESSIONS_STORAGE_KEY, [] as WorkoutSession[]));
    setWorkoutSets(loadLocal(WORKOUT_SETS_STORAGE_KEY, [] as WorkoutSet[]));
    setTrainingSuggestions(
      loadLocal(TRAINING_SUGGESTIONS_STORAGE_KEY, [] as TrainingSuggestion[]),
    );
    setMoneyGoals(loadLocal(MONEY_GOALS_STORAGE_KEY, [] as MoneyGoal[]));
    setMoneyIncomes(loadLocal(MONEY_INCOMES_STORAGE_KEY, [] as MoneyIncome[]));
    setMoneyActions(loadLocal(MONEY_ACTIONS_STORAGE_KEY, [] as MoneyAction[]));
    setMoneyExpenses(loadLocal(MONEY_EXPENSES_STORAGE_KEY, [] as MoneyExpense[]));
    setMoneyQuestion(loadLocal(MONEY_QUESTION_STORAGE_KEY, ""));
    setDigitalLogs(loadLocal(DIGITAL_LOGS_STORAGE_KEY, [] as DigitalLog[]));
    setDigitalSessions(loadLocal(DIGITAL_SESSIONS_STORAGE_KEY, [] as DigitalScrollSession[]));
    setDigitalQuests(loadLocal(DIGITAL_QUESTS_STORAGE_KEY, [] as DigitalDailyQuest[]));
    setDigitalSettings(loadLocal(DIGITAL_SETTINGS_STORAGE_KEY, DEFAULT_DIGITAL_SETTINGS));
    setFullDayQuestion(loadLocal(FULL_DAY_QUESTION_STORAGE_KEY, ""));
    setLatestWeight(weightStats.latestWeight);
    setWeightTrend(weightStats.weightTrend);
  }

  function updateFullDayQuestion(value: string) {
    setFullDayQuestion(value);
    window.localStorage.setItem(FULL_DAY_QUESTION_STORAGE_KEY, JSON.stringify(value));
  }

  function getLastWorkoutSummary() {
    return summarizeWorkoutSession(
      lastWorkoutSession?.name ?? null,
      lastWorkoutSession?.completed_at ?? null,
      lastWorkoutSession?.notes ?? "",
      lastWorkoutSets,
    );
  }

  function getTrainingSuggestionTexts() {
    return trainingSuggestions
      .filter((suggestion) => suggestion.status_state === "pending")
      .slice(0, 5)
      .map((suggestion) => `${suggestion.exercise_name}: ${suggestion.suggestion_text}`);
  }

  function getSleepSummary() {
    if (!latestSleepEnergy) {
      return "nie ustawiono";
    }

    return `${latestSleepEnergy.sleep_hours}h, jakość ${latestSleepEnergy.sleep_quality_rating}/5`;
  }

  function getEnergySummary() {
    if (!latestSleepEnergy) {
      return "brak danych";
    }

    return `rano ${latestSleepEnergy.morning_energy_rating}/5${
      latestSleepEnergy.workout_energy_rating
        ? `, trening ${latestSleepEnergy.workout_energy_rating}/5`
        : ""
    }`;
  }

  async function copyFullDayContext() {
    const context = buildFullDayContext({
      active_training_plan: activeTrainingPlan?.name ?? null,
      daily_alerts: structuredAlerts,
      energy_rating: sleepEnergyRating,
      energy_summary: getEnergySummary(),
      fridge_items: fridgeItems.map((item) => ({
        name: item.name,
        quantity_text: item.quantity_text,
      })),
      kcal_left: leftKcal,
      last_workout_summary: getLastWorkoutSummary(),
      latest_weight: latestWeight,
      next_best_action: nextBestAction,
      next_timing_block: formatTimingBlock(nextTimingBlock),
      progress_message: progressCardMessage,
      question: fullDayQuestion || getLastLocalCoachUserMessage(),
      readiness_label: readiness.label,
      sleep_hours: latestSleepEnergy?.sleep_hours ?? null,
      sleep_summary: getSleepSummary(),
      target_calories: DAILY_TARGET,
      today_meals: meals.map((meal) => ({
        logged_at: meal.logged_at,
        name: meal.name,
        total_kcal: meal.total_kcal,
      })),
      today_total_kcal: totalKcal,
      training_day: trainingToday?.name ?? null,
      training_suggestions: getTrainingSuggestionTexts(),
      training_today: trainingToday?.name ?? null,
      weight_trend: trendLabel(weightTrend),
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Full Day context — wklej do ChatGPT");
    } catch {
      setMessage("Nie udało się skopiować Full Day context. Sprawdź uprawnienia schowka.");
    }
  }

  async function copyMassContext() {
    const context = buildChatGptContext({
      current_time: new Date().toLocaleTimeString("pl-PL", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      daily_check_in_alerts: structuredAlerts.map((alert) => alert.message),
      fridge_items: fridgeItems,
      gym_time: schedule?.gym_time,
      kcal_left: leftKcal,
      last_user_message: fullDayQuestion || "co powinienem zjeść teraz?",
      latest_weight: latestWeight,
      next_timing_block: nextTimingBlock,
      school_context:
        schedule?.school_start_time && schedule.school_end_time
          ? `${schedule.school_start_time.slice(0, 5)}-${schedule.school_end_time.slice(0, 5)}`
          : null,
      sleep_time: schedule?.sleep_time,
      target_calories: DAILY_TARGET,
      today_meals: meals,
      today_total_kcal: totalKcal,
      weight_trend: trendLabel(weightTrend),
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Mass context - wklej do ChatGPT");
    } catch {
      setMessage("Could not copy Mass context. Check clipboard permission.");
    }
  }

  async function copyTrainingContext() {
    const context = buildTrainingChatGptContext({
      active_plan: activeTrainingPlan,
      last_session_summary: getLastWorkoutSummary(),
      question: fullDayQuestion || "czy dobrze progresuję i co zmienić?",
      readiness: {
        energy_rating: sleepEnergyRating !== null ? String(sleepEnergyRating) : "",
        kcal_today: totalKcal,
        latest_weight: latestWeight,
        sleep_hours: latestSleepEnergy ? String(latestSleepEnergy.sleep_hours) : "",
        target_calories: DAILY_TARGET,
        weight_trend: trendLabel(weightTrend),
      },
      recent_exercise_results: getLastWorkoutSummary(),
      selected_day: trainingToday,
      suggestions: trainingSuggestions,
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Training context - wklej do ChatGPT");
    } catch {
      setMessage("Could not copy Training context. Check clipboard permission.");
    }
  }

  async function copySleepContext() {
    try {
      await navigator.clipboard.writeText(buildSleepEnergyContext(sleepEnergyLogs));
      setMessage("Skopiowano Sleep/Energy context - wklej do ChatGPT");
    } catch {
      setMessage("Could not copy Sleep/Energy context. Check clipboard permission.");
    }
  }

  async function copyMoneyContext() {
    const recentIncome = [...moneyIncomes]
      .sort((a, b) => b.earned_at.localeCompare(a.earned_at))
      .slice(0, 10);
    const recentActions = [...moneyActions]
      .sort((a, b) => b.done_at.localeCompare(a.done_at))
      .slice(0, 10);
    const nextMilestoneAmount = activeMoneyGoal
      ? Math.ceil(((activeMoneyGoal.current_amount + 100) / 100)) * 100
      : null;
    const amountToNextMilestone =
      activeMoneyGoal && nextMilestoneAmount
        ? Math.max(0, nextMilestoneAmount - activeMoneyGoal.current_amount)
        : null;

    const context = buildMoneyContext({
      actions_this_week_count: moneyStats.actionsThisWeek,
      actions_today_count: moneyStats.actionsToday,
      amount_to_next_milestone: amountToNextMilestone,
      best_earning_day: "zobacz recent income",
      done_unpaid_value: moneyStats.doneUnpaidValue,
      expenses: moneyExpenses,
      goal: activeMoneyGoal,
      impulse_spending: moneyStats.impulseSpendingThisWeek,
      income_this_month: moneyStats.incomeThisMonth,
      income_this_week: moneyStats.incomeThisWeek,
      income_today: moneyStats.incomeToday,
      lock_in_score: moneyLockInScore,
      next_milestone: activeMoneyGoal && nextMilestoneAmount ? moneyAmount(nextMilestoneAmount) : "nie ustawiono celu",
      paid_value_this_week: moneyStats.paidValueThisWeek,
      planned_pipeline_value: moneyStats.plannedPipelineValue,
      progress_percent: moneyProgress,
      question: moneyQuestion,
      recent_actions: recentActions,
      recent_income: recentIncome,
      remaining_amount: activeMoneyGoal
        ? Math.max(0, activeMoneyGoal.target_amount - activeMoneyGoal.current_amount)
        : 0,
      spent_this_week: moneyStats.spentThisWeek,
      spent_today: moneyStats.spentToday,
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Money context — wklej do ChatGPT");
    } catch {
      setMessage("Nie udało się skopiować Money context. Sprawdź uprawnienia schowka.");
    }
  }

  function markDigitalQuestDone() {
    const now = new Date().toISOString();
    const todayDate = todayKey();
    const quest: DigitalDailyQuest = {
      id: crypto.randomUUID(),
      quest_date: todayDate,
      title: digitalQuestTitle,
      category: getDigitalQuestCategory(digitalQuestTitle),
      status: "done",
      created_at: now,
      updated_at: now,
    };
    const nextQuests = [quest, ...digitalQuests.filter((item) => item.quest_date !== todayDate)];
    setDigitalQuests(nextQuests);
    window.localStorage.setItem(DIGITAL_QUESTS_STORAGE_KEY, JSON.stringify(nextQuests));
    setMessage("Digital quest completed");
  }

  useEffect(() => {
    let isMounted = true;

    async function loadMeals() {
      setIsLoading(true);

      if (!hasSupabaseEnv()) {
        if (!isMounted) {
          return;
        }

        setMeals(loadLocalMeals());
        loadLocalDailyCheckInData();
        setStorageMode("mock");
        setMessage("Mock mode: add Supabase env vars to persist meals in the database.");
        setIsLoading(false);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (!isMounted) {
          return;
        }

        setMeals(loadLocalMeals());
        loadLocalDailyCheckInData();
        setStorageMode("mock");
        setMessage("Mock mode: Supabase is configured, but no user is signed in yet.");
        setIsLoading(false);
        return;
      }

      const { start, end } = todayRange();
      const [mealsResult, blocksResult, scheduleResult, weightResult, fridgeResult] =
        await Promise.all([
          supabase
            .from("meals")
            .select(
              "id,name,total_kcal,protein_g,carbs_g,fat_g,photo_url,acne_risk,logged_at",
            )
            .gte("logged_at", start.toISOString())
            .lt("logged_at", end.toISOString())
            .order("logged_at", { ascending: false }),
          supabase
            .from("meal_timing_blocks")
            .select(
              "id,schedule_id,time,label,meal_type,target_kcal,reason,acne_risk,prep_minutes,completed,linked_meal_id,created_at",
            )
            .order("time", { ascending: true })
            .limit(12),
          supabase
            .from("daily_schedules")
            .select(
              "id,wake_time,school_start_time,school_end_time,gym_time,sleep_time,can_eat_at_school,meals_per_day,created_at",
            )
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("weight_logs")
            .select("id,weight_kg,logged_at,created_at")
            .order("logged_at", { ascending: false })
            .limit(10),
          supabase
            .from("fridge_items")
            .select(
              "id,name,quantity_text,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,acne_risk,tags,expires_at,created_at",
            )
            .order("name", { ascending: true }),
        ]);

      if (!isMounted) {
        return;
      }

      if (mealsResult.error) {
        setMeals(loadLocalMeals());
        loadLocalDailyCheckInData();
        setStorageMode("mock");
        setMessage(`Mock mode: Supabase read failed (${mealsResult.error.message}).`);
      } else {
        const weightStats = getWeightStats(weightResult.data ?? []);

        setMeals(mealsResult.data ?? []);
        setTimingBlocks(sortBlocks(blocksResult.data ?? []));
        setSchedule(scheduleResult.data ?? null);
        setFridgeItems(fridgeResult.data ?? []);
        setAllLocalMeals(loadLocal(LOCAL_STORAGE_KEY, [] as Meal[]));
        setSleepEnergyLogs(sortSleepLogs(loadLocal(SLEEP_ENERGY_STORAGE_KEY, [] as SleepEnergyLog[])));
        setLatestSleepEnergy(
          sortSleepLogs(loadLocal(SLEEP_ENERGY_STORAGE_KEY, [] as SleepEnergyLog[]))[0] ?? null,
        );
        setWeightLogs(weightResult.data ?? []);
        setTrainingPlans(
          sortTrainingPlans(loadLocal(TRAINING_STORAGE_KEY, [] as TrainingPlan[])),
        );
        setWorkoutSessions(loadLocal(WORKOUT_SESSIONS_STORAGE_KEY, [] as WorkoutSession[]));
        setWorkoutSets(loadLocal(WORKOUT_SETS_STORAGE_KEY, [] as WorkoutSet[]));
        setTrainingSuggestions(
          loadLocal(TRAINING_SUGGESTIONS_STORAGE_KEY, [] as TrainingSuggestion[]),
        );
        setFullDayQuestion(loadLocal(FULL_DAY_QUESTION_STORAGE_KEY, ""));
        setLatestWeight(weightStats.latestWeight);
        setWeightTrend(weightStats.weightTrend);
        setStorageMode("supabase");
        setMessage("Synced with Supabase.");
      }

      setIsLoading(false);
    }

    loadMeals();

    return () => {
      isMounted = false;
    };
  }, []);

  async function addMeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = form.name.trim();
    const totalKcalValue = Number(form.total_kcal);

    if (!name || !Number.isFinite(totalKcalValue) || totalKcalValue <= 0) {
      setMessage("Add a meal name and kcal greater than 0.");
      return;
    }

    setIsSaving(true);

    const mealInput = {
      name,
      total_kcal: Math.round(totalKcalValue),
      protein_g: toOptionalNumber(form.protein_g),
      carbs_g: toOptionalNumber(form.carbs_g),
      fat_g: toOptionalNumber(form.fat_g),
    };

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("meals")
          .insert({
            ...mealInput,
            user_id: user.id,
            logged_at: new Date().toISOString(),
          })
          .select("id,name,total_kcal,protein_g,carbs_g,fat_g,photo_url,acne_risk,logged_at")
          .single();

        if (!error && data) {
          setMeals((currentMeals) => [data, ...currentMeals]);
          setForm(emptyForm);
          setIsFormOpen(false);
          setMessage("Meal saved to Supabase.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Meal saved locally.");
      }
    }

    const localMeal: Meal = {
      id: crypto.randomUUID(),
      photo_url: null,
      acne_risk: null,
      logged_at: new Date().toISOString(),
      ...mealInput,
    };
    const nextMeals = [localMeal, ...meals];

    setMeals(nextMeals);
    setAllLocalMeals(nextMeals);
    saveLocalMeals(nextMeals);
    setForm(emptyForm);
    setIsFormOpen(false);
    setStorageMode("mock");
    setMessage("Meal saved in local mock storage.");
    setIsSaving(false);
  }

  async function analyzeMealPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!photoFile) {
      setMessage("Choose a meal photo first.");
      return;
    }

    setIsAnalyzingPhoto(true);

    try {
      const dataUrl = await fileToDataUrl(photoFile);
      let imageForAi = dataUrl;
      let photoUrl: string | null = null;
      let storageSaved = false;

      if (storageMode === "supabase") {
        const supabase = createSupabaseBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const storagePath = `${user.id}/${safeFileName(photoFile)}`;
          const { error: uploadError } = await supabase.storage
            .from(MEAL_PHOTOS_BUCKET)
            .upload(storagePath, photoFile, {
              cacheControl: "3600",
              upsert: false,
            });

          if (!uploadError) {
            const { data: signedData } = await supabase.storage
              .from(MEAL_PHOTOS_BUCKET)
              .createSignedUrl(storagePath, 60 * 30);

            photoUrl = storagePath;
            storageSaved = true;
            imageForAi = signedData?.signedUrl ?? dataUrl;
          } else {
            setMessage(
              `Photo Storage upload failed (${uploadError.message}). Analyzing locally.`,
            );
          }
        }
      }

      const response = await fetch("/api/analyze-meal-photo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          imageForAi.startsWith("data:")
            ? { image_data_url: imageForAi }
            : { image_url: imageForAi },
        ),
      });

      if (!response.ok) {
        setMessage("Photo analysis failed. Try again or add the meal manually.");
        setIsAnalyzingPhoto(false);
        return;
      }

      const analysis = (await response.json()) as MealPhotoAnalysis;
      setPhotoDraft({
        analysis,
        form: analysisToForm(analysis),
        photo_url: photoUrl,
        preview_url: dataUrl,
        storage_saved: storageSaved,
      });
      setMessage(
        storageSaved
          ? "Photo analyzed. Confirm before saving the meal."
          : "Photo analyzed in mock/local mode. Confirm before saving the meal.",
      );
    } catch {
      setMessage("Photo analysis failed. Try again or add the meal manually.");
    }

    setIsAnalyzingPhoto(false);
  }

  async function savePhotoMeal() {
    if (!photoDraft) {
      return;
    }

    const name = photoDraft.form.name.trim();
    const totalKcalValue = Number(photoDraft.form.total_kcal);

    if (!name || !Number.isFinite(totalKcalValue) || totalKcalValue <= 0) {
      setMessage("Add a meal name and kcal greater than 0.");
      return;
    }

    setIsSaving(true);

    const mealInput = {
      name,
      total_kcal: Math.round(totalKcalValue),
      protein_g: toOptionalNumber(photoDraft.form.protein_g),
      carbs_g: toOptionalNumber(photoDraft.form.carbs_g),
      fat_g: toOptionalNumber(photoDraft.form.fat_g),
      photo_url: photoDraft.photo_url,
      acne_risk: photoDraft.analysis.acne_risk,
    };

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("meals")
          .insert({
            ...mealInput,
            user_id: user.id,
            logged_at: new Date().toISOString(),
          })
          .select(
            "id,name,total_kcal,protein_g,carbs_g,fat_g,photo_url,acne_risk,logged_at",
          )
          .single();

        if (!error && data) {
          setMeals((currentMeals) => [data, ...currentMeals]);
          setPhotoDraft(null);
          setPhotoFile(null);
          setIsPhotoFormOpen(false);
          setMessage("Photo meal saved to Supabase.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Meal saved locally.");
      }
    }

    const localMeal: Meal = {
      id: crypto.randomUUID(),
      logged_at: new Date().toISOString(),
      ...mealInput,
    };
    const nextMeals = [localMeal, ...meals];

    setMeals(nextMeals);
    setAllLocalMeals(nextMeals);
    saveLocalMeals(nextMeals);
    setPhotoDraft(null);
    setPhotoFile(null);
    setIsPhotoFormOpen(false);
    setStorageMode("mock");
    setMessage("Photo meal saved in local mock storage.");
    setIsSaving(false);
  }

  async function deleteMeal(mealId: string) {
    const nextMeals = meals.filter((meal) => meal.id !== mealId);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.from("meals").delete().eq("id", mealId);

      if (error) {
        setMessage(`Delete failed: ${error.message}`);
        return;
      }

      setMessage("Meal deleted from Supabase.");
    } else {
      saveLocalMeals(nextMeals);
      setMessage("Meal deleted from local mock storage.");
    }

    setMeals(nextMeals);
    setAllLocalMeals(nextMeals);
  }

  async function updateTimingBlock(blockId: string, updates: Partial<TimingBlock>) {
    const nextBlocks = sortBlocks(
      timingBlocks.map((block) =>
        block.id === blockId ? { ...block, ...updates } : block,
      ),
    );

    setTimingBlocks(nextBlocks);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("meal_timing_blocks")
        .update(updates)
        .eq("id", blockId);

      if (error) {
        setMessage(`Timing update failed: ${error.message}`);
        return;
      }
    } else {
      saveLocalBlocks(nextBlocks);
    }
  }

  async function markNextTimingDone() {
    if (!nextTimingBlock) {
      setMessage("No open timing block to mark as done.");
      return;
    }

    await updateTimingBlock(nextTimingBlock.id, { completed: true });
    setSuggestions([]);
    setMessage("Next meal block marked as done.");
  }

  async function suggestMealForNextBlock() {
    if (!nextTimingBlock) {
      setMessage("Generate a timing plan first on Schedule.");
      return;
    }

    setIsSuggestingMeal(true);

    try {
      const response = await fetch("/api/suggest-meals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          timing_block_id: nextTimingBlock.id,
          current_kcal_eaten_today: totalKcal,
          kcal_left_today: leftKcal,
          fridge_items: fridgeItems,
          target_kcal: nextTimingBlock.target_kcal,
          meal_type: toMealContext(nextTimingBlock.meal_type),
          max_prep_minutes: MAX_PREP_MINUTES,
        }),
      });

      if (!response.ok) {
        setMessage("Meal suggestions failed. Try again in a moment.");
        setIsSuggestingMeal(false);
        return;
      }

      const data = (await response.json()) as { suggestions?: MealSuggestion[] };
      setSuggestions(data.suggestions ?? []);
      setMessage("Meal suggestions ready.");
    } catch {
      setMessage("Meal suggestions failed. Try again in a moment.");
    }

    setIsSuggestingMeal(false);
  }

  async function addSuggestedMeal(suggestion: MealSuggestion) {
    setIsSaving(true);

    const mealInput = {
      name: suggestion.name,
      total_kcal: Math.round(suggestion.calories_estimate),
      protein_g: suggestion.protein_estimate_g,
      carbs_g: suggestion.carbs_estimate_g,
      fat_g: suggestion.fat_estimate_g,
      acne_risk: suggestion.acne_risk,
    };

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("meals")
          .insert({
            ...mealInput,
            user_id: user.id,
            logged_at: new Date().toISOString(),
          })
          .select("id,name,total_kcal,protein_g,carbs_g,fat_g,photo_url,acne_risk,logged_at")
          .single();

        if (!error && data) {
          setMeals((currentMeals) => [data, ...currentMeals]);
          if (nextTimingBlock) {
            await updateTimingBlock(nextTimingBlock.id, {
              completed: true,
              linked_meal_id: data.id,
            });
          }
          setSuggestions([]);
          setMessage("Suggested meal saved.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Meal saved locally.");
      }
    }

    const localMeal: Meal = {
      id: crypto.randomUUID(),
      photo_url: null,
      logged_at: new Date().toISOString(),
      ...mealInput,
    };
    const nextMeals = [localMeal, ...meals];

    setMeals(nextMeals);
    setAllLocalMeals(nextMeals);
    saveLocalMeals(nextMeals);
    if (nextTimingBlock) {
      await updateTimingBlock(nextTimingBlock.id, {
        completed: true,
        linked_meal_id: localMeal.id,
      });
    }
    setSuggestions([]);
    setStorageMode("mock");
    setMessage("Suggested meal saved in local mock storage.");
    setIsSaving(false);
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">MassCoach</p>
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-normal">Today</h1>
            <p className="mt-1 text-sm text-slate-400">
              Local daily coach — no API cost
            </p>
          </div>
          <div className="grid gap-2">
            <Button size="sm" onClick={() => setIsFormOpen((isOpen) => !isOpen)}>
              + Meal
            </Button>
            <Button
              className="border border-white/10 bg-muted text-white hover:bg-slate-700"
              size="sm"
              onClick={() => setIsPhotoFormOpen((isOpen) => !isOpen)}
            >
              + Photo
            </Button>
          </div>
        </div>
      </header>

      <Card className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">
              {new Date().toLocaleDateString("pl-PL")} ·{" "}
              {new Date().toLocaleTimeString("pl-PL", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            <h2 className="mt-1 text-xl font-semibold">Daily Overview</h2>
          </div>
          <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
            {readiness.label}
          </span>
        </div>
        <div>
          <p className="text-sm text-slate-400">4000 kcal target</p>
          <div className="mt-1 flex items-end gap-2">
            <span className="text-5xl font-bold tracking-normal">{totalKcal}</span>
            <span className="pb-2 text-sm text-slate-400">/ {DAILY_TARGET} kcal</span>
          </div>
          <p className="mt-1 text-sm text-slate-300">{leftKcal} kcal left</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric
            label="Training"
            value={`${formatTrainingDay(trainingToday)}${
              schedule?.gym_time ? ` ${schedule.gym_time.slice(0, 5)}` : ""
            }`}
          />
          <OverviewMetric
            label="Sleep"
            value={
              latestSleepEnergy ? `${latestSleepEnergy.sleep_hours}h` : "nie ustawiono"
            }
          />
          <OverviewMetric
            label="Energy"
            value={sleepEnergyRating !== null ? `${sleepEnergyRating}/5` : "brak danych"}
          />
          <OverviewMetric
            label="Weight"
            value={latestWeight !== null ? `${latestWeight.toFixed(1)} kg` : "brak danych"}
          />
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Digital Lock-in</p>
            <h2 className="mt-1 text-xl font-semibold">
              {digitalTodayLog ? "Scroll control" : "Log screen time"}
            </h2>
          </div>
          <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
            {digitalScore.score}/100
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric
            label="social today"
            value={formatDigitalMinutes(digitalTodayLog?.social_scroll_minutes)}
          />
          <OverviewMetric
            label="night scroll"
            value={digitalTodayLog?.night_scroll ? "yes" : "no"}
          />
          <OverviewMetric label="recovered week" value={formatDigitalMinutes(digitalRecoveredWeek)} />
          <OverviewMetric
            label="streak"
            value={
              digitalBestStreak
                ? `${digitalBestStreak.name} ${digitalBestStreak.value}d`
                : getDigitalMainTrigger(digitalWeekLogs)
            }
          />
        </div>
        <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-300">
          Quest: {digitalQuestTitle}
        </p>
        <p className="text-sm text-slate-400">{digitalScore.next_action}</p>
        <div className="grid grid-cols-2 gap-2">
          <ActionLink href="/digital">Log screen time</ActionLink>
          <ActionLink href="/digital">I want to scroll</ActionLink>
          <ActionLink href="/digital">Open Digital</ActionLink>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={markDigitalQuestDone}
            type="button"
          >
            Mark quest done
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Next Best Action</p>
            <h2 className="mt-1 text-xl font-semibold">{nextBestAction.title}</h2>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              nextBestAction.priority === "high"
                ? "bg-red-500/15 text-red-200"
                : nextBestAction.priority === "medium"
                  ? "bg-amber-300/15 text-amber-100"
                  : "bg-accent/15 text-accent"
            }`}
          >
            {nextBestAction.priority}
          </span>
        </div>
        <p className="text-sm text-slate-100">{nextBestAction.message}</p>
        <p className="text-sm text-slate-400">{nextBestAction.reason}</p>
        {nextBestAction.action_type === "eat" ? (
          <Button disabled={isSuggestingMeal} onClick={suggestMealForNextBlock} type="button">
            {isSuggestingMeal ? "Suggesting..." : "Suggest meal"}
          </Button>
        ) : nextBestAction.action_type === "recover" ||
          nextBestAction.action_type === "sleep" ? (
          <ActionLink href="/sleep-energy">Open Sleep/Energy</ActionLink>
        ) : nextBestAction.action_type === "train" ? (
          <ActionLink href="/training">Open training</ActionLink>
        ) : nextBestAction.action_type === "log_data" ? (
          <ActionLink href="/weight">Log data</ActionLink>
        ) : (
          <ActionLink href="/schedule">View plan</ActionLink>
        )}
      </Card>

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Nutrition / Mass</p>
            <h2 className="mt-1 text-xl font-semibold">
              {totalKcal} / {DAILY_TARGET} kcal
            </h2>
          </div>
          <p className="rounded-lg bg-muted px-3 py-2 text-right text-sm font-semibold">
            {leftKcal} left
          </p>
        </div>
        <ProgressBar value={progress} />
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <OverviewMetric label="meals" value={String(meals.length)} />
          <OverviewMetric
            label="next kcal"
            value={nextTimingBlock?.target_kcal ? String(nextTimingBlock.target_kcal) : "--"}
          />
          <OverviewMetric label="done" value={`${Math.min(progress, 100)}%`} />
        </div>
        <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-300">
          {nextTimingBlock
            ? `Next: ${formatTimingBlock(nextTimingBlock)}`
            : "No timing block yet. Generate schedule to improve timing."}
        </p>
        <p className="text-sm text-slate-400">
          {new Date().getHours() >= 18 && leftKcal > 1500
            ? "Zostalo duzo kcal - zaplanuj wiekszy posilek i latwe dobicie."
            : dailyAlerts.length === 0
              ? "Timing wyglada dobrze."
              : "Jutro sproboj zjesc wiecej wczesniej, jesli nadrabiasz wieczorem."}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setIsFormOpen(true)} type="button">
            Add meal
          </Button>
          <Button
            className="border border-white/10 bg-muted text-white hover:bg-slate-700"
            disabled={isSuggestingMeal}
            onClick={suggestMealForNextBlock}
            type="button"
          >
            Suggest meal
          </Button>
          <ActionLink href="/">Open Mass</ActionLink>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyMassContext()}
            type="button"
          >
            Copy Mass context
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Training</p>
            <h2 className="mt-1 text-xl font-semibold">{formatTrainingDay(trainingToday)}</h2>
          </div>
          <p className="rounded-lg bg-muted px-3 py-2 text-right text-sm font-semibold">
            {readiness.score}/100
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric label="readiness" value={readiness.label} />
          <OverviewMetric label="gym time" value={formatTime(schedule?.gym_time)} />
          <OverviewMetric
            label="last workout"
            value={lastWorkoutSession ? lastWorkoutSession.name : "brak treningu"}
          />
          <OverviewMetric
            label="changes"
            value={`${trainingSuggestions.filter((item) => item.status_state === "pending").length} pending`}
          />
        </div>
        <p className="text-sm text-slate-300">
          {readiness.label === "low"
            ? "Dzisiaj zachowaj ciezary albo trenuj lzej."
            : readiness.label === "medium"
              ? "Trenuj normalnie, ale nie cisnij rekordow na sile."
              : "Mozesz probowac progresji, jesli technika jest dobra."}
        </p>
        {workoutSoon && totalKcal < DAILY_TARGET * 0.45 ? (
          <p className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-sm text-amber-100">
            Zjedz przed treningiem 400-700 kcal.
          </p>
        ) : null}
        <p className="text-sm text-slate-400">{summarizeTrainingSuggestion(trainingSuggestions)}</p>
        <div className="grid grid-cols-2 gap-2">
          <ActionLink href="/training">Open Training</ActionLink>
          <ActionLink href="/training">Start workout</ActionLink>
          <button
            className="col-span-2 min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyTrainingContext()}
            type="button"
          >
            Copy Training context
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <p className="text-sm font-medium text-accent">Sleep / Energy</p>
          <h2 className="mt-1 text-xl font-semibold">
            {latestSleepEnergy
              ? latestSleepEnergy.sleep_hours < 6 || (sleepEnergyRating ?? 5) <= 2
                ? "low recovery"
                : latestSleepEnergy.sleep_hours >= 7 && (sleepEnergyRating ?? 0) >= 4
                  ? "good recovery"
                  : "okay recovery"
              : "Add check-in"}
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric
            label="sleep"
            value={latestSleepEnergy ? `${latestSleepEnergy.sleep_hours}h` : "nie ustawiono"}
          />
          <OverviewMetric
            label="quality"
            value={
              latestSleepEnergy ? `${latestSleepEnergy.sleep_quality_rating}/5` : "brak danych"
            }
          />
          <OverviewMetric
            label="morning"
            value={
              latestSleepEnergy ? `${latestSleepEnergy.morning_energy_rating}/5` : "brak danych"
            }
          />
          <OverviewMetric
            label="current"
            value={sleepEnergyRating !== null ? `${sleepEnergyRating}/5` : "brak danych"}
          />
        </div>
        <p className="text-sm text-slate-300">
          {!latestSleepEnergy
            ? "Dodaj szybki check-in snu i energii."
            : latestSleepEnergy.sleep_hours < 6
              ? "Sen niski - progres i apetyt moga byc gorsze."
              : (sleepEnergyRating ?? 5) <= 2
                ? "Niska energia - zaplanuj jedzenie i nie przeciazaj treningu."
                : "Recovery wyglada stabilnie."}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <ActionLink href="/sleep-energy">Log sleep/energy</ActionLink>
          <ActionLink href="/sleep-energy">Open Sleep/Energy</ActionLink>
          <button
            className="col-span-2 min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copySleepContext()}
            type="button"
          >
            Copy Sleep context
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <p className="text-sm font-medium text-accent">Progress</p>
          <h2 className="mt-1 text-xl font-semibold">{progressCardMessage}</h2>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric
            label="latest weight"
            value={latestWeight !== null ? `${latestWeight.toFixed(1)} kg` : "brak danych"}
          />
          <OverviewMetric label="trend" value={trendLabel(weightTrend)} />
          <OverviewMetric
            label="7d weight"
            value={
              weeklyWeightAverage !== null
                ? `${weeklyWeightAverage.toFixed(1)} kg`
                : "brak danych"
            }
          />
          <OverviewMetric
            label="7d kcal"
            value={caloriesAverage !== null ? `${Math.round(caloriesAverage)}` : "brak danych"}
          />
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Money / Lock-in</p>
            <h2 className="mt-1 text-xl font-semibold">
              {activeMoneyGoal ? activeMoneyGoal.title : "Set money goal"}
            </h2>
          </div>
          <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
            {moneyLockInScore.score}/100
          </span>
        </div>
        {activeMoneyGoal ? (
          <>
            <div>
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold">
                  {moneyAmount(activeMoneyGoal.current_amount)}
                </span>
                <span className="pb-1 text-sm text-slate-400">
                  / {moneyAmount(activeMoneyGoal.target_amount)}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {moneyProgress.toFixed(1)}% complete
              </p>
            </div>
            <ProgressBar value={moneyProgress} />
          </>
        ) : (
          <p className="rounded-lg bg-muted p-3 text-sm text-slate-300">
            Ustaw 10k Lock-in i zacznij śledzić income oraz działania zarobkowe.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric label="income week" value={moneyAmount(moneyStats.incomeThisWeek)} />
          <OverviewMetric label="actions today" value={String(moneyStats.actionsToday)} />
        </div>
        <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-300">
          Next: {nextMoneyAction.message}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <ActionLink href="/money">Add income</ActionLink>
          <ActionLink href="/money">Add money action</ActionLink>
          <ActionLink href="/money">Open Money</ActionLink>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyMoneyContext()}
            type="button"
          >
            Copy Money context
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Weekly Review</p>
            <h2 className="mt-1 text-xl font-semibold">
              Score {weeklySnapshot.score.score}/100
            </h2>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-slate-300">
            {weeklySnapshot.score.label}
          </span>
        </div>
        <ProgressBar value={weeklySnapshot.score.score} />
        <div className="grid grid-cols-2 gap-2 text-sm">
          <OverviewMetric label="mass" value={weeklySnapshot.bodyweightProgress} />
          <OverviewMetric label="bench next" value={weeklySnapshot.benchMiniGoal} />
          <OverviewMetric label="money" value={weeklySnapshot.moneyProgress} />
          <OverviewMetric label="streak" value={weeklySnapshot.strongestStreak} />
        </div>
        <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-300">
          {weeklySnapshot.score.next_week_focus}
        </p>
        <ActionLink href="/weekly-review">Open Weekly Review</ActionLink>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Alerts</h2>
        <div className="space-y-2">
          {structuredAlerts.map((alert) => (
            <div
              className={`rounded-lg border px-3 py-3 ${
                alert.severity === "urgent"
                  ? "border-red-400/30 bg-red-500/10"
                  : alert.severity === "warning"
                    ? "border-amber-300/30 bg-amber-300/10"
                    : "border-white/10 bg-muted"
              }`}
              key={alert.type}
            >
              <p className="font-semibold">{alert.title}</p>
              <p className="mt-1 text-sm text-slate-300">{alert.message}</p>
              {alert.action_href && alert.action_label ? (
                <Link
                  className="mt-2 inline-flex text-sm font-semibold text-accent"
                  href={alert.action_href}
                >
                  {alert.action_label}
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setIsFormOpen(true)} type="button">
            Add meal
          </Button>
          <ActionLink href="/weight">Log weight</ActionLink>
          <ActionLink href="/training">Start workout</ActionLink>
          <ActionLink href="/sleep-energy">Log sleep/energy</ActionLink>
          <ActionLink href="/money">Add income</ActionLink>
          <ActionLink href="/money">Add money action</ActionLink>
          <ActionLink href="/digital">Log screen time</ActionLink>
          <ActionLink href="/digital">I want to scroll</ActionLink>
          <Button
            className="border border-white/10 bg-muted text-white hover:bg-slate-700"
            disabled={isSuggestingMeal}
            onClick={suggestMealForNextBlock}
            type="button"
          >
            Suggest meal
          </Button>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyFullDayContext()}
            type="button"
          >
            Copy Full Day context
          </button>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyMassContext()}
            type="button"
          >
            Copy Mass context
          </button>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyTrainingContext()}
            type="button"
          >
            Copy Training context
          </button>
          <button
            className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
            onClick={() => void copyMoneyContext()}
            type="button"
          >
            Copy Money context
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Copy Full Day context to ChatGPT</h2>
          <p className="text-sm text-slate-400">
            Bez API: kopiuj dzien, kcal, trening, sen, alerty i progress.
          </p>
        </div>
        <Input
          placeholder="Moje pytanie, np. co powinienem zrobić teraz?"
          value={fullDayQuestion}
          onChange={(event) => updateFullDayQuestion(event.target.value)}
        />
        <Button className="w-full" onClick={() => void copyFullDayContext()} type="button">
          Copy Full Day context to ChatGPT
        </Button>
      </Card>

      <Card className="space-y-5">
        <div>
          <p className="text-sm text-slate-400">Eaten</p>
          <div className="mt-1 flex items-end gap-2">
            <span className="text-5xl font-bold tracking-normal">{totalKcal}</span>
            <span className="pb-2 text-sm text-slate-400">/ {DAILY_TARGET} kcal</span>
          </div>
        </div>
        <ProgressBar value={progress} />
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-lg bg-muted px-2 py-3">
            <p className="font-semibold">{leftKcal}</p>
            <p className="text-xs text-slate-400">left</p>
          </div>
          <div className="rounded-lg bg-muted px-2 py-3">
            <p className="font-semibold">{meals.length}</p>
            <p className="text-xs text-slate-400">meals</p>
          </div>
          <div className="rounded-lg bg-muted px-2 py-3">
            <p className="font-semibold">{Math.min(progress, 100)}%</p>
            <p className="text-xs text-slate-400">done</p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Daily Check-in</p>
            <h2 className="mt-1 text-xl font-semibold">Next best meal</h2>
          </div>
          {nextTimingBlock ? (
            <div className="rounded-lg bg-muted px-3 py-2 text-right">
              <p className="text-lg font-bold">{nextTimingBlock.target_kcal}</p>
              <p className="text-xs text-slate-400">kcal target</p>
            </div>
          ) : null}
        </div>

        {nextTimingBlock ? (
          <>
            <div className="rounded-lg bg-muted px-3 py-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-accent">
                    {formatTime(nextTimingBlock.time)}
                  </p>
                  <p className="mt-1 font-semibold">{nextTimingBlock.label}</p>
                  <p className="text-sm text-slate-400">{nextTimingBlock.meal_type}</p>
                </div>
                <span className="rounded-full bg-background/70 px-2 py-1 text-xs text-slate-300">
                  open
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-300">
                {nextTimingBlock.reason ?? "Następny zaplanowany posiłek pod cel 4000 kcal."}
              </p>
            </div>

            {dailyAlerts.length > 0 ? (
              <div className="space-y-2">
                {dailyAlerts.map((alert) => (
                  <p
                    className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-sm text-amber-100"
                    key={alert}
                  >
                    {alert}
                  </p>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-sm text-emerald-100">
                Timing wygląda spokojnie. Trzymaj następny blok i nie zostawiaj za dużo kcal na noc.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                disabled={isSuggestingMeal}
                onClick={suggestMealForNextBlock}
                type="button"
              >
                {isSuggestingMeal ? "Suggesting..." : "Suggest meal"}
              </Button>
              <Button
                className="border border-white/10 bg-muted text-white hover:bg-slate-700"
                onClick={markNextTimingDone}
                type="button"
              >
                Mark done
              </Button>
            </div>
          </>
        ) : (
          <div className="rounded-lg bg-muted px-3 py-3">
            <p className="font-semibold">No open timing block</p>
            <p className="mt-1 text-sm text-slate-400">
              Generate a timing plan on Schedule to get the next best meal here.
            </p>
          </div>
        )}

        {suggestions.length > 0 ? (
          <div className="space-y-2">
            {suggestions.map((suggestion) => (
              <div
                className="space-y-3 rounded-lg border border-white/10 bg-muted px-3 py-3"
                key={`${suggestion.name}-${suggestion.calories_estimate}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{suggestion.name}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {suggestion.target_context} · {suggestion.prep_minutes} min
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-bold text-accent">
                    {Math.round(suggestion.calories_estimate)} kcal
                  </p>
                </div>
                <p className="text-sm text-slate-300">{suggestion.why_good_for_goal}</p>
                <p className="text-xs text-slate-400">{suggestion.timing_reason}</p>
                <div className="flex flex-wrap gap-2 text-xs text-slate-300">
                  {suggestion.ingredients_used.map((ingredient) => (
                    <span
                      className="rounded-full bg-background/60 px-2 py-1"
                      key={ingredient}
                    >
                      {ingredient}
                    </span>
                  ))}
                  <span className="rounded-full bg-background/60 px-2 py-1">
                    acne {suggestion.acne_risk}
                  </span>
                </div>
                <Button
                  className="h-9 w-full"
                  disabled={isSaving}
                  onClick={() => addSuggestedMeal(suggestion)}
                  type="button"
                >
                  Add to meals
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Progress</p>
            <h2 className="mt-1 text-xl font-semibold">{progressMessage}</h2>
          </div>
          <div className="rounded-lg bg-muted px-3 py-2 text-right">
            <p className="text-lg font-bold">{Math.min(progress, 100)}%</p>
            <p className="text-xs text-slate-400">done</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-muted px-3 py-3">
            <p className="text-xs text-slate-400">kcal today</p>
            <p className="mt-1 font-semibold">
              {totalKcal} / {DAILY_TARGET}
            </p>
          </div>
          <div className="rounded-lg bg-muted px-3 py-3">
            <p className="text-xs text-slate-400">kcal left</p>
            <p className="mt-1 font-semibold">{leftKcal}</p>
          </div>
          <div className="rounded-lg bg-muted px-3 py-3">
            <p className="text-xs text-slate-400">latest weight</p>
            <p className="mt-1 font-semibold">
              {latestWeight !== null ? `${latestWeight.toFixed(1)} kg` : "brak danych"}
            </p>
          </div>
          <div className="rounded-lg bg-muted px-3 py-3">
            <p className="text-xs text-slate-400">weight trend</p>
            <p className="mt-1 font-semibold">{trendLabel(weightTrend)}</p>
          </div>
        </div>
      </Card>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      {isFormOpen ? (
        <Card>
          <form className="space-y-3" onSubmit={addMeal}>
            <Input
              placeholder="Meal name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <Input
              inputMode="numeric"
              min="1"
              placeholder="Total kcal"
              type="number"
              value={form.total_kcal}
              onChange={(event) =>
                setForm({ ...form, total_kcal: event.target.value })
              }
            />
            <div className="grid grid-cols-3 gap-2">
              <Input
                inputMode="decimal"
                placeholder="Protein"
                type="number"
                value={form.protein_g}
                onChange={(event) =>
                  setForm({ ...form, protein_g: event.target.value })
                }
              />
              <Input
                inputMode="decimal"
                placeholder="Carbs"
                type="number"
                value={form.carbs_g}
                onChange={(event) =>
                  setForm({ ...form, carbs_g: event.target.value })
                }
              />
              <Input
                inputMode="decimal"
                placeholder="Fat"
                type="number"
                value={form.fat_g}
                onChange={(event) => setForm({ ...form, fat_g: event.target.value })}
              />
            </div>
            <Button className="w-full" disabled={isSaving} type="submit">
              {isSaving ? "Saving..." : "Save meal"}
            </Button>
          </form>
        </Card>
      ) : null}

      {isPhotoFormOpen ? (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Add meal from photo</h2>
            <p className="mt-1 text-sm text-slate-400">
              Upload a photo, review the estimate, then save manually.
            </p>
          </div>

          <form className="space-y-3" onSubmit={analyzeMealPhoto}>
            <Input
              accept="image/*"
              type="file"
              onChange={(event) => {
                setPhotoFile(event.target.files?.[0] ?? null);
                setPhotoDraft(null);
              }}
            />
            <Button className="w-full" disabled={isAnalyzingPhoto} type="submit">
              {isAnalyzingPhoto ? "Analyzing..." : "Analyze photo"}
            </Button>
          </form>

          {photoDraft ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-lg border border-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt="Meal preview"
                  className="max-h-64 w-full object-cover"
                  src={photoDraft.preview_url}
                />
              </div>

              {photoDraft.analysis.confidence === "low" ? (
                <p className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-sm text-amber-100">
                  To tylko szacunek, popraw porcję ręcznie
                </p>
              ) : null}

              {!photoDraft.storage_saved ? (
                <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
                  Photo was not saved to Supabase Storage in mock/local mode.
                </p>
              ) : null}

              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-lg bg-muted px-2 py-3">
                  <p className="font-semibold">{photoDraft.analysis.total_kcal_min}</p>
                  <p className="text-xs text-slate-400">kcal min</p>
                </div>
                <div className="rounded-lg bg-muted px-2 py-3">
                  <p className="font-semibold">
                    {photoDraft.analysis.most_likely_kcal}
                  </p>
                  <p className="text-xs text-slate-400">likely</p>
                </div>
                <div className="rounded-lg bg-muted px-2 py-3">
                  <p className="font-semibold">{photoDraft.analysis.total_kcal_max}</p>
                  <p className="text-xs text-slate-400">kcal max</p>
                </div>
              </div>

              <div className="space-y-2">
                {photoDraft.analysis.detected_foods.map((food) => (
                  <div className="rounded-lg bg-muted px-3 py-2 text-sm" key={food.name}>
                    <p className="font-semibold">{food.name}</p>
                    <p className="text-slate-400">
                      {food.estimated_amount} · {food.kcal_min}-{food.kcal_max} kcal
                    </p>
                  </div>
                ))}
              </div>

              <p className="text-sm text-slate-400">{photoDraft.analysis.notes}</p>

              <div className="space-y-3">
                <Input
                  placeholder="Meal name"
                  value={photoDraft.form.name}
                  onChange={(event) =>
                    setPhotoDraft({
                      ...photoDraft,
                      form: { ...photoDraft.form, name: event.target.value },
                    })
                  }
                />
                <Input
                  inputMode="numeric"
                  min="1"
                  placeholder="Total kcal"
                  type="number"
                  value={photoDraft.form.total_kcal}
                  onChange={(event) =>
                    setPhotoDraft({
                      ...photoDraft,
                      form: { ...photoDraft.form, total_kcal: event.target.value },
                    })
                  }
                />
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    inputMode="decimal"
                    placeholder="Protein"
                    type="number"
                    value={photoDraft.form.protein_g}
                    onChange={(event) =>
                      setPhotoDraft({
                        ...photoDraft,
                        form: { ...photoDraft.form, protein_g: event.target.value },
                      })
                    }
                  />
                  <Input
                    inputMode="decimal"
                    placeholder="Carbs"
                    type="number"
                    value={photoDraft.form.carbs_g}
                    onChange={(event) =>
                      setPhotoDraft({
                        ...photoDraft,
                        form: { ...photoDraft.form, carbs_g: event.target.value },
                      })
                    }
                  />
                  <Input
                    inputMode="decimal"
                    placeholder="Fat"
                    type="number"
                    value={photoDraft.form.fat_g}
                    onChange={(event) =>
                      setPhotoDraft({
                        ...photoDraft,
                        form: { ...photoDraft.form, fat_g: event.target.value },
                      })
                    }
                  />
                </div>
              </div>

              <Button
                className="w-full"
                disabled={isSaving}
                onClick={savePhotoMeal}
                type="button"
              >
                {isSaving ? "Saving..." : "Save meal"}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Today&apos;s meals</h2>
          <p className="text-xs uppercase tracking-wider text-slate-500">
            {storageMode === "supabase" ? "Supabase" : "Mock"}
          </p>
        </div>

        {isLoading ? (
          <SkeletonCard />
        ) : null}

        {!isLoading && meals.length === 0 ? (
          <Card>
            <p className="font-semibold">No meals yet</p>
            <p className="mt-1 text-sm text-slate-400">
              Tap + Meal to start tracking today&apos;s 4000 kcal.
            </p>
          </Card>
        ) : null}

        {meals.map((meal) => (
          <Card key={meal.id} className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold">{meal.name}</p>
                <p className="text-sm text-slate-400">
                  {new Date(meal.logged_at).toLocaleTimeString("pl-PL", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              <p className="shrink-0 text-lg font-bold text-accent">
                {meal.total_kcal} kcal
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-xs text-slate-400">
              {meal.protein_g !== null ? <span>P {meal.protein_g}g</span> : null}
              {meal.carbs_g !== null ? <span>C {meal.carbs_g}g</span> : null}
              {meal.fat_g !== null ? <span>F {meal.fat_g}g</span> : null}
            </div>

            <Button
              className="h-9 w-full border border-red-400/30 bg-red-500/10 text-red-200 hover:bg-red-500/20"
              onClick={() => deleteMeal(meal.id)}
              type="button"
            >
              Delete meal
            </Button>
          </Card>
        ))}
      </section>
    </div>
  );
}
