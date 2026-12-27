// Onglet Placements, « Projection » : ce que donneraient les placements avec les hypothèses choisies.

import { comptesActifs, estPlacement, netVerse, valeurEstimee } from "../noyau/comptes.js";
import { etat } from "../noyau/etat.js";
import { eurosRonds } from "../noyau/outils.js";
import { projeterPlacements } from "../noyau/patrimoine.js";
import { htmlCourbe } from "./courbe.js";

const CLE = "budget-projection"; // hypothèses gardées sur cet appareil
let choix = {};
try { choix = JSON.parse(localStorage.getItem(CLE)) || {}; } catch (e) {}

const champ = nom => document.getElementById("projection-" + nom);

// Tant que rien n'est choisi : les versements prévus chaque mois sur les placements
function versementPrevu(comptes) {
  return etat.plansEpargne
    .filter(p => comptes.some(c => c.id === p.compteId))
    .reduce((s, p) => s + p.montant, 0);
}

function texteLecture(p) {
  const gain = p.valeur - p.verse;
  const quand = new Date(p.date + "T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return `
    <div class="mu">En ${quand}, environ</div>
    <div class="moyen">${eurosRonds(p.valeur)}</div>
    <div class="mu">${eurosRonds(p.verse)} versés, <b class="${gain >= 0 ? "succes" : "texte-alerte"}">${gain >= 0 ? "+" : "−"} ${eurosRonds(Math.abs(gain))}</b></div>`;
}

export function afficherProjection() {
  const comptes = comptesActifs().filter(estPlacement);
  const versement = choix.versement ?? Math.round(versementPrevu(comptes) / 100);
  const annees = choix.annees ?? 10;
  const taux = choix.taux ?? 3;
  champ("versement").max = Math.max(1000, versement);
  champ("versement").value = versement;
  champ("annees").value = annees;
  champ("taux").value = taux;
  champ("versement-texte").textContent = eurosRonds(versement * 100);
  champ("annees-texte").textContent = annees + (annees > 1 ? " ans" : " an");
  champ("taux-texte").textContent = String(taux).replace(".", ",") + " %";

  const points = projeterPlacements({
    valeur: comptes.reduce((s, c) => s + valeurEstimee(c), 0),
    verse: comptes.reduce((s, c) => s + netVerse(c), 0),
    versement: versement * 100, annees, taux
  });
  const fin = points[points.length - 1];
  champ("resultat").innerHTML = htmlCourbe("projection", {
    points, avecVerse: true, repos: texteLecture(fin), lire: texteLecture,
    titre: `Projection sur ${annees} ans : environ ${eurosRonds(fin.valeur)}`
  });
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initProjection() {
  document.getElementById("projection-reglages").addEventListener("input", (e) => {
    const nom = e.target.dataset.choix;
    if (!nom) return;
    choix[nom] = Number(e.target.value);
    try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (err) {}
    afficherProjection();
  });
}
