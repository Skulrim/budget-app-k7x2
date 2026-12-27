// D'où vient mon argent d'un mois et où il va, ce que j'en garde, et le coût de ce qui revient (aucun accès au DOM).
// Point de vue : mes comptes perso. Le commun est une destination, ses dépenses ne sont pas détaillées ici.

import { porteeDuCompte } from "./comptes.js";
import { moisPrecedent } from "./dates.js";
import { etat } from "./etat.js";
import { depensesParCategorie } from "./operations.js";
import { normaliser, somme } from "./outils.js";

// Le mois que sert un mouvement : celui d'après sa date s'il est marqué « pour le mois suivant »
function sertLeMois(x, mois) {
  return x.date.startsWith(x.pourMoisSuivant ? moisPrecedent(mois) : mois);
}

// { gagne, commun, depenses: [{ categorie, montant }], totalDepenses, epargne, reste, garde, taux }
// commun et epargne sont nets (négatifs si l'argent est revenu) ; garde = epargne + reste ;
// taux en % de ce qui a été gagné, null sans revenu.
export function fluxDuMois(mois) {
  const gagne = somme(etat.operations.filter(o =>
    o.sens === "revenu" && sertLeMois(o, mois) && porteeDuCompte(o.compteId) === "perso"));
  const depenses = depensesParCategorie("perso", mois);
  const totalDepenses = somme(depenses);
  const type = id => etat.comptes.find(c => c.id === id)?.type;
  let commun = 0, epargne = 0;
  for (const v of etat.virements) {
    if (!sertLeMois(v, mois)) continue;
    const de = porteeDuCompte(v.depuisId), vers = porteeDuCompte(v.versId);
    if (!de || !vers) continue; // compte pas encore reçu (synchro partielle)
    if (de === "perso" && vers === "commun") commun += v.montant;
    if (de === "commun" && vers === "perso") commun -= v.montant;
    if (vers === "perso" && type(v.versId) !== "courant") epargne += v.montant;
    if (de === "perso" && type(v.depuisId) !== "courant") epargne -= v.montant;
  }
  const garde = gagne - totalDepenses - commun;
  return { gagne, commun, depenses, totalDepenses, epargne, reste: garde - epargne, garde,
           taux: gagne > 0 ? Math.round(garde / gagne * 100) : null };
}

// Les deux côtés du dessin, toujours du même total :
// arrivees et departs = [{ type, montant, categorie? }] ; au plus `max` catégories, les autres réunies.
export function trajet(flux, max = 4) {
  const arrivees = [{ type: "gagne", montant: flux.gagne }];
  const departs = [];
  const ranger = (type, montant) => (montant < 0 ? arrivees : departs).push({ type, montant: Math.abs(montant) });
  ranger("commun", flux.commun);
  const seules = flux.depenses.length <= max + 1 ? flux.depenses : flux.depenses.slice(0, max);
  for (const d of seules) departs.push({ type: "depense", ...d });
  ranger("autres", flux.totalDepenses - somme(seules));
  ranger("epargne", flux.epargne);
  ranger("reste", flux.reste);
  const utiles = liste => liste.filter(x => x.montant > 0);
  return { arrivees: utiles(arrivees), departs: utiles(departs) };
}

const CATEGORIES_ABONNEMENT = ["abonnements", "internet", "telephone"];

// Le choix de la personne d'abord, sinon d'après la catégorie
function estAbonnement(r) {
  if (typeof r.abonnement === "boolean") return r.abonnement;
  const cat = etat.categories.find(c => c.id === r.categorie);
  return CATEGORIES_ABONNEMENT.includes(r.categorie) || normaliser(cat ? cat.nom : "").includes("abonnement");
}

// Dépenses récurrentes, la plus chère sur un an d'abord : [{ r, portee, parAn, abonnement }]
export function chargesFixes() {
  return etat.recurrentes
    .filter(r => r.type !== "virement" && r.sens === "depense"
      && etat.comptes.some(c => c.id === r.compteId && !c.archive))
    .map(r => ({ r, portee: porteeDuCompte(r.compteId), abonnement: estAbonnement(r),
                 parAn: Math.round(r.montant * 12 / (r.frequence || 1)) }))
    .sort((a, b) => b.parAn - a.parAn);
}
