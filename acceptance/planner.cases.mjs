import assert from "node:assert/strict";
import test from "node:test";
import sample from "../fixtures/delhi-school-day.json" with { type: "json" };
import { planDay, ruleExplanations } from "../src/planner.ts";

// Both fixtures describe the same city and activity hour. Only the AQI changes.
function plan(changes = {}, forecast = sample.forecasts.good) {
	return planDay({ ...structuredClone(sample.profile), ...changes }, forecast);
}

test("a very unhealthy forecast moves the game indoors and preserves the pickup and route", () => {
	const good = plan();
	const polluted = plan({}, sample.forecasts.veryUnhealthy);
	assert.equal(good.school.action, "play-outdoors");
	assert.equal(polluted.school.action, "play-indoors");
	assert.equal(good.school.outdoorMinutes, 30);
	assert.equal(polluted.school.outdoorMinutes, 0);
	assert.match(polluted.school.reason, /forecast|AQI|pollution/i);
	assert.equal(polluted.pickupTime, "15:00");
	assert.deepEqual(polluted.travel, good.travel);
	assert.deepEqual(polluted.indoor, good.indoor);
});

test("distance impact compares both routes and disappears if either input is missing", () => {
	const baseline = plan();
	assert.equal(baseline.travel.kmSaved, 3);
	assert.equal(baseline.travel.action, "combine-trips");
	const longer = plan({ combinedKm: 12 });
	assert.equal(longer.travel.kmSaved, -2);
	assert.doesNotMatch(
		longer.travel.reason,
		/saves? distance|less driving|shorter route/i,
	);
	for (const field of ["combinedKm", "separateKm"]) {
		assert.equal(plan({ [field]: null }).travel.kmSaved, null);
	}
	assert.deepEqual(longer.school, baseline.school);
});

test("a parsed bus correction and a bus profile yield the same plan", () => {
	const original = plan();
	// The chat adapter supplies a validated field change. Its language parsing is tested separately when built.
	const correction = { transport: "bus" };
	const revised = plan(correction);
	const formProfile = {
		...structuredClone(sample.profile),
		transport: "bus",
		separateKm: null,
		combinedKm: null,
	};
	const fromForm = planDay(formProfile, sample.forecasts.good);
	assert.deepEqual(revised, fromForm);
	assert.equal(revised.travel.kmSaved, null);
	assert.notEqual(revised.travel.action, "combine-trips");
	assert.equal(revised.extraBudget, 0);
	assert.equal(revised.pickupTime, "15:00");
	assert.deepEqual(revised.indoor, original.indoor);
	assert.deepEqual(revised.school, original.school);
});

test("removing the hood selects an available no-cost action for candle smoke", () => {
	const original = plan();
	const revised = plan({ outdoorVentingHood: false });
	assert.equal(original.indoor.action, "use-venting-hood");
	assert.equal(revised.indoor.action, "skip-candles");
	assert.match(revised.indoor.reason, /smoke|particle/i);
	assert.equal(revised.indoor.extraCost, 0);
	assert.deepEqual(revised.travel, original.travel);
	assert.deepEqual(revised.school, original.school);
});

test("closing the only hall during heavy smog postpones the game", () => {
	const open = plan({}, sample.forecasts.veryUnhealthy);
	const closed = plan({ hallAvailable: false }, sample.forecasts.veryUnhealthy);
	assert.equal(open.school.action, "play-indoors");
	assert.equal(closed.school.action, "postpone");
	assert.equal(closed.school.outdoorMinutes, 0);
	assert.match(closed.school.reason, /indoor|hall|room/i);
	assert.match(closed.school.reason, /later|slot|time|reschedul/i);
	assert.equal(closed.pickupTime, "15:00");
	assert.deepEqual(closed.travel, open.travel);
});

test("bus errands honor fit and hood maintenance honors the spending cap", () => {
	assert.equal(
		plan({ transport: "bus", errandsFitPickup: false }).travel.action,
		"keep-pickup",
	);
	assert.equal(plan({ extraBudget: 0 }).indoor.action, "use-venting-hood");
	assert.equal(plan({ extraBudget: 1000 }).indoor.action, "maintain-hood");
});

test("source follow-up links to an editable habit and offers free cooking advice", () => {
	assert.match(
		plan({ outdoorVentingHood: false, burnsCandles: false }).indoor.reason,
		/candle setting in Home.*lower the heat/,
	);
});

for (const [hood, candles, action, question] of [
	[true, true, "use-venting-hood", null],
	[true, false, "use-venting-hood", null],
	[true, null, "use-venting-hood", null],
	[false, true, "skip-candles", null],
	[false, false, "check-sources", null],
	[false, null, "ask-source", "Does your household burn candles?"],
	[null, true, "skip-candles", null],
	[null, false, "ask-hood", "Is an outdoor-venting kitchen hood available?"],
	[null, null, "ask-source", "Does your household burn candles?"],
]) {
	test(`indoor hood=${hood} candles=${candles}`, () => {
		const result = plan({
			outdoorVentingHood: hood,
			burnsCandles: candles,
		}).indoor;
		assert.deepEqual(
			[result.action, result.reason.match(/[^.?!]*\?/)?.[0] ?? null],
			[action, question],
		);
	});
}

test("every typed rule has a distinct explanation of its planning constraint", () => {
	const entries = Object.entries(ruleExplanations);
	assert.equal(new Set(entries.map(([, why]) => why)).size, entries.length);
	for (const [id, why] of entries) {
		assert.ok(why.length > 25, id);
		assert.doesNotMatch(
			why,
			/more specific recommendation needs the missing information/,
		);
	}
	for (const decision of [
		plan().school,
		plan({ transport: "bus" }).travel,
		plan().indoor,
	])
		assert.equal(decision.explanation, ruleExplanations[decision.action]);
});

test("route explanations use the measured distances and handle missing inputs", () => {
	for (const [combinedKm, saved, why] of [
		[7, 3, /10 km to 7 km, saving 3 km/],
		[12, -2, /10 km.*12 km and add 2 km/],
		[10, 0, /Both routes cover 10 km/],
		[null, null, /requires lengths for both/],
	]) {
		const travel = plan({ separateKm: 10, combinedKm }).travel;
		assert.equal(travel.kmSaved, saved);
		assert.match(travel.explanation, why);
	}
});
