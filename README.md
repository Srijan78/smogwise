# SmogWise

[Open SmogWise](https://smogwise.smogwise.workers.dev/)

SmogWise is a daily planning assistant for families and schools facing winter smog. It combines a city forecast with household and school constraints to suggest changes to travel, school activities and indoor routines.

## One-minute sample walkthrough

Open the [Delhi school-day planner](https://smogwise.smogwise.workers.dev/planner). The labeled sample works without a city lookup.

1. At sample US AQI 240, the planner moves a 30-minute game into the available hall. Combining pickup and groceries reduces the entered route from 10 km to 7 km. The indoor card explains how an outdoor-venting hood carries cooking particles outside.
2. Expand **School** and choose sample US AQI 42 and press **Update plan**. The game can stay outdoors. Switch back to 240 and update.
3. Enter **We take the bus and the school hall is closed** and press **Ask SmogWise**. The planner drops the driving estimate, suggests using the existing bus journey, and postpones the game. Pickup stays at 15:00.
4. Expand **Home** and set **Outdoor-venting kitchen hood** to **Unavailable** and update. In this candle-burning household the indoor suggestion changes to leaving candles unlit, removing one source of smoke.

## Chosen vertical and assumptions

**Severe winter smog and urban air pollution.** The example follows a family coordinating a fixed school pickup, a grocery trip and a school game. The editable Delhi sample assumes zero extra budget, an available hall and no later game slot. Live plans start with unknown household equipment, travel, timing and budget. Existing URL parameters supply explicit values. Closing a live hall prompts a check for a later slot. The Delhi fixture alone starts with a known schedule and no later slot. A positive INR budget enables an optional hood-filter maintenance suggestion subject to the manual and actual price. Route distances come from the household. The travel impact is distance, and the school impact is scheduled outdoor minutes. Personal exposure and emissions would require additional measurements.

## Approach and logic

The browser retrieves a regional hourly forecast. Workers AI interprets a correction as a small set of proposed changes. The server checks each field and value before applying the correction. Chat and manual edits then use the same TypeScript function for school, travel and indoor recommendations. This keeps calculations reproducible when a family changes its routine. [Planner rules](src/planner.ts) · [Edit validation](src/plan-edit.ts) · [Decision scenarios](acceptance/planner.cases.mjs)

## Live forecasts and AI

City results use GeoNames through Open-Meteo. Air quality uses Open-Meteo and CAMS regional model forecasts. The time shown is local to the selected city. [Air quality data](https://open-meteo.com/en/docs/air-quality-api) · [City search data](https://open-meteo.com/en/docs/geocoding-api)

After selecting a forecast, choose a follow-up and press **Ask SmogWise**. The Worker sends the selected AQI, PM2.5 and predefined question to Cloudflare Workers AI. The forecast stays usable if inference is unavailable. The endpoint limits requests to 512 bytes and six valid follow-ups per minute per client IP at each Cloudflare location. Automated tests use a simulated model.

Search for a city, select the intended match, and pick an upcoming forecast time. Times use the selected city's time zone. The browser retrieves public Open-Meteo city and air-quality data on demand and reuses the retrieved forecast when switching hours. Results show US AQI and PM2.5. Run `npm test` for time-zone, missing-value and AQI boundary checks.

On the planner, try **We take the bus and the school hall is closed**. Workers AI interprets the sentence, the server validates every changed field, and the shared planner recalculates the recommendations. Ask **Why the travel suggestion?** to see the reason from the displayed plan. An ambiguous request asks for clarification. Reply to the clarification; the current question and preceding request accompany the answer. Both AI features share the rate limit.

The city forecast selector expires after 15 minutes or when the selected hour passes. Within a warm Worker, changing the budget or another planner field reuses the same city and hour for up to 15 minutes. A cold Worker fetches again. If the provider is down, the planner offers another city search and a labeled sample. A missing AQI leaves the school activity decision open.

## Local development

Use Node.js 22.12 or later. Run `npm ci` and then `npm run dev`. Open the local URL printed by Wrangler. Choose **Service status** to request `GET /api/status`.

Run `npm run build` to type-check the Worker and create a local deployment bundle in `dist/`. Wrangler serves static files from `public/`.

## Release check

From a clean checkout, run `npm ci` followed by `npm run check`. This lints the application and tests, runs the offline test suite, checks TypeScript, and builds the production Worker in dry-run mode. GitHub Actions runs the same check on every push to main. The check requires no API keys.

The renderer in `src/preview.ts` passes URL inputs to `parseDayProfile()` in `src/profile.ts`. This shared module owns household defaults, field choices and numeric ranges. For example, an old URL with `minutes=200` uses 180 minutes. An AI correction proposing 200 minutes asks for a value in the 1–180 range before applying any changes.

The Delhi sample starts with its fixture profile. Missing live household facts stay unknown. A confirmed outdoor-venting hood or candle habit can support immediate advice. When candles are ruled out and the hood is unknown, the planner asks about the hood. When both sources are ruled out it offers a free cooking action.

Rules in `src/planner.ts` return an action ID identifying the rule, a recommendation and its explanation. The renderer displays those decisions. The AI adapter in `src/plan-edit.ts` validates edits against the shared profile constraints, and `public/plan-edit.js` applies accepted changes.

Run `npm run check` to verify formatting and run the source-only coverage report. Unloaded browser modules count toward the totals.

| Scope | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| All application code | 71.08% | 86.77% | 93.10% |
| Core (`src/`, including the planner, Worker, renderer and adapters) | 92.07% | 87.67% | 100.00% |
| Browser modules (`public/*.js`) | 13.77% | 72.22% | 60.00% |

`public/app.js` has no unit tests. A Chromium regression test delays one city forecast until a second city is selected, checks the active planner link, and verifies keyboard focus after a chat edit. Run `npx playwright-core install chromium` and `npm run test:browser` to reproduce the CI browser check. The forecast helpers in `public/forecast.js` have direct unit tests. The UI tests execute `public/plan-edit.js` in a simulated browser context, and the coverage report attributes no lines to that module.

Production dependencies have zero known vulnerabilities; the development dependency tree has four moderate findings that do not ship in the Worker bundle.
