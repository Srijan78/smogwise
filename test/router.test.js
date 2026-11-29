import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker from "../src/index.ts";
test("static and dynamic routes share restrictive response policies", async () => {
	const response = await worker.fetch(
		new Request("https://example.org/planner"),
		{},
	);
	const rules = await readFile(
		new URL("../public/_headers", import.meta.url),
		"utf8",
	);
	for (const line of rules.trim().split(/\r?\n/).slice(1)) {
		const [name, ...value] = line.trim().split(": ");
		assert.equal(response.headers.get(name), value.join(": "));
	}
	assert.match(
		response.headers.get("Content-Security-Policy"),
		/frame-ancestors 'none'/,
	);
});

test("a stalled model reaches the manual-edit fallback at the deadline", async (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	let started;
	const running = new Promise((resolve) => {
		started = resolve;
	});
	const response = worker.fetch(
		new Request("https://example.org/api/plan-edit", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ message: "Bus please" }),
		}),
		{
			AI_LIMIT: { limit: async () => ({ success: true }) },
			AI: {
				run: () => {
					started();
					return new Promise(() => {});
				},
			},
		},
	);
	await running;
	t.mock.timers.tick(20000);
	const result = await response;
	assert.equal(result.status, 503);
	assert.match(await result.text(), /edit the plan manually/);
});

test("router handles missing routes, methods and sample rendering", async () => {
	for (const [path, method, status] of [
		["/unknown", "GET", 404],
		["/planner", "POST", 405],
		["/planner", "GET", 200],
		["/api/status", "HEAD", 200],
	]) {
		const response = await worker.fetch(
			new Request("https://example.org" + path, { method }),
			{},
		);
		assert.equal(response.status, status);
		if (path === "/planner" && method === "GET")
			assert.match(await response.text(), /Delhi school day/);
		if (method === "HEAD") assert.equal(await response.text(), "");
	}
});

test("walkthrough names the real planner groups and homepage status link", async () => {
	const readme = await readFile(
		new URL("../README.md", import.meta.url),
		"utf8",
	);
	const home = await readFile(
		new URL("../public/index.html", import.meta.url),
		"utf8",
	);
	const plan = await (
		await worker.fetch(new Request("https://example.org/planner"), {})
	).text();
	for (const name of ["School", "Home"]) {
		assert.ok(readme.includes("**" + name + "**"));
		assert.ok(plan.includes("<summary>" + name + "</summary>"));
	}
	assert.ok(readme.includes("**Service status**"));
	assert.match(home, /Service status/);
});
