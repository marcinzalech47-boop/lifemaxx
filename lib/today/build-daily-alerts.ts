export type DailyAlert = {
  type: string;
  severity: "info" | "warning" | "urgent";
  title: string;
  message: string;
  action_label?: string;
  action_href?: string;
};

export type DailyAlertInput = {
  current_time: Date;
  today_total_kcal: number;
  kcal_left: number;
  target_calories: number;
  gym_time?: string | null;
  sleep_hours?: number | null;
  energy_rating?: number | null;
  days_since_weight_log?: number | null;
  training_stalled?: boolean;
};

function timeToMinutes(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [hours = "0", minutes = "0"] = value.slice(0, 5).split(":");
  return Number(hours) * 60 + Number(minutes);
}

export function buildDailyAlerts(input: DailyAlertInput): DailyAlert[] {
  const alerts: DailyAlert[] = [];
  const hour = input.current_time.getHours();
  const currentMinutes = input.current_time.getHours() * 60 + input.current_time.getMinutes();
  const gymMinutes = timeToMinutes(input.gym_time);
  const minutesToGym = gymMinutes === null ? null : gymMinutes - currentMinutes;
  const minutesSinceGym = gymMinutes === null ? null : currentMinutes - gymMinutes;

  if (hour >= 15 && input.today_total_kcal < 2000) {
    alerts.push({
      action_label: "Add meal",
      action_href: "/",
      message: "Po 15:00 masz mniej niz 2000 kcal. Daj teraz konkretny posilek.",
      severity: "urgent",
      title: "Przyspiesz kcal",
      type: "kcal_behind_after_15",
    });
  }

  if (hour >= 20 && input.kcal_left > 1000) {
    alerts.push({
      action_label: "Suggest meal",
      action_href: "/",
      message: "Po 20:00 zostalo ponad 1000 kcal. Wybierz latwe dobicie kalorii.",
      severity: "warning",
      title: "Duzo kcal na wieczor",
      type: "high_kcal_left_evening",
    });
  }

  if (minutesToGym !== null && minutesToGym >= 30 && minutesToGym <= 120) {
    alerts.push({
      action_label: "Open Training",
      action_href: "/training",
      message: "Trening niedlugo. Zjedz wegle + bialko, mniej tluszczu.",
      severity: "warning",
      title: "Pre-workout fuel",
      type: "gym_soon_needs_food",
    });
  }

  if (minutesSinceGym !== null && minutesSinceGym >= 0 && input.kcal_left > 1000) {
    alerts.push({
      action_label: "Add meal",
      action_href: "/",
      message: "Po treningu i zostalo duzo kcal. Celuj w 700-1100 kcal.",
      severity: "urgent",
      title: "Post-workout meal",
      type: "post_workout_needs_meal",
    });
  }

  if (input.sleep_hours !== null && input.sleep_hours !== undefined && input.sleep_hours < 6) {
    alerts.push({
      action_label: "Log sleep",
      action_href: "/sleep-energy",
      message: "Sen ponizej 6h moze pogorszyc apetyt, energie i progres.",
      severity: "warning",
      title: "Niski sen",
      type: "low_sleep",
    });
  }

  if (input.energy_rating !== null && input.energy_rating !== undefined && input.energy_rating <= 2) {
    alerts.push({
      action_label: "Open Sleep",
      action_href: "/sleep-energy",
      message: "Energia jest niska. Zaplanuj jedzenie i nie przeciazaj treningu.",
      severity: "warning",
      title: "Niska energia",
      type: "low_energy",
    });
  }

  if (
    input.days_since_weight_log !== null &&
    input.days_since_weight_log !== undefined &&
    input.days_since_weight_log > 3
  ) {
    alerts.push({
      action_label: "Log weight",
      action_href: "/weight",
      message: "Brakuje swiezej wagi, wiec trudniej ocenic progres masy.",
      severity: "info",
      title: "Dodaj wage",
      type: "weight_missing",
    });
  }

  if (input.training_stalled) {
    alerts.push({
      action_label: "Open Training",
      action_href: "/training",
      message: "Trening wyglada na zastoj. Sprawdz sen, kcal i sugestie progresji.",
      severity: "warning",
      title: "Training stalled",
      type: "training_stalled",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      message: "Brak duzych problemow - trzymaj plan.",
      severity: "info",
      title: "Dobry dzien",
      type: "good_day",
    });
  }

  return alerts.slice(0, 8);
}
