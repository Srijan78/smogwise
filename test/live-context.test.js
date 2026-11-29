import test from "node:test";
import assert from "node:assert/strict";
import { createLiveContext, InvalidForecastHour } from "../src/live-context.ts";

function scenario() {
	const instant = Date.UTC(2026, 10, 29, 12);
	const state = {
		now: instant - 3600000,
		calls: 0,
		available: true,
		hourly: { time: [instant / 1000], us_aqi: [180] },
	};
	const load = createLiveContext(
		async (url) => {
			state.calls++;
			if (!state.available) return new Response(null, { status: 503 });
			return Response.json(
				url.hostname.startsWith("geocoding")
					? {
							name: "Delhi",
							timezone: "Asia/Kolkata",
							latitude: 28.6,
							longitude: 77.2,
						}
					: { hourly: state.hourly },
			);
		},
		() => state.now,
	);
	return {
		load,
		state,
		params: new URLSearchParams({ place: "1273294", instant }),
		instant,
	};
}

test("budget edits reuse the fresh city and hour, then refresh after 15 minutes", async () => {
	const { load, state, params } = scenario();
	assert.equal((await load(params)).usAqi, 180);
	params.set("budget", "45");
	state.hourly.us_aqi[0] = 75;
	assert.equal((await load(params)).usAqi, 180);
	assert.equal(state.calls, 2);
	state.now += 900000;
	assert.equal((await load(params)).usAqi, 75);
	assert.equal(state.calls, 4);
});

test("an elapsed selection is rejected even when a cached entry exists", async () => {
	const { load, state, params, instant } = scenario();
	state.now = instant - 100;
	await load(params);
	state.now = instant + 1;
	await assert.rejects(load(params), InvalidForecastHour);
	assert.equal(state.calls, 2);
});

test("provider failure after expiry is recoverable and never serves the expired reading", async () => {
	const { load, state, params } = scenario();
	await load(params);
	state.now += 900001;
	state.available = false;
	await assert.rejects(load(params), /Provider unavailable/);
	state.available = true;
	state.hourly.us_aqi[0] = 42;
	assert.equal((await load(params)).usAqi, 42);
});

test("missing hours or missing AQI keep the reading unknown", async () => {
	for (const hourly of [
		undefined,
		{},
		{ time: [] },
		{ time: [], us_aqi: [42] },
	]) {
		const { load, state, params } = scenario();
		state.hourly = hourly;
		assert.equal((await load(params)).usAqi, null);
	}
});
