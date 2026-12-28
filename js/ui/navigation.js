// Changement de vue (onglets, réglages) et animation des jauges.

export function animerJauges() {
  const barres = document.querySelectorAll(".vue:not([hidden]) .jauge-remplie[data-pct]");
  const cercles = document.querySelectorAll(".vue:not([hidden]) circle[data-trait]");
  for (const b of barres) {
    b.style.transition = "none";
    b.style.width = "0%";
  }
  for (const c of cercles) {
    c.style.transition = "none";
    c.style.strokeDasharray = "0 " + c.dataset.circ;
  }
  void document.body.offsetWidth;
  for (const b of barres) {
    b.style.transition = "";
    b.style.width = b.dataset.pct + "%";
  }
  for (const c of cercles) {
    c.style.transition = "";
    c.style.strokeDasharray = c.dataset.trait + " " + c.dataset.circ;
  }
}

const VUES = ["accueil", "perso", "commun", "epargne", "analyse", "reglages", "mouvements", "verification", "prochains"];
const SECONDAIRES = ["reglages", "mouvements", "verification", "prochains"]; // « Retour » ramène à la vue d'avant

const TITRES = { perso: "Perso", commun: "Commun", epargne: "Épargne", analyse: "Analyse",
  reglages: "Réglages", mouvements: "Mouvements", verification: "Vérification", prochains: "Prochains mois" };

// En haut de la page : le nom de l'écran, ou le mois affiché sur l'accueil (fourni par bilan.js)
let titreAccueil = "";
export function definirTitreAccueil(html) {
  titreAccueil = html;
}
export function afficherTitre(nom) {
  document.getElementById("titre-page").innerHTML = TITRES[nom] || titreAccueil;
}

// Fonctions à appeler avant de changer d'écran : (nom, detour). detour = on part vers un écran
// secondaire ou on en revient, sans avoir quitté l'écran principal.
const changements = [];
export function surChangementDeVue(fonction) {
  changements.push(fonction);
}

let vuePrecedente = "accueil";

// Une vue à pastilles (Épargne, Analyse) revient sur sa première pastille quand on la quitte
function reinitialiserPastilles(vue) {
  const boutons = vue.querySelectorAll(".pastilles button");
  if (boutons.length === 0) return;
  const premier = boutons[0].dataset.onglet;
  for (const o of vue.querySelectorAll(".onglet-accueil")) {
    o.hidden = (o.id !== "onglet-" + premier);
  }
  boutons.forEach((b, i) => b.classList.toggle("actif", i === 0));
}

// Fonctions à appeler quand on quitte les Réglages (ex. fermer un renommage en cours)
const sortiesReglages = [];
export function surSortieReglages(fonction) {
  sortiesReglages.push(fonction);
}

// Ce qui a été écrit dans les Réglages sans être enregistré est oublié quand on en sort
function viderReglages() {
  const vue = document.getElementById("vue-reglages");
  for (const f of sortiesReglages) f();
  for (const champ of vue.querySelectorAll("input")) champ.value = "";
  // Le thème est un réglage appliqué, pas une saisie en cours
  for (const menu of vue.querySelectorAll("select:not(#choix-theme)")) menu.selectedIndex = 0;
  // Ce qui dépend de ces champs se remet à jour (champ « déjà versé », catégories du budget, liste filtrée)
  document.getElementById("compte-type").dispatchEvent(new Event("change"));
  document.getElementById("budget-portee").dispatchEvent(new Event("change"));
  document.getElementById("recherche-categorie").dispatchEvent(new Event("input"));
  for (const message of vue.querySelectorAll("[id^='message-']")) message.textContent = "";
}

export function afficherVue(nom, retour = false) {
  for (const f of changements) f(nom, retour || SECONDAIRES.includes(nom));
  if (nom !== "reglages" && !document.getElementById("vue-reglages").hidden) viderReglages();
  if (!SECONDAIRES.includes(nom)) vuePrecedente = nom;
  for (const v of VUES) {
    const section = document.getElementById("vue-" + v);
    // Un détour (Réglages, Mouvements…) garde la pastille ouverte : « Retour » y ramène
    if (v !== nom && !SECONDAIRES.includes(nom)) reinitialiserPastilles(section);
    section.hidden = (v !== nom);
  }
  if (nom !== "reglages") {
    for (const d of document.querySelectorAll("#vue-reglages details")) d.open = false;
  }
  afficherTitre(nom);
  const actif = SECONDAIRES.includes(nom) && nom !== "reglages" ? vuePrecedente : nom;
  for (const b of document.querySelectorAll(".barre [data-vue]")) {
    b.classList.toggle("actif", b.dataset.vue === actif);
  }
  document.getElementById("bouton-reglages").classList.toggle("actif", nom === "reglages");
  animerJauges();
  window.scrollTo(0, 0);
}

// Ouvre les Réglages directement sur un bloc déplié (ex. « bloc-budgets »)
export function ouvrirReglages(idBloc) {
  afficherVue("reglages");
  const bloc = document.getElementById(idBloc);
  if (!bloc) return;
  bloc.open = true;
  bloc.scrollIntoView({ block: "start" });
}

export function retourner() {
  afficherVue(vuePrecedente, true);
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initNavigation() {
  for (const b of document.querySelectorAll(".barre [data-vue]")) {
    b.addEventListener("click", () => afficherVue(b.dataset.vue));
  }
  document.getElementById("bouton-reglages").addEventListener("click", () => afficherVue("reglages"));
  document.getElementById("fermer-reglages").addEventListener("click", retourner);
  document.addEventListener("click", (e) => {
    const bouton = e.target.closest("[data-reglage]");
    if (bouton) ouvrirReglages(bouton.dataset.reglage);
  });
}
