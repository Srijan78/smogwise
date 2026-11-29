import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const script = await readFile(
	new URL("../public/plan-edit.js", import.meta.url),
	"utf8",
);

// Drive the actual form handlers with deferred responses in a controlled order.
function setup() {
	const handlers = {};
	const fields = {
		reportValidity: () => true,
		addEventListener: (_, fn) => {
			handlers.manual = fn;
		},
	};
	const message = { value: "We take the bus", addEventListener() {} };
	const chat = {
		elements: { message },
		addEventListener: (_, fn) => {
			handlers.submit = fn;
		},
	};
	const status = {};
	const nodes = {
		"#day-fields": fields,
		"#plan-chat": chat,
		"#chat-status": status,
	};
	const pending = [];
	const destinations = [];
	runInNewContext(script, {
		document: { querySelector: (id) => nodes[id] },
		URLSearchParams,
		AbortSignal,
		AbortController,
		FormData: class extends URLSearchParams {
			constructor() {
				super({ pickup: "15:00" });
			}
		},
		location: { assign: (url) => destinations.push(url) },
		fetch: () => new Promise((resolve) => pending.push(resolve)),
	});
	return {
		submit: () => handlers.submit({ preventDefault() {} }),
		manual: handlers.manual,
		pending,
		destinations,
		status,
		message,
	};
}

test("a delayed first correction cannot overwrite a newer correction", async () => {
	const ui = setup();
	const first = ui.submit();
	ui.message.value = "The hall is closed";
	const second = ui.submit();
	ui.pending[1](Response.json({ kind: "edit", changes: { hall: "closed" } }));
	await second;
	ui.pending[0](Response.json({ kind: "edit", changes: { transport: "bus" } }));
	await first;
	assert.deepEqual(ui.destinations, [
		"/planner?pickup=15%3A00&hall=closed#plan",
	]);
});

test("manual edits invalidate pending chat and a quota error leaves the form available", async () => {
	const ui = setup();
	const first = ui.submit();
	ui.manual();
	ui.pending[0](Response.json({ kind: "edit", changes: { transport: "bus" } }));
	await first;
	const retry = ui.submit();
	ui.pending[1](
		Response.json(
			{ error: "Please wait a minute before asking again." },
			{ status: 429 },
		),
	);
	await retry;
	assert.match(ui.status.textContent, /wait a minute/);
	assert.deepEqual(ui.destinations, []);
	ui.manual();
	assert.equal(ui.status.textContent, "");
});
