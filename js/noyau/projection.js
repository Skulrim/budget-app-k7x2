// Prévision mois par mois : ce qu'il restera à la fin de chacun des prochains mois (aucun affichage).

import { porteeDuCompte } from "./comptes.js";
import { ajouterMois, aujourdhui, ecartMois } from "./dates.js";
import { etat } from "./etat.js";
import { calculerPrevision } from "./prevision.js";
import { echeanceCeMois } from "./recurrences.js";

// Une hypothèse (« et si… ») : { sens, montant, frequence, debut } ; frequence 0 = une seule fois
function hypotheseCeMois(h, mois) {
  const ecart = ecartMois(h.debut, mois);
  if (ecart < 0) return false;
  return h.frequence === 0 ? ecart === 0 : ecart % h.frequence === 0;
}

// Récurrents qui touchent la trésorerie de cette portée un mois donné.
// suivants = true : seulement ceux marqués « pour le mois suivant », false : seulement les autres.
function recurrentsDuMois(portee, mois, suivants) {
  const dedans = c => c.type === "courant" && porteeDuCompte(c.id) === portee && !c.horsPrevision;
  const compte = id => etat.comptes.find(c => c.id === id && !c.archive);
  const lignes = [];
  for (const r of etat.recurrentes) {
    if (!echeanceCeMois(r, mois) || r.traites.includes(mois)) continue;
    // La marque ne concerne que les revenus et les virements
    const marque = Boolean(r.pourMoisSuivant) && (r.type === "virement" || r.sens === "revenu");
    if (marque !== suivants) continue;
    if (r.type === "virement") {
      const de = compte(r.depuisId), vers = compte(r.versId);
      if (!de || !vers || dedans(de) === dedans(vers)) continue;
      lignes.push({ type: "virement", depuis: de.nom, vers: vers.nom, note: r.note || "",
                    montant: dedans(vers) ? r.montant : -r.montant });
    } else {
      const c = compte(r.compteId);
      if (!c || !dedans(c)) continue;
      lignes.push({ type: "recurrent", categorie: r.categorie, note: r.note || "",
                    montant: r.sens === "revenu" ? r.montant : -r.montant });
    }
  }
  return lignes;
}

// Mois en cours (même calcul que l'accueil) puis les `nb` mois suivants. Chaque mois à venir
// repart de zéro : reste = ses rentrées − ses sorties, sans reprendre le reste du mois précédent. Comme pour l'accueil, chaque budget est compté jusqu'à son plafond.
export function projeter(portee, nb, hypotheses = [], dateDuJour = aujourdhui()) {
  const mois0 = dateDuJour.slice(0, 7);
  const p = calculerPrevision(portee, dateDuJour);
  const lignesHypotheses = mois => hypotheses.filter(h => hypotheseCeMois(h, mois))
    .map(h => ({ type: "hypothese", nom: h.nom, montant: h.sens === "revenu" ? h.montant : -h.montant }));
  const total = lignes => lignes.reduce((s, l) => s + l.montant, 0);

  const enPlus = lignesHypotheses(mois0);
  const resultat = [{ mois: mois0, reste: p.prevu + total(enPlus), entrees: null, sorties: null, lignes: enPlus }];
  for (let n = 1; n <= nb; n++) {
    const mois = ajouterMois(mois0, n);
    const lignes = [];
    // Reçu ou viré ce mois-ci pour le mois prochain : mis de côté par la prévision de l'accueil
    if (n === 1 && p.reserve !== 0) lignes.push({ type: "reserve", montant: p.reserve });
    lignes.push(...recurrentsDuMois(portee, ajouterMois(mois, -1), true));
    const duMois = recurrentsDuMois(portee, mois, false);
    lignes.push(...duMois, ...lignesHypotheses(mois));
    for (const b of etat.budgets.filter(x => x.portee === portee)) {
      const deja = -total(duMois.filter(l => l.type === "recurrent" && l.montant < 0 && l.categorie === b.categorie));
      const net = Math.max(0, b.montant - deja); // les récurrents de la catégorie sont dans le plafond
      if (net > 0) lignes.push({ type: "budget", categorie: b.categorie, montant: -net });
    }
    const entrees = total(lignes.filter(l => l.montant > 0));
    const sorties = -total(lignes.filter(l => l.montant < 0));
    resultat.push({ mois, reste: entrees - sorties, entrees, sorties, lignes });
  }
  return resultat;
}
