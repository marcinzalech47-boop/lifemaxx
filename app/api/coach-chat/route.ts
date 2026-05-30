import { NextResponse } from "next/server";
import { getCoachAiConfig } from "@/lib/ai/config";
import { extractOutputText } from "@/lib/ai/extract-output-text";
import { coachChatJsonSchema } from "@/lib/ai/json-schemas";
import { buildCoachContext, type RawCoachContext } from "@/lib/coach/build-coach-context";
import { COACH_SYSTEM_PROMPT } from "@/lib/coach/coach-system-prompt";
import { detectCoachIntent } from "@/lib/coach/detect-coach-intent";
import { buildMockCoachResponse, type CoachResponse } from "@/lib/coach/mock-coach";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

type CoachChatRequest = RawCoachContext & {
  message?: string;
  chat_history?: ChatHistoryMessage[];
};

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}

function normalizeHistory(messages: ChatHistoryMessage[] | undefined) {
  return (messages ?? [])
    .slice(-8)
    .map(
      (message): ChatHistoryMessage => ({
        role: message.role === "assistant" ? "assistant" : "user",
      content: truncate(String(message.content ?? ""), 800),
      }),
    )
    .filter((message) => message.content.trim());
}

async function getSupabaseHistory() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const { data } = await supabase
      .from("chat_messages")
      .select("role,content,created_at")
      .order("created_at", { ascending: false })
      .limit(8);

    return {
      supabase,
      userId: user.id,
      history: normalizeHistory(
        (data ?? [])
          .reverse()
          .map((row) => ({
            role: row.role === "assistant" ? "assistant" : "user",
            content: row.content,
          })),
      ),
    };
  } catch {
    return null;
  }
}

async function saveSupabaseMessages(
  clientInfo: Awaited<ReturnType<typeof getSupabaseHistory>>,
  userMessage: string,
  assistantMessage: string,
) {
  if (!clientInfo) {
    return;
  }

  await clientInfo.supabase.from("chat_messages").insert([
    {
      user_id: clientInfo.userId,
      role: "user",
      content: userMessage,
    },
    {
      user_id: clientInfo.userId,
      role: "assistant",
      content: assistantMessage,
    },
  ]);
}

function usedContext(context: ReturnType<typeof buildCoachContext>) {
  return {
    today_total_kcal: context.today_total_kcal,
    kcal_left: context.kcal_left,
    next_timing_label: context.next_timing_block?.label ?? null,
    energy_focus: context.energy_context.recommended_macro_focus,
  };
}

function buildAiPrompt({
  context,
  currentMessage,
  history,
  intent,
}: {
  context: ReturnType<typeof buildCoachContext>;
  currentMessage: string;
  history: ChatHistoryMessage[];
  intent: string;
}) {
  return `APP_CONTEXT:
${JSON.stringify(context)}

CHAT_HISTORY_LAST_8:
${JSON.stringify(history)}

DETECTED_INTENT:
${intent}

USER_MESSAGE:
${currentMessage}

INSTRUCTIONS:
- Answer the exact user message.
- Use app context only when useful.
- Keep reply under 180 words.
- Give concrete food examples.
- Prefer foods from fridge.
- Include energy/well-being angle when relevant.
- Consider digestion comfort, sleep quality and workout performance.
- If context is missing, make a reasonable practical suggestion and say what to track next.
- Return strict JSON only.`;
}

export async function POST(request: Request) {
  const body = (await request.json()) as CoachChatRequest;
  const currentMessage = truncate(String(body.message ?? "").trim(), 800);
  const config = getCoachAiConfig();
  const intent = detectCoachIntent(currentMessage);
  const context = buildCoachContext(body, intent);
  const supabaseInfo = await getSupabaseHistory();
  const history = supabaseInfo?.history ?? normalizeHistory(body.chat_history);

  if (!currentMessage) {
    return NextResponse.json(
      buildMockCoachResponse({
        context,
        intent: "general",
        message: "Co zjeść teraz?",
        model: "mock",
      }),
    );
  }

  if (!config.apiKey) {
    const mock = buildMockCoachResponse({
      context,
      intent,
      message: currentMessage,
      model: "mock",
    });
    return NextResponse.json(mock);
  }

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        input: [
          {
            role: "system",
            content: COACH_SYSTEM_PROMPT,
          },
          {
            role: "user",
            content: buildAiPrompt({
              context,
              currentMessage,
              history,
              intent,
            }),
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "coach_chat_response",
            strict: true,
            schema: coachChatJsonSchema,
          },
        },
      }),
    });

    if (!response.ok) {
      const mock = buildMockCoachResponse({
        context,
        intent,
        message: currentMessage,
        model: "mock",
      });
      return NextResponse.json(mock);
    }

    const data = await response.json();
    const parsed = JSON.parse(extractOutputText(data)) as Pick<
      CoachResponse,
      "reply" | "suggested_actions" | "coach_intent"
    >;
    const output: CoachResponse = {
      mode: "ai",
      model: config.model,
      reply: parsed.reply,
      suggested_actions: parsed.suggested_actions,
      coach_intent: parsed.coach_intent,
      used_context: usedContext(context),
    };

    await saveSupabaseMessages(supabaseInfo, currentMessage, output.reply);

    return NextResponse.json(output);
  } catch {
    const mock = buildMockCoachResponse({
      context,
      intent,
      message: currentMessage,
      model: "mock",
    });
    return NextResponse.json(mock);
  }
}
