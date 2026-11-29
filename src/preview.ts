import sample from "../fixtures/delhi-school-day.json";
import { planDay } from "./planner";

function distance(params: URLSearchParams, name: string, fallback: number) {
  const raw = params.get(name);
  if (raw === null) return fallback;
  const value = Number(raw);
  return raw.trim() && Number.isFinite(value) && value >= 0 && value <= 1000 ? value : null;
}

type LiveContext = Awaited<ReturnType<typeof import("./live-context").liveContext>>;

function escapeText(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function preview(params: URLSearchParams, live?: LiveContext) {
  const poor = params.get("air") !== "good";
  const bus = params.get("transport") === "bus";
  const hall = params.get("hall") !== "closed";
  const hood = params.get("hood") !== "absent";
  const separateKm = live && !params.has("separate") ? null : distance(params, "separate", sample.profile.separateKm);
  const combinedKm = live && !params.has("combined") ? null : distance(params, "combined", sample.profile.combinedKm);
  const pickup = params.get("pickup") ?? "15:00";
  const pickupTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(pickup) ? pickup : "15:00";
  const minutes = Math.max(1, Math.min(180, Math.round(distance(params, "minutes", 30) || 30)));
  const budget = distance(params, "budget", 0) ?? 0;
  const candles = params.get("candles") !== "no";
  const fits = params.get("fits") !== "no";
  const forecast = live ?? (poor ? sample.forecasts.veryUnhealthy : sample.forecasts.good);
  const title = escapeText(forecast.city) + " school day";
  const plan = planDay({ ...sample.profile, city: forecast.city, gameTime: forecast.localTime, pickupTime, extraBudget: budget,
    gameMinutes: minutes, burnsCandles: candles, errandsFitPickup: fits, transport: bus ? "bus" : "car", hallAvailable: hall,
    outdoorVentingHood: hood, separateKm, combinedKm }, forecast);

  // All rendered values are static labels, validated numbers or planner-owned text.
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} planner · SmogWise</title><link rel="stylesheet" href="/styles.css"></head>
    <body><header><a class="brand" href="/"><span class="mark" aria-hidden="true"></span>SmogWise</a><nav aria-label="Main"><a href="/" >Forecast</a><a href="/planner" aria-current="page">Day planner</a></nav></header><main><section class="hero"><div>
    <p class="context">${live ? "Live forecast" : "Sample scenario"} · US AQI ${forecast.usAqi ?? "unavailable"}</p>
    <h1>${title}</h1><p>${live ? escapeText(live.label) + " (" + escapeText(live.zone) + ") · Open-Meteo / CAMS" : "A family pickup, a school game and an afternoon at home."}</p></div><div class="landscape" aria-hidden="true"><i></i><b></b><span></span></div></section>
    <div class="summary"><span>Pickup <strong>${pickupTime}</strong></span><span>School game <strong>${minutes} min</strong></span><span>Extra budget <strong>₹${budget}</strong></span></div>
    <div class="layout planner-layout">
    <section class="panel settings" aria-labelledby="settings-title"><h2 id="settings-title">Adjust the day</h2>
    <form id="day-fields" method="get" action="/planner#plan">
      <details class="setting-group" name="day-settings">
        <summary>School</summary><div class="field-grid">
          ${live ? `<input type="hidden" name="place" value="${live.place}"><input type="hidden" name="instant" value="${live.instant}">` : `<div class="field wide"><label for="air">Sample game-hour forecast</label><select id="air" name="air">
    <option value="poor" ${poor ? "selected" : ""}>US AQI 240 · Very Unhealthy</option>
    <option value="good" ${poor ? "" : "selected"}>US AQI 42 · Good</option></select></div>`}
          <div class="field"><label for="minutes">School game duration (minutes)</label><input id="minutes" name="minutes" type="number" min="1" max="180" value="${minutes}"></div>
          <div class="field"><label for="hall">School hall</label><select id="hall" name="hall"><option value="open">Available</option><option value="closed" ${hall ? "" : "selected"}>Closed</option></select></div>
        </div></details>
      <details class="setting-group" name="day-settings">
        <summary>Travel</summary><div class="field-grid">
          <div class="field"><label for="pickup">Fixed pickup time</label><input id="pickup" name="pickup" required type="time" value="${pickupTime}"></div>
          <div class="field"><label for="transport">Pickup transport</label><select id="transport" name="transport">
    <option value="car">Car</option><option value="bus" ${bus ? "selected" : ""}>Bus</option></select></div>
          <div class="field"><label for="separate">Separate outings (km)</label><input type="number" min="0" max="1000" step="0.01" id="separate" name="separate" value="${separateKm ?? ""}"></div>
          <div class="field"><label for="combined">Combined outing (km)</label><input type="number" min="0" max="1000" step="0.01" id="combined" name="combined" value="${combinedKm ?? ""}"></div>
          <div class="field wide"><label for="fits">Does the grocery stop fit the pickup?</label><select id="fits" name="fits"><option>Yes</option><option value="no" ${fits ? "" : "selected"}>No</option></select></div>
        </div></details>
      <details class="setting-group" name="day-settings">
        <summary>Home</summary><div class="field-grid">
          <div class="field"><label for="budget">Extra budget (INR)</label><input id="budget" name="budget" type="number" min="0" max="1000" step=".01" value="${budget}"></div>
          <div class="field wide"><label for="hood">Outdoor-venting kitchen hood</label><select id="hood" name="hood"><option value="available">Available</option><option value="absent" ${hood ? "" : "selected"}>Unavailable</option></select></div>
          <div class="field wide"><label for="candles">Does your household burn candles?</label><select id="candles" name="candles"><option>Yes</option><option value="no" ${candles ? "" : "selected"}>No</option></select></div>
        </div></details>
      <button type="submit">Update plan</button>
    </form></section>
    <section class="panel recommendations" aria-labelledby="plan"><h2 id="plan">Your day plan</h2>
    <article class="advice school"><span class="symbol" aria-hidden="true">☀</span><div><h3>School game</h3><p data-topic="school">${plan.school.reason}</p></div></article>
    <article class="advice travel"><span class="symbol" aria-hidden="true">⇄</span><div><h3>Pickup and groceries</h3><p data-topic="travel">${plan.travel.reason}</p></div></article>
    <article class="advice indoor"><span class="symbol" aria-hidden="true">⌂</span><div><h3>Indoor air</h3><p data-topic="indoor">${plan.indoor.reason}</p></div></article>
    <form id="plan-chat"><label for="change">Change or explain this plan</label>
    <input id="change" name="message" placeholder="We take the bus and the hall is closed" maxlength="300" required>
    <button type="submit">Ask SmogWise</button></form><p id="chat-status" role="status"></p>
</section>    </div></main><script type="module" src="/plan-edit.js"></script></body></html>`,
    {headers: {"Content-Type":"text/html; charset=utf-8"}});
}
