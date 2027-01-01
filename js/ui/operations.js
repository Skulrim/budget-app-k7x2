// Lignes d'opérations et de virements, liste des derniers mouvements.

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { estPlacement, porteeDuCompte } from "../noyau/comptes.js";
import { jourLisible } from "../noyau/dates.js";
import { etat } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { entreesPour } from "../noyau/operations.js";
import { centimesVersEuros, echapper } from "../noyau/outils.js";
import { supprimerAvecAnnulation } from "./notifications.js";
import { classeBanque, compteAffiche } from "./ongletsBanque.js";
import { cliquerEdition } from "./saisie.js";

// Nom d'un compte pour l'affichage ; « ? » s'il n'est pas encore arrivé (synchro partielle)
function nomCompte(compte) {
  return echapper(compte ? compte.nom : "?");
}

// Suppression rapide depuis la ligne (aussi possible dans la fenêtre de modification)
export function croix(id, type) {
  return `<button type="button" class="supprimer" data-id="${id}" data-type="${type}" aria-label="Supprimer">${icone("croix")}</button>`;
}

// Nom du compte, dans l'étiquette de sa banque
export function banque(compte) {
  return `<span class="${compte ? classeBanque(compte.id) : ""}">${nomCompte(compte)}</span>`;
}

// Compte et commentaire, séparés par un point sur téléphone ; chacun sa colonne sur ordinateur (bureau.css)
export function details(compte, note) {
  if (!compte && !note) return "";
  return `<small>${compte ? `<span class="op-compte">${compte}</span>` : ""}${compte && note ? `<span class="op-point"> · </span>` : ""}${note
    ? `<span class="op-note">${echapper(note)}</span>` : ""}</small>`;
}

// compteVu : la liste ne montre que ce compte, inutile de répéter son nom.
// melange : la liste mêle perso et commun, le nom du compte est toujours utile
function ligneOperation(op, compteVu = "", melange = false) {
  const compte = etat.comptes.find(c => c.id === op.compteId);
  // Le compte n'est précisé que s'il y a plusieurs comptes courants du même côté (perso ou commun)
  const portee = porteeDuCompte(op.compteId);
  const plusieurs = etat.comptes.filter(c => porteeDuCompte(c.id) === portee
    && c.type !== "externe" && !estPlacement(c)
    && (c.type === "courant" || c.id === op.compteId)).length > 1;
  const nomUtile = !compteVu && (melange || plusieurs || !compte);
  return `
    <div class="op cliquable" data-edit="${op.id}">
      <i class="pastille">${iconeCategorie(op.categorie)}</i>
      <div>${nomCategorie(op.categorie)}${details(nomUtile ? banque(compte) : "", op.note)}</div>
      <span class="${op.sens}">${op.sens === "revenu" ? "+" : "−"} ${centimesVersEuros(op.montant)}</span>
      ${croix(op.id, "op")}
    </div>`;
}

function ligneVirement(v, compteVu = "") {
  const depuis = etat.comptes.find(c => c.id === v.depuisId);
  const vers = etat.comptes.find(c => c.id === v.versId);
  // Versement venu de l'autre personne (compte « externe » de l'espace commun) : lecture seule
  const miroir = (depuis && depuis.type === "externe") || (vers && vers.type === "externe");
  return `
    <div class="op${miroir ? "" : " cliquable"}"${miroir ? "" : ` data-edit-virement="${v.id}"`}>
      <i class="pastille">${icone("echange")}</i>
      <div>${miroir ? "Versement" : "Virement"}${details(`${banque(depuis)} → ${banque(vers)}`, v.note)}</div>
      <span class="${compteVu && v.versId === compteVu ? "revenu" : ""}">${!compteVu ? "" : v.versId === compteVu ? "+ " : "− "}${centimesVersEuros(v.montant)}</span>
      ${miroir ? "" : croix(v.id, "virement")}
    </div>`;
}

// Mouvements (déjà triés du plus récent au plus ancien), avec un titre par jour
export function listeParJour(entrees, compteVu = "", melange = false) {
  let jour = null;
  return entrees.map(e => {
    const titre = e.date === jour ? "" : `<div class="jour">${jourLisible(e.date)}</div>`;
    jour = e.date;
    return titre + (e.type === "op" ? ligneOperation(e.donnee, compteVu, melange) : ligneVirement(e.donnee, compteVu));
  }).join("");
}

export function afficherOperations() {
  for (const portee of ["perso", "commun"]) {
    const compteVu = compteAffiche(portee);
    const entrees = entreesPour(portee, compteVu).slice(0, 15);
    document.getElementById("liste-operations-" + portee).innerHTML =
      entrees.length > 0 ? listeParJour(entrees, compteVu) : `<div class="mu">Aucun mouvement pour l'instant.</div>`;
  }
  // Accueil sur ordinateur : les tout derniers, perso et commun mêlés
  // (un virement entre les deux figure dans les deux listes : on ne le garde qu'une fois)
  const tous = new Map([...entreesPour("perso"), ...entreesPour("commun")].map(e => [e.id, e]));
  const recents = [...tous.values()].sort((a, b) =>
    b.date.localeCompare(a.date) || b.donnee.creeLe - a.donnee.creeLe).slice(0, 6);
  document.getElementById("liste-operations-accueil").innerHTML =
    recents.length > 0 ? listeParJour(recents, "", true) : `<div class="mu">Aucun mouvement pour l'instant.</div>`;
}

// Type d'une ligne -> liste où elle est enregistrée, et message après sa suppression
const SUPPRESSIONS = {
  op: ["operations", "Opération supprimée"],
  virement: ["virements", "Virement supprimé"],
  ajustement: ["ajustements", "Ajustement supprimé"],
  valorisation: ["valorisations", "Valorisation supprimée"]
};

export function supprimerOperation(e) {
  const id = e.target.dataset.id;
  const type = e.target.dataset.type;
  if (!id) return;
  const [liste, texte] = SUPPRESSIONS[type];
  supprimerAvecAnnulation(texte, () => {
    etat[liste] = etat[liste].filter(x => x.id !== id);
  });
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initOperations() {
  for (const nom of ["perso", "commun", "accueil"]) {
    const liste = document.getElementById("liste-operations-" + nom);
    liste.addEventListener("click", cliquerEdition);
    liste.addEventListener("click", supprimerOperation);
  }
}
