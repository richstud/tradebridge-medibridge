// Deterministic evaluation set (no AI cost). Each case has an input and the expected answer.
// Run: node tests/run-eval.mjs  -> writes tests/EVAL_RESULTS.md
export const CASES = [
  // HS classification (expected top code, expected confirmation flag)
  { id: "C01", area: "HS classification", tool: "classify", input: "chikankari embroidered cotton kurtas for women", expect: { top: "621142", confirm: false } },
  { id: "C02", area: "HS classification", tool: "classify", input: "block print cotton bedsheets from Jaipur", expect: { top: "630221", confirm: false } },
  { id: "C03", area: "HS classification", tool: "classify", input: "Kanpur leather shoes for men", expect: { top: "640399", confirm: false } },
  { id: "C04", area: "HS classification", tool: "classify", input: "turmeric powder (haldi)", expect: { top: "091030", confirm: false } },
  { id: "C05", area: "HS classification", tool: "classify", input: "basmati rice 1121", expect: { top: "100630", confirm: false } },
  { id: "C06", area: "HS classification", tool: "classify", input: "brass items", expect: { confirm: true } },
  { id: "C07", area: "HS classification", tool: "classify", input: "Moradabad brass idol figurine decor", expect: { top: "830629", confirm: false } },
  { id: "C08", area: "HS classification", tool: "classify", input: "lithium-ion batteries", expect: { none: true, confirm: true } },
  { id: "C09", area: "HS classification", tool: "classify", input: "copper utensils and brass kitchenware bowls", expect: { top: "741880", confirm: false } },
  { id: "C10", area: "HS classification", tool: "classify", input: "embroidered cushion covers", expect: { confirm: true } },
  { id: "C11", area: "HS classification", tool: "classify", input: "Haldi", expect: { top: "091030", confirm: false } },
  { id: "C12", area: "HS classification", tool: "classify", input: "handmade brass lamp", expect: { confirm: true } },
  { id: "C13", area: "HS classification", tool: "classify", input: "women's cotton dress", expect: { top: "620442", confirm: false } },
  { id: "C14", area: "HS classification", tool: "classify", input: "cotton kurti tops", expect: { top: "621142", confirm: false } },
  { id: "C15", area: "HS classification", tool: "classify", input: "chikan work sarees", expect: { confirm: true } },
  { id: "C16", area: "HS classification", tool: "classify", input: "spices", expect: { confirm: true } },

  // CEPA duty lookup
  { id: "D01", area: "CEPA duty", tool: "duty", input: "6211.42", expect: { found: true, saving: 5 } },
  { id: "D02", area: "CEPA duty", tool: "duty", input: "100630", expect: { found: true, saving: 0 } },
  { id: "D03", area: "CEPA duty", tool: "duty", input: "854150", expect: { found: false } },

  // Origin Optimizer
  { id: "O01", area: "Origin Optimizer", tool: "origin", input: { hs_code: "621142", fob_value_inr: 1000000, materials: [{ name: "Cotton fabric", origin: "China", value_inr: 650000, hs_heading: "5208" }, { name: "Thread", origin: "India", value_inr: 60000 }, { name: "Buttons", origin: "China", value_inr: 30000 }] }, expect: { qualifies: false, rvc: 32, fixed_by: "Cotton fabric" } },
  { id: "O02", area: "Origin Optimizer", tool: "origin", input: { hs_code: "621142", fob_value_inr: 1000000, materials: [{ name: "Cotton fabric", origin: "UAE", value_inr: 650000 }] }, expect: { qualifies: true } },
  { id: "O03", area: "Origin Optimizer", tool: "origin", input: { hs_code: "621142", fob_value_inr: 1000000, materials: [{ name: "Cotton fabric", origin: "India", value_inr: 500000 }, { name: "Lace", origin: "China", value_inr: 550000 }] }, expect: { qualifies: true, rvc: 45 } },
  { id: "O04", area: "Origin Optimizer", tool: "origin", input: { hs_code: "621142", fob_value_inr: 1000000, materials: [{ name: "Semi-finished kurtas", origin: "Bangladesh", value_inr: 100000, hs_heading: "6211" }] }, expect: { qualifies: false, ctsh_fail: true } },
  { id: "O05", area: "Origin Optimizer", tool: "origin", input: { hs_code: "091030", fob_value_inr: 300000, materials: [{ name: "Turmeric roots", origin: "India", value_inr: 200000 }] }, expect: { qualifies: true } },
  { id: "O06", area: "Origin Optimizer", tool: "origin", input: { hs_code: "091030", fob_value_inr: 300000, materials: [{ name: "Turmeric roots", origin: "Myanmar", value_inr: 200000 }] }, expect: { qualifies: false } },

  // Buyer safety
  { id: "B01", area: "Buyer safety", tool: "buyer", input: [{ company_name: "Quick Deals FZE", email: "deals@gmail.com" }, [{ title: "Quick Deals FZE scam", snippet: "complaint fraud" }]], expect: { risk: "high" } },
  { id: "B02", area: "Buyer safety", tool: "buyer", input: [{ company_name: "Al Zahra Textiles LLC", website: "alzahra.ae", email: "buy@alzahra.ae", first_order: false }, [{ title: "Al Zahra Textiles Deira", snippet: "wholesale" }]], expect: { risk: "low" } },
  { id: "B03", area: "Buyer safety", tool: "buyer", input: [{ company_name: "Gulf Star Trading", website: "gulfstar.ae", email: "sales@otherdomain.com" }, [{ title: "Gulf Star", snippet: "trading" }]], expect: { risk: "medium" } },
  { id: "B04", area: "Buyer safety", tool: "buyer", input: [{ company_name: "Ghost Imports" }, []], expect: { risk: "medium" } },

  // DepositBack (evaluated on 2026-12-28)
  { id: "R01", area: "DepositBack", tool: "deposit", input: "IRE-2026-104502", expect: { status: "READY TO CLAIM" } },
  { id: "R02", area: "DepositBack", tool: "deposit", input: "IRE-2026-104471", expect: { status: "PROOF OF EXIT MISSING" } },
  { id: "R03", area: "DepositBack", tool: "deposit", input: "IRE-2026-104533", expect: { status: "EXPIRING SOON - NOT YET EXPORTED" } },
  { id: "R04", area: "DepositBack", tool: "deposit", input: "IRE-2026-104611", expect: { status: "EXPIRED - PENALTY RUNNING" } },
  { id: "R05", area: "DepositBack", tool: "deposit", input: "IRE-2026-104588", expect: { status: "ON TRACK - NOT YET EXPORTED" } },
  { id: "R06", area: "DepositBack", tool: "claim", input: "IRE-2026-104471", expect: { blocked: true } },

  // MediBridge final-bill audit (line -> expected category prefix)
  { id: "M01", area: "Bill audit", tool: "audit", input: "F1", expect: { cat: "in_package" } },
  { id: "M02", area: "Bill audit", tool: "audit", input: "F2", expect: { cat: "emergency_inform_only" } },
  { id: "M03", area: "Bill audit", tool: "audit", input: "F3", expect: { cat: "outside_package_ask_doctor" } },
  { id: "M04", area: "Bill audit", tool: "audit", input: "F4", expect: { cat: "outside_package_needs_approval" } },
  { id: "M05", area: "Bill audit", tool: "audit", input: "F5", expect: { cat: "duplicate_of_package_item" } },
  { id: "M06", area: "Bill audit", tool: "audit", input: "F6", expect: { cat: "outside_package_needs_approval" } },
  { id: "M07", area: "Bill audit", tool: "audit", input: "F7", expect: { cat: "outside_package_needs_approval+rate_or_quantity_dispute", overcharge: 60 } },
  { id: "M08", area: "Bill audit", tool: "audit", input: "F8", expect: { cat: "emergency_inform_only" } },
  { id: "M09", area: "Bill audit", tool: "audit", input: "F9", expect: { cat: "outside_package_needs_approval+rate_or_quantity_dispute", overcharge: 20 } },
  { id: "M10", area: "Bill audit", tool: "audit", input: "F10", expect: { cat: "not_in_package_no_basis" } },
  { id: "M11", area: "Cost estimate", tool: "estimate", input: "MB-1042", expect: { p90_above_cap: true } },
  // Full HS search (top result must match)
  { id: "S01", area: "HS search (full list)", tool: "hssearch", input: "chilli powder", expect: { top: "090422" } },
  { id: "S02", area: "HS search (full list)", tool: "hssearch", input: "dried red chilli", expect: { top: "090421" } },
  { id: "S03", area: "HS search (full list)", tool: "hssearch", input: "haldi powder", expect: { top: "091030" } },
  { id: "S04", area: "HS search (full list)", tool: "hssearch", input: "jeera", expect: { in3: "090931" } },
  { id: "S05", area: "HS search (full list)", tool: "hssearch", input: "agarbatti incense sticks", expect: { top: "330741" } },
  { id: "S06", area: "HS search (full list)", tool: "hssearch", input: "basmati rice", expect: { top: "100630" } },
  { id: "S07", area: "HS search (full list)", tool: "hssearch", input: "ghee", expect: { top: "040590" } },
  { id: "S08", area: "HS search (full list)", tool: "hssearch", input: "cotton bed linen printed", expect: { top: "630221" } },
  { id: "S09", area: "HS search (full list)", tool: "hssearch", input: "hand knotted wool carpet", expect: { top: "570110" } },
  { id: "S10", area: "HS search (full list)", tool: "dutyest", input: "090422", expect: { estimated: true, saving: 5 } },
];
