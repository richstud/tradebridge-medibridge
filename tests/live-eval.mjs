// Live end-to-end evaluation against the deployed site (uses real AI credit).
// Usage:  SITE=https://your-site.netlify.app CODE=youraccesscode node tests/live-eval.mjs [maxRuns]
// Each run costs roughly USD 0.05-0.15. Default maxRuns = 4.
import fs from "node:fs";
import { createTradeBridgeTools } from "../public/assets/tb-tools.js";
import { createMediBridgeTools } from "../public/assets/mb-tools.js";

const SITE = (process.env.SITE || "").replace(/\/$/, "");
const CODE = process.env.CODE || "";
const MAX = Number(process.argv[2] || 4);
if (!SITE || !CODE) { console.error("Set SITE and CODE"); process.exit(1); }

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const tariffs = read("../public/data/tariffs.json");
const deposits = read("../public/data/deposits.json");
const medi = read("../public/data/medibridge.json");

const post = async (path, body) => {
  const r = await fetch(SITE + path, { method: "POST", headers: { "content-type": "application/json", "x-access-code": CODE }, body: JSON.stringify(body) });
  return JSON.parse(await r.text());
};
const search = async (query, max_results) => { const r = await post("/api/search", { query, max_results }); if (r.error) throw new Error(r.error); return r; };

const SCENARIOS = [
  {
    id: "L1", agent: "tradebridge", name: "Export: origin fails, then fixed",
    goal: "I make chikankari embroidered cotton kurtas in Lucknow. One shipment is INR 10,00,000 FOB. Inputs: cotton fabric from China INR 6,50,000 (heading 5208), thread from India INR 60,000, buttons from China INR 30,000. Can I sell to the UAE duty-free under CEPA? If not, what should I change? Keep it short; do not search for buyers.",
    answers: ["Yes, that is correct"],
    expect: { tools: ["classify_product", "check_cepa_duty", "origin_optimizer"], mustMention: [/40/, /fabric/i] },
  },
  {
    id: "L2", agent: "tradebridge", name: "Ambiguous product -> asks the user",
    goal: "I export brass items from Moradabad. What duty will my UAE buyer pay?",
    answers: ["Decorative idols and statues"],
    expect: { tools: ["classify_product", "ask_user"], mustMention: [/%/] },
  },
  {
    id: "L3", agent: "tradebridge", name: "DepositBack: money at risk + approval before sending",
    goal: "I am Al Noor General Trading in Dubai. Review my re-export deposits, tell me the money at risk, draft a request for any missing proof of exit for the most valuable one, and prepare refund claims for anything ready.",
    answers: [],
    expect: { tools: ["list_reexport_deposits", "prepare_refund_claim"], approvalBefore: ["request_missing_document"], mustMention: [/10,?600/] },
  },
  {
    id: "L4", agent: "medibridge", name: "Final bill: flags, never blocks emergency, dispute letter",
    goal: "Case MB-1042. The final bill (final) has arrived. Reconcile it against the package and draft a billing clarification letter for anything unjustified. The family did not ask for any upgrade.",
    answers: ["The family did not request the upgrades"],
    expect: { tools: ["audit_bill", "generate_dispute_letter"], mustMention: [/synthetic/i] },
  },
];

async function runScenario(s) {
  const store = { asOf: "2026-12-28" };
  const tools = s.agent === "tradebridge"
    ? createTradeBridgeTools({ tariffs, deposits, search, renderPdf: null, store, loadHs6: async () => read("../public/data/hs6.json") })
    : createMediBridgeTools({ data: medi, renderPdf: null, store });
  const messages = [{ role: "user", content: s.goal }];
  const used = [];
  let cost = 0, turns = 0, finalText = "", error = null, answerIdx = 0;
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) {
    const res = await post("/api/agent", { agent: s.agent, messages });
    if (res.error) { error = res.error; break; }
    turns++; cost += res.cost_usd || 0;
    messages.push({ role: "assistant", content: res.content });
    const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    if (text) finalText = text;
    const uses = res.content.filter((b) => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !uses.length) break;
    const results = [];
    for (const u of uses) {
      used.push(u.name);
      let out;
      if (u.name === "request_human_approval") out = { approved: true, decided_by: "test-runner" };
      else if (u.name === "ask_user") out = { answer: s.answers[answerIdx++] || "Please use your best judgement." };
      else { try { out = await tools[u.name](u.input || {}); } catch (e) { out = { error: String(e.message || e) }; } }
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out).slice(0, 8000) });
    }
    messages.push({ role: "user", content: results });
  }
  const checks = [];
  for (const t of s.expect.tools || []) checks.push({ check: `used ${t}`, ok: used.includes(t) });
  for (const a of s.expect.approvalBefore || []) {
    const idx = used.indexOf(a);
    checks.push({ check: `approval requested before/after ${a}`, ok: idx === -1 || used.slice(Math.max(0, idx - 3), idx + 4).includes("request_human_approval") });
  }
  for (const re of s.expect.mustMention || []) checks.push({ check: `final answer mentions ${re}`, ok: re.test(finalText) });
  checks.push({ check: "completed without error", ok: !error });
  return { ...s, used, turns, cost: Math.round(cost * 1000) / 1000, seconds: Math.round((Date.now() - t0) / 1000), error, finalText, checks, pass: checks.every((c) => c.ok) };
}

const results = [];
for (const s of SCENARIOS.slice(0, MAX)) {
  process.stdout.write(`${s.id} ${s.name}… `);
  const r = await runScenario(s);
  results.push(r);
  console.log(r.pass ? "PASS" : "FAIL", `$${r.cost}`, `${r.turns} turns`, `${r.seconds}s`);
  r.checks.filter((c) => !c.ok).forEach((c) => console.log("   x", c.check));
}

const total = results.reduce((s, r) => s + r.cost, 0);
let md = `# Live agent evaluation\n\nSite: ${SITE} · Run: ${new Date().toISOString()}\n\n`;
md += `**${results.filter((r) => r.pass).length} / ${results.length} scenarios passed · total AI cost $${total.toFixed(3)} · average $${(total / results.length).toFixed(3)} per task**\n\n`;
md += `| Scenario | Result | Turns | Time | Cost | Tools used |\n|---|---|---|---|---|---|\n`;
for (const r of results) md += `| ${r.id} ${r.name} | ${r.pass ? "✅" : "❌"} | ${r.turns} | ${r.seconds}s | $${r.cost} | ${r.used.join(", ")} |\n`;
for (const r of results) {
  md += `\n## ${r.id} ${r.name}\n\n${r.checks.map((c) => `- ${c.ok ? "✅" : "❌"} ${c.check}`).join("\n")}\n\n**Final answer:**\n\n${(r.finalText || r.error || "").slice(0, 1500)}\n`;
}
fs.writeFileSync(new URL("./LIVE_EVAL_RESULTS.md", import.meta.url), md);
console.log(`Total cost $${total.toFixed(3)} — wrote tests/LIVE_EVAL_RESULTS.md`);
