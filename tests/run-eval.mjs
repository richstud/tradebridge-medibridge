// Runs the deterministic evaluation set and writes tests/EVAL_RESULTS.md
import fs from "node:fs";
import * as tb from "../public/assets/tb-tools.js";
import * as mb from "../public/assets/mb-tools.js";
import { CASES } from "./eval-cases.mjs";

const T = JSON.parse(fs.readFileSync(new URL("../public/data/tariffs.json", import.meta.url)));
const D = JSON.parse(fs.readFileSync(new URL("../public/data/deposits.json", import.meta.url)));
const M = JSON.parse(fs.readFileSync(new URL("../public/data/medibridge.json", import.meta.url)));
const H = JSON.parse(fs.readFileSync(new URL("../public/data/hs6.json", import.meta.url)));
const AS_OF = "2026-12-28";
const audit = mb.auditBill(M, "MB-1042", "final");

function check(c) {
  const e = c.expect;
  switch (c.tool) {
    case "classify": {
      const r = tb.classifyProduct(T, c.input);
      const top = r.candidates[0]?.hs_code;
      const ok = (e.none ? r.candidates.length === 0 : e.top ? top === e.top : true) && r.needs_confirmation === e.confirm;
      return { ok, got: `${top || "none"} (confirm=${r.needs_confirmation})` };
    }
    case "duty": {
      const r = tb.checkCepaDuty(T, c.input);
      const ok = r.found === e.found && (e.saving == null || r.duty_saving_percent === e.saving);
      return { ok, got: r.found ? `saving ${r.duty_saving_percent}%` : "not found" };
    }
    case "origin": {
      const r = tb.originOptimizer(T, c.input);
      let ok = r.qualifies === e.qualifies;
      if (e.rvc != null) ok = ok && r.current_rvc_percent === e.rvc;
      if (e.ctsh_fail) ok = ok && r.passes_tariff_shift === false;
      if (e.fixed_by) ok = ok && (r.suggestions || []).some((s) => s.change.includes(e.fixed_by) && s.qualifies_after_change);
      return { ok, got: `qualifies=${r.qualifies}${r.current_rvc_percent != null ? ` rvc=${r.current_rvc_percent}%` : ""}` };
    }
    case "buyer": {
      const r = tb.buyerSafetyCheck(c.input[0], c.input[1]);
      return { ok: r.risk_level === e.risk, got: r.risk_level };
    }
    case "deposit": {
      const r = tb.computeDeposits(D, AS_OF).bills.find((b) => b.boe_number === c.input);
      return { ok: r?.status === e.status, got: r?.status };
    }
    case "claim": {
      const r = tb.buildClaimPack(D, AS_OF, c.input);
      return { ok: e.blocked ? !!r.error : !r.error, got: r.error ? "blocked" : "allowed" };
    }
    case "audit": {
      const l = audit.lines.find((x) => x.line_id === c.input);
      let ok = l?.category === e.cat;
      if (e.overcharge != null) ok = ok && l.overcharge === e.overcharge;
      return { ok, got: `${l?.category}${l?.overcharge ? ` (over ${l.overcharge})` : ""}` };
    }
    case "hssearch": {
      const r = tb.searchHsCodes(H, c.input, 3);
      const codes = r.results.map((x) => x.hs_code);
      const ok = e.top ? codes[0] === e.top : codes.includes(e.in3);
      return { ok, got: codes.join(", ") || "none" };
    }
    case "dutyest": {
      const r = tb.checkCepaDuty(T, c.input, H);
      return { ok: !!r.estimated === e.estimated && r.duty_saving_percent === e.saving, got: `estimated=${!!r.estimated} saving=${r.duty_saving_percent}` };
    }
    case "estimate": {
      const r = mb.riskAdjustedEstimate(M, c.input);
      return { ok: (r.p90 > r.written_cap) === e.p90_above_cap, got: `P50 ${r.p50}, P90 ${r.p90}, cap ${r.written_cap}` };
    }
  }
  return { ok: false, got: "unknown tool" };
}

const rows = CASES.map((c) => ({ ...c, ...check(c) }));
const pass = rows.filter((r) => r.ok).length;
const byArea = {};
for (const r of rows) {
  byArea[r.area] ||= { pass: 0, total: 0 };
  byArea[r.area].total++;
  if (r.ok) byArea[r.area].pass++;
}

let mdOut = `# Evaluation results\n\nRun date: ${new Date().toISOString().slice(0, 10)} · Evaluation date for deadlines: ${AS_OF}\n\n`;
mdOut += `**${pass} / ${rows.length} cases passed (${Math.round((pass / rows.length) * 100)}%).**\n\n| Area | Passed |\n|---|---|\n`;
for (const [a, v] of Object.entries(byArea)) mdOut += `| ${a} | ${v.pass} / ${v.total} |\n`;
mdOut += `\n| Case | Area | Input | Expected | Got | Result |\n|---|---|---|---|---|---|\n`;
for (const r of rows) {
  const inp = typeof r.input === "string" ? r.input : JSON.stringify(r.input).slice(0, 70) + "…";
  mdOut += `| ${r.id} | ${r.area} | ${inp.replace(/\|/g, "/")} | ${JSON.stringify(r.expect).replace(/\|/g, "/")} | ${String(r.got).replace(/\|/g, "/")} | ${r.ok ? "✅" : "❌"} |\n`;
}
fs.writeFileSync(new URL("./EVAL_RESULTS.md", import.meta.url), mdOut);
console.log(`${pass}/${rows.length} passed`);
rows.filter((r) => !r.ok).forEach((r) => console.log("FAIL", r.id, r.area, "expected", JSON.stringify(r.expect), "got", r.got));
