"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SkeletonCard } from "@/components/ui/skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { WeightLog } from "@/lib/types/domain";

const LOCAL_STORAGE_KEY = "masscoach:weight-logs";

type FormState = {
  weight_kg: string;
  logged_at: string;
};

function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function sortLogs(logs: WeightLog[]) {
  return [...logs].sort((a, b) => b.logged_at.localeCompare(a.logged_at));
}

function loadLocalLogs() {
  try {
    const rawLogs = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!rawLogs) {
      return [];
    }

    return sortLogs(JSON.parse(rawLogs) as WeightLog[]);
  } catch {
    return [];
  }
}

function saveLocalLogs(logs: WeightLog[]) {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sortLogs(logs)));
}

function formatDelta(value: number | null) {
  if (value === null) {
    return "n/a";
  }

  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(1)} kg`;
}

function getDaysBetween(fromDate: string, toDate: string) {
  const from = new Date(`${fromDate}T00:00:00`);
  const to = new Date(`${toDate}T00:00:00`);
  const diffMs = to.getTime() - from.getTime();
  return Math.max(1, Math.round(diffMs / 86_400_000));
}

function getCoachingMessage(weeklyRateKg: number | null) {
  if (weeklyRateKg === null) {
    return "Dodaj co najmniej dwa wpisy, żeby ocenić tempo przybierania.";
  }

  if (weeklyRateKg > 0.7) {
    return "możliwe, że nadwyżka jest za duża";
  }

  if (weeklyRateKg >= 0.15) {
    return "tempo wygląda dobrze";
  }

  if (weeklyRateKg > -0.1) {
    return "rozważ +200 kcal";
  }

  return "waga spada - rozważ +200 kcal";
}

function WeightChart({ logs }: { logs: WeightLog[] }) {
  const points = useMemo(() => {
    const chartLogs = [...logs].sort((a, b) => a.logged_at.localeCompare(b.logged_at)).slice(-10);

    if (chartLogs.length === 0) {
      return [];
    }

    const weights = chartLogs.map((log) => log.weight_kg);
    const minWeight = Math.min(...weights);
    const maxWeight = Math.max(...weights);
    const range = Math.max(maxWeight - minWeight, 0.5);

    return chartLogs.map((log, index) => {
      const x = chartLogs.length === 1 ? 50 : (index / (chartLogs.length - 1)) * 100;
      const y = 90 - ((log.weight_kg - minWeight) / range) * 70;

      return { ...log, x, y };
    });
  }, [logs]);

  if (points.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-lg bg-muted text-sm text-slate-400">
        Chart appears after the first log.
      </div>
    );
  }

  const linePoints = points.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <div className="rounded-lg bg-muted p-3">
      <svg aria-label="Weight trend chart" className="h-36 w-full" viewBox="0 0 100 100">
        <polyline
          fill="none"
          points={linePoints}
          stroke="#39E58C"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
        />
        {points.map((point) => (
          <circle cx={point.x} cy={point.y} fill="#F7FBFF" key={point.id} r="2.6" />
        ))}
      </svg>
    </div>
  );
}

export function WeightTracker() {
  const [logs, setLogs] = useState<WeightLog[]>([]);
  const [form, setForm] = useState<FormState>({
    weight_kg: "",
    logged_at: todayIsoDate(),
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>({
    weight_kg: "",
    logged_at: todayIsoDate(),
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "mock">(
    "loading",
  );
  const [message, setMessage] = useState("");

  const stats = useMemo(() => {
    const sortedLogs = sortLogs(logs);
    const latest = sortedLogs[0] ?? null;
    const previous = sortedLogs[1] ?? null;
    const delta = latest && previous ? latest.weight_kg - previous.weight_kg : null;
    const daysBetween =
      latest && previous ? getDaysBetween(previous.logged_at, latest.logged_at) : null;
    const weeklyRate =
      delta !== null && daysBetween !== null ? (delta / daysBetween) * 7 : null;
    const recentSeven = sortedLogs.filter((log) => {
      const loggedAt = new Date(`${log.logged_at}T00:00:00`).getTime();
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setHours(0, 0, 0, 0);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
      return loggedAt >= sevenDaysAgo.getTime();
    });
    const sevenDayAverage =
      recentSeven.length >= 2
        ? recentSeven.reduce((sum, log) => sum + log.weight_kg, 0) / recentSeven.length
        : null;
    const trend =
      weeklyRate === null
        ? "n/a"
        : weeklyRate > 0.15
          ? "rośnie"
          : weeklyRate < -0.1
            ? "spada"
            : "stabilnie";

    return {
      latest,
      delta,
      trend,
      sevenDayAverage,
      coachingMessage: getCoachingMessage(weeklyRate),
    };
  }, [logs]);

  useEffect(() => {
    let isMounted = true;

    async function loadLogs() {
      setIsLoading(true);

      if (!hasSupabaseEnv()) {
        if (!isMounted) {
          return;
        }

        setLogs(loadLocalLogs());
        setStorageMode("mock");
        setMessage("Mock mode: add Supabase env vars to persist weight logs.");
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

        setLogs(loadLocalLogs());
        setStorageMode("mock");
        setMessage("Mock mode: Supabase is configured, but no user is signed in yet.");
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("weight_logs")
        .select("id,weight_kg,logged_at,created_at")
        .order("logged_at", { ascending: false })
        .limit(30);

      if (!isMounted) {
        return;
      }

      if (error) {
        setLogs(loadLocalLogs());
        setStorageMode("mock");
        setMessage(`Mock mode: Supabase read failed (${error.message}).`);
      } else {
        setLogs(data ?? []);
        setStorageMode("supabase");
        setMessage("Synced with Supabase.");
      }

      setIsLoading(false);
    }

    loadLogs();

    return () => {
      isMounted = false;
    };
  }, []);

  async function addLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const weightValue = Number(form.weight_kg);
    if (!Number.isFinite(weightValue) || weightValue <= 0 || !form.logged_at) {
      setMessage("Add a valid weight and date.");
      return;
    }

    setIsSaving(true);

    const logInput = {
      weight_kg: Number(weightValue.toFixed(1)),
      logged_at: form.logged_at,
    };

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("weight_logs")
          .insert({ ...logInput, user_id: user.id })
          .select("id,weight_kg,logged_at,created_at")
          .single();

        if (!error && data) {
          setLogs((currentLogs) => sortLogs([data, ...currentLogs]));
          setForm({ weight_kg: "", logged_at: todayIsoDate() });
          setMessage("Weight log saved to Supabase.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Log saved locally.");
      }
    }

    const localLog: WeightLog = {
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...logInput,
    };
    const nextLogs = sortLogs([localLog, ...logs]);

    setLogs(nextLogs);
    saveLocalLogs(nextLogs);
    setForm({ weight_kg: "", logged_at: todayIsoDate() });
    setStorageMode("mock");
    setMessage("Weight log saved in local mock storage.");
    setIsSaving(false);
  }

  function startEditing(log: WeightLog) {
    setEditingId(log.id);
    setEditForm({
      weight_kg: String(log.weight_kg),
      logged_at: log.logged_at,
    });
  }

  async function saveEdit(logId: string) {
    const weightValue = Number(editForm.weight_kg);
    if (!Number.isFinite(weightValue) || weightValue <= 0 || !editForm.logged_at) {
      setMessage("Add a valid weight and date before saving.");
      return;
    }

    const updates = {
      weight_kg: Number(weightValue.toFixed(1)),
      logged_at: editForm.logged_at,
    };

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("weight_logs")
        .update(updates)
        .eq("id", logId);

      if (error) {
        setMessage(`Update failed: ${error.message}`);
        return;
      }

      setMessage("Weight log updated in Supabase.");
    } else {
      setMessage("Weight log updated in local mock storage.");
    }

    const nextLogs = sortLogs(
      logs.map((log) => (log.id === logId ? { ...log, ...updates } : log)),
    );

    setLogs(nextLogs);
    saveLocalLogs(nextLogs);
    setEditingId(null);
  }

  async function deleteLog(logId: string) {
    const nextLogs = logs.filter((log) => log.id !== logId);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.from("weight_logs").delete().eq("id", logId);

      if (error) {
        setMessage(`Delete failed: ${error.message}`);
        return;
      }

      setMessage("Weight log deleted from Supabase.");
    } else {
      setMessage("Weight log deleted from local mock storage.");
    }

    setLogs(nextLogs);
    saveLocalLogs(nextLogs);
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Progress</p>
        <h1 className="text-3xl font-bold tracking-normal">Weight</h1>
        <p className="text-sm text-slate-400">Track body mass and steady gain.</p>
      </header>

      <Card className="space-y-5">
        <div>
          <p className="text-sm text-slate-400">Latest weight</p>
          <div className="mt-1 flex items-end gap-2">
            <span className="text-5xl font-bold tracking-normal">
              {stats.latest ? stats.latest.weight_kg.toFixed(1) : "--"}
            </span>
            <span className="pb-2 text-sm text-slate-400">kg</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-lg bg-muted px-2 py-3">
            <p className="font-semibold">{formatDelta(stats.delta)}</p>
            <p className="text-xs text-slate-400">vs prev</p>
          </div>
          <div className="rounded-lg bg-muted px-2 py-3">
            <p className="font-semibold">
              {stats.sevenDayAverage ? `${stats.sevenDayAverage.toFixed(1)} kg` : "n/a"}
            </p>
            <p className="text-xs text-slate-400">7d avg</p>
          </div>
          <div className="rounded-lg bg-muted px-2 py-3">
            <p className="font-semibold">{stats.trend}</p>
            <p className="text-xs text-slate-400">trend</p>
          </div>
        </div>

        <p className="rounded-lg border border-accent/20 bg-accent-soft px-3 py-2 text-sm text-emerald-100">
          {stats.coachingMessage}
        </p>
      </Card>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      <Card>
        <form className="space-y-3" onSubmit={addLog}>
          <div className="grid grid-cols-[1fr_1.2fr] gap-2">
            <Input
              inputMode="decimal"
              placeholder="kg"
              step="0.1"
              type="number"
              value={form.weight_kg}
              onChange={(event) => setForm({ ...form, weight_kg: event.target.value })}
            />
            <Input
              type="date"
              value={form.logged_at}
              onChange={(event) => setForm({ ...form, logged_at: event.target.value })}
            />
          </div>
          <Button className="w-full" disabled={isSaving} type="submit">
            {isSaving ? "Saving..." : "Log weight"}
          </Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Trend</h2>
          <p className="text-xs uppercase tracking-wider text-slate-500">
            {storageMode === "supabase" ? "Supabase" : "Mock"}
          </p>
        </div>
        <WeightChart logs={logs} />
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent logs</h2>

        {isLoading ? (
          <SkeletonCard />
        ) : null}

        {!isLoading && logs.length === 0 ? (
          <Card>
            <p className="font-semibold">No weight logs yet</p>
            <p className="mt-1 text-sm text-slate-400">
              Add today&apos;s weight to start tracking your gain.
            </p>
          </Card>
        ) : null}

        {logs.map((log) => (
          <Card key={log.id} className="space-y-3">
            {editingId === log.id ? (
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_1.2fr] gap-2">
                  <Input
                    inputMode="decimal"
                    step="0.1"
                    type="number"
                    value={editForm.weight_kg}
                    onChange={(event) =>
                      setEditForm({ ...editForm, weight_kg: event.target.value })
                    }
                  />
                  <Input
                    type="date"
                    value={editForm.logged_at}
                    onChange={(event) =>
                      setEditForm({ ...editForm, logged_at: event.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={() => saveEdit(log.id)} type="button">
                    Save
                  </Button>
                  <Button
                    className="border border-white/10 bg-muted text-white hover:bg-slate-700"
                    onClick={() => setEditingId(null)}
                    type="button"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold">{log.weight_kg.toFixed(1)} kg</p>
                    <p className="text-sm text-slate-400">{log.logged_at}</p>
                  </div>
                  <p className="text-sm font-semibold text-accent">
                    {log.id === stats.latest?.id ? "latest" : "log"}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    className="h-9 border border-white/10 bg-muted text-white hover:bg-slate-700"
                    onClick={() => startEditing(log)}
                    type="button"
                  >
                    Edit
                  </Button>
                  <Button
                    className="h-9 border border-red-400/30 bg-red-500/10 text-red-200 hover:bg-red-500/20"
                    onClick={() => deleteLog(log.id)}
                    type="button"
                  >
                    Delete
                  </Button>
                </div>
              </>
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}
