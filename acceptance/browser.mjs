import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import worker from "../src/index.ts";

const origin = "https://smogwise.test";
test("late Delhi forecast cannot replace London; keyboard chat returns focus to the updated plan", async () => {
	const browser = await chromium.launch({
		channel: process.env.SMOGWISE_BROWSER_CHANNEL || undefined,
	});
	try {
		const page = await browser.newPage();
		const assets = new Set([
			"index.html",
			"app.js",
			"styles.css",
			"forecast.js",
			"plan-edit.js",
		]);
		await page.route(`${origin}/**`, async (route) => {
			const url = new URL(route.request().url());
			const name = url.pathname.slice(1) || "index.html";
			if (assets.has(name)) {
				const body = await readFile(
					new URL(`../public/${name}`, import.meta.url),
				);
				return route.fulfill({
					body,
					contentType: name.endsWith(".js")
						? "text/javascript"
						: name.endsWith(".css")
							? "text/css"
							: "text/html",
				});
			}
			const response = await worker.fetch(
				new Request(url, {
					method: route.request().method(),
					headers: route.request().headers(),
					body: route.request().postData() ?? undefined,
				}),
				{
					AI_LIMIT: { limit: async () => ({ success: true }) },
					AI: {
						run: async () => ({
							response: JSON.stringify({
								kind: "edit",
								changes: { transport: "bus" },
							}),
						}),
					},
				},
			);
			await route.fulfill({
				status: response.status,
				headers: Object.fromEntries(response.headers),
				body: await response.text(),
			});
		});
		await page.route("https://geocoding-api.open-meteo.com/**", (route) => {
			const name = new URL(route.request().url()).searchParams.get("name");
			const london = name === "London";
			return route.fulfill({
				json: {
					results: [
						{
							name,
							id: london ? 2 : 1,
							latitude: london ? 51 : 28,
							longitude: 0,
							timezone: "UTC",
						},
					],
				},
			});
		});
		const hour = (Math.floor(Date.now() / 3600000) + 1) * 3600;
		const delayed = Promise.withResolvers(),
			released = Promise.withResolvers(),
			finished = Promise.withResolvers();
		await page.route(
			"https://air-quality-api.open-meteo.com/**",
			async (route) => {
				const delhi =
					new URL(route.request().url()).searchParams.get("latitude") === "28";
				if (delhi) {
					delayed.resolve();
					await released.promise;
				}
				await route.fulfill({
					json: {
						hourly: { time: [hour], us_aqi: [delhi ? 240 : 42], pm2_5: [10] },
					},
				});
				if (delhi) finished.resolve();
			},
		);
		await page.goto(origin);
		for (const city of ["Delhi", "London"]) {
			await page.getByLabel("City or town").fill(city);
			await page.getByLabel("City or town").press("Enter");
			if (city === "Delhi") await delayed.promise;
		}
		await page.getByText(/London.*US AQI 42/).waitFor();
		released.resolve();
		await finished.promise;
		assert.match(
			await page.locator("#result").textContent(),
			/London.*US AQI 42/,
		);
		assert.equal(
			new URL(
				await page.locator("#live-plan").getAttribute("href"),
				origin,
			).searchParams.get("place"),
			"2",
		);
		await page
			.getByRole("link", { name: "Day planner", exact: true })
			.press("Enter");
		const input = page.getByLabel("Change or explain this plan");
		await input.pressSequentially("We take the bus");
		await input.press("Enter");
		await page.getByText(/Use the existing journey/).waitFor();
		assert.equal(await page.evaluate(() => document.activeElement.id), "plan");
	} finally {
		await browser.close();
	}
});
