"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { buildChatGptContext } from "@/lib/chatgpt-context/build-chatgpt-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  CoachMessage as ChatMessage,
  CoachReply,
  DailySchedule,
  FridgeItem,
  Meal,
  MealTimingBlock as TimingBlock,
  WeightLog,
} from "@/lib/types/domain";

const DAILY_TARGET = 4000;
const MAX_PREP_MINUTES = 15;
const MEALS_STORAGE_KEY = "masscoach:today-meals";
const WEIGHT_STORAGE_KEY = "masscoach:weight-logs";
const FRIDGE_STORAGE_KEY = "masscoach:fridge-items";
const BLOCKS_STORAGE_KEY = "masscoach:meal-timing-blocks";
const SCHEDULE_STORAGE_KEY = "masscoach:daily-schedule";
const CHAT_STORAGE_KEY = "masscoach:coach-messages";

const quickPrompts = [
  "Co zjeść teraz?",
  "Dobij mi kcal",
  "Siłownia za 90 min",
  "Co do szkoły?",
  "Czy mogę zjeść przed snem?",
  "Mam zjazd energii",
  "Nie chcę czuć ciężkiego brzucha",
];

type StoredCoachMessageRow = {
  id: string;
  role: string;
  content: string;
  created_at: string;
};

function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

function isToday(value: string) {
  return value.slice(0, 10) === new Date().toISOString().slice(0, 10);
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocalMessages(messages: ChatMessage[]) {
  window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
}

function sortWeights(logs: WeightLog[]) {
  return [...logs].sort((a, b) => b.logged_at.localeCompare(a.logged_at));
}

function getWeightTrend(logs: WeightLog[]) {
  const sorted = sortWeights(logs);
  const latest = sorted[0] ?? null;
  const previous = sorted[1] ?? null;

  if (!latest || !previous) {
    return {
      latest_weight: latest?.weight_kg ?? null,
      weight_trend: "unknown",
    };
  }

  const delta = latest.weight_kg - previous.weight_kg;
  const trend = delta > 0.15 ? "up" : delta < -0.1 ? "down" : "stable";

  return {
    latest_weight: latest.weight_kg,
    weight_trend: trend,
  };
}

function normalizeChatMessages(rows: StoredCoachMessageRow[]): ChatMessage[] {
  return rows
    .map((row): ChatMessage => ({
      id: row.id,
      role: row.role === "user" ? "user" : "assistant",
      content: row.content,
      created_at: row.created_at,
    }))
    .slice(-30);
}

function timeToMinutes(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [hours = "0", minutes = "0"] = value.slice(0, 5).split(":");
  return Number(hours) * 60 + Number(minutes);
}

function findNextTimingBlock(blocks: TimingBlock[]) {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  return blocks
    .filter((block) => !block.completed && block.time)
    .map((block) => {
      const blockMinutes = timeToMinutes(block.time) ?? 0;
      const diff = ((blockMinutes - currentMinutes) % 1440 + 1440) % 1440;
      return { block, diff };
    })
    .sort((a, b) => a.diff - b.diff)[0]?.block;
}

function formatSchoolContext(schedule: DailySchedule | null) {
  if (!schedule?.school_start_time && !schedule?.school_end_time) {
    return "nie ustawiono";
  }

  return `${schedule.school_start_time?.slice(0, 5) ?? "??:??"}-${
    schedule.school_end_time?.slice(0, 5) ?? "??:??"
  }, ${schedule.can_eat_at_school ? "mogę jeść w szkole" : "raczej nie jem w szkole"}`;
}

export function CoachChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "mock">(
    "loading",
  );
  const [message, setMessage] = useState("");
  const [actions, setActions] = useState<CoachReply["suggested_actions"]>([]);
  const [responseMeta, setResponseMeta] = useState<{
    mode: "ai" | "mock";
    model: string;
  }>({ mode: "mock", model: "mock" });

  useEffect(() => {
    let isMounted = true;

    async function loadMessages() {
      setIsLoading(true);

      if (!hasSupabaseEnv()) {
        if (!isMounted) {
          return;
        }

        setMessages(loadLocal(CHAT_STORAGE_KEY, [] as ChatMessage[]));
        setStorageMode("mock");
        setMessage("Mock mode: add Supabase env vars to persist chat.");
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

        setMessages(loadLocal(CHAT_STORAGE_KEY, [] as ChatMessage[]));
        setStorageMode("mock");
        setMessage("Mock mode: Supabase is configured, but no user is signed in yet.");
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("chat_messages")
        .select("id,role,content,created_at")
        .order("created_at", { ascending: true })
        .limit(30);

      if (!isMounted) {
        return;
      }

      if (error) {
        setMessages(loadLocal(CHAT_STORAGE_KEY, [] as ChatMessage[]));
        setStorageMode("mock");
        setMessage(`Mock mode: Supabase chat read failed (${error.message}).`);
      } else {
        setMessages(normalizeChatMessages(data ?? []));
        setStorageMode("supabase");
        setMessage("Coach synced with Supabase.");
      }

      setIsLoading(false);
    }

    loadMessages();

    return () => {
      isMounted = false;
    };
  }, []);

  async function buildContext() {
    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { start, end } = todayRange();
        const [
          mealsResult,
          fridgeResult,
          weightResult,
          blocksResult,
          scheduleResult,
          profileResult,
        ] = await Promise.all([
          supabase
            .from("meals")
            .select(
              "id,name,total_kcal,protein_g,carbs_g,fat_g,photo_url,acne_risk,logged_at",
            )
            .gte("logged_at", start.toISOString())
            .lt("logged_at", end.toISOString())
            .order("logged_at", { ascending: false }),
          supabase
            .from("fridge_items")
            .select(
              "id,name,quantity_text,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,acne_risk,tags,expires_at,created_at",
            )
            .order("name", { ascending: true }),
          supabase
            .from("weight_logs")
            .select("id,weight_kg,logged_at,created_at")
            .order("logged_at", { ascending: false })
            .limit(10),
          supabase
            .from("meal_timing_blocks")
            .select(
              "id,schedule_id,time,label,meal_type,target_kcal,reason,acne_risk,prep_minutes,completed,linked_meal_id,created_at",
            )
            .order("time", { ascending: true })
            .limit(10),
          supabase
            .from("daily_schedules")
            .select(
              "id,wake_time,school_start_time,school_end_time,gym_time,sleep_time,can_eat_at_school,meals_per_day,created_at",
            )
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("profiles")
            .select("target_calories,max_prep_minutes,target_weight_kg,acne_sensitivity_notes")
            .eq("id", user.id)
            .maybeSingle(),
        ]);

        const todayMeals = mealsResult.data ?? [];
        const todayTotalKcal = todayMeals.reduce(
          (sum, meal) => sum + meal.total_kcal,
          0,
        );
        const profileSettings = {
          target_calories: profileResult.data?.target_calories ?? DAILY_TARGET,
          max_prep_minutes: profileResult.data?.max_prep_minutes ?? MAX_PREP_MINUTES,
          target_weight_kg: profileResult.data?.target_weight_kg ?? null,
          acne_sensitivity_notes:
            profileResult.data?.acne_sensitivity_notes ?? null,
        };
        const weight = getWeightTrend(weightResult.data ?? []);

        return {
          today_meals: todayMeals,
          today_total_kcal: todayTotalKcal,
          kcal_left: Math.max(profileSettings.target_calories - todayTotalKcal, 0),
          latest_weight: weight.latest_weight,
          weight_trend: weight.weight_trend,
          fridge_items: fridgeResult.data ?? [],
          timing_blocks: blocksResult.data ?? [],
          schedule: scheduleResult.data ?? null,
          profile_settings: profileSettings,
        };
      }
    }

    const localMeals = loadLocal(MEALS_STORAGE_KEY, [] as Meal[]).filter((meal) =>
      isToday(meal.logged_at),
    );
    const todayTotalKcal = localMeals.reduce((sum, meal) => sum + meal.total_kcal, 0);
    const weight = getWeightTrend(loadLocal(WEIGHT_STORAGE_KEY, [] as WeightLog[]));

    return {
      today_meals: localMeals,
      today_total_kcal: todayTotalKcal,
      kcal_left: Math.max(DAILY_TARGET - todayTotalKcal, 0),
      latest_weight: weight.latest_weight,
      weight_trend: weight.weight_trend,
      fridge_items: loadLocal(FRIDGE_STORAGE_KEY, [] as FridgeItem[]),
      timing_blocks: loadLocal(BLOCKS_STORAGE_KEY, [] as TimingBlock[]),
      schedule: loadLocal(SCHEDULE_STORAGE_KEY, null as DailySchedule | null),
      profile_settings: {
        target_calories: DAILY_TARGET,
        max_prep_minutes: MAX_PREP_MINUTES,
        acne_sensitivity_notes: null,
      },
    };
  }

  function persistLocalMessages(nextMessages: ChatMessage[]) {
    if (storageMode !== "supabase") {
      saveLocalMessages([...messages, ...nextMessages]);
    }
  }

  async function copyContextForChatGPT() {
    try {
      const context = await buildContext();
      const schedule = context.schedule;
      const nextBlock = findNextTimingBlock(context.timing_blocks);
      const lastUserMessage =
        [...messages].reverse().find((item) => item.role === "user")?.content ||
        input.trim() ||
        "co zjeść teraz?";
      const currentTime = new Date().toLocaleTimeString("pl-PL", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const alerts = [
        context.kcal_left > 1000 ? "zostało więcej niż 1000 kcal" : null,
        nextBlock?.target_kcal ? `następny blok celuje w ${nextBlock.target_kcal} kcal` : null,
      ].filter(Boolean) as string[];

      const text = buildChatGptContext({
        target_calories: context.profile_settings?.target_calories ?? DAILY_TARGET,
        today_total_kcal: context.today_total_kcal,
        kcal_left: context.kcal_left,
        current_time: currentTime,
        sleep_time: schedule?.sleep_time ?? null,
        gym_time: schedule?.gym_time ?? null,
        school_context: formatSchoolContext(schedule),
        next_timing_block: nextBlock ?? null,
        daily_check_in_alerts: alerts,
        latest_weight: context.latest_weight,
        weight_trend: context.weight_trend,
        today_meals: context.today_meals,
        fridge_items: context.fridge_items,
        last_user_message: lastUserMessage,
      });

      await navigator.clipboard.writeText(text);
      setMessage("Skopiowano kontekst dnia do ChatGPT");
    } catch {
      setMessage("Nie udało się skopiować kontekstu.");
    }
  }

  async function sendMessage(text: string) {
    const cleanText = text.trim();
    if (!cleanText || isSending) {
      return;
    }

    setIsSending(true);
    setInput("");
    setActions([]);

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: cleanText,
      created_at: new Date().toISOString(),
    };

    setMessages((current) => [...current, userMessage]);

    try {
      const context = await buildContext();
      const chatHistory = [...messages, userMessage].slice(-8).map((item) => ({
        role: item.role,
        content: item.content,
      }));
      const response = await fetch("/api/coach-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: cleanText,
          chat_history: chatHistory,
          ...context,
        }),
      });

      if (!response.ok) {
        setMessage("Coach failed. Try again in a moment.");
        setIsSending(false);
        return;
      }

      const reply = (await response.json()) as CoachReply;
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: reply.reply,
        created_at: new Date().toISOString(),
      };

      setMessages((current) => [...current, assistantMessage]);
      setActions(reply.suggested_actions);
      setResponseMeta({ mode: reply.mode, model: reply.model });
      persistLocalMessages([userMessage, assistantMessage]);
      setMessage(
        reply.mode === "ai"
          ? "Coach answered with AI."
          : "Coach answered in mock fallback.",
      );
    } catch {
      setMessage("Coach failed. Try again in a moment.");
    }

    setIsSending(false);
  }

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Private coach</p>
        <h1 className="text-3xl font-bold tracking-normal">Coach</h1>
        <p className="text-sm text-slate-400">
          Practical answers for mass, timing, energy, digestion, sleep and acne-aware choices.
        </p>
      </header>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {quickPrompts.map((prompt) => (
          <Button
            className="h-10 border border-white/10 bg-muted px-2 text-xs text-white hover:bg-slate-700"
            disabled={isSending}
            key={prompt}
            onClick={() => sendMessage(prompt)}
            type="button"
          >
            {prompt}
          </Button>
        ))}
      </div>

      <Card className="space-y-3">
        <div>
          <p className="font-semibold">ChatGPT Plus context</p>
          <p className="mt-1 text-sm text-slate-400">
            Bez API: skopiuj kontekst i wklej do ChatGPT Plus, żeby dostać
            dokładniejszą analizę.
          </p>
        </div>
        <Button className="w-full" onClick={copyContextForChatGPT} type="button">
          Copy context for ChatGPT
        </Button>
      </Card>

      <Card className="min-h-80 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">Coach chat</p>
          <div className="flex flex-wrap justify-end gap-2">
            <p className="rounded-full bg-muted px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              {responseMeta.mode === "ai" ? `AI: ${responseMeta.model}` : "MOCK"}
            </p>
            <p className="text-xs uppercase tracking-wider text-slate-500">
              {storageMode === "supabase" ? "Supabase" : "Local"}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="ml-auto h-10 w-2/3" />
            <Skeleton className="h-10 w-5/6" />
          </div>
        ) : null}

        {!isLoading && messages.length === 0 ? (
          <div className="rounded-lg bg-muted px-4 py-4">
            <p className="font-semibold">Ask what to eat next</p>
            <p className="mt-1 text-sm text-slate-400">
              Coach uses meals, fridge, timing, weight and the 4000 kcal goal.
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          {messages.map((item) => (
            <div
              className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}
              key={item.id}
            >
              <div
                className={`max-w-[86%] rounded-lg px-3 py-2 text-sm ${
                  item.role === "user"
                    ? "bg-accent text-slate-950"
                    : "bg-muted text-slate-100"
                }`}
              >
                {item.content}
              </div>
            </div>
          ))}
          {isSending ? (
            <div className="inline-flex rounded-lg bg-muted px-3 py-2 text-sm text-slate-400">
              Coach pisze...
            </div>
          ) : null}
        </div>
      </Card>

      {actions.length > 0 ? (
        <Card className="space-y-3">
          <p className="font-semibold">Suggested actions</p>
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <span
                className="rounded-full bg-muted px-3 py-2 text-xs text-slate-300"
                key={action.label}
              >
                {action.label}
              </span>
            ))}
          </div>
        </Card>
      ) : null}

      <form className="grid grid-cols-[1fr_auto] gap-2" onSubmit={submitMessage}>
        <Input
          maxLength={800}
          placeholder="Zapytaj o jedzenie, energię albo sen"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <Button disabled={isSending} type="submit">
          Send
        </Button>
      </form>
    </div>
  );
}
