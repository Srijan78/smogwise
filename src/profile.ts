import sample from "../fixtures/delhi-school-day.json" with { type: "json" };
import type { DayProfile } from "./planner.ts";

export const choices = {
	transport: ["bus", "car"],
	hall: ["open", "closed"],
	hood: ["available", "absent"],
	candles: ["Yes", "no"],
	fits: ["Yes", "no"],
} as const;
export const ranges = {
	minutes: [1, 180],
	budget: [0, 1000],
	separate: [0, 1000],
	combined: [0, 1000],
} as const;
const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
export function numericField(key: string): key is keyof typeof ranges {
	return Object.hasOwn(ranges, key);
}
export function validChange(key: string, value: unknown) {
	if (numericField(key)) {
		const [min, max] = ranges[key];
		return (
			typeof value === "number" &&
			Number.isFinite(value) &&
			value >= min &&
			value <= max &&
			(key !== "minutes" || Number.isInteger(value))
		);
	}
	if (key === "pickup")
		return typeof value === "string" && timePattern.test(value);
	if (!Object.hasOwn(choices, key) || typeof value !== "string") return false;
	return (choices[key as keyof typeof choices] as readonly string[]).includes(
		value,
	);
}
export function parseDayProfile(
	params: URLSearchParams,
	forecast: { city: string; localTime: string },
	mode: "sample" | "live",
): DayProfile {
	const d = mode === "sample" ? sample.profile : null;
	function flag(key: keyof typeof choices, fallback?: boolean) {
		const raw = params.get(key);
		if (raw === null) return fallback ?? null;
		const [yes, no] = choices[key];
		return raw === yes ? true : raw === no ? false : null;
	}
	function number(key: keyof typeof ranges, fallback?: number) {
		const raw = params.get(key);
		if (raw === null) return fallback ?? null;
		const n = Number(raw);
		if (!raw.trim() || !Number.isFinite(n)) return null;
		const [min, max] = ranges[key];
		return Math.min(max, Math.max(min, key === "minutes" ? Math.round(n) : n));
	}
	const bus = flag("transport", d ? d.transport === "bus" : undefined);
	const pickup = params.get("pickup") ?? d?.pickupTime ?? "";
	return {
		city: forecast.city,
		gameTime: forecast.localTime,
		pickupTime: timePattern.test(pickup) ? pickup : null,
		alternativeGameTimes: d?.alternativeGameTimes ?? null,
		transport: bus === null ? null : bus ? "bus" : "car",
		gameMinutes: number("minutes", d?.gameMinutes),
		extraBudget: number("budget", d?.extraBudget),
		separateKm: number("separate", d?.separateKm),
		combinedKm: number("combined", d?.combinedKm),
		hallAvailable: flag("hall", d?.hallAvailable),
		outdoorVentingHood: flag("hood", d?.outdoorVentingHood),
		burnsCandles: flag("candles", d?.burnsCandles),
		errandsFitPickup: flag("fits", d?.errandsFitPickup),
	};
}
