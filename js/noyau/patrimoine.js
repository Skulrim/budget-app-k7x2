// Évolution de l'argent au fil du temps, et projection des placements (aucun accès au DOM).

import { estPlacement, netVerse, ordreType, soldeAu } from "./comptes.js";
import { ajouterMois, aujourdhui, dateDuMoment, dateEcheance, enJours, joursAvant, moisPrecedent } from "./dates.js";
import { toutesLesDates } from "./epargne.js";
import { etat } from "./etat.js";
import { gainEstimeur } from "./placements.js";

const PERIODES = [
  { id: "1m", nom: "1 mois", mois: 1 },
  { id: "3m", nom: "3 mois", mois: 3 },
  { id: "1a", nom: "1 an", mois: 12 },
  { id: "tout", nom: "Tout", mois: null }
];

// Premier jour connu de l'appli, tous comptes confondus
export function premierJour(jour = aujourdhui()) {
  const dates = toutesLesDates().filter(d => d <= jour);
  for (const c of etat.comptes) {
    if (c.creeLe > 1e12) dates.push(dateDuMoment(c.creeLe));
  }
  return dates.sort()[0] || jour;
}

function debutDe(periode, debut, jour) {
  if (periode.mois === null) return debut;
  return dateEcheance(ajouterMois(jour.slice(0, 7), -periode.mois), Number(jour.slice(8)));
}

// Les périodes plus longues que l'historique montreraient toutes la même courbe : seule « Tout » reste
export function periodesUtiles(debut, jour = aujourdhui()) {
  return PERIODES.filter(p => p.mois === null || debutDe(p, debut, jour) > debut);
}

// Période demandée, ou « Tout » si l'historique est trop court ; `debut` = son premier jour
export function choisirPeriode(id, debut, jour = aujourdhui()) {
  const utiles = periodesUtiles(debut, jour);
  const periode = utiles.find(p => p.id === id) || utiles[utiles.length - 1];
  return { ...periode, debut: debutDe(periode, debut, jour) };
}

// Tout l'argent à une date, et par type de compte : { total, parts: [{ type, montant }] }.
// Un compte archivé depuis compte aussi : il contenait peut-être de l'argent ce jour-là.
export function totauxAu(date) {
  const parType = new Map();
  for (const c of etat.comptes) {
    if (c.type === "externe") continue;
    const solde = soldeAu(c, date);
    if (c.archive && solde === 0) continue;
    parType.set(c.type, (parType.get(c.type) || 0) + solde);
  }
  const parts = [...parType].map(([type, montant]) => ({ type, montant }))
    .sort((a, b) => ordreType(a.type) - ordreType(b.type));
  return { total: parts.reduce((s, p) => s + p.montant, 0), parts };
}

// Ce que l'épargne (livrets et placements) a pris depuis la fin du mois dernier, null si l'appli est plus récente.
// Comptes archivés compris : ils gardent leur historique.
export function variationEpargne(jour = aujourdhui()) {
  const mois = jour.slice(0, 7);
  if (premierJour(jour).slice(0, 7) >= mois) return null;
  const fin = dateEcheance(moisPrecedent(mois), 31);
  return etat.comptes.filter(c => c.type !== "courant" && c.type !== "externe")
    .reduce((s, c) => s + soldeAu(c, jour) - soldeAu(c, fin), 0);
}

// Au plus `nb` jours régulièrement espacés, premier et dernier compris
function joursReguliers(debut, fin, nb) {
  const ecart = enJours(fin) - enJours(debut);
  const pas = Math.min(ecart, nb - 1);
  if (pas <= 0) return [fin];
  return Array.from({ length: pas + 1 }, (_, i) => joursAvant(fin, ecart - Math.round(i * ecart / pas)));
}

// Total de plusieurs comptes au fil du temps : [{ date, valeur, verse }].
// `verse` ne concerne que les placements ; leur valeur entre deux relevés est estimée régulièrement.
export function serieTotale(comptes, debut, jour = aujourdhui(), nb = 60) {
  const suivis = comptes.map(c => ({ compte: c, gain: estPlacement(c) ? gainEstimeur(c, jour) : null }));
  return joursReguliers(debut, jour, nb).map(date => {
    let valeur = 0, verse = 0;
    for (const { compte, gain } of suivis) {
      if (!gain) {
        valeur += soldeAu(compte, date);
        continue;
      }
      const v = netVerse(compte, date);
      verse += v;
      valeur += v + gain(date);
    }
    return { date, valeur, verse };
  });
}

// Projection mois par mois : `versement` ajouté à la fin de chaque mois, `taux` annuel en % (hypothèse).
export function projeterPlacements({ valeur, verse, versement, annees, taux }, jour = aujourdhui()) {
  const mensuel = Math.pow(1 + taux / 100, 1 / 12);
  const mois = jour.slice(0, 7), quantieme = Number(jour.slice(8));
  const points = [{ date: jour, valeur, verse }];
  let v = valeur;
  for (let i = 1; i <= annees * 12; i++) {
    v = v * mensuel + versement;
    points.push({ date: dateEcheance(ajouterMois(mois, i), quantieme), valeur: Math.round(v), verse: verse + versement * i });
  }
  return points;
}
