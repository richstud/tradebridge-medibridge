// Shared page setup for both agents.
import { createRunner, accessGate, resetCode, md } from "./engine.js";

export function mountAgentPage({ agent, presets, buildTools, labels, formatters, renderSide, followUpOptions = [] }) {
  const $ = (id) => document.getElementById(id);
  const store = { asOf: null };
  const els = { timeline: $("timeline"), runBtn: $("run"), followUpOptions, onAuthError: () => { resetCode(); accessGate(() => {}); } };

  // Presets
  const presetBox = $("presets");
  let lastGroup = null;
  presets.forEach((p) => {
    if (p.group && p.group !== lastGroup) {
      const h = document.createElement("div");
      h.className = "preset-group";
      h.textContent = p.group;
      presetBox.appendChild(h);
      lastGroup = p.group;
    }
    const b = document.createElement("button");
    b.className = `preset ${p.cls || ""}`;
    if (p.id) b.dataset.task = p.id;
    b.innerHTML = `<strong>${p.title}</strong><span>${p.hint}</span>`;
    b.onclick = () => { $("goal").value = p.goal; $("goal").focus(); };
    presetBox.appendChild(b);
  });

  // Deep link: ?task=<preset id> fills the goal
  const wanted = new URLSearchParams(location.search).get("task");
  const pre = presets.find((p) => p.id && p.id === wanted);
  if (pre) $("goal").value = pre.goal;
  const goalParam = new URLSearchParams(location.search).get("goal");
  if (goalParam) $("goal").value = goalParam.slice(0, 1500);

  let runner;
  const refreshSide = () => renderSide?.(store, $("side-docs"));
  const showMetrics = (m) => {
    $("m-turns").textContent = m.turns;
    $("m-steps").textContent = m.steps;
    $("m-approvals").textContent = m.approvals;
    $("m-cost").textContent = `$${m.cost.toFixed(3)}`;
    $("m-time").textContent = `${m.seconds}s`;
    $("m-tokens").textContent = `${Math.round((m.tokensIn + m.tokensOut) / 1000)}k`;
  };

  accessGate(async () => {
    const tools = await buildTools(store);
    runner = createRunner({ agent, tools, labels, formatters, els, onDocuments: refreshSide, onMetrics: showMetrics });
    $("run").onclick = () => {
      const g = $("goal").value.trim();
      if (!g) return $("goal").focus();
      store.documents = []; store.drafts = []; store.requests = []; store.messages = [];
      refreshSide();
      runner.run(g);
    };
    $("download-log").onclick = () => runner.downloadLog();
    $("change-code").onclick = (e) => { e.preventDefault(); resetCode(); accessGate(() => {}); };
  });
  return { store, md };
}

export const escHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
