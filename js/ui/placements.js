// Onglet Placements : saisie et historique des valorisations.

import { etat, sauvegarder } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, eurosVersCentimes, nouvelEnregistrement } from "../noyau/outils.js";
import { comptesActifs, estPlacement, netVerse, valeurEstimee } from "../noyau/comptes.js";
import { bilanAnnuel, debutSuivi, seriePlacement, verseAu } from "../noyau/placements.js";
import { aujourdhui, dateLisible, enJours } from "../noyau/dates.js";
import { choisirPeriode, periodesUtiles, serieTotale } from "../noyau/patrimoine.js";
import { rafraichir } from "../rendu.js";
import { htmlCourbe, htmlPeriodes } from "./courbe.js";
import { supprimerAvecAnnulation } from "./notifications.js";

// Bandeau du haut : valeur totale des placements, gain et total versé
export function afficherBandeauPlacements() {
  const zone = document.getElementById("carte-placements");
  const comptes = comptesActifs().filter(estPlacement);
  if (comptes.length === 0) {
    zone.innerHTML = "";
    return;
  }
  const valeur = comptes.reduce((s, c) => s + valeurEstimee(c), 0);
  const verse = comptes.reduce((s, c) => s + netVerse(c), 0);
  const gain = valeur - verse;
  const signe = gain >= 0 ? "+" : "−";
  const pct = verse > 0
    ? " (" + signe + (Math.abs(gain) / verse * 100).toFixed(1).replace(".", ",") + " %)"
    : "";
  zone.innerHTML = `
    <div class="total-page">
        <div class="petit">Valeur totale des placements</div>
        <div class="gros">${centimesVersEuros(valeur)}</div>
        <div class="petit">Gain ${signe} ${centimesVersEuros(Math.abs(gain))}${pct}, pour ${centimesVersEuros(verse)} versés</div>
    </div>`;
}
// Sous le total : la courbe de tous les placements réunis, et ce qui a été gagné sur la période
let periode = "tout";

export function afficherCourbeTotale() {
  const zone = document.getElementById("courbe-placements");
  const comptes = comptesActifs().filter(estPlacement);
  const debut = comptes.map(c => debutSuivi(c)).sort()[0];
  if (!debut || debut === aujourdhui()) {
    zone.innerHTML = "";
    return;
  }
  const p = choisirPeriode(periode, debut);
  const points = serieTotale(comptes, p.debut);
  const premier = points[0], dernier = points[points.length - 1];
  const verse = dernier.verse - premier.verse;
  const gain = dernier.valeur - premier.valeur - verse;
  const colore = montant => `<b class="${montant >= 0 ? "succes" : "texte-alerte"}">${montant >= 0 ? "+" : "−"} ${centimesVersEuros(Math.abs(montant))}</b>`;
  const texte = (titre, detail) => `<div>${titre}</div><div class="mu">${detail}</div>`;
  zone.innerHTML = htmlCourbe("placements", {
    points, avecVerse: true,
    titre: "Placements : " + centimesVersEuros(dernier.valeur),
    repos: texte(`${colore(gain)} ${gain >= 0 ? "gagnés" : "perdus"} depuis le ${dateLisible(p.debut)}`,
      verse === 0 ? "Aucun versement sur la période"
        : `${verse > 0 ? "Et" : "Retiré :"} ${centimesVersEuros(Math.abs(verse))}${verse > 0 ? " versés" : ""}`),
    lire: x => texte(`<b>${centimesVersEuros(x.valeur)}</b> le ${dateLisible(x.date)}`,
      `${centimesVersEuros(x.verse)} versés, ${colore(x.valeur - x.verse)}`)
  }) + htmlPeriodes(periodesUtiles(debut), p.id);
}

// Enregistre la valeur actuelle d'un placement. Renvoie { ok, message } : sert au bloc du bas et à la fenêtre de l'onglet.
export function ajouterValorisation(compteId, texteValeur) {
  const valeur = eurosVersCentimes(texteValeur);
  if (!compteId) return { ok: false, message: "Crée d'abord un PEA ou une assurance vie" };
  if (isNaN(valeur) || valeur < 0) return { ok: false, message: "Valeur invalide" };
  etat.valorisations.push({
    ...nouvelEnregistrement("p"),
    compteId: compteId,
    date: new Date().toLocaleDateString("sv-SE"),
    valeur: valeur
  });
  sauvegarder();
  rafraichir();
  return { ok: true, message: "Valeur enregistrée" };
}

function texteGain(valeur, verse) {
  const gain = valeur - verse;
  const signe = gain >= 0 ? "+" : "−";
  const pct = verse > 0
    ? " (" + signe + (Math.abs(gain) / verse * 100).toFixed(1).replace(".", ",") + " %)"
    : "";
  return "Gain " + signe + " " + centimesVersEuros(Math.abs(gain)) + pct;
}

function dateCourte(date) {
  return new Date(date + "T12:00:00").toLocaleDateString("fr-FR",
    { day: "numeric", month: "short", year: "2-digit" });
}

// Deux lignes : l'argent versé et la valeur. L'espace entre les deux est le gain (ou la perte).
function dessinerCourbe(compte) {
  const titre = echapper(compte.nom);
  const pts = seriePlacement(compte);
  const premier = pts[0];
  const dernier = pts[pts.length - 1];
  const t0 = enJours(premier.date);
  const t1 = enJours(dernier.date);
  const entete = `
      <div class="courbe-titre"><span>${titre}</span><strong>${centimesVersEuros(dernier.valeur)}</strong></div>
      <div class="courbe-legende">
        <span><i class="trait-valeur"></i>Valeur</span>
        <span><i class="trait-verse"></i>Versé ${centimesVersEuros(dernier.verse)}</span>
      </div>`;
  const gain = `<div class="courbe-gain ${dernier.valeur >= dernier.verse ? "succes" : "texte-alerte"}">${texteGain(dernier.valeur, dernier.verse)}</div>`;
  if (t1 === t0) {
    return `<div class="patrimoine">${entete}${gain}<div class="mu">La courbe apparaîtra avec le temps.</div></div>`;
  }
  const L = 300, H = 120, marge = 8;
  const valeurs = pts.flatMap(p => [p.valeur, p.verse]);
  let min = Math.min(...valeurs);
  let max = Math.max(...valeurs);
  const ecart = (max - min) || Math.max(1, Math.abs(max) * 0.1);
  min -= ecart * 0.1;
  max += ecart * 0.1;
  const x = p => (marge + (enJours(p.date) - t0) / (t1 - t0) * (L - 2 * marge)).toFixed(1);
  const y = v => (H - marge - (v - min) / (max - min) * (H - 2 * marge)).toFixed(1);
  const trace = (points, cle) => points.map(p => x(p) + "," + y(p[cle])).join(" L");
  const ligne = "M" + trace(pts, "valeur");
  const aire = ligne + " L" + trace([...pts].reverse(), "verse") + " Z";
  const cercles = pts.filter(p => p.releve).map(p =>
    `<circle class="courbe-point" cx="${x(p)}" cy="${y(p.valeur)}" r="3"/>`).join("");
  return `
    <div class="patrimoine">${entete}
      <svg class="courbe" viewBox="0 0 ${L} ${H}" role="img" aria-label="${titre} : ${centimesVersEuros(dernier.verse)} versés, valeur ${centimesVersEuros(dernier.valeur)}">
        <path class="courbe-aire gain" d="${aire}"/>
        <path class="courbe-ligne verse" d="M${trace(pts, "verse")}"/>
        <path class="courbe-ligne" pathLength="1" d="${ligne}"/>
        ${cercles}
      </svg>
      <div class="courbe-axe"><span>${dateCourte(premier.date)}</span><span>${dateCourte(dernier.date)}</span></div>
      ${gain}
    </div>`;
}

// Bilan par année, tous placements réunis
export function afficherBilanPlacements() {
  const zone = document.getElementById("bilan-placements");
  const comptes = comptesActifs().filter(estPlacement);
  if (comptes.length === 0) {
    zone.innerHTML = "";
    return;
  }
  const { annees, avant } = bilanAnnuel(comptes);
  const ligne = (nom, { verse, gain }) => `
    <div class="op">
      <div><b>${nom}</b><small>${verse < 0 ? "Retiré " : "Versé "}${centimesVersEuros(Math.abs(verse))}</small></div>
      <span class="${gain > 0 ? "succes" : gain < 0 ? "texte-alerte" : ""}">${gain < 0 ? "Perte − " : "Gain + "}${centimesVersEuros(Math.abs(gain))}</span>
    </div>`;
  zone.innerHTML = `<h2>Année par année</h2>`
    + annees.map(a => ligne(a.annee, a)).join("")
    + (avant ? ligne("Avant l'appli", avant) : "");
}

export function afficherCourbesPlacements() {
  document.getElementById("courbes-placements").innerHTML =
    comptesActifs().filter(estPlacement).map(dessinerCourbe).join("");
}

export function afficherValorisations() {
  const zone = document.getElementById("liste-valorisations");
  zone.innerHTML = "";
  const recentes = [...etat.valorisations]
    .sort((a, b) => b.creeLe - a.creeLe)
    .slice(0, 10);
  for (const v of recentes) {
    const compte = etat.comptes.find(c => c.id === v.compteId);
    if (!compte) continue; // compte pas encore reçu (synchro partielle)
    zone.innerHTML += `
      <div class="op">
        <div>${echapper(compte.nom)}<small>${dateLisible(v.date)}</small><small>${texteGain(v.valeur, verseAu(compte, v.date))}</small></div>
        <span>${centimesVersEuros(v.valeur)}</span>
        <button class="supprimer" data-id="${v.id}" aria-label="Supprimer">${icone("croix")}</button>
      </div>`;
  }
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initPlacements() {
  document.getElementById("courbe-placements").addEventListener("click", (e) => {
    const b = e.target.closest("[data-periode]");
    if (!b) return;
    periode = b.dataset.periode;
    afficherCourbeTotale();
  });
  document.getElementById("liste-valorisations").addEventListener("click", (e) => {
    const id = e.target.dataset.id;
    if (!id) return;
    supprimerAvecAnnulation("Valorisation supprimée", () => {
      etat.valorisations = etat.valorisations.filter(v => v.id !== id);
    });
  });
}
