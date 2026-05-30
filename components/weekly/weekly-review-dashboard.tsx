"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { calculateDigitalLockInScore } from "@/lib/digital/digital-lock-in-score";
import { buildDigitalStreaks } from "@/lib/digital/digital-streaks";
import type { DigitalLog, DigitalScrollSession, DigitalSettings } from "@/lib/types/digital";
import {
  DEFAULT_DIGITAL_SETTINGS,
  DIGITAL_LOGS_STORAGE_KEY,
  DIGITAL_SESSIONS_STORAGE_KEY,
  DIGITAL_SETTINGS_STORAGE_KEY,
  triggerLabels,
} from "@/lib/types/digital";
import { getBiggestProblems } from "@/lib/weekly/get-biggest-problems";
import type { WeeklyProblem } from "@/lib/weekly/get-biggest-problems";
import { getBiggestWins } from "@/lib/weekly/get-biggest-wins";
import { getWeekRange, type WeekMode, type WeekRange } from "@/lib/weekly/get-week-range";
import { buildWeeklyStreaks, type WeeklyStreak } from "@/lib/weekly/streaks";
import { calculateWeeklyScore, type WeeklyScore } from "@/lib/weekly/weekly-score";
import type { Meal, WeightLog } from "@/lib/types/domain";
import type { MoneyAction, MoneyExpense, MoneyGoal, MoneyIncome } from "@/lib/types/money";
import {
  MONEY_ACTIONS_STORAGE_KEY,
  MONEY_EXPENSES_STORAGE_KEY,
  MONEY_GOALS_STORAGE_KEY,
  MONEY_INCOMES_STORAGE_KEY,
} from "@/lib/types/money";
import type { SleepEnergyLog } from "@/lib/types/sleep-energy";
import type {
  TrainingPlan,
  TrainingSuggestion,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types/training";
import type { WeeklyReviewGoal, WeeklyReviewGoalStatus } from "@/lib/types/weekly";
import {
  WEEKLY_REVIEW_GOALS_STORAGE_KEY,
  WEEKLY_REVIEW_QUESTION_STORAGE_KEY,
} from "@/lib/types/weekly";

const DAILY_TARGET = 4000;
const BODYWEIGHT_TARGET = 85;
const BENCH_TARGET_WEIGHT = 80;
const BENCH_TARGET_REPS = 5;
const MEALS_STORAGE_KEY = "masscoach:today-meals";
const WEIGHT_STORAGE_KEY = "masscoach:weight-logs";
const SLEEP_ENERGY_STORAGE_KEY = "masscoach:sleep-energy-logs";
const TRAINING_STORAGE_KEY = "masscoach:training-plans";
const WORKOUT_SESSIONS_STORAGE_KEY = "masscoach:workout-sessions";
const WORKOUT_SETS_STORAGE_KEY = "masscoach:workout-sets";
const TRAINING_SUGGESTIONS_STORAGE_KEY = "masscoach:training-suggestions";

type KcalReview = {
  dailyTotals: Map<string, number>;
  averageKcal: number | null;
  daysHitTarget: number;
  bestDay: string | null;
  worstDay: string | null;
  issue: string;
  target: string;
  daysBelow90: number;
};

type BenchReview = {
  currentBest: WorkoutSet | null;
  thisWeekBest: WorkoutSet | null;
  lastSessionSets: WorkoutSet[];
  estimated1rm: number | null;
  nextMiniGoal: string;
  progressed: boolean;
  stalled: boolean;
};

function id() {
  return crypto.randomUUID();
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function dateOnly(iso: string) {
  return iso ? iso.slice(0, 10) : "";
}

function inRange(iso: string, range: WeekRange) {
  if (!iso) return false;
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return false;
  return time >= range.start.getTime() && time <= range.end.getTime();
}

function avg(values: number[]) {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function activeMoneyGoal(goals: MoneyGoal[]) {
  return goals.find((goal) => goal.status === "active") ?? goals[0] ?? null;
}

function activeTrainingPlan(plans: TrainingPlan[]) {
  return plans.find((plan) => plan.is_active) ?? plans[0] ?? null;
}

function getMoneyProgress(goal: MoneyGoal | null) {
  if (!goal || goal.target_amount <= 0) return 0;
  return Math.min(100, (goal.current_amount / goal.target_amount) * 100);
}

function groupKcal(meals: Meal[], range: WeekRange): KcalReview {
  const totals = new Map<string, number>();

  meals.filter((meal) => inRange(meal.logged_at, range)).forEach((meal) => {
    const day = dateOnly(meal.logged_at);
    totals.set(day, (totals.get(day) ?? 0) + meal.total_kcal);
  });

  const entries = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  const values = entries.map((entry) => entry[1]);
  const averageKcal = avg(values);
  const daysHitTarget = values.filter((value) => value >= DAILY_TARGET).length;
  const daysBelow90 = values.filter((value) => value < DAILY_TARGET * 0.9).length;
  const best = entries[0];
  const worst = [...entries].sort((a, b) => a[1] - b[1])[0];

  let issue = "brak danych kcal";
  let target = "4000 kcal minimum 5/7 dni";
  if (averageKcal !== null && averageKcal >= DAILY_TARGET * 0.95) {
    issue = "Dobrze trafiasz kcal.";
    target = "Utrzymaj 4000 kcal minimum 5/7 dni.";
  } else if (averageKcal !== null && averageKcal >= DAILY_TARGET * 0.85) {
    issue = "Blisko, ale kilka dni zaniża średnią.";
    target = "Pierwsze 2000 kcal do 15:00.";
  } else if (averageKcal !== null) {
    issue = "Za mało kcal jak na masę — priorytet to wcześniejsze posiłki.";
    target = "Stały posiłek 700–1000 kcal rano + dobicie po treningu.";
  }

  return {
    dailyTotals: totals,
    averageKcal,
    daysHitTarget,
    bestDay: best ? `${best[0]} — ${Math.round(best[1])} kcal` : null,
    worstDay: worst ? `${worst[0]} — ${Math.round(worst[1])} kcal` : null,
    issue,
    target,
    daysBelow90,
  };
}

function getWeightAverage(logs: WeightLog[], range: WeekRange) {
  const weekLogs = logs.filter((log) => inRange(`${log.logged_at}T12:00:00`, range));
  const average = avg(weekLogs.map((log) => log.weight_kg));
  const latest =
    [...logs].sort((a, b) => (b.logged_at ?? "").localeCompare(a.logged_at ?? ""))[0] ??
    null;
  return { weekLogs, average, latest };
}

function getBodyweightStatus(change: number | null, averageKcal: number | null, count: number) {
  if (count < 3) return "Za mało ważeń — loguj wagę minimum 3x w tygodniu.";
  if (change !== null && change >= 0.25 && change <= 0.5) return "Masa idzie dobrym tempem.";
  if (change !== null && change < 0.1 && averageKcal !== null && averageKcal < DAILY_TARGET * 0.9) {
    return "Masa stoi, najpierw dobijaj kcal regularniej.";
  }
  if (change !== null && change > 0.7) return "Masa rośnie szybko — obserwuj brzuch, trawienie i jakość.";
  return "Masa wymaga więcej danych i regularnych pomiarów.";
}

function getBenchSets(sets: WorkoutSet[]) {
  return sets.filter((set) => (set.exercise_name ?? "").toLowerCase().includes("bench"));
}

function setScore(set: WorkoutSet) {
  return (set.weight_kg ?? 0) * 100 + (set.reps ?? 0);
}

function getBenchReview(sets: WorkoutSet[], sessions: WorkoutSession[], range: WeekRange): BenchReview {
  const benchSets = getBenchSets(sets).filter((set) => set.weight_kg && set.reps);
  const weekSessionIds = new Set(sessions.filter((session) => inRange(session.completed_at, range)).map((session) => session.id));
  const weekBenchSets = benchSets.filter((set) => weekSessionIds.has(set.session_id));
  const currentBest = [...benchSets].sort((a, b) => setScore(b) - setScore(a))[0] ?? null;
  const thisWeekBest = [...weekBenchSets].sort((a, b) => setScore(b) - setScore(a))[0] ?? null;
  const lastBenchSessionId = [...weekBenchSets].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0]?.session_id;
  const lastSessionSets = lastBenchSessionId
    ? weekBenchSets.filter((set) => set.session_id === lastBenchSessionId).sort((a, b) => a.set_order - b.set_order)
    : [];
  const estimated1rm =
    currentBest?.weight_kg && currentBest.reps
      ? currentBest.weight_kg * (1 + currentBest.reps / 30)
      : null;
  const progressed = Boolean(thisWeekBest && currentBest && thisWeekBest.id === currentBest.id);
  const repsDrop =
    lastSessionSets.length >= 2 &&
    (lastSessionSets[0].reps ?? 0) - (lastSessionSets[lastSessionSets.length - 1].reps ?? 0) >= 2;
  const allTopRange = lastSessionSets.length > 0 && lastSessionSets.every((set) => (set.reps ?? 0) >= 5);
  const avgRir = avg(lastSessionSets.map((set) => set.rir).filter((rir): rir is number => rir != null));

  let nextMiniGoal = "brak danych bench — zaloguj ławę w treningu";
  if (currentBest?.weight_kg && currentBest.reps) {
    if (allTopRange && avgRir !== null && avgRir >= 1 && avgRir <= 3) {
      nextMiniGoal = `+2.5 kg next session, jeśli technika zostaje czysta.`;
    } else if ((currentBest.rir ?? 3) === 0 || repsDrop) {
      nextMiniGoal = `zostań na ${currentBest.weight_kg} kg i zrób więcej powtórzeń`;
    } else if (currentBest.weight_kg >= 65 && currentBest.reps >= 4) {
      nextMiniGoal = `${currentBest.weight_kg} kg x 5 clean albo ${currentBest.weight_kg} kg 5/5/5`;
    } else {
      nextMiniGoal = `${currentBest.weight_kg} kg x ${Math.min((currentBest.reps ?? 0) + 1, 5)}`;
    }
  }

  return {
    currentBest,
    thisWeekBest,
    lastSessionSets,
    estimated1rm,
    nextMiniGoal,
    progressed,
    stalled: benchSets.length >= 3 && !progressed,
  };
}

function getTrainingStats(
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  suggestions: TrainingSuggestion[],
  plan: TrainingPlan | null,
  range: WeekRange,
) {
  const weekSessions = sessions.filter((session) => inRange(session.completed_at, range));
  const weekSessionIds = new Set(weekSessions.map((session) => session.id));
  const weekSets = sets.filter((set) => weekSessionIds.has(set.session_id));
  const averageRir = avg(weekSets.map((set) => set.rir).filter((rir): rir is number => rir != null));
  const rirZeroSets = weekSets.filter((set) => set.rir != null && set.rir <= 0).length;
  const plannedWorkouts = plan ? Math.max(3, plan.days.length) : 3;
  const pendingSuggestions = suggestions.filter((suggestion) => suggestion.status_state === "pending");

  return {
    weekSessions,
    weekSets,
    averageRir,
    rirZeroSets,
    plannedWorkouts,
    pendingSuggestions,
    progressed: pendingSuggestions.filter((suggestion) => suggestion.status === "progressing").length,
    stalled: pendingSuggestions.filter((suggestion) => suggestion.status === "stalled").length,
  };
}

function getMoneyStats(
  goals: MoneyGoal[],
  incomes: MoneyIncome[],
  actions: MoneyAction[],
  expenses: MoneyExpense[],
  range: WeekRange,
) {
  const goal = activeMoneyGoal(goals);
  const weekIncomes = incomes.filter((income) => inRange(income.earned_at, range));
  const monthStart = new Date(range.start.getFullYear(), range.start.getMonth(), 1);
  const monthIncomes = incomes.filter((income) => new Date(income.earned_at).getTime() >= monthStart.getTime());
  const weekActions = actions.filter((action) => inRange(action.done_at, range));
  const pipelineValue = actions
    .filter((action) => action.status === "planned" || action.status === "done")
    .reduce((total, action) => total + (action.expected_value ?? action.actual_value ?? 0), 0);
  const paidValue = weekActions
    .filter((action) => action.status === "paid")
    .reduce((total, action) => total + (action.actual_value ?? action.expected_value ?? 0), 0);
  const impulse = expenses
    .filter((expense) => expense.is_impulse && inRange(expense.spent_at, range))
    .reduce((total, expense) => total + expense.amount, 0);
  const next100 = goal ? Math.ceil((goal.current_amount + 1) / 100) * 100 : null;

  return {
    goal,
    incomeWeek: sum(weekIncomes.map((income) => income.amount)),
    incomeMonth: sum(monthIncomes.map((income) => income.amount)),
    actionsWeek: weekActions.length,
    pipelineValue,
    paidValue,
    impulse,
    next100,
    amountToNext100: goal && next100 ? Math.max(0, next100 - goal.current_amount) : null,
    progress: getMoneyProgress(goal),
  };
}

function getSleepStats(logs: SleepEnergyLog[], range: WeekRange, previous: WeekRange) {
  const weekLogs = logs.filter((log) => inRange(`${log.logged_at}T12:00:00`, range));
  const previousLogs = logs.filter((log) => inRange(`${log.logged_at}T12:00:00`, previous));
  const avgSleep = avg(weekLogs.map((log) => log.sleep_hours));
  const prevAvgSleep = avg(previousLogs.map((log) => log.sleep_hours));
  const energyValues = weekLogs.map((log) => log.workout_energy_rating ?? log.morning_energy_rating);
  const avgEnergy = avg(energyValues);
  const lowEnergyDays = energyValues.filter((value) => value <= 2).length;
  const best = [...weekLogs].sort((a, b) => b.sleep_hours - a.sleep_hours)[0];
  const worst = [...weekLogs].sort((a, b) => a.sleep_hours - b.sleep_hours)[0];
  const status =
    avgSleep === null
      ? "brak danych snu"
      : avgSleep >= 7
        ? "Sen wspiera progres."
        : avgSleep >= 6
          ? "Sen okej, ale może być lepiej."
          : "Sen prawdopodobnie blokuje energię, apetyt i progres.";

  return {
    weekLogs,
    avgSleep,
    prevAvgSleep,
    avgEnergy,
    lowEnergyDays,
    bestSleepDay: best ? `${best.logged_at} — ${best.sleep_hours}h` : "brak danych snu",
    worstSleepDay: worst ? `${worst.logged_at} — ${worst.sleep_hours}h` : "brak danych snu",
    status,
    improved: avgSleep !== null && prevAvgSleep !== null && avgSleep > prevAvgSleep,
  };
}

function minutesText(value: number | null) {
  if (value === null) return "brak danych";
  const rounded = Math.round(value);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return hours > 0 ? `${hours}h ${minutes}min` : `${minutes} min`;
}

function getMostCommon(values: string[]) {
  if (values.length === 0) return "brak danych";
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function getDigitalStats(
  logs: DigitalLog[],
  sessions: DigitalScrollSession[],
  settings: DigitalSettings,
  range: WeekRange,
  previous: WeekRange,
) {
  const weekLogs = logs.filter((log) => inRange(`${log.log_date}T12:00:00`, range));
  const previousLogs = logs.filter((log) => inRange(`${log.log_date}T12:00:00`, previous));
  const weekSessions = sessions.filter((session) => inRange(session.started_at, range));
  const avgScreen = avg(
    weekLogs
      .map((log) => log.total_screen_time_minutes)
      .filter((value): value is number => value !== null),
  );
  const avgSocial = avg(
    weekLogs
      .map((log) => log.social_scroll_minutes)
      .filter((value): value is number => value !== null),
  );
  const prevAvgSocial = avg(
    previousLogs
      .map((log) => log.social_scroll_minutes)
      .filter((value): value is number => value !== null),
  );
  const latest = [...weekLogs].sort((a, b) => b.log_date.localeCompare(a.log_date))[0] ?? null;
  const replacementActions = weekSessions.filter((session) => session.was_replaced).length;
  const recoveredTime =
    weekLogs.reduce((total, log) => total + (log.recovered_minutes ?? 0), 0) +
    weekSessions
      .filter((session) => session.was_replaced)
      .reduce((total, session) => total + (session.duration_minutes ?? 10), 0);
  const recentSocial = [...logs]
    .sort((a, b) => a.log_date.localeCompare(b.log_date))
    .slice(-3)
    .map((log) => log.social_scroll_minutes ?? 0);
  const risingThreeDays =
    recentSocial.length === 3 && recentSocial[0] < recentSocial[1] && recentSocial[1] < recentSocial[2];
  const score = calculateDigitalLockInScore({
    total_screen_time_today: latest?.total_screen_time_minutes ?? null,
    social_scroll_minutes_today: latest?.social_scroll_minutes ?? null,
    night_scroll: latest?.night_scroll ?? false,
    morning_scroll: latest?.morning_scroll ?? false,
    urge_rating: latest?.urge_rating ?? null,
    replacement_actions_today: weekSessions.filter(
      (session) => latest && session.started_at.slice(0, 10) === latest.log_date && session.was_replaced,
    ).length,
    recovered_minutes_today: latest?.recovered_minutes ?? 0,
    recovered_minutes_week: recoveredTime,
    social_scroll_rising_three_days: risingThreeDays,
    social_scroll_trend_down:
      avgSocial !== null && prevAvgSocial !== null && avgSocial < prevAvgSocial,
    user_social_limit_minutes: settings.social_scroll_limit_minutes,
  });
  const mainTrigger = getMostCommon(
    weekLogs
      .map((log) => log.main_trigger)
      .filter((value): value is NonNullable<typeof value> => Boolean(value))
      .map((value) => triggerLabels[value]),
  );
  const bestReplacement = getMostCommon(
    weekSessions
      .map((session) => session.replacement_action)
      .filter((value): value is string => Boolean(value)),
  );
  const streaks = buildDigitalStreaks(logs, sessions, settings.social_scroll_limit_minutes);

  return {
    avgScreen,
    avgSocial,
    bestReplacement,
    mainTrigger,
    morningScrollDays: weekLogs.filter((log) => log.morning_scroll).length,
    nightScrollDays: weekLogs.filter((log) => log.night_scroll).length,
    recoveredTime,
    replacementActions,
    score,
    socialDown: avgSocial !== null && prevAvgSocial !== null && avgSocial < prevAvgSocial,
    streaks,
    weekLogs,
    weekSessions,
  };
}

function formatSet(set: WorkoutSet | null) {
  if (!set?.weight_kg || !set.reps) return "brak danych";
  return `${set.weight_kg} kg x ${set.reps}${set.rir !== null ? ` @ RIR ${set.rir}` : ""}`;
}

function statusPill(status: "on_track" | "slow" | "stuck" | "needs_data") {
  return status === "on_track"
    ? "bg-accent/15 text-accent"
    : status === "slow"
      ? "bg-amber-300/15 text-amber-100"
      : status === "stuck"
        ? "bg-red-500/15 text-red-200"
        : "bg-white/10 text-slate-300";
}

function buildContext(input: {
  range: WeekRange;
  score: WeeklyScore;
  currentWeight: number | null;
  weightAverage: number | null;
  previousWeightAverage: number | null;
  weightChange: number | null;
  bodyweightStatus: string;
  kcal: KcalReview;
  training: ReturnType<typeof getTrainingStats>;
  bench: BenchReview;
  money: ReturnType<typeof getMoneyStats>;
  sleep: ReturnType<typeof getSleepStats>;
  digital: ReturnType<typeof getDigitalStats>;
  streaks: WeeklyStreak[];
  wins: string[];
  problems: WeeklyProblem[];
  nextWeekGoals: WeeklyReviewGoal[];
  question: string;
}) {
  const currentMoney = input.money.goal?.current_amount ?? null;
  const moneyTarget = input.money.goal?.target_amount ?? 10000;
  const remainingTo85 = input.currentWeight !== null ? BODYWEIGHT_TARGET - input.currentWeight : null;
  const planText =
    input.nextWeekGoals.length > 0
      ? input.nextWeekGoals.slice(0, 7).map((goal) => `- [${goal.status === "done" ? "x" : " "}] ${goal.title}`).join("\n")
      : "brak planu";

  return [
    "Subject: Weekly Review / Lifemaxx",
    "",
    `Week: ${input.range.label}`,
    "",
    "Main goals:",
    `- Bodyweight goal: ${input.currentWeight !== null ? `${input.currentWeight.toFixed(1)} kg` : "brak danych"} / 85 kg`,
    `- Bench goal: ${formatSet(input.bench.currentBest)} -> 80 kg x 5`,
    `- Money goal: ${currentMoney !== null ? currentMoney.toFixed(0) : "brak danych"} / ${moneyTarget.toFixed(0)} PLN`,
    `- Kcal target: ${DAILY_TARGET} kcal/day`,
    "",
    "Weekly score:",
    `- Score: ${input.score.score}/100`,
    `- Status: ${input.score.label}`,
    `- Biggest win: ${input.score.biggest_win}`,
    `- Biggest bottleneck: ${input.score.biggest_bottleneck}`,
    `- Next week focus: ${input.score.next_week_focus}`,
    "",
    "Mass / Bodyweight:",
    `- Average weight this week: ${input.weightAverage !== null ? `${input.weightAverage.toFixed(1)} kg` : "brak danych"}`,
    `- Previous week average: ${input.previousWeightAverage !== null ? `${input.previousWeightAverage.toFixed(1)} kg` : "brak danych"}`,
    `- Weekly change: ${input.weightChange !== null ? `${input.weightChange >= 0 ? "+" : ""}${input.weightChange.toFixed(1)} kg` : "brak danych"}`,
    `- Remaining to 85 kg: ${remainingTo85 !== null ? `${remainingTo85.toFixed(1)} kg` : "brak danych"}`,
    `- Status: ${input.bodyweightStatus}`,
    "",
    "Nutrition:",
    `- Average kcal: ${input.kcal.averageKcal !== null ? Math.round(input.kcal.averageKcal) : "brak danych kcal"}`,
    `- Target kcal: ${DAILY_TARGET}`,
    `- Days hit target: ${input.kcal.daysHitTarget}/7`,
    `- Best kcal day: ${input.kcal.bestDay ?? "brak danych kcal"}`,
    `- Worst kcal day: ${input.kcal.worstDay ?? "brak danych kcal"}`,
    `- Main nutrition issue: ${input.kcal.issue}`,
    "",
    "Training:",
    `- Workouts completed: ${input.training.weekSessions.length}`,
    `- Planned workouts: ${input.training.plannedWorkouts}`,
    `- Average RIR: ${input.training.averageRir !== null ? input.training.averageRir.toFixed(1) : "brak treningów"}`,
    `- Exercises progressed: ${input.training.progressed}`,
    `- Exercises stalled: ${input.training.stalled}`,
    `- Pending suggestions: ${input.training.pendingSuggestions.slice(0, 5).map((item) => item.suggestion_text).join("; ") || "brak"}`,
    "",
    "Bench Press:",
    `- Target: 80 kg x 5`,
    `- Current best: ${formatSet(input.bench.currentBest)}`,
    `- This week best: ${formatSet(input.bench.thisWeekBest)}`,
    `- Last bench session: ${
      input.bench.lastSessionSets.length > 0
        ? input.bench.lastSessionSets.map(formatSet).join(", ")
        : "brak danych"
    }`,
    `- Estimated 1RM: ${input.bench.estimated1rm !== null ? `${input.bench.estimated1rm.toFixed(1)} kg` : "brak danych"}`,
    `- Next mini goal: ${input.bench.nextMiniGoal}`,
    "",
    "Money:",
    `- Current goal progress: ${currentMoney !== null ? currentMoney.toFixed(0) : "brak danych money"}/${moneyTarget.toFixed(0)} PLN`,
    `- Income this week: ${input.money.incomeWeek.toFixed(0)} PLN`,
    `- Money actions this week: ${input.money.actionsWeek}`,
    `- Pipeline value: ${input.money.pipelineValue.toFixed(0)} PLN`,
    `- Next 100 PLN target: ${input.money.next100 !== null ? `${input.money.next100} PLN` : "brak danych money"}`,
    `- Money lock-in status: ${input.money.actionsWeek >= 5 ? "momentum" : "needs action"}`,
    "",
    "Sleep / Energy:",
    `- Average sleep: ${input.sleep.avgSleep !== null ? `${input.sleep.avgSleep.toFixed(1)}h` : "brak danych snu"}`,
    `- Average energy: ${input.sleep.avgEnergy !== null ? `${input.sleep.avgEnergy.toFixed(1)}/5` : "brak danych snu"}`,
    `- Low energy days: ${input.sleep.lowEnergyDays}`,
    `- Sleep status: ${input.sleep.status}`,
    "",
    "Digital / Scroll Control:",
    `- Average screen time: ${minutesText(input.digital.avgScreen)}`,
    `- Average social scroll: ${minutesText(input.digital.avgSocial)}`,
    `- Night scroll days: ${input.digital.nightScrollDays}`,
    `- Morning scroll days: ${input.digital.morningScrollDays}`,
    `- Replacement actions: ${input.digital.replacementActions}`,
    `- Recovered time: ${minutesText(input.digital.recoveredTime)}`,
    `- Digital score: ${input.digital.score.score}/100 (${input.digital.score.label})`,
    `- Main trigger: ${input.digital.mainTrigger}`,
    `- Best replacement: ${input.digital.bestReplacement}`,
    "",
    "Streaks:",
    input.streaks.map((streak) => `${streak.name}: ${streak.value} ${streak.unit} — ${streak.message}`).join("\n") ||
      "brak danych do streaków",
    "",
    "Biggest wins:",
    input.wins.slice(0, 5).map((win) => `- ${win}`).join("\n"),
    "",
    "Biggest problems:",
    input.problems.slice(0, 5).map((problem) => `- ${problem.title}: ${problem.reason} Fix: ${problem.fix}`).join("\n"),
    "",
    "Next week plan:",
    planText,
    "",
    "Moje pytanie:",
    input.question || "oceń tydzień i powiedz, co poprawić",
    "",
    "Chcę progresować w masie, sile i money lock-in. Moje główne cele to: 85 kg masy, ława 80 kg x 5 i cel finansowy. Przeanalizuj ten tydzień konkretnie:",
    "1. czy idę w dobrą stronę,",
    "2. co najbardziej blokuje progres,",
    "3. co było największą wygraną,",
    "4. czy kcal i masa są dobrze prowadzone,",
    "5. czy plan na ławę ma sens,",
    "6. czy money actions dają progres,",
    "7. jakie 3–5 rzeczy mam zrobić w następnym tygodniu.",
  ].join("\n");
}

export function WeeklyReviewDashboard() {
  const [mode, setMode] = useState<WeekMode>("current");
  const [meals, setMeals] = useState<Meal[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepEnergyLog[]>([]);
  const [trainingPlans, setTrainingPlans] = useState<TrainingPlan[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [workoutSets, setWorkoutSets] = useState<WorkoutSet[]>([]);
  const [trainingSuggestions, setTrainingSuggestions] = useState<TrainingSuggestion[]>([]);
  const [moneyGoals, setMoneyGoals] = useState<MoneyGoal[]>([]);
  const [moneyIncomes, setMoneyIncomes] = useState<MoneyIncome[]>([]);
  const [moneyActions, setMoneyActions] = useState<MoneyAction[]>([]);
  const [moneyExpenses, setMoneyExpenses] = useState<MoneyExpense[]>([]);
  const [digitalLogs, setDigitalLogs] = useState<DigitalLog[]>([]);
  const [digitalSessions, setDigitalSessions] = useState<DigitalScrollSession[]>([]);
  const [digitalSettings, setDigitalSettings] = useState<DigitalSettings>(
    DEFAULT_DIGITAL_SETTINGS,
  );
  const [question, setQuestion] = useState("");
  const [goals, setGoals] = useState<WeeklyReviewGoal[]>([]);
  const [newGoal, setNewGoal] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setMeals(loadLocal(MEALS_STORAGE_KEY, [] as Meal[]));
    setWeightLogs(loadLocal(WEIGHT_STORAGE_KEY, [] as WeightLog[]));
    setSleepLogs(loadLocal(SLEEP_ENERGY_STORAGE_KEY, [] as SleepEnergyLog[]));
    setTrainingPlans(loadLocal(TRAINING_STORAGE_KEY, [] as TrainingPlan[]));
    setWorkoutSessions(loadLocal(WORKOUT_SESSIONS_STORAGE_KEY, [] as WorkoutSession[]));
    setWorkoutSets(loadLocal(WORKOUT_SETS_STORAGE_KEY, [] as WorkoutSet[]));
    setTrainingSuggestions(
      loadLocal(TRAINING_SUGGESTIONS_STORAGE_KEY, [] as TrainingSuggestion[]),
    );
    setMoneyGoals(loadLocal(MONEY_GOALS_STORAGE_KEY, [] as MoneyGoal[]));
    setMoneyIncomes(loadLocal(MONEY_INCOMES_STORAGE_KEY, [] as MoneyIncome[]));
    setMoneyActions(loadLocal(MONEY_ACTIONS_STORAGE_KEY, [] as MoneyAction[]));
    setMoneyExpenses(loadLocal(MONEY_EXPENSES_STORAGE_KEY, [] as MoneyExpense[]));
    setDigitalLogs(loadLocal(DIGITAL_LOGS_STORAGE_KEY, [] as DigitalLog[]));
    setDigitalSessions(loadLocal(DIGITAL_SESSIONS_STORAGE_KEY, [] as DigitalScrollSession[]));
    setDigitalSettings(loadLocal(DIGITAL_SETTINGS_STORAGE_KEY, DEFAULT_DIGITAL_SETTINGS));
    setQuestion(loadLocal(WEEKLY_REVIEW_QUESTION_STORAGE_KEY, ""));
    setGoals(loadLocal(WEEKLY_REVIEW_GOALS_STORAGE_KEY, [] as WeeklyReviewGoal[]));
  }, []);

  const range = getWeekRange(mode);
  const previousRange = getWeekRange("previous", range.start);
  const kcal = useMemo(() => groupKcal(meals, range), [meals, range]);
  const { weekLogs, average: weightAverage, latest } = useMemo(
    () => getWeightAverage(weightLogs, range),
    [range, weightLogs],
  );
  const { average: previousWeightAverage } = useMemo(
    () => getWeightAverage(weightLogs, previousRange),
    [previousRange, weightLogs],
  );
  const weightChange =
    weightAverage !== null && previousWeightAverage !== null
      ? weightAverage - previousWeightAverage
      : null;
  const bodyweightStatus = getBodyweightStatus(weightChange, kcal.averageKcal, weekLogs.length);
  const plan = activeTrainingPlan(trainingPlans);
  const training = useMemo(
    () => getTrainingStats(workoutSessions, workoutSets, trainingSuggestions, plan, range),
    [plan, range, trainingSuggestions, workoutSessions, workoutSets],
  );
  const bench = useMemo(
    () => getBenchReview(workoutSets, workoutSessions, range),
    [range, workoutSessions, workoutSets],
  );
  const money = useMemo(
    () => getMoneyStats(moneyGoals, moneyIncomes, moneyActions, moneyExpenses, range),
    [moneyActions, moneyExpenses, moneyGoals, moneyIncomes, range],
  );
  const sleep = useMemo(
    () => getSleepStats(sleepLogs, range, previousRange),
    [previousRange, range, sleepLogs],
  );
  const digital = useMemo(
    () => getDigitalStats(digitalLogs, digitalSessions, digitalSettings, range, previousRange),
    [digitalLogs, digitalSessions, digitalSettings, previousRange, range],
  );
  const streaks = useMemo(
    () =>
      buildWeeklyStreaks({
        daily_kcal_totals: kcal.dailyTotals,
        money_action_days: new Set(
          moneyActions
            .filter((action) => inRange(action.done_at, range))
            .map((action) => dateOnly(action.done_at)),
        ),
        sleep_days_7h: new Set(
          sleep.weekLogs.filter((log) => log.sleep_hours >= 7).map((log) => log.logged_at),
        ),
        target_calories: DAILY_TARGET,
        weight_log_days: new Set(weekLogs.map((log) => log.logged_at)),
        workout_weeks_completed:
          training.weekSessions.length >= training.plannedWorkouts && training.plannedWorkouts > 0
            ? 1
            : 0,
      }),
    [kcal.dailyTotals, moneyActions, range, sleep.weekLogs, training, weekLogs],
  );
  const weeklyScore = calculateWeeklyScore({
    average_kcal: kcal.averageKcal,
    average_sleep_hours: sleep.avgSleep,
    bench_progressed: bench.progressed,
    impulse_spending_high: money.impulse > money.incomeWeek && money.impulse > 0,
    income_this_week: money.incomeWeek,
    missing_log_days: Math.max(0, 7 - kcal.dailyTotals.size),
    money_actions_this_week: money.actionsWeek,
    planned_workouts: training.plannedWorkouts,
    streak_maintained: streaks.some((streak) => streak.status === "active"),
    target_calories: DAILY_TARGET,
    weight_change_kg: weightChange,
    workouts_completed: training.weekSessions.length,
  });
  const baseWins = getBiggestWins({
    bench_progressed: bench.progressed,
    best_kcal_day: kcal.bestDay,
    income_this_week: money.incomeWeek,
    money_actions_this_week: money.actionsWeek,
    sleep_improved: sleep.improved,
    weight_change_kg: weightChange,
    workouts_completed: training.weekSessions.length,
  });
  const digitalWins = [
    ...digital.streaks
      .filter((streak) => streak.name === "No night scroll" && streak.value > 0)
      .map((streak) => `No night scroll streak: ${streak.value} days`),
    ...(digital.replacementActions >= 3
      ? [`Zamieniles scroll na action ${digital.replacementActions} razy`]
      : []),
    ...(digital.socialDown ? ["Social scroll down this week"] : []),
  ];
  const wins = [...digitalWins, ...baseWins].slice(0, 5);
  const baseProblems = getBiggestProblems({
    average_kcal: kcal.averageKcal,
    average_sleep: sleep.avgSleep,
    bench_stalled: bench.stalled,
    days_below_kcal: kcal.daysBelow90,
    evening_kcal_problem: kcal.daysBelow90 >= 2,
    money_actions_this_week: money.actionsWeek,
    rir_zero_sets: training.rirZeroSets,
    target_calories: DAILY_TARGET,
    weight_logs_count: weekLogs.length,
  });
  const digitalProblems: WeeklyProblem[] = [
    ...(digital.nightScrollDays >= 3
      ? [
          {
            title: "Night scroll",
            reason: "Scroll przed snem moze psuc sen i regeneracje.",
            fix: "Cel: no night scroll 3/7 dni.",
          },
        ]
      : []),
    ...(digital.avgSocial !== null && digital.avgSocial > 180
      ? [
          {
            title: "Social scroll high",
            reason: `Srednio ${minutesText(digital.avgSocial)} social scroll dziennie.`,
            fix: "Zamien 10 min scrolla na meal, training prep albo money action.",
          },
        ]
      : []),
    ...(digital.avgSocial !== null && digital.avgSocial > 120 && money.actionsWeek === 0
      ? [
          {
            title: "Scroll wypiera money actions",
            reason: "Duzo scrolla i brak dzialan zarobkowych w tygodniu.",
            fix: "Zrob 1 money action before social przez 3 dni.",
          },
        ]
      : []),
    ...(digital.avgSocial !== null &&
    digital.avgSocial > 120 &&
    kcal.averageKcal !== null &&
    kcal.averageKcal < DAILY_TARGET * 0.9
      ? [
          {
            title: "Scroll moze wypierac jedzenie",
            reason: "Kcal nisko, a social scroll wysoki.",
            fix: "Najpierw posilek 500-800 kcal, potem social.",
          },
        ]
      : []),
  ];
  const problems = [...digitalProblems, ...baseProblems].slice(0, 5);
  const activeWeeklyGoals = goals.filter((goal) => goal.week_start === range.week_start);
  const suggestedGoals = [
    kcal.averageKcal === null || kcal.averageKcal < DAILY_TARGET * 0.95
      ? "4000 kcal minimum 5/7 dni"
      : "Utrzymaj 4000 kcal i nie nadrabiaj wszystkiego wieczorem",
    "Waga: minimum 3 pomiary rano",
    bench.nextMiniGoal.startsWith("brak") ? "Bench: zaloguj serię roboczą" : `Bench: ${bench.nextMiniGoal}`,
    money.actionsWeek < 5 ? "Money: minimum 5 money actions" : "Money: domknij następne 100 PLN",
    sleep.avgSleep === null || sleep.avgSleep < 7 ? "Sleep: 7h minimum 3 noce" : "Sleep: utrzymaj 7h+",
  ];
  suggestedGoals.push(
    digital.nightScrollDays >= 2
      ? "Digital: no night scroll 3/7 dni"
      : digital.avgSocial !== null && digital.avgSocial > digitalSettings.social_scroll_limit_minutes
        ? "Digital: social scroll ponizej 2h przez 4/7 dni"
        : "Digital: replacement action minimum 3 razy",
  );
  const suggestedCategories: WeeklyReviewGoal["category"][] = [
    "nutrition",
    "bodyweight",
    "training",
    "money",
    "sleep",
    "custom",
  ];
  const displayedGoals =
    activeWeeklyGoals.length > 0
      ? activeWeeklyGoals
      : suggestedGoals.map((title, index) => ({
          id: `suggested-${index}`,
          week_start: range.week_start,
          title,
          category: suggestedCategories[index] ?? "custom",
          status: "todo" as WeeklyReviewGoalStatus,
          created_at: new Date().toISOString(),
        }));
  function persistGoals(next: WeeklyReviewGoal[]) {
    setGoals(next);
    saveLocal(WEEKLY_REVIEW_GOALS_STORAGE_KEY, next);
  }

  function toggleGoal(goal: WeeklyReviewGoal) {
    if (goal.id.startsWith("suggested-")) {
      const saved = {
        ...goal,
        id: id(),
        status: "done" as WeeklyReviewGoalStatus,
        created_at: new Date().toISOString(),
      };
      persistGoals([saved, ...goals]);
      return;
    }

    persistGoals(
      goals.map((item) =>
        item.id === goal.id
          ? { ...item, status: item.status === "done" ? "todo" : "done" }
          : item,
      ),
    );
  }

  function addGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newGoal.trim()) return;
    persistGoals([
      {
        id: id(),
        week_start: range.week_start,
        title: newGoal.trim(),
        category: "custom",
        status: "todo",
        created_at: new Date().toISOString(),
      },
      ...goals,
    ]);
    setNewGoal("");
  }

  function updateQuestion(value: string) {
    setQuestion(value);
    saveLocal(WEEKLY_REVIEW_QUESTION_STORAGE_KEY, value);
  }

  async function copyWeeklyContext() {
    const context = buildContext({
      bench,
      bodyweightStatus,
      currentWeight: latest?.weight_kg ?? null,
      digital,
      kcal,
      money,
      nextWeekGoals: displayedGoals,
      previousWeightAverage,
      problems,
      question,
      range,
      score: weeklyScore,
      sleep,
      streaks,
      training,
      weightAverage,
      weightChange,
      wins,
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Weekly Review — wklej do ChatGPT");
    } catch {
      setMessage("Nie udało się skopiować Weekly Review. Sprawdź uprawnienia schowka.");
    }
  }

  const bodyweightProgress =
    latest?.weight_kg && latest.weight_kg > 0
      ? Math.min(100, (latest.weight_kg / BODYWEIGHT_TARGET) * 100)
      : 0;
  const benchProgress =
    bench.currentBest?.weight_kg && bench.currentBest.reps
      ? Math.min(100, (bench.currentBest.weight_kg / BENCH_TARGET_WEIGHT) * 100)
      : 0;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 px-4 pb-28 pt-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">
          Local weekly coach — no API cost
        </p>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-normal">Weekly Review</h1>
            <p className="mt-1 text-sm text-slate-400">{range.label}</p>
          </div>
          <div className="grid grid-cols-2 rounded-lg border border-white/10 bg-muted p-1 text-xs">
            {(["current", "previous"] as WeekMode[]).map((item) => (
              <button
                className={`rounded-md px-2 py-2 font-semibold ${
                  mode === item ? "bg-accent text-slate-950" : "text-slate-300"
                }`}
                key={item}
                onClick={() => setMode(item)}
                type="button"
              >
                {item === "current" ? "Current" : "Previous"}
              </button>
            ))}
          </div>
        </div>
      </header>

      {message ? (
        <div className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">
          {message}
        </div>
      ) : null}

      <Card className="space-y-4 border-accent/20 bg-gradient-to-br from-surface to-emerald-950/20">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Week Overview</p>
            <h2 className="mt-1 text-2xl font-bold">{weeklyScore.score}/100</h2>
          </div>
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-slate-950">
            {weeklyScore.label}
          </span>
        </div>
        <ProgressBar value={weeklyScore.score} />
        <p className="text-sm text-slate-300">{weeklyScore.message}</p>
        <div className="grid gap-2 text-sm">
          <ReviewLine label="Biggest win" value={weeklyScore.biggest_win} />
          <ReviewLine label="Bottleneck" value={weeklyScore.biggest_bottleneck} />
          <ReviewLine label="Next focus" value={weeklyScore.next_week_focus} />
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Main Goals Progress</h2>
        <GoalRow
          label="Bodyweight"
          value={`${latest?.weight_kg ? latest.weight_kg.toFixed(1) : "brak danych"} / 85 kg`}
          sub={`${latest?.weight_kg ? (BODYWEIGHT_TARGET - latest.weight_kg).toFixed(1) : "--"} kg remaining`}
          progress={bodyweightProgress}
          status={weekLogs.length >= 3 ? "on_track" : "needs_data"}
        />
        <GoalRow
          label="Bench Press"
          value={`${formatSet(bench.currentBest)} / 80 kg x 5`}
          sub={`Next mini goal: ${bench.nextMiniGoal}`}
          progress={benchProgress}
          status={bench.currentBest ? (bench.stalled ? "stuck" : "slow") : "needs_data"}
        />
        <GoalRow
          label="Money"
          value={`${money.goal ? money.goal.current_amount.toFixed(0) : "0"} / ${money.goal?.target_amount?.toFixed(0) ?? "10000"} PLN`}
          sub={`Income week: ${money.incomeWeek.toFixed(0)} PLN · actions ${money.actionsWeek}`}
          progress={money.progress}
          status={money.goal ? (money.actionsWeek >= 5 ? "on_track" : "slow") : "needs_data"}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Bodyweight / Mass Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Avg this week" value={weightAverage !== null ? `${weightAverage.toFixed(1)} kg` : "brak danych"} />
          <Stat label="Prev avg" value={previousWeightAverage !== null ? `${previousWeightAverage.toFixed(1)} kg` : "brak danych"} />
          <Stat label="Change" value={weightChange !== null ? `${weightChange >= 0 ? "+" : ""}${weightChange.toFixed(1)} kg` : "brak danych"} />
          <Stat label="Latest" value={latest ? `${latest.weight_kg.toFixed(1)} kg` : "brak danych"} />
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm text-slate-300">{bodyweightStatus}</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Nutrition Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Avg kcal" value={kcal.averageKcal !== null ? String(Math.round(kcal.averageKcal)) : "brak danych"} />
          <Stat label="Hit target" value={`${kcal.daysHitTarget}/7`} />
          <Stat label="Best day" value={kcal.bestDay ?? "brak danych kcal"} />
          <Stat label="Worst day" value={kcal.worstDay ?? "brak danych kcal"} />
        </div>
        <ReviewLine label="Issue" value={kcal.issue} />
        <ReviewLine label="Next target" value={kcal.target} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Training Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Completed" value={`${training.weekSessions.length}/${training.plannedWorkouts}`} />
          <Stat label="Avg RIR" value={training.averageRir !== null ? training.averageRir.toFixed(1) : "brak treningów"} />
          <Stat label="Progressed" value={String(training.progressed)} />
          <Stat label="Stalled" value={String(training.stalled)} />
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm text-slate-300">
          {training.weekSessions.length >= training.plannedWorkouts
            ? "Treningi dowiezione."
            : "Za mało treningów względem planu."}
        </p>
        {training.rirZeroSets >= 5 ? (
          <p className="rounded-lg border border-amber-300/20 bg-amber-300/10 p-3 text-sm text-amber-100">
            Dużo serii RIR 0 — może blokować regenerację.
          </p>
        ) : null}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Bench Goal Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Target" value={`${BENCH_TARGET_WEIGHT} kg x ${BENCH_TARGET_REPS}`} />
          <Stat label="Current best" value={formatSet(bench.currentBest)} />
          <Stat label="This week" value={formatSet(bench.thisWeekBest)} />
          <Stat label="Est. 1RM" value={bench.estimated1rm !== null ? `${bench.estimated1rm.toFixed(1)} kg` : "brak danych"} />
        </div>
        <ReviewLine label="Last bench" value={bench.lastSessionSets.length > 0 ? bench.lastSessionSets.map(formatSet).join(", ") : "brak danych"} />
        <ReviewLine label="Next mini goal" value={bench.nextMiniGoal} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Money Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Progress" value={`${money.goal?.current_amount?.toFixed(0) ?? "0"} / ${money.goal?.target_amount?.toFixed(0) ?? "10000"} PLN`} />
          <Stat label="Income week" value={money.incomeWeek.toFixed(0)} />
          <Stat label="Actions week" value={String(money.actionsWeek)} />
          <Stat label="Pipeline" value={money.pipelineValue.toFixed(0)} />
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm text-slate-300">
          {money.actionsWeek >= 5
            ? "Dobre momentum — robisz działania zarobkowe."
            : money.pipelineValue > 0 && money.paidValue === 0
              ? "Masz pipeline, teraz follow-up i domykanie."
              : "Brakuje działań zarobkowych — cel: minimum 5 działań."}
        </p>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Sleep / Energy Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Avg sleep" value={sleep.avgSleep !== null ? `${sleep.avgSleep.toFixed(1)}h` : "brak danych snu"} />
          <Stat label="Avg energy" value={sleep.avgEnergy !== null ? `${sleep.avgEnergy.toFixed(1)}/5` : "brak danych snu"} />
          <Stat label="Best sleep" value={sleep.bestSleepDay} />
          <Stat label="Low energy" value={String(sleep.lowEnergyDays)} />
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm text-slate-300">{sleep.status}</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Digital Review</h2>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Avg screen" value={minutesText(digital.avgScreen)} />
          <Stat label="Avg social" value={minutesText(digital.avgSocial)} />
          <Stat label="Night scroll days" value={String(digital.nightScrollDays)} />
          <Stat label="Morning scroll days" value={String(digital.morningScrollDays)} />
          <Stat label="Replacements" value={String(digital.replacementActions)} />
          <Stat label="Recovered" value={minutesText(digital.recoveredTime)} />
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Stat label="Digital score" value={`${digital.score.score}/100`} />
          <Stat label="Main trigger" value={digital.mainTrigger} />
        </div>
        <p className="rounded-lg bg-muted p-3 text-sm text-slate-300">
          {digital.weekLogs.length === 0
            ? "Brak danych Digital - loguj screen time kilka dni w tygodniu."
            : digital.score.next_action}
        </p>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Streaks</h2>
        <div className="grid gap-2">
          {streaks.map((streak) => (
            <div className="rounded-lg bg-muted p-3" key={streak.name}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{streak.name}</p>
                <span className="rounded-full bg-white/10 px-2 py-1 text-xs">
                  {streak.value} {streak.unit}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">{streak.message}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Biggest Wins</h2>
        <List items={wins} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Biggest Problems</h2>
        <div className="space-y-2">
          {problems.map((problem) => (
            <div className="rounded-lg bg-muted p-3" key={problem.title}>
              <p className="font-semibold">{problem.title}</p>
              <p className="mt-1 text-sm text-slate-400">{problem.reason}</p>
              <p className="mt-1 text-sm text-accent">{problem.fix}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Next Week Plan</h2>
        <div className="space-y-2">
          {displayedGoals.slice(0, 7).map((goal) => (
            <label className="flex min-h-12 items-center gap-3 rounded-lg bg-muted px-3 text-sm" key={goal.id}>
              <input
                checked={goal.status === "done"}
                onChange={() => toggleGoal(goal)}
                type="checkbox"
              />
              <span className={goal.status === "done" ? "text-slate-500 line-through" : ""}>
                {goal.title}
              </span>
            </label>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={addGoal}>
          <Input
            placeholder="Dodaj własny cel"
            value={newGoal}
            onChange={(event) => setNewGoal(event.target.value)}
          />
          <Button type="submit">Add</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">Copy Weekly Review context to ChatGPT</h2>
          <p className="text-sm text-slate-400">Bez API: kopiuj krótki, realny kontekst tygodnia.</p>
        </div>
        <Input
          placeholder="Moje pytanie, np. oceń tydzień i powiedz co poprawić"
          value={question}
          onChange={(event) => updateQuestion(event.target.value)}
        />
        <Button className="w-full" onClick={() => void copyWeeklyContext()} type="button">
          Copy Weekly Review context to ChatGPT
        </Button>
      </Card>

      <Link className="text-center text-sm font-semibold text-accent" href="/">
        Back to Today
      </Link>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 line-clamp-2 font-semibold">{value}</p>
    </div>
  );
}

function ReviewLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted p-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-100">{value}</p>
    </div>
  );
}

function GoalRow({
  label,
  value,
  sub,
  progress,
  status,
}: {
  label: string;
  value: string;
  sub: string;
  progress: number;
  status: "on_track" | "slow" | "stuck" | "needs_data";
}) {
  return (
    <div className="space-y-2 rounded-lg bg-muted p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{label}</p>
          <p className="mt-1 text-sm text-slate-300">{value}</p>
        </div>
        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${statusPill(status)}`}>
          {status}
        </span>
      </div>
      <ProgressBar value={progress} />
      <p className="text-xs text-slate-400">{sub}</p>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <p className="rounded-lg bg-muted p-3 text-sm text-slate-300" key={item}>
          {item}
        </p>
      ))}
    </div>
  );
}
