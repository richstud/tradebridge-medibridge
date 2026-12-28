// /api/leads — patient enquiries and call-back requests (prototype), stored in Netlify Blobs.
// POST { kind: "enquiry" | "callback", fields: {...}, package: {...} }
// GET  ?list=1  -> recent leads (team view)
import { getStore } from "@netlify/blobs";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

function allowed(req) {
  const codes = (process.env.ACCESS_CODES || "").split(",").map((c) => c.trim()).filter(Boolean);
  const code = (req.headers.get("x-access-code") || "").trim();
  return code && codes.includes(code);
}

const clean = (v, n = 500) => String(v ?? "").slice(0, n);

export default async (req) => {
  if (!allowed(req)) return json({ error: "Invalid or missing access code." }, 401);
  const store = getStore("leads");
  if (req.method === "POST") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const kind = body.kind === "callback" ? "callback" : "enquiry";
    const f = body.fields || {};
    if (!f.consent) return json({ error: "Consent is required." }, 400);
    const reference = `${kind === "callback" ? "CB" : "MB"}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const record = {
      reference,
      kind,
      received_at: new Date().toISOString(),
      fields: Object.fromEntries(Object.entries(f).slice(0, 20).map(([k, v]) => [clean(k, 40), clean(v)])),
      package: body.package || null,
      status: "new",
    };
    await store.setJSON(reference, record);
    return json({ ok: true, reference });
  }
  const url = new URL(req.url);
  if (url.searchParams.get("list")) {
    const { blobs } = await store.list();
    const recent = await Promise.all(blobs.slice(-50).map((b) => store.get(b.key, { type: "json" })));
    return json({ leads: recent.filter(Boolean) });
  }
  return json({ error: "Use POST" }, 405);
};

export const config = { path: "/api/leads" };
