// Ce que l'appli répond juste après une saisie : où en est le budget, ou ce qu'il restera (aucun affichage).

import { nomCategorie } from "./categories.js";
import { calculerSolde, porteeDuCompte } from "./comptes.js";
import { aujourdhui, dernierJourDuMois, nomMois } from "./dates.js";
import { etat } from "./etat.js";
import { depenseDuMois } from "./operations.js";
import { centimesVersEuros, echapper } from "./outils.js";
import { calculerPrevision } from "./prevision.js";

function finDeMois(compte, jour) {
  if (!compte || compte.type !== "courant" || compte.horsPrevision) return "";
  const prevu = calculerPrevision(porteeDuCompte(compte.id), jour).prevu;
  return prevu < 0
    ? `Il manquera ${centimesVersEuros(-prevu)} en fin de mois.`
    : `En fin de mois, il restera ${centimesVersEuros(prevu)}.`;
}

// À appeler une fois l'opération ajoutée à l'état. titre et texte sont prêts pour l'affichage (HTML échappé).
// jauge : { avant, apres } en % du budget, ou null. alerte : le plafond est dépassé.
export function reponseOperation(op, jour = aujourdhui()) {
  const compte = etat.comptes.find(c => c.id === op.compteId);
  const portee = porteeDuCompte(op.compteId);
  const mois = jour.slice(0, 7);
  const r = { titre: nomCategorie(op.categorie), categorie: op.categorie, texte: "", jauge: null, alerte: false };
  if (!op.date.startsWith(mois)) {
    r.texte = `Ajouté en ${nomMois(op.date.slice(0, 7))}.`;
    return r;
  }
  if (op.sens === "revenu") {
    r.titre += ` : + ${centimesVersEuros(op.montant)}`;
    r.texte = finDeMois(compte, jour);
    return r;
  }
  const depense = depenseDuMois(portee, op.categorie, mois);
  const budget = etat.budgets.find(b => b.portee === portee && b.categorie === op.categorie);
  if (!budget) {
    r.titre += ` : ${centimesVersEuros(depense)} ce mois-ci`;
    r.texte = finDeMois(compte, jour);
    return r;
  }
  const pct = m => Math.max(0, Math.min(100, Math.round(m / budget.montant * 100)));
  r.jauge = { avant: pct(depense - op.montant), apres: pct(depense) };
  const reste = budget.montant - depense;
  const jours = dernierJourDuMois(mois) - Number(jour.slice(8, 10));
  const duree = jours === 0 ? "et c'est le dernier jour du mois" : jours === 1 ? "encore 1 jour à tenir" : `encore ${jours} jours à tenir`;
  if (reste < 0) {
    r.alerte = true;
    r.texte = `Plafond dépassé de ${centimesVersEuros(-reste)}, ${duree}.`;
  } else if (reste === 0) {
    r.texte = `Pile au plafond, ${duree}.`;
  } else {
    r.texte = `Il ${portee === "commun" ? "vous" : "te"} reste ${centimesVersEuros(reste)}, ${duree}.`;
  }
  return r;
}

export function reponseVirement(v) {
  const vers = etat.comptes.find(c => c.id === v.versId);
  return { titre: `+ ${centimesVersEuros(v.montant)} sur ${echapper(vers ? vers.nom : "?")}`, categorie: null,
           texte: vers ? `Le compte est maintenant à ${centimesVersEuros(calculerSolde(vers.id))}.` : "", jauge: null, alerte: false };
}
