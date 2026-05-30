import type { DigitalLog, DigitalScrollSession } from "@/lib/types/digital";

export type DigitalStreak = {
  name: string;
  value: number;
  unit: "days";
  status: "active" | "broken" | "needs_data";
  message: string;
};

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function buildLogMap(logs: DigitalLog[]) {
  const map = new Map<string, DigitalLog>();
  logs.forEach((log) => {
    map.set(log.log_date, log);
  });
  return map;
}

function countLogStreak(logs: DigitalLog[], predicate: (log: DigitalLog) => boolean) {
  if (logs.length === 0) return null;
  const map = buildLogMap(logs);
  let count = 0;
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  for (let index = 0; index < 60; index += 1) {
    const log = map.get(dateKey(cursor));
    if (!log || !predicate(log)) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }

  return count;
}

function countReplacementStreak(sessions: DigitalScrollSession[]) {
  if (sessions.length === 0) return null;
  let count = 0;
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  for (let index = 0; index < 60; index += 1) {
    const key = dateKey(cursor);
    const replaced = sessions.some(
      (session) => session.started_at.slice(0, 10) === key && session.was_replaced,
    );
    if (!replaced) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }

  return count;
}

function makeStreak(name: string, value: number | null, activeMessage: string): DigitalStreak {
  if (value === null) {
    return {
      name,
      value: 0,
      unit: "days",
      status: "needs_data",
      message: "brak danych do streaka",
    };
  }

  return {
    name,
    value,
    unit: "days",
    status: value > 0 ? "active" : "broken",
    message: value > 0 ? activeMessage : "streak przerwany - zacznij od dzisiaj",
  };
}

export function buildDigitalStreaks(
  logs: DigitalLog[],
  sessions: DigitalScrollSession[],
  socialLimitMinutes = 120,
): DigitalStreak[] {
  const noNight = countLogStreak(logs, (log) => !log.night_scroll);
  const noMorning = countLogStreak(logs, (log) => !log.morning_scroll);
  const underLimit = countLogStreak(
    logs,
    (log) =>
      log.social_scroll_minutes !== null && log.social_scroll_minutes <= socialLimitMinutes,
  );
  const replacement = countReplacementStreak(sessions);
  const logged = countLogStreak(
    logs,
    (log) => log.total_screen_time_minutes !== null || log.social_scroll_minutes !== null,
  );

  return [
    makeStreak("No night scroll", noNight, "nocny scroll pod kontrola"),
    makeStreak("No morning scroll", noMorning, "dobry start dnia bez social"),
    makeStreak("Under social limit", underLimit, "trzymasz limit social"),
    makeStreak("Replacement", replacement, "zamieniasz urge na progress"),
    makeStreak("Screen time logged", logged, "logowanie danych trzyma feedback loop"),
  ];
}
