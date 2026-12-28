// Agent runner for the browser. Calls /api/agent one model turn at a time,
// executes requested tools, pauses for approvals/questions, logs everything.

const CODE_KEY = "tbmb_access_code";
export const getCode = () => localStorage.getItem(CODE_KEY) || "";
export const setCode = (c) => localStorage.setItem(CODE_KEY, c.trim());

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function md(text) {
  const lines = esc(text).split("\n");
  let html = "", inList = false, table = null;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
  const flushTable = () => {
    if (!table) return;
    const [head, ...body] = table;
    html += `<table class="mini"><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</table>`;
    table = null;
  };
  for (const raw of lines) {
    if (/^\s*\|.*\|\s*$/.test(raw)) {
      if (inList) { html += "</ul>"; inList = false; }
      if (/^\s*\|[\s:|-]+\|\s*$/.test(raw)) continue; // separator row
      const cells = raw.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      (table ||= []).push(cells);
      continue;
    }
    if (!raw.trim() && table) continue; // allow blank lines inside a table
    flushTable();
    let l = inline(raw);
    if (/^\s*[-*•]\s+/.test(l)) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${l.replace(/^\s*[-*•]\s+/, "")}</li>`;
      continue;
    }
    if (inList) { html += "</ul>"; inList = false; }
    if (/^#{1,4}\s/.test(l)) html += `<h4>${l.replace(/^#{1,4}\s/, "")}</h4>`;
    else if (l.trim()) html += `<p>${l}</p>`;
  }
  flushTable();
  if (inList) html += "</ul>";
  return html;
}

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-access-code": getCode() },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { error: `Unexpected response (${res.status})` }; }
  if (res.status === 401) data.auth = true;
  return data;
}

export const searchApi = async (query, max_results = 6) => {
  const r = await post("/api/search", { query, max_results });
  if (r.error) throw new Error(r.error);
  return r;
};

function summarize(obj, max = 220) {
  if (obj == null) return "";
  if (typeof obj === "string") return obj.length > max ? obj.slice(0, max) + "…" : obj;
  const keys = ["status", "qualifies", "risk_level", "current_rvc_percent", "duty_saved_per_shipment_aed", "totals", "billed_total", "likely_disputable", "p50", "p90", "generated", "error", "message", "draft_id", "request_id", "recorded"];
  const picked = {};
  for (const k of keys) if (obj[k] !== undefined) picked[k] = obj[k];
  if (obj.candidates) picked.top_match = obj.candidates[0] ? `${obj.candidates[0].hs_code} (${obj.candidates[0].confidence})` : "none";
  if (obj.results) picked.results = obj.results.length;
  if (obj.bills) picked.bills = obj.bills.length;
  const s = JSON.stringify(Object.keys(picked).length ? picked : obj);
  return s.length > max ? s.slice(0, max) + "…" : s;
}

export function createRunner({ agent, tools, labels = {}, formatters = {}, els, onDocuments, onMetrics }) {
  const state = { running: false, events: [], cost: 0, turns: 0, tokensIn: 0, tokensOut: 0, started: 0, runId: "" };

  const log = (type, data) => {
    const ev = { t: new Date().toISOString(), type, ...data };
    state.events.push(ev);
    return ev;
  };

  const card = (kind, title, bodyHtml, detail) => {
    const el = document.createElement("div");
    el.className = `step step-${kind}`;
    el.innerHTML = `<div class="step-head"><span class="step-dot"></span><span class="step-title">${esc(title)}</span><span class="step-time">${new Date().toLocaleTimeString()}</span></div>
      <div class="step-body">${bodyHtml || ""}</div>
      ${detail ? `<details><summary>Details</summary><pre>${esc(typeof detail === "string" ? detail : JSON.stringify(detail, null, 2))}</pre></details>` : ""}`;
    els.timeline.appendChild(el);
    el.scrollIntoView({ behavior: "smooth", block: "end" });
    return el;
  };

  const metrics = () => {
    onMetrics?.({
      turns: state.turns,
      cost: state.cost,
      tokensIn: state.tokensIn,
      tokensOut: state.tokensOut,
      seconds: state.started ? Math.round((Date.now() - state.started) / 1000) : 0,
      steps: state.events.filter((e) => e.type === "tool").length,
      approvals: state.events.filter((e) => e.type === "approval").length,
    });
  };

  const waitForApproval = (input) =>
    new Promise((resolve) => {
      const el = card("approval", `Approval needed: ${input.action}`, `
        <p>${esc(input.summary)}</p>
        ${input.details ? `<p class="muted">${esc(input.details)}</p>` : ""}
        <p><span class="risk risk-${esc(input.risk_level)}">Risk: ${esc(input.risk_level)}</span></p>
        <textarea class="note" placeholder="Optional note to the agent"></textarea>
        <div class="row"><button class="btn approve">Approve</button><button class="btn ghost reject">Reject</button></div>`);
      const note = el.querySelector(".note");
      const done = (approved) => {
        el.querySelectorAll("button,textarea").forEach((b) => (b.disabled = true));
        if (!note.value.trim()) note.remove();
        el.querySelector(".row")?.remove();
        el.classList.add(approved ? "approved" : "rejected");
        el.querySelector(".step-title").textContent += approved ? " — approved" : " — rejected";
        resolve({ approved, note: note.value.trim() || null, decided_by: "human", decided_at: new Date().toISOString() });
      };
      el.querySelector(".approve").onclick = () => done(true);
      el.querySelector(".reject").onclick = () => done(false);
    });

  const waitForAnswer = (input) =>
    new Promise((resolve) => {
      const opts = (input.options || []).map((o) => `<button class="btn ghost opt">${esc(o)}</button>`).join("");
      const el = card("question", "The agent needs your input", `
        <p>${esc(input.question)}</p><div class="row wrap">${opts}</div>
        <div class="row"><input class="answer" placeholder="Or type your answer"/><button class="btn send">Send</button></div>`);
      const finish = (answer) => {
        el.querySelectorAll("button,input").forEach((b) => (b.disabled = true));
        el.querySelector(".step-body").insertAdjacentHTML("beforeend", `<p class="answered">You answered: <strong>${esc(answer)}</strong></p>`);
        resolve({ answer });
      };
      el.querySelectorAll(".opt").forEach((b) => (b.onclick = () => finish(b.textContent)));
      const inp = el.querySelector(".answer");
      el.querySelector(".send").onclick = () => inp.value.trim() && finish(inp.value.trim());
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && inp.value.trim()) finish(inp.value.trim()); });
    });

  async function saveLog() {
    try {
      await post("/api/log", { run_id: state.runId, agent, events: state.events, totals: { cost_usd: state.cost, turns: state.turns } });
    } catch { /* logging is best effort */ }
  }

  async function run(goal) {
    if (state.running) return;
    Object.assign(state, { events: [], cost: 0, turns: 0, tokensIn: 0, tokensOut: 0, started: Date.now(), runId: `${agent}-${Date.now().toString(36)}`, messages: [] });
    els.timeline.innerHTML = "";
    log("goal", { goal });
    card("goal", "Task", `<p>${esc(goal)}</p>`);
    state.messages.push({ role: "user", content: goal });
    await loop();
  }

  // After an answer, the user can reply and the same conversation continues.
  function followUp() {
    const el = card("followup", "Continue this task", `
      <p class="muted">Reply to the agent — answer its questions, give the details it asked for, or ask for the next step.</p>
      <textarea class="reply" placeholder="Type your reply…"></textarea>
      <div class="row wrap">
        <button class="btn send">Send reply</button>
        ${(els.followUpOptions || []).map((o) => `<button class="btn ghost quick">${esc(o)}</button>`).join("")}
      </div>`);
    const ta = el.querySelector(".reply");
    const go = (text) => {
      if (!text.trim() || state.running) return;
      el.remove();
      log("user_reply", { text });
      card("goal", "You", `<p>${esc(text)}</p>`);
      state.messages.push({ role: "user", content: text });
      loop();
    };
    el.querySelector(".send").onclick = () => go(ta.value);
    el.querySelectorAll(".quick").forEach((b) => (b.onclick = () => go(b.textContent)));
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) go(ta.value); });
  }

  async function loop() {
    state.running = true;
    els.runBtn && (els.runBtn.disabled = true);
    const messages = state.messages;
    const MAX_TURNS = 25;
    let finished = false;

    try {
      for (let turn = 0; turn < MAX_TURNS; turn++) {
        const thinking = card("thinking", "Agent is deciding the next step…", "");
        const res = await post("/api/agent", { agent, messages });
        thinking.remove();
        if (res.error) {
          log("error", { error: res.error });
          card("error", res.auth ? "Access code needed" : "Something went wrong", `<p>${esc(res.error)}</p>`);
          if (res.auth) els.onAuthError?.();
          break;
        }
        state.turns++;
        state.cost += res.cost_usd || 0;
        state.tokensIn += (res.usage?.input_tokens || 0) + (res.usage?.cache_read_input_tokens || 0) + (res.usage?.cache_creation_input_tokens || 0);
        state.tokensOut += res.usage?.output_tokens || 0;
        metrics();
        messages.push({ role: "assistant", content: res.content });

        const texts = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
        const uses = res.content.filter((b) => b.type === "tool_use");
        if (texts) {
          log("agent_message", { text: texts });
          card(uses.length ? "note" : "result", uses.length ? "Agent" : "Result", md(texts));
        }
        if (res.stop_reason !== "tool_use" || !uses.length) { finished = true; break; }

        const results = [];
        for (const u of uses) {
          let output, isError = false;
          if (u.name === "request_human_approval") {
            output = await waitForApproval(u.input);
            log("approval", { action: u.input.action, input: u.input, output });
            metrics();
          } else if (u.name === "ask_user") {
            output = await waitForAnswer(u.input);
            log("question", { input: u.input, output });
          } else {
            const fn = tools[u.name];
            const label = labels[u.name] || u.name;
            const working = card("tool working", label, `<p class="muted">Running…</p>`);
            try {
              if (!fn) throw new Error(`Unknown tool ${u.name}`);
              output = await fn(u.input || {});
              if (output?.error) isError = true;
            } catch (err) {
              output = { error: String(err.message || err) };
              isError = true;
            }
            working.remove();
            log("tool", { name: u.name, input: u.input, output_summary: summarize(output, 600), error: isError || undefined });
            let pretty = null;
            try { pretty = !isError && formatters[u.name] ? formatters[u.name](output, u.input) : null; } catch { pretty = null; }
            card(isError ? "error" : "tool", label, pretty || `<p class="muted">${esc(summarize(u.input, 160))}</p><p>${esc(summarize(output))}</p>`, { input: u.input, output });
            if (output?.generated?.length || u.name === "save_outreach_draft" || u.name === "request_missing_document") onDocuments?.();
          }
          let content = JSON.stringify(output);
          if (content.length > 8000) content = content.slice(0, 8000) + "…(truncated)";
          results.push({ type: "tool_result", tool_use_id: u.id, content, ...(isError ? { is_error: true } : {}) });
        }
        messages.push({ role: "user", content: results });
      }
    } catch (err) {
      log("error", { error: String(err) });
      card("error", "Run stopped", `<p>${esc(err.message || err)}</p>`);
    } finally {
      state.running = false;
      els.runBtn && (els.runBtn.disabled = false);
      metrics();
      saveLog();
      if (finished && messages.length < 56) followUp();
    }
  }

  function downloadLog() {
    const blob = new Blob([JSON.stringify({ run_id: state.runId, agent, events: state.events, cost_usd: state.cost }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${state.runId || agent}-audit-log.json`;
    a.click();
  }

  return { run, downloadLog, state };
}

export function accessGate(onReady) {
  const existing = getCode();
  if (existing) return onReady();
  const wrap = document.createElement("div");
  wrap.className = "gate";
  wrap.innerHTML = `<div class="gate-card"><h3>Enter access code</h3><p class="muted">Judges and testers receive an access code with the submission.</p>
    <div class="row"><input id="gate-code" placeholder="Access code" autocomplete="off"/><button class="btn" id="gate-go">Continue</button></div></div>`;
  document.body.appendChild(wrap);
  const go = () => {
    const v = wrap.querySelector("#gate-code").value.trim();
    if (!v) return;
    setCode(v);
    wrap.remove();
    onReady();
  };
  wrap.querySelector("#gate-go").onclick = go;
  wrap.querySelector("#gate-code").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
}

export function resetCode() {
  localStorage.removeItem(CODE_KEY);
}
