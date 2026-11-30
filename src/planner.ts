export interface DayProfile {
	city: string;
	pickupTime: string | null;
	extraBudget: number | null;
	transport: string | null;
	errandsFitPickup: boolean | null;
	separateKm: number | null;
	combinedKm: number | null;
	outdoorVentingHood: boolean | null;
	burnsCandles: boolean | null;
	hallAvailable: boolean | null;
	gameTime: string;
	gameMinutes: number | null;
	alternativeGameTimes: readonly string[] | null;
}

interface Forecast {
	city: string;
	localTime: string;
	usAqi: number | null;
}

function travel(profile: DayProfile) {
	const { separateKm, combinedKm } = profile;
	if (profile.errandsFitPickup === false)
		return {
			action: "keep-pickup",
			kmSaved: null,
			reason:
				"Keep pickup separate. The grocery stop does not fit this journey.",
		};
	if (profile.transport === null)
		return {
			action: "ask-transport",
			kmSaved: null,
			reason: "How will you travel for pickup?",
		};
	if (profile.transport !== "car") {
		return {
			action: "use-existing-trip",
			kmSaved: null,
			reason:
				"Use the existing journey for pickup. Add the grocery stop only if it fits the route and fare.",
		};
	}
	if (profile.errandsFitPickup === null)
		return {
			action: "ask-fit",
			kmSaved: null,
			reason: "Does the grocery stop fit your pickup?",
		};
	if (
		separateKm === null ||
		combinedKm === null ||
		!Number.isFinite(separateKm) ||
		!Number.isFinite(combinedKm) ||
		separateKm < 0 ||
		combinedKm < 0
	) {
		return {
			action: "compare-routes",
			kmSaved: null,
			reason: "Enter both route distances to compare the journeys.",
		};
	}
	const kmSaved = Math.round((separateKm - combinedKm) * 100) / 100;
	const difference =
		kmSaved === 0
			? "the same distance"
			: Math.abs(kmSaved) +
				(kmSaved > 0 ? " km less driving" : " km more driving");
	return {
		action: kmSaved > 0 ? "combine-trips" : "keep-route",
		kmSaved,
		reason: `Separate outings cover ${separateKm} km. Combining them covers ${combinedKm} km, giving ${difference}.`,
	};
}

const ZERO_EXTRA_COST = 0;

function indoor(profile: DayProfile) {
	// Local exhaust carries cooking particles outside.
	if (profile.outdoorVentingHood) {
		if ((profile.extraBudget ?? 0) > ZERO_EXTRA_COST)
			return {
				action: "maintain-hood",
				extraCost: null,
				reason:
					"Use the outdoor-venting hood while cooking. If its manual calls for a replacement filter, compare its price with your extra budget of ₹" +
					profile.extraBudget +
					" before buying.",
			};
		return {
			action: "use-venting-hood",
			reason:
				"Switch on the outdoor-venting hood when cooking to carry cooking particles outside.",
			extraCost: 0,
		};
	}
	// Removing combustion at its source avoids candle smoke.
	if (profile.burnsCandles) {
		return {
			action: "skip-candles",
			reason:
				"Leave the candles unlit today to remove one source of indoor smoke.",
			extraCost: 0,
		};
	}
	if (profile.burnsCandles === null)
		return {
			action: "ask-source",
			extraCost: 0,
			reason:
				"Does your household burn candles? Set this in Home to tailor the indoor plan.",
		};
	if (profile.outdoorVentingHood === null)
		return {
			action: "ask-hood",
			extraCost: 0,
			reason: "Is an outdoor-venting kitchen hood available? Set this in Home.",
		};
	// Source control: keep cooking oil below its smoke point.
	return {
		action: "check-sources",
		reason:
			"If your routine changes, update the candle setting in Home. When cooking, lower the heat if oil starts smoking.",
		extraCost: 0,
	};
}

function school(profile: DayProfile, forecast: Forecast) {
	const aqi = forecast.usAqi;
	if (
		aqi === null ||
		!Number.isFinite(aqi) ||
		aqi < 0 ||
		forecast.city !== profile.city ||
		forecast.localTime !== profile.gameTime
	) {
		return {
			action: "check-forecast",
			outdoorMinutes: null,
			reason:
				"Check the forecast for the game location and hour before deciding.",
		};
	}
	if (aqi <= 100) {
		return {
			action: "play-outdoors",
			outdoorMinutes: profile.gameMinutes,
			reason:
				aqi <= 50
					? "The game-hour forecast is Good. Keep the scheduled activity, subject to local guidance."
					: "The forecast is Moderate. Keep breaks available and adapt the game for unusually sensitive participants.",
		};
	}
	if (aqi <= 150) {
		return {
			action: "adapt-game",
			outdoorMinutes: null,
			reason:
				"The forecast is Unhealthy for Sensitive Groups. Shorten strenuous play and plan more breaks.",
		};
	}
	if (profile.hallAvailable === null)
		return {
			action: "ask-hall",
			outdoorMinutes: null,
			reason: "Is an indoor school hall available for the game?",
		};
	if (profile.hallAvailable) {
		return {
			action: "play-indoors",
			outdoorMinutes: 0,
			reason:
				profile.gameMinutes === null
					? "Move the game into the available hall to avoid outdoor play at this hour."
					: `The game-hour AQI is ${aqi}. Moving the game to the available hall removes ${profile.gameMinutes} scheduled outdoor minutes.`,
		};
	}
	if (profile.alternativeGameTimes === null)
		return {
			action: "check-slot",
			outdoorMinutes: null,
			reason:
				"The hall is closed. Is a later slot available? Check its forecast before rescheduling.",
		};
	return {
		action: "postpone",
		outdoorMinutes: 0,
		reason: profile.alternativeGameTimes.length
			? "The indoor hall is closed. Check the forecast for an available later slot before rescheduling."
			: "The indoor hall is closed and there is no later slot today. Postpone the outdoor game.",
	};
}

export function planDay(profile: DayProfile, forecast: Forecast) {
	return {
		pickupTime: profile.pickupTime,
		extraBudget: profile.extraBudget,
		travel: travel(profile),
		indoor: indoor(profile),
		school: school(profile, forecast),
	};
}
