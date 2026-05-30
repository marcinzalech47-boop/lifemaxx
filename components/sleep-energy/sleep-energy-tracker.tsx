"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { buildSleepEnergyContext } from "@/lib/sleep-energy/build-sleep-energy-context";
import type { Meal } from "@/lib/types/domain";
import type { SleepEnergyLog, SleepEnergyStatus } from "@/lib/types/sleep-energy";

const SLEEP_ENERGY_STORAGE_KEY = "masscoach:sleep-energy-logs";
const MEALS_STORAGE_KEY = "masscoach:today-meals";

type FormState = {
  sleep_time: string;
  wake_time: string;
  sleep_hours: string;
  sleep_quality_rating: string;
  morning_energy_rating: string;
  school_energy_rating: string;
  workout_energy_rating: string;
  caffeine_time: string;
  notes: string;
};

const defaultForm: FormState = {
  sleep_time: "22:30",
  wake_time: "06:30",
  sleep_hours: "8",
  sleep_quality_rating: "3",
  morning_energy_rating: "3",
  school_energy_rating: "",
  workout_energy_rating: "",
  caffeine_time: "",
  notes: "",
};

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function toNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toOptionalNumber(value: string) {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function sortLogs(logs: SleepEnergyLog[]) {
  return [...logs].sort((a, b) => b.logged_at.localeCompare(a.logged_at));
}

function saveLogs(logs: SleepEnergyLog[]) {
  window.localStorage.setItem(SLEEP_ENERGY_STORAGE_KEY, JSON.stringify(sortLogs(logs)));
}

function average(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function getStatus(avgSleep: number | null, avgEnergy: number | null): SleepEnergyStatus {
  if ((avgSleep !== null && avgSleep < 6) || (avgEnergy !== null && avgEnergy <= 2.3)) {
    return "low recovery";
  }

  if ((avgSleep !== null && avgSleep >= 7) && (avgEnergy !== null && avgEnergy >= 3.5)) {
    return "good";
  }

  return "okay";
}

function getLateHeavyMeal(meals: Meal[]) {
  return meals.find((meal) => {
    const hour = new Date(meal.logged_at).getHours();
    return hour >= 20 && meal.total_kcal >= 700;
  });
}

export function SleepEnergyTracker() {
  const [logs, setLogs] = useState<SleepEnergyLog[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [message, setMessage] = useState("");

  const stats = useMemo(() => {
    const recent = logs.slice(0, 7);
    const avgSleep = average(recent.map((log) => log.sleep_hours));
    const energyValues = recent.flatMap((log) =>
      [log.morning_energy_rating, log.school_energy_rating, log.workout_energy_rating].filter(
        (value): value is number => value !== null,
      ),
    );
    const avgEnergy = average(energyValues);

    return {
      avgEnergy,
      avgSleep,
      latest: logs[0] ?? null,
      recent,
      status: getStatus(avgSleep, avgEnergy),
    };
  }, [logs]);

  const alerts = useMemo(() => {
    const latest = stats.latest;
    const lateHeavyMeal = getLateHeavyMeal(meals);

    if (!latest) {
      return [];
    }

    return [
      latest.sleep_hours < 6 ? "Recovery low: sen ponizej 6h." : null,
      latest.morning_energy_rating <= 2 ? "Energy low: energia rano 1-2/5." : null,
      latest.caffeine_time && latest.caffeine_time >= "16:00" && latest.sleep_quality_rating <= 2
        ? "Obserwacja: pozna kofeina + slaby sen. Sprawdz, czy kofeina po 16:00 Ci nie przeszkadza."
        : null,
      lateHeavyMeal && latest.sleep_quality_rating <= 2
        ? `Obserwacja: pozny ciezszy posilek (${lateHeavyMeal.name}, ${lateHeavyMeal.total_kcal} kcal) i slaby sen.`
        : null,
    ].filter((alert): alert is string => Boolean(alert));
  }, [meals, stats.latest]);

  useEffect(() => {
    setLogs(sortLogs(loadLocal<SleepEnergyLog[]>(SLEEP_ENERGY_STORAGE_KEY, [])));
    setMeals(loadLocal<Meal[]>(MEALS_STORAGE_KEY, []));
  }, []);

  function saveLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const sleepHours = toNumber(form.sleep_hours, 0);
    const sleepQuality = toNumber(form.sleep_quality_rating, 0);
    const morningEnergy = toNumber(form.morning_energy_rating, 0);

    if (sleepHours <= 0 || sleepQuality < 1 || morningEnergy < 1) {
      setMessage("Add sleep hours, sleep quality and morning energy.");
      return;
    }

    const now = new Date().toISOString();
    const log: SleepEnergyLog = {
      caffeine_time: form.caffeine_time || null,
      created_at: now,
      id: crypto.randomUUID(),
      logged_at: todayIsoDate(),
      morning_energy_rating: Math.min(5, Math.max(1, Math.round(morningEnergy))),
      notes: form.notes.trim(),
      school_energy_rating: toOptionalNumber(form.school_energy_rating),
      sleep_hours: Number(sleepHours.toFixed(2)),
      sleep_quality_rating: Math.min(5, Math.max(1, Math.round(sleepQuality))),
      sleep_time: form.sleep_time,
      wake_time: form.wake_time,
      workout_energy_rating: toOptionalNumber(form.workout_energy_rating),
    };

    const nextLogs = sortLogs([log, ...logs.filter((item) => item.logged_at !== log.logged_at)]);
    setLogs(nextLogs);
    saveLogs(nextLogs);
    setMessage("Sleep / Energy log saved.");
  }

  async function copyContext() {
    try {
      await navigator.clipboard.writeText(buildSleepEnergyContext(logs));
      setMessage("Skopiowano Sleep/Energy context - wklej do ChatGPT");
    } catch {
      setMessage("Could not copy context. Check clipboard permission.");
    }
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Sleep / Energy</p>
        <h1 className="text-3xl font-bold tracking-normal">Recovery dashboard</h1>
        <p className="text-sm text-slate-400">
          Local sleep, energy and mood tracking for Mass and Training.
        </p>
      </header>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">Status</p>
            <p className="mt-1 text-3xl font-bold">{stats.status}</p>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-xs text-slate-300">
            local
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Metric
            label="last sleep"
            value={stats.latest ? `${stats.latest.sleep_hours}h` : "no data"}
          />
          <Metric
            label="7d sleep"
            value={stats.avgSleep !== null ? `${stats.avgSleep.toFixed(1)}h` : "no data"}
          />
          <Metric
            label="7d energy"
            value={stats.avgEnergy !== null ? `${stats.avgEnergy.toFixed(1)}/5` : "no data"}
          />
        </div>
        {alerts.length > 0 ? (
          <div className="space-y-2">
            {alerts.map((alert) => (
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

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Daily sleep log</h2>
        <form className="space-y-3" onSubmit={saveLog}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Sleep time">
              <Input
                type="time"
                value={form.sleep_time}
                onChange={(event) => setForm({ ...form, sleep_time: event.target.value })}
              />
            </Field>
            <Field label="Wake time">
              <Input
                type="time"
                value={form.wake_time}
                onChange={(event) => setForm({ ...form, wake_time: event.target.value })}
              />
            </Field>
            <NumberField
              label="Sleep hours"
              step="0.25"
              value={form.sleep_hours}
              onChange={(value) => setForm({ ...form, sleep_hours: value })}
            />
            <SelectRating
              label="Sleep quality"
              value={form.sleep_quality_rating}
              onChange={(value) => setForm({ ...form, sleep_quality_rating: value })}
            />
            <SelectRating
              label="Morning energy"
              value={form.morning_energy_rating}
              onChange={(value) => setForm({ ...form, morning_energy_rating: value })}
            />
            <SelectRating
              allowEmpty
              label="School energy"
              value={form.school_energy_rating}
              onChange={(value) => setForm({ ...form, school_energy_rating: value })}
            />
            <SelectRating
              allowEmpty
              label="Workout energy"
              value={form.workout_energy_rating}
              onChange={(value) => setForm({ ...form, workout_energy_rating: value })}
            />
            <Field label="Caffeine time">
              <Input
                type="time"
                value={form.caffeine_time}
                onChange={(event) => setForm({ ...form, caffeine_time: event.target.value })}
              />
            </Field>
          </div>
          <textarea
            className="min-h-20 w-full rounded-lg border border-white/10 bg-muted px-4 py-3 text-base text-white outline-none transition placeholder:text-slate-500 focus:border-accent focus:ring-2 focus:ring-accent/30 sm:text-sm"
            placeholder="Notes"
            value={form.notes}
            onChange={(event) => setForm({ ...form, notes: event.target.value })}
          />
          <Button className="w-full" type="submit">
            Save 30s check-in
          </Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Copy Sleep/Energy context to ChatGPT</h2>
          <p className="text-sm text-slate-400">
            Bez API: kopiuj realne dane z ostatnich 7 dni.
          </p>
        </div>
        <Button className="w-full" onClick={() => void copyContext()} type="button">
          Copy Sleep/Energy context to ChatGPT
        </Button>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Last 7 days</h2>
        {stats.recent.length === 0 ? (
          <p className="rounded-lg bg-muted px-3 py-3 text-sm text-slate-400">
            No sleep logs yet.
          </p>
        ) : (
          <div className="space-y-2">
            {stats.recent.map((log) => (
              <div className="rounded-lg bg-muted px-3 py-3" key={log.id}>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{log.logged_at}</p>
                  <p className="text-sm text-slate-300">{log.sleep_hours}h</p>
                </div>
                <p className="mt-1 text-sm text-slate-400">
                  sleep {log.sleep_quality_rating}/5 · morning energy{" "}
                  {log.morning_energy_rating}/5
                </p>
                {log.notes ? <p className="mt-2 text-sm text-slate-300">{log.notes}</p> : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 font-semibold">{value}</p>
    </div>
  );
}

function Field({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <label className="space-y-1">
      <span className="text-xs text-slate-400">{label}</span>
      {children}
    </label>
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
    <Field label={label}>
      <Input
        inputMode="decimal"
        step={step}
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function SelectRating({
  allowEmpty = false,
  label,
  onChange,
  value,
}: {
  allowEmpty?: boolean;
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <Field label={label}>
      <select
        className="min-h-12 w-full rounded-lg border border-white/10 bg-muted px-4 text-base text-white outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {allowEmpty ? <option value="">Optional</option> : null}
        <option value="1">1</option>
        <option value="2">2</option>
        <option value="3">3</option>
        <option value="4">4</option>
        <option value="5">5</option>
      </select>
    </Field>
  );
}
