import { NextResponse } from "next/server";
import { extractOutputText } from "@/lib/ai/extract-output-text";
import { mealSuggestionsJsonSchema } from "@/lib/ai/json-schemas";
import type { AcneRisk, MealContext, MealSuggestion } from "@/lib/types/domain";

export const runtime = "nodejs";

type FridgeItemInput = {
  name: string;
  quantity_text?: string | null;
  kcal_per_100g?: number | null;
  protein_per_100g?: number | null;
  carbs_per_100g?: number | null;
  fat_per_100g?: number | null;
  acne_risk?: AcneRisk | null;
  tags?: string[];
};

type SuggestMealsInput = {
  timing_block_id?: string;
  current_kcal_eaten_today: number;
  kcal_left_today: number;
  fridge_items: FridgeItemInput[];
  target_kcal: number;
  meal_type: MealContext;
  max_prep_minutes?: number;
};

type SuggestMealsOutput = {
  suggestions: MealSuggestion[];
};

function asNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asMealContext(value: unknown): MealContext {
  const allowed: MealContext[] = [
    "pre_workout",
    "post_workout",
    "breakfast",
    "school_snack",
    "lunch",
    "evening",
  ];

  return allowed.includes(value as MealContext) ? (value as MealContext) : "lunch";
}

function normalizeInput(value: unknown): SuggestMealsInput {
  const input = value as Partial<SuggestMealsInput>;

  return {
    timing_block_id:
      typeof input.timing_block_id === "string" ? input.timing_block_id : undefined,
    current_kcal_eaten_today: asNumber(input.current_kcal_eaten_today, 0),
    kcal_left_today: asNumber(input.kcal_left_today, 4000),
    fridge_items: Array.isArray(input.fridge_items) ? input.fridge_items : [],
    target_kcal: asNumber(input.target_kcal, 700),
    meal_type: asMealContext(input.meal_type),
    max_prep_minutes: Math.min(asNumber(input.max_prep_minutes, 15), 15),
  };
}

function selectIngredient(items: FridgeItemInput[], names: string[]) {
  const lowerNames = names.map((name) => name.toLowerCase());
  return items.find((item) =>
    lowerNames.some((name) => item.name.toLowerCase().includes(name)),
  );
}

function ingredientName(item: FridgeItemInput | undefined, fallback: string) {
  return item?.name ?? fallback;
}

function buildMockSuggestions(input: SuggestMealsInput): SuggestMealsOutput {
  const items = input.fridge_items;
  const rice = selectIngredient(items, ["ryz", "ryż", "rice"]);
  const pasta = selectIngredient(items, ["makaron", "pasta"]);
  const eggs = selectIngredient(items, ["jajka", "egg"]);
  const chicken = selectIngredient(items, ["kurczak", "chicken"]);
  const oliveOil = selectIngredient(items, ["oliwa", "olive"]);
  const tortilla = selectIngredient(items, ["tortilla"]);
  const avocado = selectIngredient(items, ["awokado", "avocado"]);
  const peanutButter = selectIngredient(items, ["maslo orzechowe", "masło orzechowe"]);
  const banana = selectIngredient(items, ["banan", "banana"]);
  const nuts = selectIngredient(items, ["orzechy", "nuts"]);

  const cap = (kcal: number) => Math.max(350, Math.min(kcal, input.target_kcal + 150));

  if (input.meal_type === "pre_workout") {
    return {
      suggestions: [
        {
          name: "Rice chicken pre-workout bowl",
          target_context: "pre_workout",
          calories_estimate: cap(620),
          protein_estimate_g: 36,
          carbs_estimate_g: 86,
          fat_estimate_g: 10,
          prep_minutes: 15,
          ingredients_used: [
            ingredientName(rice, "rice"),
            ingredientName(chicken, "chicken"),
          ],
          missing_optional_ingredients: ["soy sauce", "cucumber"],
          acne_risk: "low",
          why_good_for_goal: "Solid calories with protein while staying easy to digest.",
          timing_reason: "More carbs and protein, less fat and fiber before training.",
          instructions: ["Warm rice.", "Add cooked chicken.", "Season lightly."],
        },
        {
          name: "Banana peanut tortilla",
          target_context: "pre_workout",
          calories_estimate: cap(560),
          protein_estimate_g: 17,
          carbs_estimate_g: 72,
          fat_estimate_g: 22,
          prep_minutes: 5,
          ingredients_used: [
            ingredientName(tortilla, "tortilla"),
            ingredientName(banana, "banana"),
            ingredientName(peanutButter, "100% peanut butter"),
          ],
          missing_optional_ingredients: ["cinnamon"],
          acne_risk: "medium",
          why_good_for_goal: "Fast calories from easy ingredients.",
          timing_reason: "Good if eaten closer to 90 minutes before gym.",
          instructions: ["Spread peanut butter.", "Add banana.", "Roll tightly."],
        },
        {
          name: "Pasta and chicken quick plate",
          target_context: "pre_workout",
          calories_estimate: cap(650),
          protein_estimate_g: 38,
          carbs_estimate_g: 90,
          fat_estimate_g: 9,
          prep_minutes: 15,
          ingredients_used: [
            ingredientName(pasta, "pasta"),
            ingredientName(chicken, "chicken"),
          ],
          missing_optional_ingredients: ["tomato passata"],
          acne_risk: "low",
          why_good_for_goal: "High-carb meal that helps hit 4000 kcal.",
          timing_reason: "Pre-workout friendly because fat stays controlled.",
          instructions: ["Cook pasta.", "Mix with chicken.", "Keep sauce light."],
        },
      ],
    };
  }

  const portable = input.meal_type === "school_snack";
  const context = input.meal_type;

  return {
    suggestions: [
      {
        name: portable ? "Chicken avocado tortilla" : "Chicken rice olive bowl",
        target_context: context,
        calories_estimate: cap(input.meal_type === "post_workout" ? 920 : 760),
        protein_estimate_g: 42,
        carbs_estimate_g: 82,
        fat_estimate_g: 28,
        prep_minutes: 15,
        ingredients_used: [
          ingredientName(chicken, "chicken"),
          portable ? ingredientName(tortilla, "tortilla") : ingredientName(rice, "rice"),
          ingredientName(avocado, "avocado"),
        ],
        missing_optional_ingredients: ["hummus", "lettuce"],
        acne_risk: "low",
        why_good_for_goal: "Calorie dense, quality fats and enough protein.",
        timing_reason: portable
          ? "Portable and easy to eat at school."
          : "Good bigger meal for recovery or calorie catch-up.",
        instructions: portable
          ? ["Fill tortilla.", "Add avocado.", "Wrap for school."]
          : ["Warm rice.", "Add chicken and avocado.", "Finish with olive oil."],
      },
      {
        name: "Egg pasta plate",
        target_context: context,
        calories_estimate: cap(780),
        protein_estimate_g: 34,
        carbs_estimate_g: 92,
        fat_estimate_g: 26,
        prep_minutes: 15,
        ingredients_used: [
          ingredientName(eggs, "eggs"),
          ingredientName(pasta, "pasta"),
          ingredientName(oliveOil, "olive oil"),
        ],
        missing_optional_ingredients: ["spinach"],
        acne_risk: "low",
        why_good_for_goal: "Simple high-calorie meal with stable ingredients.",
        timing_reason: "Works best for lunch, evening or post-workout.",
        instructions: ["Cook pasta.", "Scramble eggs.", "Mix with olive oil."],
      },
      {
        name: "Nut banana calorie bowl",
        target_context: context,
        calories_estimate: cap(650),
        protein_estimate_g: 20,
        carbs_estimate_g: 58,
        fat_estimate_g: 38,
        prep_minutes: 5,
        ingredients_used: [
          ingredientName(banana, "banana"),
          ingredientName(nuts, "nuts"),
          ingredientName(peanutButter, "100% peanut butter"),
        ],
        missing_optional_ingredients: ["plain yogurt"],
        acne_risk: "medium",
        why_good_for_goal: "Very fast calorie top-up without much cooking.",
        timing_reason: "Best when you need an easy catch-up meal.",
        instructions: ["Slice banana.", "Add nuts.", "Add peanut butter and mix."],
      },
    ],
  };
}

function buildPrompt(input: SuggestMealsInput) {
  return `Create exactly 3 meal suggestions for MassCoach.

Context:
- Daily target: 4000 kcal
- Current kcal eaten today: ${input.current_kcal_eaten_today}
- Kcal left today: ${input.kcal_left_today}
- Target kcal for this meal: ${input.target_kcal}
- Meal type: ${input.meal_type}
- Max prep minutes: ${input.max_prep_minutes ?? 15}
- Fridge items: ${JSON.stringify(input.fridge_items)}

Rules:
- Return only strict JSON matching the schema.
- Meals must be calorie-dense, healthy, easy to eat and quick.
- Use fridge ingredients first.
- Generate 3 suggestions.
- Keep prep within 15 minutes unless products are not realistic.
- Avoid high sugar and heavily processed foods.
- Cow milk is potentially risky for acne.
- Yogurt and cheese are not automatically banned.
- Prefer low or medium glycemic-load meals.
- For pre_workout prefer more carbs and protein, less fat/fiber.
- For post_workout prefer a bigger meal with carbs and protein.
- For school_snack prefer portable food.
- This is practical nutrition guidance, not medical advice.`;
}

export async function POST(request: Request) {
  const input = normalizeInput(await request.json());
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return NextResponse.json(buildMockSuggestions(input));
  }

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
        input: [
          {
            role: "system",
            content:
              "You are MassCoach, a concise private nutrition assistant. Output strict JSON only.",
          },
          {
            role: "user",
            content: buildPrompt(input),
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "meal_suggestions",
            strict: true,
            schema: mealSuggestionsJsonSchema,
          },
        },
      }),
    });

    if (!response.ok) {
      return NextResponse.json(buildMockSuggestions(input));
    }

    const data = await response.json();
    const outputText = extractOutputText(data);
    const parsed = JSON.parse(outputText) as SuggestMealsOutput;

    return NextResponse.json(parsed);
  } catch {
    return NextResponse.json(buildMockSuggestions(input));
  }
}
