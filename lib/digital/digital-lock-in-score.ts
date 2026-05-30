export type DigitalLockInLabel = "locked_in" | "okay" | "scrolling_too_much" | "danger";

export type DigitalLockInScore = {
  score: number;
  label: DigitalLockInLabel;
  message: string;
  positives: string[];
  warnings: string[];
  next_action: string;
};

export type DigitalLockInInput = {
  total_screen_time_today: number | null;
  social_scroll_minutes_today: number | null;
  night_scroll: boolean;
  morning_scroll: boolean;
  urge_rating: number | null;
  replacement_actions_today: number;
  recovered_minutes_today: number;
  recovered_minutes_week: number;
  social_scroll_trend_down: boolean;
  social_scroll_rising_three_days: boolean;
  user_social_limit_minutes?: number;
};

function clampScore(score: number) {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function calculateDigitalLockInScore(input: DigitalLockInInput): DigitalLockInScore {
  const socialLimit = input.user_social_limit_minutes ?? 120;
  const social = input.social_scroll_minutes_today;
  let score = 70;
  const positives: string[] = [];
  const warnings: string[] = [];

  if (social !== null && social <= 90) {
    score += 10;
    positives.push("social scroll <= 90 min");
  }

  if (social !== null && social <= socialLimit) {
    score += 10;
    positives.push("trzymasz dzienny limit social");
  }

  if (!input.night_scroll) {
    score += 10;
    positives.push("brak nocnego scrolla");
  }

  if (!input.morning_scroll) {
    score += 10;
    positives.push("brak porannego scrolla");
  }

  if (input.replacement_actions_today > 0) {
    score += 10;
    positives.push("scroll zamieniony na action");
  }

  if (input.recovered_minutes_today > 0) {
    score += 5;
    positives.push(`${input.recovered_minutes_today} min odzyskane dzisiaj`);
  }

  if (input.social_scroll_trend_down) {
    score += 5;
    positives.push("social scroll spada vs poprzedni tydzien");
  }

  if (social !== null && social > 180) {
    score -= 15;
    warnings.push("social scroll > 3h");
  }

  if (input.night_scroll) {
    score -= 15;
    warnings.push("nocny scroll psuje sen i regeneracje");
  }

  if (input.morning_scroll) {
    score -= 10;
    warnings.push("poranny scroll latwo kradnie start dnia");
  }

  if ((input.urge_rating ?? 0) >= 4 && input.replacement_actions_today === 0) {
    score -= 10;
    warnings.push("wysoki urge bez replacement action");
  }

  if (input.social_scroll_rising_three_days) {
    score -= 10;
    warnings.push("social scroll rosnie 3 dni z rzedu");
  }

  if (social !== null && social > 240) {
    score -= 10;
    warnings.push("social scroll > 4h");
  }

  const finalScore = clampScore(score);
  let label: DigitalLockInLabel = "danger";
  let message = "Duzo scrolla + nocny scroll. Priorytet: telefon poza lozkiem.";
  let nextAction = "Zrob dzisiaj 1 replacement przed social.";

  if (finalScore >= 85) {
    label = "locked_in";
    message = "Dobrze kontrolujesz scroll. Trzymaj no-night-scroll.";
    nextAction = "Utrzymaj limit i zrob jedna action zanim wejdziesz w social.";
  } else if (finalScore >= 65) {
    label = "okay";
    message = "Jest okej, ale pilnuj wieczora.";
    nextAction = "Zaplanuj no-night-scroll i jeden szybki replacement.";
  } else if (finalScore >= 40) {
    label = "scrolling_too_much";
    message = "Scroll zabiera duzo czasu. Wybierz 1 replacement dzis.";
    nextAction = "Zamien 10 min scrolla na posilek, money action albo reset.";
  }

  return {
    score: finalScore,
    label,
    message,
    positives,
    warnings,
    next_action: nextAction,
  };
}
