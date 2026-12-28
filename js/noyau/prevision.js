// Prévision de la trésorerie à la fin du mois, pour le commun ou pour le perso (aucun affichage).

import { comptesActifs, porteeDuCompte, totalPar } from "./comptes.js";
import { aujourdhui, dateEcheance, dernierJourDuMois } from "./dates.js";
import { soldeAu } from "./epargne.js";
import { etat } from "./etat.js";
import { depenseDuMois } from "./operations.js";
import { echeanceCeMois } from "./recurrences.js";

function compteActif(id) {
  const c = etat.comptes.find(x => x.id === id);
  return c && !c.archive ? c : null;
}

// Argent « mois suivant » déjà passé ce mois-ci : opérations et virements qui portent la marque
// pourMoisSuivant (posée à la validation du récurrent, et synchronisée avec eux).
// Il est dans les soldes, mais il servira à payer le mois prochain, pas celui-ci.
//  - un revenu (ex. salaire) : retiré du compte qui le reçoit ;
//  - un virement : retiré du compte qui le reçoit, rendu au compte qui l'envoie
//    (il sortait déjà du salaire réservé).
function reserveMoisSuivant(mois, dansLePerimetre, trouver = compteActif) {
  let reserve = 0;
  for (const o of etat.operations) {
    if (!o.pourMoisSuivant || o.sens !== "revenu" || !o.date.startsWith(mois)) continue;
    const compte = trouver(o.compteId);
    if (compte && dansLePerimetre(compte)) reserve += o.montant;
  }
  for (const v of etat.virements) {
    if (!v.pourMoisSuivant || !v.date.startsWith(mois)) continue;
    const de = trouver(v.depuisId), vers = trouver(v.versId);
    if (!de || !vers) continue;
    const sortie = dansLePerimetre(de), entree = dansLePerimetre(vers);
    if (sortie === entree) continue; // ne concerne pas cette portée (ou reste à l'intérieur)
    reserve += entree ? v.montant : -v.montant;
  }
  return reserve;
}

// Ce qu'il restait vraiment sur les comptes courants d'une portée à la fin d'un mois passé, sans l'argent
// déjà reçu pour le mois d'après (même règle que la prévision). null sans compte de cette portée.
export function resteFinDeMois(portee, mois) {
  const dansLePerimetre = c => c.type === "courant" && porteeDuCompte(c.id) === portee && !c.horsPrevision;
  const comptes = etat.comptes.filter(dansLePerimetre);
  if (comptes.length === 0) return null;
  const fin = dateEcheance(mois, 31);
  return comptes.reduce((s, c) => s + soldeAu(c, fin), 0)
    - reserveMoisSuivant(mois, dansLePerimetre, id => etat.comptes.find(c => c.id === id));
}

// Trésorerie prévue au dernier jour du mois pour une portée ("perso" ou "commun") :
//   solde des comptes courants de cette portée
//   − argent « pour le mois suivant » déjà encaissé ou viré ce mois-ci (salaire de fin de mois, virement fait à la paie)
//   + récurrents du mois pas encore validés (revenus, dépenses, virements qui entrent ou sortent de ces comptes)
//   − ce qu'il reste à dépenser dans chaque budget de cette portée (plafond − déjà dépensé),
//     sans recompter les dépenses récurrentes de la même catégorie, déjà prises plus haut.
// Hypothèse prudente : on dépense jusqu'au plafond. Les catégories sans budget ne sont pas estimées.
// Un récurrent n'est compté que s'il tombe ce mois-ci (selon sa fréquence : mensuel, trimestriel…).
// Les lignes exclues pour ce mois (etat.exclusions) ne sont pas comptées, mais restent dans `detail`
// (avec exclu: true) pour pouvoir les réintégrer depuis la fenêtre du calcul.
export function calculerPrevision(portee, dateDuJour = aujourdhui()) {
  const mois = dateDuJour.slice(0, 7);
  const exclusions = new Set((etat.exclusions || [])
    .filter(x => x.mois === mois).map(x => x.cle));
  const estDeLaPortee = c => c.type === "courant" && porteeDuCompte(c.id) === portee;
  const dansLePerimetre = c => estDeLaPortee(c) && !c.horsPrevision;
  const soldeBrut = totalPar(dansLePerimetre);

  const reserve = reserveMoisSuivant(mois, dansLePerimetre);
  const solde = soldeBrut - reserve;

  let revenus = 0, depenses = 0, virements = 0;
  const recParCategorie = {};
  const detail = { revenus: [], depenses: [], virements: [], budgets: [] };
  for (const r of etat.recurrentes) {
    if (!echeanceCeMois(r, mois) || r.traites.includes(mois)) continue;
    const cle = "r:" + r.id;
    const exclu = exclusions.has(cle);
    if (r.type === "virement") {
      const de = compteActif(r.depuisId), vers = compteActif(r.versId);
      if (!de || !vers) continue;
      const sortie = dansLePerimetre(de), entree = dansLePerimetre(vers);
      if (sortie === entree) continue; // ne concerne pas cette portée (ou reste à l'intérieur)
      if (r.pourMoisSuivant) continue; // fait à la paie, sert au mois suivant
      if (!exclu) virements += entree ? r.montant : -r.montant;
      detail.virements.push({ cle: cle, exclu: exclu, depuis: de.nom, vers: vers.nom, montant: r.montant, entree: entree });
    } else {
      const compte = compteActif(r.compteId);
      if (!compte || !dansLePerimetre(compte)) continue;
      if (r.sens === "revenu") {
        if (r.pourMoisSuivant) continue;
        if (!exclu) revenus += r.montant;
        detail.revenus.push({ cle: cle, exclu: exclu, categorie: r.categorie, montant: r.montant });
      } else {
        // Même écarté, le récurrent garde sa place dans le budget de sa catégorie :
        // l'écarter ne doit pas rendre cette place au budget (sinon il faut l'écarter lui aussi).
        recParCategorie[r.categorie] = (recParCategorie[r.categorie] || 0) + r.montant;
        if (!exclu) depenses += r.montant;
        detail.depenses.push({ cle: cle, exclu: exclu, categorie: r.categorie, montant: r.montant });
      }
    }
  }
  let budgets = 0;
  for (const b of etat.budgets.filter(b => b.portee === portee)) {
    const cle = "b:" + b.portee + ":" + b.categorie;
    const exclu = exclusions.has(cle);
    const depense = depenseDuMois(b.portee, b.categorie, mois);
    const restant = Math.max(0, b.montant - depense);
    const rec = recParCategorie[b.categorie] || 0;
    const net = Math.max(0, restant - rec);
    if (!exclu) budgets += net;
    if (net > 0) {
      detail.budgets.push({ cle: cle, exclu: exclu, categorie: b.categorie, plafond: b.montant, depense: depense, rec: rec, montant: net });
    }
  }
  // Part des budgets déjà consommée :
  // budgets de cette portée + récurrentes de dépense sans budget, ramenés au dépensé du mois.
  let prevuBudgets = 0, depenseBudgets = 0;
  const budgetsPortee = etat.budgets.filter(b => b.portee === portee);
  const budgetees = new Set(budgetsPortee.map(b => b.categorie));
  for (const b of budgetsPortee) {
    prevuBudgets += b.montant;
    depenseBudgets += depenseDuMois(portee, b.categorie, mois);
  }
  const comptees = new Set();
  for (const r of etat.recurrentes) {
    if (r.sens !== "depense" || !echeanceCeMois(r, mois)) continue;
    const compte = compteActif(r.compteId);
    if (!compte || porteeDuCompte(r.compteId) !== portee) continue;
    if (budgetees.has(r.categorie)) continue;
    prevuBudgets += r.montant;
    if (!comptees.has(r.categorie)) {
      comptees.add(r.categorie);
      depenseBudgets += depenseDuMois(portee, r.categorie, mois);
    }
  }
  return {
    ratioBudgets: prevuBudgets > 0 ? Math.min(1, depenseBudgets / prevuBudgets) : 0,
    fin: mois + "-" + String(dernierJourDuMois(mois)).padStart(2, "0"),
    solde: solde, reserve: reserve, revenus: revenus, depenses: depenses, virements: virements, budgets: budgets,
    prevu: solde + revenus - depenses + virements - budgets,
    aDesComptes: comptesActifs().some(estDeLaPortee),
    detail: detail
  };
}