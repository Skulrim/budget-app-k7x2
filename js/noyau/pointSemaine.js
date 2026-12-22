// Le point de la semaine : une vérification réussie avec la banque par semaine, et la série de semaines à jour.
// etat.pointsSemaine garde les dates des points réussis. Elles restent sur cet appareil : chacun a sa série.

import { aujourdhui, debutSemaine } from "./dates.js";
import { etat } from "./etat.js";

const ECART_OUBLIS = 4; // une semaine oubliée ne casse pas la série, si la précédente oubliée est à 4 semaines ou plus

export function datesDesPoints() {
  return (Array.isArray(etat.pointsSemaine) ? etat.pointsSemaine : [])
    .filter(d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));
}

// Enregistre le point du jour. Renvoie true si c'est le premier de la semaine.
export function enregistrerPoint(date = aujourdhui()) {
  const dates = datesDesPoints();
  if (dates.some(d => debutSemaine(d) === debutSemaine(date))) return false;
  etat.pointsSemaine = [...dates, date].sort();
  return true;
}

// Remonte les semaines depuis `fin` (incluse) : semaines faites et semaines oubliées mais pardonnées
function remonter(faites, fin) {
  let nombre = 0, dernierOubli = null;
  const oublis = [];
  for (let s = fin; ; s -= 7) {
    if (faites.has(s)) {
      nombre++;
      continue;
    }
    const pardonnee = faites.has(s - 7) && (dernierOubli === null || dernierOubli - s >= ECART_OUBLIS * 7);
    if (!pardonnee) return { nombre, oublis };
    dernierOubli = s;
    oublis.push(s);
  }
}

// État de la série : la semaine en cours, pas encore faite, ne compte pas comme un oubli.
export function serieDePoints(date = aujourdhui(), nbSemaines = 8) {
  const faites = new Set(datesDesPoints().map(debutSemaine));
  const courante = debutSemaine(date);
  const faite = faites.has(courante);
  const { nombre, oublis } = remonter(faites, faite ? courante : courante - 7);
  let record = nombre;
  for (const s of faites) record = Math.max(record, remonter(faites, s).nombre);
  const semaines = [];
  for (let i = nbSemaines - 1; i >= 0; i--) {
    const s = courante - i * 7;
    semaines.push(faites.has(s) ? "faite" : s === courante ? "encours" : oublis.includes(s) ? "pardonnee" : "vide");
  }
  return { nombre, record, faite, semaines, dernierOubliee: !faite && nombre > 0 && oublis.includes(courante - 7) };
}
