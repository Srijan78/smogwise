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

export const ruleExplanations = {
	"keep-pickup": "A combined outing conflicts with the fixed pickup.",
	"combine-trips":
		"Separate trips require more driving than the combined route.",
	"keep-route": "Combining these routes would not shorten the journey.",
	"use-existing-trip":
		"A car-distance saving would assume a car journey you do not take.",
	"play-indoors": "Outdoor play would keep the game in the forecast pollution.",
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
	"ask-hood": "Cooking exhaust advice depends on whether a hood vents outside.",
	"ask-source": "Leaving candles unlit only helps if the household burns them.",
	"ask-fit": "A shorter grocery route still has to fit the pickup schedule.",
	"ask-transport":
		"Comparing car kilometres requires knowing the pickup transport.",
	"compare-routes": "A distance saving requires lengths for both journeys.",
	"check-forecast":
		"A game-hour decision needs a forecast matching the place and time.",
	"ask-hall": "Moving indoors requires a room the school can actually use.",
	"check-slot":
		"Rescheduling needs an available hour with a suitable forecast.",
} as const;
type ActionId = keyof typeof ruleExplanations;
// The action ID identifies the rule for tests, rendering and explanations.
type Decision = { action: ActionId; reason: string; explanation?: string };
function withExplanation<T extends Decision>(
	decision: T,
): T & { explanation: string } {
	return {
		...decision,
		explanation: decision.explanation ?? ruleExplanations[decision.action],
	};
}
function travel(profile: DayProfile): Decision & { kmSaved: number | null } {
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
		explanation:
			kmSaved === 0
				? `Both routes cover ${separateKm} km. Combining them offers no distance saving.`
				: kmSaved > 0
					? `The grocery stop fits pickup. Combining the trips cuts driving from ${separateKm} km to ${combinedKm} km, saving ${kmSaved} km.`
					: `Separate trips cover ${separateKm} km. Combining them would take ${combinedKm} km and add ${Math.abs(kmSaved)} km, so keep the shorter route.`,
		reason: `Separate outings cover ${separateKm} km. Combining them covers ${combinedKm} km, giving ${difference}.`,
	};
}

const ZERO_EXTRA_COST = 0;

function indoor(profile: DayProfile): Decision & { extraCost: number | null } {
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

function school(
	profile: DayProfile,
	forecast: Forecast,
): Decision & { outdoorMinutes: number | null } {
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
		travel: withExplanation(travel(profile)),
		indoor: withExplanation(indoor(profile)),
		school: withExplanation(school(profile, forecast)),
	};
}
