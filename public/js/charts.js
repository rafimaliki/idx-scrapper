// Hand-rolled SVG bar chart — no charting library, styled entirely through
// CSS classes so it inherits the page's design tokens (see style.css .chart-*).
const SVG_NS = "http://www.w3.org/2000/svg";

export function barChart(items, unit = "") {
  const rowH = 30;
  const gap = 6;
  const width = 340;
  const labelW = 68;
  const barMaxW = width - labelW - 70;
  const max = Math.max(...items.map((i) => i.value), 1);
  const height = items.length * (rowH + gap) - gap;

  const svg = el("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "chart",
    role: "img",
    "aria-label": items.map((i) => `${i.label}: ${formatValue(i.value)}${unit}`).join(", "),
  });

  items.forEach((item, i) => {
    const y = i * (rowH + gap);
    const barW = Math.max((item.value / max) * barMaxW, 2);

    svg.append(
      el("text", { x: 0, y: y + rowH / 2 + 4, class: "chart-label" }, item.label),
      el("rect", { x: labelW, y: y + 4, width: barW, height: rowH - 8, class: "chart-bar" }),
      el("text", { x: labelW + barW + 6, y: y + rowH / 2 + 4, class: "chart-value" }, formatValue(item.value) + unit)
    );
  });

  return svg;
}

// Vertical diverging column chart, centered on a zero baseline — for signed data like
// % change. A horizontal diverging layout put labels and bars on the same line, which
// overflowed for anything longer than a couple characters; a vertical layout gives each
// category its own column, with the label underneath instead of beside the bar. `label`
// should fit its column (see the caller's width assumption below); pass `fullLabel` for
// the hover tooltip and aria text.
export function divergingBarChart(items, unit = "") {
  const width = 1100;
  const height = 260;
  const topPad = 22;
  const bottomPad = 40;
  const plotH = height - topPad - bottomPad;
  const baselineY = topPad + plotH / 2;
  const halfH = plotH / 2;
  const barHalfH = halfH - 16; // leaves room for the value label before it hits the baseline row
  const colW = width / items.length;
  const barW = Math.min(colW * 0.5, 40);
  const maxAbs = Math.max(...items.map((i) => Math.abs(i.value)), 0.01);

  const svg = el("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "chart chart-wide",
    role: "img",
    "aria-label": items
      .map((i) => `${i.fullLabel ?? i.label}: ${i.value >= 0 ? "+" : ""}${i.value.toFixed(2)}${unit}`)
      .join(", "),
  });

  svg.append(el("line", { x1: 0, y1: baselineY, x2: width, y2: baselineY, class: "chart-zero-line" }));

  items.forEach((item, i) => {
    const cx = i * colW + colW / 2;
    const barLen = Math.max((Math.abs(item.value) / maxAbs) * barHalfH, 1);
    const positive = item.value >= 0;
    const barY = positive ? baselineY - barLen : baselineY;
    const valueY = positive ? barY - 4 : baselineY + barLen + 12;
    const valueText = `${positive ? "+" : ""}${item.value.toFixed(2)}${unit}`;

    const g = el("g", {});
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = `${item.fullLabel ?? item.label}: ${valueText}`;
    g.appendChild(title);
    g.append(
      el("rect", { x: cx - barW / 2, y: barY, width: barW, height: barLen, class: `chart-bar-${positive ? "pos" : "neg"}` }),
      el("text", { x: cx, y: valueY, class: "chart-value", "text-anchor": "middle" }, valueText),
      el("text", { x: cx, y: baselineY + halfH + 18, class: "chart-label", "text-anchor": "middle" }, item.label)
    );
    svg.appendChild(g);
  });

  return svg;
}

// Line chart with a filled area, for a time series (e.g. daily closes). Points are
// spaced evenly by index, not by actual date gaps — fine for a roughly-regular trading
// calendar, wrong if the series has large uneven gaps. Each point gets a small marker
// with a native <title> tooltip (full label + exact value on hover); min/mid/max
// gridlines with value labels give a readable scale without needing to hover at all.
// `label` is the short axis text (e.g. "08-21"); pass `fullLabel` for the tooltip.
export function lineChart(items) {
  const width = 1000;
  const height = 260;
  const padTop = 16;
  const padBottom = 26;
  const padLeft = 56;
  const padRight = 12;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = items.map((i) => i.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const mid = (min + max) / 2;

  const xAt = (i) => padLeft + (items.length > 1 ? (i / (items.length - 1)) * plotW : plotW / 2);
  const yAt = (v) => padTop + (1 - (v - min) / range) * plotH;
  const points = items.map((item, i) => [xAt(i), yAt(item.value)]);

  const positive = items[items.length - 1].value >= items[0].value;
  const svg = el("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "chart chart-wide",
    role: "img",
    "aria-label": `${items[0].fullLabel ?? items[0].label}: ${items[0].value.toFixed(2)} to ${items[items.length - 1].fullLabel ?? items[items.length - 1].label}: ${items[items.length - 1].value.toFixed(2)}`,
  });

  for (const v of [min, mid, max]) {
    const y = yAt(v);
    svg.append(
      el("line", { x1: padLeft, y1: y, x2: padLeft + plotW, y2: y, class: "chart-gridline" }),
      el("text", { x: padLeft - 8, y: y + 4, class: "chart-value", "text-anchor": "end" }, v.toFixed(0))
    );
  }

  const lineStr = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaStr = `${padLeft},${padTop + plotH} ${lineStr} ${padLeft + plotW},${padTop + plotH}`;
  svg.append(
    el("polygon", { points: areaStr, class: `chart-area-${positive ? "pos" : "neg"}` }),
    el("polyline", { points: lineStr, class: `chart-line-${positive ? "pos" : "neg"}` })
  );

  const labelEvery = Math.max(1, Math.ceil(items.length / 6));
  items.forEach((item, i) => {
    const [x, y] = points[i];
    const g = el("g", {});
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = `${item.fullLabel ?? item.label}: ${item.value.toFixed(2)}`;
    g.appendChild(title);
    // The visible dot (r=3) is too small a target to reliably hover — a transparent
    // circle underneath it gives the tooltip a much bigger, real hit area. fill:none
    // would opt the circle out of pointer events entirely; fill:transparent keeps it
    // hoverable while staying invisible.
    g.appendChild(el("circle", { cx: x, cy: y, r: 10, class: "chart-dot-hit" }));
    g.appendChild(el("circle", { cx: x, cy: y, r: 3, class: `chart-dot-${positive ? "pos" : "neg"}` }));
    svg.appendChild(g);

    const isFirst = i === 0;
    const isLast = i === items.length - 1;
    if (isFirst || isLast || i % labelEvery === 0) {
      svg.append(
        el(
          "text",
          { x, y: height - 6, class: "chart-label", "text-anchor": isFirst ? "start" : isLast ? "end" : "middle" },
          item.label
        )
      );
    }
  });

  return svg;
}

function el(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

export function formatValue(n) {
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (abs >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (abs >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return n.toFixed(2);
}
