// L'état de l'appli (comptes, opérations, budgets…) et sa sauvegarde dans le navigateur.

import { espaceDe, idsCommun } from "./espaces.js";
import { momentDe } from "./outils.js";

export const etat = {
  comptes: [],
  operations: [],
  categories: [
    { id: "logement", nom: "Logement", sens: "depense", portee: "commun" },
    { id: "courses", nom: "Courses", sens: "depense", portee: "commun" },
    { id: "electricite", nom: "Électricité", sens: "depense", portee: "commun" },
    { id: "eau", nom: "Eau", sens: "depense", portee: "commun" },
    { id: "internet", nom: "Internet", sens: "depense", portee: "commun" },
    { id: "assurances", nom: "Assurances", sens: "depense", portee: "commun" },
    { id: "sante", nom: "Santé", sens: "depense", portee: "commun" },
    { id: "animaux", nom: "Animaux", sens: "depense", portee: "commun" },
    { id: "sorties", nom: "Sorties et loisirs", sens: "depense", portee: "commun" },
    { id: "carburant", nom: "Carburant", sens: "depense", portee: "perso" },
    { id: "telephone", nom: "Forfait téléphone", sens: "depense", portee: "perso" },
    { id: "assurance-voiture", nom: "Assurance voiture", sens: "depense", portee: "perso" },
    { id: "loisirs", nom: "Loisirs", sens: "depense", portee: "perso" },
    { id: "anniversaires", nom: "Anniversaires", sens: "depense", portee: "perso" },
    { id: "restaurants", nom: "Restaurants", sens: "depense", portee: "tous" },
    { id: "abonnements", nom: "Abonnements", sens: "depense", portee: "tous" },
    { id: "autre", nom: "Autre", sens: "depense", portee: "tous" },
    { id: "salaire", nom: "Salaire", sens: "revenu", portee: "tous" },
    { id: "primes", nom: "Primes", sens: "revenu", portee: "tous" },
    { id: "remboursements", nom: "Remboursements", sens: "revenu", portee: "tous" },
    { id: "revente", nom: "Revente", sens: "revenu", portee: "tous" },
    { id: "autre-revenu", nom: "Autre", sens: "revenu", portee: "tous" }
  ],
  budgets: [],
  reglages: { moisMatelas: 3 },
  objectifs: [],
  misesDeCote: [],
  badges: [], // plus utilisé : gardé pour relire les anciennes sauvegardes
  pointsSemaine: [],
  bilansVus: [],
  plansEpargne: [],
  recurrentes: [],
  virements: [],
  valorisations: [],
  ajustements: [],
  suppressions: [],
  coches: [],    // mouvements vus à la banque (voir pointage.js)
  controles: []  // dernière vérification réussie de chaque compte
};

const CLE = "budget-etat-v1";
export const CLE_ETAT = CLE;

// Problème rencontré au chargement (null si tout va bien) :
//   { raison: "illisible", cleSecours } : données illisibles, copiées sous cette clé avant toute écriture
//   { raison: "copie-impossible", bloque: true } : copie impossible, on n'écrit plus rien pour ne pas les écraser
//   { raison: "stockage-inaccessible", bloque: true } : le navigateur refuse l'accès au stockage
let incident = null;

export function incidentChargement() {
  return incident;
}

export function sauvegarder() {
  suivreChangements(false);
  if (!(incident && incident.bloque)) {
    try {
      localStorage.setItem(CLE, JSON.stringify(etat));
    } catch (e) {
      console.error("Sauvegarde impossible", e);
    }
  }
  for (const f of ecouteurs) f();
}

// Données enregistrées illisibles : on en garde une copie intacte AVANT toute écriture.
// Si même la copie échoue, plus aucune sauvegarde locale n'écrasera l'original.
function mettreDeCote(texte) {
  const cleSecours = CLE + "-illisible-" + Date.now();
  try {
    localStorage.setItem(cleSecours, texte);
    incident = { raison: "illisible", cleSecours: cleSecours };
  } catch (e) {
    incident = { raison: "copie-impossible", bloque: true };
  }
}

// Changement de compte sur cet appareil : garde une copie des données locales (sauf si sansCopie),
// puis les efface. Plus rien n'est écrit ensuite : l'appli doit être rechargée.
// Renvoie false si la copie est impossible (rien n'est alors effacé).
export function effacerDonneesLocales(sansCopie) {
  let texte = null;
  try {
    texte = localStorage.getItem(CLE);
  } catch (e) {
    return false;
  }
  if (texte && !sansCopie) {
    try {
      localStorage.setItem(CLE + "-ancien-compte-" + Date.now(), texte);
    } catch (e) {
      return false;
    }
  }
  incident = { raison: "effacement", bloque: true };
  try {
    localStorage.removeItem(CLE);
  } catch (e) {
    return false;
  }
  return true;
}

function estUnEtat(donnees) {
  return donnees !== null && typeof donnees === "object" && !Array.isArray(donnees)
    && LISTES_SUIVIES.every(nom => donnees[nom] === undefined || Array.isArray(donnees[nom]))
    && (donnees.reglages === undefined || (donnees.reglages !== null && typeof donnees.reglages === "object"));
}

export function charger() {
  let texte = null;
  try {
    texte = localStorage.getItem(CLE);
  } catch (e) {
    console.error("Lecture impossible", e);
    incident = { raison: "stockage-inaccessible", bloque: true };
  }
  if (texte) {
    let donnees = null;
    try {
      donnees = JSON.parse(texte);
    } catch (e) {
      console.error("Données enregistrées illisibles", e);
    }
    if (estUnEtat(donnees)) Object.assign(etat, donnees);
    else mettreDeCote(texte);
  }
  try {
    const migre = migrerCreeLe();
    const suivi = suivreChangements(true);
    if (migre || suivi) sauvegarder();
  } catch (e) {
    console.error("Préparation des données impossible", e);
    if (texte && !incident) mettreDeCote(texte);
    // Point de départ du suivi malgré tout : sans lui, la première sauvegarde daterait
    // tout à maintenant et renverrait au cloud des versions locales peut-être périmées.
    try {
      suivreChangements(true);
    } catch (e2) {
      console.error("Suivi des modifications impossible", e2);
    }
  }
}

const LISTES_AVEC_ID = ["comptes", "operations", "virements", "valorisations",
  "misesDeCote", "plansEpargne", "recurrentes", "objectifs", "ajustements"];

// Donne un champ creeLe aux anciens enregistrements, à partir de l'heure
// contenue dans leur ancien identifiant. Les identifiants existants ne changent pas :
// les liens (compteId, objectifId…) restent donc valables. Sans effet si déjà fait.
// Portée d'une ancienne exclusion (sans champ portee) : déduite de sa clé
function porteeExclusion(cle) {
  if (cle.startsWith("b:")) return cle.split(":")[1] === "commun" ? "commun" : "perso";
  const r = (etat.recurrentes || []).find(x => "r:" + x.id === cle);
  if (!r) return "perso";
  const communs = idsCommun(etat.comptes);
  const ids = r.type === "virement" ? [r.depuisId, r.versId] : [r.compteId];
  return ids.some(id => communs.has(id)) ? "commun" : "perso";
}

export function migrerCreeLe() {
  let modifie = false;
  for (const nom of LISTES_AVEC_ID) {
    for (const x of etat[nom] || []) {
      if (!Number.isInteger(x.creeLe)) {
        x.creeLe = momentDe(x.id);
        modifie = true;
      }
    }
  }
  // Anciennes exclusions de prévision (sans identifiant) : on leur en donne un
  if (!Array.isArray(etat.exclusions)) etat.exclusions = [];
  for (const x of etat.exclusions) {
    if (x.id || !x.cle || !x.mois) continue;
    x.id = "x" + x.mois + "_" + x.cle;
    x.creeLe = Date.now();
    x.portee = porteeExclusion(x.cle);
    modifie = true;
  }
  // Coches de la vérification avec la banque : avant, un objet { "compte:mouvement": montant } propre
  // à l'appareil ; maintenant, un enregistrement par coche, synchronisé comme le reste.
  for (const liste of LISTES_RECENTES) if (!Array.isArray(etat[liste])) etat[liste] = [];
  if (etat.pointages && typeof etat.pointages === "object") {
    for (const [cle, montant] of Object.entries(etat.pointages)) {
      const [compteId, cible] = cle.split(":");
      const id = compteId + "_" + cible;
      if (!Number.isInteger(montant) || etat.coches.some(x => x.id === id)) continue;
      // Mouvement supprimé ou déplacé depuis : la coche ne sert plus
      if (![...etat.operations, ...etat.virements].some(x => x.id === cible)) continue;
      etat.coches.push({ id, creeLe: horloge(), compteId, cible, montant });
    }
  }
  if (etat.pointages !== undefined) {
    delete etat.pointages;
    modifie = true;
  }
  // Une seule fois par appareil : les opérations et virements déjà validés depuis un récurrent
  // « mois suivant » (tous les mois validés) reçoivent la marque pourMoisSuivant. Les nouveaux la
  // reçoivent à la validation. La date de modification est mise à jour pour que la marque
  // parte vers le cloud (et donc vers l'appli de ta compagne).
  if (!etat.reglages.moisSuivantHistorique) {
    const maintenant = Date.now();
    for (const r of etat.recurrentes || []) {
      if (!r.pourMoisSuivant) continue;
      for (const m of r.traites || []) {
        const cibles = r.type === "virement"
          ? etat.virements.filter(v => v.depuisId === r.depuisId && v.versId === r.versId)
          : etat.operations.filter(o => o.sens === "revenu" && o.compteId === r.compteId
              && o.categorie === r.categorie);
        for (const x of cibles) {
          if (x.pourMoisSuivant || !x.date.startsWith(m)) continue;
          x.pourMoisSuivant = true;
          x.modifieLe = maintenant;
        }
      }
    }
    etat.reglages.moisSuivantHistorique = true;
    modifie = true;
  }
  return modifie;
}

// ===== Suivi des modifications (préparation de la synchronisation) =====
// Chaque enregistrement suivi reçoit modifieLe (ms) à chaque création ou changement.
// Chaque suppression laisse une trace dans etat.suppressions, pour qu'un autre appareil
// sache qu'il faut supprimer aussi (au lieu de ressusciter la donnée).
// Tout passe par sauvegarder() : aucun autre module n'a besoin d'être modifié.

// Listes arrivées après les premières versions : un appareil resté sur une ancienne version les a
// ignorées à la réception, il doit donc les relire une fois mis à jour (voir synchro/cloud.js).
export const LISTES_RECENTES = ["coches", "controles"];
export const LISTES_SUIVIES = [...LISTES_AVEC_ID, "categories", "budgets", "exclusions", ...LISTES_RECENTES];
const AGE_MAX_SUPPRESSION = 180 * 24 * 3600 * 1000;

// Heure de référence des dates de modification. « Le plus récent gagne » compare des heures
// venues de plusieurs appareils : un téléphone mal réglé ferait gagner (ou perdre) ses
// modifications à tort. La synchro mesure l'écart avec l'heure d'un serveur et le corrige ici.
let decalageHorloge = 0;
export function definirDecalageHorloge(ms) {
  decalageHorloge = Number.isFinite(ms) ? ms : 0;
}
export function horloge() {
  return Date.now() + decalageHorloge;
}

// Les traces de suppression pas encore envoyées au cloud ne sont jamais oubliées,
// même au-delà de 180 jours (appareil resté longtemps hors ligne). La synchro indique
// jusqu'à quelle date tout a été envoyé ; sans synchro, il n'y a rien à attendre.
let envoyeJusquA = () => Infinity;
export function definirRepereEnvoi(fonction) {
  envoyeJusquA = fonction;
}
const empreintes = new Map(); // "liste|clé" -> contenu de l'enregistrement (sans modifieLe)
const espaces = new Map();    // "liste|clé" -> "perso", "commun" ou "mixte"

export function cleDe(liste, x) {
  return liste === "budgets" ? x.portee + ":" + x.categorie : x.id;
}

// Enregistrements rattachés à un compte que l'on peut changer après coup
const LISTES_DEPLACABLES = ["operations", "virements", "recurrentes"];

// Compte pas encore reçu (synchro partielle) : on ne peut pas dire que l'enregistrement a quitté le commun
function comptesConnus(x) {
  const ids = x.depuisId ? [x.depuisId, x.versId] : [x.compteId];
  return ids.every(id => etat.comptes.some(c => c.id === id));
}

function sansModif(cle, valeur) {
  return cle === "modifieLe" ? undefined : valeur;
}

// initial = true au chargement : on prend l'état actuel comme point de départ, sans le marquer modifié.
// Renvoie true si des champs ont été ajoutés ou changés (il faut alors sauvegarder).
function suivreChangements(initial) {
  const maintenant = horloge();
  let modifie = false;
  if (!Array.isArray(etat.suppressions)) etat.suppressions = [];
  const vus = new Set();
  const communs = idsCommun(etat.comptes);
  for (const liste of LISTES_SUIVIES) {
    for (const x of etat[liste] || []) {
      const cle = cleDe(liste, x);
      const ref = liste + "|" + cle;
      vus.add(ref);
      const espaceAvant = espaces.get(ref);
      const espaceApres = espaceDe(liste, x, communs);
      espaces.set(ref, espaceApres);
      if (espaceAvant && espaceAvant !== espaceApres) {
        // on annule une éventuelle suppression « commun » en attente (retour en arrière)
        etat.suppressions = etat.suppressions.filter(s => !(s.liste === liste && s.cle === cle && s.espace === "commun"));
        // Mouvement qui n'est plus partagé (passé du commun à un compte perso) : on demande
        // d'effacer sa copie dans le commun, sinon il resterait affiché chez l'autre personne
        if (espaceApres === "perso" && LISTES_DEPLACABLES.includes(liste) && comptesConnus(x)) {
          etat.suppressions.push({ liste: liste, cle: cle, le: maintenant, espace: "commun" });
          modifie = true;
        }
      }
      const texte = JSON.stringify(x, sansModif);
      const avant = empreintes.get(ref);
      if (avant === undefined) {
        if (initial) {
          if (!Number.isInteger(x.modifieLe)) {
            x.modifieLe = Number.isInteger(x.creeLe) ? x.creeLe : 0;
            modifie = true;
          }
        } else {
          // Nouvel enregistrement, ou enregistrement qui réapparaît (ex. « Annuler » après une
          // suppression) : il reçoit une date neuve. Sinon il garderait son ancienne date, plus
          // vieille que la suppression déjà envoyée au cloud, et ne serait jamais renvoyé.
          x.modifieLe = maintenant;
          modifie = true;
          etat.suppressions = etat.suppressions.filter(s => !(s.liste === liste && s.cle === cle));
        }
      } else if (avant !== texte) {
        x.modifieLe = maintenant;
        modifie = true;
      }
      // Enregistrement sans date (ex. sauvegarde ancienne importée) : on lui en donne une
      if (!Number.isInteger(x.modifieLe)) {
        x.modifieLe = Number.isInteger(x.creeLe) ? x.creeLe : 0;
        modifie = true;
      }
      empreintes.set(ref, texte);
    }
  }
  for (const ref of [...empreintes.keys()]) {
    if (vus.has(ref)) continue;
    empreintes.delete(ref);
    const espace = espaces.get(ref) || "perso";
    espaces.delete(ref);
    const [liste, ...reste] = ref.split("|");
    etat.suppressions.push({ liste: liste, cle: reste.join("|"), le: maintenant, espace: espace });
    modifie = true;
  }
  const avantNettoyage = etat.suppressions.length;
  const repere = envoyeJusquA();
  etat.suppressions = etat.suppressions.filter(s => s.le > maintenant - AGE_MAX_SUPPRESSION || s.le >= repere);
  if (etat.suppressions.length !== avantNettoyage) modifie = true;
  return modifie;
}

// ===== Branchement de la synchronisation =====

const ecouteurs = [];

// La synchronisation s'inscrit ici pour être prévenue après chaque sauvegarde locale
export function surSauvegarde(fonction) {
  ecouteurs.push(fonction);
}

// Applique un changement venu du cloud sans le compter comme une modification locale
// (pas de nouvelle date, pas de trace de suppression, donc pas de renvoi inutile).
// donnee = null : supprime l'enregistrement. Renvoie true si l'état a changé.
export function appliquerChangementDistant(liste, cle, donnee, modifieLe) {
  if (!LISTES_SUIVIES.includes(liste)) return false;
  if (!Array.isArray(etat[liste])) etat[liste] = [];
  const tableau = etat[liste];
  const i = tableau.findIndex(x => cleDe(liste, x) === cle);
  const ref = liste + "|" + cle;
  if (donnee === null) {
    if (i === -1) return false;
    tableau.splice(i, 1);
    empreintes.delete(ref);
    espaces.delete(ref);
    return true;
  }
  const nouveau = { ...donnee, modifieLe: modifieLe };
  if (i === -1) tableau.push(nouveau);
  else tableau[i] = nouveau;
  empreintes.set(ref, JSON.stringify(nouveau, sansModif));
  // L'espace suit tout de suite : un déplacement fait sur un autre appareil n'est pas un déplacement local
  espaces.set(ref, espaceDe(liste, nouveau, idsCommun(etat.comptes)));
  etat.suppressions = etat.suppressions.filter(s => !(s.liste === liste && s.cle === cle));
  return true;
}

// Espace d'un enregistrement : "perso", "commun" (partagé) ou "mixte" (virement entre un compte perso et un compte commun)
export function espaceConnu(liste, cle) {
  return espaces.get(liste + "|" + cle);
}

export function referencesParEspace(espace) {
  const refs = [];
  for (const [ref, e] of espaces) {
    if (e !== espace) continue;
    const [liste, ...reste] = ref.split("|");
    refs.push({ liste: liste, cle: reste.join("|") });
  }
  return refs;
}
