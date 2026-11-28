import { explain, type ExplanationBindings } from "./explanation";

export default {
  async fetch(request: Request, env: ExplanationBindings): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/api/explain") return explain(request, env);
    if (path !== "/api/status") {
      return Response.json({ error: "Route not found" }, { status: 404 });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const response = Response.json(
      { service: "smogwise", status: "ok" },
      { headers: { "Cache-Control": "no-store" } },
    );
    return request.method === "HEAD" ? new Response(null, response) : response;
  },
};
