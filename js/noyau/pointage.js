// Vérification avec la banque : quels mouvements d'un compte ont été vus sur le relevé ? (aucun affichage)
// Une coche est un enregistrement à part (etat.coches) : celles d'un compte commun sont partagées, celles
// d'un compte perso restent privées, et cocher ne touche jamais au mouvement lui-même.
// Une coche retient le montant vérifié : si le montant change ensuite, le mouvement est à revérifier.

import { calculerSolde } from "./comptes.js";
import { aujourdhui, enJours, veille } from "./dates.js";
import { etat } from "./etat.js";
import { eurosVersCentimes } from "./outils.js";

export const JOURS_RECHERCHE = 45; // un montant de la banque est cherché dans les mouvements récents
const ECART_DATES = 10;            // jours possibles entre l'achat noté ici et son passage à la banque
export const JOURS_ATTENTE = 10;   // au-delà, un mouvement toujours pas passé est suspect (doublon, erreur)

function listeDe(nom) {
  if (!Array.isArray(etat[nom])) etat[nom] = [];
  return etat[nom];
}

// Mouvements d'un compte, du plus récent au plus ancien. montant est signé : − ce qui sort, + ce qui entre.
export function mouvementsDuCompte(compteId) {
  const montants = new Map(listeDe("coches").map(x => [x.id, x.montant]));
  const liste = [];
  const ajouter = (type, x, montant) => liste.push({
    cle: compteId + "_" + x.id, compteId, type, donnee: x, date: x.date, creeLe: x.creeLe || 0, montant,
    pointe: montants.get(compteId + "_" + x.id) === montant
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
  const coches = listeDe("coches");
  const i = coches.findIndex(x => x.id === mouvement.cle);
  if (!oui) {
    if (i !== -1) coches.splice(i, 1);
  } else if (i !== -1) {
    coches[i].montant = mouvement.montant;
  } else {
    coches.push({ id: mouvement.cle, creeLe: Date.now(), compteId: mouvement.compteId,
                  cible: mouvement.donnee.id, montant: mouvement.montant });
  }
}

// Le solde de ce compte correspond à la banque : on retient la date. Renvoie true si elle a changé.
export function noterControle(compteId, date = aujourdhui()) {
  const controles = listeDe("controles");
  const c = controles.find(x => x.compteId === compteId);
  if (c && c.date >= date) return false;
  if (c) c.date = date;
  else controles.push({ id: "v_" + compteId, creeLe: Date.now(), compteId, date });
  return true;
}

// Date de la dernière vérification réussie de ce compte (par l'un ou l'autre pour le commun), ou null
export function dernierControle(compteId) {
  const c = listeDe("controles").find(x => x.compteId === compteId);
  return c ? c.date : null;
}

// Compare le solde affiché par la banque à celui de l'appli.
//   ecart   : banque − appli (0 = rien d'oublié)
//   restant : écart une fois retirés les mouvements non cochés, pas encore passés à la banque.
//             0 = tout s'explique ; null tant que rien n'est coché (la comparaison n'aurait pas de sens)
//   anciens : mouvements non cochés depuis trop longtemps pour être simplement « en attente »
export function comparerSolde(compteId, soldeBanque, dateDuJour = aujourdhui()) {
  const tous = mouvementsDuCompte(compteId);
  const attente = tous.filter(m => !m.pointe);
  const ecart = soldeBanque - calculerSolde(compteId);
  const sommeAttente = attente.reduce((s, m) => s + m.montant, 0);
  const restant = tous.length > 0 && attente.length === tous.length ? null : ecart + sommeAttente;
  return {
    ecart, restant, sommeAttente,
    attente: attente.length,
    anciens: attente.filter(m => enJours(dateDuJour) - enJours(m.date) > JOURS_ATTENTE)
  };
}

const MAX_PISTES = 3;
const JOURS_ENSEMBLE = 15; // plusieurs lignes à la fois : seulement les récentes, sinon les hasards se multiplient

// Groupes d'une à trois lignes dont la case changée ramènerait l'écart à zéro, les plus simples d'abord.
//   decocher : cochées trop tôt, pas encore passées ; cocher : déjà passées, mais pas cochées
// Une même piste ne mélange pas les deux. Renvoie [{ action, mouvements }].
export function pistesEcart(compteId, restant, dateDuJour = aujourdhui()) {
  if (!restant) return [];
  const age = m => enJours(dateDuJour) - enJours(m.date);
  const tous = mouvementsDuCompte(compteId).filter(m => age(m) <= JOURS_RECHERCHE);
  const groupes = [
    { action: "decocher", cible: -restant, lignes: tous.filter(m => m.pointe) },
    { action: "cocher", cible: restant, lignes: tous.filter(m => !m.pointe) }
  ].map(g => ({ ...g, lignes: g.lignes.filter(m => Math.sign(m.montant) === Math.sign(g.cible)) }));
  const chercher = (lignes, cible, taille, debut) => {
    const trouves = [];
    for (let i = debut; i < lignes.length && trouves.length < MAX_PISTES; i++) {
      const reste = cible - lignes[i].montant;
      if (taille === 1) {
        if (reste === 0) trouves.push([lignes[i]]);
      } else {
        for (const suite of chercher(lignes, reste, taille - 1, i + 1)) trouves.push([lignes[i], ...suite]);
      }
    }
    return trouves;
  };
  for (const taille of [1, 2, 3]) {
    const pistes = groupes.flatMap(g => chercher(
      taille === 1 ? g.lignes : g.lignes.filter(m => age(m) <= JOURS_ENSEMBLE).slice(0, 40), g.cible, taille, 0)
      .map(mouvements => ({ action: g.action, mouvements })));
    if (pistes.length > 0) return pistes.slice(0, MAX_PISTES);
  }
  return [];
}

const MOIS = ["jan", "fev", "mar", "avr", "mai", "juin", "juil", "aou", "sep", "oct", "nov", "dec"];

// Dates écrites dans un relevé : « 18/12/2026 », « 18.12 », « 18 déc. », « Hier »… : [{ position, date }]
function datesDuTexte(texte, dateDuJour) {
  const jour = enJours(dateDuJour);
  const liste = [];
  const ajouter = (position, j, m, a) => {
    const annee = a ? Number(a.length === 2 ? "20" + a : a) : Number(dateDuJour.slice(0, 4));
    const ecrire = an => an + "-" + String(m).padStart(2, "0") + "-" + String(j).padStart(2, "0");
    let date = ecrire(annee);
    if (m < 1 || m > 12 || j < 1 || j > 31) return;
    if (!a && enJours(date) > jour + 3) date = ecrire(annee - 1); // sans année : la plus récente
    if (enJours(date) <= jour + 3) liste.push({ position, date });
  };
  for (const x of texte.matchAll(/(?<![\d.,/])(\d{1,2})([/.])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?![\d/,]|[ \u00a0\u202f]?(?:€|EUR))/g)) {
    if (x[2] === "." && !x[4] && x[3].length < 2) continue;
    ajouter(x.index, Number(x[1]), Number(x[3]), x[4]);
  }
  const simple = texte.toLowerCase().replace(/[éèê]/g, "e").replace(/[ûù]/g, "u"); // mêmes positions que le texte
  for (const x of simple.matchAll(/(?<![\d.,/])(\d{1,2})(?:er)?[ \u00a0\u202f]+(jan|fev|mar|avr|mai|juin|juil|aou|sep|oct|nov|dec)(?:[a-z]*\.?)(?:[ \u00a0\u202f]+(20\d{2})(?![\d.,]))?/g)) {
    ajouter(x.index, Number(x[1]), MOIS.indexOf(x[2]) + 1, x[3]);
  }
  for (const x of simple.matchAll(/aujourd.hui|\bhier\b/g)) {
    liste.push({ position: x.index, date: x[0] === "hier" ? veille(dateDuJour) : dateDuJour });
  }
  return liste.sort((a, b) => a.position - b.position);
}

// Donne à chaque montant la date qui le concerne : celle écrite avant lui, ou après si le relevé commence
// par un montant. Dates toutes regroupées à part (colonnes copiées l'une après l'autre) : on ne devine pas.
function associerDates(montants, dates) {
  if (dates.length === 0 || montants.length === 0) return;
  const premier = montants[0].position, dernier = montants[montants.length - 1].position;
  const differentes = new Set(dates.map(d => d.date)).size > 1;
  if (differentes && montants.length > 1
    && !dates.some(d => d.position > premier && d.position < dernier)) return;
  const avant = dates[0].position < premier;
  for (const m of montants) {
    const d = avant ? dates.filter(x => x.position < m.position).pop() : dates.find(x => x.position > m.position);
    if (d) m.date = d.date;
  }
}

// Montants contenus dans un texte copié depuis la banque (ou tapés à la main).
// Un montant a des centimes après une virgule, ou le signe € derrière lui. signe : -1, 1, ou 0 si inconnu.
// date : celle du relevé si elle est reconnue, sinon null.
export function montantsDuTexte(texte, dateDuJour = aujourdhui()) {
  const seul = eurosVersCentimes(texte);
  if (!isNaN(seul)) return seul === 0 ? [] : [{ montant: Math.abs(seul), signe: /^\s*[+]/.test(texte) ? 1 : (seul < 0 ? -1 : 0), date: null }];
  const motif = /([+\-−–]?)[ \u00a0\u202f]?(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)(?:,(\d{2})(?!\d)|\.(\d{2})(?=[ \u00a0\u202f]?(?:€|EUR))|(?=[ \u00a0\u202f]?(?:€|EUR)))/g;
  const liste = [];
  for (const m of String(texte).matchAll(motif)) {
    const avant = m.index > 0 ? texte[m.index - 1] : "";
    if (!m[1] && /[\d.,/]/.test(avant) && /^\d/.test(m[0])) continue; // morceau d'une date ou d'un autre nombre
    const montant = Number(m[2].replace(/\D/g, "")) * 100 + Number(m[3] || m[4] || 0);
    if (montant > 0) liste.push({ montant, signe: m[1] === "" ? 0 : (m[1] === "+" ? 1 : -1), date: null, position: m.index });
  }
  associerDates(liste, datesDuTexte(String(texte), dateDuJour));
  return liste.map(({ montant, signe, date }) => ({ montant, signe, date }));
}

// Cherche chaque montant de la banque dans les mouvements récents du compte et coche ceux dont il est sûr.
// Chaque mouvement ne sert qu'une fois : deux achats de 5 € à la banque demandent deux mouvements ici.
// Plusieurs mouvements du même montant pour une seule ligne de banque : la date départage ; sinon
// rien n'est coché et le choix est laissé à la personne (doutes).
// Renvoie { trouves, dejaVus, absents, doutes: [{ x, candidats }] }.
export function rapprocher(compteId, montants, dateDuJour = aujourdhui()) {
  const recents = mouvementsDuCompte(compteId)
    .filter(m => enJours(dateDuJour) - enJours(m.date) <= JOURS_RECHERCHE);
  const pris = new Set();
  const r = { trouves: [], dejaVus: [], absents: [], doutes: [] };
  const distance = (x, m) => x.date ? Math.abs(enJours(x.date) - enJours(m.date)) : 0;
  const libres = x => recents.filter(m => !pris.has(m.cle) && Math.abs(m.montant) === x.montant
    && (x.signe === 0 || Math.sign(m.montant) === x.signe));
  const proches = x => libres(x).filter(m => distance(x, m) <= ECART_DATES);
  const prendre = m => {
    pris.add(m.cle);
    if (m.pointe) r.dejaVus.push(m);
    else {
      pointer(m, true);
      r.trouves.push(m);
    }
  };
  // 1. Même montant et même jour : les déjà cochés d'abord, un relevé recollé ne coche donc rien de plus
  let reste = [];
  for (const x of montants) {
    const memeJour = x.date ? libres(x).filter(m => m.date === x.date) : [];
    const vu = memeJour.find(m => m.pointe);
    if (vu) prendre(vu);
    else reste.push(x);
  }
  const pareils = (x, y) => y.montant === x.montant && (y.signe === x.signe || !y.signe || !x.signe);
  const ensuite = [];
  while (reste.length > 0) {
    const x = reste.shift();
    const memeJour = x.date ? libres(x).filter(m => m.date === x.date) : [];
    const lignes = 1 + reste.filter(y => pareils(x, y) && y.date === x.date).length;
    if (memeJour.length > 0 && memeJour.length <= lignes) prendre(memeJour[0]);
    else ensuite.push(x);
  }
  // 2. Date voisine ou inconnue : seulement s'il n'y a pas plus de mouvements que de lignes de banque
  reste = [...ensuite.filter(x => x.date), ...ensuite.filter(x => !x.date)];
  while (reste.length > 0) {
    const x = reste.shift();
    const candidats = proches(x).sort((a, b) => distance(x, a) - distance(x, b));
    const lignes = 1 + reste.filter(y => pareils(x, y)).length;
    if (candidats.length > 0 && (candidats.length <= lignes || candidats.every(m => m.pointe))) prendre(candidats[0]);
    else if (candidats.length > 0) r.doutes.push({ x, candidats });
    else {
      // Rien à une date proche : un mouvement plus éloigné et pas encore vu est peut-être le bon
      const loin = libres(x).filter(m => !m.pointe);
      if (loin.length > 0) r.doutes.push({ x, candidats: loin });
      else r.absents.push(x);
    }
  }
  return r;
}

// Un montant absent vient-il d'être ajouté dans l'appli ? Coche le nouveau mouvement et renvoie ceux
// qui manquent encore. Seuls les mouvements apparus depuis (absents de `connus`) comptent.
export function rapprocherAjouts(compteId, absents, connus) {
  const nouveaux = mouvementsDuCompte(compteId).filter(m => !m.pointe && !connus.has(m.cle));
  const coches = [];
  const encore = absents.filter(x => {
    const i = nouveaux.findIndex(m => Math.abs(m.montant) === x.montant && (x.signe === 0 || Math.sign(m.montant) === x.signe));
    if (i === -1) return true;
    const [m] = nouveaux.splice(i, 1);
    pointer(m, true);
    coches.push(m);
    return false;
  });
  return { coches, encore };
}

// Première vérification : coche d'un coup tout ce qui date d'avant ce jour (compris). Renvoie les mouvements concernés.
export function aCocherJusquAu(compteId, date) {
  return mouvementsDuCompte(compteId).filter(m => !m.pointe && m.date <= date);
}
