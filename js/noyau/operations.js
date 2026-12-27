// Calculs sur les opérations : dépenses du mois, plafonds, liste fusionnée opérations + virements.

import { porteeDuCompte } from "./comptes.js";
import { aujourdhui, dernierJourDuMois, moisCourant, moisDecale, moisEntre, moisPrecedent } from "./dates.js";
import { etat } from "./etat.js";
import { normaliser } from "./outils.js";

export const SEUIL_ALERTE = 0.8;

// compteId (facultatif, ici et plus bas) : ne compte que ce compte
export function depenseDuMois(portee, categorieId, mois = moisCourant(), compteId = "") {
  let total = 0;
  for (const op of etat.operations) {
    if (op.sens !== "depense") continue;
    if (op.categorie !== categorieId) continue;
    if (!op.date.startsWith(mois)) continue;
    if (porteeDuCompte(op.compteId) !== portee) continue;
    if (compteId && op.compteId !== compteId) continue;
    total += op.montant;
  }
  return total;
}

// Ce que je verse au commun pendant un mois : virements de mes comptes perso vers les comptes
// communs, moins ceux qui en reviennent. Les versements de l'autre personne (compte « externe »)
// ne passent pas par mes comptes perso : ils ne comptent pas.
function versementsAuCommun(mois) {
  let total = 0;
  for (const v of etat.virements) {
    if (!v.date.startsWith(mois)) continue;
    const de = porteeDuCompte(v.depuisId), vers = porteeDuCompte(v.versId);
    if (de === "perso" && vers === "commun") total += v.montant;
    if (de === "commun" && vers === "perso") total -= v.montant;
  }
  return total;
}

// Ce que l'autre personne verse au commun pendant un mois (ses virements arrivent d'un compte « externe »)
function versementsDeLAutre(mois) {
  const externe = id => etat.comptes.some(c => c.id === id && c.type === "externe");
  let total = 0;
  for (const v of etat.virements) {
    if (!v.date.startsWith(mois)) continue;
    if (externe(v.depuisId)) total += v.montant;
    if (externe(v.versId)) total -= v.montant;
  }
  return total;
}

// Ma part du commun en %, d'après ce que chacun y a versé sur les 3 derniers mois complets
// (à défaut, le mois en cours). null si l'un des deux n'apparaît pas : on ne peut pas la deviner.
export function partDuCommunEstimee() {
  for (const periode of [[1, 2, 3].map(n => moisDecale(-n)), [moisCourant()]]) {
    const moi = periode.reduce((s, m) => s + versementsAuCommun(m), 0);
    const autre = periode.reduce((s, m) => s + versementsDeLAutre(m), 0);
    if (moi > 0 && autre > 0) return Math.round(moi / (moi + autre) * 100);
  }
  return null;
}

// Mes besoins d'un mois pour le matelas de sécurité : mes dépenses perso + ma part (en %) des
// dépenses payées par le commun. Le virement vers le commun n'est pas une dépense : l'argent change
// seulement de compte. Moyenne des 3 derniers mois complets qui ont une activité ; sans historique, les budgets.
export function depensesMensuelles(part) {
  const mois = [];
  for (let n = 1; n <= 3; n++) {
    const m = moisDecale(-n);
    const total = { perso: 0, commun: 0 };
    for (const op of etat.operations) {
      const portee = op.sens === "depense" && op.date.startsWith(m) ? porteeDuCompte(op.compteId) : null;
      if (portee) total[portee] += op.montant;
    }
    if (total.perso + total.commun > 0) mois.push(total);
  }
  const budgets = portee => etat.budgets.filter(b => b.portee === portee).reduce((s, b) => s + b.montant, 0);
  const mensuel = portee => mois.length > 0
    ? Math.round(mois.reduce((s, x) => s + x[portee], 0) / mois.length)
    : budgets(portee);
  const perso = mensuel("perso");
  const commun = Math.round(mensuel("commun") * part / 100);
  return { montant: perso + commun, perso, commun, historique: mois.length > 0 };
}

export function entreesPour(portee, compteId = "") {
  const entrees = [];
  for (const op of etat.operations) {
    if (porteeDuCompte(op.compteId) === portee) {
      entrees.push({ type: "op", date: op.date, id: op.id, donnee: op });
    }
  }
  for (const v of etat.virements) {
    if (porteeDuCompte(v.depuisId) === portee || porteeDuCompte(v.versId) === portee) {
      entrees.push({ type: "virement", date: v.date, id: v.id, donnee: v });
    }
  }
  const visibles = !compteId ? entrees : entrees.filter(e => e.type === "op"
    ? e.donnee.compteId === compteId
    : e.donnee.depuisId === compteId || e.donnee.versId === compteId);
  return visibles.sort((a, b) =>
    b.date.localeCompare(a.date) || b.donnee.creeLe - a.donnee.creeLe);
}

export function operationsDuMois(mois) {
  return etat.operations.filter(op => op.date.startsWith(mois));
}

export function moisAvecMouvements(portee) {
  const mois = new Set([moisCourant()]);
  for (const e of entreesPour(portee)) mois.add(e.date.slice(0, 7));
  return [...mois].sort().reverse();
}

export function texteRecherche(e) {
  if (e.type === "op") {
    const cat = etat.categories.find(c => c.id === e.donnee.categorie);
    const compte = etat.comptes.find(c => c.id === e.donnee.compteId);
    return normaliser((cat ? cat.nom : "") + " " + (compte ? compte.nom : "")
      + " " + (e.donnee.note || ""));
  }
  const de = etat.comptes.find(c => c.id === e.donnee.depuisId);
  const vers = etat.comptes.find(c => c.id === e.donnee.versId);
  return normaliser("virement " + (de ? de.nom : "") + " " + (vers ? vers.nom : "")
    + " " + (e.donnee.note || ""));
}

export function depensesParCategorie(portee, mois = moisCourant(), jourMax = 31, compteId = "") {
  const totaux = {};
  for (const op of etat.operations) {
    if (op.sens !== "depense" || !op.date.startsWith(mois)) continue;
    if (Number(op.date.slice(8, 10)) > jourMax) continue;
    if (porteeDuCompte(op.compteId) !== portee) continue;
    if (compteId && op.compteId !== compteId) continue;
    totaux[op.categorie] = (totaux[op.categorie] || 0) + op.montant;
  }
  return Object.entries(totaux)
    .map(([categorie, montant]) => ({ categorie: categorie, montant: montant }))
    .sort((a, b) => b.montant - a.montant);
}

// Dépenses du mois précédent, arrêtées au même jour du mois qu'aujourd'hui.
// Si le mois précédent est plus court (ex. le 31 vs un mois de 30 jours), on s'arrête à son dernier jour.
export function comparaisonMoisPrecedent(portee, dateDuJour = aujourdhui(), compteId = "") {
  const jour = Number(dateDuJour.slice(8, 10));
  const precedent = moisPrecedent(dateDuJour.slice(0, 7));
  const jourPrecedent = Math.min(jour, dernierJourDuMois(precedent));
  const lignes = depensesParCategorie(portee, precedent, jourPrecedent, compteId);
  const parCategorie = {};
  for (const l of lignes) parCategorie[l.categorie] = l.montant;
  return {
    jour: jour,
    jourPrecedent: jourPrecedent,
    parCategorie: parCategorie,
    total: lignes.reduce((s, l) => s + l.montant, 0)
  };
}

// Variation en % (arrondie). null si le mois précédent est à 0 : on ne divise pas par zéro.
export function variationPourcent(actuel, precedent) {
  return precedent > 0 ? Math.round((actuel - precedent) / precedent * 100) : null;
}
// Dépenses d'une catégorie sur les n derniers mois (mois en cours inclus)
export function historiqueCategorie(portee, categorieId, nb = 6) {
  return moisEntre(moisDecale(-(nb - 1)), moisCourant())
    .map(m => ({ mois: m, total: depenseDuMois(portee, categorieId, m) }));
}

// Budget suggéré : moyenne des 3 derniers mois complets qui ont des dépenses,
// arrondie aux 5 € supérieurs. null s'il n'y a aucun historique.
export function budgetSuggere(portee, categorieId) {
  const totaux = [];
  for (let n = 1; n <= 3; n++) {
    const t = depenseDuMois(portee, categorieId, moisDecale(-n));
    if (t > 0) totaux.push(t);
  }
  if (totaux.length === 0) return null;
  const moyenne = totaux.reduce((a, b) => a + b, 0) / totaux.length;
  return Math.ceil(moyenne / 500) * 500;
}
