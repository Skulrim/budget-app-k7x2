// Placements : ce qui a été versé, ce qui a été gagné (aucun accès au DOM).

import { valeurPlacementAu } from "./comptes.js";
import { aujourdhui, dateDuMoment, enJours, veille } from "./dates.js";
import { etat } from "./etat.js";

// Versé net sur un compte à une date (incluse)
export function verseAu(compte, date) {
  let total = compte.verseDepart || 0;
  for (const v of etat.virements) {
    if (v.date > date) continue;
    if (v.versId === compte.id) total += v.montant;
    if (v.depuisId === compte.id) total -= v.montant;
  }
  return total;
}

function gainAu(compte, date) {
  return valeurPlacementAu(compte, date) - verseAu(compte, date);
}

function valorisationsDe(compte, jour) {
  return etat.valorisations.filter(v => v.compteId === compte.id && v.date <= jour);
}

function virementsDe(compte, jour) {
  return etat.virements.filter(v => (v.versId === compte.id || v.depuisId === compte.id) && v.date <= jour);
}

// Premier jour suivi : la création du compte, ou le plus ancien événement s'il la précède
export function debutSuivi(compte, jour = aujourdhui()) {
  const dates = [...valorisationsDe(compte, jour), ...virementsDe(compte, jour)].map(x => x.date);
  if (compte.creeLe > 1e12) dates.push(dateDuMoment(compte.creeLe));
  return dates.sort()[0] || jour;
}

// Le gain n'est connu qu'aux jours où la valeur a été relevée : entre deux, il est réparti régulièrement.
// Renvoie la fonction date -> gain estimé.
export function gainEstimeur(compte, jour = aujourdhui()) {
  const debut = debutSuivi(compte, jour);
  const connus = [...new Set([debut, ...valorisationsDe(compte, jour).map(v => v.date), jour])].sort()
    .map(date => ({ date, gain: gainAu(compte, date) }));
  return date => {
    const i = connus.findIndex(c => c.date >= date);
    if (i <= 0 || connus[i].date === date) return gainAu(compte, date);
    const a = connus[i - 1], b = connus[i];
    return Math.round(a.gain + (b.gain - a.gain) * (enJours(date) - enJours(a.date)) / (enJours(b.date) - enJours(a.date)));
  };
}

// Points de la courbe : [{ date, valeur, verse, releve }], du plus ancien au plus récent.
// Un versement fait donc monter les deux lignes ensemble, sans ressembler à un gain.
export function seriePlacement(compte, jour = aujourdhui()) {
  const debut = debutSuivi(compte, jour);
  const releves = new Set(valorisationsDe(compte, jour).map(v => v.date));
  const gainEstime = gainEstimeur(compte, jour);
  const dates = new Set([debut, ...releves, jour]);
  for (const { date } of virementsDe(compte, jour)) {
    dates.add(date);
    if (date > debut) dates.add(veille(date)); // la marche du versement est verticale
  }
  return [...dates].sort().map(date => {
    const verse = verseAu(compte, date);
    return { date, valeur: verse + gainEstime(date), verse, releve: releves.has(date) };
  });
}

// Bilan par année de plusieurs placements, la plus récente d'abord : { annees: [{ annee, verse, gain }], avant }.
// `avant` : versé et gagné avant le suivi dans l'appli (null s'il n'y a rien). Tout additionné, on retrouve les totaux.
export function bilanAnnuel(comptes, jour = aujourdhui()) {
  const annees = {};
  const avant = { verse: 0, gain: 0 };
  for (const compte of comptes) {
    let verse = compte.verseDepart || 0;
    let gain = compte.soldeDepart - verse;
    avant.verse += verse;
    avant.gain += gain;
    for (let a = Number(debutSuivi(compte, jour).slice(0, 4)); a <= Number(jour.slice(0, 4)); a++) {
      const fin = a + "-12-31" < jour ? a + "-12-31" : jour;
      const verseFin = verseAu(compte, fin), gainFin = gainAu(compte, fin);
      annees[a] = annees[a] || { annee: a, verse: 0, gain: 0 };
      annees[a].verse += verseFin - verse;
      annees[a].gain += gainFin - gain;
      verse = verseFin;
      gain = gainFin;
    }
  }
  return {
    annees: Object.values(annees).sort((x, y) => y.annee - x.annee),
    avant: avant.verse !== 0 || avant.gain !== 0 ? avant : null
  };
}
