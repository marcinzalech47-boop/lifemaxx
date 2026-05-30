type AcneRisk = "low" | "medium" | "high";

export type ChatGptContextMeal = {
  name: string;
  total_kcal: number;
  logged_at?: string | null;
  acne_risk?: AcneRisk | null;
};

export type ChatGptContextFridgeItem = {
  name: string;
  quantity_text?: string | null;
  kcal_per_100g?: number | null;
  protein_per_100g?: number | null;
  acne_risk?: AcneRisk | null;
};

export type ChatGptContextTimingBlock = {
  time?: string | null;
  label?: string | null;
  meal_type?: string | null;
  target_kcal?: number | null;
  reason?: string | null;
  completed?: boolean | null;
};

export type ChatGptContextData = {
  target_calories: number;
  today_total_kcal: number;
  kcal_left: number;
  current_time: string;
  sleep_time?: string | null;
  gym_time?: string | null;
  school_context?: string | null;
  next_timing_block?: ChatGptContextTimingBlock | null;
  daily_check_in_alerts?: string[];
  latest_weight?: number | null;
  weight_trend?: string | null;
  today_meals: ChatGptContextMeal[];
  fridge_items: ChatGptContextFridgeItem[];
  last_user_message?: string | null;
};

function fallback(value: string | null | undefined, fallbackValue: string) {
  return value?.trim() ? value : fallbackValue;
}

function formatTime(value: string | null | undefined) {
  return fallback(value?.slice(0, 5), "nie ustawiono");
}

function formatMealTime(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  if (value.includes("T")) {
    return `${value.slice(11, 16)} `;
  }

  return `${value.slice(0, 5)} `;
}

function formatMeals(meals: ChatGptContextMeal[]) {
  if (meals.length === 0) {
    return "brak zapisanych posiłków dzisiaj";
  }

  return meals
    .slice(0, 8)
    .map((meal) => {
      const risk = meal.acne_risk ? `, acne risk: ${meal.acne_risk}` : "";
      return `- ${formatMealTime(meal.logged_at)}${meal.name} — ${meal.total_kcal} kcal${risk}`;
    })
    .join("\n");
}

function formatFridge(items: ChatGptContextFridgeItem[]) {
  if (items.length === 0) {
    return "brak produktów w lodówce";
  }

  return items
    .slice(0, 12)
    .map((item) => {
      const details = [
        item.quantity_text,
        item.kcal_per_100g !== null && item.kcal_per_100g !== undefined
          ? `${item.kcal_per_100g} kcal/100g`
          : null,
        item.protein_per_100g !== null && item.protein_per_100g !== undefined
          ? `P ${item.protein_per_100g}g/100g`
          : null,
        item.acne_risk ? `acne risk: ${item.acne_risk}` : null,
      ]
        .filter(Boolean)
        .join(", ");

      return `- ${item.name}${details ? ` (${details})` : ""}`;
    })
    .join("\n");
}

function formatTimingBlock(block: ChatGptContextTimingBlock | null | undefined) {
  if (!block) {
    return "nie ustawiono";
  }

  return `${formatTime(block.time)} ${fallback(block.label, "posiłek")} (${
    block.meal_type ?? "meal"
  }, cel ${block.target_kcal ?? "nie ustawiono"} kcal)${
    block.reason ? ` - ${block.reason}` : ""
  }`;
}

function formatDailyCheckIn(data: ChatGptContextData) {
  const block = data.next_timing_block;
  const lines = [
    `- Najbliższy posiłek: ${block ? fallback(block.label, "posiłek") : "nie ustawiono"}`,
    `- Target kcal: ${block?.target_kcal ?? "nie ustawiono"}`,
    `- Powód: ${block?.reason ?? "brak konkretnego powodu"}`,
  ];

  const alerts =
    data.daily_check_in_alerts && data.daily_check_in_alerts.length > 0
      ? data.daily_check_in_alerts.join("; ")
      : data.kcal_left > 1000
        ? "zostało więcej niż 1000 kcal"
        : "brak mocnych alertów";

  lines.push(`- Alerty: ${alerts}`);
  return lines.join("\n");
}

export function buildChatGptContext(data: ChatGptContextData) {
  const lastQuestion = fallback(data.last_user_message, "co zjeść teraz?");
  const latestWeight =
    data.latest_weight !== null && data.latest_weight !== undefined
      ? `${data.latest_weight} kg`
      : "brak danych";

  return `Pomóż mi ocenić dzisiejszy dzień i dobrać następny posiłek.

Cel kcal: ${data.target_calories}
Zjedzone dziś: ${data.today_total_kcal}
Zostało kcal: ${data.kcal_left}
Godzina: ${data.current_time}
Sen: ${formatTime(data.sleep_time)}
Siłownia: ${formatTime(data.gym_time)}
Szkoła: ${fallback(data.school_context, "nie ustawiono")}
Najbliższy blok jedzenia: ${formatTimingBlock(data.next_timing_block)}

Daily Check-in:
${formatDailyCheckIn(data)}

Dzisiejsze posiłki:
${formatMeals(data.today_meals)}

Produkty w lodówce:
${formatFridge(data.fridge_items)}

Progress:
- Ostatnia waga: ${latestWeight}
- Trend wagi: ${fallback(data.weight_trend, "unknown")}

Moje pytanie:
${lastQuestion}

Chcę przybrać masę, zwykle celuję w około 4000 kcal dziennie. Zależy mi na dobrej energii, samopoczuciu, treningu, trawieniu, śnie i jedzeniu możliwie neutralnym dla trądziku.

Powiedz konkretnie:
1. czy dzisiejszy dzień idzie dobrze,
2. czy timing jest dobry,
3. co powinienem zjeść teraz,
4. ile kcal celować,
5. prosty posiłek max 15 min z rzeczy z lodówki,
6. czy ten wybór jest dobry pod energię/sen/trening/trądzik.`;
}
