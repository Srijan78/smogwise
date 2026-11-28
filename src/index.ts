export default {
  fetch(request: Request): Response {
    if (new URL(request.url).pathname !== "/api/status") {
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
