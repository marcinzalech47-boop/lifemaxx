const acneRiskEnum = ["low", "medium", "high"];
const mealContextEnum = [
  "pre_workout",
  "post_workout",
  "breakfast",
  "school_snack",
  "lunch",
  "evening",
];

export const mealSuggestionsJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["suggestions"],
  properties: {
    suggestions: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "target_context",
          "calories_estimate",
          "protein_estimate_g",
          "carbs_estimate_g",
          "fat_estimate_g",
          "prep_minutes",
          "ingredients_used",
          "missing_optional_ingredients",
          "acne_risk",
          "why_good_for_goal",
          "timing_reason",
          "instructions",
        ],
        properties: {
          name: { type: "string" },
          target_context: { type: "string", enum: mealContextEnum },
          calories_estimate: { type: "number" },
          protein_estimate_g: { type: "number" },
          carbs_estimate_g: { type: "number" },
          fat_estimate_g: { type: "number" },
          prep_minutes: { type: "number" },
          ingredients_used: {
            type: "array",
            items: { type: "string" },
          },
          missing_optional_ingredients: {
            type: "array",
            items: { type: "string" },
          },
          acne_risk: { type: "string", enum: acneRiskEnum },
          why_good_for_goal: { type: "string" },
          timing_reason: { type: "string" },
          instructions: {
            type: "array",
            items: { type: "string" },
          },
        },
      },
    },
  },
} as const;

export const mealPhotoAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "detected_foods",
    "total_kcal_min",
    "total_kcal_max",
    "most_likely_kcal",
    "protein_estimate_g",
    "carbs_estimate_g",
    "fat_estimate_g",
    "confidence",
    "notes",
    "acne_risk",
  ],
  properties: {
    detected_foods: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "estimated_amount", "kcal_min", "kcal_max"],
        properties: {
          name: { type: "string" },
          estimated_amount: { type: "string" },
          kcal_min: { type: "number" },
          kcal_max: { type: "number" },
        },
      },
    },
    total_kcal_min: { type: "number" },
    total_kcal_max: { type: "number" },
    most_likely_kcal: { type: "number" },
    protein_estimate_g: { type: "number" },
    carbs_estimate_g: { type: "number" },
    fat_estimate_g: { type: "number" },
    confidence: { type: "string", enum: acneRiskEnum },
    notes: { type: "string" },
    acne_risk: { type: "string", enum: acneRiskEnum },
  },
} as const;

export const coachChatJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "suggested_actions", "coach_intent"],
  properties: {
    reply: { type: "string" },
    suggested_actions: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "type", "payload"],
        properties: {
          label: { type: "string" },
          type: {
            type: "string",
            enum: ["suggest_meal", "add_meal", "update_schedule", "none"],
          },
          payload: {
            type: "object",
            additionalProperties: false,
          },
        },
      },
    },
    coach_intent: {
      type: "string",
      enum: [
        "what_to_eat",
        "sleep",
        "pre_workout",
        "post_workout",
        "school",
        "acne",
        "progress",
        "energy",
        "digestion",
        "sleep_quality",
        "general",
      ],
    },
  },
} as const;
