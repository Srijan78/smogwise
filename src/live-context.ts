export class InvalidForecastHour extends Error {}

async function loadContext(
	place: string,
	instant: number,
	fetchData: typeof fetch,
) {
	const get = async (url: URL) => {
		const options = { signal: AbortSignal.timeout(10000) };
		const response = await fetchData(url, options);
		if (!response.ok) throw new Error("Provider unavailable");
		return response.json();
	};
	const city = await get(
		new URL("https://geocoding-api.open-meteo.com/v1/get?id=" + place),
	);
	if (
		typeof city.name !== "string" ||
		typeof city.timezone !== "string" ||
		!Number.isFinite(city.latitude) ||
		!Number.isFinite(city.longitude)
	)
		throw new Error("Unknown city");
	const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
	url.search = new URLSearchParams({
		latitude: city.latitude,
		longitude: city.longitude,
		hourly: "us_aqi,pm2_5",
		timeformat: "unixtime",
		forecast_days: "3",
	}).toString();
	const { hourly } = await get(url);
	const index = Array.isArray(hourly?.time)
		? hourly.time.indexOf(instant / 1000)
		: -1;
	const reading = hourly?.us_aqi?.[index];
	const localTime = new Intl.DateTimeFormat("en-GB", {
		timeZone: city.timezone,
		hour: "2-digit",
		minute: "2-digit",
	}).format(instant);
	const label = new Intl.DateTimeFormat("en-GB", {
		timeZone: city.timezone,
		dateStyle: "medium",
		timeStyle: "short",
	}).format(instant);
	return {
		place,
		instant,
		label,
		zone: String(city.timezone),
		city: String(city.name),
		localTime,
		usAqi:
			Number.isFinite(reading) && reading >= 0
				? (Math.round(reading) as number)
				: null,
	};
}

// Each warm Worker keeps a bounded cache of public forecasts, never household inputs.
export function createLiveContext(fetchData = fetch, clock = Date.now) {
	const entries = new Map<
		string,
		{ expires: number; value: Awaited<ReturnType<typeof loadContext>> }
	>();
	return async (params: URLSearchParams) => {
		const place = params.get("place") ?? "";
		const instant = Number(params.get("instant"));
		const now = clock();
		if (
			!/^\d{1,10}$/.test(place) ||
			!Number.isSafeInteger(instant) ||
			instant < now ||
			instant >= now + 86400000
		) {
			throw new InvalidForecastHour();
		}
		const key = place + "/" + instant;
		const cached = entries.get(key);
		if (cached && cached.expires > now) return cached.value;
		const value = await loadContext(place, instant, fetchData);
		if (entries.size >= 128 && !entries.has(key)) {
			const oldest = entries.keys().next();
			if (!oldest.done) entries.delete(oldest.value);
		}
		entries.set(key, { expires: now + 15 * 60000, value });
		return value;
	};
}

export const liveContext = createLiveContext();
