// Écran « Historique » d'un livret ou d'un placement, ouvert en touchant le compte dans Épargne.

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { calculerSolde, estPlacement, netVerse } from "../noyau/comptes.js";
import { dateDuMoment, dateLisible, jourLisible } from "../noyau/dates.js";
import { etat } from "../noyau/etat.js";
import { historiqueCompte } from "../noyau/historique.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, htmlMontant, montantSigne, texteGain } from "../noyau/outils.js";
import { afficherVue, retourner } from "./navigation.js";
import { banque, croix, details, supprimerOperation } from "./operations.js";
import { cliquerEdition } from "./saisie.js";

let compteVu = null; // identifiant du compte affiché

const $ = id => document.getElementById(id);
const trouver = id => etat.comptes.find(c => c.id === id);

// Ce qui change d'un type de ligne à l'autre : icône, titre, précision, et ce qu'ouvre un toucher
function contenu({ type, donnee, montant }) {
  if (type === "op") {
    return { dessin: iconeCategorie(donnee.categorie), titre: nomCategorie(donnee.categorie),
      detail: details("", donnee.note), edition: `data-edit="${donnee.id}"` };
  }
  if (type === "virement") {
    const entre = montant > 0;
    const autre = trouver(entre ? donnee.depuisId : donnee.versId);
    // Versement de l'autre personne (compte « externe ») : lecture seule
    const externe = Boolean(autre) && autre.type === "externe";
    return { dessin: icone("echange"), titre: entre ? "Versement" : "Retrait",
      detail: details(`${entre ? "depuis" : "vers"} ${banque(autre)}`, donnee.note),
      edition: externe ? "" : `data-edit-virement="${donnee.id}"`, fige: externe };
  }
  if (type === "valorisation") return { dessin: icone("courbe"), titre: "Valeur mise à jour", detail: "", edition: "" };
  return { dessin: icone("crayon"), titre: "Ajustement du solde", detail: "", edition: "" };
}

function ligne(l, nomSolde) {
  const { dessin, titre, detail, edition, fige } = contenu(l);
  return `
    <div class="op${edition ? " cliquable" : ""}" ${edition}>
      <i class="pastille">${dessin}</i>
      <div>${titre}${detail}</div>
      <span><b class="${l.montant > 0 ? "revenu" : "sortie"}">${montantSigne(l.montant)}</b><small>${nomSolde} ${centimesVersEuros(l.solde)}</small></span>
      ${fige ? "" : croix(l.donnee.id, l.type)}
    </div>`;
}

export function afficherHistorique() {
  if ($("vue-historique").hidden) return;
  const compte = trouver(compteVu);
  if (!compte) { // supprimé ou pas encore reçu
    $("titre-historique").textContent = "Compte introuvable";
    $("historique-solde").innerHTML = $("liste-historique").innerHTML = "";
    return;
  }
  const placement = estPlacement(compte);
  const solde = calculerSolde(compte.id);
  $("titre-historique").textContent = compte.nom;
  $("historique-solde").innerHTML = `
    <div class="total-page">
      <div class="petit">${placement ? "Valeur actuelle" : "Solde actuel"}</div>
      <div class="gros">${htmlMontant(solde)}</div>
      ${placement ? `<div class="petit">${texteGain(solde, netVerse(compte))}</div>` : ""}
    </div>
    ${placement
      ? `<button type="button" class="lien-action" data-creer="valo:${compte.id}">Mettre à jour la valeur</button>`
      : `<button type="button" class="lien-action" data-reglage="bloc-ajustement">Corriger le solde</button>`}`;

  let jour = null;
  const lignes = historiqueCompte(compte).map(l => {
    const titre = l.date === jour ? "" : `<div class="jour">${jourLisible(l.date)}</div>`;
    jour = l.date;
    return titre + ligne(l, placement ? "Valeur" : "Solde");
  }).join("");
  const creation = compte.creeLe > 1e12 ? `<small>noté le ${dateLisible(dateDuMoment(compte.creeLe))}</small>` : "";
  $("liste-historique").innerHTML = lignes + `
    <div class="jour">Au départ</div>
    <div class="op">
      <i class="pastille">${icone("livret")}</i>
      <div>${placement ? "Valeur de départ" : "Solde de départ"}${creation}</div>
      <span>${centimesVersEuros(compte.soldeDepart)}</span>
    </div>`;
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initHistorique() {
  for (const id of ["liste-livrets", "liste-placements"]) {
    $(id).addEventListener("click", (e) => {
      const carte = e.target.closest("[data-historique]");
      if (!carte) return;
      compteVu = carte.dataset.historique;
      afficherVue("historique");
      afficherHistorique();
    });
  }
  $("liste-historique").addEventListener("click", cliquerEdition);
  $("liste-historique").addEventListener("click", supprimerOperation);
  // « Corriger le solde » ouvre les Réglages : le bon compte y est déjà choisi
  $("historique-solde").addEventListener("click", (e) => {
    if (e.target.closest("[data-reglage]")) $("ajust-compte").value = compteVu;
  });
  $("fermer-historique").addEventListener("click", retourner);
}
