// /api/log — audit log of agent runs, stored in Netlify Blobs.
// POST { run_id, agent, events: [...] }  -> saves the run
// GET  ?run_id=...                         -> returns one run
// GET  ?list=1                             -> lists recent run ids
import { getStore } from "@netlify/blobs";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function allowed(req) {
  const codes = (process.env.ACCESS_CODES || "").split(",").map((c) => c.trim()).filter(Boolean);
  const code = (req.headers.get("x-access-code") || "").trim();
  return code && codes.includes(code);
}

export default async (req) => {
  if (!allowed(req)) return json({ error: "Invalid or missing access code." }, 401);
  const store = getStore("audit-log");
  const url = new URL(req.url);

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const id = String(body.run_id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
    if (!id) return json({ error: "Missing run_id" }, 400);
    const record = {
      run_id: id,
      agent: String(body.agent || ""),
      saved_at: new Date().toISOString(),
      events: Array.isArray(body.events) ? body.events.slice(0, 500) : [],
      totals: body.totals || {},
    };
    await store.setJSON(id, record);
    return json({ ok: true, run_id: id });
  }

  if (url.searchParams.get("list")) {
    const { blobs } = await store.list();
    return json({ runs: blobs.map((b) => b.key).slice(-100) });
  }
  const id = url.searchParams.get("run_id");
  if (!id) return json({ error: "Missing run_id" }, 400);
  const rec = await store.get(id, { type: "json" });
  return rec ? json(rec) : json({ error: "Not found" }, 404);
};

export const config = { path: "/api/log" };
