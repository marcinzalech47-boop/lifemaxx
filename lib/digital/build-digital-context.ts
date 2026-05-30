import type { DigitalLockInScore } from "@/lib/digital/digital-lock-in-score";
import type { DigitalStreak } from "@/lib/digital/digital-streaks";
import type { DigitalLog, DigitalScrollSession } from "@/lib/types/digital";
import { triggerLabels } from "@/lib/types/digital";

type DigitalContextData = {
  today_log: DigitalLog | null;
  week_logs: DigitalLog[];
  week_sessions: DigitalScrollSession[];
  digital_score: DigitalLockInScore;
  streaks: DigitalStreak[];
  scroll_cost_summary: string[];
  question: string;
  now?: Date;
};

function minutes(value: number | null | undefined) {
  if (value === null || value === undefined) return "brak danych";
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  if (hours <= 0) return `${mins} min`;
  return `${hours}h ${mins}min`;
}

function boolText(value: boolean | undefined) {
  return value ? "tak" : "nie";
}

function avg(values: number[]) {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function mostCommon(values: string[]) {
  if (values.length === 0) return "nie ustawiono";
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function list(items: string[], fallbackText: string, limit = 5) {
  if (items.length === 0) return fallbackText;
  return items.slice(0, limit).map((item) => `- ${item}`).join("\n");
}

export function buildDigitalContext(data: DigitalContextData) {
  const now = data.now ?? new Date();
  const today = data.today_log;
  const avgScreen = avg(
    data.week_logs
      .map((log) => log.total_screen_time_minutes)
      .filter((value): value is number => value !== null),
  );
  const avgSocial = avg(
    data.week_logs
      .map((log) => log.social_scroll_minutes)
      .filter((value): value is number => value !== null),
  );
  const nightScrollDays = data.week_logs.filter((log) => log.night_scroll).length;
  const morningScrollDays = data.week_logs.filter((log) => log.morning_scroll).length;
  const replacementCount = data.week_sessions.filter((session) => session.was_replaced).length;
  const recoveredWeek =
    data.week_logs.reduce((sum, log) => sum + (log.recovered_minutes ?? 0), 0) +
    data.week_sessions
      .filter((session) => session.was_replaced)
      .reduce((sum, session) => sum + (session.duration_minutes ?? 10), 0);
  const mainTrigger = mostCommon(
    data.week_logs
      .map((log) => log.main_trigger)
      .filter((value): value is NonNullable<typeof value> => Boolean(value))
      .map((value) => triggerLabels[value]),
  );
  const bestReplacement = mostCommon(
    data.week_sessions
      .map((session) => session.replacement_action)
      .filter((value): value is string => Boolean(value)),
  );
  const question = data.question.trim() || "jak ograniczyc scrollowanie bez blokad?";

  return [
    "Subject: Digital Lock-in / Scroll Control",
    "",
    `Data: ${now.toLocaleDateString("pl-PL")}`,
    `Godzina: ${now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`,
    "",
    "Today:",
    `- Total screen time: ${minutes(today?.total_screen_time_minutes)}`,
    `- Social scroll: ${minutes(today?.social_scroll_minutes)}`,
    `- TikTok: ${minutes(today?.tiktok_minutes)}`,
    `- Instagram: ${minutes(today?.instagram_minutes)}`,
    `- YouTube: ${minutes(today?.youtube_minutes)}`,
    `- Night scroll: ${boolText(today?.night_scroll)}`,
    `- Morning scroll: ${boolText(today?.morning_scroll)}`,
    `- Urge rating: ${today?.urge_rating ?? "brak danych"}/5`,
    `- Main trigger: ${today?.main_trigger ? triggerLabels[today.main_trigger] : "nie ustawiono"}`,
    `- Replacement action: ${today?.replacement_action ?? "brak"}`,
    `- Recovered time: ${minutes(today?.recovered_minutes)}`,
    "",
    "This week:",
    `- Average screen time: ${minutes(avgScreen)}`,
    `- Average social scroll: ${minutes(avgSocial)}`,
    `- Night scroll days: ${nightScrollDays}`,
    `- Morning scroll days: ${morningScrollDays}`,
    `- Replacement actions: ${replacementCount}`,
    `- Recovered time: ${minutes(recoveredWeek)}`,
    `- Main trigger: ${mainTrigger}`,
    `- Best replacement: ${bestReplacement}`,
    "",
    "Digital score:",
    `- Score: ${data.digital_score.score}/100`,
    `- Status: ${data.digital_score.label}`,
    `- Positives: ${data.digital_score.positives.join(", ") || "brak danych"}`,
    `- Warnings: ${data.digital_score.warnings.join(", ") || "brak ostrzezen"}`,
    `- Next action: ${data.digital_score.next_action}`,
    "",
    "Streaks:",
    list(
      data.streaks.map(
        (streak) => `${streak.name}: ${streak.value} ${streak.unit} - ${streak.message}`,
      ),
      "brak danych",
      5,
    ),
    "",
    "Scroll cost:",
    list(data.scroll_cost_summary, "brak danych", 5),
    "",
    "Moje pytanie:",
    question,
    "",
    "Chce ograniczyc bezmyslne scrollowanie bez blokowania aplikacji. Pomoz mi:",
    "1. znalezc glowny trigger scrollowania,",
    "2. ocenic, kiedy scroll najbardziej psuje sen, trening, mase albo money,",
    "3. zaproponowac prosty replacement,",
    "4. ustalic realny limit na jutro,",
    "5. dac 3 konkretne zasady na najblizsze 24h.",
  ].join("\n");
}
