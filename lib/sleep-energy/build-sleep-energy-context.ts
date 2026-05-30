import type { SleepEnergyLog } from "@/lib/types/sleep-energy";

function fmt(value: string | number | null | undefined, fallback = "brak danych") {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  return String(value);
}

function formatLog(log: SleepEnergyLog) {
  return [
    `- ${log.logged_at}: sen ${log.sleep_hours}h, jakosc ${log.sleep_quality_rating}/5, rano energia ${log.morning_energy_rating}/5`,
    log.school_energy_rating ? `  szkola energia ${log.school_energy_rating}/5` : null,
    log.workout_energy_rating ? `  trening energia ${log.workout_energy_rating}/5` : null,
    log.caffeine_time ? `  kofeina: ${log.caffeine_time}` : null,
    log.notes ? `  notatki: ${log.notes}` : null,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

export function buildSleepEnergyContext(logs: SleepEnergyLog[]) {
  const recent = logs.slice(0, 7);
  const latest = recent[0] ?? null;
  const now = new Date();

  return [
    "Subject: Sleep / Energy",
    "",
    `Data: ${now.toLocaleDateString("pl-PL")}`,
    `Godzina: ${now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`,
    "",
    "Ostatni sen:",
    latest
      ? `- Sen: ${latest.sleep_hours}h (${latest.sleep_time}-${latest.wake_time})\n- Jakosc snu: ${latest.sleep_quality_rating}/5\n- Energia rano: ${latest.morning_energy_rating}/5\n- Energia szkola: ${fmt(latest.school_energy_rating)}\n- Energia trening: ${fmt(latest.workout_energy_rating)}\n- Kofeina: ${fmt(latest.caffeine_time, "nie ustawiono")}\n- Notatki: ${fmt(latest.notes)}`
      : "brak danych",
    "",
    "Ostatnie 7 dni:",
    recent.length > 0 ? recent.map(formatLog).join("\n") : "brak danych",
    "",
    "Chce budowac mase, miec dobra energie w szkole i na treningu oraz nie psuc snu pozna kolacja. Powiedz konkretnie:",
    "1. czy regeneracja wyglada dobrze,",
    "2. co najbardziej blokuje energie,",
    "3. czy kofeina lub jedzenie wieczorem moga psuc sen,",
    "4. jak ustawic timing jedzenia pod trening i sen,",
    "5. co zmienic jutro w prosty sposob.",
  ].join("\n");
}
