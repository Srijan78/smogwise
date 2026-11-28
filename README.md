# SmogWise

[Open SmogWise](https://smogwise.smogwise.workers.dev/)

SmogWise is a daily planning assistant for families and schools facing winter smog. This starter serves the project homepage and a JSON service status endpoint from Cloudflare Workers.

## Local development

Use Node.js 22.12 or later. Run `npm ci` and then `npm run dev`. Open the local URL printed by Wrangler. Choose **Check service status** to request `GET /api/status`.

Run `npm run build` to type-check the Worker and create a local deployment bundle in `dist/`. Wrangler serves static files from `public/`.
