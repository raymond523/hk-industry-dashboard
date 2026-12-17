/* Hong Kong Industry Revenue & Profit Prospect Dashboard — Static Front End
 * Zero backend, zero API keys. Driven 100% by data/manifest.json, data/events.json,
 * and data/industry-<slug>.json. Never hard-codes which indicators an industry shows.
 */

const PNL_TABS = [
  { id: "all", label: "All Relevant", cats: null },
  { id: "revenue", label: "Revenue", cats: ["revenue_demand"] },
  { id: "customers", label: "Customers", cats: ["customer_base_profile", "customer_spending_pricing"] },
  { id: "costs", label: "Costs", cats: ["costs"] },
  { id: "profit", label: "Profit", cats: ["profitability_productivity"] },
  { id: "debt", label: "Debt & Credit", cats: ["financing_debt_credit_risk"] },
  { id: "social", label: "Social & Digital", cats: ["social_search_digital"] },
  { id: "talent", label: "Talent & Supply", cats: ["competition_supply_capacity", "talent_capacity"] },
];

const state = {
  manifest: null,
  eventsRegistry: null,
  snapshotCache: new Map(),
  currentIndustry: "retail_consumer",
  currentTab: "all",
  rangeYears: "5",
  showAnnotations: true,
  showBgEvents: false,
  showBgIndicators: false,
  compareIds: ["retail_consumer", "food_beverage", "insurance"],
  sliders: { price: 0, volume: 0, wage: 0, rent: 0, input: 0, rate: 0 },
};

async function fetchJson(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${path}`);
  return res.json();
}

async function loadIndustrySnapshot(industryId) {
  if (state.snapshotCache.has(industryId)) return state.snapshotCache.get(industryId);
  const data = await fetchJson(`data/industry-${industryId}.json`);
  state.snapshotCache.set(industryId, data);
  return data;
}

function getRelevantEvents(industryId) {
  if (!state.eventsRegistry) return [];
  const minRel = state.showBgEvents ? 1 : 2;
  return (state.eventsRegistry.events || [])
    .map((ev) => ({ ...ev, _rel: Number((ev.relevance || {})[industryId] || 0) }))
    .filter((ev) => ev._rel >= minRel);
}

function filterByRange(observations, rangeYears) {
  if (!observations || !observations.length || rangeYears === "all") return observations || [];
  const yrs = Number(rangeYears);
  const latestNum = window.HKCharts.periodToNumeric(observations[observations.length - 1].period);
  if (Number.isNaN(latestNum)) return observations;
  const cutoff = latestNum - yrs;
  return observations.filter((o) => window.HKCharts.periodToNumeric(o.period) >= cutoff);
}

function formatNum(val, unit) {
  if (val === null || val === undefined) return "Missing";
  const abs = Math.abs(val);
  let txt;
  if (abs >= 1e6) txt = `${(val / 1e6).toFixed(2)}M`;
  else if (abs >= 1e4) txt = `${Math.round(val).toLocaleString()}`;
  else if (Number.isInteger(val)) txt = val.toLocaleString();
  else txt = val.toFixed(2);
  return unit ? `${txt} ${unit}` : txt;
}

function formatSignal(sigVal, sigType) {
  if (sigVal === null || sigVal === undefined) return "Signal: —";
  const sign = sigVal > 0 ? "+" : "";
  if (sigType === "pp_change") return `${sign}${sigVal.toFixed(2)} pp YoY`;
  if (sigType === "level_vs_5yr_mean") return `${sign}${sigVal.toFixed(2)} pp vs 5-yr mean`;
  if (sigType === "yoy_3m_avg") return `${sign}${sigVal.toFixed(1)}% (3m avg YoY)`;
  return `${sign}${sigVal.toFixed(1)}% YoY`;
}

function scoreColorClass(scoreName, value) {
  if (value === null || value === undefined) return "";
  if (scoreName === "risk") {
    // Higher = more risk (inverted)
    if (value >= 60) return "score-bad";
    if (value <= 40) return "score-good";
    return "score-mid";
  }
  if (value >= 60) return "score-good";
  if (value <= 40) return "score-bad";
  return "score-mid";
}

function renderScores(snapshot) {
  const row = document.getElementById("scores-row");
  row.innerHTML = "";
  const defs = [
    { key: "revenue", title: "Revenue Prospect", sub: "Higher = stronger vs own 5-yr history" },
    { key: "profit", title: "Profit Prospect", sub: "Higher = better margin backdrop vs 5-yr history" },
    { key: "risk", title: "Risk / Debt Score", sub: "Higher = MORE risk / credit stress (inverted)" },
  ];

  for (const d of defs) {
    const sc = snapshot.scores[d.key];
    const card = document.createElement("div");
    card.className = "score-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");

    const valHtml = sc.insufficient_data || sc.score === null
      ? `<div class="score-value" style="font-size:18px;color:#64748b;">Insufficient current data</div>`
      : `<div class="score-value ${scoreColorClass(d.key, sc.score)}">${sc.score.toFixed(1)}<span style="font-size:15px;font-weight:500;color:#64748b;"> / 100</span></div>`;

    let arrow = "→ 0.0";
    if (sc.change !== null && sc.change !== undefined) {
      arrow = sc.change > 0 ? `▲ +${sc.change.toFixed(1)}` : sc.change < 0 ? `▼ ${sc.change.toFixed(1)}` : "→ 0.0";
    }

    card.innerHTML = `
      <div class="score-top">
        <span class="score-label">${d.title}</span>
        <span class="badge badge-secondary">Coverage: ${sc.coverage_active} of ${sc.coverage_total}</span>
      </div>
      ${valHtml}
      <div class="muted">${d.sub}</div>
      <div class="score-meta">
        <span>Prior period: ${sc.previous_score !== null ? sc.previous_score.toFixed(1) : "—"} (${arrow})</span>
        <span style="color:#1d4ed8;font-weight:600;">Drill down ▾</span>
      </div>
    `;
    card.addEventListener("click", () => openDrilldown(d.key, d.title, sc));
    row.appendChild(card);
  }
}

function openDrilldown(scoreKey, title, sc) {
  const sec = document.getElementById("drilldown-section");
  sec.classList.remove("hidden");
  document.getElementById("drilldown-title").textContent = `${title} — Component Drill-Down`;
  document.getElementById("drilldown-note").textContent =
    sc.insufficient_data
      ? `Score suppressed because active weight coverage (${sc.coverage_weight_pct}%) is below 50%.`
      : `Method: 5-year rolling percentile (min 3 yrs), relevance weights (3 headline / 2 secondary), social ≤15% of Revenue, single component ≤35%. Contributions sum exactly to ${sc.score.toFixed(1)}.`;

  const tbody = document.querySelector("#drilldown-table tbody");
  const tfoot = document.querySelector("#drilldown-table tfoot");
  tbody.innerHTML = "";
  tfoot.innerHTML = "";

  let contribSum = 0;
  for (const c of sc.components || []) {
    contribSum += c.contribution;
    const tr = document.createElement("tr");
    const combBadge = c.is_combined_series ? ` <span class="badge badge-combined">combined</span>` : "";
    const staleBadge = c.stale_carried_forward ? ` <span class="badge badge-stale">carried forward</span>` : "";
    tr.innerHTML = `
      <td><strong>${c.name}</strong>${combBadge}${staleBadge}</td>
      <td>${c.relevance_weight === 3 ? "● 3" : "◐ 2"}</td>
      <td>${(c.normalized_weight * 100).toFixed(1)}%</td>
      <td>${formatSignal(c.signal_value, c.signal_type)}</td>
      <td>${c.percentile_5yr.toFixed(1)}</td>
      <td>${c.sign > 0 ? "+1" : "−1"}</td>
      <td>${c.adjusted_percentile.toFixed(1)}</td>
      <td><strong>${c.contribution.toFixed(2)}</strong></td>
      <td>${c.reference_period} · <a href="${c.source_url}" target="_blank" rel="noopener">${c.source}</a></td>
    `;
    tbody.appendChild(tr);
  }
  const footTr = document.createElement("tr");
  footTr.innerHTML = `
    <td colspan="7">Total Headline ${title} Score (sum of contributions)</td>
    <td>${contribSum.toFixed(1)} (headline: ${sc.score !== null ? sc.score.toFixed(1) : "—"})</td>
    <td>Coverage: ${sc.coverage_active}/${sc.coverage_total} (${sc.coverage_weight_pct}%)</td>
  `;
  tfoot.appendChild(footTr);
  sec.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderExecutiveBullets(snapshot) {
  const ul = document.getElementById("exec-bullets");
  ul.innerHTML = "";
  for (const b of snapshot.executive_bullets || []) {
    const li = document.createElement("li");
    li.innerHTML = `<strong>${b.driver}:</strong> ${b.text}`;
    ul.appendChild(li);
  }
}

function renderEventsStrip(events) {
  const container = document.getElementById("events-chips");
  const detail = document.getElementById("event-detail-box");
  container.innerHTML = "";
  detail.classList.add("hidden");

  if (!events.length) {
    container.innerHTML = `<span class="muted">No registered events at current relevance filter.</span>`;
    return;
  }

  for (const ev of events) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `event-chip cat-${ev.category}`;
    const dates = ev.end ? `${ev.start} → ${ev.end}` : ev.start;
    btn.textContent = `${ev.title} (${dates})`;
    btn.addEventListener("click", () => {
      detail.classList.remove("hidden");
      const linkHtml = ev.source_url
        ? `<a href="${ev.source_url}" target="_blank" rel="noopener">${ev.source}</a>`
        : ev.source;
      detail.innerHTML = `
        <strong>${ev.title}</strong> · <span class="badge badge-secondary">${ev.category.replace("_", " ")}</span> ·
        Dates: <strong>${dates}</strong> (relevance ${ev._rel}/3)<br/>
        <span>${ev.expected_impact}</span><br/>
        <span class="muted">Context only (not proven causation; does not adjust scores). Source: ${linkHtml}</span>
      `;
    });
    container.appendChild(btn);
  }
}

function renderSpreadAndBacktest(snapshot, events) {
  const spreadEl = document.getElementById("spread-chart");
  const spreadTitle = document.getElementById("spread-chart-title");
  if (snapshot.spreads && snapshot.spreads.length) {
    const sp = snapshot.spreads[0];
    spreadTitle.textContent = sp.title;
    window.HKCharts.renderTimeSeriesChart(spreadEl, {
      periods: sp.periods,
      seriesList: sp.series,
      unit: sp.unit,
      events,
      showAnnotations: state.showAnnotations,
      compact: false,
    });
  } else {
    spreadTitle.textContent = "Price vs Cost Spread";
    spreadEl.innerHTML = `<p class="muted" style="padding:16px;">No spread series configured for this sector.</p>`;
  }

  const btEl = document.getElementById("backtest-chart");
  const bt = snapshot.backtest || [];
  window.HKCharts.renderTimeSeriesChart(btEl, {
    periods: bt.map((b) => b.label),
    seriesList: [
      { name: "Revenue Score", values: bt.map((b) => b.revenue) },
      { name: "Profit Score", values: bt.map((b) => b.profit) },
      { name: "Risk Score (higher=risk)", values: bt.map((b) => b.risk) },
    ],
    unit: "0–100",
    events: [],
    showAnnotations: false,
    compact: false,
  });
}

function renderTabs(snapshot) {
  const nav = document.getElementById("pnl-tabs");
  nav.innerHTML = "";
  const minRel = state.showBgIndicators ? 1 : 2;
  const visibleAll = snapshot.indicators.filter((i) => i.relevance >= minRel);

  for (const tab of PNL_TABS) {
    const count = tab.cats ? visibleAll.filter((i) => tab.cats.includes(i.category)).length : visibleAll.length;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tab-btn${state.currentTab === tab.id ? " active" : ""}`;
    btn.textContent = `${tab.label} (${count})`;
    btn.addEventListener("click", () => {
      state.currentTab = tab.id;
      renderTabs(snapshot);
      renderIndicatorCards(snapshot, getRelevantEvents(snapshot.industry_id));
    });
    nav.appendChild(btn);
  }
}

function renderIndicatorCards(snapshot, events) {
  const grid = document.getElementById("indicators-grid");
  grid.innerHTML = "";

  const minRel = state.showBgIndicators ? 1 : 2;
  const tabDef = PNL_TABS.find((t) => t.id === state.currentTab);
  const items = snapshot.indicators
    .filter((i) => i.relevance >= minRel)
    .filter((i) => (!tabDef || !tabDef.cats ? true : tabDef.cats.includes(i.category)))
    .sort((a, b) => b.relevance - a.relevance);

  if (!items.length) {
    grid.innerHTML = `<div class="panel"><p class="muted">No indicators in this P&amp;L tab for ${snapshot.industry_name}.</p></div>`;
    return;
  }

  for (const ind of items) {
    const card = document.createElement("article");
    card.className = "ind-card";

    const relBadge =
      ind.relevance === 3
        ? `<span class="badge badge-headline">● Headline</span>`
        : ind.relevance === 2
        ? `<span class="badge badge-secondary">◐ Secondary</span>`
        : `<span class="badge badge-secondary">Background</span>`;

    const combBadge = ind.is_combined
      ? `<span class="badge badge-combined" title="${ind.combined_label || "Combined official series"}">combined</span>`
      : "";

    const freshBadge = ind.reference_period
      ? `<span class="badge ${ind.stale_carried_forward ? "badge-stale" : "badge-fresh"}">${ind.reference_period} · ${ind.frequency}</span>`
      : `<span class="badge badge-stale">${ind.status.replace(/_/g, " ")}</span>`;

    const pctText = ind.percentile_5yr !== null && ind.percentile_5yr !== undefined
      ? `5-yr pct: <strong>${ind.percentile_5yr.toFixed(0)}</strong>/100`
      : "5-yr pct: —";

    const srcLink = ind.source_url
      ? `<a href="${ind.source_url}" target="_blank" rel="noopener">${ind.source}</a>`
      : ind.source;

    card.innerHTML = `
      <div class="ind-header">
        <h3 class="ind-title">${ind.name}</h3>
        <div class="ind-badges">${relBadge}${combBadge}${freshBadge}</div>
      </div>
      <div class="ind-metrics">
        <span class="ind-latest">${formatNum(ind.latest_value, ind.unit)}</span>
        <span class="ind-signal">${formatSignal(ind.signal_value, ind.signal_type)}</span>
        <span class="muted">${pctText}</span>
      </div>
      <div class="ind-reason"><strong>Why it matters:</strong> ${ind.reason}</div>
      <div class="ind-chart"></div>
      <div class="ind-footer">
        <span>${ind.combined_label ? ind.combined_label + " · " : ""}${ind.series_label || ind.note || ""}</span>
        <span>Source: ${srcLink}</span>
      </div>
    `;
    grid.appendChild(card);

    const chartDiv = card.querySelector(".ind-chart");
    const obs = filterByRange(ind.observations, state.rangeYears);
    if (obs.length) {
      const seriesList = [{ name: ind.series_label || ind.name, values: obs.map((o) => o.value) }];
      if (ind.companion_series && ind.companion_series.observations) {
        const compMap = new Map(ind.companion_series.observations.map((o) => [o.period, o.value]));
        seriesList.push({
          name: ind.companion_series.label,
          values: obs.map((o) => (compMap.has(o.period) ? compMap.get(o.period) : null)),
        });
      }
      window.HKCharts.renderTimeSeriesChart(chartDiv, {
        periods: obs.map((o) => o.period),
        seriesList,
        unit: ind.unit,
        events,
        showAnnotations: state.showAnnotations,
        compact: true,
      });
    } else {
      chartDiv.style.height = "auto";
      chartDiv.innerHTML = `<p class="muted" style="margin:6px 0;">${
        ind.status === "awaiting_local_xlsx"
          ? "Awaiting Insurance Authority .xlsx file in private-etl/raw/ia/ (no values invented; mind 2024-07-01 RBC series break)."
          : ind.status === "phase2_pending"
          ? "Phase 2 leading social/search module (not yet connected; capped at 15% of Revenue)."
          : "No observations available for this series."
      }</p>`;
    }
  }
}

function renderScenario(snapshot) {
  const coeffs = snapshot.scenario_coefficients;
  document.getElementById("scenario-note").textContent = coeffs.note || "";
  const container = document.getElementById("scenario-sliders");
  const defs = [
    { key: "price", label: "Selling Price Change", min: -10, max: 10, step: 0.5, unit: "%" },
    { key: "volume", label: "Sales Volume Change", min: -20, max: 20, step: 1, unit: "%" },
    { key: "wage", label: "Wage Cost Change", min: -5, max: 15, step: 0.5, unit: "%" },
    { key: "rent", label: "Rent Change", min: -15, max: 15, step: 0.5, unit: "%" },
    { key: "input", label: "Input / Claims Cost Change", min: -10, max: 15, step: 0.5, unit: "%" },
    { key: "rate", label: "HIBOR / Rate Change", min: -2, max: 3, step: 0.25, unit: " pp" },
  ];

  function recalc() {
    const s = state.sliders;
    const revPct = ((1 + s.price / 100) * (1 + s.volume / 100) - 1) * 100;
    const costDrag =
      coeffs.wage_share * s.wage +
      coeffs.rent_share * s.rent +
      coeffs.input_share * s.input +
      coeffs.rate_sensitivity * (s.rate * 4);
    const profitImpact = revPct - costDrag;

    const revEl = document.getElementById("sim-rev-impact");
    const profEl = document.getElementById("sim-profit-impact");
    revEl.textContent = `${revPct >= 0 ? "+" : ""}${revPct.toFixed(1)}%`;
    revEl.className = `sim-value ${revPct >= 0 ? "score-good" : "score-bad"}`;
    profEl.textContent = `${profitImpact >= 0 ? "+" : ""}${profitImpact.toFixed(1)} pts`;
    profEl.className = `sim-value ${profitImpact >= 0 ? "score-good" : "score-bad"}`;
  }

  container.innerHTML = "";
  for (const d of defs) {
    const div = document.createElement("div");
    div.className = "slider-item";
    div.innerHTML = `
      <label><span>${d.label}</span><span id="val-${d.key}">${state.sliders[d.key]}${d.unit}</span></label>
      <input type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${state.sliders[d.key]}" />
    `;
    const input = div.querySelector("input");
    input.addEventListener("input", () => {
      state.sliders[d.key] = Number(input.value);
      div.querySelector(`#val-${d.key}`).textContent = `${state.sliders[d.key]}${d.unit}`;
      recalc();
    });
    container.appendChild(div);
  }
  recalc();
}

async function renderCompareMode() {
  const selWrap = document.getElementById("compare-selectors");
  const grid = document.getElementById("compare-grid");
  selWrap.innerHTML = "";
  for (let i = 0; i < 3; i++) {
    const sel = document.createElement("select");
    for (const ind of state.manifest.industries) {
      const opt = document.createElement("option");
      opt.value = ind.id;
      opt.textContent = ind.name;
      if (ind.id === state.compareIds[i]) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => {
      state.compareIds[i] = sel.value;
      renderCompareMode();
    });
    selWrap.appendChild(sel);
  }

  grid.innerHTML = `<span class="muted">Loading comparison…</span>`;
  const snaps = await Promise.all(state.compareIds.map((id) => loadIndustrySnapshot(id)));
  grid.innerHTML = "";
  for (const snap of snaps) {
    const div = document.createElement("div");
    div.className = "compare-card";
    const fmt = (k) => (snap.scores[k].score !== null ? snap.scores[k].score.toFixed(1) : "—");
    div.innerHTML = `
      <h3 style="margin:0 0 8px;">${snap.industry_name}</h3>
      <div>Revenue: <strong class="${scoreColorClass("revenue", snap.scores.revenue.score)}">${fmt("revenue")}</strong></div>
      <div>Profit: <strong class="${scoreColorClass("profit", snap.scores.profit.score)}">${fmt("profit")}</strong></div>
      <div>Risk/Debt: <strong class="${scoreColorClass("risk", snap.scores.risk.score)}">${fmt("risk")}</strong> <span class="muted">(higher=risk)</span></div>
      <p class="muted" style="margin:8px 0 0;">${(snap.executive_bullets[0] || {}).text || ""}</p>
    `;
    grid.appendChild(div);
  }
}

function renderWhatChanged(manifest) {
  const sec = document.getElementById("what-changed-section");
  const body = document.getElementById("what-changed-body");
  const wc = manifest.what_changed || {};
  const alerts = wc.active_alerts || [];
  const changes = wc.score_changes || [];
  if (!alerts.length && !changes.length) {
    sec.classList.add("hidden");
    return;
  }
  sec.classList.remove("hidden");
  const parts = [];
  if (alerts.length) {
    parts.push(
      `<div><strong>Threshold Alerts:</strong><ul class="exec-bullets" style="margin-top:4px;">` +
        alerts.map((a) => `<li><span class="badge badge-stale">${a.industry_name}</span> ${a.message}</li>`).join("") +
        `</ul></div>`
    );
  }
  if (changes.length) {
    parts.push(
      `<div style="margin-top:8px;"><strong>Score Moves Since Prior Snapshot:</strong> ` +
        changes.map((c) => `<span class="badge badge-secondary">${c.industry_name} ${c.score}: ${c.previous} → ${c.current} (${c.delta > 0 ? "+" : ""}${c.delta})</span>`).join(" ") +
        `</div>`
    );
  }
  body.innerHTML = parts.join("");
}

function renderCustomerSegments(snapshot) {
  const sec = document.getElementById("segments-section");
  const grid = document.getElementById("segments-grid");
  const segs = snapshot.customer_segments || [];
  if (!segs.length) {
    sec.classList.add("hidden");
    return;
  }
  sec.classList.remove("hidden");
  grid.innerHTML = "";
  for (const seg of segs) {
    const card = document.createElement("div");
    card.className = "ind-card";
    card.innerHTML = `
      <div class="ind-header">
        <h3 class="ind-title">${seg.title}</h3>
        <span class="badge badge-fresh">${seg.period || ""}</span>
      </div>
      <div class="ind-chart" style="height:230px;"></div>
      <div class="ind-footer">
        <span>Unit: ${seg.unit}</span>
        <span>Source: <a href="${seg.source_url}" target="_blank" rel="noopener">${seg.source}</a></span>
      </div>
    `;
    grid.appendChild(card);
    window.HKCharts.renderBarSegmentChart(card.querySelector(".ind-chart"), seg);
  }
}

function renderNowcastAndProductivity(snapshot) {
  const sec = document.getElementById("nowcast-section");
  const grid = document.getElementById("nowcast-grid");
  const nc = snapshot.nowcast;
  const coeffs = snapshot.scenario_coefficients || {};
  if (!nc || (!nc.revenue && !nc.profit)) {
    sec.classList.add("hidden");
    return;
  }
  sec.classList.remove("hidden");
  document.getElementById("nowcast-note").textContent = nc.model_note || "";
  grid.innerHTML = "";

  const makeCard = (title, obj) => {
    const div = document.createElement("div");
    div.className = "compare-card";
    if (!obj || obj.status !== "ok") {
      div.innerHTML = `<h3 style="margin:0 0 6px;">${title}</h3><span class="muted">Insufficient history for nowcast.</span>`;
      return div;
    }
    div.innerHTML = `
      <h3 style="margin:0 0 6px;">${title}</h3>
      <div>Next-period estimate: <strong>${obj.next_period_estimate}</strong> <span class="badge badge-secondary">${obj.direction}</span></div>
      <div class="muted">1-sigma band: ${obj.band_low} – ${obj.band_high}</div>
      <div class="muted" style="margin-top:4px;">Back-test (n=${obj.backtest_n}): MAE <strong>${obj.backtest_mae}</strong> pts · Hit rate <strong>${obj.backtest_hit_rate_pct}%</strong></div>
    `;
    return div;
  };

  grid.appendChild(makeCard("Revenue Score Nowcast", nc.revenue));
  grid.appendChild(makeCard("Profit Score Nowcast", nc.profit));

  const prod = document.createElement("div");
  prod.className = "compare-card";
  const vaLine = coeffs.va_per_person_hkd_k
    ? `<div>Value added / person: <strong>HK$${coeffs.va_per_person_hkd_k.toLocaleString()}k</strong> (${coeffs.va_reference_year})</div>`
    : `<div class="muted">No Four-Key VA/person breakdown published for this sector.</div>`;
  prod.innerHTML = `
    <h3 style="margin:0 0 6px;">Productivity &amp; Cost Calibration</h3>
    ${vaLine}
    <div class="muted" style="margin-top:4px;">Wage share: ${(coeffs.wage_share * 100).toFixed(0)}% · Rent: ${(coeffs.rent_share * 100).toFixed(0)}% · Input: ${(coeffs.input_share * 100).toFixed(0)}%</div>
    <div class="muted">${coeffs.calibration_status || "Phase 1 baseline"}</div>
  `;
  grid.appendChild(prod);
}

async function renderCurrentIndustry() {
  window.HKCharts.disposeAllCharts();
  document.getElementById("drilldown-section").classList.add("hidden");
  const snapshot = await loadIndustrySnapshot(state.currentIndustry);
  const events = getRelevantEvents(snapshot.industry_id);

  renderScores(snapshot);
  renderExecutiveBullets(snapshot);
  renderWhatChanged(state.manifest);
  renderNowcastAndProductivity(snapshot);
  renderEventsStrip(events);
  renderSpreadAndBacktest(snapshot, events);
  renderCustomerSegments(snapshot);
  renderTabs(snapshot);
  renderIndicatorCards(snapshot, events);
  renderScenario(snapshot);

  document.getElementById("footer-versions").textContent =
    `Schema v${snapshot.schema_version} · Registry ${snapshot.registry_version} · Events ${snapshot.events_version} · Snapshot generated ${snapshot.generated_at_hkt} (MacBook local ETL; if offline, site serves last good snapshot).`;
}

function wireExportButtons() {
  document.getElementById("btn-export-json").addEventListener("click", async () => {
    const snap = await loadIndustrySnapshot(state.currentIndustry);
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hk-industry-${snap.industry_id}.json`;
    a.click();
  });

  document.getElementById("btn-export-csv").addEventListener("click", async () => {
    const snap = await loadIndustrySnapshot(state.currentIndustry);
    const lines = ["indicator_id,name,relevance,is_combined,period,value,unit,source"];
    for (const ind of snap.indicators) {
      if (ind.relevance < 2) continue;
      for (const o of ind.observations || []) {
        lines.push(
          `"${ind.indicator_id}","${ind.name.replace(/"/g, '""')}",${ind.relevance},${ind.is_combined},"${o.period}",${o.value},"${ind.unit || ""}","${ind.source.replace(/"/g, '""')}"`
        );
      }
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hk-industry-${snap.industry_id}-observations.csv`;
    a.click();
  });

  document.getElementById("btn-copy-sources").addEventListener("click", async () => {
    const snap = await loadIndustrySnapshot(state.currentIndustry);
    const urls = [...new Set(snap.indicators.filter((i) => i.relevance >= 2 && i.source_url).map((i) => `${i.source}: ${i.source_url}`))];
    await navigator.clipboard.writeText(urls.join("\n"));
    alert(`Copied ${urls.length} official source links to clipboard.`);
  });
}

async function init() {
  try {
    const [manifest, eventsRegistry] = await Promise.all([
      fetchJson("data/manifest.json"),
      fetchJson("data/events.json"),
    ]);
    state.manifest = manifest;
    state.eventsRegistry = eventsRegistry;

    document.getElementById("manifest-timestamp").textContent =
      `Data updated: ${manifest.generated_at_hkt.replace("T", " ")} HKT`;

    const sel = document.getElementById("industry-select");
    for (const ind of manifest.industries) {
      const opt = document.createElement("option");
      opt.value = ind.id;
      opt.textContent = ind.name;
      sel.appendChild(opt);
    }

    const hashId = location.hash.replace(/^#/, "");
    if (hashId && manifest.industries.some((i) => i.id === hashId)) {
      state.currentIndustry = hashId;
    }
    sel.value = state.currentIndustry;

    sel.addEventListener("change", () => {
      state.currentIndustry = sel.value;
      state.currentTab = "all";
      location.hash = sel.value;
      renderCurrentIndustry();
    });

    document.getElementById("range-select").addEventListener("change", (e) => {
      state.rangeYears = e.target.value;
      renderCurrentIndustry();
    });
    document.getElementById("toggle-annotations").addEventListener("change", (e) => {
      state.showAnnotations = e.target.checked;
      renderCurrentIndustry();
    });
    document.getElementById("toggle-bg-events").addEventListener("change", (e) => {
      state.showBgEvents = e.target.checked;
      renderCurrentIndustry();
    });
    document.getElementById("toggle-bg-indicators").addEventListener("change", (e) => {
      state.showBgIndicators = e.target.checked;
      renderCurrentIndustry();
    });

    document.getElementById("btn-compare").addEventListener("click", () => {
      document.getElementById("compare-section").classList.toggle("hidden");
      if (!document.getElementById("compare-section").classList.contains("hidden")) {
        renderCompareMode();
      }
    });
    document.getElementById("btn-close-compare").addEventListener("click", () => {
      document.getElementById("compare-section").classList.add("hidden");
    });
    document.getElementById("btn-close-drilldown").addEventListener("click", () => {
      document.getElementById("drilldown-section").classList.add("hidden");
    });

    wireExportButtons();
    await renderCurrentIndustry();
  } catch (err) {
    document.getElementById("manifest-timestamp").textContent = "Error loading data";
    document.getElementById("scores-row").innerHTML =
      `<div class="panel"><strong>Failed to load dashboard data:</strong> ${err.message}</div>`;
  }
}

document.addEventListener("DOMContentLoaded", init);
