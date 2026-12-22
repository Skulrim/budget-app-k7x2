// Lignes d'opérations et de virements, liste des derniers mouvements.

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { estPlacement, porteeDuCompte } from "../noyau/comptes.js";
import { jourLisible } from "../noyau/dates.js";
import { etat } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { entreesPour } from "../noyau/operations.js";
import { centimesVersEuros, echapper } from "../noyau/outils.js";
import { supprimerAvecAnnulation } from "./notifications.js";
import { cliquerEdition } from "./saisie.js";

// Nom d'un compte pour l'affichage ; « ? » s'il n'est pas encore arrivé (synchro partielle)
function nomCompte(compte) {
  return echapper(compte ? compte.nom : "?");
}

// La suppression se fait dans la fenêtre de modification. Un compte archivé (ou pas encore reçu) ne s'y ouvre pas :
// la croix reste alors sur la ligne.
function croixSiArchive(comptes, id, type) {
  if (!comptes.some(c => !c || c.archive)) return "";
  return `<button type="button" class="supprimer" data-id="${id}" data-type="${type}" aria-label="Supprimer">${icone("croix")}</button>`;
}

export function ligneOperation(op) {
  const compte = etat.comptes.find(c => c.id === op.compteId);
  // Le compte n'est précisé que s'il y a plusieurs comptes courants du même côté (perso ou commun)
  const portee = porteeDuCompte(op.compteId);
  const plusieurs = etat.comptes.filter(c => porteeDuCompte(c.id) === portee
    && c.type !== "externe" && !estPlacement(c)
    && (c.type === "courant" || c.id === op.compteId)).length > 1;
  const details = [op.note ? echapper(op.note) : "", plusieurs || !compte ? nomCompte(compte) : ""].filter(Boolean).join(" · ");
  return `
    <div class="op cliquable" data-edit="${op.id}">
      <i class="pastille">${iconeCategorie(op.categorie)}</i>
      <div>${nomCategorie(op.categorie)}${details ? `<small>${details}</small>` : ""}</div>
      <span class="${op.sens}">${op.sens === "revenu" ? "+" : "−"} ${centimesVersEuros(op.montant)}</span>
      ${croixSiArchive([compte], op.id, "op")}
    </div>`;
}

export function ligneVirement(v) {
  const depuis = etat.comptes.find(c => c.id === v.depuisId);
  const vers = etat.comptes.find(c => c.id === v.versId);
  // Versement venu de l'autre personne (compte « externe » de l'espace commun) : lecture seule
  const miroir = (depuis && depuis.type === "externe") || (vers && vers.type === "externe");
  return `
    <div class="op${miroir ? "" : " cliquable"}"${miroir ? "" : ` data-edit-virement="${v.id}"`}>
      <i class="pastille">${icone("echange")}</i>
      <div>${miroir ? "Versement" : "Virement"}<small>${nomCompte(depuis)} → ${nomCompte(vers)}${v.note ? " · " + echapper(v.note) : ""}</small></div>
      <span>${centimesVersEuros(v.montant)}</span>
      ${miroir ? "" : croixSiArchive([depuis, vers], v.id, "virement")}
    </div>`;
}

// Mouvements (déjà triés du plus récent au plus ancien), avec un titre par jour
export function listeParJour(entrees) {
  let jour = null;
  return entrees.map(e => {
    const titre = e.date === jour ? "" : `<div class="jour">${jourLisible(e.date)}</div>`;
    jour = e.date;
    return titre + (e.type === "op" ? ligneOperation(e.donnee) : ligneVirement(e.donnee));
  }).join("");
}

export function afficherOperations() {
  for (const portee of ["perso", "commun"]) {
    const entrees = entreesPour(portee).slice(0, 15);
    document.getElementById("liste-operations-" + portee).innerHTML =
      entrees.length > 0 ? listeParJour(entrees) : `<div class="mu">Aucun mouvement pour l'instant.</div>`;
  }
}

export function supprimerOperation(e) {
  const id = e.target.dataset.id;
  const type = e.target.dataset.type;
  if (!id) return;
  if (type === "virement") {
    supprimerAvecAnnulation("Virement supprimé", () => {
      etat.virements = etat.virements.filter(v => v.id !== id);
    });
  } else {
    supprimerAvecAnnulation("Opération supprimée", () => {
      etat.operations = etat.operations.filter(op => op.id !== id);
    });
  }
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initOperations() {
  document.getElementById("liste-operations-perso").addEventListener("click", cliquerEdition);
  document.getElementById("liste-operations-commun").addEventListener("click", cliquerEdition);
  document.getElementById("liste-operations-perso").addEventListener("click", supprimerOperation);
  document.getElementById("liste-operations-commun").addEventListener("click", supprimerOperation);
}
