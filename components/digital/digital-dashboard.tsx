"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { buildDigitalContext } from "@/lib/digital/build-digital-context";
import { calculateDigitalLockInScore } from "@/lib/digital/digital-lock-in-score";
import { buildDigitalStreaks } from "@/lib/digital/digital-streaks";
import type {
  DigitalAppName,
  DigitalDailyQuest,
  DigitalLog,
  DigitalReplacementAction,
  DigitalScrollSession,
  DigitalSettings,
  DigitalTrigger,
} from "@/lib/types/digital";
import {
  DEFAULT_DIGITAL_SETTINGS,
  DIGITAL_ACTIONS_STORAGE_KEY,
  DIGITAL_LOGS_STORAGE_KEY,
  DIGITAL_QUESTION_STORAGE_KEY,
  DIGITAL_QUESTS_STORAGE_KEY,
  DIGITAL_SESSIONS_STORAGE_KEY,
  DIGITAL_SETTINGS_STORAGE_KEY,
  triggerLabels,
} from "@/lib/types/digital";

type LogForm = {
  total_screen_time_minutes: string;
  social_scroll_minutes: string;
  tiktok_minutes: string;
  instagram_minutes: string;
  youtube_minutes: string;
  other_scroll_minutes: string;
  night_scroll: boolean;
  morning_scroll: boolean;
  urge_rating: string;
  mood_before: string;
  main_trigger: DigitalTrigger;
  replacement_action: string;
  recovered_minutes: string;
  notes: string;
};

type SessionForm = {
  duration_minutes: string;
  app_name: DigitalAppName;
  trigger: DigitalTrigger;
  urge_rating: string;
  replacement_action: string;
  notes: string;
};

type ActionForm = {
  title: string;
  category: DigitalReplacementAction["category"];
  estimated_minutes: string;
  difficulty: string;
};

type ScrollFlowState = {
  active: boolean;
  trigger: DigitalTrigger | null;
  urge_rating: string;
  replacement_action: string;
  app_name: DigitalAppName;
  duration_minutes: string;
};

const today = new Date().toISOString().slice(0, 10);
const triggers = Object.keys(triggerLabels) as DigitalTrigger[];
const appNames: DigitalAppName[] = ["tiktok", "instagram", "youtube", "browser", "other"];

const emptyLogForm: LogForm = {
  total_screen_time_minutes: "",
  social_scroll_minutes: "",
  tiktok_minutes: "",
  instagram_minutes: "",
  youtube_minutes: "",
  other_scroll_minutes: "",
  night_scroll: false,
  morning_scroll: false,
  urge_rating: "3",
  mood_before: "",
  main_trigger: "habit",
  replacement_action: "",
  recovered_minutes: "0",
  notes: "",
};

const emptySessionForm: SessionForm = {
  duration_minutes: "",
  app_name: "tiktok",
  trigger: "habit",
  urge_rating: "3",
  replacement_action: "",
  notes: "",
};

const emptyActionForm: ActionForm = {
  title: "",
  category: "life",
  estimated_minutes: "10",
  difficulty: "2",
};

const defaultReplacementActions: DigitalReplacementAction[] = [
  action("Zjedz szybkie 300-500 kcal", "mass", 10, 2),
  action("Przygotuj posilek na pozniej", "mass", 15, 3),
  action("Sprawdz next bench mini goal", "training", 5, 1),
  action("5 min mobilizacji", "training", 5, 1),
  action("Zrob 1 money action", "money", 10, 2),
  action("Wystaw 1 rzecz albo zrob follow-up", "money", 10, 2),
  action("NSDR 10 min", "sleep", 10, 1),
  action("Odloz telefon przed snem", "sleep", 2, 1),
  action("5 min spaceru", "energy", 5, 1),
  action("Zaplanuj nastepne 30 min", "life", 5, 1),
];

function action(
  title: string,
  category: DigitalReplacementAction["category"],
  estimated_minutes: number,
  difficulty: number,
): DigitalReplacementAction {
  return {
    id: `default-${title.toLowerCase().replaceAll(" ", "-")}`,
    title,
    category,
    estimated_minutes,
    difficulty,
    is_default: true,
    created_at: new Date().toISOString(),
  };
}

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

function toOptionalNumber(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function toNumber(value: string) {
  return toOptionalNumber(value) ?? 0;
}

function minutes(value: number | null | undefined) {
  if (value === null || value === undefined) return "brak danych";
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  if (hours <= 0) return `${mins} min`;
  return `${hours}h ${mins}min`;
}

function dateOnly(value: string) {
  return value.slice(0, 10);
}

function startOfWeek(date = new Date()) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay() || 7;
  start.setDate(start.getDate() - day + 1);
  return start;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function inCurrentWeek(iso: string) {
  const start = startOfWeek().getTime();
  const end = addDays(new Date(start), 7).getTime();
  const time = new Date(iso).getTime();
  return time >= start && time < end;
}

function inPreviousWeek(iso: string) {
  const currentStart = startOfWeek();
  const previousStart = addDays(currentStart, -7).getTime();
  const time = new Date(iso).getTime();
  return time >= previousStart && time < currentStart.getTime();
}

function avg(values: number[]) {
  if (values.length === 0) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function mostCommon(values: string[]) {
  if (values.length === 0) return "brak danych";
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function replacementOptions(trigger: DigitalTrigger | null, actions: DigitalReplacementAction[]) {
  const categoryMap: Record<DigitalTrigger, DigitalReplacementAction["category"][]> = {
    tired: ["energy", "sleep", "mass"],
    low_energy: ["energy", "sleep", "mass"],
    boredom: ["money", "life", "mass", "training"],
    procrastination: ["life", "money"],
    before_sleep: ["sleep", "life"],
    stress: ["sleep", "energy", "life"],
    after_school: ["mass", "energy", "money"],
    after_training: ["mass", "sleep"],
    after_eating: ["life", "energy"],
    habit: ["life", "money"],
    other: ["life", "money", "mass"],
  };
  const categories = trigger ? categoryMap[trigger] : ["life", "money", "mass"];
  return actions
    .filter((item) => categories.includes(item.category))
    .slice(0, 5);
}

function buildScrollCost(socialMinutes: number | null | undefined, recoveredWeek: number) {
  const items: string[] = [];
  if (socialMinutes === null || socialMinutes === undefined) {
    items.push("Dodaj screen time, zeby zobaczyc koszt scrolla.");
  } else if (socialMinutes >= 120) {
    items.push("2h scrolla = kilka money actions albo pelny trening + posilek.");
    items.push("To jest duzy blok czasu - moze realnie ruszyc Money/Gym/Mass.");
  } else if (socialMinutes >= 60) {
    items.push("To bylby pelny trening albo solidna sesja zarobkowa.");
    items.push("To byloby przygotowanie jedzenia na jutro.");
  } else if (socialMinutes >= 30) {
    items.push("To bylby szybki posilek / meal prep.");
    items.push("To bylaby jedna money action.");
  } else {
    items.push("Scroll jest pod kontrola. Trzymaj limit i pilnuj wieczora.");
  }
  items.push(`Odzyskany czas w tym tygodniu: ${minutes(recoveredWeek)}.`);
  items.push("Nie chodzi o perfekcje. Chodzi o odzyskanie czesci czasu.");
  return items;
}

function getDailyQuest(logs: DigitalLog[], settings: DigitalSettings): DigitalDailyQuest {
  const todayKey = new Date().toISOString().slice(0, 10);
  const yesterdayKey = addDays(new Date(), -1).toISOString().slice(0, 10);
  const todayLog = logs.find((log) => log.log_date === todayKey);
  const yesterday = logs.find((log) => log.log_date === yesterdayKey);
  const created_at = new Date().toISOString();

  let title = "Replace one scroll urge";
  let category: DigitalDailyQuest["category"] = "replacement";

  if (yesterday?.night_scroll) {
    title = "No night scroll today";
    category = "no_night_scroll";
  } else if (yesterday?.morning_scroll || todayLog?.morning_scroll) {
    title = "No morning scroll tomorrow";
    category = "no_morning_scroll";
  } else if ((todayLog?.social_scroll_minutes ?? 0) > 180) {
    title = `Keep social scroll under ${Math.round(settings.social_scroll_limit_minutes / 60)}h`;
    category = "under_limit";
  } else if ((todayLog?.social_scroll_minutes ?? 0) > 90) {
    title = "Do 1 money action before social media";
    category = "money_before_scroll";
  }

  return {
    id: id(),
    quest_date: todayKey,
    title,
    category,
    status: "todo",
    created_at,
    updated_at: created_at,
  };
}

function getRecentLogs(logs: DigitalLog[]) {
  return [...logs].sort((a, b) => b.log_date.localeCompare(a.log_date));
}

export function DigitalDashboard() {
  const [logs, setLogs] = useState<DigitalLog[]>([]);
  const [sessions, setSessions] = useState<DigitalScrollSession[]>([]);
  const [actions, setActions] = useState<DigitalReplacementAction[]>(defaultReplacementActions);
  const [quests, setQuests] = useState<DigitalDailyQuest[]>([]);
  const [settings, setSettings] = useState<DigitalSettings>(DEFAULT_DIGITAL_SETTINGS);
  const [logForm, setLogForm] = useState<LogForm>(emptyLogForm);
  const [sessionForm, setSessionForm] = useState<SessionForm>(emptySessionForm);
  const [actionForm, setActionForm] = useState<ActionForm>(emptyActionForm);
  const [question, setQuestion] = useState("");
  const [message, setMessage] = useState("");
  const [flow, setFlow] = useState<ScrollFlowState>({
    active: false,
    trigger: null,
    urge_rating: "3",
    replacement_action: "",
    app_name: "tiktok",
    duration_minutes: "",
  });
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionEdit, setSessionEdit] = useState<SessionForm>(emptySessionForm);

  useEffect(() => {
    const savedActions = loadLocal(DIGITAL_ACTIONS_STORAGE_KEY, [] as DigitalReplacementAction[]);
    setLogs(loadLocal(DIGITAL_LOGS_STORAGE_KEY, [] as DigitalLog[]));
    setSessions(loadLocal(DIGITAL_SESSIONS_STORAGE_KEY, [] as DigitalScrollSession[]));
    setActions(savedActions.length > 0 ? savedActions : defaultReplacementActions);
    setQuests(loadLocal(DIGITAL_QUESTS_STORAGE_KEY, [] as DigitalDailyQuest[]));
    setSettings(loadLocal(DIGITAL_SETTINGS_STORAGE_KEY, DEFAULT_DIGITAL_SETTINGS));
    setQuestion(loadLocal(DIGITAL_QUESTION_STORAGE_KEY, ""));
  }, []);

  const todayLog = useMemo(
    () => logs.find((log) => log.log_date === today) ?? null,
    [logs],
  );
  const weekLogs = useMemo(() => logs.filter((log) => inCurrentWeek(`${log.log_date}T12:00:00`)), [logs]);
  const previousWeekLogs = useMemo(
    () => logs.filter((log) => inPreviousWeek(`${log.log_date}T12:00:00`)),
    [logs],
  );
  const weekSessions = useMemo(
    () => sessions.filter((session) => inCurrentWeek(session.started_at)),
    [sessions],
  );
  const todaySessions = useMemo(
    () => sessions.filter((session) => dateOnly(session.started_at) === today),
    [sessions],
  );
  const recoveredToday =
    (todayLog?.recovered_minutes ?? 0) +
    todaySessions
      .filter((session) => session.was_replaced)
      .reduce((total, session) => total + (session.duration_minutes ?? 10), 0);
  const recoveredWeek =
    weekLogs.reduce((total, log) => total + (log.recovered_minutes ?? 0), 0) +
    weekSessions
      .filter((session) => session.was_replaced)
      .reduce((total, session) => total + (session.duration_minutes ?? 10), 0);
  const weekSocialAvg = avg(
    weekLogs
      .map((log) => log.social_scroll_minutes)
      .filter((value): value is number => value !== null),
  );
  const previousWeekSocialAvg = avg(
    previousWeekLogs
      .map((log) => log.social_scroll_minutes)
      .filter((value): value is number => value !== null),
  );
  const recentSocial = getRecentLogs(logs)
    .slice(0, 3)
    .reverse()
    .map((log) => log.social_scroll_minutes ?? 0);
  const risingThreeDays =
    recentSocial.length === 3 &&
    recentSocial[0] < recentSocial[1] &&
    recentSocial[1] < recentSocial[2];
  const digitalScore = useMemo(
    () =>
      calculateDigitalLockInScore({
        total_screen_time_today: todayLog?.total_screen_time_minutes ?? null,
        social_scroll_minutes_today: todayLog?.social_scroll_minutes ?? null,
        night_scroll: todayLog?.night_scroll ?? false,
        morning_scroll: todayLog?.morning_scroll ?? false,
        urge_rating: todayLog?.urge_rating ?? null,
        replacement_actions_today: todaySessions.filter((session) => session.was_replaced).length,
        recovered_minutes_today: recoveredToday,
        recovered_minutes_week: recoveredWeek,
        social_scroll_trend_down:
          weekSocialAvg !== null &&
          previousWeekSocialAvg !== null &&
          weekSocialAvg < previousWeekSocialAvg,
        social_scroll_rising_three_days: risingThreeDays,
        user_social_limit_minutes: settings.social_scroll_limit_minutes,
      }),
    [
      previousWeekSocialAvg,
      recoveredToday,
      recoveredWeek,
      risingThreeDays,
      settings.social_scroll_limit_minutes,
      todayLog,
      todaySessions,
      weekSocialAvg,
    ],
  );
  const streaks = useMemo(
    () => buildDigitalStreaks(logs, sessions, settings.social_scroll_limit_minutes),
    [logs, sessions, settings.social_scroll_limit_minutes],
  );
  const currentQuest =
    quests.find((quest) => quest.quest_date === today) ?? getDailyQuest(logs, settings);
  const scrollCost = buildScrollCost(todayLog?.social_scroll_minutes, recoveredWeek);
  const replacementChoices = replacementOptions(flow.trigger, actions);
  const mainTrigger = mostCommon(
    weekLogs
      .map((log) => log.main_trigger)
      .filter((value): value is DigitalTrigger => Boolean(value))
      .map((value) => triggerLabels[value]),
  );
  const bestReplacement = mostCommon(
    weekSessions
      .map((session) => session.replacement_action)
      .filter((value): value is string => Boolean(value)),
  );

  function persistLogs(nextLogs: DigitalLog[]) {
    setLogs(nextLogs);
    saveLocal(DIGITAL_LOGS_STORAGE_KEY, nextLogs);
  }

  function persistSessions(nextSessions: DigitalScrollSession[]) {
    setSessions(nextSessions);
    saveLocal(DIGITAL_SESSIONS_STORAGE_KEY, nextSessions);
  }

  function persistActions(nextActions: DigitalReplacementAction[]) {
    setActions(nextActions);
    saveLocal(DIGITAL_ACTIONS_STORAGE_KEY, nextActions);
  }

  function persistQuests(nextQuests: DigitalDailyQuest[]) {
    setQuests(nextQuests);
    saveLocal(DIGITAL_QUESTS_STORAGE_KEY, nextQuests);
  }

  function persistSettings(nextSettings: DigitalSettings) {
    setSettings(nextSettings);
    saveLocal(DIGITAL_SETTINGS_STORAGE_KEY, nextSettings);
  }

  function saveLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const now = new Date().toISOString();
    const nextLog: DigitalLog = {
      id: todayLog?.id ?? id(),
      log_date: today,
      total_screen_time_minutes: toOptionalNumber(logForm.total_screen_time_minutes),
      social_scroll_minutes: toOptionalNumber(logForm.social_scroll_minutes),
      tiktok_minutes: toOptionalNumber(logForm.tiktok_minutes),
      instagram_minutes: toOptionalNumber(logForm.instagram_minutes),
      youtube_minutes: toOptionalNumber(logForm.youtube_minutes),
      other_scroll_minutes: toOptionalNumber(logForm.other_scroll_minutes),
      night_scroll: logForm.night_scroll,
      morning_scroll: logForm.morning_scroll,
      urge_rating: toOptionalNumber(logForm.urge_rating),
      mood_before: logForm.mood_before.trim() || null,
      main_trigger: logForm.main_trigger,
      replacement_action: logForm.replacement_action.trim() || null,
      recovered_minutes: toNumber(logForm.recovered_minutes),
      notes: logForm.notes.trim() || null,
      created_at: todayLog?.created_at ?? now,
      updated_at: now,
    };
    const nextLogs = [nextLog, ...logs.filter((log) => log.log_date !== today)];
    persistLogs(nextLogs);
    setLogForm(emptyLogForm);
    setMessage("Digital log saved");
  }

  function saveSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const now = new Date().toISOString();
    const nextSession: DigitalScrollSession = {
      id: id(),
      started_at: now,
      duration_minutes: toOptionalNumber(sessionForm.duration_minutes),
      app_name: sessionForm.app_name,
      trigger: sessionForm.trigger,
      urge_rating: toOptionalNumber(sessionForm.urge_rating),
      was_replaced: false,
      replacement_action: sessionForm.replacement_action.trim() || null,
      notes: sessionForm.notes.trim() || null,
      created_at: now,
    };
    persistSessions([nextSession, ...sessions]);
    setSessionForm(emptySessionForm);
    setMessage("Scroll session logged. No guilt - use the data.");
  }

  function saveAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actionForm.title.trim()) return;
    const nextAction: DigitalReplacementAction = {
      id: id(),
      title: actionForm.title.trim(),
      category: actionForm.category,
      estimated_minutes: toOptionalNumber(actionForm.estimated_minutes),
      difficulty: toOptionalNumber(actionForm.difficulty),
      is_default: false,
      created_at: new Date().toISOString(),
    };
    persistActions([nextAction, ...actions]);
    setActionForm(emptyActionForm);
    setMessage("Replacement action added");
  }

  function completeFlow(wasReplaced: boolean) {
    const selectedAction =
      flow.replacement_action || replacementChoices[0]?.title || "replacement action";
    const selectedDetails = actions.find((actionItem) => actionItem.title === selectedAction);
    const duration = toOptionalNumber(flow.duration_minutes) ?? selectedDetails?.estimated_minutes ?? 10;
    const now = new Date().toISOString();
    const nextSession: DigitalScrollSession = {
      id: id(),
      started_at: now,
      duration_minutes: duration,
      app_name: flow.app_name,
      trigger: flow.trigger,
      urge_rating: toOptionalNumber(flow.urge_rating),
      was_replaced: wasReplaced,
      replacement_action: wasReplaced ? selectedAction : null,
      notes: null,
      created_at: now,
    };
    persistSessions([nextSession, ...sessions]);
    setFlow({
      active: false,
      trigger: null,
      urge_rating: "3",
      replacement_action: "",
      app_name: "tiktok",
      duration_minutes: "",
    });
    setMessage(wasReplaced ? "Good. Scroll replaced." : "Logged. No guilt - use the data.");
  }

  function markQuest(status: DigitalDailyQuest["status"]) {
    const now = new Date().toISOString();
    const updatedQuest = {
      ...currentQuest,
      status,
      updated_at: now,
    };
    const nextQuests = [
      updatedQuest,
      ...quests.filter((quest) => quest.quest_date !== today),
    ];
    persistQuests(nextQuests);
    setMessage(status === "done" ? "Digital quest completed" : "Digital quest updated");
  }

  function startEditSession(session: DigitalScrollSession) {
    setEditingSessionId(session.id);
    setSessionEdit({
      duration_minutes: session.duration_minutes?.toString() ?? "",
      app_name: session.app_name ?? "other",
      trigger: session.trigger ?? "other",
      urge_rating: session.urge_rating?.toString() ?? "3",
      replacement_action: session.replacement_action ?? "",
      notes: session.notes ?? "",
    });
  }

  function saveEditedSession() {
    if (!editingSessionId) return;
    const nextSessions = sessions.map((session) =>
      session.id === editingSessionId
        ? {
            ...session,
            duration_minutes: toOptionalNumber(sessionEdit.duration_minutes),
            app_name: sessionEdit.app_name,
            trigger: sessionEdit.trigger,
            urge_rating: toOptionalNumber(sessionEdit.urge_rating),
            replacement_action: sessionEdit.replacement_action.trim() || null,
            notes: sessionEdit.notes.trim() || null,
          }
        : session,
    );
    persistSessions(nextSessions);
    setEditingSessionId(null);
    setMessage("Scroll session updated");
  }

  function deleteSession(sessionId: string) {
    persistSessions(sessions.filter((session) => session.id !== sessionId));
    setMessage("Scroll session deleted");
  }

  function markSessionReplaced(sessionId: string) {
    persistSessions(
      sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              was_replaced: true,
              replacement_action: session.replacement_action ?? "replacement action",
            }
          : session,
      ),
    );
    setMessage("Session marked as replaced");
  }

  async function copyDigitalContext() {
    try {
      const context = buildDigitalContext({
        today_log: todayLog,
        week_logs: weekLogs,
        week_sessions: weekSessions,
        digital_score: digitalScore,
        streaks,
        scroll_cost_summary: scrollCost,
        question,
      });
      await navigator.clipboard.writeText(context);
      saveLocal(DIGITAL_QUESTION_STORAGE_KEY, question);
      setMessage("Skopiowano Digital context - wklej do ChatGPT");
    } catch {
      setMessage("Nie udalo sie skopiowac Digital context. Sprawdz uprawnienia schowka.");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 px-4 pb-28 pt-5 text-white">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-accent">Lifemaxx</p>
          <h1 className="text-3xl font-bold tracking-normal">Digital Lock-in</h1>
          <p className="mt-1 text-sm text-slate-400">Local digital coach - no API cost</p>
        </div>
        <Button size="sm" onClick={() => setFlow((current) => ({ ...current, active: true }))}>
          I want to scroll
        </Button>
      </header>

      {message ? (
        <div className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent">
          {message}
        </div>
      ) : null}

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-accent">Digital Dashboard</p>
            <h2 className="text-xl font-semibold">{digitalScore.score}/100</h2>
            <p className="text-sm text-slate-300">{digitalScore.message}</p>
          </div>
          <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold text-slate-300">
            {digitalScore.label}
          </span>
        </div>
        <ProgressBar value={digitalScore.score} />
        <div className="grid grid-cols-2 gap-2">
          <Metric label="screen time" value={minutes(todayLog?.total_screen_time_minutes)} />
          <Metric label="social scroll" value={minutes(todayLog?.social_scroll_minutes)} />
          <Metric label="night scroll" value={todayLog?.night_scroll ? "yes" : "no"} />
          <Metric label="morning scroll" value={todayLog?.morning_scroll ? "yes" : "no"} />
          <Metric label="recovered today" value={minutes(recoveredToday)} />
          <Metric label="recovered week" value={minutes(recoveredWeek)} />
        </div>
        <p className="text-sm text-slate-300">Next: {digitalScore.next_action}</p>
        {!todayLog ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-slate-300">
            Dodaj dzisiejszy Screen Time recznie. Wystarcza 2 liczby: total screen time i social scroll.
          </p>
        ) : null}
      </Card>

      <Card className="space-y-3 border-accent/30">
        <p className="text-sm font-medium text-accent">Daily Digital Quest</p>
        <h2 className="text-xl font-semibold">{currentQuest.title}</h2>
        <p className="text-sm text-slate-400">
          Status: {currentQuest.status}. Zamien 10 min scrolla na progres.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => markQuest("done")}>Mark done</Button>
          <Button
            className="border border-white/10 bg-muted text-white hover:bg-slate-700"
            onClick={() => markQuest("skipped")}
          >
            Skip
          </Button>
        </div>
      </Card>

      {flow.active ? (
        <Card className="space-y-4 border-accent/30">
          <div>
            <p className="text-sm font-medium text-accent">I want to scroll</p>
            <h2 className="text-xl font-semibold">Dlaczego chcesz scrollowac?</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {triggers.map((trigger) => (
              <button
                key={trigger}
                className={`min-h-10 rounded-lg border px-2 text-sm font-semibold ${
                  flow.trigger === trigger
                    ? "border-accent bg-accent text-slate-950"
                    : "border-white/10 bg-muted text-slate-200"
                }`}
                type="button"
                onClick={() =>
                  setFlow((current) => ({
                    ...current,
                    trigger,
                    replacement_action: replacementOptions(trigger, actions)[0]?.title ?? "",
                  }))
                }
              >
                {triggerLabels[trigger]}
              </button>
            ))}
          </div>
          <div>
            <p className="mb-2 text-sm text-slate-400">Urge rating</p>
            <div className="grid grid-cols-5 gap-2">
              {["1", "2", "3", "4", "5"].map((rating) => (
                <button
                  key={rating}
                  className={`min-h-10 rounded-lg font-semibold ${
                    flow.urge_rating === rating
                      ? "bg-accent text-slate-950"
                      : "bg-muted text-slate-200"
                  }`}
                  type="button"
                  onClick={() => setFlow((current) => ({ ...current, urge_rating: rating }))}
                >
                  {rating}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-slate-400">Replacement action</p>
            {replacementChoices.map((item) => (
              <button
                key={item.id}
                className={`w-full rounded-lg border px-3 py-3 text-left text-sm ${
                  flow.replacement_action === item.title
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-white/10 bg-muted text-slate-200"
                }`}
                type="button"
                onClick={() =>
                  setFlow((current) => ({ ...current, replacement_action: item.title }))
                }
              >
                {item.title}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-sm text-slate-300">
              App
              <select
                className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-3 text-white"
                value={flow.app_name}
                onChange={(event) =>
                  setFlow((current) => ({
                    ...current,
                    app_name: event.target.value as DigitalAppName,
                  }))
                }
              >
                {appNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Minutes
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={flow.duration_minutes}
                onChange={(event) =>
                  setFlow((current) => ({ ...current, duration_minutes: event.target.value }))
                }
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!flow.trigger} onClick={() => completeFlow(true)}>
              I did replacement
            </Button>
            <Button
              className="border border-white/10 bg-muted text-white hover:bg-slate-700"
              disabled={!flow.trigger}
              onClick={() => completeFlow(false)}
            >
              I scrolled anyway
            </Button>
          </div>
          <Button
            className="w-full border border-white/10 bg-muted text-white hover:bg-slate-700"
            onClick={() => setFlow((current) => ({ ...current, active: false }))}
          >
            Cancel
          </Button>
          <p className="text-xs text-slate-500">No guilt - use the data.</p>
        </Card>
      ) : null}

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Quick Screen Time Log</h2>
        <form className="space-y-3" onSubmit={saveLog}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="total min">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={logForm.total_screen_time_minutes}
                onChange={(event) =>
                  setLogForm((current) => ({
                    ...current,
                    total_screen_time_minutes: event.target.value,
                  }))
                }
              />
            </Field>
            <Field label="social min">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={logForm.social_scroll_minutes}
                onChange={(event) =>
                  setLogForm((current) => ({
                    ...current,
                    social_scroll_minutes: event.target.value,
                  }))
                }
              />
            </Field>
            <Field label="TikTok">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={logForm.tiktok_minutes}
                onChange={(event) =>
                  setLogForm((current) => ({ ...current, tiktok_minutes: event.target.value }))
                }
              />
            </Field>
            <Field label="Instagram">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={logForm.instagram_minutes}
                onChange={(event) =>
                  setLogForm((current) => ({ ...current, instagram_minutes: event.target.value }))
                }
              />
            </Field>
            <Field label="YouTube">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={logForm.youtube_minutes}
                onChange={(event) =>
                  setLogForm((current) => ({ ...current, youtube_minutes: event.target.value }))
                }
              />
            </Field>
            <Field label="other">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={logForm.other_scroll_minutes}
                onChange={(event) =>
                  setLogForm((current) => ({
                    ...current,
                    other_scroll_minutes: event.target.value,
                  }))
                }
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Toggle
              checked={logForm.night_scroll}
              label="night scroll"
              onChange={(checked) => setLogForm((current) => ({ ...current, night_scroll: checked }))}
            />
            <Toggle
              checked={logForm.morning_scroll}
              label="morning scroll"
              onChange={(checked) =>
                setLogForm((current) => ({ ...current, morning_scroll: checked }))
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="urge 1-5">
              <Input
                max="5"
                min="1"
                type="number"
                value={logForm.urge_rating}
                onChange={(event) =>
                  setLogForm((current) => ({ ...current, urge_rating: event.target.value }))
                }
              />
            </Field>
            <Field label="trigger">
              <select
                className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-3 text-white"
                value={logForm.main_trigger}
                onChange={(event) =>
                  setLogForm((current) => ({
                    ...current,
                    main_trigger: event.target.value as DigitalTrigger,
                  }))
                }
              >
                {triggers.map((trigger) => (
                  <option key={trigger} value={trigger}>
                    {triggerLabels[trigger]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Input
            placeholder="replacement action optional"
            value={logForm.replacement_action}
            onChange={(event) =>
              setLogForm((current) => ({ ...current, replacement_action: event.target.value }))
            }
          />
          <Input
            inputMode="numeric"
            min="0"
            placeholder="recovered minutes"
            type="number"
            value={logForm.recovered_minutes}
            onChange={(event) =>
              setLogForm((current) => ({ ...current, recovered_minutes: event.target.value }))
            }
          />
          <textarea
            className="min-h-24 w-full rounded-lg border border-white/10 bg-muted px-4 py-3 text-base text-white outline-none placeholder:text-slate-500 focus:border-accent focus:ring-2 focus:ring-accent/30"
            placeholder="notes optional"
            value={logForm.notes}
            onChange={(event) =>
              setLogForm((current) => ({ ...current, notes: event.target.value }))
            }
          />
          <Button className="w-full">Add today screen time</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Scroll Cost</h2>
        <div className="space-y-2">
          {scrollCost.map((item) => (
            <p key={item} className="rounded-lg bg-muted px-3 py-2 text-sm text-slate-300">
              {item}
            </p>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Scroll Sessions</h2>
        <form className="space-y-3" onSubmit={saveSession}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="duration">
              <Input
                inputMode="numeric"
                min="0"
                type="number"
                value={sessionForm.duration_minutes}
                onChange={(event) =>
                  setSessionForm((current) => ({
                    ...current,
                    duration_minutes: event.target.value,
                  }))
                }
              />
            </Field>
            <Field label="app">
              <select
                className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-3 text-white"
                value={sessionForm.app_name}
                onChange={(event) =>
                  setSessionForm((current) => ({
                    ...current,
                    app_name: event.target.value as DigitalAppName,
                  }))
                }
              >
                {appNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="trigger">
              <select
                className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-3 text-white"
                value={sessionForm.trigger}
                onChange={(event) =>
                  setSessionForm((current) => ({
                    ...current,
                    trigger: event.target.value as DigitalTrigger,
                  }))
                }
              >
                {triggers.map((trigger) => (
                  <option key={trigger} value={trigger}>
                    {triggerLabels[trigger]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="urge">
              <Input
                max="5"
                min="1"
                type="number"
                value={sessionForm.urge_rating}
                onChange={(event) =>
                  setSessionForm((current) => ({ ...current, urge_rating: event.target.value }))
                }
              />
            </Field>
          </div>
          <Input
            placeholder="replacement action optional"
            value={sessionForm.replacement_action}
            onChange={(event) =>
              setSessionForm((current) => ({
                ...current,
                replacement_action: event.target.value,
              }))
            }
          />
          <Input
            placeholder="notes optional"
            value={sessionForm.notes}
            onChange={(event) =>
              setSessionForm((current) => ({ ...current, notes: event.target.value }))
            }
          />
          <Button className="w-full">Log scroll session</Button>
        </form>

        <div className="grid grid-cols-2 gap-2">
          <Metric label="sessions week" value={weekSessions.length.toString()} />
          <Metric
            label="replaced"
            value={weekSessions.filter((session) => session.was_replaced).length.toString()}
          />
          <Metric
            label="avg urge"
            value={
              avg(
                weekSessions
                  .map((session) => session.urge_rating)
                  .filter((value): value is number => value !== null),
              )?.toFixed(1) ?? "brak"
            }
          />
          <Metric label="main trigger" value={mainTrigger} />
        </div>

        <div className="space-y-2">
          {sessions.slice(0, 8).map((session) => (
            <div key={session.id} className="rounded-lg bg-muted p-3">
              {editingSessionId === session.id ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      min="0"
                      type="number"
                      value={sessionEdit.duration_minutes}
                      onChange={(event) =>
                        setSessionEdit((current) => ({
                          ...current,
                          duration_minutes: event.target.value,
                        }))
                      }
                    />
                    <select
                      className="min-h-12 rounded-lg border border-white/10 bg-background px-3 text-white"
                      value={sessionEdit.trigger}
                      onChange={(event) =>
                        setSessionEdit((current) => ({
                          ...current,
                          trigger: event.target.value as DigitalTrigger,
                        }))
                      }
                    >
                      {triggers.map((trigger) => (
                        <option key={trigger} value={trigger}>
                          {triggerLabels[trigger]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Input
                    value={sessionEdit.notes}
                    onChange={(event) =>
                      setSessionEdit((current) => ({ ...current, notes: event.target.value }))
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" onClick={saveEditedSession}>
                      Save
                    </Button>
                    <Button
                      className="border border-white/10 bg-background text-white"
                      size="sm"
                      onClick={() => setEditingSessionId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {session.app_name ?? "other"} - {minutes(session.duration_minutes)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {new Date(session.started_at).toLocaleTimeString("pl-PL", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        / {session.trigger ? triggerLabels[session.trigger] : "trigger brak"} /
                        urge {session.urge_rating ?? "-"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        session.was_replaced
                          ? "bg-accent/15 text-accent"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {session.was_replaced ? "replaced" : "scrolled"}
                    </span>
                  </div>
                  {session.replacement_action ? (
                    <p className="mt-2 text-sm text-slate-300">{session.replacement_action}</p>
                  ) : null}
                  {session.notes ? (
                    <p className="mt-1 text-xs text-slate-500">{session.notes}</p>
                  ) : null}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <Button size="sm" onClick={() => startEditSession(session)}>
                      Edit
                    </Button>
                    <Button
                      className="border border-white/10 bg-background text-white"
                      size="sm"
                      onClick={() => markSessionReplaced(session.id)}
                    >
                      Replaced
                    </Button>
                    <Button
                      className="border border-red-400/30 bg-red-500/10 text-red-200"
                      size="sm"
                      onClick={() => deleteSession(session.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </>
              )}
            </div>
          ))}
          {sessions.length === 0 ? (
            <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-400">
              Brak sesji. Zacznij od &quot;I want to scroll&quot; albo quick log.
            </p>
          ) : null}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Replacement Actions</h2>
        <form className="space-y-2" onSubmit={saveAction}>
          <Input
            placeholder="custom replacement action"
            value={actionForm.title}
            onChange={(event) =>
              setActionForm((current) => ({ ...current, title: event.target.value }))
            }
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              className="min-h-12 rounded-lg border border-white/10 bg-muted px-3 text-white"
              value={actionForm.category}
              onChange={(event) =>
                setActionForm((current) => ({
                  ...current,
                  category: event.target.value as DigitalReplacementAction["category"],
                }))
              }
            >
              {["mass", "training", "money", "sleep", "energy", "life", "custom"].map(
                (category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ),
              )}
            </select>
            <Input
              min="1"
              type="number"
              value={actionForm.estimated_minutes}
              onChange={(event) =>
                setActionForm((current) => ({
                  ...current,
                  estimated_minutes: event.target.value,
                }))
              }
            />
            <Input
              max="5"
              min="1"
              type="number"
              value={actionForm.difficulty}
              onChange={(event) =>
                setActionForm((current) => ({ ...current, difficulty: event.target.value }))
              }
            />
          </div>
          <Button className="w-full">Add action</Button>
        </form>
        <div className="space-y-2">
          {actions.slice(0, 10).map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted p-3">
              <div>
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="text-xs text-slate-500">
                  {item.category} / {minutes(item.estimated_minutes)}
                </p>
              </div>
              <span className="rounded-full bg-background px-2 py-1 text-xs text-slate-400">
                {item.difficulty ?? "-"} diff
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Streaks</h2>
        <div className="grid grid-cols-2 gap-2">
          {streaks.map((streak) => (
            <Metric
              key={streak.name}
              label={streak.name}
              value={`${streak.value} ${streak.unit}`}
              hint={streak.message}
            />
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Weekly Digital Review</h2>
        <div className="grid grid-cols-2 gap-2">
          <Metric
            label="avg screen"
            value={minutes(
              avg(
                weekLogs
                  .map((log) => log.total_screen_time_minutes)
                  .filter((value): value is number => value !== null),
              ),
            )}
          />
          <Metric label="avg social" value={minutes(weekSocialAvg)} />
          <Metric label="night days" value={weekLogs.filter((log) => log.night_scroll).length.toString()} />
          <Metric label="morning days" value={weekLogs.filter((log) => log.morning_scroll).length.toString()} />
          <Metric label="main trigger" value={mainTrigger} />
          <Metric label="best replacement" value={bestReplacement} />
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Digital Settings</h2>
        <div className="grid grid-cols-1 gap-2">
          <Field label="daily social limit minutes">
            <Input
              min="15"
              type="number"
              value={settings.social_scroll_limit_minutes}
              onChange={(event) =>
                persistSettings({
                  ...settings,
                  social_scroll_limit_minutes: Number(event.target.value) || 120,
                })
              }
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="night cutoff">
              <Input
                type="time"
                value={settings.night_scroll_cutoff_time}
                onChange={(event) =>
                  persistSettings({ ...settings, night_scroll_cutoff_time: event.target.value })
                }
              />
            </Field>
            <Field label="morning cutoff">
              <Input
                type="time"
                value={settings.morning_scroll_cutoff_time}
                onChange={(event) =>
                  persistSettings({
                    ...settings,
                    morning_scroll_cutoff_time: event.target.value,
                  })
                }
              />
            </Field>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl font-semibold">Copy Digital context to ChatGPT</h2>
        <p className="text-sm text-slate-400">
          Bez API: kopiujesz realny kontekst i wklejasz do ChatGPT Plus.
        </p>
        <Input
          placeholder="Moje pytanie, np. jak ograniczyc scroll wieczorem?"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button className="w-full" onClick={() => void copyDigitalContext()}>
          Copy Digital context to ChatGPT
        </Button>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
          href="/"
        >
          Back Today
        </Link>
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/10 bg-muted px-3 text-sm font-semibold text-white"
          href="/weekly-review"
        >
          Weekly Review
        </Link>
      </div>
    </main>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 truncate font-semibold">{value}</p>
      {hint ? <p className="mt-1 line-clamp-2 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1 text-sm text-slate-300">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Toggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      className={`min-h-12 rounded-lg border px-3 text-sm font-semibold ${
        checked
          ? "border-accent bg-accent text-slate-950"
          : "border-white/10 bg-muted text-slate-300"
      }`}
      type="button"
      onClick={() => onChange(!checked)}
    >
      {label}: {checked ? "yes" : "no"}
    </button>
  );
}
