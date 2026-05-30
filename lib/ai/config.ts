export function getCoachAiConfig() {
  return {
    apiKey: process.env.OPENAI_API_KEY ?? "",
    model: process.env.OPENAI_MODEL_COACH || "gpt-5.4-mini",
  };
}
