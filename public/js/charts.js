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
