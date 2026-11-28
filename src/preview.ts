import sample from "../fixtures/delhi-school-day.json";
import { planDay } from "./planner";

function distance(params: URLSearchParams, name: string, fallback: number) {
  const raw = params.get(name);
  if (raw === null) return fallback;
  const value = Number(raw);
  return raw.trim() && Number.isFinite(value) && value >= 0 && value <= 1000 ? value : null;
}

export function preview(params: URLSearchParams) {
  const poor = params.get("air") !== "good";
  const bus = params.get("transport") === "bus";
  const hall = params.get("hall") !== "closed";
  const hood = params.get("hood") !== "absent";
  const separateKm = distance(params, "separate", sample.profile.separateKm);
  const combinedKm = distance(params, "combined", sample.profile.combinedKm);
  const plan = planDay({ ...sample.profile, transport: bus ? "bus" : "car", hallAvailable: hall,
    outdoorVentingHood: hood, separateKm, combinedKm }, poor ? sample.forecasts.veryUnhealthy : sample.forecasts.good);

  // All rendered values are static labels, validated numbers or planner-owned text.
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Delhi school-day planner · SmogWise</title><link rel="stylesheet" href="/styles.css"></head>
    <body><main class="planner"><a href="/">← Live city forecast</a><h1>Delhi school day</h1>
    <p>Sample scenario · 3 pm pickup · 30-minute school game · ₹0 extra budget</p>
    <div class="columns"><section><h2>Adjust the day</h2><form method="get" action="/planner">
    <label for="air">Sample game-hour forecast</label><select id="air" name="air">
    <option value="poor" ${poor ? "selected" : ""}>US AQI 240 · Very Unhealthy</option>
    <option value="good" ${poor ? "" : "selected"}>US AQI 42 · Good</option></select>
    <label for="transport">Pickup transport</label><select id="transport" name="transport">
    <option value="car">Car</option><option value="bus" ${bus ? "selected" : ""}>Bus</option></select>
    <label for="separate">Separate outings (km)</label><input type="number" min="0" max="1000" step="0.01" id="separate" name="separate" value="${separateKm ?? ""}">
    <label for="combined">Combined outing (km)</label><input type="number" min="0" max="1000" step="0.01" id="combined" name="combined" value="${combinedKm ?? ""}">
    <label for="hall">School hall</label><select id="hall" name="hall"><option value="open">Available</option><option value="closed" ${hall ? "" : "selected"}>Closed</option></select>
    <label for="hood">Outdoor-venting kitchen hood</label><select id="hood" name="hood"><option value="available">Available</option><option value="absent" ${hood ? "" : "selected"}>Unavailable</option></select>
    <button>Update plan</button></form></section>
    <section aria-labelledby="plan"><h2 id="plan">Your day plan</h2>
    <h3>School game</h3><p>${plan.school.reason}</p>
    <h3>Pickup and groceries</h3><p>${plan.travel.reason}</p>
    <h3>Indoor air</h3><p>${plan.indoor.reason}</p></section></div></main></body></html>`,
    {headers: {"Content-Type":"text/html; charset=utf-8"}});
}
