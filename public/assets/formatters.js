// Human-readable result cards for each tool. Return HTML, or null to use the default summary.
const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = (x) => Number(x || 0).toLocaleString("en-US");
const badge = (text, tone) => `<span class="badge badge-${tone}">${e(text)}</span>`;
const tone = (status) => /READY|in_package|low/i.test(status) ? "ok" : /EXPIRED|URGENT|dispute|no_basis|duplicate|high/i.test(status) ? "bad" : /EXPIRING|MISSING|approval|ask_doctor|medium/i.test(status) ? "warn" : "neutral";
const flag = (s) => (/simulated|synthetic/i.test(s || "") ? badge("SIMULATED", "sim") : /verify/i.test(s || "") ? badge("VERIFY", "sim") : "");

export const TB_FORMAT = {
  classify_product: (o) => {
    if (!o.candidates?.length) return `<p>No match in the dataset. ${badge("needs confirmation", "warn")}</p>`;
    return `<table class="mini"><tr><th>HS code</th><th>Description</th><th>Confidence</th></tr>${o.candidates.map((c) => `<tr><td>${e(c.hs_code)}</td><td>${e(c.description)}</td><td>${Math.round(c.confidence * 100)}%</td></tr>`).join("")}</table>
      <p>${o.needs_confirmation ? badge("Low confidence — will ask you", "warn") : badge("Confident match", "ok")} ${flag(o.data_status)}</p>`;
  },
  search_hs_codes: (o) => o.results?.length
    ? `<table class="mini"><tr><th>HS code</th><th>Official description</th></tr>${o.results.slice(0, 6).map((r) => `<tr><td>${e(r.hs_code)}</td><td>${e(r.description)}</td></tr>`).join("")}</table><p class="muted">Searched ${n(o.total_matches)} matches in 5,613 HS codes for: ${e((o.searched_terms || []).join(", "))}</p>`
    : `<p>No matching HS codes for "${e(o.query)}".</p>`,
  lookup_hs_code: (o) => o.valid ? `<p>${badge("Valid HS code", "ok")} <b>${e(o.hs_code)}</b> — ${e(o.description)}</p>` : `<p>${badge("Not a valid code", "bad")} ${e(o.hs_code)}</p>`,
  check_cepa_duty: (o) => o.found
    ? `<p><b>${e(o.hs_code)}</b> ${e(o.description)}</p><p>UAE duty today: <b>${o.uae_mfn_duty_percent}%</b> → with CEPA origin: <b>${o.cepa_duty_percent_for_indian_origin}%</b> · saves <b>AED ${n(o.saving_per_100000_aed_cif)}</b> per AED 100,000 of goods</p><p class="muted">Rule of origin: ${e(JSON.stringify(o.rule_of_origin))}</p>${o.estimated ? `<p>${badge("ESTIMATED — general rule", "warn")} <span class="muted">${e(o.note)}</span></p>` : ""}<p>${flag(o.data_status)}</p>`
    : `<p>${e(o.message)}</p>`,
  origin_optimizer: (o) => {
    if (o.error) return null;
    if (o.current_rvc_percent == null) return `<p>${o.qualifies ? badge("Qualifies", "ok") : badge("Does not qualify", "bad")} ${e(o.rule)} — ${e(o.reason)}</p>`;
    const bar = Math.min(100, Math.max(0, o.current_rvc_percent));
    return `<p>${o.qualifies ? badge("Qualifies for CEPA duty-free", "ok") : badge("Does not qualify yet", "bad")} ${flag(o.data_status)}</p>
      <div class="meter"><div class="meter-fill ${o.qualifies ? "ok" : "bad"}" style="width:${bar}%"></div><div class="meter-mark" style="left:40%"></div></div>
      <p class="muted">Indian/UAE value content: <b>${o.current_rvc_percent}%</b> (needs 40%) · Duty at stake per shipment: <b>AED ${n(o.duty_at_stake_per_shipment_aed)}</b></p>
      ${(o.suggestions || []).map((s) => `<p>➜ ${e(s.change)} → <b>${s.new_rvc_percent}%</b> ${s.qualifies_after_change ? badge("qualifies", "ok") : ""}</p>`).join("")}
      ${o.alternative ? `<p class="muted">${e(o.alternative)}</p>` : ""}
      ${(o.tariff_shift_warnings || []).map((w) => `<p>${badge("check", "warn")} ${e(w)}</p>`).join("")}`;
  },
  search_uae_buyers: (o) => `<ul class="compact">${(o.results || []).slice(0, 6).map((r) => `<li><a href="${e(r.url)}" target="_blank" rel="noopener">${e(r.title)}</a><br/><span class="muted">${e(r.snippet).slice(0, 140)}</span></li>`).join("")}</ul>`,
  buyer_safety_check: (o) => `<p><b>${e(o.company_name)}</b> ${badge(`Risk: ${o.risk_level}`, tone(o.risk_level))}</p>${o.flags.length ? `<ul class="compact">${o.flags.map((f) => `<li>${e(f)}</li>`).join("")}</ul>` : "<p class='muted'>No warning signs found.</p>"}<p>Payment terms: ${e(o.suggested_payment_terms)}</p>`,
  list_reexport_deposits: (o) => `<div class="kpis"><div><b>AED ${n(o.totals.deposits_aed)}</b><span>deposits held</span></div><div class="bad"><b>AED ${n(o.totals.money_at_risk_aed)}</b><span>at risk (worst case)</span></div><div class="ok"><b>AED ${n(o.totals.ready_to_claim_aed)}</b><span>ready to claim</span></div></div>
    <table class="mini"><tr><th>Bill of entry</th><th>Goods</th><th>Deposit</th><th>Status</th><th>Next action</th></tr>${o.bills.map((b) => `<tr><td>${e(b.boe_number)}</td><td>${e(b.goods)}</td><td>AED ${n(b.deposit_aed)}</td><td>${badge(b.status, tone(b.status))}</td><td>${e(b.next_action)}</td></tr>`).join("")}</table><p>${flag(o.data_status)} <span class="muted">As of ${e(o.as_of)}</span></p>`,
  check_exit_proof: (o) => o.error ? null : `<p><b>${e(o.boe_number)}</b> ${badge(o.status, tone(o.status))} · deadline ${e(o.deadline)}</p><ul class="compact">${o.documents.map((d) => `<li>${d.received ? "✅" : "❌"} ${e(d.document)} <span class="muted">— ${e(d.who_supplies)}</span></li>`).join("")}</ul>`,
  prepare_refund_claim: (o) => o.error ? null : `<p>${badge("Claim pack ready", "ok")} <b>AED ${n(o.refund_requested_aed)}</b> for ${e(o.boe_number)} · submit before ${e(o.submit_before)}</p><p class="muted">Prepared, not submitted.</p>`,
  generate_export_documents: (o) => `<p>${badge("Drafts generated", "ok")} ${(o.generated || []).map(e).join(", ")}</p><p class="muted">Invoice total: ${e(o.currency)} ${n(o.invoice_total)}</p>`,
  save_outreach_draft: (o) => `<p>${badge("Draft saved", "neutral")} not sent — see Outputs.</p>`,
  request_missing_document: (o) => `<p>${badge("Request drafted", "neutral")} not sent — see Outputs.</p>`,
};

export const MB_FORMAT = {
  find_treatment_options: (o) => o.error ? null : `${o.compliance ? `<p>${badge("Legal check", "warn")} ${e(o.compliance)}</p>` : ""}
    <p>Compared <b>${o.compared_hospitals}</b> hospitals in 6 countries · prices in ${e(o.currency)}${o.saving_vs_best_at_home ? ` · saves <b>${e(o.currency)} ${n(o.saving_vs_best_at_home)}</b> vs best at home` : ""}</p>
    <table class="mini"><tr><th>#</th><th>Hospital</th><th>Country</th><th>Treatment</th><th>All-in</th><th>Wait</th></tr>${o.results.slice(0, 6).map((r) => `<tr><td>${r.rank}</td><td>${e(r.hospital)}</td><td>${e(r.country)}</td><td>${n(r.treatment_price)}</td><td><b>${n(r.all_in_total)}</b>${r.rank === 1 ? " " + badge("best", "ok") : ""}</td><td>${r.wait_weeks}w</td></tr>`).join("")}</table><p>${flag(o.data_status)}</p>`,
  build_care_package: (o) => o.error ? null : `<p><b>${e(o.hospital.name)}</b>, ${e(o.hospital.city)} · ${o.trip_days} days · ${o.travellers} travelling</p>
    <table class="mini">${o.lines.map((l) => `<tr><td>${e(l.group)}</td><td>${e(l.item)}<br/><span class="muted">${e(l.note)}</span></td><td>${e(o.currency)} ${n(l.amount)}</td></tr>`).join("")}<tr><td></td><td><b>Total</b></td><td><b>${e(o.currency)} ${n(o.total)}</b></td></tr></table>
    <p>${o.cover ? badge(`Protected: ${o.cover.plan}`, "ok") : badge("No bill-shock cover", "warn")} ${flag(o.data_status)}</p>`,
  get_cover_options: (o) => o.error ? null : `<table class="mini"><tr><th>Plan</th><th>Premium</th><th>Covers unforeseen bills up to</th></tr>${o.plans.map((p) => `<tr><td>${e(p.name)}</td><td>${e(o.currency)} ${n(p.premium)}</td><td>${e(o.currency)} ${n(p.covers_unforeseen_bills_up_to)}</td></tr>`).join("")}</table><p class="muted">Hardship help: ${e(o.hardship_help.name)}</p><p>${flag(o.data_status)}</p>`,
  request_callback: (o) => o.error ? null : `<p>${badge("Call-back requested", "ok")} reference <b>${e(o.reference)}</b></p>`,
  get_case: (o) => o.error ? null : `<p><b>${e(o.patient)}</b> · ${e(o.procedure)} · ${e(o.hospital)}</p><p class="muted">Package ${e(o.currency)} ${n(o.package.price)} · written cap ${e(o.currency)} ${n(o.package.cap)} · family language ${e(o.family_language)}</p><p>${flag(o.data_status)}</p>`,
  build_risk_adjusted_estimate: (o) => o.error ? null : `<div class="kpis"><div><b>${e(o.currency)} ${n(o.quoted_package)}</b><span>quoted</span></div><div><b>${e(o.currency)} ${n(o.p50)}</b><span>likely (P50)</span></div><div class="bad"><b>${e(o.currency)} ${n(o.p90)}</b><span>bad case (P90)</span></div></div>
    <p>Chance of going above the written cap: <b>${o.chance_above_cap_percent}%</b> · keep a contingency of <b>${e(o.currency)} ${n(o.suggested_contingency)}</b></p>
    <table class="mini"><tr><th>Common extra charge</th><th>How often</th><th>Range</th></tr>${o.top_cost_risks.map((r) => `<tr><td>${e(r.item)}</td><td>${r.likelihood_percent}%</td><td>${n(r.range[0])}–${n(r.range[1])}</td></tr>`).join("")}</table><p>${flag(o.data_status)}</p>`,
  load_bill: (o) => o.error ? null : `<p>Bill <b>${e(o.bill_id)}</b>: ${o.lines.length} lines · total <b>${e(o.currency)} ${n(o.total)}</b> ${flag(o.data_status)}</p>`,
  audit_bill: (o) => o.error ? null : `<div class="kpis"><div><b>${e(o.currency)} ${n(o.billed_total)}</b><span>billed</span></div><div class="bad"><b>+${n(o.overrun_vs_package)}</b><span>over package</span></div><div class="ok"><b>${n(o.likely_disputable)}</b><span>likely disputable</span></div></div>
    <table class="mini"><tr><th>Line</th><th>Item</th><th>Amount</th><th>Finding</th></tr>${o.lines.map((l) => `<tr><td>${e(l.line_id)}</td><td>${e(l.description)}</td><td>${n(l.amount)}</td><td>${badge(l.category.replace(/_/g, " "), tone(l.category))}<br/><span class="muted">${e(l.action)}</span></td></tr>`).join("")}</table><p>${flag(o.data_status)}</p>`,
  notify_family: () => `<p>${badge("Message recorded", "neutral")} see Outputs.</p>`,
  record_decision: (o) => `<p>Line <b>${e(o.line_id)}</b>: ${badge(o.decision, tone(o.decision === "approved" ? "ok" : "warn"))}</p>`,
  generate_dispute_letter: (o) => o.error ? null : `<p>${badge("Letter drafted", "ok")} disputing <b>${n(o.total_disputed)}</b> · not sent</p>`,
};
