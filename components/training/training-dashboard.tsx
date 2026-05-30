"use client";

import { FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  buildTrainingChatGptContext,
  summarizeWorkoutSession,
} from "@/lib/training/build-training-chatgpt-context";
import { analyzeExerciseProgress } from "@/lib/training/progression-engine";
import { calculateReadinessScore } from "@/lib/training/readiness-score";
import type { TrainingWeightTrend } from "@/lib/training/readiness-score";
import type { DailySchedule, Meal, WeightLog } from "@/lib/types/domain";
import type { SleepEnergyLog } from "@/lib/types/sleep-energy";
import type {
  ProgressionSet,
  TrainingDay,
  TrainingExercise,
  TrainingPlan,
  TrainingSuggestion,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types/training";

const TRAINING_STORAGE_KEY = "masscoach:training-plans";
const WORKOUT_SESSIONS_STORAGE_KEY = "masscoach:workout-sessions";
const WORKOUT_SETS_STORAGE_KEY = "masscoach:workout-sets";
const TRAINING_SUGGESTIONS_STORAGE_KEY = "masscoach:training-suggestions";
const MEALS_STORAGE_KEY = "masscoach:today-meals";
const WEIGHT_STORAGE_KEY = "masscoach:weight-logs";
const SCHEDULE_STORAGE_KEY = "masscoach:daily-schedule";
const READINESS_STORAGE_KEY = "masscoach:training-readiness";
const TRAINING_QUESTION_STORAGE_KEY = "masscoach:training-chatgpt-question";
const SLEEP_ENERGY_STORAGE_KEY = "masscoach:sleep-energy-logs";
const TARGET_CALORIES = 4000;

type RirValue = "0" | "1" | "2" | "3" | "4";

type ExerciseFormState = {
  name: string;
  target_sets: string;
  rep_min: string;
  rep_max: string;
  target_rir_min: string;
  target_rir_max: string;
  load_increment_kg: string;
  rest_seconds: string;
  notes: string;
};

type SetFormState = {
  weight_kg: string;
  reps: string;
  rir: RirValue;
  notes: string;
};

type ReadinessFormState = {
  sleep_hours: string;
  energy_rating: string;
  last_workout_notes: string;
};

const emptyExerciseForm: ExerciseFormState = {
  name: "",
  target_sets: "3",
  rep_min: "6",
  rep_max: "10",
  target_rir_min: "1",
  target_rir_max: "3",
  load_increment_kg: "2.5",
  rest_seconds: "120",
  notes: "",
};

const emptySetForm: SetFormState = {
  weight_kg: "",
  reps: "",
  rir: "2",
  notes: "",
};

const emptyReadinessForm: ReadinessFormState = {
  sleep_hours: "",
  energy_rating: "",
  last_workout_notes: "",
};

function nowIso() {
  return new Date().toISOString();
}

function toNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sortPlan(plan: TrainingPlan): TrainingPlan {
  return {
    ...plan,
    days: [...plan.days]
      .sort((a, b) => a.day_order - b.day_order)
      .map((day) => ({
        ...day,
        exercises: [...day.exercises].sort(
          (a, b) => a.exercise_order - b.exercise_order,
        ),
      })),
  };
}

function loadPlans() {
  try {
    const raw = window.localStorage.getItem(TRAINING_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TrainingPlan[]).map(sortPlan) : [];
  } catch {
    return [];
  }
}

function savePlans(plans: TrainingPlan[]) {
  window.localStorage.setItem(
    TRAINING_STORAGE_KEY,
    JSON.stringify(plans.map(sortPlan)),
  );
}

function loadWorkoutSessions() {
  try {
    const raw = window.localStorage.getItem(WORKOUT_SESSIONS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as WorkoutSession[]) : [];
  } catch {
    return [];
  }
}

function loadWorkoutSets() {
  try {
    const raw = window.localStorage.getItem(WORKOUT_SETS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as WorkoutSet[]) : [];
  } catch {
    return [];
  }
}

function loadTrainingSuggestions() {
  try {
    const raw = window.localStorage.getItem(TRAINING_SUGGESTIONS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TrainingSuggestion[]) : [];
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

function loadTodayMeals() {
  const today = new Date().toISOString().slice(0, 10);
  return loadLocal<Meal[]>(MEALS_STORAGE_KEY, []).filter(
    (meal) => meal.logged_at.slice(0, 10) === today,
  );
}

function loadSleepEnergyLogs() {
  return loadLocal<SleepEnergyLog[]>(SLEEP_ENERGY_STORAGE_KEY, []).sort((a, b) =>
    b.logged_at.localeCompare(a.logged_at),
  );
}

function loadReadinessForm() {
  return loadLocal<ReadinessFormState>(READINESS_STORAGE_KEY, emptyReadinessForm);
}

function saveWorkoutLog(sessions: WorkoutSession[], sets: WorkoutSet[]) {
  window.localStorage.setItem(
    WORKOUT_SESSIONS_STORAGE_KEY,
    JSON.stringify(sessions),
  );
  window.localStorage.setItem(WORKOUT_SETS_STORAGE_KEY, JSON.stringify(sets));
}

function saveTrainingSuggestions(suggestions: TrainingSuggestion[]) {
  window.localStorage.setItem(
    TRAINING_SUGGESTIONS_STORAGE_KEY,
    JSON.stringify(suggestions),
  );
}

function saveReadinessForm(form: ReadinessFormState) {
  window.localStorage.setItem(READINESS_STORAGE_KEY, JSON.stringify(form));
}

function makeExercise(
  name: string,
  targetSets: number,
  repMin: number,
  repMax: number,
  rirMin: number,
  rirMax: number,
  order: number,
  notes = "",
): TrainingExercise {
  return {
    id: crypto.randomUUID(),
    name,
    target_sets: targetSets,
    rep_min: repMin,
    rep_max: repMax,
    target_rir_min: rirMin,
    target_rir_max: rirMax,
    load_increment_kg: 2.5,
    rest_seconds: 120,
    notes,
    exercise_order: order,
  };
}

function makeDay(
  name: string,
  dayOrder: number,
  exercises: TrainingExercise[],
): TrainingDay {
  return {
    id: crypto.randomUUID(),
    name,
    day_order: dayOrder,
    exercises,
  };
}

function createStarterPplPlan(): TrainingPlan {
  const createdAt = nowIso();

  return sortPlan({
    id: crypto.randomUUID(),
    name: "Starter PPL",
    is_active: true,
    created_at: createdAt,
    updated_at: createdAt,
    days: [
      makeDay("Push", 0, [
        makeExercise("Bench press", 3, 6, 10, 1, 3, 0),
        makeExercise("Overhead press", 3, 6, 10, 1, 3, 1),
        makeExercise("Incline dumbbell press", 3, 8, 12, 1, 3, 2),
        makeExercise("Lateral raise", 3, 12, 20, 1, 3, 3),
        makeExercise("Triceps pushdown", 3, 10, 15, 1, 3, 4),
      ]),
      makeDay("Pull", 1, [
        makeExercise("Pull-up or lat pulldown", 3, 6, 10, 1, 3, 0),
        makeExercise("Barbell row", 3, 6, 10, 1, 3, 1),
        makeExercise("Seated cable row", 3, 8, 12, 1, 3, 2),
        makeExercise("Rear delt fly", 3, 12, 20, 1, 3, 3),
        makeExercise("Biceps curl", 3, 10, 15, 1, 3, 4),
      ]),
      makeDay("Legs", 2, [
        makeExercise("Squat", 3, 6, 10, 1, 3, 0),
        makeExercise("Romanian deadlift", 3, 6, 10, 1, 3, 1),
        makeExercise("Leg press", 3, 10, 15, 1, 3, 2),
        makeExercise("Leg curl", 3, 10, 15, 1, 3, 3),
        makeExercise("Calf raise", 4, 10, 20, 1, 3, 4),
      ]),
    ],
  });
}

function exerciseToForm(exercise: TrainingExercise): ExerciseFormState {
  return {
    name: exercise.name,
    target_sets: String(exercise.target_sets),
    rep_min: String(exercise.rep_min),
    rep_max: String(exercise.rep_max),
    target_rir_min: String(exercise.target_rir_min),
    target_rir_max: String(exercise.target_rir_max),
    load_increment_kg: String(exercise.load_increment_kg),
    rest_seconds: String(exercise.rest_seconds),
    notes: exercise.notes,
  };
}

function formToExercise(
  form: ExerciseFormState,
  exerciseOrder: number,
  id = crypto.randomUUID(),
): TrainingExercise {
  return {
    id,
    name: form.name.trim(),
    target_sets: toNumber(form.target_sets, 3),
    rep_min: toNumber(form.rep_min, 6),
    rep_max: toNumber(form.rep_max, 10),
    target_rir_min: toNumber(form.target_rir_min, 1),
    target_rir_max: toNumber(form.target_rir_max, 3),
    load_increment_kg: toNumber(form.load_increment_kg, 2.5),
    rest_seconds: toNumber(form.rest_seconds, 120),
    notes: form.notes.trim(),
    exercise_order: exerciseOrder,
  };
}

function makeDefaultSetForms(exercise: TrainingExercise) {
  return Array.from({ length: Math.max(1, exercise.target_sets) }, () => ({
    ...emptySetForm,
  }));
}

function hasSetData(set: SetFormState) {
  return Boolean(set.weight_kg.trim() || set.reps.trim() || set.notes.trim());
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
      weightTrend: "unknown" as TrainingWeightTrend,
    };
  }

  const delta = latest.weight_kg - previous.weight_kg;
  const weightTrend: TrainingWeightTrend =
    delta > 0.15 ? "up" : delta < -0.1 ? "down" : "stable";

  return {
    latestWeight: latest.weight_kg,
    weightTrend,
  };
}

function trendLabel(trend: "up" | "down" | "stable" | "unknown") {
  if (trend === "up") {
    return "up";
  }

  if (trend === "down") {
    return "down";
  }

  if (trend === "stable") {
    return "stable";
  }

  return "unknown";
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

function toOptionalNumber(value: string) {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildTrainingContextText(suggestion: TrainingSuggestion) {
  return [
    "Pomóż mi ocenić progres treningowy lokalnie na podstawie danych z MassCoach.",
    "",
    `Ćwiczenie: ${suggestion.exercise_name}`,
    `Status: ${suggestion.status}`,
    `Sugestia: ${suggestion.suggestion_type}`,
    `Propozycja: ${suggestion.suggestion_text}`,
    `Powód: ${suggestion.reason}`,
    `Zmiany: ${JSON.stringify(suggestion.proposed_changes)}`,
    "",
    "Chcę przybierać masę, trenować progresywnie, ale bez dokładania ciężaru kosztem techniki, snu, energii i regeneracji.",
    "Powiedz krótko: czy sugestia ma sens, co zrobić na następnej sesji i czego pilnować.",
  ].join("\n");
}

export function TrainingDashboard() {
  const [plans, setPlans] = useState<TrainingPlan[]>([]);
  const [planName, setPlanName] = useState("My training plan");
  const [newDayName, setNewDayName] = useState("");
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [exerciseForms, setExerciseForms] = useState<Record<string, ExerciseFormState>>(
    {},
  );
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [workoutSets, setWorkoutSets] = useState<WorkoutSet[]>([]);
  const [trainingSuggestions, setTrainingSuggestions] = useState<TrainingSuggestion[]>([]);
  const [todayMeals, setTodayMeals] = useState<Meal[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [sleepEnergyLogs, setSleepEnergyLogs] = useState<SleepEnergyLog[]>([]);
  const [dailySchedule, setDailySchedule] = useState<DailySchedule | null>(null);
  const [readinessForm, setReadinessForm] =
    useState<ReadinessFormState>(emptyReadinessForm);
  const [trainingQuestion, setTrainingQuestion] = useState("");
  const [selectedDayId, setSelectedDayId] = useState("");
  const [setForms, setSetForms] = useState<Record<string, SetFormState[]>>({});
  const [completedExerciseIds, setCompletedExerciseIds] = useState<string[]>([]);
  const [workoutStartedAt, setWorkoutStartedAt] = useState(nowIso());
  const [message, setMessage] = useState("");

  const activePlan = useMemo(
    () => plans.find((plan) => plan.is_active) ?? plans[0] ?? null,
    [plans],
  );
  const todayWorkout = activePlan?.days[0] ?? null;
  const selectedDay =
    activePlan?.days.find((day) => day.id === selectedDayId) ??
    activePlan?.days[0] ??
    null;
  const totalExercises =
    activePlan?.days.reduce((sum, day) => sum + day.exercises.length, 0) ?? 0;
  const lastSession = workoutSessions
    .slice()
    .sort(
      (a, b) =>
        new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime(),
    )[0];
  const pendingSuggestions = trainingSuggestions.filter(
    (suggestion) => suggestion.status_state === "pending",
  );
  const todayKcal = todayMeals.reduce((sum, meal) => sum + meal.total_kcal, 0);
  const kcalLeft = Math.max(TARGET_CALORIES - todayKcal, 0);
  const weightStats = getWeightStats(weightLogs);
  const gymMinutes = timeToMinutes(dailySchedule?.gym_time);
  const nowMinutes = minutesNow();
  const minutesToGym = gymMinutes === null ? null : gymMinutes - nowMinutes;
  const minutesSinceGym = gymMinutes === null ? null : nowMinutes - gymMinutes;
  const workoutSoon =
    minutesToGym !== null && minutesToGym >= 60 && minutesToGym <= 120;
  const afterWorkout = minutesSinceGym !== null && minutesSinceGym >= 0;
  const trainingStalled = pendingSuggestions.some(
    (suggestion) => suggestion.status === "stalled",
  );
  const latestSleepEnergy = sleepEnergyLogs[0] ?? null;
  const effectiveSleepHours =
    latestSleepEnergy?.sleep_hours ?? toOptionalNumber(readinessForm.sleep_hours);
  const effectiveEnergyRating =
    latestSleepEnergy?.workout_energy_rating ??
    latestSleepEnergy?.morning_energy_rating ??
    toOptionalNumber(readinessForm.energy_rating);
  const readiness = calculateReadinessScore({
    energy_rating: effectiveEnergyRating,
    kcal_today: todayKcal,
    last_workout_notes:
      readinessForm.last_workout_notes || lastSession?.notes || "",
    latest_weight: weightStats.latestWeight,
    sleep_hours: effectiveSleepHours,
    target_calories: TARGET_CALORIES,
    training_stalled: trainingStalled,
    weight_trend: weightStats.weightTrend,
    workout_soon: workoutSoon,
  });
  const trainingAlerts = [
    workoutSoon && todayKcal < TARGET_CALORIES * 0.45
      ? "Training in 1-2h and kcal are low: eat 400-700 kcal, carbs + protein."
      : null,
    afterWorkout && kcalLeft > 1000
      ? "Post-workout and kcal left is high: plan 700-1100 kcal now."
      : null,
    effectiveSleepHours !== null &&
    effectiveSleepHours < 6 &&
    effectiveEnergyRating !== null &&
    effectiveEnergyRating <= 2
      ? "Sleep and energy are low: do not chase records today."
      : null,
    weightStats.weightTrend === "stable" && trainingStalled
      ? "Weight and training look stalled: check kcal, sleep and progression."
      : null,
  ].filter((alert): alert is string => Boolean(alert));

  useEffect(() => {
    setPlans(loadPlans());
    setWorkoutSessions(loadWorkoutSessions());
    setWorkoutSets(loadWorkoutSets());
    setTrainingSuggestions(loadTrainingSuggestions());
    setTodayMeals(loadTodayMeals());
    setWeightLogs(loadLocal<WeightLog[]>(WEIGHT_STORAGE_KEY, []));
    setSleepEnergyLogs(loadSleepEnergyLogs());
    setDailySchedule(loadLocal<DailySchedule | null>(SCHEDULE_STORAGE_KEY, null));
    setReadinessForm(loadReadinessForm());
    setTrainingQuestion(loadLocal<string>(TRAINING_QUESTION_STORAGE_KEY, ""));
  }, []);

  useEffect(() => {
    if (!activePlan?.days.length) {
      setSelectedDayId("");
      return;
    }

    if (!activePlan.days.some((day) => day.id === selectedDayId)) {
      setSelectedDayId(activePlan.days[0].id);
    }
  }, [activePlan, selectedDayId]);

  useEffect(() => {
    setCompletedExerciseIds([]);
  }, [selectedDayId]);

  function persist(nextPlans: TrainingPlan[], nextMessage: string) {
    const sortedPlans = nextPlans.map(sortPlan);
    setPlans(sortedPlans);
    savePlans(sortedPlans);
    setMessage(nextMessage);
  }

  function updateReadinessForm(patch: Partial<ReadinessFormState>) {
    const nextForm = { ...readinessForm, ...patch };
    setReadinessForm(nextForm);
    saveReadinessForm(nextForm);
  }

  function updateTrainingQuestion(value: string) {
    setTrainingQuestion(value);
    window.localStorage.setItem(TRAINING_QUESTION_STORAGE_KEY, JSON.stringify(value));
  }

  function createPlan() {
    const name = planName.trim();
    if (!name) {
      setMessage("Add a plan name first.");
      return;
    }

    const createdAt = nowIso();
    const plan: TrainingPlan = {
      id: crypto.randomUUID(),
      name,
      is_active: plans.length === 0,
      created_at: createdAt,
      updated_at: createdAt,
      days: [],
    };

    persist([plan, ...plans.map((item) => ({ ...item, is_active: false }))], "Plan created.");
  }

  function createStarterPlan() {
    const starter = createStarterPplPlan();
    persist(
      [starter, ...plans.map((plan) => ({ ...plan, is_active: false }))],
      "Starter PPL plan created.",
    );
  }

  function updateActivePlan(updater: (plan: TrainingPlan) => TrainingPlan, messageText: string) {
    if (!activePlan) {
      setMessage("Create a plan first.");
      return;
    }

    persist(
      plans.map((plan) =>
        plan.id === activePlan.id
          ? sortPlan({ ...updater(plan), updated_at: nowIso() })
          : plan,
      ),
      messageText,
    );
  }

  function renamePlan(name: string) {
    updateActivePlan((plan) => ({ ...plan, name }), "Plan name updated.");
  }

  function addDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newDayName.trim();
    if (!name) {
      setMessage("Add a training day name.");
      return;
    }

    updateActivePlan(
      (plan) => ({
        ...plan,
        days: [...plan.days, makeDay(name, plan.days.length, [])],
      }),
      "Training day added.",
    );
    setNewDayName("");
  }

  function renameDay(dayId: string, name: string) {
    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days.map((day) => (day.id === dayId ? { ...day, name } : day)),
      }),
      "Training day updated.",
    );
  }

  function deleteDay(dayId: string) {
    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days
          .filter((day) => day.id !== dayId)
          .map((day, index) => ({ ...day, day_order: index })),
      }),
      "Training day deleted.",
    );
  }

  function setExerciseForm(key: string, form: ExerciseFormState) {
    setExerciseForms((current) => ({ ...current, [key]: form }));
  }

  function addExercise(dayId: string) {
    const key = `new-${dayId}`;
    const form = exerciseForms[key] ?? emptyExerciseForm;
    if (!form.name.trim()) {
      setMessage("Add an exercise name.");
      return;
    }

    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days.map((day) =>
          day.id === dayId
            ? {
                ...day,
                exercises: [
                  ...day.exercises,
                  formToExercise(form, day.exercises.length),
                ],
              }
            : day,
        ),
      }),
      "Exercise added.",
    );
    setExerciseForm(key, emptyExerciseForm);
  }

  function saveExercise(dayId: string, exercise: TrainingExercise) {
    const form = exerciseForms[exercise.id] ?? exerciseToForm(exercise);
    if (!form.name.trim()) {
      setMessage("Exercise name cannot be empty.");
      return;
    }

    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days.map((day) =>
          day.id === dayId
            ? {
                ...day,
                exercises: day.exercises.map((item) =>
                  item.id === exercise.id
                    ? formToExercise(form, exercise.exercise_order, exercise.id)
                    : item,
                ),
              }
            : day,
        ),
      }),
      "Exercise updated.",
    );
    setEditingExerciseId(null);
  }

  function deleteExercise(dayId: string, exerciseId: string) {
    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days.map((day) =>
          day.id === dayId
            ? {
                ...day,
                exercises: day.exercises
                  .filter((exercise) => exercise.id !== exerciseId)
                  .map((exercise, index) => ({
                    ...exercise,
                    exercise_order: index,
                  })),
              }
            : day,
        ),
      }),
      "Exercise deleted.",
    );
  }

  function moveExercise(dayId: string, exerciseId: string, direction: -1 | 1) {
    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days.map((day) => {
          if (day.id !== dayId) {
            return day;
          }

          const exercises = [...day.exercises].sort(
            (a, b) => a.exercise_order - b.exercise_order,
          );
          const currentIndex = exercises.findIndex((exercise) => exercise.id === exerciseId);
          const nextIndex = currentIndex + direction;

          if (currentIndex < 0 || nextIndex < 0 || nextIndex >= exercises.length) {
            return day;
          }

          const [moved] = exercises.splice(currentIndex, 1);
          exercises.splice(nextIndex, 0, moved);

          return {
            ...day,
            exercises: exercises.map((exercise, index) => ({
              ...exercise,
              exercise_order: index,
            })),
          };
        }),
      }),
      "Exercise order updated.",
    );
  }

  function getSetForms(exercise: TrainingExercise) {
    return setForms[exercise.id] ?? makeDefaultSetForms(exercise);
  }

  function updateSetForm(
    exerciseId: string,
    setIndex: number,
    patch: Partial<SetFormState>,
  ) {
    setSetForms((current) => {
      const exercise = selectedDay?.exercises.find((item) => item.id === exerciseId);
      const rows = current[exerciseId] ?? (exercise ? makeDefaultSetForms(exercise) : []);

      return {
        ...current,
        [exerciseId]: rows.map((row, index) =>
          index === setIndex ? { ...row, ...patch } : row,
        ),
      };
    });
  }

  function addSet(exercise: TrainingExercise) {
    setSetForms((current) => ({
      ...current,
      [exercise.id]: [...(current[exercise.id] ?? makeDefaultSetForms(exercise)), { ...emptySetForm }],
    }));
  }

  function findLastWeights(exercise: TrainingExercise) {
    const sessionsByRecent = workoutSessions
      .slice()
      .sort(
        (a, b) =>
          new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime(),
      );

    for (const session of sessionsByRecent) {
      const weights = workoutSets
        .filter(
          (set) =>
            set.session_id === session.id &&
            (set.exercise_id === exercise.id ||
              set.exercise_name.toLowerCase() === exercise.name.toLowerCase()) &&
            set.weight_kg !== null,
        )
        .sort((a, b) => a.set_order - b.set_order)
        .map((set) => set.weight_kg)
        .filter((weight): weight is number => weight !== null);

      if (weights.length > 0) {
        return weights;
      }
    }

    return [];
  }

  function applyLastWeights(exercise: TrainingExercise) {
    const weights = findLastWeights(exercise);

    if (weights.length === 0) {
      setMessage(`No previous weights for ${exercise.name} yet.`);
      return;
    }

    const rows = getSetForms(exercise);
    const nextRows = Array.from(
      { length: Math.max(rows.length, weights.length) },
      (_, index) => ({
        ...(rows[index] ?? emptySetForm),
        weight_kg:
          weights[index] !== undefined
            ? String(weights[index])
            : rows[index]?.weight_kg ?? "",
      }),
    );

    setSetForms((current) => ({ ...current, [exercise.id]: nextRows }));
    setMessage(`Last weights loaded for ${exercise.name}.`);
  }

  function completeExercise(exercise: TrainingExercise) {
    const rows = getSetForms(exercise);
    const loggedSets = rows.filter(hasSetData).length;

    if (loggedSets === 0) {
      setMessage(`Add at least one set for ${exercise.name}.`);
      return;
    }

    setCompletedExerciseIds((current) =>
      current.includes(exercise.id) ? current : [...current, exercise.id],
    );
    setMessage(`${exercise.name} completed (${loggedSets} sets).`);
  }

  function getRecentProgressionSets(
    exercise: TrainingExercise,
    sessions: WorkoutSession[],
    sets: WorkoutSet[],
  ): ProgressionSet[] {
    const sessionsById = new Map(sessions.map((session) => [session.id, session]));

    return sets
      .filter(
        (set) =>
          set.exercise_id === exercise.id ||
          set.exercise_name.toLowerCase() === exercise.name.toLowerCase(),
      )
      .map((set) => ({
        completed_at:
          sessionsById.get(set.session_id)?.completed_at ?? set.created_at,
        reps: set.reps,
        rir: set.rir,
        session_id: set.session_id,
        set_order: set.set_order,
        weight_kg: set.weight_kg,
      }))
      .sort(
        (a, b) =>
          new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime(),
      );
  }

  function buildSuggestionsForWorkout(
    session: WorkoutSession,
    sessions: WorkoutSession[],
    sets: WorkoutSet[],
  ) {
    if (!selectedDay) {
      return [];
    }

    return selectedDay.exercises
      .filter((exercise) =>
        sets.some(
          (set) => set.session_id === session.id && set.exercise_id === exercise.id,
        ),
      )
      .map((exercise) => {
        const analysis = analyzeExerciseProgress(
          exercise,
          getRecentProgressionSets(exercise, sessions, sets),
          {
            energy_rating: effectiveEnergyRating,
            kcal_today: todayKcal,
            sleep_hours: effectiveSleepHours,
            target_calories: TARGET_CALORIES,
            workout_quality_declining:
              readinessForm.last_workout_notes.toLowerCase().includes("slabo") ||
              readinessForm.last_workout_notes.toLowerCase().includes("ciezko"),
          },
        );

        return {
          ...analysis,
          created_at: session.completed_at,
          exercise_id: exercise.id,
          exercise_name: exercise.name,
          id: crypto.randomUUID(),
          session_id: session.id,
          status_state: "pending" as const,
        };
      })
      .filter((suggestion) => suggestion.suggestion_type !== "none");
  }

  function completeWorkout() {
    if (!activePlan || !selectedDay) {
      setMessage("Choose a training day first.");
      return;
    }

    const loggedSets = selectedDay.exercises.flatMap((exercise) =>
      getSetForms(exercise)
        .map((set, index) => ({ exercise, set, index }))
        .filter(({ set }) => hasSetData(set)),
    );

    if (loggedSets.length === 0) {
      setMessage("Log at least one set before completing workout.");
      return;
    }

    const completedAt = nowIso();
    const session: WorkoutSession = {
      id: crypto.randomUUID(),
      plan_id: activePlan.id,
      training_day_id: selectedDay.id,
      name: `${selectedDay.name} workout`,
      started_at: workoutStartedAt,
      completed_at: completedAt,
      notes: readinessForm.last_workout_notes.trim(),
      created_at: completedAt,
    };

    const nextSets: WorkoutSet[] = loggedSets.map(({ exercise, index, set }) => ({
      id: crypto.randomUUID(),
      session_id: session.id,
      exercise_id: exercise.id,
      exercise_name: exercise.name,
      set_order: index,
      weight_kg: set.weight_kg.trim() ? toNumber(set.weight_kg, 0) : null,
      reps: set.reps.trim() ? Math.round(toNumber(set.reps, 0)) : null,
      rir: Number(set.rir),
      notes: set.notes.trim(),
      created_at: completedAt,
    }));

    const nextSessions = [session, ...workoutSessions];
    const nextWorkoutSets = [...nextSets, ...workoutSets];
    const nextSuggestions = [
      ...buildSuggestionsForWorkout(session, nextSessions, nextWorkoutSets),
      ...trainingSuggestions,
    ];
    setWorkoutSessions(nextSessions);
    setWorkoutSets(nextWorkoutSets);
    setTrainingSuggestions(nextSuggestions);
    saveWorkoutLog(nextSessions, nextWorkoutSets);
    saveTrainingSuggestions(nextSuggestions);
    setSetForms((current) => {
      const next = { ...current };
      selectedDay.exercises.forEach((exercise) => {
        delete next[exercise.id];
      });
      return next;
    });
    setCompletedExerciseIds([]);
    setWorkoutStartedAt(nowIso());
    setMessage(
      `Workout saved: ${selectedDay.name}, ${nextSets.length} sets. Progression checked locally.`,
    );
  }

  function updateSuggestionStatus(
    suggestionId: string,
    status: TrainingSuggestion["status_state"],
  ) {
    const nextSuggestions = trainingSuggestions.map((suggestion) =>
      suggestion.id === suggestionId
        ? { ...suggestion, status_state: status }
        : suggestion,
    );
    setTrainingSuggestions(nextSuggestions);
    saveTrainingSuggestions(nextSuggestions);
  }

  function applySuggestion(suggestion: TrainingSuggestion) {
    updateActivePlan(
      (plan) => ({
        ...plan,
        days: plan.days.map((day) => ({
          ...day,
          exercises: day.exercises.map((exercise) => {
            if (exercise.id !== suggestion.exercise_id) {
              return exercise;
            }

            if (suggestion.suggestion_type === "add_set") {
              return { ...exercise, target_sets: exercise.target_sets + 1 };
            }

            if (suggestion.suggestion_type === "remove_set") {
              return {
                ...exercise,
                target_sets: Math.max(1, exercise.target_sets - 1),
              };
            }

            const note = `Next session: ${suggestion.suggestion_text}`;
            return {
              ...exercise,
              notes: exercise.notes ? `${exercise.notes}\n${note}` : note,
            };
          }),
        })),
      }),
      "Suggestion applied to plan.",
    );
    updateSuggestionStatus(suggestion.id, "applied");
  }

  function editSuggestionManually(suggestion: TrainingSuggestion) {
    setExerciseForm(
      suggestion.exercise_id,
      exerciseToForm(
        activePlan?.days
          .flatMap((day) => day.exercises)
          .find((exercise) => exercise.id === suggestion.exercise_id) ?? {
          exercise_order: 0,
          id: suggestion.exercise_id,
          load_increment_kg: 2.5,
          name: suggestion.exercise_name,
          notes: "",
          rep_max: 10,
          rep_min: 6,
          rest_seconds: 120,
          target_rir_max: 3,
          target_rir_min: 1,
          target_sets: 3,
        },
      ),
    );
    setEditingExerciseId(suggestion.exercise_id);
    setMessage("Scroll to Plan editor and edit the exercise manually.");
  }

  async function copySuggestionContext(suggestion: TrainingSuggestion) {
    try {
      await navigator.clipboard.writeText(buildTrainingContextText(suggestion));
      setMessage("Training context copied to ChatGPT.");
    } catch {
      setMessage("Could not copy context. Check browser clipboard permission.");
    }
  }

  function getLastSessionSets() {
    if (!lastSession) {
      return [];
    }

    return workoutSets
      .filter((set) => set.session_id === lastSession.id)
      .sort((a, b) => a.set_order - b.set_order);
  }

  function getRecentExerciseResultsText() {
    if (!selectedDay) {
      return "brak zapisanego treningu";
    }

    const lines = selectedDay.exercises
      .map((exercise) => {
        const recentSets = getRecentProgressionSets(
          exercise,
          workoutSessions,
          workoutSets,
        ).slice(0, exercise.target_sets);

        if (recentSets.length === 0) {
          return null;
        }

        const result = recentSets
          .map((set) => {
            const weight = set.weight_kg !== null ? `${set.weight_kg} kg` : "brak kg";
            const reps = set.reps !== null ? `${set.reps} reps` : "brak reps";
            const rir = set.rir !== null ? `RIR ${set.rir}` : "brak RIR";
            return `${weight} x ${reps}, ${rir}`;
          })
          .join(" | ");

        return `- ${exercise.name}: ${result}`;
      })
      .filter((line): line is string => Boolean(line));

    return lines.length > 0 ? lines.join("\n") : "brak zapisanego treningu";
  }

  async function copyFullTrainingContext() {
    const context = buildTrainingChatGptContext({
      active_plan: activePlan,
      last_session_summary: summarizeWorkoutSession(
        lastSession?.name ?? null,
        lastSession?.completed_at ?? null,
        lastSession?.notes ?? "",
        getLastSessionSets(),
      ),
      question: trainingQuestion,
      readiness: {
        energy_rating:
          effectiveEnergyRating !== null ? String(effectiveEnergyRating) : readinessForm.energy_rating,
        kcal_today: todayKcal,
        latest_weight: weightStats.latestWeight,
        sleep_hours:
          effectiveSleepHours !== null ? String(effectiveSleepHours) : readinessForm.sleep_hours,
        target_calories: TARGET_CALORIES,
        weight_trend: trendLabel(weightStats.weightTrend),
      },
      recent_exercise_results: getRecentExerciseResultsText(),
      selected_day: selectedDay,
      suggestions: trainingSuggestions,
    });

    try {
      await navigator.clipboard.writeText(context);
      setMessage("Skopiowano Training context - wklej do ChatGPT");
    } catch {
      setMessage("Could not copy Training context. Check browser clipboard permission.");
    }
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Training</p>
        <h1 className="text-3xl font-bold tracking-normal">Training</h1>
        <p className="text-sm text-slate-400">Local training coach — no API cost</p>
      </header>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Today workout</p>
            <p className="mt-1 text-2xl font-bold">
              {todayWorkout ? todayWorkout.name : "No workout yet"}
            </p>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-xs text-slate-300">
            local
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <Stat label="days" value={activePlan?.days.length ?? 0} />
          <Stat label="exercises" value={totalExercises} />
          <Stat label="plans" value={plans.length} />
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Readiness score</p>
            <p className="mt-1 text-4xl font-bold">{readiness.score}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              readiness.label === "high"
                ? "bg-accent/15 text-accent"
                : readiness.label === "medium"
                  ? "bg-amber-400/15 text-amber-200"
                  : "bg-red-500/15 text-red-200"
            }`}
          >
            {readiness.label}
          </span>
        </div>
        <p className="text-sm text-slate-300">{readiness.message}</p>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <ReadinessMetric
            label="kcal today"
            value={`${todayKcal}/${TARGET_CALORIES}`}
          />
          <ReadinessMetric label="kcal left" value={String(kcalLeft)} />
          <ReadinessMetric
            label="latest weight"
            value={
              weightStats.latestWeight !== null
                ? `${weightStats.latestWeight.toFixed(1)} kg`
                : "no data"
            }
          />
          <ReadinessMetric
            label="weight trend"
            value={trendLabel(weightStats.weightTrend)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Sleep hours"
            step="0.25"
            value={readinessForm.sleep_hours}
            onChange={(value) => updateReadinessForm({ sleep_hours: value })}
          />
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Energy 1-5</span>
            <select
              className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-base text-white outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
              value={readinessForm.energy_rating}
              onChange={(event) =>
                updateReadinessForm({ energy_rating: event.target.value })
              }
            >
              <option value="">No data</option>
              <option value="1">1 - very low</option>
              <option value="2">2 - low</option>
              <option value="3">3 - ok</option>
              <option value="4">4 - good</option>
              <option value="5">5 - high</option>
            </select>
          </label>
        </div>
        {latestSleepEnergy ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-xs text-slate-300">
            Using Sleep/Energy log from {latestSleepEnergy.logged_at}:{" "}
            {latestSleepEnergy.sleep_hours}h sleep, energy{" "}
            {effectiveEnergyRating ?? "no data"}/5.
          </p>
        ) : null}
        <Input
          placeholder="Last workout notes"
          value={readinessForm.last_workout_notes}
          onChange={(event) =>
            updateReadinessForm({ last_workout_notes: event.target.value })
          }
        />
        {dailySchedule?.gym_time ? (
          <p className="text-xs text-slate-500">
            Gym: {dailySchedule.gym_time.slice(0, 5)} · Sleep:{" "}
            {dailySchedule.sleep_time?.slice(0, 5) ?? "not set"}
          </p>
        ) : (
          <p className="text-xs text-slate-500">
            Gym not set. Add schedule data to unlock timing alerts.
          </p>
        )}
        {trainingAlerts.length > 0 ? (
          <div className="space-y-2">
            {trainingAlerts.map((alert) => (
              <p
                className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-sm text-amber-100"
                key={alert}
              >
                {alert}
              </p>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="grid gap-3">
        <DashboardCard
          title="Active plan"
          value={activePlan?.name ?? "No active plan"}
          detail={
            activePlan
              ? `${activePlan.days.length} days · ${totalExercises} exercises`
              : "Create a plan or use the starter PPL."
          }
        />
        <DashboardCard
          title="Readiness"
          value={`${readiness.score}/100 · ${readiness.label}`}
          detail="Uses sleep, energy, kcal, weight and recent training status."
        />
        <DashboardCard
          title="Suggested changes"
          value={`${pendingSuggestions.length} pending`}
          detail="Local progression engine checks finished workouts without API cost."
        />
        <DashboardCard
          title="ChatGPT export"
          value="Ready"
          detail="Copy local training, readiness, kcal and weight context."
        />
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Copy Training context to ChatGPT</h2>
          <p className="text-sm text-slate-400">
            Bez API: skopiuj realne dane treningowe i wklej do ChatGPT Plus.
          </p>
        </div>
        <Input
          placeholder="Moje pytanie, np. czy dobrze progresuje i co zmienic?"
          value={trainingQuestion}
          onChange={(event) => updateTrainingQuestion(event.target.value)}
        />
        <Button className="w-full" onClick={() => void copyFullTrainingContext()} type="button">
          Copy Training context to ChatGPT
        </Button>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Suggested changes</h2>
          <p className="text-sm text-slate-400">
            Local training coach only. Suggestions appear after you complete a workout.
          </p>
        </div>
        {pendingSuggestions.length === 0 ? (
          <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-400">
            No pending suggestions yet. Log and complete a workout to analyze progress.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingSuggestions.map((suggestion) => (
              <TrainingSuggestionCard
                key={suggestion.id}
                onApply={() => applySuggestion(suggestion)}
                onCopy={() => void copySuggestionContext(suggestion)}
                onEdit={() => editSuggestionManually(suggestion)}
                onIgnore={() => updateSuggestionStatus(suggestion.id, "ignored")}
                suggestion={suggestion}
              />
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Log workout</h2>
          <p className="text-sm text-slate-400">
            RIR = ile powtórzeń zostało w zapasie. RIR 0 = do upadku, RIR 2 =
            około 2 powtórzenia w zapasie.
          </p>
          {lastSession ? (
            <p className="text-xs text-slate-500">
              Last saved: {lastSession.name} ·{" "}
              {new Date(lastSession.completed_at).toLocaleDateString("pl-PL")}
            </p>
          ) : null}
        </div>

        {activePlan?.days.length ? (
          <label className="space-y-1">
            <span className="text-xs text-slate-400">Training day</span>
            <select
              className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-base text-white outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
              value={selectedDayId}
              onChange={(event) => setSelectedDayId(event.target.value)}
            >
              {activePlan.days.map((day) => (
                <option key={day.id} value={day.id}>
                  {day.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-400">
            Create a plan or starter PPL to log workouts.
          </p>
        )}

        {selectedDay ? (
          <div className="space-y-3">
            {selectedDay.exercises.length === 0 ? (
              <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-400">
                Add exercises to this day before logging.
              </p>
            ) : null}

            {selectedDay.exercises.map((exercise) => (
              <WorkoutExerciseLogger
                completed={completedExerciseIds.includes(exercise.id)}
                exercise={exercise}
                key={exercise.id}
                onAddSet={() => addSet(exercise)}
                onComplete={() => completeExercise(exercise)}
                onUseLastWeights={() => applyLastWeights(exercise)}
                onUpdateSet={(setIndex, patch) =>
                  updateSetForm(exercise.id, setIndex, patch)
                }
                sets={getSetForms(exercise)}
              />
            ))}

            {selectedDay.exercises.length > 0 ? (
              <Button className="w-full" onClick={completeWorkout} type="button">
                Complete workout
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Plan editor</h2>
        <div className="space-y-2">
          <Input
            placeholder="Plan name"
            value={activePlan?.name ?? planName}
            onChange={(event) =>
              activePlan ? renamePlan(event.target.value) : setPlanName(event.target.value)
            }
          />
          {activePlan ? null : (
            <Button className="w-full" onClick={createPlan} type="button">
              Create plan
            </Button>
          )}
          {activePlan ? null : (
            <Button
              className="w-full border border-white/10 bg-muted text-white hover:bg-slate-700"
              onClick={createStarterPlan}
              type="button"
            >
              Create starter PPL plan
            </Button>
          )}
        </div>
      </Card>

      {activePlan ? (
        <Card>
          <form className="grid grid-cols-[1fr_auto] gap-2" onSubmit={addDay}>
            <Input
              placeholder="Training day name"
              value={newDayName}
              onChange={(event) => setNewDayName(event.target.value)}
            />
            <Button type="submit">Add day</Button>
          </form>
        </Card>
      ) : null}

      {activePlan?.days.map((day) => (
        <Card className="space-y-4" key={day.id}>
          <div className="flex items-start justify-between gap-3">
            <Input
              value={day.name}
              onChange={(event) => renameDay(day.id, event.target.value)}
            />
            <Button
              className="min-h-12 border border-red-400/30 bg-red-500/10 px-3 text-red-200 hover:bg-red-500/20"
              onClick={() => deleteDay(day.id)}
              type="button"
            >
              Delete
            </Button>
          </div>

          {day.exercises.length === 0 ? (
            <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-400">
              No exercises yet.
            </p>
          ) : null}

          <div className="space-y-3">
            {day.exercises.map((exercise, index) =>
              editingExerciseId === exercise.id ? (
                <ExerciseEditor
                  form={exerciseForms[exercise.id] ?? exerciseToForm(exercise)}
                  key={exercise.id}
                  onCancel={() => setEditingExerciseId(null)}
                  onChange={(form) => setExerciseForm(exercise.id, form)}
                  onSave={() => saveExercise(day.id, exercise)}
                />
              ) : (
                <ExerciseCard
                  canMoveDown={index < day.exercises.length - 1}
                  canMoveUp={index > 0}
                  exercise={exercise}
                  key={exercise.id}
                  onDelete={() => deleteExercise(day.id, exercise.id)}
                  onEdit={() => {
                    setExerciseForm(exercise.id, exerciseToForm(exercise));
                    setEditingExerciseId(exercise.id);
                  }}
                  onMoveDown={() => moveExercise(day.id, exercise.id, 1)}
                  onMoveUp={() => moveExercise(day.id, exercise.id, -1)}
                />
              ),
            )}
          </div>

          <ExerciseEditor
            form={exerciseForms[`new-${day.id}`] ?? emptyExerciseForm}
            onChange={(form) => setExerciseForm(`new-${day.id}`, form)}
            onSave={() => addExercise(day.id)}
            saveLabel="Add exercise"
          />
        </Card>
      ))}
    </div>
  );
}

function TrainingSuggestionCard({
  onApply,
  onCopy,
  onEdit,
  onIgnore,
  suggestion,
}: {
  onApply: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onIgnore: () => void;
  suggestion: TrainingSuggestion;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-muted px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{suggestion.exercise_name}</p>
          <p className="mt-1 text-xs uppercase tracking-wide text-accent">
            {suggestion.status} · {suggestion.suggestion_type}
          </p>
        </div>
        <span className="rounded-full bg-background/70 px-2 py-1 text-xs text-slate-300">
          local
        </span>
      </div>
      <p className="text-sm text-slate-100">{suggestion.suggestion_text}</p>
      <p className="text-sm text-slate-400">{suggestion.reason}</p>
      <div className="grid grid-cols-2 gap-2">
        <SmallButton onClick={onApply}>Apply suggestion</SmallButton>
        <SmallButton onClick={onEdit}>Edit manually</SmallButton>
        <SmallButton onClick={onCopy}>Copy context</SmallButton>
        <SmallButton danger onClick={onIgnore}>
          Ignore
        </SmallButton>
      </div>
    </div>
  );
}

function ReadinessMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function WorkoutExerciseLogger({
  completed,
  exercise,
  onAddSet,
  onComplete,
  onUpdateSet,
  onUseLastWeights,
  sets,
}: {
  completed: boolean;
  exercise: TrainingExercise;
  onAddSet: () => void;
  onComplete: () => void;
  onUpdateSet: (setIndex: number, patch: Partial<SetFormState>) => void;
  onUseLastWeights: () => void;
  sets: SetFormState[];
}) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-muted px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{exercise.name}</p>
          <p className="mt-1 text-sm text-slate-400">
            Target: {exercise.target_sets} sets · {exercise.rep_min}-{exercise.rep_max} reps ·
            RIR {exercise.target_rir_min}-{exercise.target_rir_max}
          </p>
        </div>
        {completed ? (
          <span className="rounded-full bg-accent/15 px-2 py-1 text-xs font-semibold text-accent">
            done
          </span>
        ) : null}
      </div>

      <div className="space-y-3">
        {sets.map((set, index) => (
          <WorkoutSetRow
            key={`${exercise.id}-${index}`}
            onChange={(patch) => onUpdateSet(index, patch)}
            set={set}
            setNumber={index + 1}
          />
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <SmallButton onClick={onAddSet}>Add set</SmallButton>
        <SmallButton onClick={onUseLastWeights}>Use last weights</SmallButton>
        <SmallButton onClick={onComplete}>Complete exercise</SmallButton>
      </div>
    </div>
  );
}

function WorkoutSetRow({
  onChange,
  set,
  setNumber,
}: {
  onChange: (patch: Partial<SetFormState>) => void;
  set: SetFormState;
  setNumber: number;
}) {
  return (
    <div className="space-y-2 rounded-lg bg-background/50 p-3">
      <p className="text-xs font-semibold text-slate-400">Set {setNumber}</p>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Weight kg"
          step="0.5"
          value={set.weight_kg}
          onChange={(value) => onChange({ weight_kg: value })}
        />
        <NumberField
          label="Reps"
          value={set.reps}
          onChange={(value) => onChange({ reps: value })}
        />
      </div>
      <RirSelector value={set.rir} onChange={(rir) => onChange({ rir })} />
      <Input
        placeholder="Optional notes"
        value={set.notes}
        onChange={(event) => onChange({ notes: event.target.value })}
      />
    </div>
  );
}

function RirSelector({
  onChange,
  value,
}: {
  onChange: (value: RirValue) => void;
  value: RirValue;
}) {
  const options: Array<{ label: string; value: RirValue }> = [
    { label: "0", value: "0" },
    { label: "1", value: "1" },
    { label: "2", value: "2" },
    { label: "3", value: "3" },
    { label: "4+", value: "4" },
  ];

  return (
    <div className="space-y-1">
      <p className="text-xs text-slate-400">RIR</p>
      <div className="grid grid-cols-5 gap-1">
        {options.map((option) => (
          <button
            className={`min-h-10 rounded-lg text-sm font-semibold transition ${
              value === option.value
                ? "bg-accent text-slate-950"
                : "bg-muted text-slate-300"
            }`}
            key={option.value}
            onClick={() => onChange(option.value)}
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted px-2 py-3">
      <p className="font-semibold">{value}</p>
      <p className="text-xs text-slate-400">{label}</p>
    </div>
  );
}

function DashboardCard({
  detail,
  title,
  value,
}: {
  detail: string;
  title: string;
  value: string;
}) {
  return (
    <Card className="space-y-1">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="font-semibold">{value}</p>
      <p className="text-sm text-slate-400">{detail}</p>
    </Card>
  );
}

function ExerciseCard({
  canMoveDown,
  canMoveUp,
  exercise,
  onDelete,
  onEdit,
  onMoveDown,
  onMoveUp,
}: {
  canMoveDown: boolean;
  canMoveUp: boolean;
  exercise: TrainingExercise;
  onDelete: () => void;
  onEdit: () => void;
  onMoveDown: () => void;
  onMoveUp: () => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-muted px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{exercise.name}</p>
          <p className="mt-1 text-sm text-slate-400">
            {exercise.target_sets} sets · {exercise.rep_min}-{exercise.rep_max} reps · RIR{" "}
            {exercise.target_rir_min}-{exercise.target_rir_max}
          </p>
        </div>
        <p className="shrink-0 text-xs text-slate-400">{exercise.rest_seconds}s</p>
      </div>
      {exercise.notes ? <p className="text-sm text-slate-300">{exercise.notes}</p> : null}
      <div className="grid grid-cols-4 gap-2">
        <SmallButton disabled={!canMoveUp} onClick={onMoveUp}>
          Up
        </SmallButton>
        <SmallButton disabled={!canMoveDown} onClick={onMoveDown}>
          Down
        </SmallButton>
        <SmallButton onClick={onEdit}>Edit</SmallButton>
        <SmallButton danger onClick={onDelete}>
          Delete
        </SmallButton>
      </div>
    </div>
  );
}

function ExerciseEditor({
  form,
  onCancel,
  onChange,
  onSave,
  saveLabel = "Save",
}: {
  form: ExerciseFormState;
  onCancel?: () => void;
  onChange: (form: ExerciseFormState) => void;
  onSave: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-white/10 bg-background/40 px-3 py-3">
      <Input
        placeholder="Exercise name"
        value={form.name}
        onChange={(event) => onChange({ ...form, name: event.target.value })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Sets"
          value={form.target_sets}
          onChange={(value) => onChange({ ...form, target_sets: value })}
        />
        <NumberField
          label="Rest seconds"
          value={form.rest_seconds}
          onChange={(value) => onChange({ ...form, rest_seconds: value })}
        />
        <NumberField
          label="Rep min"
          value={form.rep_min}
          onChange={(value) => onChange({ ...form, rep_min: value })}
        />
        <NumberField
          label="Rep max"
          value={form.rep_max}
          onChange={(value) => onChange({ ...form, rep_max: value })}
        />
        <NumberField
          label="RIR min"
          value={form.target_rir_min}
          onChange={(value) => onChange({ ...form, target_rir_min: value })}
        />
        <NumberField
          label="RIR max"
          value={form.target_rir_max}
          onChange={(value) => onChange({ ...form, target_rir_max: value })}
        />
        <NumberField
          label="Increment kg"
          step="0.5"
          value={form.load_increment_kg}
          onChange={(value) => onChange({ ...form, load_increment_kg: value })}
        />
      </div>
      <textarea
        className="min-h-20 w-full rounded-lg border border-white/10 bg-muted px-4 py-3 text-base text-white outline-none transition placeholder:text-slate-500 focus:border-accent focus:ring-2 focus:ring-accent/30 sm:text-sm"
        placeholder="Notes"
        value={form.notes}
        onChange={(event) => onChange({ ...form, notes: event.target.value })}
      />
      <div className={onCancel ? "grid grid-cols-2 gap-2" : ""}>
        <Button className="w-full" onClick={onSave} type="button">
          {saveLabel}
        </Button>
        {onCancel ? (
          <Button
            className="w-full border border-white/10 bg-muted text-white hover:bg-slate-700"
            onClick={onCancel}
            type="button"
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function NumberField({
  label,
  onChange,
  step = "1",
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  step?: string;
  value: string;
}) {
  return (
    <label className="space-y-1">
      <span className="text-xs text-slate-400">{label}</span>
      <Input
        inputMode="decimal"
        step={step}
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function SmallButton({
  children,
  danger = false,
  disabled,
  onClick,
}: {
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`min-h-9 rounded-lg px-2 text-xs font-semibold transition ${
        danger
          ? "border border-red-400/30 bg-red-500/10 text-red-200"
          : "bg-background/70 text-slate-200"
      } disabled:opacity-40`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}
