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

// Diverging bar chart, centered on zero — for signed data like % change, where
// magnitude-from-left bars (barChart above) don't make sense for negative values.
export function divergingBarChart(items, unit = "") {
  const rowH = 30;
  const gap = 6;
  const width = 400;
  const labelW = 118;
  const valueColW = 56;
  const barAreaW = width - labelW - valueColW;
  const zeroX = labelW + barAreaW / 2;
  const halfW = barAreaW / 2;
  const maxAbs = Math.max(...items.map((i) => Math.abs(i.value)), 0.01);
  const height = items.length * (rowH + gap) - gap;

  const svg = el("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "chart",
    role: "img",
    "aria-label": items.map((i) => `${i.label}: ${i.value >= 0 ? "+" : ""}${i.value.toFixed(2)}${unit}`).join(", "),
  });

  svg.append(el("line", { x1: zeroX, y1: 0, x2: zeroX, y2: height, class: "chart-zero-line" }));

  items.forEach((item, i) => {
    const y = i * (rowH + gap);
    const barLen = Math.max((Math.abs(item.value) / maxAbs) * halfW, 1);
    const positive = item.value >= 0;
    const barX = positive ? zeroX : zeroX - barLen;
    const valueX = positive ? zeroX + barLen + 6 : zeroX - barLen - 6;
    const valueText = `${positive ? "+" : ""}${item.value.toFixed(2)}${unit}`;

    svg.append(
      el("text", { x: 0, y: y + rowH / 2 + 4, class: "chart-label" }, item.label),
      el("rect", { x: barX, y: y + 4, width: barLen, height: rowH - 8, class: `chart-bar-${positive ? "pos" : "neg"}` }),
      el("text", { x: valueX, y: y + rowH / 2 + 4, class: "chart-value", "text-anchor": positive ? "start" : "end" }, valueText)
    );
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
