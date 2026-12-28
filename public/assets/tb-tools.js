// TradeBridge AI tools. Pure logic (no DOM) so they can be unit-tested in Node.
// The browser wires in: data, a search function, a PDF renderer and a run store.

const DAY = 86400000;
const FREE_EMAIL = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "aol.com", "proton.me", "protonmail.com", "icloud.com", "mail.com", "yandex.com"];

export const normHs = (hs) => String(hs || "").replace(/\D/g, "").slice(0, 6);

// Descriptive words that appear across many products. They count for less than
// product names, so "embroidered cushion covers" is not mistaken for a kurta.
// Craft and place names (chikan, Moradabad, Kanpur) say where goods are made, not what they are.
// (Found in testing: cases C10 and C15 — see tests/TESTING_LOG.md.)
const WEAK_WORDS = new Set([
  "cotton", "women", "embroidered", "printed", "metal", "household", "powder", "handicraft", "decor", "ornament", "grain", "milled", "garment", "ethnic wear", "home textile", "spice",
  "chikan", "chikankari", "moradabad", "kanpur", "agra", "jaipuri", "block print",
]);

export function classifyProduct(tariffs, description) {
  const text = ` ${String(description || "").toLowerCase()} `;
  const scored = tariffs.lines
    .map((l) => {
      const hits = l.keywords.filter((k) => text.includes(k.toLowerCase()));
      const strong = hits.filter((h) => !WEAK_WORDS.has(h)).length;
      const score = strong + (hits.length - strong) * 0.35;
      return { line: l, hits, strong, score };
    })
    .filter((s) => s.hits.length > 0)
    .sort((a, b) => b.score - a.score);

  const conf = (s) => (s.strong === 0 ? 0.45 : s.score >= 2 ? 0.9 : 0.8);
  const top = scored[0]?.score || 0;
  const tiedAtTop = scored.filter((s) => Math.abs(s.score - top) < 0.01).length > 1;
  const candidates = scored.slice(0, 3).map((s) => {
    let c = conf(s);
    if (tiedAtTop && Math.abs(s.score - top) < 0.01) c -= 0.15; // ambiguous between equal matches
    return {
      hs_code: s.line.hs_code,
      description: s.line.description,
      confidence: Math.round(c * 100) / 100,
      matched_on: s.hits,
    };
  });
  return {
    candidates,
    needs_confirmation: !candidates.length || candidates[0].confidence < 0.75,
    data_status: "verify: prototype tariff dataset",
  };
}

// ---- Full HS nomenclature search (5,613 six-digit subheadings) ----
const SYNONYMS = {
  chili: ["capsicum"], chilli: ["capsicum"], chillies: ["capsicum"], mirch: ["capsicum"], paprika: ["capsicum"],
  haldi: ["turmeric"], jeera: ["cumin"], dhania: ["coriander"], elaichi: ["cardamom"], laung: ["cloves"], saunf: ["fennel"],
  methi: ["fenugreek"], ajwain: ["seeds"], kalonji: ["seeds"], hing: ["asafoetida"],
  agarbatti: ["agarbatti"], incense: ["agarbatti"], dhoop: ["agarbatti"],
  ghee: ["milk", "fats"], paneer: ["cheese"], makhana: ["nuts"], atta: ["flour", "wheat"], besan: ["flour"],
  kurta: ["garments"], kurti: ["garments"], saree: ["fabrics", "woven"], sari: ["fabrics", "woven"], dupatta: ["shawls"],
  chappal: ["footwear"], jutti: ["footwear"], mojari: ["footwear"], rug: ["carpets"], durrie: ["carpets"],
  brass: ["copper"], idol: ["statuettes"], statue: ["statuettes"], diya: ["lamps"], jewelry: ["jewellery"], gold: ["gold", "precious metal"], silver: ["silver", "precious metal"],
  powder: ["ground"], powdered: ["ground"], basmati: ["rice", "milled"],
  pickle: ["vegetables", "preserved"], achar: ["vegetables", "preserved"], namkeen: ["food", "preparations"], papad: ["food", "preparations"],
};
// Form words describe a product's state, not what it is; they only break ties.
const GENERIC = new Set(["powder", "ground", "crushed", "dried", "dry", "whole", "red", "green", "black", "white", "stick", "sticks", "handmade", "hand", "raw", "cut", "sliced", "printed", "plain", "small", "large", "piece", "pieces", "set", "sets", "type", "milled", "precious metal"]);
const STOP = new Set(["the", "and", "for", "with", "from", "made", "india", "indian", "uae", "export", "item", "items", "product", "products", "our", "my", "pure", "best", "quality", "premium", "fresh", "new"]);

export function searchHsCodes(hs6, query, max = 8) {
  const words = String(query || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
  const terms = [...new Set(words.flatMap((w) => [w.replace(/(es|s)$/, ""), ...(SYNONYMS[w] || [])]))];
  if (!terms.length) return { query, results: [], message: "Give a product name or material." };
  const scored = [];
  const core = terms.filter((t) => !GENERIC.has(t));
  for (const [code, desc, heading] of hs6.codes) {
    const d = desc.toLowerCase(), h = heading.toLowerCase();
    let score = 0, coreHits = 0;
    for (const t of terms) {
      const g = GENERIC.has(t);
      if (d.includes(t)) { score += g ? 1 : 3; if (!g) coreHits++; }
      else if (h.includes(t)) { score += g ? 0.5 : 2; if (!g) coreHits++; }
    }
    if (core.length ? coreHits > 0 : score > 0) scored.push({ code, desc, heading, score, coreHits });
  }
  scored.sort((a, b) => b.coreHits - a.coreHits || b.score - a.score || a.desc.length - b.desc.length);
  return {
    query,
    searched_terms: terms,
    results: scored.slice(0, max).map((s) => ({ hs_code: s.code, description: s.desc, heading: s.heading })),
    total_matches: scored.length,
    source: "HS nomenclature, 6-digit (open data). Confirm the 8-digit ITC-HS code with DGFT or your customs broker.",
  };
}

export function lookupHsCode(hs6, hsCode) {
  const hs = normHs(hsCode);
  const row = hs6.codes.find((c) => c[0] === hs);
  if (!row) return { valid: false, hs_code: hs, message: "Not a valid 6-digit HS subheading. Use search_hs_codes." };
  return { valid: true, hs_code: hs, description: row[1], heading: row[2] };
}

export function checkCepaDuty(tariffs, hsCode, hs6) {
  const hs = normHs(hsCode);
  const line = tariffs.lines.find((l) => l.hs_code === hs);
  if (!line) {
    const known = hs6 ? lookupHsCode(hs6, hs) : null;
    if (known?.valid) {
      return {
        found: true,
        estimated: true,
        hs_code: hs,
        description: known.description,
        uae_mfn_duty_percent: 5,
        cepa_duty_percent_for_indian_origin: 0,
        duty_saving_percent: 5,
        saving_per_100000_aed_cif: 5000,
        rule_of_origin: tariffs._meta.general_rule_of_origin,
        cumulation: tariffs._meta.general_rule_of_origin.cumulation,
        note: "Estimated with the general rule: most goods pay 5% UAE duty (GCC common tariff), and most Indian-origin lines are duty-free under CEPA. Some lines are excluded or phased, and some foods are already 0%. Confirm this exact line in the official CEPA schedule (Indian Trade Portal / DGFT Trade Connect).",
        data_status: "verify: general rule, line not yet in the detailed dataset",
      };
    }
    return {
      found: false,
      hs_code: hs,
      message: "Not a valid HS code. Use search_hs_codes to find the right one.",
      general_rule: tariffs._meta.general_rule_of_origin,
    };
  }
  const saving = line.uae_mfn_percent - line.cepa_percent;
  return {
    found: true,
    hs_code: hs,
    description: line.description,
    uae_mfn_duty_percent: line.uae_mfn_percent,
    cepa_duty_percent_for_indian_origin: line.cepa_percent,
    duty_saving_percent: saving,
    saving_per_100000_aed_cif: Math.round((100000 * saving) / 100),
    rule_of_origin: line.rule_of_origin,
    cumulation: tariffs._meta.general_rule_of_origin.cumulation,
    note: line.note || null,
    data_status: line.verify ? "verify against official CEPA schedule" : "official",
  };
}

const ORIGINATING = ["india", "uae", "united arab emirates"];
const isOriginating = (origin) => ORIGINATING.includes(String(origin || "").trim().toLowerCase());

export function originOptimizer(tariffs, { hs_code, fob_value_inr, materials }) {
  const hs = normHs(hs_code);
  const line = tariffs.lines.find((l) => l.hs_code === hs);
  const rule = line?.rule_of_origin || tariffs._meta.general_rule_of_origin;
  const fob = Number(fob_value_inr) || 0;
  if (fob <= 0) return { error: "fob_value_inr must be greater than 0" };
  const mats = (materials || []).map((m) => ({ ...m, value_inr: Number(m.value_inr) || 0 }));

  if (rule.wholly_obtained) {
    const nonOrig = mats.filter((m) => !isOriginating(m.origin));
    return {
      hs_code: hs,
      rule: "Wholly obtained in India",
      qualifies: nonOrig.length === 0,
      reason: nonOrig.length ? `Contains non-originating inputs: ${nonOrig.map((m) => m.name).join(", ")}` : "All inputs are Indian or UAE origin.",
      data_status: "verify",
    };
  }

  const rvc = (list) => {
    const vnm = list.filter((m) => !isOriginating(m.origin)).reduce((s, m) => s + m.value_inr, 0);
    return Math.round(((fob - vnm) / fob) * 1000) / 10;
  };
  const heading = hs.slice(0, 4);
  const ctshRisk = mats.filter((m) => !isOriginating(m.origin) && m.hs_heading && normHs(m.hs_heading).slice(0, 4) === heading);
  const current = rvc(mats);
  const min = rule.rvc_min_percent ?? 40;
  const passesRvc = current >= min;
  const passesCtsh = ctshRisk.length === 0;

  // Duty value of qualifying, per shipment
  const rate = (line?.uae_mfn_percent ?? 5) - (line?.cepa_percent ?? 0);
  const cifAed = (fob * (1 + tariffs._meta.freight_insurance_uplift)) / tariffs._meta.inr_per_aed;
  const dutySavedAed = Math.round((cifAed * rate) / 100);

  const result = {
    hs_code: hs,
    rule: `RVC >= ${min}% and ${rule.tariff_shift || "CTSH"} (UAE inputs count as originating)`,
    current_rvc_percent: current,
    passes_value_content: passesRvc,
    passes_tariff_shift: passesCtsh,
    tariff_shift_warnings: ctshRisk.map((m) => `${m.name} (${m.origin}) is in the same heading ${heading}; confirm 6-digit subheading change.`),
    qualifies: passesRvc && passesCtsh,
    duty_saved_per_shipment_aed: passesRvc && passesCtsh ? dutySavedAed : 0,
    duty_at_stake_per_shipment_aed: dutySavedAed,
    suggestions: [],
    data_status: "verify: rule and rates from prototype dataset",
  };

  if (!passesRvc) {
    // Greedy: switch the largest non-originating inputs to Indian/UAE sources until RVC passes.
    const sorted = mats.filter((m) => !isOriginating(m.origin)).sort((a, b) => b.value_inr - a.value_inr);
    const working = mats.map((m) => ({ ...m }));
    for (const m of sorted) {
      const w = working.find((x) => x.name === m.name && x.origin === m.origin);
      w.origin = "UAE or India";
      const r = rvc(working.map((x) => (x.origin === "UAE or India" ? { ...x, origin: "India" } : x)));
      result.suggestions.push({
        change: `Source "${m.name}" from India or the UAE instead of ${m.origin}`,
        input_value_inr: m.value_inr,
        new_rvc_percent: r,
        qualifies_after_change: r >= min && passesCtsh,
      });
      if (r >= min) break;
    }
    const gap = Math.ceil(((min - current) / 100) * fob);
    result.value_gap_inr = gap;
    result.alternative = `Or add about INR ${gap.toLocaleString("en-IN")} of Indian value (e.g. more in-house finishing) per shipment.`;
  }
  return result;
}

export function buyerSafetyCheck({ company_name, website, email, first_order = true, order_value_inr = 0 }, searchResults = []) {
  const flags = [];
  let score = 0;
  const domain = String(email || "").split("@")[1]?.toLowerCase() || "";
  const site = String(website || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  if (!site) { flags.push("No company website provided"); score += 1; }
  if (domain && FREE_EMAIL.includes(domain)) { flags.push(`Uses a free email domain (${domain})`); score += 1; }
  if (domain && site && !FREE_EMAIL.includes(domain) && !site.endsWith(domain) && !domain.endsWith(site)) {
    flags.push(`Email domain (${domain}) does not match website (${site})`); score += 2;
  }
  const text = searchResults.map((r) => `${r.title} ${r.snippet}`.toLowerCase()).join(" ");
  const scamHits = ["scam", "fraud", "fake", "complaint", "cheated", "blacklist"].filter((w) => text.includes(w));
  if (scamHits.length) { flags.push(`Web results mention: ${scamHits.join(", ")}`); score += 3; }
  if (searchResults.length === 0) { flags.push("No independent web presence found"); score += 1; }
  const risk = score >= 3 ? "high" : score >= 1 ? "medium" : "low";
  const big = Number(order_value_inr) >= 500000;
  const terms =
    risk === "high" ? "Do not ship on credit. Ask for 100% advance or walk away."
    : risk === "medium" || (first_order && big) ? "Use a confirmed Letter of Credit, or 50% advance with export credit insurance (e.g. ECGC) for the balance."
    : first_order ? "30% advance, 70% against documents (CAD) through banks."
    : "Open account up to an agreed limit, with export credit insurance.";
  return {
    company_name,
    risk_level: risk,
    flags,
    suggested_payment_terms: terms,
    checks_run: ["website", "email domain", "domain match", "web presence", "scam mentions"],
    note: "Screening only. Verify the UAE trade licence with the issuing authority before a first shipment.",
  };
}

export function computeDeposits(deposits, asOfStr) {
  const r = deposits._meta.rules;
  const asOf = asOfStr ? new Date(asOfStr + "T00:00:00Z") : new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const d = (offset) => (offset == null ? null : new Date(asOf.getTime() + offset * DAY));
  const iso = (x) => (x ? x.toISOString().slice(0, 10) : null);
  const days = (from, to) => Math.round((to - from) / DAY);

  const rows = deposits.bills.map((b) => {
    const imported = d(b.import_offset_days);
    const exited = d(b.exit_offset_days);
    const expiry = new Date(imported.getTime() + r.reexport_window_days * DAY);
    const finalClaim = new Date(expiry.getTime() + r.claim_rejected_after_expiry_days * DAY);
    const deposit = Math.round((b.cif_aed * r.deposit_percent_of_cif) / 100);
    const required = deposits._meta.required_docs[b.mode];
    const missing = required.filter((x) => !b.docs_received.includes(x));
    const row = {
      boe_number: b.boe_number,
      goods: b.goods,
      destination: b.destination,
      mode: b.mode,
      cif_aed: b.cif_aed,
      deposit_aed: deposit,
      imported_on: iso(imported),
      reexport_deadline: iso(expiry),
      exited_on: iso(exited),
      docs_missing: missing,
    };
    if (!exited) {
      const left = days(asOf, expiry);
      if (left >= 0) {
        row.status = left <= 30 ? "EXPIRING SOON - NOT YET EXPORTED" : "ON TRACK - NOT YET EXPORTED";
        row.days_left = left;
        row.money_at_risk_aed = left <= 30 ? deposit + r.late_fine_first_month_aed : 0;
        row.next_action = left <= 30 ? `Re-export before ${iso(expiry)} or request an extension.` : "No action yet.";
      } else {
        const over = -left;
        const tier = r.deduction_tiers_after_expiry.find((t) => over <= t.up_to_days);
        row.status = tier ? "EXPIRED - PENALTY RUNNING" : "EXPIRED - CLAIM LIKELY REJECTED";
        row.days_overdue = over;
        row.estimated_deduction_aed = tier ? Math.round((deposit * tier.deduct_percent) / 100) : deposit;
        row.estimated_fine_aed = r.late_fine_first_month_aed;
        // Worst case (never re-exported) vs likely loss if re-exported and filed now.
        row.money_at_risk_aed = deposit + r.late_fine_first_month_aed;
        row.likely_loss_if_acted_now_aed = row.estimated_deduction_aed + r.late_fine_first_month_aed;
        row.risk_note = "money_at_risk_aed is the worst case if the goods are never re-exported; likely_loss_if_acted_now_aed applies if re-exported and filed promptly.";
        row.next_action = tier ? "Re-export immediately and file with exit proof to limit the deduction; consult your broker." : "Deposit likely forfeited. Ask your broker about an appeal.";
      }
    } else {
      const docsDeadline = new Date(exited.getTime() + r.docs_after_exit_days * DAY);
      const left = days(asOf, docsDeadline);
      row.docs_deadline = iso(docsDeadline);
      row.final_claim_deadline = iso(finalClaim);
      row.days_left = left;
      if (missing.length === 0) {
        row.status = "READY TO CLAIM";
        row.money_at_risk_aed = 0;
        row.recoverable_aed = deposit;
        row.next_action = "Prepare and submit the refund claim.";
      } else {
        row.status = left <= 15 ? "URGENT - PROOF OF EXIT MISSING" : "PROOF OF EXIT MISSING";
        row.money_at_risk_aed = deposit;
        row.next_action = `Collect: ${missing.join(", ")} before ${iso(docsDeadline)}.`;
      }
    }
    return row;
  });

  const sum = (k) => rows.reduce((s, x) => s + (x[k] || 0), 0);
  return {
    trader: deposits._meta.trader,
    as_of: iso(asOf),
    bills: rows,
    totals: {
      deposits_aed: sum("deposit_aed"),
      ready_to_claim_aed: sum("recoverable_aed"),
      money_at_risk_aed: sum("money_at_risk_aed"),
      money_at_risk_note: "Worst case: includes full deposits that could be forfeited if no action is taken.",
      urgent_count: rows.filter((x) => /URGENT|EXPIRING|EXPIRED/.test(x.status)).length,
    },
    data_status: "SIMULATED sample data; rules marked verify",
    rules_used: r,
  };
}

export function checkExitProof(deposits, asOfStr, boe) {
  const all = computeDeposits(deposits, asOfStr);
  const row = all.bills.find((b) => b.boe_number === boe);
  if (!row) return { error: `Bill of entry ${boe} not found` };
  const required = deposits._meta.required_docs[row.mode];
  return {
    boe_number: boe,
    status: row.status,
    documents: required.map((doc) => ({
      document: doc,
      received: !row.docs_missing.includes(doc),
      who_supplies: deposits._meta.doc_owner[doc] || "Unknown",
    })),
    deadline: row.docs_deadline || row.reexport_deadline,
    deposit_aed: row.deposit_aed,
  };
}

export function buildClaimPack(deposits, asOfStr, boe) {
  const all = computeDeposits(deposits, asOfStr);
  const row = all.bills.find((b) => b.boe_number === boe);
  if (!row) return { error: `Bill of entry ${boe} not found` };
  if (row.status !== "READY TO CLAIM") {
    return { error: `Not ready: ${row.status}. Missing: ${row.docs_missing.join(", ") || "re-export not completed"}.` };
  }
  return {
    title: `Deposit refund claim pack - ${boe}`,
    trader: all.trader,
    boe_number: boe,
    goods: row.goods,
    destination: row.destination,
    imported_on: row.imported_on,
    exited_on: row.exited_on,
    refund_requested_aed: row.deposit_aed,
    attachments: deposits._meta.required_docs[row.mode],
    submit_before: row.docs_deadline,
    checklist: [
      "Exit declaration matches the import bill of entry (quantities and description)",
      "Transport document shows the UAE departure point and the destination",
      "Commercial invoice value matches the declared value",
      "Claim submitted by the trader or its licensed broker",
    ],
  };
}

// Factory used by the browser. deps: { tariffs, deposits, search(query,max), renderPdf(kind, model), store }
export function createTradeBridgeTools(deps) {
  const { tariffs, deposits, search, renderPdf, store, loadHs6 } = deps;
  const asOf = () => store.asOf || null;
  let hs6 = null;
  const getHs6 = async () => (hs6 ||= await loadHs6());
  return {
    classify_product: async ({ description }) => classifyProduct(tariffs, description),
    search_hs_codes: async ({ query }) => searchHsCodes(await getHs6(), query),
    lookup_hs_code: async ({ hs_code }) => lookupHsCode(await getHs6(), hs_code),
    check_cepa_duty: async ({ hs_code }) => checkCepaDuty(tariffs, hs_code, await getHs6()),
    origin_optimizer: async (input) => originOptimizer(tariffs, input),
    search_uae_buyers: async ({ product, buyer_type, city }) => {
      const q = `${buyer_type || "importer OR wholesaler OR distributor"} of ${product} in ${city || "Dubai"} UAE`;
      const res = await search(q, 8);
      return { query: q, results: (res.results || []).slice(0, 8), note: "Live web results. Verify each company before contact." };
    },
    buyer_safety_check: async (input) => {
      let results = [];
      try {
        const r = await search(`"${input.company_name}" UAE company reviews OR complaint`, 5);
        results = r.results || [];
      } catch { /* search optional */ }
      return buyerSafetyCheck(input, results);
    },
    save_outreach_draft: async (draft) => {
      store.drafts = store.drafts || [];
      const id = `D${store.drafts.length + 1}`;
      store.drafts.push({ id, ...draft, status: "draft (not sent)" });
      return { draft_id: id, status: "saved as draft, not sent", next: "Sending requires the owner's approval." };
    },
    generate_export_documents: async (input) => {
      const items = input.items.map((it) => ({ ...it, amount: Math.round(it.quantity * it.unit_price * 100) / 100 }));
      const total = items.reduce((s, it) => s + it.amount, 0);
      const model = { ...input, items, total, date: new Date().toISOString().slice(0, 10) };
      const docs = renderPdf ? await renderPdf("export_docs", model) : [];
      store.documents = [...(store.documents || []), ...docs];
      return { generated: docs.map((d) => d.name), invoice_total: total, currency: input.currency, note: "Draft documents for review; not filed anywhere." };
    },
    list_reexport_deposits: async ({ as_of } = {}) => computeDeposits(deposits, as_of || asOf()),
    check_exit_proof: async ({ boe_number }) => checkExitProof(deposits, asOf(), boe_number),
    request_missing_document: async (req) => {
      store.requests = store.requests || [];
      const id = `R${store.requests.length + 1}`;
      store.requests.push({ id, ...req, status: "draft (not sent)" });
      return { request_id: id, status: "drafted, not sent", next: "Sending requires approval." };
    },
    prepare_refund_claim: async ({ boe_number }) => {
      const pack = buildClaimPack(deposits, asOf(), boe_number);
      if (pack.error) return pack;
      const docs = renderPdf ? await renderPdf("claim_pack", pack) : [];
      store.documents = [...(store.documents || []), ...docs];
      return { ...pack, generated: docs.map((d) => d.name), status: "claim pack prepared, not submitted" };
    },
  };
}
