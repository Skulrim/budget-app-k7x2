// Choix de l'icône d'une catégorie : un emoji tapé au clavier, ou un dessin de la grille.
// La valeur choisie est gardée sur le bloc (data-valeur).

import { ICONES_CATEGORIE, enDessin, estDessin, icone, nomIcone } from "../noyau/icones.js";
import { echapper } from "../noyau/outils.js";

function contenu(valeur) {
  const dessin = valeur && estDessin(valeur) ? nomIcone(valeur) : null;
  const boutons = ICONES_CATEGORIE.map(i =>
    `<button type="button" class="${i.nom === dessin ? "actif" : ""}" data-icone="${enDessin(i.emoji)}" aria-label="${i.titre}" aria-pressed="${i.nom === dessin}">${icone(i.nom)}</button>`).join("");
  return `
    <input type="text" class="champ-emoji" maxlength="24" autocomplete="off" aria-label="Ton emoji"
      placeholder="Tape l'emoji de ton choix" value="${dessin ? "" : echapper(valeur)}">
    <span class="mu">ou prends un dessin</span>
    <div class="grille-icones">${boutons}</div>`;
}

// Garde le premier emoji tapé (certains sont faits de plusieurs caractères collés)
function premierEmoji(texte) {
  const t = texte.trim();
  if (t === "") return "";
  const premier = typeof Intl !== "undefined" && Intl.Segmenter
    ? [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(t)][0].segment
    : t;
  return premier.length <= 12 ? premier : "";
}

export function htmlGrille(id, valeur) {
  return `<div class="choix-icone" id="${id}" data-valeur="${echapper(valeur)}">${contenu(valeur)}</div>`;
}

export function poserIcone(id, valeur) {
  const bloc = document.getElementById(id);
  bloc.dataset.valeur = valeur;
  bloc.innerHTML = contenu(valeur);
}

export function lireIcone(id) {
  return document.getElementById(id).dataset.valeur;
}

function marquer(bloc, bouton) {
  for (const x of bloc.querySelectorAll("[data-icone]")) {
    x.classList.toggle("actif", x === bouton);
    x.setAttribute("aria-pressed", String(x === bouton));
  }
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initChoixIcone() {
  for (const id of ["categorie-icone", "nc-icone"]) poserIcone(id, "");
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-icone]");
    if (!b) return;
    const bloc = b.closest(".choix-icone");
    bloc.dataset.valeur = b.dataset.icone;
    bloc.querySelector(".champ-emoji").value = "";
    marquer(bloc, b);
  });
  document.addEventListener("input", (e) => {
    if (!e.target.classList.contains("champ-emoji")) return;
    const bloc = e.target.closest(".choix-icone");
    bloc.dataset.valeur = premierEmoji(e.target.value);
    marquer(bloc, null);
  });
}
