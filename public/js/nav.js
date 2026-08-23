// Single source of truth for the top nav — add a page here, it shows up everywhere.
const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/reports.html", label: "Reports" },
  { href: "/explorer.html", label: "API Explorer" },
  { href: "/how-it-works.html", label: "How It Works" },
];

const nav = document.createElement("nav");
nav.className = "nav";
nav.innerHTML = LINKS.map(
  (l) => `<a href="${l.href}"${l.href === location.pathname ? ' class="active"' : ""}>${l.label}</a>`
).join("");
document.currentScript.after(nav);
