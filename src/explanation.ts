const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const MAX_BODY_BYTES = 512;

const questions = {
  meaning: "How should a family interpret this forecast when planning an outing?",
  school: "What could a school coordinator consider for an outdoor game?",
  particles: "What does PM2.5 mean and how does it relate to this forecast?",
} as const;

export interface ExplanationBindings {
  AI: {
    run(model: string, input: {
      messages: { role: string; content: string }[];
      max_tokens: number;
      chat_template_kwargs: { enable_thinking: boolean };
    }): Promise<{ response?: string; choices?: { message?: { content?: string } }[] }>;
  };
  AI_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function readInput(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > buffer.length) {
      await reader.cancel();
      throw new RangeError("Request too large");
    }
    buffer.set(value, length);
    length += value.length;
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
}

export async function explain(request: Request, env: ExplanationBindings): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
    return error("Send a JSON request.", 415);
  }
  let input;
  try {
    input = await readInput(request);
  } catch (cause) {
    return error("Invalid forecast request.", cause instanceof RangeError ? 413 : 400);
  }
  if (!input || typeof input.question !== "string" || !Object.hasOwn(questions, input.question) ||
      !Number.isInteger(input.aqi) || input.aqi < 0 || input.aqi > 1000 ||
      !(input.pm === null || (Number.isFinite(input.pm) && input.pm >= 0 && input.pm <= 10000))) {
    return error("Choose a valid forecast and question.", 400);
  }
  try {
    const { success } = await env.AI_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") ?? "local" });
    if (!success) return error("Please wait a minute before asking again.", 429);
    const question = questions[input.question as keyof typeof questions];
    const reply = await env.AI.run(MODEL, {
      messages: [
        { role: "system", content: "Explain the supplied regional air-quality forecast in two short sentences. Use US EPA AQI categories. Include one practical, proportionate planning consideration. Never invent readings, predict personal exposure, diagnose, or give treatment advice. Keep the distinction between a forecast and an observation." },
        { role: "user", content: `Forecast US AQI: ${input.aqi}. PM2.5 (µg/m³): ${input.pm ?? "unavailable"}. ${question}` },
      ],
      max_tokens: 256,
      chat_template_kwargs: { enable_thinking: false },
    });
    const explanation = (reply.choices?.[0]?.message?.content ?? reply.response)?.trim();
    if (!explanation) throw new Error("Empty model response");
    return Response.json({ explanation }, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    console.warn("Forecast explanation failed", cause instanceof Error ? cause.message : "Unknown inference error");
    return error("AI explanation is temporarily unavailable. Your selected forecast is still available.", 503);
  }
}
