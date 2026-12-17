/* ECharts rendering helpers + Plan Section 3K event/policy annotations */

const EVENT_COLORS = {
  epidemic: { line: "#dc2626", area: "rgba(220, 38, 38, 0.10)" },
  financial_crisis: { line: "#ea580c", area: "rgba(234, 88, 12, 0.11)" },
  government_policy: { line: "#2563eb", area: "rgba(37, 99, 235, 0.08)" },
  social_political: { line: "#ca8a04", area: "rgba(202, 138, 4, 0.11)" },
  external_shock: { line: "#0891b2", area: "rgba(8, 145, 178, 0.10)" },
  methodology_break: { line: "#7c3aed", area: "rgba(124, 58, 237, 0.12)" },
};

const chartInstances = new Map();

function disposeAllCharts() {
  for (const inst of chartInstances.values()) {
    try { inst.dispose(); } catch (_) {}
  }
  chartInstances.clear();
}

function periodToNumeric(p) {
  const s = String(p || "").trim();
  if (/^\d{4}-Q[1-4]$/.test(s)) {
    const [yr, q] = s.split("-Q");
    return Number(yr) + (Number(q) * 3 - 1) / 12;
  }
  if (/^\d{4}-\d{2}/.test(s)) {
    return Number(s.slice(0, 4)) + (Number(s.slice(5, 7)) - 1) / 12;
  }
  if (/^\d{4}$/.test(s)) {
    return Number(s) + 0.5;
  }
  return NaN;
}

function findNearestPeriod(periods, targetDateStr) {
  const t = periodToNumeric(targetDateStr);
  if (Number.isNaN(t) || !periods.length) return null;
  const first = periodToNumeric(periods[0]);
  const last = periodToNumeric(periods[periods.length - 1]);
  if (t < first - 0.15 || t > last + 0.15) return null;
  let best = periods[0];
  let bestDiff = Infinity;
  for (const p of periods) {
    const diff = Math.abs(periodToNumeric(p) - t);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = p;
    }
  }
  return best;
}

function buildEventMarks(periods, events, showAnnotations, compact) {
  if (!showAnnotations || !events || !events.length || !periods.length) {
    return { markLine: undefined, markArea: undefined };
  }
  const firstNum = periodToNumeric(periods[0]);
  const lastNum = periodToNumeric(periods[periods.length - 1]);
  const spanYears = lastNum - firstNum;

  // Density control: on long ranges (>8 yrs) in compact cards, show relevance 3 + methodology breaks
  const filtered = events.filter((ev) => {
    if (compact && spanYears > 8 && ev._rel < 3 && ev.category !== "methodology_break") {
      return false;
    }
    return true;
  });

  const lines = [];
  const areas = [];

  for (const ev of filtered) {
    const palette = EVENT_COLORS[ev.category] || EVENT_COLORS.government_policy;
    if (ev.end) {
      const sNum = periodToNumeric(ev.start);
      const eNum = periodToNumeric(ev.end);
      if (eNum < firstNum || sNum > lastNum) continue;
      const startP = findNearestPeriod(periods, ev.start) || periods[0];
      const endP = findNearestPeriod(periods, ev.end) || periods[periods.length - 1];
      areas.push([
        {
          name: compact ? "" : ev.title.slice(0, 18),
          xAxis: startP,
          itemStyle: { color: palette.area },
          label: { show: !compact, fontSize: 10, color: palette.line, position: "insideTopLeft" },
        },
        { xAxis: endP },
      ]);
    } else {
      const p = findNearestPeriod(periods, ev.start);
      if (!p) continue;
      const isBreak = ev.category === "methodology_break" || ev.series_break;
      lines.push({
        name: ev.title,
        xAxis: p,
        lineStyle: {
          color: palette.line,
          type: isBreak ? "dotted" : "dashed",
          width: isBreak ? 2 : 1.2,
        },
        label: {
          show: !compact,
          formatter: isBreak ? "RBC Break" : ev.start.slice(0, 4),
          fontSize: 9.5,
          color: palette.line,
          position: "insideEndTop",
        },
      });
    }
  }

  return {
    markLine: lines.length ? { symbol: ["none", "none"], silent: false, data: lines } : undefined,
    markArea: areas.length ? { silent: true, data: areas } : undefined,
  };
}

function renderTimeSeriesChart(containerEl, cfg) {
  if (!window.echarts || !containerEl) return;
  const { periods, seriesList, unit, events, showAnnotations, compact } = cfg;
  const existing = chartInstances.get(containerEl);
  if (existing) existing.dispose();

  const chart = window.echarts.init(containerEl);
  chartInstances.set(containerEl, chart);

  const marks = buildEventMarks(periods, events, showAnnotations, compact);
  const colors = ["#1d4ed8", "#d97706", "#0f766e", "#7c3aed"];

  const echartsSeries = seriesList.map((s, idx) => ({
    name: s.name,
    type: "line",
    data: s.values,
    smooth: false,
    showSymbol: periods.length <= 24,
    symbolSize: 4,
    lineStyle: { width: idx === 0 ? 2.2 : 1.8, color: colors[idx % colors.length] },
    itemStyle: { color: colors[idx % colors.length] },
    markLine: idx === 0 ? marks.markLine : undefined,
    markArea: idx === 0 ? marks.markArea : undefined,
  }));

  chart.setOption({
    animation: false,
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: "rgba(15, 23, 42, 0.94)",
      borderColor: "#334155",
      textStyle: { color: "#f8fafc", fontSize: 12 },
    },
    legend: seriesList.length > 1 ? { top: 0, textStyle: { fontSize: 11 } } : undefined,
    grid: {
      left: 52,
      right: 16,
      top: seriesList.length > 1 ? 30 : 16,
      bottom: 28,
    },
    xAxis: {
      type: "category",
      data: periods,
      axisLabel: { fontSize: 10.5, color: "#475569" },
    },
    yAxis: {
      type: "value",
      name: unit || "",
      nameTextStyle: { fontSize: 10, color: "#64748b" },
      axisLabel: { fontSize: 10.5, color: "#475569" },
      splitLine: { lineStyle: { color: "#e2e8f0" } },
      scale: true,
    },
    series: echartsSeries,
  });
}

window.addEventListener("resize", () => {
  for (const inst of chartInstances.values()) {
    try { inst.resize(); } catch (_) {}
  }
});

function renderBarSegmentChart(containerEl, seg) {
  if (!window.echarts || !containerEl || !seg || !seg.items || !seg.items.length) return;
  const existing = chartInstances.get(containerEl);
  if (existing) existing.dispose();

  const chart = window.echarts.init(containerEl);
  chartInstances.set(containerEl, chart);

  const labels = seg.items.map((i) => i.label.length > 26 ? i.label.slice(0, 25) + "…" : i.label);
  const hasGender = seg.items.some((i) => i.male !== undefined && i.female !== undefined);

  const series = hasGender
    ? [
        { name: "Male", type: "bar", data: seg.items.map((i) => i.male), itemStyle: { color: "#1d4ed8" } },
        { name: "Female", type: "bar", data: seg.items.map((i) => i.female), itemStyle: { color: "#0f766e" } },
      ]
    : [
        { name: seg.unit || "Value", type: "bar", data: seg.items.map((i) => i.value), itemStyle: { color: "#2563eb" } },
      ];

  chart.setOption({
    animation: false,
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
    legend: hasGender ? { top: 0, textStyle: { fontSize: 11 } } : undefined,
    grid: { left: 130, right: 18, top: hasGender ? 26 : 10, bottom: 24 },
    xAxis: { type: "value", name: seg.unit || "", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
    yAxis: { type: "category", data: labels, inverse: true, axisLabel: { fontSize: 10.5 } },
    series,
  });
}

window.HKCharts = {
  disposeAllCharts,
  renderTimeSeriesChart,
  renderBarSegmentChart,
  periodToNumeric,
};
