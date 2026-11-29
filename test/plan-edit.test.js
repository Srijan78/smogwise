import test from "node:test";
import assert from "node:assert/strict";
import { planEdit } from "../src/plan-edit.ts";

async function interpret(
	decision,
	message = "We take the bus and the hall is closed",
) {
	const request = new Request("https://example.org/api/plan-edit", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ message }),
	});
	return planEdit(request, {
		AI_LIMIT: { limit: async () => ({ success: true }) },
		AI: { run: async () => ({ response: JSON.stringify(decision) }) },
	});
}

test("returns both validated corrections in one edit", async () => {
	const decision = {
		kind: "edit",
		changes: { transport: "bus", hall: "closed" },
	};
	assert.deepEqual(await (await interpret(decision)).json(), decision);
});

test("rejects the entire correction when one field is unsupported or invalid", async () => {
	for (const change of [
		{ air: "clean" },
		{ minutes: 0 },
		{ pickup: "24:30" },
		{ budget: -1 },
	]) {
		const response = await interpret({
			kind: "edit",
			changes: { transport: "bus", ...change },
		});
		assert.equal(response.status, 422);
	}
});

test("answers and clarification cannot carry edits back to the planner", async () => {
	for (const decision of [
		{ kind: "why", topic: "travel" },
		{ kind: "clarify", message: "What pickup time?" },
	]) {
		const response = await interpret({
			...decision,
			changes: { pickup: "05:00" },
		});
		assert.deepEqual(await response.json(), decision);
	}
});

test("rejects empty and excessively long messages", async () => {
	for (const message of ["   ", "a".repeat(301)]) {
		assert.equal((await interpret({}, message)).status, 400);
	}
});

test("malformed model output returns an actionable error without any changes", async () => {
	const request = new Request("https://example.org/api/plan-edit", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ message: "We take the bus." }),
	});
	const response = await planEdit(request, {
		AI_LIMIT: { limit: async () => ({ success: true }) },
		AI: { run: async () => ({ response: "{incomplete" }) },
	});
	assert.equal(response.status, 503);
	assert.match((await response.json()).error, /edit the plan manually/);
});
