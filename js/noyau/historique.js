// Historique d'un compte d'épargne, avec le solde après chaque ligne (aucun accès au DOM).

import { estPlacement } from "./comptes.js";
import { aujourdhui } from "./dates.js";
import { etat } from "./etat.js";
import { mouvementsDuCompte } from "./pointage.js";

// Du plus récent au plus ancien : [{ type, donnee, date, creeLe, montant, solde }].
// type : "op", "virement", "ajustement" ou "valorisation" ; montant est signé.
// La première ligne a toujours pour solde celui que l'appli affiche pour ce compte (voir soldeAu).
export function historiqueCompte(compte, jour = aujourdhui()) {
  const placement = estPlacement(compte);
  // Même règle que soldeAu : la valeur d'un placement ne dépend ni des opérations ni des ajustements
  const lignes = mouvementsDuCompte(compte.id)
    .filter(m => !placement || (m.type === "virement" && m.date <= jour));
  const ajouter = (type, x, montant) => lignes.push({ type, donnee: x, date: x.date, creeLe: x.creeLe || 0, montant });
  if (placement) {
    for (const v of etat.valorisations) {
      if (v.compteId === compte.id && v.date <= jour) ajouter("valorisation", v, null);
    }
  } else {
    for (const a of etat.ajustements || []) {
      if (a.compteId === compte.id) ajouter("ajustement", a, a.montant);
    }
  }
  // Au même instant, le virement passe avant la valeur notée, qui le contient déjà
  lignes.sort((a, b) => a.date.localeCompare(b.date) || a.creeLe - b.creeLe
    || (a.type === "valorisation") - (b.type === "valorisation"));
  let solde = compte.soldeDepart;
  return lignes.map(({ type, donnee, date, creeLe, montant }) => {
    const ecart = type === "valorisation" ? donnee.valeur - solde : montant;
    solde += ecart;
    return { type, donnee, date, creeLe, montant: ecart, solde };
  }).reverse();
}
