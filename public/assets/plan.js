import { compareHospitals, buildPackage, coverOptions, DEFAULT_OPTIONS } from "./care-tools.js";
import { getCode, accessGate } from "./engine.js";

const $ = (id) => document.getElementById(id);
const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n, cur) => `${cur} ${Math.round(n).toLocaleString("en-US")}`;

const data = await fetch("/data/care.json").then((r) => r.json());
let rates = { ...data.fallback_rates_per_usd };
let ratesNote = "Indicative exchange rates (offline fallback).";
try {
  const r = await fetch("https://open.er-api.com/v6/latest/USD").then((x) => x.json());
  if (r?.result === "success") {
    for (const k of Object.keys(rates)) if (r.rates[k]) rates[k] = r.rates[k];
    ratesNote = `Live exchange rates (open.er-api.com), updated ${new Date(r.time_last_update_unix * 1000).toUTCString().slice(5, 16)}.`;
  }
} catch { /* keep fallback */ }

const state = { procedure: "knee_replacement", home: "GB", currency: null, destination: "any", hospital: null, showAll: false, options: { ...DEFAULT_OPTIONS } };
const params = new URLSearchParams(location.search);
if (params.get("procedure") && data.procedures[params.get("procedure")]) state.procedure = params.get("procedure");
if (params.get("home") && data.countries[params.get("home")]) state.home = params.get("home");

// Populate selects
$("procedure").innerHTML = Object.entries(data.procedures).map(([k, p]) => `<option value="${k}">${e(p.name)}</option>`).join("");
const countryOpts = Object.entries(data.countries).map(([k, c]) => `<option value="${k}">${e(c.name)}</option>`).join("");
$("home").innerHTML = countryOpts;
$("destination").innerHTML += countryOpts;
const currencies = [...new Set(Object.values(data.countries).map((c) => c.currency))];
$("currency").innerHTML = currencies.map((c) => `<option>${c}</option>`).join("");
$("companions").innerHTML = [0, 1, 2, 3, 4].map((n) => `<option value="${n}">${n === 0 ? "Patient travels alone" : `${n} ${n === 1 ? "person" : "people"}`}</option>`).join("");
$("procedure").value = state.procedure;
$("home").value = state.home;
$("companions").value = String(state.options.companions);
$("rates-note").textContent = ratesNote;

// Currency follows the home country unless the user picks another
const cur = () => state.currency || data.countries[state.home].currency;
const ratesFor = () => ({ ...rates, [data.countries[state.home].currency]: rates[cur()] });
$("currency").value = cur();

function opts() {
  const o = state.options;
  document.querySelectorAll("input[type=radio]:checked").forEach((r) => (o[r.name] = r.value));
  o.visa_help = $("visa_help").checked;
  o.attendant = $("attendant").checked;
  o.companions = Number($("companions").value);
  return o;
}

function renderHospitals() {
  const res = compareHospitals(data, { procedure: state.procedure, home_country: state.home, destination: state.destination, options: opts(), rates: ratesFor() });
  const comp = data.procedures[state.procedure].compliance;
  $("compliance").hidden = !comp;
  $("compliance").innerHTML = comp ? `⚖️ <b>Legal check:</b> ${e(comp)} The donor's travel and stay are included in the price.` : "";
  $("donor-check").hidden = !comp;
  $("donor-check").querySelector("input").required = !!comp;

  const best = res.results[0];
  if (!state.hospital || !res.results.find((r) => r.hospital_id === state.hospital)) state.hospital = best?.hospital_id || null;
  $("country-best").innerHTML = res.best_by_country
    .sort((a, b) => a.all_in_total - b.all_in_total)
    .map((c, i) => `<div class="${i === 0 ? "best" : ""}">${e(c.country)}<b>${fmt(c.all_in_total, cur())}</b>${i === 0 ? "Best price" : ""}</div>`).join("");
  const list = state.showAll ? res.results : res.results.slice(0, 6);
  $("hospitals").innerHTML = list.map((r) => `
    <div class="hosp ${r.hospital_id === state.hospital ? "selected" : ""}" data-id="${r.hospital_id}">
      <div><h4>${e(r.hospital)} ${r.rank === 1 ? '<span class="tagbest">Best price</span>' : ""}</h4>
        <div class="meta">${e(r.city)}, ${e(r.country)} · ${e(r.accreditation)} · next slot in ~${r.wait_weeks} week${r.wait_weeks > 1 ? "s" : ""}</div>
        <div class="meta">Treatment only: ${fmt(r.treatment_price, cur())}</div></div>
      <div class="price"><b>${fmt(r.all_in_total, cur())}</b><span>all-in, ${res.results.length ? "everyone travelling" : ""}</span></div>
    </div>`).join("") + (res.results.length > 6 ? `<button class="more" id="toggle-all">${state.showAll ? "Show fewer" : `Show all ${res.results.length} hospitals`}</button>` : "");
  document.querySelectorAll(".hosp").forEach((el) => (el.onclick = () => { state.hospital = el.dataset.id; render(); }));
  $("toggle-all") && ($("toggle-all").onclick = () => { state.showAll = !state.showAll; renderHospitals(); });
  if (res.saving_vs_best_at_home > 0) $("hospitals").insertAdjacentHTML("afterbegin", `<p class="sum-cover">You save about <b>${fmt(res.saving_vs_best_at_home, cur())}</b> compared with the best option in ${e(data.countries[state.home].name)}, all costs included.</p>`);
}

function renderCover() {
  if (!state.hospital) return;
  const c = coverOptions(data, { hospital_id: state.hospital, procedure: state.procedure, home_country: state.home, rates: ratesFor() });
  const cards = [{ id: "none", name: "No cover", premium: 0, covers_unforeseen_bills_up_to: 0, includes: ["Family pays any unforeseen bill", "Bill-Shock Guardian still checks every bill"] }, ...c.plans];
  $("cover-plans").innerHTML = cards.map((p) => `
    <div class="plan-card ${state.options.cover === p.id ? "selected" : ""}" data-cover="${p.id}">
      ${p.id === "plus" ? '<span class="rec">Recommended</span>' : ""}
      <h4>${e(p.name)}</h4>
      <div class="premium">${p.premium ? fmt(p.premium, cur()) : "—"}</div>
      <div class="muted">${p.covers_unforeseen_bills_up_to ? `Covers up to ${fmt(p.covers_unforeseen_bills_up_to, cur())} of unforeseen bills` : "No protection"}</div>
      <ul>${p.includes.map((i) => `<li>${e(i)}</li>`).join("")}</ul>
      ${p.partner ? `<div class="muted" style="margin-top:6px">${e(p.partner)}</div>` : ""}
    </div>`).join("");
  document.querySelectorAll(".plan-card").forEach((el) => (el.onclick = () => { state.options.cover = el.dataset.cover; render(); }));
  $("ngo").innerHTML = `🤝 <b>Can't afford a surprise bill even with cover?</b> ${e(data.ngo.name)} offers ${e(data.ngo.what.toLowerCase())}, up to ${fmt(data.ngo.grant_max_usd * rates[cur()], cur())}. ${e(data.ngo.how)}`;
}

let lastPkg = null;
function renderSummary() {
  if (!state.hospital) { $("sum-body").innerHTML = `<p class="muted">No hospital offers this procedure with these filters.</p>`; return; }
  const p = buildPackage(data, { hospital_id: state.hospital, procedure: state.procedure, home_country: state.home, options: opts(), rates: ratesFor() });
  lastPkg = p;
  const v = data.visa[`${state.home}-${data.hospitals.find((h) => h.id === state.hospital).country}`];
  $("visa-note").textContent = v ? `${v.type}${v.fee_usd ? ` — about ${fmt(v.fee_usd * rates[cur()], cur())} per traveller (estimate)` : ""}` : "";
  $("sum-body").innerHTML = `
    <p><b>${e(p.hospital.name)}</b><br/><span class="muted">${e(p.hospital.city)}, ${e(p.hospital.country)} · ${e(p.procedure)} · ${p.trip_days} days · ${p.travellers} travelling${p.donor_included ? " (incl. donor)" : ""}</span></p>
    <table class="sum-lines">${p.lines.map((l) => `<tr><td><span class="grp">${e(l.group)}</span><br/>${e(l.item)}<br/><span class="muted">${e(l.note)}</span></td><td>${fmt(l.amount, cur())}</td></tr>`).join("")}</table>
    <div class="sum-total"><span>Total</span><b>${fmt(p.total, cur())}</b></div>
    ${p.cover ? `<div class="sum-cover">🛡️ Protected: unforeseen bills up to <b>${fmt(p.cover.covered_up_to_usd * rates[cur()], cur())}</b> are covered by ${e(p.cover.plan)}.</div>` : `<div class="sum-nocover">⚠️ Not protected: unforeseen bills would be paid by the family.</div>`}
    <p class="muted">No MediBridge fee for the patient (paid by partner hospitals). Sample prices; flights and visas are estimates.</p>`;
  const goal = `Help me plan ${p.procedure} for a patient from ${data.countries[state.home].name}. I'm looking at ${p.hospital.name} (${p.hospital.id}) with ${opts().companions} companion(s), ${opts().attendant ? "with" : "without"} a care attendant and ${p.cover ? p.cover.plan : "no cover"}. Compare it with other options, show the all-in price in ${cur()}, and explain what happens if the bill goes up.`;
  $("ask-agent").href = `/medibridge/?goal=${encodeURIComponent(goal)}`;
}

function render() { renderHospitals(); renderCover(); renderSummary(); }

["procedure", "home", "destination", "companions"].forEach((id) => ($(id).onchange = () => {
  if (id === "procedure") state.procedure = $(id).value;
  if (id === "home") { state.home = $(id).value; state.currency = null; $("currency").value = cur(); }
  if (id === "destination") state.destination = $(id).value;
  render();
}));
$("currency").onchange = () => { state.currency = $("currency").value; render(); };
document.querySelectorAll("#s3 input").forEach((i) => (i.onchange = render));
render();

// Leads: enquiry and call-back
async function sendLead(kind, fields) {
  const send = () => fetch("/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json", "x-access-code": getCode() },
    body: JSON.stringify({ kind, fields, package: lastPkg && { hospital: lastPkg.hospital, procedure: lastPkg.procedure, total: lastPkg.total, currency: lastPkg.currency, options: lastPkg.options, cover: lastPkg.cover?.plan || "none" } }),
  }).then((r) => r.json());
  if (!getCode()) await new Promise((res) => accessGate(res));
  return send();
}

$("intake").onsubmit = async (ev) => {
  ev.preventDefault();
  const fields = Object.fromEntries(new FormData(ev.target).entries());
  const r = await sendLead("enquiry", fields);
  $("intake-done").hidden = false;
  $("intake-done").textContent = r.ok
    ? `Thank you. Your enquiry ${r.reference} has been received with the package (${fmt(lastPkg.total, cur())}). A consultant will contact you within 24 hours in ${fields.language}.`
    : `Could not send: ${r.error || "please try again"}`;
};

const modal = $("cb-modal");
document.querySelectorAll("[data-callback]").forEach((b) => (b.onclick = () => { modal.hidden = false; }));
$("cb-close").onclick = () => { modal.hidden = true; };
$("callback").onsubmit = async (ev) => {
  ev.preventDefault();
  const fields = Object.fromEntries(new FormData(ev.target).entries());
  const r = await sendLead("callback", fields);
  $("cb-done").hidden = false;
  $("cb-done").textContent = r.ok ? `Done — reference ${r.reference}. A consultant will call you in the ${fields.time.toLowerCase()} (${fields.language}).` : `Could not send: ${r.error || "please try again"}`;
};
