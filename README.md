# SmogWise

[Open SmogWise](https://smogwise.smogwise.workers.dev/)

SmogWise is a daily planning assistant for families and schools facing winter smog. It combines a city forecast with household and school constraints to suggest changes to travel, school activities and indoor routines.

## Using the assistant

Use the [school-day preview](https://smogwise.smogwise.workers.dev/planner) to compare two labeled sample forecasts, travel distances, equipment and school hall availability. The shared planner runs offline in [five decision tests](acceptance/planner.cases.mjs) using the [Delhi sample profile](fixtures/delhi-school-day.json). Run `npm test` for all tests or `npm run test:planner` for those five scenarios.

After selecting a forecast, choose a follow-up and press **Ask SmogWise**. The Worker sends the selected AQI, PM2.5 and predefined question to Cloudflare Workers AI. The forecast stays usable if inference is unavailable. The endpoint limits requests to 512 bytes and six valid follow-ups per minute per client IP at each Cloudflare location. Automated tests use a simulated model.

Search for a city, select the intended match, and pick an upcoming forecast time. Times use the selected city's time zone. The browser retrieves public Open-Meteo city and air-quality data on demand and reuses the retrieved forecast when switching hours. Results show US AQI and PM2.5. Run `npm test` for time-zone, missing-value and AQI boundary checks.

On the planner, try **We take the bus and the school hall is closed**. Workers AI interprets the sentence, the server validates every changed field, and the shared planner recalculates the recommendations. Ask **Why the travel suggestion?** to see the reason from the displayed plan. An ambiguous request asks for clarification. Enter a complete correction to try again. Both AI features share the rate limit.

The city forecast selector expires after 15 minutes or when the selected hour passes. Within a warm Worker, changing the budget or another planner field reuses the same city and hour for up to 15 minutes. A cold Worker fetches again. If the provider is down, the planner offers another city search and a labeled sample. A missing AQI leaves the school activity decision open.

## Local development

Use Node.js 22.12 or later. Run `npm ci` and then `npm run dev`. Open the local URL printed by Wrangler. Choose **Check service status** to request `GET /api/status`.

Run `npm run build` to type-check the Worker and create a local deployment bundle in `dist/`. Wrangler serves static files from `public/`.

## Release check

From a clean checkout, run `npm ci` followed by `npm run check`. This lints the application and tests, runs the offline test suite, checks TypeScript, and builds the production Worker in dry-run mode. GitHub Actions runs the same check on every push to main. The check requires no API keys.
