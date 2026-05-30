import type { DailyAlert } from "@/lib/today/build-daily-alerts";
import type { NextBestAction } from "@/lib/today/get-next-best-action";

type FullDayContextData = {
  target_calories: number;
  today_total_kcal: number;
  kcal_left: number;
  latest_weight: number | null;
  weight_trend: string;
  sleep_hours: number | null;
  energy_rating: number | null;
  training_today: string | null;
  readiness_label: string;
  next_best_action: NextBestAction;
  today_meals: Array<{ name: string; total_kcal: number; logged_at: string }>;
  next_timing_block: string;
  fridge_items: Array<{ name: string; quantity_text?: string | null }>;
  active_training_plan: string | null;
  training_day: string | null;
  last_workout_summary: string;
  training_suggestions: string[];
  sleep_summary: string;
  energy_summary: string;
  progress_message: string;
  daily_alerts: DailyAlert[];
  question: string;
  now?: Date;
};

function fallback(value: string | null | undefined, text: string) {
  return value && value.trim() ? value : text;
}

function formatTime(value: string) {
  if (value.includes("T")) {
    return value.slice(11, 16);
  }

  return value.slice(0, 5);
}

function formatMeals(meals: FullDayContextData["today_meals"]) {
  if (meals.length === 0) {
    return "brak zapisanych posiłków dzisiaj";
  }

  return meals
    .slice(0, 8)
    .map((meal) => `- ${formatTime(meal.logged_at)} ${meal.name} — ${meal.total_kcal} kcal`)
    .join("\n");
}

function formatFridge(items: FullDayContextData["fridge_items"]) {
  if (items.length === 0) {
    return "brak produktów w lodówce";
  }

  return items
    .slice(0, 20)
    .map((item) => `- ${item.name}${item.quantity_text ? ` (${item.quantity_text})` : ""}`)
    .join("\n");
}

function formatList(items: string[], fallbackText: string, limit: number) {
  if (items.length === 0) {
    return fallbackText;
  }

  return items.slice(0, limit).map((item) => `- ${item}`).join("\n");
}

export function buildFullDayContext(data: FullDayContextData) {
  const now = data.now ?? new Date();
  const weight =
    data.latest_weight !== null ? `${data.latest_weight.toFixed(1)} kg` : "brak danych";
  const sleep = data.sleep_hours !== null ? `${data.sleep_hours}h` : "nie ustawiono";
  const energy = data.energy_rating !== null ? `${data.energy_rating}/5` : "brak danych";
  const question = fallback(data.question, "co powinienem zrobić teraz?");

  return [
    "Subject: Full Day / Life",
    "",
    `Data: ${now.toLocaleDateString("pl-PL")}`,
    `Godzina: ${now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`,
    "",
    "Daily Overview:",
    `- Kcal: ${data.today_total_kcal}/${data.target_calories}`,
    `- Zostało kcal: ${data.kcal_left}`,
    `- Waga: ${weight}`,
    `- Trend wagi: ${data.weight_trend || "brak danych"}`,
    `- Sen: ${sleep}`,
    `- Energia: ${energy}`,
    `- Trening dziś: ${data.training_today ?? "brak treningu / nie ustawiono"}`,
    `- Readiness: ${data.readiness_label}`,
    "",
    "Next best action:",
    data.next_best_action.title,
    data.next_best_action.message,
    `Powód: ${data.next_best_action.reason}`,
    "",
    "Nutrition:",
    "Dzisiejsze posiłki:",
    formatMeals(data.today_meals),
    "",
    "Najbliższy timing block:",
    data.next_timing_block,
    "",
    "Produkty w lodówce:",
    formatFridge(data.fridge_items),
    "",
    "Training:",
    `- Plan aktywny: ${data.active_training_plan ?? "brak treningu / nie ustawiono"}`,
    `- Dzisiejszy trening: ${data.training_day ?? "brak treningu / nie ustawiono"}`,
    `- Ostatni trening: ${data.last_workout_summary}`,
    "- Lokalne sugestie treningowe:",
    formatList(data.training_suggestions, "brak lokalnych sugestii", 5),
    "",
    "Sleep / Energy:",
    `- Ostatni sen: ${data.sleep_summary}`,
    `- Energia: ${data.energy_summary}`,
    "",
    "Progress:",
    `- Masa: ${weight}`,
    `- Trend: ${data.weight_trend || "brak danych"}`,
    `- Komunikat: ${data.progress_message}`,
    "",
    "Alerty dnia:",
    formatList(
      data.daily_alerts.map((alert) => `${alert.title}: ${alert.message}`),
      "Brak dużych problemów — trzymaj plan.",
      8,
    ),
    "",
    "Moje pytanie:",
    question,
    "",
    "Chcę optymalizować dzień pod masę, trening, energię, sen, trawienie, naukę i samopoczucie. Powiedz konkretnie:",
    "1. czy dzisiejszy dzień idzie dobrze,",
    "2. co jest teraz najważniejszym krokiem,",
    "3. co zjeść teraz i ile kcal celować,",
    "4. czy trening/sen/energia wyglądają dobrze,",
    "5. co poprawić jutro,",
    "6. jakie 3 działania dałyby największy efekt.",
  ].join("\n");
}
