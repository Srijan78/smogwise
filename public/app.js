import { upcomingHours, localHour, category } from "./forecast.js";

const form = document.querySelector("form");
const city = document.querySelector("#city");
const hour = document.querySelector("#hour");
const result = document.querySelector("#result");
const livePlan = document.querySelector("#live-plan");
let places = [];
let forecast = [];
let checked;
let expiryTimer;
let active;
const followUp = document.querySelector("#follow-up");
const question = document.querySelector("#question");
const explain = document.querySelector("#explain");
const answer = document.querySelector("#answer");
let pendingExplanation;

function clearExplanation() {
	pendingExplanation?.abort();
	answer.textContent = "";
	explain.disabled = false;
}

question.addEventListener("change", clearExplanation);
explain.addEventListener("click", async () => {
	const row = forecast[hour.selectedIndex];
	if (!row || row.aqi === null) return;
	clearExplanation();
	pendingExplanation = new AbortController();
	const { signal } = pendingExplanation;
	explain.disabled = true;
	answer.textContent = "Preparing your explanation…";
	try {
		const reply = await fetch("/api/explain", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				question: question.value,
				aqi: row.aqi,
				pm: row.pm,
			}),
			signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
		});
		const data = await reply.json();
		if (!signal.aborted)
			answer.textContent = reply.ok ? data.explanation : data.error;
	} catch {
		if (!signal.aborted)
			answer.textContent =
				"AI explanation unavailable. You can still use the forecast above.";
	} finally {
		if (!signal.aborted) explain.disabled = false;
	}
});

function reset() {
	clearTimeout(expiryTimer);
	clearExplanation();
	followUp.hidden = true;
	livePlan.hidden = true;
	active?.abort();
	active = new AbortController();
	hour.replaceChildren();
	hour.disabled = true;
	forecast = [];
	return active.signal;
}

async function load(base, params, signal) {
	const url = new URL(base);
	url.search = new URLSearchParams(params);
	const reply = await fetch(url, {
		signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
	});
	if (!reply.ok) throw new Error("Provider unavailable");
	return reply.json();
}

function expireForecast() {
	reset();
	result.textContent =
		"This forecast selection has expired. Search again for upcoming hours.";
}

function display() {
	clearExplanation();
	const row = forecast[hour.selectedIndex];
	if (!row) return;
	clearTimeout(expiryTimer);
	const remaining = Math.min(row.time, checked + 15 * 60000) - Date.now();
	if (remaining <= 0) {
		expireForecast();
		return;
	}
	expiryTimer = setTimeout(expireForecast, remaining);
	followUp.hidden = row.aqi === null;
	const place = places[city.selectedIndex];
	livePlan.href =
		"/planner?" + new URLSearchParams({ place: place.id, instant: row.time });
	livePlan.hidden = false;
	const index =
		row.aqi === null
			? "US AQI unavailable"
			: "US AQI " + row.aqi + " · " + category(row.aqi);
	const particles =
		row.pm === null ? "PM2.5 unavailable" : "PM2.5 " + row.pm + " µg/m³";
	result.textContent =
		place.name +
		" · " +
		localHour(row.time, place.timezone) +
		" — " +
		index +
		". " +
		particles +
		". Last checked " +
		localHour(checked, place.timezone) +
		".";
}

async function selectCity() {
	const signal = reset();
	const place = places[city.selectedIndex];
	result.textContent = "Loading forecast…";
	try {
		const data = await load(
			"https://air-quality-api.open-meteo.com/v1/air-quality",
			{
				latitude: place.latitude,
				longitude: place.longitude,
				hourly: "us_aqi,pm2_5",
				timeformat: "unixtime",
				forecast_days: "3",
			},
			signal,
		);
		if (signal.aborted) return;
		checked = Date.now();
		forecast = upcomingHours(data.hourly, checked);
		if (!forecast.length) throw new Error("Missing forecast hours");
		hour.replaceChildren(
			...forecast.map(
				(row) =>
					new Option(localHour(row.time, place.timezone), String(row.time)),
			),
		);
		hour.disabled = false;
		display();
	} catch {
		if (!signal.aborted)
			result.textContent = "Forecast unavailable. Search again to retry.";
	}
}

form.addEventListener("submit", async (event) => {
	event.preventDefault();
	const signal = reset();
	city.replaceChildren();
	city.disabled = true;
	result.textContent = "Searching cities…";
	try {
		const data = await load(
			"https://geocoding-api.open-meteo.com/v1/search",
			{
				name: form.elements.query.value.trim(),
				count: "8",
				language: "en",
			},
			signal,
		);
		if (signal.aborted) return;
		places = (data.results ?? []).filter((place) => place.timezone);
		if (!places.length) {
			result.textContent = "No matching city. Try a nearby town.";
			return;
		}
		city.replaceChildren(
			...places.map(
				(place) =>
					new Option(
						[place.name, place.admin1, place.country]
							.filter(Boolean)
							.join(", "),
					),
			),
		);
		city.disabled = false;
		await selectCity();
	} catch {
		if (!signal.aborted)
			result.textContent = "City search unavailable. Please try again.";
	}
});
city.addEventListener("change", selectCity);
hour.addEventListener("change", display);
