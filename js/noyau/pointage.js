// Vérification avec la banque : quels mouvements d'un compte ont été vus sur le relevé ? (aucun affichage)
// Les coches restent sur cet appareil (etat.pointages n'est pas synchronisé) : chacun vérifie de son côté.
// Une coche retient le montant vérifié : si le montant change ensuite, le mouvement est à revérifier.

import { calculerSolde } from "./comptes.js";
import { aujourdhui, enJours } from "./dates.js";
import { etat } from "./etat.js";
import { eurosVersCentimes } from "./outils.js";

export const JOURS_RECHERCHE = 45; // un montant de la banque est cherché dans les mouvements récents

function table() {
  const t = etat.pointages;
  if (!t || typeof t !== "object" || Array.isArray(t)) etat.pointages = {};
  return etat.pointages;
}

// Mouvements d'un compte, du plus récent au plus ancien. montant est signé : − ce qui sort, + ce qui entre.
export function mouvementsDuCompte(compteId) {
  const t = table();
  const liste = [];
  const ajouter = (type, x, montant) => liste.push({
    cle: compteId + ":" + x.id, type, donnee: x, date: x.date, creeLe: x.creeLe || 0, montant,
    pointe: t[compteId + ":" + x.id] === montant
  });
  for (const o of etat.operations) {
    if (o.compteId === compteId) ajouter("op", o, o.sens === "revenu" ? o.montant : -o.montant);
  }
  for (const v of etat.virements) {
    if (v.depuisId === compteId) ajouter("virement", v, -v.montant);
    if (v.versId === compteId) ajouter("virement", v, v.montant);
  }
  return liste.sort((a, b) => b.date.localeCompare(a.date) || b.creeLe - a.creeLe);
}

export function pointer(mouvement, oui) {
  if (oui) table()[mouvement.cle] = mouvement.montant;
  else delete table()[mouvement.cle];
}

// Compare le solde affiché par la banque à celui de l'appli.
//   ecart         : banque − appli (0 = rien d'oublié)
//   ecartSansAttente : même calcul sans les mouvements non cochés (0 = ils ne sont pas encore passés à la banque)
export function comparerSolde(compteId, soldeBanque) {
  const tous = mouvementsDuCompte(compteId);
  const attente = tous.filter(m => !m.pointe);
  const ecart = soldeBanque - calculerSolde(compteId);
  return {
    ecart: ecart,
    // null tant que rien n'est coché : la comparaison n'aurait pas de sens
    ecartSansAttente: attente.length === tous.length ? null : ecart + attente.reduce((s, m) => s + m.montant, 0),
    attente: attente.length,
    // Un mouvement non coché qui explique à lui seul l'écart : sans doute pas encore passé à la banque
    suspect: attente.find(m => m.montant === -ecart) || null
  };
}

// Montants contenus dans un texte copié depuis la banque (ou tapés à la main).
// Un montant a des centimes après une virgule, ou le signe € derrière lui. signe : -1, 1, ou 0 si inconnu.
export function montantsDuTexte(texte) {
  const seul = eurosVersCentimes(texte);
  if (!isNaN(seul)) return seul === 0 ? [] : [{ montant: Math.abs(seul), signe: /^\s*[+]/.test(texte) ? 1 : (seul < 0 ? -1 : 0) }];
  const motif = /([+\-−–]?)[ \u00a0\u202f]?(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)(?:,(\d{2})(?!\d)|\.(\d{2})(?=[ \u00a0\u202f]?(?:€|EUR))|(?=[ \u00a0\u202f]?(?:€|EUR)))/g;
  const liste = [];
  for (const m of String(texte).matchAll(motif)) {
    const avant = m.index > 0 ? texte[m.index - 1] : "";
    if (!m[1] && /[\d.,/]/.test(avant) && /^\d/.test(m[0])) continue; // morceau d'une date ou d'un autre nombre
    const montant = Number(m[2].replace(/\D/g, "")) * 100 + Number(m[3] || m[4] || 0);
    if (montant > 0) liste.push({ montant, signe: m[1] === "" ? 0 : (m[1] === "+" ? 1 : -1) });
  }
  return liste;
}

// Cherche chaque montant de la banque dans les mouvements récents du compte et coche ceux qu'il trouve.
// Chaque mouvement ne sert qu'une fois : deux achats de 5 € à la banque demandent deux mouvements ici.
export function rapprocher(compteId, montants, dateDuJour = aujourdhui()) {
  const recents = mouvementsDuCompte(compteId)
    .filter(m => enJours(dateDuJour) - enJours(m.date) <= JOURS_RECHERCHE);
  const pris = new Set();
  const trouves = [], dejaVus = [], absents = [];
  for (const x of montants) {
    const convient = m => !pris.has(m.cle) && Math.abs(m.montant) === x.montant
      && (x.signe === 0 || Math.sign(m.montant) === x.signe);
    const m = recents.find(y => !y.pointe && convient(y)) || recents.find(convient);
    if (!m) {
      absents.push(x);
      continue;
    }
    pris.add(m.cle);
    if (m.pointe) dejaVus.push(m);
    else {
      pointer(m, true);
      trouves.push(m);
    }
  }
  return { trouves, dejaVus, absents };
}
