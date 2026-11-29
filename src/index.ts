import type { ExplanationBindings } from "./ai";
import { explain } from "./explanation";
import { planEdit } from "./plan-edit";
import { InvalidForecastHour, liveContext } from "./live-context";
import { preview } from "./preview";

export default {
  async fetch(request: Request, env: ExplanationBindings): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/api/explain") return explain(request, env);
    if (path === "/api/plan-edit") return planEdit(request, env);
    if (path !== "/api/status" && path !== "/planner") {
      return Response.json({ error: "Route not found" }, { status: 404 });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    let context: Awaited<ReturnType<typeof liveContext>> | undefined;
    if (path === "/planner" && (url.searchParams.has("place") || url.searchParams.has("instant"))) {
      try {
        context = await liveContext(url.searchParams);
      } catch (cause) {
        const invalid = cause instanceof InvalidForecastHour;
        const reason = invalid ? "This selection needs a valid city and an upcoming forecast hour." : "The forecast provider is unavailable. Please try again.";
        return new Response(reason + ' <a href="/">Choose a city and upcoming hour</a> or <a href="/planner">try the labeled Delhi sample</a>.', { status: invalid ? 400 : 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
      }
    }
    const response = path === "/planner" ? preview(url.searchParams, context) : Response.json(
      { service: "smogwise", status: "ok" },
      { headers: { "Cache-Control": "no-store" } },
    );
    return request.method === "HEAD" ? new Response(null, response) : response;
  },
};
