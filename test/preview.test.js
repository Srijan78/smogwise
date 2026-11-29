import test from "node:test";
import assert from "node:assert/strict";
import { preview } from "../src/preview.ts";

const london = {
	city: "London",
	zone: "Europe/London",
	label: "Noon",
	localTime: "12:00",
	place: "2643743",
	instant: 0,
	usAqi: 240,
};
test("live plans wait for household facts and later slot information", async () => {
	const html = await preview(new URLSearchParams("hall=closed"), london).text();
	assert.match(html, /Does your household burn candles\? Set this/);
	assert.match(html, /How will you travel/);
	assert.match(html, /Is a later slot available/);
	assert.doesNotMatch(
		html,
		/Switch on the outdoor-venting hood|no later slot today|value="15:00"/,
	);
});

test("why explains the rejected car alternative for bus travel", async () => {
	const html = await preview(new URLSearchParams("transport=bus")).text();
	assert.match(html, /data-why="A car-distance saving would assume/);
});

test("settings and their submit precede the recommendations and chat", async () => {
	const html = await preview(new URLSearchParams()).text();
	const positions = [
		'id="settings-title"',
		"Update plan",
		'id="plan"',
		'id="plan-chat"',
	].map((text) => html.indexOf(text));
	assert.ok(positions.every((p, i) => p >= 0 && (!i || p > positions[i - 1])));
});
