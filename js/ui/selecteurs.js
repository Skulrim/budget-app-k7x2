// Remplit les menus déroulants (comptes, catégories, plans…).

import { categoriesPour } from "../noyau/categories.js";
import { comptesActifs, estPlacement } from "../noyau/comptes.js";
import { etat } from "../noyau/etat.js";
import { echapper } from "../noyau/outils.js";

const OPTION_NOUVELLE = `<option value="">Créer une catégorie…</option>`;

// Refait une liste en gardant le choix en cours : la synchro peut arriver au milieu d'une saisie.
// Choix disparu (compte archivé, autre sens…) : on prend le premier.
function remplir(id, options) {
  const choix = document.getElementById(id);
  const memoire = choix.value;
  choix.innerHTML = options;
  if (memoire) choix.value = memoire;
  if (choix.selectedIndex === -1 && choix.options.length > 0) choix.selectedIndex = 0;
}

const enOptions = liste => liste.map(x => `<option value="${echapper(x.id)}">${echapper(x.nom)}</option>`).join("");

export function remplirChoixComptes() {
  const tous = comptesActifs();
  const sansPlacements = tous.filter(c => !estPlacement(c));
  for (const id of ["virement-depuis", "virement-vers", "rec-depuis", "rec-vers"]) remplir(id, enOptions(tous));
  // Un placement ne reçoit ni opération ni ajustement : il a sa propre valorisation
  for (const id of ["choix-compte", "rec-compte", "ajust-compte"]) remplir(id, enOptions(sansPlacements));
  remplir("plan-compte", enOptions(tous.filter(c => c.type !== "courant")));
  remplirChoixCategoriesRec();
}

function remplirCategories(idListe, idCompte, idSens) {
  const compteId = document.getElementById(idCompte).value;
  const sens = document.getElementById(idSens).value;
  remplir(idListe, compteId ? enOptions(categoriesPour(compteId, sens)) + OPTION_NOUVELLE : "");
}

export function remplirChoixCategories() {
  remplirCategories("choix-categorie", "choix-compte", "choix-sens");
}

export function remplirChoixCategoriesRec() {
  remplirCategories("rec-categorie", "rec-compte", "rec-sens");
}

export function remplirChoixBudget() {
  const portee = document.getElementById("budget-portee").value;
  remplir("budget-categorie", enOptions(etat.categories.filter(c =>
    c.sens === "depense" && (c.portee === portee || c.portee === "tous"))) + OPTION_NOUVELLE);
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initSelecteurs() {
  document.getElementById("choix-compte").addEventListener("change", remplirChoixCategories);
  document.getElementById("choix-sens").addEventListener("change", remplirChoixCategories);
  document.getElementById("budget-portee").addEventListener("change", remplirChoixBudget);
  document.getElementById("rec-compte").addEventListener("change", remplirChoixCategoriesRec);
  document.getElementById("rec-sens").addEventListener("change", remplirChoixCategoriesRec);
}
