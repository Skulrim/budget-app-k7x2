// Calcul du bilan d'un mois (aucun affichage).

import { ajouterMois, moisPrecedent } from "./dates.js";
import { virementsVersLeMois } from "./epargne.js";
import { etat } from "./etat.js";
import { depenseDuMois, operationsDuMois } from "./operations.js";
import { somme } from "./outils.js";
import { datesDesPoints } from "./pointSemaine.js";

export const MOIS_A_VENIR = 12; // jusqu'où va la prévision mois par mois

// Les douze mois d'une année. type : "passe" (connus = mois qui ont des mouvements), "courant",
// "avenir" (prévision possible), ou null si le mois n'a rien à montrer.
export function moisDeLAnnee(annee, connus, courant) {
  const dernier = ajouterMois(courant, MOIS_A_VENIR);
  return Array.from({ length: 12 }, (_, i) => {
    const mois = annee + "-" + String(i + 1).padStart(2, "0");
    const type = mois === courant ? "courant"
      : mois < courant ? (connus.includes(mois) ? "passe" : null)
      : mois <= dernier ? "avenir" : null;
    return { mois, type };
  });
}

export function calculerBilan(mois) {
  const ops = operationsDuMois(mois);
  // Un revenu « mois suivant » (salaire de fin de mois) compte dans le mois qu'il sert :
  // celui d'après sa date. On ajoute donc ceux du mois précédent et on retire ceux de ce mois.
  const revenus = somme(ops.filter(o => o.sens === "revenu" && !o.pourMoisSuivant))
    + somme(operationsDuMois(moisPrecedent(mois)).filter(o => o.sens === "revenu" && o.pourMoisSuivant));
  const depenses = somme(ops.filter(o => o.sens === "depense"));

  let epargne = 0;
  for (const v of etat.virements) {
    if (!v.date.startsWith(mois)) continue;
    const de = etat.comptes.find(c => c.id === v.depuisId);
    const vers = etat.comptes.find(c => c.id === v.versId);
    if (!de || !vers) continue; // compte pas encore reçu (synchro partielle)
    if (de.type === "externe" || vers.type === "externe") continue; // versement venu de l'espace commun
    if (de.type === "courant" && vers.type !== "courant") epargne += v.montant;
    if (de.type !== "courant" && vers.type === "courant") epargne -= v.montant;
  }

  let respectes = 0;
  let pire = null;
  for (const b of etat.budgets) {
    const d = depenseDuMois(b.portee, b.categorie, mois);
    if (d > b.montant) {
      const ecart = d - b.montant;
      if (!pire || ecart > pire.ecart) pire = { categorie: b.categorie, ecart: ecart };
    } else {
      respectes++;
    }
  }

  const depensesPrec = somme(operationsDuMois(moisPrecedent(mois))
    .filter(o => o.sens === "depense"));
  const variation = depensesPrec > 0
    ? Math.round((depenses - depensesPrec) / depensesPrec * 100) : null;

  const points = datesDesPoints().filter(d => d.startsWith(mois)).length;
  const plans = etat.plansEpargne.filter(p =>
    etat.comptes.some(c => c.id === p.compteId && !c.archive));
  const plansTenus = plans.filter(p => virementsVersLeMois(p.compteId, mois) >= p.montant).length;
  const plansTotal = plans.length;

  return { revenus, depenses, epargne, respectes, pire, variation, points, plansTenus, plansTotal,
           objectifs: somme(etat.misesDeCote.filter(m => m.date.startsWith(mois))) };
}