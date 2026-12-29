// Ce qui est encore prévu ce mois-ci dans un budget (aucun accès au DOM).
// Pas d'extrapolation « au rythme actuel » : des courses faites en 4 fois la rendaient toujours fausse.

import { comptesActifs, porteeDuCompte } from "./comptes.js";
import { aujourdhui } from "./dates.js";
import { etat } from "./etat.js";
import { dejaTraite, echeanceCeMois } from "./recurrences.js";

// Total des dépenses récurrentes de ce budget dues ce mois-ci et pas encore validées
export function recurrentsAVenir(b, jour = aujourdhui()) {
  const mois = jour.slice(0, 7);
  const actifs = new Set(comptesActifs().map(c => c.id));
  return etat.recurrentes
    .filter(r => r.type !== "virement" && r.sens === "depense" && r.categorie === b.categorie
      && actifs.has(r.compteId) && porteeDuCompte(r.compteId) === b.portee
      && echeanceCeMois(r, mois) && !dejaTraite(r, mois))
    .reduce((s, r) => s + r.montant, 0);
}
