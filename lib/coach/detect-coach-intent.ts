export type CoachIntent =
  | "what_to_eat"
  | "sleep"
  | "pre_workout"
  | "post_workout"
  | "school"
  | "acne"
  | "progress"
  | "energy"
  | "digestion"
  | "sleep_quality"
  | "general";

function hasAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

export function detectCoachIntent(message: string): CoachIntent {
  const text = message.toLowerCase();

  if (
    hasAny(text, [
      "źle śpię",
      "zle spie",
      "budzę się",
      "budze sie",
      "zasypianie",
      "ciężko po jedzeniu",
      "ciezko po jedzeniu",
    ])
  ) {
    return "sleep_quality";
  }

  if (
    hasAny(text, [
      "brzuch",
      "ciężko",
      "ciezko",
      "pełny",
      "pelny",
      "mdli",
      "trawienie",
      "zapchany",
      "wzdęcie",
      "wzdecie",
    ])
  ) {
    return "digestion";
  }

  if (hasAny(text, ["po treningu", "po siłowni", "po silowni"])) {
    return "post_workout";
  }

  if (
    hasAny(text, [
      "siłownia",
      "siłownię",
      "silownia",
      "silownie",
      "trening",
      "przed treningiem",
      "zaraz ćwiczę",
      "zaraz cwicze",
    ])
  ) {
    return "pre_workout";
  }

  if (
    hasAny(text, [
      "energia",
      "zjazd",
      "zmęczony",
      "zmeczony",
      "senny",
      "brak siły",
      "brak sily",
      "peak energy",
      "skupienie",
      "koncentracja",
    ])
  ) {
    return "energy";
  }

  if (
    hasAny(text, [
      "sen",
      "snem",
      "przed snem",
      "spać",
      "spac",
      "noc",
      "późno",
      "pozno",
      "zaraz idę spać",
      "zaraz ide spac",
      "2 w nocy",
    ])
  ) {
    return "sleep";
  }

  if (
    hasAny(text, ["szkoła", "szkola", "w szkole", "przed szkołą", "do szkoły"])
  ) {
    return "school";
  }

  if (hasAny(text, ["trądzik", "tradzik", "cera", "pryszcze", "wypryski"])) {
    return "acne";
  }

  if (
    hasAny(text, [
      "waga",
      "masa",
      "tyję",
      "tyje",
      "nie tyję",
      "nie tyje",
      "progress",
    ])
  ) {
    return "progress";
  }

  if (
    hasAny(text, [
      "co zjeść",
      "co zjesc",
      "dobić kcal",
      "dobic kcal",
      "brakuje kcal",
      "zostało",
      "zostalo",
      "kcal",
    ])
  ) {
    return "what_to_eat";
  }

  return "general";
}
