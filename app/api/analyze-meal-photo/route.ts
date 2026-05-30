import { NextResponse } from "next/server";
import { extractOutputText } from "@/lib/ai/extract-output-text";
import { mealPhotoAnalysisJsonSchema } from "@/lib/ai/json-schemas";
import type { MealPhotoAnalysis } from "@/lib/types/domain";

export const runtime = "nodejs";

type AnalyzeMealPhotoInput = {
  image_url?: string;
  image_data_url?: string;
};

function buildMockAnalysis(): MealPhotoAnalysis {
  return {
    detected_foods: [
      {
        name: "Meal from photo",
        estimated_amount: "1 plate, adjust manually",
        kcal_min: 550,
        kcal_max: 850,
      },
    ],
    total_kcal_min: 550,
    total_kcal_max: 850,
    most_likely_kcal: 700,
    protein_estimate_g: 30,
    carbs_estimate_g: 85,
    fat_estimate_g: 22,
    confidence: "low",
    notes: "Mock estimate because OPENAI_API_KEY is missing or the image API failed. Correct the portion before saving.",
    acne_risk: "medium",
  };
}

export async function POST(request: Request) {
  const input = (await request.json()) as AnalyzeMealPhotoInput;
  const imageUrl = input.image_url || input.image_data_url;
  const apiKey = process.env.OPENAI_API_KEY;

  if (!imageUrl || !apiKey) {
    return NextResponse.json(buildMockAnalysis());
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
              "You are MassCoach. Estimate meal nutrition from a photo. Output strict JSON only. Never present estimates as certain.",
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text:
                  "Analyze this meal photo for a mass-gain app. Return kcal as a min/max range plus most likely kcal. Follow acne-aware rules: limit high sugar and heavily processed food, treat cow milk as potentially risky, yogurt and cheese are not automatically banned. This is practical guidance, not medical advice.",
              },
              {
                type: "input_image",
                image_url: imageUrl,
                detail: "low",
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "meal_photo_analysis",
            strict: true,
            schema: mealPhotoAnalysisJsonSchema,
          },
        },
      }),
    });

    if (!response.ok) {
      return NextResponse.json(buildMockAnalysis());
    }

    const data = await response.json();
    const outputText = extractOutputText(data);
    const parsed = JSON.parse(outputText) as MealPhotoAnalysis;

    return NextResponse.json(parsed);
  } catch {
    return NextResponse.json(buildMockAnalysis());
  }
}
