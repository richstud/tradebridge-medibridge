// MediBridge care planner: compare hospitals and build an all-in package. Pure logic (no DOM).

export const DEFAULT_OPTIONS = {
  accommodation: "package_standard", // package_standard | package_comfort | self
  food: "package", // package | self
  flights: "package", // package | self
  visa_help: true,
  local_transport: "package", // package | self
  companions: 1,
  attendant: false, // +1 MediBridge care attendant
  cover: "plus", // none | essential | plus | complete
};

export function rateFor(rates, currency) {
  return rates?.[currency] ?? 1;
}

export function money(usd, currency, rates) {
  const v = usd * rateFor(rates, currency);
  return Math.round(v);
}

export function buildPackage(data, { hospital_id, procedure, home_country, options = {}, rates }) {
  const o = { ...DEFAULT_OPTIONS, ...options };
  const h = data.hospitals.find((x) => x.id === hospital_id);
  if (!h) return { error: `Hospital ${hospital_id} not found` };
  const offer = h.offers[procedure];
  const proc = data.procedures[procedure];
  if (!offer || !proc) return { error: `${h.name} does not offer this procedure` };
  const home = data.countries[home_country];
  if (!home) return { error: `Unknown home country ${home_country}` };
  const dest = h.country;
  const live = data.living[dest];
  const companions = Math.max(0, Math.min(6, Number(o.companions) || 0));
  const donor = proc.donor_travels ? 1 : 0;
  const travellers = 1 + companions + donor;
  const hospitalNights = proc.nights;
  const recoveryDays = proc.recovery_days;
  const totalDays = hospitalNights + recoveryDays;
  const lines = [];
  const add = (group, item, usd, note, optional = false) => lines.push({ group, item, usd: Math.round(usd), note, optional });

  add("Treatment", `${proc.name} — hospital package`, offer.package_usd, `${hospitalNights ? `${hospitalNights} hospital nights, ` : ""}${proc.physio ? `${proc.physio} physio sessions, ` : ""}standard medicines and consumables`);

  // Accommodation: patient after discharge; companions and donor for the whole trip; shared room
  if (o.accommodation !== "self") {
    const rate = o.accommodation === "package_comfort" ? live.hotel_comfort : live.hotel_standard;
    const extraPeople = companions + donor;
    // Room for recovery days (patient + others), plus room during hospital nights if anyone accompanies
    const recoveryRoom = recoveryDays * rate * (1 + Math.max(0, extraPeople - 1) * live.extra_room_share);
    const hospitalRoom = extraPeople > 0 ? hospitalNights * rate * (1 + Math.max(0, extraPeople - 1) * live.extra_room_share) : 0;
    add("Stay", `${o.accommodation === "package_comfort" ? "Comfort" : "Standard"} hotel near hospital`, recoveryRoom + hospitalRoom, `${recoveryDays} recovery nights${extraPeople ? ` + ${hospitalNights} nights for companions during the hospital stay` : ""}, shared room for ${travellers} ${travellers === 1 ? "person" : "people"}`, true);
  }
  if (o.food !== "self") {
    const personDays = companions * totalDays + donor * recoveryDays + recoveryDays; // patient eats in hospital during admission
    add("Food", "Meals (halal / vegetarian options)", personDays * live.food_per_person_day, `${personDays} person-days`, true);
  }
  if (o.local_transport !== "self") add("Local transport", "Airport transfers and daily hospital transport", totalDays * live.local_transport_day, `${totalDays} days`, true);
  if (o.flights !== "self") {
    const fare = data.flights_usd[`${home_country}-${dest}`] || 0;
    if (fare) add("Travel", "Return economy flights (estimate)", fare * travellers, `${travellers} travellers × ${fare} USD; live fares at booking`, true);
  }
  const v = data.visa[`${home_country}-${dest}`];
  if (v?.needed) {
    add("Visa", `${v.type} (government fee, estimate)`, v.fee_usd * travellers, `${travellers} travellers`, false);
    if (o.visa_help) add("Visa", "MediBridge visa assistance", 40 * travellers, "Hospital invitation letter, forms, appointment booking", true);
  }
  if (o.attendant) add("Care", "+1 MediBridge care attendant", live.attendant_day * totalDays, `Trained attendant for ${totalDays} days (hospital and recovery)`, true);

  const subtotal = lines.reduce((s, l) => s + l.usd, 0);
  const plan = data.cover_plans.find((c) => c.id === o.cover) || data.cover_plans[0];
  let cover = null;
  if (plan.id !== "none") {
    const premium = Math.round((offer.package_usd * plan.premium_percent) / 100);
    add("Bill-shock cover", `${plan.name} — ${plan.partner}`, premium, `Covers unforeseen bills up to ${plan.covers_over_quote_percent}% above the package (max USD ${plan.max_usd.toLocaleString()})`, true);
    cover = {
      plan: plan.name,
      partner: plan.partner,
      premium_usd: premium,
      covered_up_to_usd: Math.min(plan.max_usd, Math.round((offer.package_usd * plan.covers_over_quote_percent) / 100)),
      includes: plan.includes,
    };
  }
  const totalUsd = lines.reduce((s, l) => s + l.usd, 0);
  const cur = home.currency;
  return {
    hospital: { id: h.id, name: h.name, city: h.city, country: data.countries[dest].name, accreditation: h.accreditation, languages: h.languages, wait_weeks: offer.wait_weeks },
    procedure: proc.name,
    compliance: proc.compliance || null,
    trip_days: totalDays,
    travellers,
    donor_included: !!donor,
    currency: cur,
    lines: lines.map((l) => ({ ...l, amount: money(l.usd, cur, rates) })),
    subtotal_usd: subtotal,
    total_usd: totalUsd,
    total: money(totalUsd, cur, rates),
    cover,
    not_covered_note: plan.id === "none" ? "Without cover, any unforeseen charge is paid by the family. MediBridge still audits every bill." : null,
    ngo: data.ngo,
    options: o,
    data_status: "SIMULATED: fictional hospitals and partners, illustrative prices; flights and visas are estimates",
  };
}

export function compareHospitals(data, { procedure, home_country, destination = "any", options = {}, rates, limit = 30 }) {
  if (!data.procedures[procedure]) return { error: `Unknown procedure ${procedure}. Options: ${Object.keys(data.procedures).join(", ")}` };
  if (!data.countries[home_country]) return { error: `Unknown home country ${home_country}` };
  const list = data.hospitals
    .filter((h) => h.offers[procedure] && (destination === "any" || h.country === destination))
    .map((h) => buildPackage(data, { hospital_id: h.id, procedure, home_country, options, rates }))
    .filter((p) => !p.error)
    .sort((a, b) => a.total_usd - b.total_usd);
  const cur = data.countries[home_country].currency;
  const bestByCountry = {};
  for (const p of list) if (!bestByCountry[p.hospital.country]) bestByCountry[p.hospital.country] = p;
  const top = list.slice(0, limit).map((p, i) => ({
    rank: i + 1,
    hospital_id: p.hospital.id,
    hospital: p.hospital.name,
    city: p.hospital.city,
    country: p.hospital.country,
    wait_weeks: p.hospital.wait_weeks,
    accreditation: p.hospital.accreditation,
    treatment_price: p.lines[0].amount,
    all_in_total: p.total,
    currency: cur,
  }));
  const home = list.find((p) => data.hospitals.find((h) => h.id === p.hospital.id).country === home_country);
  return {
    procedure: data.procedures[procedure].name,
    compliance: data.procedures[procedure].compliance || null,
    home_country: data.countries[home_country].name,
    currency: cur,
    compared_hospitals: list.length,
    best: top[0] || null,
    best_by_country: Object.values(bestByCountry).map((p) => ({ country: p.hospital.country, hospital: p.hospital.name, hospital_id: p.hospital.id, all_in_total: p.total })),
    saving_vs_best_at_home: home && top[0] && home.hospital.id !== top[0].hospital_id ? money(home.total_usd - list[0].total_usd, cur, rates) : 0,
    options,
    results: top,
    data_status: "SIMULATED: fictional hospitals, illustrative prices",
  };
}

export function coverOptions(data, { hospital_id, procedure, home_country, rates }) {
  const h = data.hospitals.find((x) => x.id === hospital_id);
  const offer = h?.offers?.[procedure];
  if (!offer) return { error: "Choose a hospital and procedure first" };
  const cur = data.countries[home_country]?.currency || "USD";
  return {
    currency: cur,
    package_price: money(offer.package_usd, cur, rates),
    plans: data.cover_plans.filter((c) => c.id !== "none").map((c) => ({
      id: c.id,
      name: c.name,
      partner: c.partner,
      premium: money((offer.package_usd * c.premium_percent) / 100, cur, rates),
      covers_unforeseen_bills_up_to: money(Math.min(c.max_usd, (offer.package_usd * c.covers_over_quote_percent) / 100), cur, rates),
      includes: c.includes,
    })),
    hardship_help: data.ngo,
    data_status: "SIMULATED partners and premiums",
  };
}
