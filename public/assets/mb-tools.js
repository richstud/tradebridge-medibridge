import { compareHospitals, buildPackage, coverOptions } from "./care-tools.js";
// MediBridge Bill-Shock Guardian tools. Pure logic (no DOM) for unit tests.

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getCase(data, caseId) {
  const c = data.cases[caseId];
  if (!c) return { error: `Case ${caseId} not found` };
  const proc = data.procedures[c.procedure_key];
  return {
    case_id: caseId,
    patient: c.patient,
    from: c.from,
    procedure: proc?.name,
    hospital: c.hospital,
    family_contact: c.family_contact,
    family_language: c.family_language,
    currency: c.currency,
    package: c.package,
    available_bills: Object.keys(c.bills),
    data_status: "SYNTHETIC case data",
  };
}

export function riskAdjustedEstimate(data, caseId, runs = 5000) {
  const c = data.cases[caseId];
  if (!c) return { error: `Case ${caseId} not found` };
  const proc = data.procedures[c.procedure_key];
  const rnd = mulberry32(42);
  const totals = [];
  for (let i = 0; i < runs; i++) {
    let t = c.package.price;
    for (const a of proc.addons) {
      if (rnd() < a.probability) t += a.cost_usd[0] + rnd() * (a.cost_usd[1] - a.cost_usd[0]);
    }
    totals.push(t);
  }
  totals.sort((a, b) => a - b);
  const pct = (p) => Math.round(totals[Math.floor(p * (runs - 1))]);
  const expected = Math.round(totals.reduce((s, x) => s + x, 0) / runs);
  const ranked = proc.addons
    .map((a) => ({ ...a, expected_usd: Math.round(a.probability * ((a.cost_usd[0] + a.cost_usd[1]) / 2)) }))
    .sort((a, b) => b.expected_usd - a.expected_usd);
  return {
    case_id: caseId,
    currency: c.currency,
    quoted_package: c.package.price,
    written_cap: c.package.cap ?? null,
    expected_final: expected,
    p50: pct(0.5),
    p90: pct(0.9),
    chance_above_cap_percent: c.package.cap ? Math.round((totals.filter((x) => x > c.package.cap).length / runs) * 100) : null,
    suggested_contingency: Math.max(0, pct(0.9) - c.package.price),
    top_cost_risks: ranked.slice(0, 5).map((a) => ({ item: a.item, likelihood_percent: Math.round(a.probability * 100), range: a.cost_usd, clinical: a.clinical })),
    questions_to_ask_before_travel: proc.pre_travel_questions,
    method: `Simulation of ${runs} cases using add-on frequencies (illustrative assumptions).`,
    data_status: "SYNTHETIC assumptions",
  };
}

export function loadBill(data, caseId, billId) {
  const c = data.cases[caseId];
  if (!c) return { error: `Case ${caseId} not found` };
  const b = c.bills[billId];
  if (!b) return { error: `Bill ${billId} not found. Available: ${Object.keys(c.bills).join(", ")}` };
  return { case_id: caseId, bill_id: billId, currency: c.currency, lines: b.lines, total: b.lines.reduce((s, l) => s + l.amount, 0), data_status: "SYNTHETIC bill" };
}

export function auditBill(data, caseId, billId) {
  const c = data.cases[caseId];
  if (!c) return { error: `Case ${caseId} not found` };
  const b = c.bills[billId];
  if (!b) return { error: `Bill ${billId} not found` };
  const pkg = c.package;
  const included = new Map(pkg.includes.map((i) => [i.code, i]));
  const lines = [];

  for (const l of b.lines) {
    const out = { line_id: l.line_id, description: l.description, amount: l.amount };
    const base = l.code.split("-")[0];
    const isDoctor = /surgeon|doctor|physician/i.test(l.ordered_by || "");

    if (l.code === "PKG") {
      out.category = "in_package";
      out.action = "None";
    } else if (pkg.rates[l.code] != null) {
      // Rate-card item (ICU, WARD, PHYSIO): check included quantity and agreed rate
      const rate = pkg.rates[l.code];
      const qty = l.quantity || 1;
      const unit = l.amount / qty;
      const incQty = (included.get(l.code)?.quantity || 0);
      const isTopUp = /additional|extra/i.test(l.description);
      const chargeableQty = isTopUp ? qty : Math.max(0, qty - incQty);
      const fair = chargeableQty * rate;
      out.agreed_rate = rate;
      out.billed_unit_price = Math.round(unit * 100) / 100;
      if (!isTopUp && incQty > 0 && qty > 0) out.included_quantity_charged_again = Math.min(qty, incQty);
      out.overcharge = Math.max(0, Math.round(l.amount - fair));
      if (l.urgent) {
        out.category = "emergency_inform_only";
        out.action = "Never blocked. Inform family; ask the doctor to note the reason on the record.";
      } else {
        out.category = "outside_package_needs_approval";
        out.action = isDoctor ? "Ask the treating doctor if this is urgent, then family approval." : "Family approval needed.";
      }
      if (out.overcharge > 0) out.category += "+rate_or_quantity_dispute";
    } else if (included.has(l.code) || included.has(base)) {
      out.category = "duplicate_of_package_item";
      out.action = `Already included in the package (${(included.get(l.code) || included.get(base)).item}). Dispute.`;
      out.overcharge = l.amount;
    } else if (l.urgent) {
      out.category = "emergency_inform_only";
      out.action = "Never blocked. Inform family; ask the doctor to note the reason on the record.";
    } else if (isDoctor) {
      out.category = "outside_package_ask_doctor";
      out.action = "Ask the treating doctor whether it is urgent; family approval if not.";
    } else if (/upgrade|deluxe|premium/i.test(l.description)) {
      out.category = "outside_package_needs_approval";
      out.action = l.requested_by && !/not recorded/i.test(l.requested_by) ? "Confirm the family requested it." : "No record the family requested this upgrade. Needs approval or dispute.";
    } else {
      out.category = "not_in_package_no_basis";
      out.action = "Not in the package and no clinical order. Ask the hospital to justify or remove.";
      out.overcharge = l.amount;
    }
    lines.push(out);
  }

  const billed = lines.reduce((s, l) => s + l.amount, 0);
  const sumCat = (re) => lines.filter((l) => re.test(l.category)).reduce((s, l) => s + l.amount, 0);
  const overcharges = lines.reduce((s, l) => s + (l.overcharge || 0), 0);
  return {
    case_id: caseId,
    bill_id: billId,
    currency: c.currency,
    package_price: pkg.price,
    written_cap: pkg.cap,
    billed_total: billed,
    overrun_vs_package: billed - pkg.price,
    overrun_vs_cap: pkg.cap ? billed - pkg.cap : null,
    emergency_inform_only: sumCat(/^emergency/),
    needs_family_decision: sumCat(/needs_approval|ask_doctor/),
    likely_disputable: overcharges,
    lines,
    data_status: "SYNTHETIC bill",
  };
}

export function createMediBridgeTools({ data, care, rates, renderPdf, store, sendLead }) {
  store.decisions = store.decisions || {};
  const pick = (i) => Object.fromEntries(["companions", "attendant", "cover", "accommodation", "food", "flights", "visa_help"].filter((k) => i[k] !== undefined).map((k) => [k, i[k]]));
  return {
    find_treatment_options: async (i) => {
      const r = compareHospitals(care, { procedure: i.procedure, home_country: i.home_country, destination: i.destination || "any", options: pick(i), rates, limit: 8 });
      return r;
    },
    build_care_package: async (i) => buildPackage(care, { hospital_id: i.hospital_id, procedure: i.procedure, home_country: i.home_country, options: pick(i), rates }),
    get_cover_options: async (i) => coverOptions(care, { ...i, rates }),
    request_callback: async (i) => {
      if (!sendLead) return { status: "recorded (test mode)", reference: "CB-TEST" };
      const r = await sendLead("callback", { name: i.name, phone: i.phone, time: i.best_time || "Any", language: i.language || "English", notes: i.summary || "", consent: "given via agent after approval" });
      return r.ok ? { status: "call-back requested", reference: r.reference } : { error: r.error || "could not request call-back" };
    },
    get_case: async ({ case_id }) => getCase(data, case_id),
    build_risk_adjusted_estimate: async ({ case_id }) => riskAdjustedEstimate(data, case_id),
    load_bill: async ({ case_id, bill_id }) => loadBill(data, case_id, bill_id),
    audit_bill: async ({ case_id, bill_id }) => auditBill(data, case_id, bill_id),
    notify_family: async (msg) => {
      store.messages = store.messages || [];
      store.messages.push({ ...msg, at: new Date().toISOString() });
      return { recorded: true, status: "message recorded (prototype does not send)" };
    },
    record_decision: async ({ case_id, line_id, decision, note }) => {
      store.decisions[`${case_id}:${line_id}`] = { decision, note: note || "", at: new Date().toISOString() };
      return { recorded: true, line_id, decision };
    },
    generate_dispute_letter: async ({ case_id, line_ids, reason_summary }) => {
      const c = data.cases[case_id];
      if (!c) return { error: `Case ${case_id} not found` };
      const bill = c.bills.final || Object.values(c.bills).pop();
      const audit = auditBill(data, case_id, c.bills.final ? "final" : Object.keys(c.bills).pop());
      const chosen = audit.lines.filter((l) => line_ids.includes(l.line_id));
      if (!chosen.length) return { error: "None of those line ids are on the bill." };
      const model = {
        case_id,
        patient: c.patient,
        hospital: c.hospital,
        currency: c.currency,
        reason_summary,
        lines: chosen.map((l) => ({ line_id: l.line_id, description: l.description, amount: l.amount, disputed: l.overcharge || l.amount, reason: l.action })),
        total_disputed: chosen.reduce((s, l) => s + (l.overcharge || l.amount), 0),
        date: new Date().toISOString().slice(0, 10),
        bill_total: bill.lines.reduce((s, l) => s + l.amount, 0),
      };
      const docs = renderPdf ? await renderPdf("dispute_letter", model) : [];
      store.documents = [...(store.documents || []), ...docs];
      return { generated: docs.map((d) => d.name), total_disputed: model.total_disputed, status: "letter drafted, not sent" };
    },
  };
}
