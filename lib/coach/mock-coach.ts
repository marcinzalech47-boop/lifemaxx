import type { CoachContext } from "@/lib/coach/build-coach-context";
import type { CoachIntent } from "@/lib/coach/detect-coach-intent";
import type { CoachReply, CoachSuggestedAction } from "@/lib/types/domain";

export type CoachResponse = Omit<CoachReply, "coach_intent" | "suggested_actions"> & {
  coach_intent: CoachIntent;
  suggested_actions: CoachSuggestedAction[];
};

function contextSummary(context: CoachContext) {
  return {
    today_total_kcal: context.today_total_kcal,
    kcal_left: context.kcal_left,
    next_timing_label: context.next_timing_block?.label ?? null,
    energy_focus: context.energy_context.recommended_macro_focus,
  };
}

function foodExamples(context: CoachContext) {
  const names = context.top_fridge_items.map((item) => item.name.toLowerCase());
  const pick = (candidates: string[], fallback: string) =>
    names.find((name) => candidates.some((candidate) => name.includes(candidate))) ??
    fallback;

  return {
    rice: pick(["ryż", "ryz", "rice"], "ryż"),
    chicken: pick(["kurczak", "chicken"], "kurczak"),
    banana: pick(["banan", "banana"], "banan"),
    tortilla: pick(["tortilla"], "tortilla"),
    eggs: pick(["jaj", "egg"], "jajka"),
    peanut: pick(["masło orzechowe", "maslo orzechowe", "peanut"], "masło orzechowe"),
    avocado: pick(["awokado", "avocado"], "awokado"),
    nuts: pick(["orzech", "nuts"], "orzechy"),
  };
}

function baseResponse(
  reply: string,
  context: CoachContext,
  intent: CoachIntent,
  model: string,
): CoachResponse {
  return {
    mode: "mock",
    model,
    reply,
    coach_intent: intent,
    used_context: contextSummary(context),
    suggested_actions: [
      {
        label: "Zaproponuj posiłek",
        type: "suggest_meal",
        payload: {},
      },
    ],
  };
}

export function buildMockCoachResponse({
  context,
  intent,
  message,
  model,
}: {
  context: CoachContext;
  intent: CoachIntent;
  message: string;
  model: string;
}): CoachResponse {
  const food = foodExamples(context);
  const kcal = `${context.today_total_kcal}/${context.target_calories}`;
  const left = context.kcal_left;
  const isLate =
    context.energy_context.current_time_block === "late_night" ||
    context.energy_context.sleep_soon ||
    /2|noc|spać|spac|sen/i.test(message);

  if (intent === "sleep" || intent === "sleep_quality") {
    return baseResponse(
      isLate && left >= 700
        ? `Jeśli zaraz idziesz spać, nie wciskaj na siłę ciężkiego posiłku. Masz ${kcal} kcal, zostało ${left}. Celuj w 400–800 kcal zależnie od głodu: ${food.banana} + ${food.peanut}, ${food.tortilla} z ${food.eggs}, albo ${food.avocado} + pieczywo. Jeśli pełny brzuch psuje Ci sen, zjedz 400–500 kcal i rozłóż więcej kalorii jutro.`
        : `Tak, jedzenie przed snem ma sens, jeśli pomaga dobić kalorie i nie psuje snu/trawienia. Wybierz 300–700 kcal: ${food.eggs} + pieczywo, ${food.banana} + ${food.peanut}, ${food.tortilla} albo ${food.avocado}. Unikaj ogromnego tłustego posiłku tuż przed snem, jeśli budzisz się ciężki.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "pre_workout") {
    return baseResponse(
      `Godzina przed siłownią: celuj w 300–600 kcal, głównie węgle + trochę białka, mniej tłuszczu i błonnika. Z lodówki: ${food.rice}/${food.banana} + ${food.chicken} albo mały wrap. Nie dawaj teraz dużo oliwy/orzechów, bo może siedzieć na żołądku i obniżyć energię na trening.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "post_workout") {
    return baseResponse(
      `Po treningu idź w większy posiłek: 700–1100 kcal, węgle + białko. Najprościej: ${food.rice} albo makaron + ${food.chicken}/${food.eggs}, a tłuszcz dodaj umiarkowanie. Masz jeszcze ${left} kcal do celu, więc to dobry moment na większe dobicie bez psucia treningu.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "school") {
    return baseResponse(
      `Do szkoły bierz przenośne kalorie 500–700 kcal: wrap z ${food.chicken}/${food.eggs}, kanapki z ${food.avocado}, ${food.nuts} + ${food.banana}. Cel: brak zjazdu energii i mniej nadrabiania wieczorem. Unikaj opcji, które łatwo się rozlewają albo brudzą.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "acne") {
    return baseResponse(
      `Pod trądzik nie ma pewników. Bardziej ryzykowne u części osób bywają duże ilości cukru, wysoki ładunek glikemiczny, mocno przetworzone jedzenie i mleko krowie. Jogurt/ser nie są automatycznie złe. Przy masie wybieraj raczej ${food.rice}, ${food.eggs}, mięso, oliwę, awokado, orzechy i obserwuj skórę 7–14 dni.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "energy") {
    return baseResponse(
      `Jeśli masz zjazd energii, nie idź w sam cukier. Zjedz stabilne 400–700 kcal: ${food.banana} + ${food.peanut}, wrap, albo ${food.rice} + ${food.eggs}/${food.chicken}. Masz ${kcal} kcal, zostało ${left}; połącz węgle z białkiem/tłuszczem, żeby energia była równiejsza i bez szybkiego spadku.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "digestion") {
    return baseResponse(
      `Jeśli czujesz ciężki brzuch, nie dokładaj teraz ogromnego tłustego posiłku. Zrób 300–600 kcal łatwiej strawne: mały wrap, ryż + trochę białka, banan + mała porcja masła orzechowego. Jeśli sen albo trening jest blisko, tnij tłuszcz i błonnik, a resztę kcal rozłóż później albo jutro.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "progress") {
    return baseResponse(
      `Patrz na trend, nie jeden pomiar. Ostatnia waga: ${
        context.latest_weight_kg ?? "brak"
      } kg, trend: ${context.weight_trend}. Jeśli masa stoi 7–14 dni, dodaj +200 kcal dziennie. Jeśli rośnie za szybko i czujesz ciężkość, zmniejsz nadwyżkę albo rozłóż kalorie wcześniej w dzień.`,
      context,
      intent,
      model,
    );
  }

  if (intent === "what_to_eat") {
    return baseResponse(
      isLate
        ? `Późno i zostało ${left} kcal, więc nie wciskaj wszystkiego na siłę. Najsensowniej 400–800 kcal: ${food.banana} + ${food.peanut}, ${food.tortilla} z ${food.eggs}, albo ${food.avocado} + pieczywo. Wybierz lżej, żeby nie zepsuć snu i trawienia.`
        : `Masz ${kcal} kcal, zostało ${left}. Teraz celuj w ${
            left > 1200 ? "700–1000" : "500–800"
          } kcal: ${food.rice} + ${food.chicken} albo ${food.tortilla} z ${food.eggs} i ${food.avocado}. To da kalorie, białko i stabilniejszą energię niż sam słodki snack.`,
      context,
      intent,
      model,
    );
  }

  return baseResponse(
    `Najpierw praktycznie: wybierz posiłek pod timing. Masz ${kcal} kcal, zostało ${left}. Jeśli trening/sen jest blisko, jedz lżej; jeśli masz czas, zrób większy posiłek 700–1000 kcal. Z lodówki najprościej: ${food.rice}/${food.tortilla} + ${food.chicken}/${food.eggs} + dodatek kalorii.`,
    context,
    intent,
    model,
  );
}
