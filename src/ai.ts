const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const MAX_BODY_BYTES = 512;

export interface ExplanationBindings {
	AI: {
		run(
			model: string,
			input: {
				messages: { role: string; content: string }[];
				max_tokens: number;
				chat_template_kwargs: { enable_thinking: boolean };
			},
		): Promise<{
			response?: string;
			choices?: { message?: { content?: string } }[];
		}>;
	};
	AI_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export function error(message: string, status: number) {
	return Response.json(
		{ error: message },
		{ status, headers: { "Cache-Control": "no-store" } },
	);
}

async function readInput(request: Request, maxBytes: number) {
	const reader = request.body?.getReader();
	if (!reader) return null;
	const buffer = new Uint8Array(maxBytes);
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

type Infer = (system: string, user: string) => Promise<string>;
class RateLimited extends Error {}

export async function handleAI(
	request: Request,
	env: ExplanationBindings,
	respond: (input: Record<string, unknown>, infer: Infer) => Promise<Response>,
	maxBytes = MAX_BODY_BYTES,
): Promise<Response> {
	if (request.method !== "POST")
		return new Response(null, { status: 405, headers: { Allow: "POST" } });
	if (
		request.headers.get("Content-Type")?.split(";")[0] !== "application/json"
	) {
		return error("Send a JSON request.", 415);
	}
	let input: Record<string, unknown>;
	try {
		const parsed: unknown = await readInput(request, maxBytes);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
			return error("Expected a JSON object.", 400);
		input = parsed as Record<string, unknown>;
	} catch (cause) {
		return error(
			"Invalid JSON request.",
			cause instanceof RangeError ? 413 : 400,
		);
	}
	try {
		return await respond(input, async (system, user) => {
			const { success } = await env.AI_LIMIT.limit({
				key: request.headers.get("CF-Connecting-IP") ?? "local",
			});
			if (!success) throw new RateLimited();
			return generate(env, system, user);
		});
	} catch (cause) {
		if (cause instanceof RateLimited)
			return error("Please wait a minute before asking again.", 429);
		console.warn(
			"AI request failed",
			cause instanceof Error ? cause.name : "Unknown error",
		);
		return error(
			"AI is temporarily unavailable. You can still edit the plan manually.",
			503,
		);
	}
}

async function generate(
	env: ExplanationBindings,
	system: string,
	user: string,
) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("AI deadline exceeded")), 20000);
	});
	const reply = await Promise.race([
		deadline,
		env.AI.run(MODEL, {
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
			max_tokens: 256,
			chat_template_kwargs: { enable_thinking: false },
		}),
	]).finally(() => clearTimeout(timer));
	const text = (reply.choices?.[0]?.message?.content ?? reply.response)?.trim();
	if (!text) throw new Error("Empty model response");
	return text;
}
