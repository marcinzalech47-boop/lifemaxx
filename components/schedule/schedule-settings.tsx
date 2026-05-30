"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  AcneRisk,
  DailySchedule,
  FridgeItem,
  MealContext,
  MealSuggestion,
  MealTimingBlock as TimingBlock,
} from "@/lib/types/domain";

const SCHEDULE_STORAGE_KEY = "masscoach:daily-schedule";
const BLOCKS_STORAGE_KEY = "masscoach:meal-timing-blocks";
const MEALS_STORAGE_KEY = "masscoach:today-meals";
const FRIDGE_STORAGE_KEY = "masscoach:fridge-items";
const TARGET_CALORIES = 4000;
const MAX_PREP_MINUTES = 15;

type FormState = {
  wake_time: string;
  school_start_time: string;
  school_end_time: string;
  gym_time: string;
  sleep_time: string;
  can_eat_at_school: boolean;
  meals_per_day: string;
};

type BlockTemplate = {
  label: string;
  meal_type: string;
  target_kcal: number;
  reason: string;
  acne_risk: AcneRisk;
  time: string;
};

const defaultForm: FormState = {
  wake_time: "06:30",
  school_start_time: "08:00",
  school_end_time: "15:00",
  gym_time: "17:30",
  sleep_time: "22:30",
  can_eat_at_school: true,
  meals_per_day: "6",
};

function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function normalizeTime(value: string | null) {
  return value ? value.slice(0, 5) : "";
}

function timeToMinutes(value: string) {
  const [hours = "0", minutes = "0"] = value.split(":");
  return Number(hours) * 60 + Number(minutes);
}

function minutesToTime(totalMinutes: number) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function rowToForm(schedule: DailySchedule): FormState {
  return {
    wake_time: normalizeTime(schedule.wake_time),
    school_start_time: normalizeTime(schedule.school_start_time),
    school_end_time: normalizeTime(schedule.school_end_time),
    gym_time: normalizeTime(schedule.gym_time),
    sleep_time: normalizeTime(schedule.sleep_time),
    can_eat_at_school: schedule.can_eat_at_school,
    meals_per_day: String(schedule.meals_per_day),
  };
}

function formToPayload(form: FormState) {
  return {
    wake_time: form.wake_time,
    school_start_time: form.school_start_time || null,
    school_end_time: form.school_end_time || null,
    gym_time: form.gym_time || null,
    sleep_time: form.sleep_time,
    can_eat_at_school: form.can_eat_at_school,
    meals_per_day: Number(form.meals_per_day) || 6,
  };
}

function createLocalSchedule(form: FormState): DailySchedule {
  return {
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    ...formToPayload(form),
  };
}

function loadLocalSchedule() {
  try {
    const rawSchedule = window.localStorage.getItem(SCHEDULE_STORAGE_KEY);
    return rawSchedule ? (JSON.parse(rawSchedule) as DailySchedule) : null;
  } catch {
    return null;
  }
}

function saveLocalSchedule(schedule: DailySchedule) {
  window.localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(schedule));
}

function loadLocalBlocks() {
  try {
    const rawBlocks = window.localStorage.getItem(BLOCKS_STORAGE_KEY);
    return rawBlocks ? sortBlocks(JSON.parse(rawBlocks) as TimingBlock[]) : [];
  } catch {
    return [];
  }
}

function saveLocalBlocks(blocks: TimingBlock[]) {
  window.localStorage.setItem(BLOCKS_STORAGE_KEY, JSON.stringify(sortBlocks(blocks)));
}

function loadLocalFridgeItems() {
  try {
    const rawItems = window.localStorage.getItem(FRIDGE_STORAGE_KEY);
    return rawItems ? (JSON.parse(rawItems) as FridgeItem[]) : [];
  } catch {
    return [];
  }
}

function formatTime(value: string | null) {
  return value ? value.slice(0, 5) : "not set";
}

function sortBlocks(blocks: TimingBlock[]) {
  return [...blocks].sort((a, b) => normalizeTime(a.time).localeCompare(normalizeTime(b.time)));
}

function normalizeCalories(blocks: BlockTemplate[]) {
  const total = blocks.reduce((sum, block) => sum + block.target_kcal, 0);
  let runningTotal = 0;

  return blocks.map((block, index) => {
    if (index === blocks.length - 1) {
      return { ...block, target_kcal: TARGET_CALORIES - runningTotal };
    }

    const normalizedKcal = Math.round((block.target_kcal / total) * TARGET_CALORIES);
    runningTotal += normalizedKcal;
    return { ...block, target_kcal: normalizedKcal };
  });
}

function adjustCount(blocks: BlockTemplate[], mealsPerDay: number) {
  if (blocks.length === mealsPerDay) {
    return blocks;
  }

  if (blocks.length > mealsPerDay) {
    return normalizeCalories(blocks.slice(0, mealsPerDay));
  }

  const extraCount = mealsPerDay - blocks.length;
  const extras = Array.from({ length: extraCount }, (_, index) => ({
    label: `Extra calorie top-up ${index + 1}`,
    meal_type: "extra",
    target_kcal: 350,
    reason: "dodatkowe dobicie kalorii bez AI",
    acne_risk: "medium" as AcneRisk,
    time: minutesToTime(timeToMinutes(blocks[blocks.length - 1].time) - 45 * (extraCount - index)),
  }));

  return normalizeCalories([...blocks, ...extras]);
}

function buildTimingTemplates(schedule: DailySchedule): BlockTemplate[] {
  const wake = timeToMinutes(normalizeTime(schedule.wake_time) || "06:30");
  const schoolStart = schedule.school_start_time
    ? timeToMinutes(normalizeTime(schedule.school_start_time))
    : wake + 90;
  const schoolEnd = schedule.school_end_time
    ? timeToMinutes(normalizeTime(schedule.school_end_time))
    : schoolStart + 420;
  const sleep = timeToMinutes(normalizeTime(schedule.sleep_time) || "22:30");
  const hasGym = Boolean(schedule.gym_time);
  const gym = hasGym ? timeToMinutes(normalizeTime(schedule.gym_time)) : null;

  if (hasGym && gym !== null) {
    return [
      {
        label: "Breakfast / przed szkołą",
        meal_type: "breakfast",
        target_kcal: 800,
        reason: "duży start dnia pod 4000 kcal",
        acne_risk: "low",
        time: minutesToTime(Math.min(wake + 30, schoolStart - 45)),
      },
      {
        label: "School snack / w szkole",
        meal_type: "school_snack",
        target_kcal: 500,
        reason: schedule.can_eat_at_school
          ? "łatwe jedzenie w szkole"
          : "spakuj coś szybkiego przed szkołą",
        acne_risk: "medium",
        time: minutesToTime(schoolStart + 150),
      },
      {
        label: "Lunch / po szkole",
        meal_type: "lunch",
        target_kcal: 700,
        reason: "solidny posiłek po szkole",
        acne_risk: "low",
        time: minutesToTime(schoolEnd + 30),
      },
      {
        label: "Pre workout",
        meal_type: "pre_workout",
        target_kcal: 600,
        reason: "więcej węgli i białko, mniej tłuszczu/błonnika",
        acne_risk: "medium",
        time: minutesToTime(gym - 90),
      },
      {
        label: "Post workout",
        meal_type: "post_workout",
        target_kcal: 900,
        reason: "duży posiłek pod regenerację i dobicie kalorii",
        acne_risk: "low",
        time: minutesToTime(gym + 60),
      },
      {
        label: "Evening / przed snem",
        meal_type: "evening",
        target_kcal: 500,
        reason: "łatwe dobicie kalorii przed snem",
        acne_risk: "medium",
        time: minutesToTime(sleep - 60),
      },
    ];
  }

  return [
    {
      label: "Breakfast / przed szkołą",
      meal_type: "breakfast",
      target_kcal: 850,
      reason: "duży start dnia pod 4000 kcal",
      acne_risk: "low",
      time: minutesToTime(Math.min(wake + 30, schoolStart - 45)),
    },
    {
      label: "School snack / w szkole",
      meal_type: "school_snack",
      target_kcal: 650,
      reason: schedule.can_eat_at_school
        ? "łatwe jedzenie w szkole"
        : "spakuj coś szybkiego przed szkołą",
      acne_risk: "medium",
      time: minutesToTime(schoolStart + 150),
    },
    {
      label: "Lunch / po szkole",
      meal_type: "lunch",
      target_kcal: 850,
      reason: "większy posiłek po szkole",
      acne_risk: "low",
      time: minutesToTime(schoolEnd + 30),
    },
    {
      label: "Dinner",
      meal_type: "dinner",
      target_kcal: 1050,
      reason: "główny posiłek do domknięcia kalorii",
      acne_risk: "low",
      time: minutesToTime(Math.min(schoolEnd + 210, sleep - 180)),
    },
    {
      label: "Evening / przed snem",
      meal_type: "evening",
      target_kcal: 600,
      reason: "łatwe dobicie kalorii przed snem",
      acne_risk: "medium",
      time: minutesToTime(sleep - 60),
    },
  ];
}

function generateBlocks(schedule: DailySchedule): TimingBlock[] {
  const templates = adjustCount(buildTimingTemplates(schedule), schedule.meals_per_day);

  return sortBlocks(
    templates.map((template) => ({
      id: crypto.randomUUID(),
      schedule_id: schedule.id,
      time: template.time,
      label: template.label,
      meal_type: template.meal_type,
      target_kcal: template.target_kcal,
      reason: template.reason,
      acne_risk: template.acne_risk,
      prep_minutes: MAX_PREP_MINUTES,
      completed: false,
      linked_meal_id: null,
      created_at: new Date().toISOString(),
    })),
  );
}

function appendLocalMealFromBlock(block: TimingBlock) {
  const rawMeals = window.localStorage.getItem(MEALS_STORAGE_KEY);
  const meals = rawMeals ? (JSON.parse(rawMeals) as unknown[]) : [];
  const meal = {
    id: crypto.randomUUID(),
    name: block.label,
    total_kcal: block.target_kcal,
    protein_g: null,
    carbs_g: null,
    fat_g: null,
    logged_at: new Date().toISOString(),
  };

  window.localStorage.setItem(MEALS_STORAGE_KEY, JSON.stringify([meal, ...meals]));
  return meal.id;
}

function appendLocalMealFromSuggestion(suggestion: MealSuggestion) {
  const rawMeals = window.localStorage.getItem(MEALS_STORAGE_KEY);
  const meals = rawMeals ? (JSON.parse(rawMeals) as unknown[]) : [];
  const meal = {
    id: crypto.randomUUID(),
    name: suggestion.name,
    total_kcal: Math.round(suggestion.calories_estimate),
    protein_g: suggestion.protein_estimate_g,
    carbs_g: suggestion.carbs_estimate_g,
    fat_g: suggestion.fat_estimate_g,
    acne_risk: suggestion.acne_risk,
    logged_at: new Date().toISOString(),
  };

  window.localStorage.setItem(MEALS_STORAGE_KEY, JSON.stringify([meal, ...meals]));
  return meal.id;
}

function isToday(value: string) {
  return value.slice(0, 10) === new Date().toISOString().slice(0, 10);
}

function getLocalKcalEatenToday() {
  try {
    const rawMeals = window.localStorage.getItem(MEALS_STORAGE_KEY);
    const meals = rawMeals
      ? (JSON.parse(rawMeals) as Array<{ total_kcal?: number; logged_at?: string }>)
      : [];

    return meals
      .filter((meal) => meal.logged_at && isToday(meal.logged_at))
      .reduce((sum, meal) => sum + (meal.total_kcal ?? 0), 0);
  } catch {
    return 0;
  }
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

export function ScheduleSettings() {
  const [schedule, setSchedule] = useState<DailySchedule | null>(null);
  const [blocks, setBlocks] = useState<TimingBlock[]>([]);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [suggestingBlockId, setSuggestingBlockId] = useState<string | null>(null);
  const [addingSuggestionId, setAddingSuggestionId] = useState<string | null>(null);
  const [suggestionsByBlock, setSuggestionsByBlock] = useState<
    Record<string, MealSuggestion[]>
  >({});
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "mock">(
    "loading",
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadSchedule() {
      setIsLoading(true);

      if (!hasSupabaseEnv()) {
        const localSchedule = loadLocalSchedule();

        if (!isMounted) {
          return;
        }

        if (localSchedule) {
          setSchedule(localSchedule);
          setForm(rowToForm(localSchedule));
        }

        setBlocks(loadLocalBlocks());
        setStorageMode("mock");
        setMessage("Mock mode: add Supabase env vars to persist day settings.");
        setIsLoading(false);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        const localSchedule = loadLocalSchedule();

        if (!isMounted) {
          return;
        }

        if (localSchedule) {
          setSchedule(localSchedule);
          setForm(rowToForm(localSchedule));
        }

        setBlocks(loadLocalBlocks());
        setStorageMode("mock");
        setMessage("Mock mode: Supabase is configured, but no user is signed in yet.");
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("daily_schedules")
        .select(
          "id,wake_time,school_start_time,school_end_time,gym_time,sleep_time,can_eat_at_school,meals_per_day,created_at",
        )
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!isMounted) {
        return;
      }

      if (error) {
        const localSchedule = loadLocalSchedule();
        if (localSchedule) {
          setSchedule(localSchedule);
          setForm(rowToForm(localSchedule));
        }
        setBlocks(loadLocalBlocks());
        setStorageMode("mock");
        setMessage(`Mock mode: Supabase read failed (${error.message}).`);
      } else if (data) {
        setSchedule(data);
        setForm(rowToForm(data));
        setStorageMode("supabase");
        setMessage("Synced with Supabase.");

        const { data: blockData } = await supabase
          .from("meal_timing_blocks")
          .select(
            "id,schedule_id,time,label,meal_type,target_kcal,reason,acne_risk,prep_minutes,completed,linked_meal_id,created_at",
          )
          .eq("schedule_id", data.id)
          .order("time", { ascending: true });

        if (isMounted) {
          setBlocks(sortBlocks(blockData ?? []));
        }
      } else {
        setStorageMode("supabase");
        setMessage("No schedule saved yet. Defaults are ready.");
      }

      setIsLoading(false);
    }

    loadSchedule();

    return () => {
      isMounted = false;
    };
  }, []);

  async function saveSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const payload = formToPayload(form);
    if (!payload.wake_time || !payload.sleep_time || payload.meals_per_day < 1) {
      setMessage("Wake time, sleep time and meals per day are required.");
      return;
    }

    setIsSaving(true);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const request = schedule?.id
          ? supabase
              .from("daily_schedules")
              .update(payload)
              .eq("id", schedule.id)
              .select(
                "id,wake_time,school_start_time,school_end_time,gym_time,sleep_time,can_eat_at_school,meals_per_day,created_at",
              )
              .single()
          : supabase
              .from("daily_schedules")
              .insert({ ...payload, user_id: user.id })
              .select(
                "id,wake_time,school_start_time,school_end_time,gym_time,sleep_time,can_eat_at_school,meals_per_day,created_at",
              )
              .single();

        const { data, error } = await request;

        if (!error && data) {
          setSchedule(data);
          setForm(rowToForm(data));
          setMessage("Day settings saved to Supabase.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Settings saved locally.");
      }
    }

    const localSchedule: DailySchedule = schedule
      ? { ...schedule, ...payload }
      : createLocalSchedule(form);

    setSchedule(localSchedule);
    setForm(rowToForm(localSchedule));
    saveLocalSchedule(localSchedule);
    setStorageMode("mock");
    setMessage("Day settings saved in local mock storage.");
    setIsSaving(false);
  }

  async function generateTimingPlan() {
    const currentSchedule = schedule ?? createLocalSchedule(form);
    setIsGenerating(true);

    if (!schedule) {
      setSchedule(currentSchedule);
      saveLocalSchedule(currentSchedule);
    }

    const generatedBlocks = generateBlocks(currentSchedule);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        await supabase.from("meal_timing_blocks").delete().eq("schedule_id", currentSchedule.id);

        const { data, error } = await supabase
          .from("meal_timing_blocks")
          .insert(
            generatedBlocks.map((block) => ({
              schedule_id: block.schedule_id,
              user_id: user.id,
              time: block.time,
              label: block.label,
              meal_type: block.meal_type,
              target_kcal: block.target_kcal,
              reason: block.reason,
              acne_risk: block.acne_risk,
              prep_minutes: block.prep_minutes,
              completed: false,
              linked_meal_id: null,
            })),
          )
          .select(
            "id,schedule_id,time,label,meal_type,target_kcal,reason,acne_risk,prep_minutes,completed,linked_meal_id,created_at",
          );

        if (!error && data) {
          setBlocks(sortBlocks(data));
          setMessage("Timing plan generated without AI and saved to Supabase.");
          setIsGenerating(false);
          return;
        }

        setMessage(error?.message ?? "Supabase generation failed. Saved locally.");
      }
    }

    setBlocks(generatedBlocks);
    saveLocalBlocks(generatedBlocks);
    setStorageMode("mock");
    setMessage("Timing plan generated offline without AI.");
    setIsGenerating(false);
  }

  async function updateBlock(blockId: string, updates: Partial<TimingBlock>) {
    const nextBlocks = sortBlocks(
      blocks.map((block) => (block.id === blockId ? { ...block, ...updates } : block)),
    );

    setBlocks(nextBlocks);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("meal_timing_blocks")
        .update(updates)
        .eq("id", blockId);

      if (error) {
        setMessage(`Block update failed: ${error.message}`);
        return;
      }
    } else {
      saveLocalBlocks(nextBlocks);
    }
  }

  async function markDone(block: TimingBlock) {
    await updateBlock(block.id, { completed: !block.completed });
    setMessage(block.completed ? "Timing block marked as open." : "Timing block marked as done.");
  }

  async function addMealFromBlock(block: TimingBlock) {
    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("meals")
          .insert({
            user_id: user.id,
            name: block.label,
            total_kcal: block.target_kcal,
            logged_at: new Date().toISOString(),
          })
          .select("id")
          .single();

        if (!error && data) {
          await updateBlock(block.id, { completed: true, linked_meal_id: data.id });
          setMessage("Meal added from timing block.");
          return;
        }

        setMessage(error?.message ?? "Supabase meal save failed. Meal saved locally.");
      }
    }

    const mealId = appendLocalMealFromBlock(block);
    await updateBlock(block.id, { completed: true, linked_meal_id: mealId });
    setStorageMode("mock");
    setMessage("Meal added locally from timing block.");
  }

  async function getFridgeItemsForSuggestions() {
    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("fridge_items")
          .select(
            "id,name,quantity_text,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,acne_risk,tags,expires_at,created_at",
          )
          .order("name", { ascending: true });

        if (!error && data) {
          return data;
        }
      }
    }

    return loadLocalFridgeItems();
  }

  async function getKcalEatenToday() {
    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);

        const { data, error } = await supabase
          .from("meals")
          .select("total_kcal,logged_at")
          .gte("logged_at", start.toISOString())
          .lt("logged_at", end.toISOString());

        if (!error && data) {
          return data.reduce((sum, meal) => sum + meal.total_kcal, 0);
        }
      }
    }

    return getLocalKcalEatenToday();
  }

  async function suggestMeals(block: TimingBlock) {
    setSuggestingBlockId(block.id);

    const fridgeItems = await getFridgeItemsForSuggestions();
    const kcalEatenToday = await getKcalEatenToday();
    const mealType = toMealContext(block.meal_type);

    try {
      const response = await fetch("/api/suggest-meals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          timing_block_id: block.id,
          current_kcal_eaten_today: kcalEatenToday,
          kcal_left_today: Math.max(TARGET_CALORIES - kcalEatenToday, 0),
          fridge_items: fridgeItems,
          target_kcal: block.target_kcal,
          meal_type: mealType,
          max_prep_minutes: MAX_PREP_MINUTES,
        }),
      });

      if (!response.ok) {
        setMessage("Meal suggestions failed. Try again in a moment.");
        setSuggestingBlockId(null);
        return;
      }

      const data = (await response.json()) as { suggestions?: MealSuggestion[] };
      setSuggestionsByBlock((current) => ({
        ...current,
        [block.id]: data.suggestions ?? [],
      }));
      setMessage("Meal suggestions ready. Pick one to save it.");
    } catch {
      setMessage("Meal suggestions failed. Try again in a moment.");
    }

    setSuggestingBlockId(null);
  }

  async function addSuggestedMeal(block: TimingBlock, suggestion: MealSuggestion) {
    const suggestionId = `${block.id}-${suggestion.name}`;
    setAddingSuggestionId(suggestionId);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("meals")
          .insert({
            user_id: user.id,
            name: suggestion.name,
            total_kcal: Math.round(suggestion.calories_estimate),
            protein_g: suggestion.protein_estimate_g,
            carbs_g: suggestion.carbs_estimate_g,
            fat_g: suggestion.fat_estimate_g,
            acne_risk: suggestion.acne_risk,
            logged_at: new Date().toISOString(),
          })
          .select("id")
          .single();

        if (!error && data) {
          await updateBlock(block.id, { completed: true, linked_meal_id: data.id });
          setMessage("Suggested meal added to meals.");
          setAddingSuggestionId(null);
          return;
        }

        setMessage(error?.message ?? "Supabase meal save failed. Meal saved locally.");
      }
    }

    const mealId = appendLocalMealFromSuggestion(suggestion);
    await updateBlock(block.id, { completed: true, linked_meal_id: mealId });
    setStorageMode("mock");
    setMessage("Suggested meal added locally.");
    setAddingSuggestionId(null);
  }

  const visibleSchedule = schedule ?? createLocalSchedule(form);

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Timing</p>
        <h1 className="text-3xl font-bold tracking-normal">Schedule</h1>
        <p className="text-sm text-slate-400">
          Configure the day before generating meal timing.
        </p>
      </header>

      <Card className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-lg bg-muted px-2 py-3">
          <p className="font-semibold">{TARGET_CALORIES}</p>
          <p className="text-xs text-slate-400">kcal target</p>
        </div>
        <div className="rounded-lg bg-muted px-2 py-3">
          <p className="font-semibold">{visibleSchedule.meals_per_day}</p>
          <p className="text-xs text-slate-400">meals</p>
        </div>
        <div className="rounded-lg bg-muted px-2 py-3">
          <p className="font-semibold">{MAX_PREP_MINUTES}</p>
          <p className="text-xs text-slate-400">prep min</p>
        </div>
      </Card>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      <Card className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Smart Notifications</h2>
          <p className="mt-1 text-sm text-slate-400">
            Set meal, workout, calorie catch-up and weight reminders.
          </p>
        </div>
        <Link
          className="inline-flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300"
          href="/settings/notifications"
        >
          Configure
        </Link>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Current settings</h2>
          <p className="text-xs uppercase tracking-wider text-slate-500">
            {storageMode === "supabase" ? "Supabase" : "Mock"}
          </p>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Setting label="Wake" value={formatTime(visibleSchedule.wake_time)} />
            <Setting label="School start" value={formatTime(visibleSchedule.school_start_time)} />
            <Setting label="School end" value={formatTime(visibleSchedule.school_end_time)} />
            <Setting label="Gym" value={formatTime(visibleSchedule.gym_time)} />
            <Setting label="Sleep" value={formatTime(visibleSchedule.sleep_time)} />
            <Setting
              label="School food"
              value={visibleSchedule.can_eat_at_school ? "yes" : "no"}
            />
          </div>
        )}
      </Card>

      <Card>
        <form className="space-y-3" onSubmit={saveSchedule}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Wake time">
              <Input
                type="time"
                value={form.wake_time}
                onChange={(event) => setForm({ ...form, wake_time: event.target.value })}
              />
            </Field>
            <Field label="Sleep time">
              <Input
                type="time"
                value={form.sleep_time}
                onChange={(event) => setForm({ ...form, sleep_time: event.target.value })}
              />
            </Field>
            <Field label="School start">
              <Input
                type="time"
                value={form.school_start_time}
                onChange={(event) =>
                  setForm({ ...form, school_start_time: event.target.value })
                }
              />
            </Field>
            <Field label="School end">
              <Input
                type="time"
                value={form.school_end_time}
                onChange={(event) =>
                  setForm({ ...form, school_end_time: event.target.value })
                }
              />
            </Field>
            <Field label="Gym time">
              <Input
                type="time"
                value={form.gym_time}
                onChange={(event) => setForm({ ...form, gym_time: event.target.value })}
              />
            </Field>
            <Field label="Meals per day">
              <Input
                inputMode="numeric"
                min="1"
                type="number"
                value={form.meals_per_day}
                onChange={(event) =>
                  setForm({ ...form, meals_per_day: event.target.value })
                }
              />
            </Field>
          </div>

          <label className="flex items-center justify-between rounded-lg bg-muted px-4 py-3 text-sm">
            <span>Can eat at school</span>
            <input
              checked={form.can_eat_at_school}
              className="h-5 w-5 accent-accent"
              onChange={(event) =>
                setForm({ ...form, can_eat_at_school: event.target.checked })
              }
              type="checkbox"
            />
          </label>

          <Button className="w-full" disabled={isSaving} type="submit">
            {isSaving ? "Saving..." : "Save day settings"}
          </Button>
        </form>
      </Card>

      <Button
        className="w-full border border-white/10 bg-muted text-white hover:bg-slate-700"
        disabled={isGenerating}
        onClick={generateTimingPlan}
        type="button"
      >
        {isGenerating ? "Generating..." : "Generate timing plan"}
      </Button>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Day timeline</h2>
          <p className="text-xs text-slate-400">{blocks.length} blocks</p>
        </div>

        {blocks.length === 0 ? (
          <Card>
            <p className="font-semibold">No timing plan yet</p>
            <p className="mt-1 text-sm text-slate-400">
              Generate a deterministic plan from your day settings.
            </p>
          </Card>
        ) : null}

        {blocks.map((block) => (
          <Card className="space-y-3" key={block.id}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-accent">{formatTime(block.time)}</p>
                <p className="mt-1 font-semibold">{block.label}</p>
                <p className="text-sm text-slate-400">{block.meal_type}</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold">{block.target_kcal}</p>
                <p className="text-xs text-slate-400">kcal</p>
              </div>
            </div>
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-slate-300">
              {block.reason}
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-muted px-2 py-1 text-slate-300">
                acne {block.acne_risk ?? "medium"}
              </span>
              <span className="rounded-full bg-muted px-2 py-1 text-slate-300">
                prep {block.prep_minutes ?? MAX_PREP_MINUTES} min
              </span>
              {block.completed ? (
                <span className="rounded-full bg-accent-soft px-2 py-1 text-emerald-200">
                  done
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                className={
                  block.completed
                    ? "h-9 border border-white/10 bg-muted text-white hover:bg-slate-700"
                    : "h-9"
                }
                onClick={() => markDone(block)}
                type="button"
              >
                {block.completed ? "Undo done" : "Mark as done"}
              </Button>
              <Button
                className="h-9 border border-white/10 bg-muted text-white hover:bg-slate-700"
                onClick={() => addMealFromBlock(block)}
                type="button"
              >
                Add meal from this block
              </Button>
            </div>
            <Button
              className="h-9 w-full border border-white/10 bg-muted text-white hover:bg-slate-700"
              disabled={suggestingBlockId === block.id}
              onClick={() => suggestMeals(block)}
              type="button"
            >
              {suggestingBlockId === block.id ? "Suggesting..." : "Suggest meals"}
            </Button>

            {suggestionsByBlock[block.id]?.length ? (
              <div className="space-y-2">
                {suggestionsByBlock[block.id].map((suggestion) => {
                  const suggestionId = `${block.id}-${suggestion.name}`;

                  return (
                    <div
                      className="space-y-3 rounded-lg border border-white/10 bg-muted px-3 py-3"
                      key={suggestionId}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{suggestion.name}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            {suggestion.target_context} · {suggestion.prep_minutes} min
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">{suggestion.calories_estimate}</p>
                          <p className="text-xs text-slate-400">kcal</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <Macro label="P" value={suggestion.protein_estimate_g} />
                        <Macro label="C" value={suggestion.carbs_estimate_g} />
                        <Macro label="F" value={suggestion.fat_estimate_g} />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {suggestion.ingredients_used.map((ingredient) => (
                          <span
                            className="rounded-full bg-background/60 px-2 py-1 text-xs text-slate-300"
                            key={ingredient}
                          >
                            {ingredient}
                          </span>
                        ))}
                        <span className="rounded-full bg-background/60 px-2 py-1 text-xs text-slate-300">
                          acne {suggestion.acne_risk}
                        </span>
                      </div>

                      <p className="text-sm text-slate-300">
                        {suggestion.why_good_for_goal}
                      </p>
                      <p className="text-xs text-slate-400">
                        {suggestion.timing_reason}
                      </p>

                      <ol className="space-y-1 text-sm text-slate-300">
                        {suggestion.instructions.map((instruction) => (
                          <li key={instruction}>{instruction}</li>
                        ))}
                      </ol>

                      {suggestion.missing_optional_ingredients.length ? (
                        <p className="text-xs text-slate-500">
                          Optional: {suggestion.missing_optional_ingredients.join(", ")}
                        </p>
                      ) : null}

                      <Button
                        className="h-9 w-full"
                        disabled={addingSuggestionId === suggestionId}
                        onClick={() => addSuggestedMeal(block, suggestion)}
                        type="button"
                      >
                        {addingSuggestionId === suggestionId
                          ? "Adding..."
                          : "Add to meals"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </Card>
        ))}
      </section>
    </div>
  );
}

function Setting({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function Macro({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-background/60 px-2 py-2">
      <p className="font-semibold">{Math.round(value)}g</p>
      <p className="text-slate-400">{label}</p>
    </div>
  );
}

function Field({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <label className="space-y-1">
      <span className="text-xs text-slate-400">{label}</span>
      {children}
    </label>
  );
}
