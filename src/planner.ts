export interface DayProfile {
  city: string;
  pickupTime: string;
  extraBudget: number;
  transport: string;
  errandsFitPickup: boolean;
  separateKm: number | null;
  combinedKm: number | null;
  outdoorVentingHood: boolean;
  burnsCandles: boolean;
  hallAvailable: boolean;
  gameTime: string;
  gameMinutes: number;
  alternativeGameTimes: readonly string[];
}

interface Forecast {
  city: string;
  localTime: string;
  usAqi: number | null;
}

function travel(profile: DayProfile) {
  const { separateKm, combinedKm } = profile;
  if (profile.transport !== "car") {
    return { action: "use-existing-trip", kmSaved: null, reason: "Use the existing journey for pickup. Add the grocery stop only if it fits the route and fare." };
  }
  if (!profile.errandsFitPickup) {
    return { action: "keep-pickup", kmSaved: null, reason: "The errand would interfere with the fixed pickup time." };
  }
  if (separateKm === null || combinedKm === null || !Number.isFinite(separateKm) ||
      !Number.isFinite(combinedKm) || separateKm < 0 || combinedKm < 0) {
    return { action: "compare-routes", kmSaved: null, reason: "Enter both route distances to compare the journeys." };
  }
  const kmSaved = Math.round((separateKm - combinedKm) * 100) / 100;
  const difference = kmSaved === 0 ? "the same distance" : Math.abs(kmSaved) + (kmSaved > 0 ? " km less driving" : " km more driving");
  return {
    action: kmSaved > 0 ? "combine-trips" : "keep-route",
    kmSaved,
    reason: `Separate outings cover ${separateKm} km. Combining them covers ${combinedKm} km, giving ${difference}.`,
  };
}

function indoor(profile: DayProfile) {
  if (profile.outdoorVentingHood) {
    return { action: "use-venting-hood", reason: "Switch on the outdoor-venting hood when cooking to carry cooking particles outside.", extraCost: 0 };
  }
  if (profile.burnsCandles) {
    return { action: "skip-candles", reason: "Leave the candles unlit today to remove one source of indoor smoke.", extraCost: 0 };
  }
  return { action: "check-sources", reason: "Check which cooking or smoke sources are present before choosing an indoor action.", extraCost: 0 };
}

function school(profile: DayProfile, forecast: Forecast) {
  const aqi = forecast.usAqi;
  if (aqi === null || !Number.isFinite(aqi) || aqi < 0 || forecast.city !== profile.city || forecast.localTime !== profile.gameTime) {
    return { action: "check-forecast", outdoorMinutes: null, reason: "Check the forecast for the game location and hour before deciding." };
  }
  if (aqi <= 100) {
    return { action: "play-outdoors", outdoorMinutes: profile.gameMinutes,
      reason: aqi <= 50 ? "The game-hour forecast is Good. Keep the scheduled activity, subject to local guidance." : "The forecast is Moderate. Keep breaks available and adapt the game for unusually sensitive participants." };
  }
  if (aqi <= 150) {
    return { action: "adapt-game", outdoorMinutes: null, reason: "The forecast is Unhealthy for Sensitive Groups. Shorten strenuous play and plan more breaks." };
  }
  if (profile.hallAvailable) {
    return { action: "play-indoors", outdoorMinutes: 0, reason: `The game-hour AQI is ${aqi}. Moving the game to the available hall removes ${profile.gameMinutes} scheduled outdoor minutes.` };
  }
  return { action: "postpone", outdoorMinutes: 0, reason: profile.alternativeGameTimes.length
    ? "The indoor hall is closed. Check the forecast for an available later slot before rescheduling."
    : "The indoor hall is closed and there is no later slot today. Postpone the outdoor game." };
}

export function planDay(profile: DayProfile, forecast: Forecast) {
  return { pickupTime: profile.pickupTime, extraBudget: profile.extraBudget,
    travel: travel(profile), indoor: indoor(profile), school: school(profile, forecast) };
}
