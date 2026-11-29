import sample from "../fixtures/delhi-school-day.json" with { type: "json" };
import { planDay } from "./planner.ts";

function distance(
	params: URLSearchParams,
	name: string,
	fallback: number | null,
) {
	const raw = params.get(name);
	if (raw === null) return fallback;
	const value = Number(raw);
	return raw.trim() && Number.isFinite(value) && value >= 0 && value <= 1000
		? value
		: null;
}

type LiveContext = Awaited<
	ReturnType<typeof import("./live-context").liveContext>
>;

function escapeText(text: string) {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

export function preview(params: URLSearchParams, live?: LiveContext) {
	const poor = params.get("air") !== "good";
	const defaults = live ? null : sample.profile;
	function choice(key: string, yes: string, no: string, fallback?: boolean) {
		const raw = params.get(key);
		if (raw === null) return fallback ?? null;
		return raw === yes ? true : raw === no ? false : null;
	}
	const bus = choice(
		"transport",
		"bus",
		"car",
		defaults ? defaults.transport === "bus" : undefined,
	);
	const hall = choice("hall", "open", "closed", defaults?.hallAvailable);
	const hood = choice(
		"hood",
		"available",
		"absent",
		defaults?.outdoorVentingHood,
	);
	const candles = choice("candles", "Yes", "no", defaults?.burnsCandles);
	const fits = choice("fits", "Yes", "no", defaults?.errandsFitPickup);
	const separateKm = distance(params, "separate", defaults?.separateKm ?? null);
	const combinedKm = distance(params, "combined", defaults?.combinedKm ?? null);
	const pickup = params.get("pickup") ?? defaults?.pickupTime ?? "";
	const pickupTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(pickup)
		? pickup
		: null;
	const duration = distance(params, "minutes", defaults?.gameMinutes ?? null);
	const minutes =
		duration === null ? null : Math.max(1, Math.min(180, Math.round(duration)));
	const budget = distance(params, "budget", defaults?.extraBudget ?? null);
	const unknown = (value: boolean | null) =>
		live
			? `<option value="" ${value === null ? "selected" : ""}>Not specified</option>`
			: "";
	const forecast =
		live ?? (poor ? sample.forecasts.veryUnhealthy : sample.forecasts.good);
	const title = escapeText(forecast.city) + " school day";
	const plan = planDay(
		{
			alternativeGameTimes: defaults?.alternativeGameTimes ?? null,
			city: forecast.city,
			gameTime: forecast.localTime,
			pickupTime,
			extraBudget: budget,
			gameMinutes: minutes,
			burnsCandles: candles,
			errandsFitPickup: fits,
			transport: bus === null ? null : bus ? "bus" : "car",
			hallAvailable: hall,
			outdoorVentingHood: hood,
			separateKm,
			combinedKm,
		},
		forecast,
	);

	const alternatives: Record<string, string> = {
		"keep-pickup": "A combined outing conflicts with the fixed pickup.",
		"combine-trips":
			"Separate trips require more driving than the combined route.",
		"keep-route": "Combining these routes would not shorten the journey.",
		"use-existing-trip":
			"A car-distance saving would assume a car journey you do not take.",
		"play-indoors":
			"Outdoor play would keep the game in the forecast pollution.",
		"play-outdoors":
			"The forecast does not call for automatically cancelling this game.",
		postpone: "Moving indoors needs an available hall.",
		"adapt-game":
			"Keeping strenuous play unchanged would overlook sensitive participants.",
		"use-venting-hood":
			"Leaving the exhaust off misses a way to remove cooking particles at source.",
		"maintain-hood":
			"Buying a filter without checking the manual and price could waste the household budget.",
		"skip-candles":
			"Ventilating after burning a candle still introduces smoke indoors.",
		"check-sources":
			"Hood and candle advice both depend on sources or equipment you do not report.",
	};
	const explanation = (action: string) =>
		alternatives[action] ??
		"A more specific recommendation needs the missing information first.";
	// All rendered values are static labels, validated numbers or planner-owned text.
	return new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} planner · SmogWise</title><link rel="stylesheet" href="/styles.css"></head>
    <body><header><a class="brand" href="/"><span class="mark" aria-hidden="true"></span>SmogWise</a><nav aria-label="Main"><a href="/" >Forecast</a><a href="/planner" aria-current="page">Day planner</a></nav></header><main><section class="hero"><div>
    <p class="context">${live ? "Live forecast" : "Sample scenario"} · US AQI ${forecast.usAqi ?? "unavailable"}</p>
    <h1>${title}</h1><p>${live ? escapeText(live.label) + " (" + escapeText(live.zone) + ") · Open-Meteo / CAMS" : "A family pickup, a school game and an afternoon at home."}</p></div><div class="landscape" aria-hidden="true"><i></i><b></b><span></span></div></section>
    <div class="summary"><span>Pickup <strong>${pickupTime ?? "Not specified"}</strong></span><span>School game <strong>${minutes === null ? "Not specified" : minutes + " min"}</strong></span><span>Extra budget <strong>${budget === null ? "Not specified" : "₹" + budget}</strong></span></div>
    <div class="layout planner-layout">
    <section class="panel settings" aria-labelledby="settings-title"><h2 id="settings-title">Adjust the day</h2>
    <form id="day-fields" method="get" action="/planner#plan">
      <details class="setting-group" name="day-settings">
        <summary>School</summary><div class="field-grid">
          ${
						live
							? `<input type="hidden" name="place" value="${live.place}"><input type="hidden" name="instant" value="${live.instant}">`
							: `<div class="field wide"><label for="air">Sample game-hour forecast</label><select id="air" name="air">
    <option value="poor" ${poor ? "selected" : ""}>US AQI 240 · Very Unhealthy</option>
    <option value="good" ${poor ? "" : "selected"}>US AQI 42 · Good</option></select></div>`
					}
          <div class="field"><label for="minutes">School game duration (minutes)</label><input id="minutes" name="minutes" type="number" min="1" max="180" value="${minutes ?? ""}"></div>
          <div class="field"><label for="hall">School hall</label><select id="hall" name="hall">${unknown(hall)}<option value="open">Available</option><option value="closed" ${hall === false ? "selected" : ""}>Closed</option></select></div>
        </div></details>
      <details class="setting-group" name="day-settings">
        <summary>Travel</summary><div class="field-grid">
          <div class="field"><label for="pickup">Fixed pickup time</label><input id="pickup" name="pickup" type="time" value="${pickupTime ?? ""}"></div>
          <div class="field"><label for="transport">Pickup transport</label><select id="transport" name="transport">${unknown(bus)}
    <option value="car">Car</option><option value="bus" ${bus ? "selected" : ""}>Bus</option></select></div>
          <div class="field"><label for="separate">Separate outings (km)</label><input type="number" min="0" max="1000" step="0.01" id="separate" name="separate" value="${separateKm ?? ""}"></div>
          <div class="field"><label for="combined">Combined outing (km)</label><input type="number" min="0" max="1000" step="0.01" id="combined" name="combined" value="${combinedKm ?? ""}"></div>
          <div class="field wide"><label for="fits">Does the grocery stop fit the pickup?</label><select id="fits" name="fits">${unknown(fits)}<option>Yes</option><option value="no" ${fits === false ? "selected" : ""}>No</option></select></div>
        </div></details>
      <details class="setting-group" name="day-settings">
        <summary>Home</summary><div class="field-grid">
          <div class="field"><label for="budget">Extra budget (INR)</label><input id="budget" name="budget" type="number" min="0" max="1000" step=".01" value="${budget ?? ""}"></div>
          <div class="field wide"><label for="hood">Outdoor-venting kitchen hood</label><select id="hood" name="hood">${unknown(hood)}<option value="available">Available</option><option value="absent" ${hood === false ? "selected" : ""}>Unavailable</option></select></div>
          <div class="field wide"><label for="candles">Does your household burn candles?</label><select id="candles" name="candles">${unknown(candles)}<option>Yes</option><option value="no" ${candles === false ? "selected" : ""}>No</option></select></div>
        </div></details>
      <button type="submit">Update plan</button>
    </form></section>
    <section class="panel recommendations" aria-labelledby="plan"><h2 id="plan">Your day plan</h2>
    <article class="advice school"><span class="symbol" aria-hidden="true">☀</span><div><h3>School game</h3><p data-topic="school" data-why="${explanation(plan.school.action)}">${plan.school.reason}</p></div></article>
    <article class="advice travel"><span class="symbol" aria-hidden="true">⇄</span><div><h3>Pickup and groceries</h3><p data-topic="travel" data-why="${explanation(plan.travel.action)}">${plan.travel.reason}</p></div></article>
    <article class="advice indoor"><span class="symbol" aria-hidden="true">⌂</span><div><h3>Indoor air</h3><p data-topic="indoor" data-why="${explanation(plan.indoor.action)}">${plan.indoor.reason}</p></div></article>
    <form id="plan-chat"><label for="change">Change or explain this plan</label>
    <input id="change" name="message" placeholder="We take the bus and the hall is closed" maxlength="300" required>
    <button type="submit">Ask SmogWise</button></form><p id="chat-status" role="status"></p>
</section>    </div></main><script type="module" src="/plan-edit.js"></script></body></html>`,
		{ headers: { "Content-Type": "text/html; charset=utf-8" } },
	);
}
