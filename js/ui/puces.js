// Puces tactiles (sens, catégorie, compte, date) posées sur les listes d'origine, qui restent la source de vérité.
// Servent à la fenêtre « + » (opération et virement) et à la fenêtre des récurrents.

import { iconeCategorie } from "../noyau/categories.js";
import { iconeType } from "../noyau/comptes.js";
import { aujourdhui } from "../noyau/dates.js";
import { etat } from "../noyau/etat.js";
import { icone as dessinIcone } from "../noyau/icones.js";
import { echapper } from "../noyau/outils.js";
import { compteAffiche } from "./ongletsBanque.js";
import { edition } from "./saisie.js";

const CLE_COMPTE = "budget-dernier-compte";
// « Autre » choisi à la main : le champ date reste visible (un état par champ date)
const autre = { "date-operation": false, "date-virement": false };

const el = (id) => document.getElementById(id);

function hier() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString("sv-SE");
}

// ===== Dessins génériques =====

function dessinerSens() {
  const sel = el("choix-sens");
  el("puces-sens").innerHTML = [...sel.options].map(o =>
    `<button type="button" class="${o.value === sel.value ? "actif" : ""}" data-sens="${o.value}">${echapper(o.textContent)}</button>`).join("");
}

function dessinerCategories(idListe, idPuces) {
  const sel = el(idListe);
  el(idPuces).innerHTML = [...sel.options].map(o => {
    if (o.value === "") {
      return `<button type="button" class="puce nouvelle" data-cat="">${dessinIcone("plus")}<span>Nouvelle</span></button>`;
    }
    return `<button type="button" class="puce${o.value === sel.value ? " actif" : ""}" data-cat="${echapper(o.value)}">${iconeCategorie(o.value)}<span>${echapper(o.textContent)}</span></button>`;
  }).join("");
}

// Comptes en puces ; « exclu » = le compte de départ, grisé dans « Vers »
function dessinerComptes(idListe, idPuces, exclu) {
  const sel = el(idListe);
  el(idPuces).innerHTML = [...sel.options].map(o => {
    const compte = etat.comptes.find(c => c.id === o.value);
    const icone = compte ? iconeType(compte.type) : dessinIcone("euro");
    const actif = o.value === sel.value && o.value !== exclu;
    return `<button type="button" class="puce${actif ? " actif" : ""}" data-compte="${o.value}"${o.value === exclu ? " disabled" : ""}>${icone}<span>${echapper(o.textContent)}</span></button>`;
  }).join("");
}

// Départ et arrivée d'un virement : jamais le même compte
function dessinerPaire(idDepuis, idVers, pucesDepuis, pucesVers) {
  const depuis = el(idDepuis);
  const vers = el(idVers);
  if (depuis.value && depuis.value === vers.value) {
    const autreCompte = [...vers.options].find(o => o.value !== depuis.value);
    if (autreCompte) vers.value = autreCompte.value;
  }
  dessinerComptes(idDepuis, pucesDepuis, null);
  dessinerComptes(idVers, pucesVers, depuis.value);
}

function dessinerDate(idChamp, idPuces) {
  const champ = el(idChamp);
  const v = champ.value;
  const mode = autre[idChamp] ? "autre" : v === aujourdhui() ? "auj" : v === hier() ? "hier" : "autre";
  champ.hidden = (mode !== "autre");
  el(idPuces).innerHTML = [["auj", "Aujourd'hui"], ["hier", "Hier"], ["autre", "Autre date"]]
    .map(([k, t]) => `<button type="button" class="${k === mode ? "actif" : ""}" data-date="${k}">${t}</button>`).join("");
}

// ===== Fenêtre « + » =====

const paireVirement = () => dessinerPaire("virement-depuis", "virement-vers", "puces-depuis", "puces-vers");

function toutDessiner() {
  dessinerSens();
  dessinerCategories("choix-categorie", "puces-categorie");
  dessinerDate("date-operation", "puces-date");
  dessinerDate("date-virement", "puces-date-virement");
  paireVirement();
}

// Nouvelle opération : on propose le compte de l'onglet ouvert, sinon le dernier utilisé (pas en modification ni en validation d'un récurrent)
function appliquerDernierCompte() {
  if (edition.operation || edition.recurrence || edition.virement || edition.compteImpose) return;
  if (el("formulaire-operation").hidden) return;
  let id = null;
  try { id = localStorage.getItem(CLE_COMPTE); } catch (e) {}
  if (!el("vue-perso").hidden && compteAffiche()) id = compteAffiche();
  const sel = el("choix-compte");
  if (!id || sel.value === id) return;
  sel.value = id;
  if (sel.value !== id) return; // compte archivé ou disparu
  sel.dispatchEvent(new Event("change")); // recharge les catégories de ce compte
}

// ===== Fenêtre des récurrents =====

function dessinerTypeRecurrence() {
  const type = el("rec-type").value === "virement" ? "virement" : el("rec-sens").value;
  el("puces-rec-type").innerHTML = [["depense", "Dépense"], ["revenu", "Revenu"], ["virement", "Virement"]]
    .map(([k, t]) => `<button type="button" class="${k === type ? "actif" : ""}" data-rtype="${k}">${t}</button>`).join("");
}

const paireRecurrence = () => dessinerPaire("rec-depuis", "rec-vers", "puces-rec-depuis", "puces-rec-vers");

export function dessinerRecurrence() {
  dessinerTypeRecurrence();
  dessinerCategories("rec-categorie", "puces-rec-categorie");
  paireRecurrence();
}

// ===== Écouteurs =====

// Un clic sur une puce de compte change la liste cachée, puis on redessine
function brancherComptes(idPuces, idListe, redessiner) {
  el(idPuces).addEventListener("click", (e) => {
    const b = e.target.closest("[data-compte]");
    if (!b || b.disabled) return;
    el(idListe).value = b.dataset.compte;
    redessiner();
  });
}

function brancherCategories(idPuces, idListe) {
  el(idPuces).addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    const sel = el(idListe);
    sel.value = b.dataset.cat; // "" = « Nouvelle » : nouvelleCategorie.js ouvre sa fenêtre
    sel.dispatchEvent(new Event("change"));
    dessinerCategories(idListe, idPuces);
  });
  // Liste remplie ou changée (compte, sens, nouvelle catégorie)
  new MutationObserver(() => dessinerCategories(idListe, idPuces)).observe(el(idListe), { childList: true });
}

function brancherDate(idPuces, idChamp) {
  el(idPuces).addEventListener("click", (e) => {
    const b = e.target.closest("[data-date]");
    if (!b) return;
    const champ = el(idChamp);
    if (b.dataset.date === "auj") { champ.value = aujourdhui(); autre[idChamp] = false; }
    else if (b.dataset.date === "hier") { champ.value = hier(); autre[idChamp] = false; }
    else autre[idChamp] = true;
    dessinerDate(idChamp, idPuces);
  });
  el(idChamp).addEventListener("change", () => dessinerDate(idChamp, idPuces));
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initPuces() {
  // --- Fenêtre « + »
  el("puces-sens").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sens]");
    if (!b) return;
    const sel = el("choix-sens");
    sel.value = b.dataset.sens;
    sel.dispatchEvent(new Event("change"));
    dessinerSens();
  });
  brancherCategories("puces-categorie", "choix-categorie");
  brancherDate("puces-date", "date-operation");
  brancherDate("puces-date-virement", "date-virement");
  brancherComptes("puces-depuis", "virement-depuis", paireVirement);
  brancherComptes("puces-vers", "virement-vers", paireVirement);
  el("choix-compte").addEventListener("change", () => {
    const v = el("choix-compte").value;
    if (!v) return;
    try { localStorage.setItem(CLE_COMPTE, v); } catch (e) {}
  });
  // Comptes renommés, ajoutés ou archivés : les listes sont refaites
  for (const id of ["virement-depuis", "virement-vers"]) {
    new MutationObserver(paireVirement).observe(el(id), { childList: true });
  }
  // À l'ouverture de la fenêtre : tout est prêt (les autres fichiers ont déjà rempli les listes)
  new MutationObserver(() => {
    if (el("panneau-saisie").hidden) return;
    autre["date-operation"] = false;
    autre["date-virement"] = false;
    appliquerDernierCompte();
    toutDessiner();
    // Grille longue : la catégorie déjà choisie doit être visible
    const puces = el("puces-categorie");
    const actif = puces.querySelector(".actif");
    puces.scrollTop = 0;
    if (actif) puces.scrollTop = actif.getBoundingClientRect().bottom - puces.getBoundingClientRect().bottom;
  }).observe(el("panneau-saisie"), { attributes: true, attributeFilter: ["hidden"] });
  // Passage Opération ↔ Virement : le formulaire virement devient visible
  new MutationObserver(() => {
    if (!el("formulaire-virement").hidden) toutDessiner();
  }).observe(el("formulaire-virement"), { attributes: true, attributeFilter: ["hidden"] });

  // --- Fenêtre des récurrents
  el("puces-rec-type").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rtype]");
    if (!b) return;
    const virement = b.dataset.rtype === "virement";
    el("rec-type").value = virement ? "virement" : "operation";
    if (!virement) {
      el("rec-sens").value = b.dataset.rtype;
      el("rec-sens").dispatchEvent(new Event("change")); // recharge les catégories
    }
    el("rec-type").dispatchEvent(new Event("change")); // affiche les bons champs
    dessinerRecurrence();
  });
  brancherCategories("puces-rec-categorie", "rec-categorie");
  brancherComptes("puces-rec-depuis", "rec-depuis", paireRecurrence);
  brancherComptes("puces-rec-vers", "rec-vers", paireRecurrence);
  for (const id of ["rec-depuis", "rec-vers"]) {
    new MutationObserver(paireRecurrence).observe(el(id), { childList: true });
  }
  new MutationObserver(() => {
    if (!el("panneau-recurrence").hidden) dessinerRecurrence();
  }).observe(el("panneau-recurrence"), { attributes: true, attributeFilter: ["hidden"] });

  // Fenêtre « Nouvelle catégorie » fermée : les listes ont pu changer de valeur sans prévenir
  new MutationObserver(() => {
    toutDessiner();
    dessinerRecurrence();
  }).observe(el("panneau-categorie"), { attributes: true, attributeFilter: ["hidden"] });
}
