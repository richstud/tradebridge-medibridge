import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as tb from "../public/assets/tb-tools.js";
import * as mb from "../public/assets/mb-tools.js";

const T = JSON.parse(fs.readFileSync(new URL("../public/data/tariffs.json", import.meta.url)));
const D = JSON.parse(fs.readFileSync(new URL("../public/data/deposits.json", import.meta.url)));
const M = JSON.parse(fs.readFileSync(new URL("../public/data/medibridge.json", import.meta.url)));

test("classify: clear product gets a confident match", () => {
  const r = tb.classifyProduct(T, "chikankari embroidered cotton kurtas for women");
  assert.equal(r.candidates[0].hs_code, "621142");
  assert.equal(r.needs_confirmation, false);
});

test("classify: ambiguous product needs confirmation", () => {
  const r = tb.classifyProduct(T, "brass items");
  assert.equal(r.needs_confirmation, true);
  assert.ok(r.candidates.length >= 2);
});

test("classify: unknown product returns no candidates", () => {
  const r = tb.classifyProduct(T, "industrial lithium batteries");
  assert.equal(r.candidates.length, 0);
  assert.equal(r.needs_confirmation, true);
});

test("cepa duty: known line and unknown line", () => {
  assert.equal(tb.checkCepaDuty(T, "6211.42").duty_saving_percent, 5);
  assert.equal(tb.checkCepaDuty(T, "999999").found, false);
});

test("origin optimizer: fails at 32% RVC and suggests switching fabric", () => {
  const r = tb.originOptimizer(T, {
    hs_code: "621142", fob_value_inr: 1000000,
    materials: [
      { name: "Cotton fabric", origin: "China", value_inr: 650000, hs_heading: "5208" },
      { name: "Thread", origin: "India", value_inr: 60000 },
      { name: "Buttons", origin: "China", value_inr: 30000 },
    ],
  });
  assert.equal(r.current_rvc_percent, 32);
  assert.equal(r.qualifies, false);
  assert.match(r.suggestions[0].change, /Cotton fabric/);
  assert.equal(r.suggestions[0].qualifies_after_change, true);
  assert.ok(r.duty_at_stake_per_shipment_aed > 2000);
});

test("origin optimizer: UAE fabric counts as originating (cumulation)", () => {
  const r = tb.originOptimizer(T, {
    hs_code: "621142", fob_value_inr: 1000000,
    materials: [{ name: "Cotton fabric", origin: "UAE", value_inr: 650000 }],
  });
  assert.equal(r.qualifies, true);
});

test("origin optimizer: same-heading input triggers tariff-shift warning", () => {
  const r = tb.originOptimizer(T, {
    hs_code: "621142", fob_value_inr: 1000000,
    materials: [{ name: "Semi-finished kurtas", origin: "Bangladesh", value_inr: 100000, hs_heading: "6211" }],
  });
  assert.equal(r.passes_tariff_shift, false);
});

test("buyer safety: free email and scam mentions => high risk", () => {
  const r = tb.buyerSafetyCheck({ company_name: "X Trading", email: "x@gmail.com" }, [{ title: "X Trading scam", snippet: "complaint" }]);
  assert.equal(r.risk_level, "high");
});

test("buyer safety: clean buyer => low risk", () => {
  const r = tb.buyerSafetyCheck({ company_name: "Good LLC", website: "good.ae", email: "a@good.ae", first_order: false }, [{ title: "Good LLC Dubai", snippet: "wholesale" }]);
  assert.equal(r.risk_level, "low");
});

test("depositback: statuses and totals are computed", () => {
  const r = tb.computeDeposits(D, "2026-12-28");
  const by = Object.fromEntries(r.bills.map((b) => [b.boe_number, b.status]));
  assert.equal(by["IRE-2026-104502"], "READY TO CLAIM");
  assert.equal(by["IRE-2026-104533"], "EXPIRING SOON - NOT YET EXPORTED");
  assert.equal(by["IRE-2026-104611"], "EXPIRED - PENALTY RUNNING");
  assert.equal(r.totals.ready_to_claim_aed, 10600);
  assert.ok(r.totals.money_at_risk_aed > 30000);
});

test("depositback: claim pack only when ready", () => {
  assert.ok(tb.buildClaimPack(D, "2026-12-28", "IRE-2026-104471").error);
  assert.equal(tb.buildClaimPack(D, "2026-12-28", "IRE-2026-104502").refund_requested_aed, 10600);
});

test("medibridge: estimate gives a range above the quote", () => {
  const r = mb.riskAdjustedEstimate(M, "MB-1042");
  assert.ok(r.p50 >= r.quoted_package);
  assert.ok(r.p90 > r.p50);
  assert.ok(r.questions_to_ask_before_travel.length >= 5);
});

test("medibridge: audit classifies every final-bill line", () => {
  const r = mb.auditBill(M, "MB-1042", "final");
  const cat = Object.fromEntries(r.lines.map((l) => [l.line_id, l.category]));
  assert.equal(cat.F1, "in_package");
  assert.equal(cat.F2, "emergency_inform_only");
  assert.equal(cat.F5, "duplicate_of_package_item");
  assert.match(cat.F9, /rate_or_quantity_dispute/);
  assert.equal(cat.F10, "not_in_package_no_basis");
  assert.equal(r.billed_total, 8325);
});

test("medibridge: emergency lines are never marked for dispute", () => {
  const r = mb.auditBill(M, "MB-1042", "final");
  for (const l of r.lines.filter((x) => x.category.startsWith("emergency"))) assert.ok(!l.overcharge);
});
