import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as c from "../public/assets/care-tools.js";

const D = JSON.parse(fs.readFileSync(new URL("../public/data/care.json", import.meta.url)));
const R = D.fallback_rates_per_usd;

test("network: 30 hospitals across 6 countries", () => {
  assert.equal(D.hospitals.length, 30);
  assert.equal(new Set(D.hospitals.map((h) => h.country)).size, 6);
});

test("compare: results sorted by all-in total, best flagged", () => {
  const r = c.compareHospitals(D, { procedure: "knee_replacement", home_country: "GB", rates: R });
  for (let i = 1; i < r.results.length; i++) assert.ok(r.results[i].all_in_total >= r.results[i - 1].all_in_total);
  assert.equal(r.best.rank, 1);
  assert.equal(r.currency, "GBP");
  assert.ok(r.saving_vs_best_at_home > 0);
});

test("package: lines add up to the total", () => {
  const p = c.buildPackage(D, { hospital_id: "IN-1", procedure: "knee_replacement", home_country: "GB", rates: { USD: 1, GBP: 1 }, options: { companions: 2, attendant: true, cover: "plus" } });
  assert.equal(p.lines.reduce((s, l) => s + l.usd, 0), p.total_usd);
  assert.equal(p.travellers, 3);
  assert.ok(p.lines.some((l) => l.group === "Care"));
  assert.ok(p.cover && p.cover.covered_up_to_usd > 0);
});

test("package: self-arranged options remove those lines", () => {
  const p = c.buildPackage(D, { hospital_id: "IN-1", procedure: "knee_replacement", home_country: "GB", rates: R, options: { accommodation: "self", food: "self", flights: "self", local_transport: "self", cover: "none", companions: 0 } });
  const groups = p.lines.map((l) => l.group);
  for (const g of ["Stay", "Food", "Travel", "Local transport", "Bill-shock cover"]) assert.ok(!groups.includes(g), g);
  assert.ok(p.not_covered_note);
});

test("package: home-country treatment has no flights or visa", () => {
  const p = c.buildPackage(D, { hospital_id: "GB-1", procedure: "knee_replacement", home_country: "GB", rates: R });
  assert.ok(!p.lines.some((l) => l.group === "Travel" || l.group === "Visa"));
});

test("kidney transplant: compliance note and donor travels", () => {
  const r = c.compareHospitals(D, { procedure: "kidney_transplant", home_country: "AE", rates: R });
  assert.match(r.compliance, /living related donor/i);
  const p = c.buildPackage(D, { hospital_id: r.best.hospital_id, procedure: "kidney_transplant", home_country: "AE", rates: R, options: { companions: 1 } });
  assert.equal(p.travellers, 3);
  assert.equal(p.donor_included, true);
});

test("cover: higher plans cost more and cover more", () => {
  const o = c.coverOptions(D, { hospital_id: "IN-1", procedure: "heart_bypass", home_country: "AE", rates: R });
  for (let i = 1; i < o.plans.length; i++) {
    assert.ok(o.plans[i].premium > o.plans[i - 1].premium);
    assert.ok(o.plans[i].covers_unforeseen_bills_up_to >= o.plans[i - 1].covers_unforeseen_bills_up_to);
  }
});

test("currency: totals scale with the exchange rate", () => {
  const a = c.buildPackage(D, { hospital_id: "IN-2", procedure: "cataract", home_country: "FR", rates: { EUR: 1 } });
  const b = c.buildPackage(D, { hospital_id: "IN-2", procedure: "cataract", home_country: "FR", rates: { EUR: 2 } });
  assert.ok(Math.abs(b.total - 2 * a.total) <= a.lines.length);
});
