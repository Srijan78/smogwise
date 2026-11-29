import test from "node:test";
import assert from "node:assert/strict";
import { explain } from "../src/explanation.ts";

const input = { question: "school", aqi: 180, pm: 90 };
function request(body) {
	return new Request("https://example.org/api/explain", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}
const allowed = { limit: async () => ({ success: true }) };

test("invalid and oversized input stop before inference", async () => {
	for (const [body, status] of [
		[{ ...input, aqi: null }, 400],
		[{ ...input, question: "other" }, 400],
		["x".repeat(600), 413],
	]) {
		assert.equal((await explain(request(body), {})).status, status);
	}
});

test("a rate-limited request skips inference", async () => {
	const env = { AI_LIMIT: { limit: async () => ({ success: false }) } };
	assert.equal((await explain(request(input), env)).status, 429);
});

test("model outage produces a recoverable error", async () => {
	const env = {
		AI_LIMIT: allowed,
		AI: {
			run: async () => {
				throw new Error("quota");
			},
		},
	};
	assert.equal((await explain(request(input), env)).status, 503);
});

test("a grounded prompt returns the user-facing message", async () => {
	const env = {
		AI_LIMIT: allowed,
		AI: {
			run: async (_, { messages }) => {
				assert.match(messages[1].content, /180/);
				assert.match(messages[1].content, /school/);
				return {
					choices: [{ message: { content: "Consider an indoor game." } }],
				};
			},
		},
	};
	assert.deepEqual(await (await explain(request(input), env)).json(), {
		explanation: "Consider an indoor game.",
	});
});
