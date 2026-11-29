export function upcomingHours(hourly, now = Date.now()) {
	if (!Array.isArray(hourly?.time)) return [];
	return hourly.time.flatMap((seconds, i) => {
		const time = seconds * 1000;
		if (!Number.isFinite(seconds) || time < now || time >= now + 86400000)
			return [];
		const aqi = hourly.us_aqi?.[i];
		const pm = hourly.pm2_5?.[i];
		return [
			{
				time,
				aqi: Number.isFinite(aqi) && aqi >= 0 ? Math.round(aqi) : null,
				pm: Number.isFinite(pm) && pm >= 0 ? pm : null,
			},
		];
	});
}

export function localHour(time, timeZone) {
	return new Intl.DateTimeFormat("en-GB", {
		timeZone,
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
		timeZoneName: "short",
	}).format(time);
}

export function category(aqi) {
	const labels = [
		"Good",
		"Moderate",
		"Unhealthy for sensitive groups",
		"Unhealthy",
		"Very unhealthy",
		"Hazardous",
	];
	const index = [50, 100, 150, 200, 300, Infinity].findIndex(
		(limit) => aqi <= limit,
	);
	return labels[index];
}
