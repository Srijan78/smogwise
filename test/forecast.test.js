import test from "node:test";
import assert from "node:assert/strict";
import { upcomingHours, localHour, category } from "../public/forecast.js";

test("Delhi and London display the same instant in their own local time", () => {
	const instant = Date.UTC(2026, 10, 28, 10);
	assert.match(localHour(instant, "Asia/Kolkata"), /15:30/);
	assert.match(localHour(instant, "Europe/London"), /10:00/);
});

test("upcoming hours exclude past and out-of-window slots and preserve missing values", () => {
	assert.deepEqual(
		upcomingHours(
			{ time: [0, 3600, 7200, 90000], us_aqi: [50, null, 0], pm2_5: [] },
			3600000,
		),
		[
			{ time: 3600000, aqi: null, pm: null },
			{ time: 7200000, aqi: 0, pm: null },
		],
	);
});

test("AQI labels switch at the category boundaries", () => {
	assert.deepEqual([50, 51, 101, 151, 201, 301].map(category), [
		"Good",
		"Moderate",
		"Unhealthy for sensitive groups",
		"Unhealthy",
		"Very unhealthy",
		"Hazardous",
	]);
});
