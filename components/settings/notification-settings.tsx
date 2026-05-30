"use client";

import type { FormEvent, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Database, NotificationMode } from "@/lib/supabase/types";

const PREFERENCES_STORAGE_KEY = "masscoach:notification-preferences";
const NOTIFICATION_LOG_STORAGE_KEY = "masscoach:notification-log";

type NotificationPreferenceRow =
  Database["public"]["Tables"]["notification_preferences"]["Row"];
type NotificationPreference = Omit<NotificationPreferenceRow, "user_id">;
type NotificationPreferencePayload =
  Database["public"]["Tables"]["notification_preferences"]["Insert"];

type NotificationKind =
  | "meal_timing"
  | "pre_workout"
  | "post_workout"
  | "kcal_behind"
  | "evening_catchup"
  | "weight_reminder"
  | "test";

type NotificationLog = Record<string, string[]>;

const toggleFields = [
  {
    key: "meal_timing_enabled",
    label: "Meal timing",
    description: "Breakfast, school snack and lunch reminders.",
  },
  {
    key: "pre_workout_enabled",
    label: "Pre workout",
    description: "Dynamic reminder before gym time.",
  },
  {
    key: "post_workout_enabled",
    label: "Post workout",
    description: "Recovery meal reminder after training.",
  },
  {
    key: "kcal_behind_enabled",
    label: "Kcal behind",
    description: "Smart alert if calories are too low mid-day.",
  },
  {
    key: "evening_catchup_enabled",
    label: "Evening catchup",
    description: "Late calorie top-up reminder.",
  },
  {
    key: "weight_reminder_enabled",
    label: "Weight reminder",
    description: "Daily weigh-in reminder.",
  },
] as const;

const modeCopy: Record<NotificationMode, string> = {
  smart: "Uses schedule and kcal progress to choose reminders.",
  custom: "Uses your manually selected reminder times.",
  hybrid: "Uses manual times plus smart alerts when calories are behind.",
};

function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function createDefaultPreferences(): NotificationPreference {
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    mode: "hybrid",
    meal_timing_enabled: true,
    pre_workout_enabled: true,
    post_workout_enabled: true,
    kcal_behind_enabled: true,
    evening_catchup_enabled: true,
    weight_reminder_enabled: true,
    breakfast_reminder_time: "07:00",
    school_snack_reminder_time: "10:30",
    lunch_reminder_time: "13:30",
    evening_catchup_time: "21:00",
    weight_reminder_time: "07:15",
    pre_workout_minutes_before: 90,
    post_workout_minutes_after: 30,
    kcal_behind_check_time: "15:00",
    kcal_behind_threshold: 2000,
    evening_kcal_left_threshold: 1000,
    quiet_hours_start: "22:30",
    quiet_hours_end: "07:00",
    created_at: now,
    updated_at: now,
  };
}

function normalizeTime(value: string) {
  return value.slice(0, 5);
}

function loadLocalPreferences() {
  try {
    const rawPreferences = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    return rawPreferences
      ? ({
          ...createDefaultPreferences(),
          ...(JSON.parse(rawPreferences) as Partial<NotificationPreference>),
        } as NotificationPreference)
      : createDefaultPreferences();
  } catch {
    return createDefaultPreferences();
  }
}

function saveLocalPreferences(preferences: NotificationPreference) {
  window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
}

function timeToMinutes(value: string) {
  const [hours = "0", minutes = "0"] = value.split(":");
  return Number(hours) * 60 + Number(minutes);
}

function getCurrentMinutes(date: Date) {
  return date.getHours() * 60 + date.getMinutes();
}

function isQuietHours(date: Date, start: string, end: string) {
  const current = getCurrentMinutes(date);
  const startMinutes = timeToMinutes(start);
  const endMinutes = timeToMinutes(end);

  if (startMinutes === endMinutes) {
    return false;
  }

  if (startMinutes < endMinutes) {
    return current >= startMinutes && current < endMinutes;
  }

  return current >= startMinutes || current < endMinutes;
}

function todayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function loadNotificationLog() {
  try {
    const rawLog = window.localStorage.getItem(NOTIFICATION_LOG_STORAGE_KEY);
    return rawLog ? (JSON.parse(rawLog) as NotificationLog) : {};
  } catch {
    return {};
  }
}

function hasNotificationBeenSent(kind: NotificationKind, date: Date) {
  const log = loadNotificationLog();
  return log[todayKey(date)]?.includes(kind) ?? false;
}

function recordNotification(kind: NotificationKind, date: Date) {
  const log = loadNotificationLog();
  const key = todayKey(date);
  const dayLog = new Set(log[key] ?? []);
  dayLog.add(kind);
  log[key] = Array.from(dayLog);
  window.localStorage.setItem(NOTIFICATION_LOG_STORAGE_KEY, JSON.stringify(log));
}

function canSendNotification(
  kind: NotificationKind,
  preferences: NotificationPreference,
  date = new Date(),
) {
  if (isQuietHours(date, preferences.quiet_hours_start, preferences.quiet_hours_end)) {
    return {
      allowed: false,
      reason: "Quiet hours are active.",
    };
  }

  if (hasNotificationBeenSent(kind, date)) {
    return {
      allowed: false,
      reason: "This notification type was already sent today.",
    };
  }

  return { allowed: true, reason: "" };
}

function toSupabasePayload(
  preferences: NotificationPreference,
): Omit<NotificationPreferencePayload, "user_id"> {
  return {
    mode: preferences.mode,
    meal_timing_enabled: preferences.meal_timing_enabled,
    pre_workout_enabled: preferences.pre_workout_enabled,
    post_workout_enabled: preferences.post_workout_enabled,
    kcal_behind_enabled: preferences.kcal_behind_enabled,
    evening_catchup_enabled: preferences.evening_catchup_enabled,
    weight_reminder_enabled: preferences.weight_reminder_enabled,
    breakfast_reminder_time: normalizeTime(preferences.breakfast_reminder_time),
    school_snack_reminder_time: normalizeTime(
      preferences.school_snack_reminder_time,
    ),
    lunch_reminder_time: normalizeTime(preferences.lunch_reminder_time),
    evening_catchup_time: normalizeTime(preferences.evening_catchup_time),
    weight_reminder_time: normalizeTime(preferences.weight_reminder_time),
    pre_workout_minutes_before: preferences.pre_workout_minutes_before,
    post_workout_minutes_after: preferences.post_workout_minutes_after,
    kcal_behind_check_time: normalizeTime(preferences.kcal_behind_check_time),
    kcal_behind_threshold: preferences.kcal_behind_threshold,
    evening_kcal_left_threshold: preferences.evening_kcal_left_threshold,
    quiet_hours_start: normalizeTime(preferences.quiet_hours_start),
    quiet_hours_end: normalizeTime(preferences.quiet_hours_end),
    updated_at: new Date().toISOString(),
  };
}

export function NotificationSettings() {
  const [preferences, setPreferences] = useState<NotificationPreference>(
    createDefaultPreferences,
  );
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "mock">(
    "loading",
  );
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [supabasePreferenceId, setSupabasePreferenceId] = useState<string | null>(
    null,
  );

  const notificationsSupported =
    typeof window !== "undefined" && "Notification" in window;

  const quietHoursActive = useMemo(
    () =>
      isQuietHours(
        new Date(),
        preferences.quiet_hours_start,
        preferences.quiet_hours_end,
      ),
    [preferences.quiet_hours_end, preferences.quiet_hours_start],
  );

  useEffect(() => {
    let isMounted = true;

    async function loadPreferences() {
      setIsLoading(true);

      if (notificationsSupported) {
        setPermission(window.Notification.permission);
      }

      if (!hasSupabaseEnv()) {
        if (!isMounted) {
          return;
        }

        setPreferences(loadLocalPreferences());
        setStorageMode("mock");
        setMessage("Mock mode: add Supabase env vars to persist preferences.");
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

        setPreferences(loadLocalPreferences());
        setStorageMode("mock");
        setMessage("Mock mode: Supabase is configured, but no user is signed in yet.");
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("notification_preferences")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!isMounted) {
        return;
      }

      if (error) {
        setPreferences(loadLocalPreferences());
        setStorageMode("mock");
        setMessage(`Mock mode: Supabase read failed (${error.message}).`);
      } else if (data) {
        setPreferences({
          ...createDefaultPreferences(),
          ...data,
        });
        setSupabasePreferenceId(data.id);
        setStorageMode("supabase");
        setMessage("Notification preferences synced with Supabase.");
      } else {
        const defaults = createDefaultPreferences();
        setPreferences(defaults);
        setSupabasePreferenceId(null);
        setStorageMode("supabase");
        setMessage("Defaults are ready. Save once to persist them.");
      }

      setIsLoading(false);
    }

    loadPreferences();

    return () => {
      isMounted = false;
    };
  }, [notificationsSupported]);

  async function requestNotifications() {
    if (!notificationsSupported) {
      setMessage("This browser does not support web notifications.");
      return;
    }

    const nextPermission = await window.Notification.requestPermission();
    setPermission(nextPermission);
    setMessage(
      nextPermission === "granted"
        ? "Notifications enabled."
        : "Notifications are disabled in the browser.",
    );
  }

  function updatePreference(updates: Partial<NotificationPreference>) {
    setPreferences((current) => ({
      ...current,
      ...updates,
      updated_at: new Date().toISOString(),
    }));
  }

  function updateBooleanPreference(
    key: (typeof toggleFields)[number]["key"],
    value: boolean,
  ) {
    setPreferences((current) => ({
      ...current,
      [key]: value,
      updated_at: new Date().toISOString(),
    }));
  }

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);

    const payload = toSupabasePayload(preferences);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const request = supabasePreferenceId
          ? supabase
              .from("notification_preferences")
              .update(payload)
              .eq("id", supabasePreferenceId)
              .select("*")
              .single()
          : supabase
              .from("notification_preferences")
              .insert({ ...payload, user_id: user.id })
              .select("*")
              .single();

        const { data, error } = await request;

        if (!error && data) {
          setPreferences({
            ...createDefaultPreferences(),
            ...data,
          });
          setSupabasePreferenceId(data.id);
          setMessage("Notification settings saved to Supabase.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Saved locally.");
      }
    }

    const localPreferences = {
      ...preferences,
      ...payload,
      updated_at: new Date().toISOString(),
    };
    setPreferences(localPreferences);
    saveLocalPreferences(localPreferences);
    setStorageMode("mock");
    setMessage("Notification settings saved in local mock storage.");
    setIsSaving(false);
  }

  function testNotification() {
    if (!notificationsSupported) {
      setMessage("This browser does not support web notifications.");
      return;
    }

    if (permission !== "granted") {
      setMessage("Enable notifications before sending a test.");
      return;
    }

    const check = canSendNotification("test", preferences);
    if (!check.allowed) {
      setMessage(`Test notification blocked: ${check.reason}`);
      return;
    }

    new window.Notification("MassCoach", {
      body: "Test reminder: quick calorie check-in.",
    });
    recordNotification("test", new Date());
    setMessage("Test notification sent.");
  }

  const enabledText = permission === "granted" ? "enabled" : "disabled";

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Smart Notifications</p>
        <h1 className="text-3xl font-bold tracking-normal">Notifications</h1>
        <p className="text-sm text-slate-400">
          Configure meal, workout, calorie catch-up and weight reminders.
        </p>
      </header>

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">
              Browser status
            </p>
            <p className="mt-1 text-2xl font-bold">notifications {enabledText}</p>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-xs text-slate-300">
            {storageMode === "supabase" ? "Supabase" : "Mock"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={requestNotifications} type="button">
            Enable notifications
          </Button>
          <Button
            className="border border-white/10 bg-muted text-white hover:bg-slate-700"
            onClick={testNotification}
            type="button"
          >
            Test notification
          </Button>
        </div>
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-slate-300">
          Quiet hours are {quietHoursActive ? "active now" : "not active now"}.
          Duplicate notifications of the same type are blocked per day.
        </p>
      </Card>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      <Card>
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-5 w-24" />
            <div className="grid grid-cols-3 gap-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-12" />
          </div>
        ) : (
          <form className="space-y-5" onSubmit={savePreferences}>
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Mode</h2>
              <div className="grid grid-cols-3 gap-2">
                {(["smart", "custom", "hybrid"] as NotificationMode[]).map((mode) => (
                  <button
                    className={`rounded-lg border px-3 py-3 text-sm font-semibold transition ${
                      preferences.mode === mode
                        ? "border-accent bg-accent text-slate-950"
                        : "border-white/10 bg-muted text-slate-300"
                    }`}
                    key={mode}
                    onClick={() => updatePreference({ mode })}
                    type="button"
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <p className="text-sm text-slate-400">{modeCopy[preferences.mode]}</p>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Notification types</h2>
              <div className="space-y-2">
                {toggleFields.map((field) => (
                  <label
                    className="flex items-center justify-between gap-4 rounded-lg bg-muted px-4 py-3"
                    key={field.key}
                  >
                    <span>
                      <span className="block text-sm font-semibold">{field.label}</span>
                      <span className="block text-xs text-slate-400">
                        {field.description}
                      </span>
                    </span>
                    <input
                      checked={preferences[field.key]}
                      className="h-5 w-5 shrink-0 accent-accent"
                      onChange={(event) =>
                        updateBooleanPreference(field.key, event.target.checked)
                      }
                      type="checkbox"
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Manual times</h2>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Breakfast">
                  <Input
                    type="time"
                    value={preferences.breakfast_reminder_time}
                    onChange={(event) =>
                      updatePreference({
                        breakfast_reminder_time: event.target.value,
                      })
                    }
                  />
                </Field>
                <Field label="School snack">
                  <Input
                    type="time"
                    value={preferences.school_snack_reminder_time}
                    onChange={(event) =>
                      updatePreference({
                        school_snack_reminder_time: event.target.value,
                      })
                    }
                  />
                </Field>
                <Field label="Lunch">
                  <Input
                    type="time"
                    value={preferences.lunch_reminder_time}
                    onChange={(event) =>
                      updatePreference({ lunch_reminder_time: event.target.value })
                    }
                  />
                </Field>
                <Field label="Evening catchup">
                  <Input
                    type="time"
                    value={preferences.evening_catchup_time}
                    onChange={(event) =>
                      updatePreference({ evening_catchup_time: event.target.value })
                    }
                  />
                </Field>
                <Field label="Weight">
                  <Input
                    type="time"
                    value={preferences.weight_reminder_time}
                    onChange={(event) =>
                      updatePreference({ weight_reminder_time: event.target.value })
                    }
                  />
                </Field>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Smart rules</h2>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Pre workout min before">
                  <Input
                    min="0"
                    type="number"
                    value={preferences.pre_workout_minutes_before}
                    onChange={(event) =>
                      updatePreference({
                        pre_workout_minutes_before: Number(event.target.value) || 0,
                      })
                    }
                  />
                </Field>
                <Field label="Post workout min after">
                  <Input
                    min="0"
                    type="number"
                    value={preferences.post_workout_minutes_after}
                    onChange={(event) =>
                      updatePreference({
                        post_workout_minutes_after: Number(event.target.value) || 0,
                      })
                    }
                  />
                </Field>
                <Field label="Kcal check time">
                  <Input
                    type="time"
                    value={preferences.kcal_behind_check_time}
                    onChange={(event) =>
                      updatePreference({
                        kcal_behind_check_time: event.target.value,
                      })
                    }
                  />
                </Field>
                <Field label="Kcal behind threshold">
                  <Input
                    min="0"
                    type="number"
                    value={preferences.kcal_behind_threshold}
                    onChange={(event) =>
                      updatePreference({
                        kcal_behind_threshold: Number(event.target.value) || 0,
                      })
                    }
                  />
                </Field>
                <Field label="Evening kcal left">
                  <Input
                    min="0"
                    type="number"
                    value={preferences.evening_kcal_left_threshold}
                    onChange={(event) =>
                      updatePreference({
                        evening_kcal_left_threshold:
                          Number(event.target.value) || 0,
                      })
                    }
                  />
                </Field>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">Quiet hours</h2>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Start">
                  <Input
                    type="time"
                    value={preferences.quiet_hours_start}
                    onChange={(event) =>
                      updatePreference({ quiet_hours_start: event.target.value })
                    }
                  />
                </Field>
                <Field label="End">
                  <Input
                    type="time"
                    value={preferences.quiet_hours_end}
                    onChange={(event) =>
                      updatePreference({ quiet_hours_end: event.target.value })
                    }
                  />
                </Field>
              </div>
            </section>

            <div className="space-y-2 rounded-lg bg-muted px-4 py-3">
              <p className="font-semibold">Runtime logic</p>
              <p className="text-sm text-slate-400">
                Smart mode derives reminders from schedule and kcal progress.
                Custom mode follows manual times. Hybrid keeps manual reminders
                and adds smart kcal catch-up alerts.
              </p>
            </div>

            <Button className="w-full" disabled={isSaving} type="submit">
              {isSaving ? "Saving..." : "Save notification settings"}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

function Field({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  return (
    <label className="space-y-1">
      <span className="text-xs text-slate-400">{label}</span>
      {children}
    </label>
  );
}
