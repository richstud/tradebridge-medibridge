// POST /api/agent  — runs ONE model turn for an agent.
// Body: { agent: "tradebridge" | "medibridge", messages: [...] }
// The browser runs the loop: it executes requested tools and calls again.
// The response streams whitespace every few seconds to keep the connection
// alive, then the JSON result (JSON.parse ignores leading whitespace).
import { AGENTS } from "./lib/agents.js";
import { checkAccess, json } from "./lib/auth.js";

const MAX_MESSAGES = 60;
const MAX_BODY_CHARS = 200_000;

export default async (request) => {
  if (request.method !== "POST") return json({ error: "Use POST" }, 405);

  const access = checkAccess(request);
  if (!access.ok) return json({ error: access.error }, access.status);

  const apiKey = Netlify.env.get("ANTHROPIC_API_KEY");
  const model = Netlify.env.get("LLM_MODEL");
  if (!apiKey || !model) {
    return json({ error: "The AI model is not configured yet (ANTHROPIC_API_KEY and LLM_MODEL)." }, 503);
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return json({ error: "Request too large for one run." }, 413);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const agent = AGENTS[body.agent];
  if (!agent) return json({ error: "Unknown agent" }, 400);
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) return json({ error: "No messages" }, 400);
  if (messages.length > MAX_MESSAGES) return json({ error: "This run has too many steps. Start a new run." }, 400);

  // Prompt caching: mark the system prompt and the last tool as cacheable.
  const tools = agent.tools.map((t, i) =>
    i === agent.tools.length - 1 ? { ...t, cache_control: { type: "ephemeral" } } : t
  );
  const payload = {
    model,
    max_tokens: 2000,
    system: [{ type: "text", text: agent.system, cache_control: { type: "ephemeral" } }],
    tools,
    messages,
  };

  const apiUrl = Netlify.env.get("LLM_API_URL") || "https://api.anthropic.com/v1/messages";
  const priceIn = Number(Netlify.env.get("PRICE_IN_PER_MTOK") || 0);
  const priceOut = Number(Netlify.env.get("PRICE_OUT_PER_MTOK") || 0);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const keepAlive = setInterval(() => controller.enqueue(encoder.encode(" ")), 4000);
      const started = Date.now();
      let out;
      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          out = { error: data?.error?.message || `Model error (${res.status})`, status: res.status };
        } else {
          const u = data.usage || {};
          const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
          const cost = (inTok * priceIn + (u.output_tokens || 0) * priceOut) / 1_000_000;
          out = {
            content: data.content,
            stop_reason: data.stop_reason,
            usage: u,
            cost_usd: Math.round(cost * 100000) / 100000,
            ms: Date.now() - started,
          };
        }
      } catch (err) {
        out = { error: "Could not reach the AI model. Please retry.", detail: String(err) };
      }
      clearInterval(keepAlive);
      controller.enqueue(encoder.encode(JSON.stringify(out)));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
};

export const config = { path: "/api/agent" };
