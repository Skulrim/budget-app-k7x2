// Puces tactiles (sens, catégorie, date) posées sur les listes d'origine, qui restent la source de vérité.

import { iconeCategorie } from "../noyau/categories.js";
import { aujourdhui } from "../noyau/dates.js";
import { echapper } from "../noyau/outils.js";
import { edition } from "./saisie.js";

const CLE_COMPTE = "budget-dernier-compte";
let autre = false; // « Autre » choisi à la main : le champ date reste visible

const el = (id) => document.getElementById(id);

function hier() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString("sv-SE");
}

function dessinerSens() {
  const sel = el("choix-sens");
  el("puces-sens").innerHTML = [...sel.options].map(o =>
    `<button type="button" class="${o.value === sel.value ? "actif" : ""}" data-sens="${o.value}">${echapper(o.textContent)}</button>`).join("");
}

function dessinerCategories() {
  const sel = el("choix-categorie");
  el("puces-categorie").innerHTML = [...sel.options].map(o => {
    if (o.value === "") {
      return `<button type="button" class="puce nouvelle" data-cat="">➕<span>Nouvelle</span></button>`;
    }
    return `<button type="button" class="puce${o.value === sel.value ? " actif" : ""}" data-cat="${echapper(o.value)}">${iconeCategorie(o.value)}<span>${echapper(o.textContent)}</span></button>`;
  }).join("");
}

function dessinerDate() {
  const champ = el("date-operation");
  const v = champ.value;
  const mode = autre ? "autre" : v === aujourdhui() ? "auj" : v === hier() ? "hier" : "autre";
  champ.hidden = (mode !== "autre");
  el("puces-date").innerHTML = [["auj", "Aujourd'hui"], ["hier", "Hier"], ["autre", "📅 Autre"]]
    .map(([k, t]) => `<button type="button" class="${k === mode ? "actif" : ""}" data-date="${k}">${t}</button>`).join("");
}

function toutDessiner() {
  dessinerSens();
  dessinerCategories();
  dessinerDate();
}

// Nouvelle opération : on propose le dernier compte utilisé (pas en modification ni en validation d'un récurrent)
function appliquerDernierCompte() {
  if (edition.operation || edition.recurrence || edition.virement) return;
  if (el("formulaire-operation").hidden) return;
  let id = null;
  try { id = localStorage.getItem(CLE_COMPTE); } catch (e) {}
  const sel = el("choix-compte");
  if (!id || sel.value === id) return;
  sel.value = id;
  if (sel.value !== id) return; // compte archivé ou disparu
  sel.dispatchEvent(new Event("change")); // recharge les catégories de ce compte
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initPuces() {
  el("puces-sens").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sens]");
    if (!b) return;
    const sel = el("choix-sens");
    sel.value = b.dataset.sens;
    sel.dispatchEvent(new Event("change"));
    dessinerSens();
  });
  el("puces-categorie").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    const sel = el("choix-categorie");
    sel.value = b.dataset.cat; // "" = « Nouvelle » : nouvelleCategorie.js ouvre sa fenêtre
    sel.dispatchEvent(new Event("change"));
    dessinerCategories();
  });
  el("puces-date").addEventListener("click", (e) => {
    const b = e.target.closest("[data-date]");
    if (!b) return;
    const champ = el("date-operation");
    if (b.dataset.date === "auj") { champ.value = aujourdhui(); autre = false; }
    else if (b.dataset.date === "hier") { champ.value = hier(); autre = false; }
    else autre = true;
    dessinerDate();
  });
  el("date-operation").addEventListener("change", dessinerDate);
  el("choix-compte").addEventListener("change", () => {
    const v = el("choix-compte").value;
    if (!v) return;
    try { localStorage.setItem(CLE_COMPTE, v); } catch (e) {}
  });

  // À l'ouverture de la fenêtre : tout est prêt (les autres fichiers ont déjà rempli les listes)
  new MutationObserver(() => {
    if (el("panneau-saisie").hidden) return;
    autre = false;
    appliquerDernierCompte();
    toutDessiner();
  }).observe(el("panneau-saisie"), { attributes: true, attributeFilter: ["hidden"] });
  // Liste de catégories remplie ou changée (compte, sens, nouvelle catégorie)
  new MutationObserver(dessinerCategories).observe(el("choix-categorie"), { childList: true });
  // Fenêtre « Nouvelle catégorie » fermée : la liste a pu changer de valeur sans prévenir
  new MutationObserver(toutDessiner).observe(el("panneau-categorie"), { attributes: true, attributeFilter: ["hidden"] });
}