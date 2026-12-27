// POST /api/search — live web search used by TradeBridge buyer discovery and safety checks.
// Body: { query, max_results }
import { checkAccess, json } from "./lib/auth.js";

export default async (request) => {
  if (request.method !== "POST") return json({ error: "Use POST" }, 405);
  const access = checkAccess(request);
  if (!access.ok) return json({ error: access.error }, access.status);

  const key = Netlify.env.get("TAVILY_API_KEY");
  if (!key) return json({ error: "Search is not configured (TAVILY_API_KEY)." }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const query = String(body.query || "").slice(0, 300);
  if (!query) return json({ error: "Missing query" }, 400);
  const max = Math.min(Math.max(Number(body.max_results) || 6, 1), 10);

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: max, search_depth: "basic", include_answer: false }),
    });
    const data = await res.json();
    if (!res.ok) return json({ error: data?.detail?.error || data?.error || `Search error (${res.status})` }, 502);
    const results = (data.results || []).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: String(r.content || "").slice(0, 400),
    }));
    return json({ query, results });
  } catch (err) {
    return json({ error: "Search failed. Please retry.", detail: String(err) }, 502);
  }
};

export const config = { path: "/api/search" };
