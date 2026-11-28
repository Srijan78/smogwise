import { explain, type ExplanationBindings } from "./explanation";
import { preview } from "./preview";

export default {
  async fetch(request: Request, env: ExplanationBindings): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/api/explain") return explain(request, env);
    if (path !== "/api/status" && path !== "/planner") {
      return Response.json({ error: "Route not found" }, { status: 404 });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const response = path === "/planner" ? preview(url.searchParams) : Response.json(
      { service: "smogwise", status: "ok" },
      { headers: { "Cache-Control": "no-store" } },
    );
    return request.method === "HEAD" ? new Response(null, response) : response;
  },
};
