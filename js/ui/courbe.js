// Dessins partagés : courbe à toucher (glisser le doigt dessus affiche la valeur du jour visé) et barres par mois.

import { enJours, moisCourant, nomMoisSeul } from "../noyau/dates.js";
import { echapper, eurosRonds } from "../noyau/outils.js";

const L = 300, H = 120, MARGE = 8;
const courbes = new Map(); // id -> { points, x, y, repos, lire }

// points : [{ date, valeur, verse }] (au moins deux). `repos` : texte affiché quand on ne touche pas ;
// `lire(point)` : texte pendant qu'on touche ; `avecVerse` : ajoute la ligne de l'argent versé.
export function htmlCourbe(id, { points, repos, lire, titre, avecVerse = false }) {
  const t0 = enJours(points[0].date);
  const duree = enJours(points[points.length - 1].date) - t0 || 1;
  const valeurs = points.flatMap(p => avecVerse ? [p.valeur, p.verse] : [p.valeur]);
  let min = Math.min(...valeurs);
  let max = Math.max(...valeurs);
  const ecart = (max - min) || Math.max(1, Math.abs(max) * 0.1);
  min -= ecart * 0.1;
  max += ecart * 0.1;
  const x = p => MARGE + (enJours(p.date) - t0) / duree * (L - 2 * MARGE);
  const y = v => H - MARGE - (v - min) / (max - min) * (H - 2 * MARGE);
  const trace = (liste, cle) => liste.map(p => x(p).toFixed(1) + "," + y(p[cle]).toFixed(1)).join(" L");
  const ligne = "M" + trace(points, "valeur");
  const bas = avecVerse
    ? trace([...points].reverse(), "verse")
    : `${L - MARGE},${H} L${MARGE},${H}`;
  courbes.set(id, { points, x, y, repos, lire });
  return `
    <div class="lecture" id="lecture-${id}">${repos}</div>
    <svg class="courbe tactile" data-courbe="${id}" viewBox="0 0 ${L} ${H}" role="img" aria-label="${echapper(titre)}">
      <path class="courbe-aire${avecVerse ? " gain" : ""}" d="${ligne} L${bas} Z"/>
      ${avecVerse ? `<path class="courbe-ligne verse" d="M${trace(points, "verse")}"/>` : ""}
      <path class="courbe-ligne" pathLength="1" d="${ligne}"/>
      <g class="courbe-repere" hidden><line y1="0" y2="${H}"/><circle r="4"/></g>
    </svg>`;
}

function lireSous(svg, clientX) {
  const c = courbes.get(svg.dataset.courbe);
  const cadre = svg.getBoundingClientRect();
  const vise = (clientX - cadre.left) / cadre.width * L;
  const p = c.points.reduce((a, b) => Math.abs(c.x(b) - vise) < Math.abs(c.x(a) - vise) ? b : a);
  const repere = svg.querySelector(".courbe-repere");
  repere.removeAttribute("hidden");
  repere.firstElementChild.setAttribute("x1", c.x(p));
  repere.firstElementChild.setAttribute("x2", c.x(p));
  repere.lastElementChild.setAttribute("cx", c.x(p));
  repere.lastElementChild.setAttribute("cy", c.y(p.valeur));
  document.getElementById("lecture-" + svg.dataset.courbe).innerHTML = c.lire(p);
}

function relacher(svg) {
  svg.querySelector(".courbe-repere").setAttribute("hidden", "");
  document.getElementById("lecture-" + svg.dataset.courbe).innerHTML = courbes.get(svg.dataset.courbe).repos;
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initCourbes() {
  const viser = e => {
    const svg = e.target.closest?.("svg[data-courbe]");
    if (svg) lireSous(svg, e.clientX);
  };
  const quitter = e => {
    const svg = e.target.closest?.("svg[data-courbe]");
    if (!svg || (e.type === "pointerout" && svg.contains(e.relatedTarget))) return;
    relacher(svg);
  };
  document.addEventListener("pointerdown", viser);
  document.addEventListener("pointermove", viser);
  for (const type of ["pointerup", "pointercancel", "pointerout"]) document.addEventListener(type, quitter);
}

// Choix de la période, sous une courbe
export function htmlPeriodes(periodes, active) {
  if (periodes.length < 2) return "";
  return `<div class="periodes">${periodes.map(p =>
    `<button type="button" data-periode="${p.id}" class="${p.id === active ? "actif" : ""}" aria-pressed="${p.id === active}">${p.nom}</button>`).join("")}</div>`;
}

// Une barre par mois, le mois en cours en couleur pleine : serie = [{ mois, total }]
export function htmlHistogramme(serie) {
  const max = Math.max(...serie.map(p => p.total));
  return `<div class="histo">${serie.map(p => `
      <div class="histo-col${p.mois === moisCourant() ? " courant" : ""}">
        <small class="histo-val">${p.total > 0 ? eurosRonds(p.total) : "—"}</small>
        <div class="histo-zone"><div class="histo-barre" style="height:${p.total > 0 ? Math.max(4, Math.round(p.total / max * 100)) : 0}%"></div></div>
        <small class="histo-mois">${nomMoisSeul(p.mois, "short")}</small>
      </div>`).join("")}</div>`;
}
