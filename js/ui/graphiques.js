// Graphiques : répartition des dépenses, courbe d'épargne, histogramme sur 6 mois.

import { nomCategorie } from "../noyau/categories.js";
import { aujourdhui, dateLisible, moisCourant, moisDecale, moisEntre, moisPrecedent } from "../noyau/dates.js";
import { etat } from "../noyau/etat.js";
import { comparaisonMoisPrecedent, depensesParCategorie, variationPourcent } from "../noyau/operations.js";
import { centimesVersEuros, echapper, eurosRonds, somme } from "../noyau/outils.js";
import { choisirPeriode, periodesUtiles, premierJour, serieTotale } from "../noyau/patrimoine.js";
import { htmlCourbe, htmlPeriodes } from "./courbe.js";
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
function phraseVariation(actuel, precedent, aUnHistorique, passe) {
  const pct = variationPourcent(actuel, precedent);
  const avant = passe ? "le mois d'avant" : "le mois dernier";
  if (pct === null) return aUnHistorique ? `<small class="variation">Nouveau ce mois-${passe ? "là" : "ci"}</small>` : "";
  if (pct === 0) return `<small class="variation">Comme ${avant}</small>`;
  return pct > 0
    ? `<small class="variation hausse">${pct} % de plus que ${avant}</small>`
    : `<small class="variation baisse">${-pct} % de moins que ${avant}</small>`;
}

// « Où part l'argent » : total du mois, une seule barre partagée en couleurs,
// puis chaque catégorie avec sa couleur et sa part (les barres une à une sont réservées aux budgets)
export function afficherRepartition() {
  for (const portee of ["perso", "commun"]) {
    document.getElementById("graphique-" + portee).innerHTML = htmlRepartition(portee, compteAffiche(portee));
  }
}

// mois : un mois passé, comparé en entier au mois d'avant ; sans lui, le mois en cours, comparé au même jour
export function htmlRepartition(portee, compteVu, mois) {
  const lignes = depensesParCategorie(portee, mois, undefined, compteVu);
  const total = lignes.reduce((s, l) => s + l.montant, 0);
  if (total === 0) return `<div class="mu">${mois ? "Aucune dépense ce mois-là." : "Pas encore de dépense ce mois-ci."}</div>`;
  const parts = lignes.slice(0, 5).map(l => ({ ...l }));
  const reste = lignes.slice(5).reduce((s, l) => s + l.montant, 0);
  if (reste > 0) parts.push({ categorie: null, montant: reste });

  const comp = mois ? moisEntier(portee, moisPrecedent(mois), compteVu) : comparaisonMoisPrecedent(portee, undefined, compteVu);
  const categoriesAutres = lignes.slice(5).map(l => l.categorie);

  return `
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
      <div class="part${autres ? "" : " cliquable"}"${autres ? "" : ` data-detail="${portee}:${echapper(p.categorie)}" data-compte-vu="${echapper(compteVu)}" data-mois="${mois || ""}"`}>
        <i class="point pt${i + 1}"></i>
        <div>${autres ? "Autres" : nomCategorie(p.categorie)}${phraseVariation(p.montant, avant, comp.total > 0, Boolean(mois))}</div>
        <span class="part-pct">${pct} %</span>
        <strong>${centimesVersEuros(p.montant)}</strong>
      </div>`;
    }).join("");
}

function moisEntier(portee, mois, compteVu) {
  const lignes = depensesParCategorie(portee, mois, undefined, compteVu);
  return { total: somme(lignes), parCategorie: Object.fromEntries(lignes.map(l => [l.categorie, l.montant])) };
}

// Évolution de l'argent : tous les comptes, ou seulement l'épargne et les placements
let contenu = "tout";
let periode = "3m";

export function afficherCourbeEpargne() {
  const zone = document.getElementById("graphique-epargne");
  const debut = premierJour();
  if (debut === aujourdhui()) {
    zone.innerHTML = `<div class="mu">La courbe apparaîtra dès demain.</div>`;
    return;
  }
  // Comptes archivés compris : ils gardent leur historique
  const comptes = etat.comptes.filter(c => c.type !== "externe" && (contenu === "tout" || c.type !== "courant"));
  const p = choisirPeriode(periode, debut);
  const points = serieTotale(comptes, p.debut);
  const dernier = points[points.length - 1];
  const delta = dernier.valeur - points[0].valeur;
  const texte = (point, detail) => `
    <div class="moyen">${centimesVersEuros(point.valeur)}</div>
    <div class="mu">${detail}</div>`;
  const choix = [["tout", "Tous les comptes"], ["epargne", "Épargne et placements"]];
  zone.innerHTML = `
    <div class="periodes contenu">${choix.map(([id, nom]) =>
      `<button type="button" data-contenu="${id}" class="${id === contenu ? "actif" : ""}" aria-pressed="${id === contenu}">${nom}</button>`).join("")}</div>`
    + htmlCourbe("argent", {
      points,
      titre: "Évolution : " + centimesVersEuros(dernier.valeur),
      repos: texte(dernier, `<b class="${delta >= 0 ? "succes" : "texte-alerte"}">${delta >= 0 ? "+" : "−"} ${centimesVersEuros(Math.abs(delta))}</b> depuis le ${dateLisible(p.debut)}`),
      lire: point => texte(point, "le " + dateLisible(point.date))
    })
    + htmlPeriodes(periodesUtiles(debut), p.id);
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
  document.getElementById("graphique-epargne").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.contenu) contenu = b.dataset.contenu;
    if (b.dataset.periode) periode = b.dataset.periode;
    afficherCourbeEpargne();
  });
}
