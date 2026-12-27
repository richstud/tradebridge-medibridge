// Access-code check for judges and testers.
// ACCESS_CODES is a comma-separated list set in Netlify environment variables.
export function checkAccess(request) {
  const raw = (Netlify.env.get("ACCESS_CODES") || "").trim();
  if (!raw) return { ok: false, status: 503, error: "Access codes are not configured on the server." };
  const codes = raw.split(",").map((c) => c.trim()).filter(Boolean);
  const code = (request.headers.get("x-access-code") || "").trim();
  if (!code || !codes.includes(code)) return { ok: false, status: 401, error: "Invalid or missing access code." };
  return { ok: true, code };
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
