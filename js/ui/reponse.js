// Carte affichée quelques secondes en haut de l'écran après une saisie : la jauge du budget avance.

import { iconeCategorie } from "../noyau/categories.js";
import { icone } from "../noyau/icones.js";
import { echapper } from "../noyau/outils.js";
import { reponseOperation, reponseVirement } from "../noyau/reponse.js";
import { cacherEnDouceur, montrer } from "./animations.js";

const DUREE = 4500;
let minuterie = null;

function afficherReponse(r, enPlus) {
  const carte = document.getElementById("reponse-saisie");
  const classe = r.alerte ? " alerte" : "";
  carte.innerHTML = `
    <i class="pastille">${r.categorie ? iconeCategorie(r.categorie) : icone("echange")}</i>
    <div>
      <b>${r.titre}</b>
      ${r.jauge ? `<div class="jauge"><div class="jauge-remplie${classe}" style="width:${r.jauge.avant}%"></div></div>` : ""}
      ${r.texte ? `<span class="${r.alerte ? "texte-alerte" : ""}">${r.texte}</span>` : ""}
      ${enPlus ? `<small>${echapper(enPlus)}</small>` : ""}
    </div>`;
  montrer(carte);
  if (r.jauge) {
    // La jauge part de l'ancienne valeur, puis avance une fois la carte affichée
    const barre = carte.querySelector(".jauge-remplie");
    setTimeout(() => { barre.style.width = r.jauge.apres + "%"; }, 350);
  }
  clearTimeout(minuterie);
  minuterie = setTimeout(fermer, DUREE);
}

function fermer() {
  clearTimeout(minuterie);
  cacherEnDouceur(document.getElementById("reponse-saisie"));
}

export function repondreOperation(op, enPlus = "") {
  afficherReponse(reponseOperation(op), enPlus);
}

export function repondreVirement(v) {
  afficherReponse(reponseVirement(v), "");
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initReponse() {
  document.getElementById("reponse-saisie").addEventListener("click", fermer);
}
