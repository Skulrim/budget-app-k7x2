// Écran des budgets : jauges, reste du mois, création et retrait.

import { etiquetteCategorie } from "../noyau/categories.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { SEUIL_ALERTE, depenseDuMois } from "../noyau/operations.js";
import { centimesVersEuros, echapper, eurosVersCentimes } from "../noyau/outils.js";
import { recurrentsAVenir } from "../noyau/previsionBudgets.js";
import { rafraichir } from "../rendu.js";
import { cliquerBudget } from "./mouvements.js";
import { supprimerAvecAnnulation } from "./notifications.js";
import { compteAffiche } from "./ongletsBanque.js";

// Une seule ligne sous la jauge : { texte, classe }. Que des montants certains, pas d'estimation.
function etatBudget(b, depense) {
  const reste = b.montant - depense;
  const aVenir = recurrentsAVenir(b);
  if (reste < 0) return { texte: "Plafond dépassé de " + centimesVersEuros(-reste), classe: "texte-alerte" };
  if (aVenir > reste) {
    return { texte: `Il reste ${centimesVersEuros(reste)}, mais ${centimesVersEuros(aVenir)} de récurrents à venir`, classe: "texte-alerte" };
  }
  if (reste === 0) return { texte: "Plafond atteint, sans le dépasser", classe: "succes" };
  return { texte: "Il reste " + centimesVersEuros(reste)
    + (aVenir > 0 ? `, dont ${centimesVersEuros(aVenir)} de récurrents à venir` : ""), classe: "variation" };
}

// Rouge seulement si on dépasse, orange si on approche
function classeJauge(b, depense) {
  if (depense > b.montant) return "alerte";
  return depense < b.montant && depense / b.montant >= SEUIL_ALERTE ? "proche" : "";
}

export function afficherBudgets() {
  for (const portee of ["perso", "commun"]) {
    const zone = document.getElementById("liste-budgets-" + portee);
    zone.innerHTML = "";
    // Un plafond vaut pour toutes les banques : l'onglet d'une banque précise seulement sa part
    const compteVu = compteAffiche(portee);
    const banque = compteVu ? echapper(etat.comptes.find(c => c.id === compteVu).nom) : "";
    if (portee === "perso") document.getElementById("titre-budgets-perso").textContent = compteVu ? "Budgets du mois, toutes banques" : "Budgets du mois";
    for (const b of etat.budgets.filter(b => b.portee === portee)) {
      const depense = depenseDuMois(b.portee, b.categorie);
      const ratio = depense / b.montant;
      const pct = Math.min(100, Math.round(ratio * 100));
      const ligne = etatBudget(b, depense);
      const part = compteVu ? depenseDuMois(b.portee, b.categorie, undefined, compteVu) : 0;
      zone.innerHTML += `
                <div class="budget cliquable" data-detail="${b.portee}:${echapper(b.categorie)}">
          <div class="budget-ligne">
            ${etiquetteCategorie(b.categorie)}
            <span>${centimesVersEuros(depense)} <span class="mu-droite">sur ${centimesVersEuros(b.montant)}</span>
              <button class="supprimer" data-portee="${b.portee}" data-cat="${echapper(b.categorie)}"
                aria-label="Retirer ce budget">${icone("croix")}</button></span>
          </div>
          <div class="jauge">
            <div class="jauge-remplie ${classeJauge(b, depense)}" data-pct="${pct}" style="width:${pct}%"></div>
          </div>
          <small class="${ligne.classe}">${ligne.texte}</small>
          ${part > 0 ? `<small class="variation">Dépensé sur ${banque} : ${centimesVersEuros(part)}</small>` : ""}
        </div>`;
    }
    if (zone.innerHTML === "") {
      zone.innerHTML = `<div class="mu">Aucun budget. Un budget fixe un plafond par mois pour une catégorie.</div>`;
    }
    zone.innerHTML += `<button type="button" class="lien-action" data-creer="budget:${portee}">Ajouter un budget</button>`;
    }
  }

// Accueil sur ordinateur : les budgets les plus entamés, perso et commun mêlés
export function afficherBudgetsAccueil() {
  const lignes = etat.budgets
    .map(b => ({ b, depense: depenseDuMois(b.portee, b.categorie) }))
    .sort((x, y) => y.depense / y.b.montant - x.depense / x.b.montant)
    .slice(0, 4);
  document.getElementById("liste-budgets-accueil").innerHTML = lignes.map(({ b, depense }) => {
    const pct = Math.min(100, Math.round(depense / b.montant * 100));
    const reste = b.montant - depense;
    return `
      <div class="budget cliquable" data-detail="${b.portee}:${echapper(b.categorie)}">
        <div class="budget-ligne">
          <span class="avec-icone">${etiquetteCategorie(b.categorie)}${b.portee === "commun" ? `<span class="mu-droite">commun</span>` : ""}</span>
          <span class="${reste < 0 ? "texte-alerte" : ""}">${reste < 0 ? "dépassé de " : "reste "}${centimesVersEuros(Math.abs(reste))}</span>
        </div>
        <div class="jauge"><div class="jauge-remplie ${classeJauge(b, depense)}" data-pct="${pct}" style="width:${pct}%"></div></div>
      </div>`;
  }).join("") || `<div class="mu">Aucun budget. Un budget fixe un plafond par mois pour une catégorie.</div>`;
}

// Crée ou met à jour un budget. Renvoie { ok, message } : sert aux Réglages et à la fenêtre « Nouveau budget ».
export function ajouterBudget(portee, categorieId, texteMontant) {
  const montant = eurosVersCentimes(texteMontant);
  if (!categorieId) return { ok: false, message: "Aucune catégorie : ajoutes-en une d'abord" };
  if (isNaN(montant) || montant <= 0) return { ok: false, message: "Montant invalide" };
  const existant = etat.budgets.find(b => b.portee === portee && b.categorie === categorieId);
  if (existant) existant.montant = montant;
  else etat.budgets.push({ portee: portee, categorie: categorieId, montant: montant });
  sauvegarder();
  rafraichir();
  return { ok: true, message: existant ? "Budget mis à jour" : "Budget ajouté" };
}

function enregistrerBudget() {
  const r = ajouterBudget(
    document.getElementById("budget-portee").value,
    document.getElementById("budget-categorie").value,
    document.getElementById("budget-montant").value);
  document.getElementById("message-budget").textContent = r.message;
  if (r.ok) document.getElementById("budget-montant").value = "";
}

function retirerBudget(e) {
  const portee = e.target.dataset.portee;
  const cat = e.target.dataset.cat;
  if (!portee || !cat) return;
  supprimerAvecAnnulation("Budget retiré", () => {
    etat.budgets = etat.budgets.filter(b => !(b.portee === portee && b.categorie === cat));
  });
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initBudgets() {
  document.getElementById("bouton-budget").addEventListener("click", enregistrerBudget);
  document.getElementById("liste-budgets-perso").addEventListener("click", retirerBudget);
  document.getElementById("liste-budgets-commun").addEventListener("click", retirerBudget);
  document.getElementById("liste-budgets-perso").addEventListener("click", cliquerBudget);
  document.getElementById("liste-budgets-commun").addEventListener("click", cliquerBudget);
  document.getElementById("liste-budgets-accueil").addEventListener("click", cliquerBudget);
}
