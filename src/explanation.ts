import { error, handleAI, type ExplanationBindings } from "./ai.ts";

const questions = {
	meaning:
		"How should a family interpret this forecast when planning an outing?",
	school: "What could a school coordinator consider for an outdoor game?",
	particles: "What does PM2.5 mean and how does it relate to this forecast?",
} as const;

export function explain(request: Request, env: ExplanationBindings) {
	return handleAI(request, env, async (input, infer) => {
		if (
			!input ||
			typeof input.question !== "string" ||
			!Object.hasOwn(questions, input.question) ||
			typeof input.aqi !== "number" ||
			!Number.isInteger(input.aqi) ||
			input.aqi < 0 ||
			input.aqi > 1000 ||
			!(
				input.pm === null ||
				(typeof input.pm === "number" &&
					Number.isFinite(input.pm) &&
					input.pm >= 0 &&
					input.pm <= 10000)
			)
		) {
			return error("Choose a valid forecast and question.", 400);
		}
		const question = questions[input.question as keyof typeof questions];
		const explanation = await infer(
			"Explain the supplied regional air-quality forecast in two short sentences. Use US EPA AQI categories. Include one practical, proportionate planning consideration. Never invent readings, predict personal exposure, diagnose, or give treatment advice. Keep the distinction between a forecast and an observation.",
			`Forecast US AQI: ${input.aqi}. PM2.5 (µg/m³): ${input.pm ?? "unavailable"}. ${question}`,
		);
		return Response.json(
			{ explanation },
			{ headers: { "Cache-Control": "no-store" } },
		);
	});
}
