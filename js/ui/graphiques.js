// Graphiques : répartition des dépenses, courbe d'épargne, histogramme sur 6 mois.

import { nomCategorie } from "../noyau/categories.js";
import { moisCourant, moisCourt, moisDecale, moisEntre } from "../noyau/dates.js";
import { serieEpargne } from "../noyau/epargne.js";
import { etat } from "../noyau/etat.js";
import { comparaisonMoisPrecedent, depensesParCategorie, variationPourcent } from "../noyau/operations.js";
import { centimesVersEuros, echapper, eurosRonds, somme } from "../noyau/outils.js";
import { cliquerBudget } from "./mouvements.js";
import { compteAffiche } from "./ongletsBanque.js";

// « +12 % » : en rouge si on dépense plus que le mois dernier, en couleur d'accent si moins
function texteVariation(actuel, precedent) {
  const pct = variationPourcent(actuel, precedent);
  if (pct === null) return null;
  const signe = pct > 0 ? "+" : pct < 0 ? "−" : "";
  const classe = pct > 0 ? "hausse" : pct < 0 ? "baisse" : "";
  return { texte: signe + Math.abs(pct) + " %", classe: classe };
}

function jourTexte(jour) {
  return jour === 1 ? "1er" : String(jour);
}

// « 10 % de moins que le mois dernier » (comparaison au même jour du mois)
function phraseVariation(actuel, precedent, aUnHistorique) {
  const pct = variationPourcent(actuel, precedent);
  if (pct === null) return aUnHistorique ? `<small class="variation">Nouveau ce mois-ci</small>` : "";
  if (pct === 0) return `<small class="variation">Comme le mois dernier</small>`;
  return pct > 0
    ? `<small class="variation hausse">${pct} % de plus que le mois dernier</small>`
    : `<small class="variation baisse">${-pct} % de moins que le mois dernier</small>`;
}

// « Où part l'argent » : total du mois, une seule barre partagée en couleurs,
// puis chaque catégorie avec sa couleur et sa part (les barres une à une sont réservées aux budgets)
export function afficherRepartition() {
  for (const portee of ["perso", "commun"]) {
    const zone = document.getElementById("graphique-" + portee);
    const compteVu = compteAffiche(portee);
    const lignes = depensesParCategorie(portee, undefined, undefined, compteVu);
    const total = lignes.reduce((s, l) => s + l.montant, 0);
    if (total === 0) {
      zone.innerHTML = `<div class="mu">Pas encore de dépense ce mois-ci.</div>`;
      continue;
    }
    const parts = lignes.slice(0, 5).map(l => ({ ...l }));
    const reste = lignes.slice(5).reduce((s, l) => s + l.montant, 0);
    if (reste > 0) parts.push({ categorie: null, montant: reste });

    const comp = comparaisonMoisPrecedent(portee, undefined, compteVu);
    const categoriesAutres = lignes.slice(5).map(l => l.categorie);

    zone.innerHTML = `
      <div class="moyen">${centimesVersEuros(total)}</div>
      <div class="repartition" aria-hidden="true">${parts.map((p, i) =>
        `<i class="pt${i + 1}" style="flex-grow:${p.montant}"></i>`).join("")}</div>`
      + parts.map((p, i) => {
        const autres = p.categorie === null;
        const pct = Math.max(1, Math.round(p.montant / total * 100));
        const avant = autres
          ? categoriesAutres.reduce((s, c) => s + (comp.parCategorie[c] || 0), 0)
          : (comp.parCategorie[p.categorie] || 0);
        return `
        <div class="part${autres ? "" : " cliquable"}"${autres ? "" : ` data-detail="${portee}:${echapper(p.categorie)}" data-compte-vu="${echapper(compteVu)}"`}>
          <i class="point pt${i + 1}"></i>
          <div>${autres ? "Autres" : nomCategorie(p.categorie)}${phraseVariation(p.montant, avant, comp.total > 0)}</div>
          <span class="part-pct">${pct} %</span>
          <strong>${centimesVersEuros(p.montant)}</strong>
        </div>`;
      }).join("");
  }
}

export function afficherCourbeEpargne() {
  const zone = document.getElementById("graphique-epargne");
  const serie = serieEpargne();
  if (serie.length < 2) {
    zone.innerHTML = `<div class="mu">La courbe apparaîtra dès que tu auras deux mois d'historique.</div>`;
    return;
  }
  const L = 300, H = 110, marge = 8;
  const valeurs = serie.map(p => p.valeur);
  let min = Math.min(...valeurs);
  let max = Math.max(...valeurs);
  const ecart = (max - min) || Math.max(1, Math.abs(max) * 0.1);
  min -= ecart * 0.15;
  max += ecart * 0.15;
  const x = i => marge + i * (L - 2 * marge) / (serie.length - 1);
  const y = v => H - marge - (v - min) / (max - min) * (H - 2 * marge);
  const points = serie.map((p, i) => x(i).toFixed(1) + "," + y(p.valeur).toFixed(1));
  const ligne = "M" + points.join(" L");
  const aire = ligne + " L" + x(serie.length - 1).toFixed(1) + "," + H
    + " L" + x(0).toFixed(1) + "," + H + " Z";
  const cercles = serie.map((p, i) =>
    `<circle class="courbe-point" cx="${x(i).toFixed(1)}" cy="${y(p.valeur).toFixed(1)}" r="3"/>`).join("");
  const premier = serie[0];
  const dernier = serie[serie.length - 1];
  const delta = dernier.valeur - premier.valeur;
  const signe = delta >= 0 ? "+" : "−";
  zone.innerHTML = `
    <div class="mu">Épargne et placements</div>
    <div class="moyen">${centimesVersEuros(dernier.valeur)}</div>
    <div class="mu">${signe} ${centimesVersEuros(Math.abs(delta))} depuis ${moisCourt(premier.mois)} (versements inclus)</div>
    <svg class="courbe" viewBox="0 0 ${L} ${H}" role="img" aria-label="Évolution de l'épargne">
      <path class="courbe-aire" d="${aire}"/>
      <path class="courbe-ligne" pathLength="1" d="${ligne}"/>
      ${cercles}
    </svg>
    <div class="courbe-axe"><span>${moisCourt(premier.mois)}</span><span>${moisCourt(dernier.mois)}</span></div>`;
}

export function afficherHistogrammeMois() {
  const zone = document.getElementById("graphique-mois");
  const courant = moisCourant();
  const serie = moisEntre(moisDecale(-5), courant).map(m => ({
    mois: m,
    total: somme(etat.operations.filter(o => o.sens === "depense" && o.date.startsWith(m)))
  }));
  const max = Math.max(...serie.map(p => p.total));
  if (max === 0) {
    zone.innerHTML = `<div class="mu">Pas encore de dépenses à comparer.</div>`;
    return;
  }
  const passes = serie.filter(p => p.mois !== courant && p.total > 0);
  const moyenne = passes.length > 0
    ? Math.round(passes.reduce((s, p) => s + p.total, 0) / passes.length) : null;

  // Total du mois en cours comparé au mois précédent, arrêté au même jour (perso + commun)
  const totalJour = serie[serie.length - 1].total;
  const refs = ["perso", "commun"].map(p => comparaisonMoisPrecedent(p));
  const totalPrec = refs[0].total + refs[1].total;
  const vTotal = texteVariation(totalJour, totalPrec);
  const comparaison = vTotal
    ? `<div class="mu">Le ${jourTexte(refs[0].jour)} : ${centimesVersEuros(totalJour)}, contre ${centimesVersEuros(totalPrec)}
        le ${jourTexte(refs[0].jourPrecedent)} du mois dernier
        (<b class="${vTotal.classe}">${vTotal.texte}</b>).</div>`
    : `<div class="mu">Aucune dépense à la même date le mois dernier : pas de comparaison.</div>`;

  const colonnes = serie.map(p => {
    const hauteur = p.total > 0 ? Math.max(4, Math.round(p.total / max * 100)) : 0;
    const [a, m] = p.mois.split("-").map(Number);
    const nom = new Date(a, m - 1, 1).toLocaleDateString("fr-FR", { month: "short" });
    return `
      <div class="histo-col${p.mois === courant ? " courant" : ""}">
        <small class="histo-val">${p.total > 0 ? eurosRonds(p.total) : "—"}</small>
        <div class="histo-zone"><div class="histo-barre" style="height:${hauteur}%"></div></div>
        <small class="histo-mois">${echapper(nom)}</small>
      </div>`;
  }).join("");

  zone.innerHTML = `
    <div class="histo">${colonnes}</div>
    ${comparaison}
    ${moyenne !== null
      ? `<div class="mu">Moyenne des mois précédents : ${centimesVersEuros(moyenne)}. Le mois en cours (en couleur pleine) n'est pas terminé.</div>`
      : `<div class="mu">Le mois en cours (en couleur pleine) n'est pas terminé.</div>`}`;
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initGraphiques() {
  document.getElementById("graphique-perso").addEventListener("click", cliquerBudget);
  document.getElementById("graphique-commun").addEventListener("click", cliquerBudget);
}
