// Export et import de la sauvegarde JSON.

import { aujourdhui } from "../noyau/dates.js";
import { espaceDe, idsCommun } from "../noyau/espaces.js";
import { CLE_ETAT, LISTES_SUIVIES, etat, horloge, migrerCreeLe, sauvegarder } from "../noyau/etat.js";
import { echapper } from "../noyau/outils.js";
import { nomCategorie } from "../noyau/categories.js";
import { enregistrementValide, etatValide } from "../noyau/validation.js";
import { rafraichir } from "../rendu.js";
import { montrerNotif } from "./notifications.js";
import { afficherRappels } from "./rappels.js";
import { remplirChoixCategories, remplirChoixComptes } from "./selecteurs.js";

// La date du dernier export n'est enregistrée qu'une fois l'export réussi
function exportReussi(date) {
  etat.reglages.dernierExport = date;
  sauvegarder();
  afficherRappels();
}

function telecharger(blob, nom) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  // Révoquer tout de suite peut annuler le téléchargement (Safari) : on attend
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Sur téléphone (surtout iPhone en appli installée, où le téléchargement d'un fichier
// généré est peu fiable), on passe par le menu de partage : « Enregistrer dans Fichiers »…
// Ailleurs, téléchargement classique.
// Doit être appelée directement depuis un clic : le partage l'exige.
export function exporterSauvegarde() {
  const date = aujourdhui();
  const nom = "budget-sauvegarde-" + date + ".json";
  // La sauvegarde contient déjà la date de cet export
  const copie = { ...etat, reglages: { ...etat.reglages, dernierExport: date } };
  const contenu = JSON.stringify(
    { version: 1, exporteLe: new Date().toISOString(), etat: copie }, null, 2);
  const blob = new Blob([contenu], { type: "application/json" });

  const fichier = typeof File === "function" ? new File([blob], nom, { type: "application/json" }) : null;
  const tactile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  if (tactile && fichier && navigator.canShare && navigator.canShare({ files: [fichier] })) {
    navigator.share({ files: [fichier], title: nom })
      .then(() => {
        exportReussi(date);
        montrerNotif("Sauvegarde exportée");
      })
      .catch((e) => {
        if (e && e.name === "AbortError") return; // partage annulé : rien n'est enregistré
        telecharger(blob, nom);
        exportReussi(date);
      });
    return;
  }
  telecharger(blob, nom);
  exportReussi(date);
}

// ===== Export CSV : tous les mouvements, lisibles dans Excel (séparateur ; et virgule décimale) =====

function celluleCsv(valeur) {
  const texte = String(valeur ?? "");
  // Guillemets si besoin ; une cellule qui commence par = + - @ serait lue comme une formule
  const sur = /^[=+\-@]/.test(texte) && isNaN(Number(texte.replace(",", "."))) ? "'" + texte : texte;
  return /[";\n\r]/.test(sur) ? '"' + sur.replace(/"/g, '""') + '"' : sur;
}

function montantCsv(centimes) {
  return (centimes / 100).toFixed(2).replace(".", ",");
}

export function mouvementsCsv() {
  const nom = id => (etat.comptes.find(c => c.id === id) || {}).nom || "?";
  const lignes = [];
  for (const o of etat.operations) {
    lignes.push([o.date, o.sens === "revenu" ? "Revenu" : "Dépense", nom(o.compteId), "", nomCategorie(o.categorie),
      montantCsv(o.sens === "revenu" ? o.montant : -o.montant), o.note || ""]);
  }
  for (const v of etat.virements) {
    lignes.push([v.date, "Virement", nom(v.depuisId), nom(v.versId), "", montantCsv(v.montant), v.note || ""]);
  }
  for (const a of etat.ajustements || []) {
    lignes.push([a.date, "Ajustement de solde", nom(a.compteId), "", "", montantCsv(a.montant), a.note || ""]);
  }
  lignes.sort((x, y) => y[0].localeCompare(x[0]));
  const entete = ["Date", "Type", "Compte", "Vers le compte", "Catégorie", "Montant (€)", "Note"];
  // BOM : Excel reconnaît alors les accents (UTF-8)
  return "\uFEFF" + [entete, ...lignes].map(l => l.map(celluleCsv).join(";")).join("\r\n") + "\r\n";
}

function exporterCsv() {
  const nom = "budget-mouvements-" + aujourdhui() + ".csv";
  const blob = new Blob([mouvementsCsv()], { type: "text/csv;charset=utf-8" });
  const fichier = typeof File === "function" ? new File([blob], nom, { type: "text/csv" }) : null;
  const tactile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  if (tactile && fichier && navigator.canShare && navigator.canShare({ files: [fichier] })) {
    navigator.share({ files: [fichier], title: nom }).catch((e) => {
      if (!e || e.name !== "AbortError") telecharger(blob, nom);
    });
    return;
  }
  telecharger(blob, nom);
}

// Construit le nouvel état à partir de la sauvegarde.
// Tout ce qui en vient reçoit la date d'aujourd'hui : elle fait foi face au cloud.
// Sans avecCommun, le commun actuel (déjà synchronisé) est conservé tel quel.
function etatRestaure(sauv, avecCommun) {
  const maintenant = horloge();
  const resultat = { ...sauv, suppressions: etat.suppressions || [] };
  const communsSauv = idsCommun(sauv.comptes);
  const communsLocal = idsCommun(etat.comptes);
  let invalides = 0;
  for (const liste of LISTES_SUIVIES) {
    if (!Array.isArray(sauv[liste])) continue; // ancienne sauvegarde sans cette liste : on garde l'actuelle
    const venantDeSauv = sauv[liste]
      // Même contrôle que pour les données du cloud : un élément mal formé est écarté (et compté)
      .filter(x => {
        const ok = enregistrementValide(liste, x);
        if (!ok) invalides++;
        return ok;
      })
      .filter(x => avecCommun || espaceDe(liste, x, communsSauv) !== "commun")
      .map(x => ({ ...x, modifieLe: maintenant }));
    const gardes = avecCommun ? [] : (etat[liste] || [])
      .filter(x => espaceDe(liste, x, communsLocal) === "commun");
    resultat[liste] = [...venantDeSauv, ...gardes];
  }
  // Virements perso → commun : on ne les garde que si les deux comptes existent encore
  const idsComptes = new Set(resultat.comptes.map(c => c.id));
  let ignores = 0;
  for (const liste of ["virements", "recurrentes"]) {
    resultat[liste] = resultat[liste].filter(x => {
      const ok = ["depuisId", "versId"].every(k => x[k] === undefined || idsComptes.has(x[k]));
      if (!ok) ignores++;
      return ok;
    });
  }
  return { resultat, ignores, invalides };
}

// Remplace les données par une sauvegarde (fichier exporté ou copie de secours locale).
// Renvoie le message à afficher, ou null si la personne a renoncé.
function restaurerDepuisTexte(texte, avertissement) {
  let donnees;
  try { donnees = JSON.parse(texte); } catch (e) { return "Fichier non valide"; }
  // Fichier exporté : { version, etat } ; copie de secours : l'état tel quel
  const sauv = donnees && donnees.etat !== undefined ? donnees.etat : donnees;
  if (!etatValide(sauv)) return "Fichier non valide";
  if (!confirm((avertissement ? avertissement + "\n\n" : "") + "Remplacer tes données perso par cette sauvegarde ?")) return null;
  const avecCommun = confirm("Restaurer AUSSI le compte commun ?\n\n"
    + "OK = oui : à utiliser seulement si l'espace partagé est perdu. "
    + "Ça efface ce que ta compagne a saisi depuis cette sauvegarde.\n\n"
    + "Annuler = non : le commun reste tel qu'il est (recommandé).");
  const base = { objectifs: [], misesDeCote: [], badges: [], bilansVus: [], plansEpargne: [], recurrentes: [], budgets: [], valorisations: [], ajustements: [], suppressions: [] };
  const { resultat, ignores, invalides } = etatRestaure({ ...base, ...sauv }, avecCommun);
  Object.assign(etat, resultat);
  migrerCreeLe();
  sauvegarder();
  remplirChoixComptes();
  remplirChoixCategories();
  rafraichir();
  const remarques = [];
  if (ignores > 0) remarques.push(ignores + " virement(s) ignoré(s) : compte commun introuvable");
  if (invalides > 0) remarques.push(invalides + " élément(s) mal formé(s) écarté(s)");
  return "Sauvegarde importée" + (remarques.length ? " (" + remarques.join(" ; ") + ")" : "");
}

function importerSauvegarde(fichier) {
  const message = document.getElementById("message-sauvegarde");
  const lecteur = new FileReader();
  lecteur.onload = () => {
    try {
      const r = restaurerDepuisTexte(lecteur.result, "");
      if (r !== null) message.textContent = r;
    } catch (e) {
      message.textContent = "Fichier non valide";
    }
  };
  lecteur.readAsText(fichier);
}

// ===== Copies de secours gardées dans le navigateur =====

const PREFIXES_SECOURS = [
  { prefixe: CLE_ETAT + "-illisible-", libelle: "Données illisibles au démarrage" },
  { prefixe: CLE_ETAT + "-ancien-compte-", libelle: "Avant le passage à un autre compte" }
];

function copiesDeSecours() {
  const copies = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const cle = localStorage.key(i);
      const type = PREFIXES_SECOURS.find(t => cle.startsWith(t.prefixe));
      if (!type) continue;
      const horodatage = Number(cle.slice(type.prefixe.length));
      const texte = localStorage.getItem(cle) || "";
      let restaurable = false;
      try {
        const d = JSON.parse(texte);
        restaurable = etatValide(d && d.etat !== undefined ? d.etat : d);
      } catch (e) { /* illisible : on peut seulement l'exporter */ }
      copies.push({ cle, libelle: type.libelle, horodatage, taille: texte.length, restaurable });
    }
  } catch (e) { /* stockage inaccessible */ }
  return copies.sort((a, b) => b.horodatage - a.horodatage);
}

export function afficherCopiesSecours() {
  const copies = copiesDeSecours();
  document.getElementById("bloc-copies-secours").hidden = copies.length === 0;
  document.getElementById("liste-copies-secours").innerHTML = copies.map(c => {
    const date = isFinite(c.horodatage) && c.horodatage > 0
      ? new Date(c.horodatage).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "date inconnue";
    const ko = Math.max(1, Math.round(c.taille / 1024));
    return `
      <div class="op">
        <div>${echapper(c.libelle)}<small>${echapper(date)} · ${ko} Ko${c.restaurable ? "" : " · non restaurable telle quelle"}</small>
          <div class="actions-rec">
            ${c.restaurable ? `<button type="button" class="lien-action" data-secours-restaurer="${echapper(c.cle)}">Restaurer</button>` : ""}
            <button type="button" class="lien-action" data-secours-exporter="${echapper(c.cle)}">Exporter</button>
            <button type="button" class="lien-action" data-secours-supprimer="${echapper(c.cle)}">Supprimer</button>
          </div>
        </div>
      </div>`;
  }).join("");
}

function gererCopiesSecours(e) {
  const b = e.target.closest("button");
  if (!b) return;
  const message = document.getElementById("message-sauvegarde");
  const cle = b.dataset.secoursRestaurer || b.dataset.secoursExporter || b.dataset.secoursSupprimer;
  if (!cle) return;
  let texte = null;
  try { texte = localStorage.getItem(cle); } catch (err) { /* inaccessible */ }
  if (texte === null) {
    afficherCopiesSecours();
    return;
  }
  if (b.dataset.secoursRestaurer) {
    const avert = cle.includes("-ancien-compte-")
      ? "Cette copie vient du compte utilisé AVANT sur cet appareil. Ne la restaure que si tu es reconnecté à ce même compte."
      : "";
    const r = restaurerDepuisTexte(texte, avert);
    if (r !== null) message.textContent = r;
  } else if (b.dataset.secoursExporter) {
    telecharger(new Blob([texte], { type: "application/json" }), "budget-copie-secours-" + cle.split("-").pop() + ".json");
  } else if (confirm("Supprimer définitivement cette copie de secours ?")) {
    try { localStorage.removeItem(cle); } catch (err) { /* rien */ }
    message.textContent = "Copie de secours supprimée";
  }
  afficherCopiesSecours();
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initSauvegarde() {
  document.getElementById("bouton-export").addEventListener("click", exporterSauvegarde);
  document.getElementById("bouton-export-csv").addEventListener("click", exporterCsv);
  document.getElementById("fichier-import").addEventListener("change", (e) => {
    if (e.target.files[0]) importerSauvegarde(e.target.files[0]);
    e.target.value = "";
  });
  document.getElementById("liste-copies-secours").addEventListener("click", gererCopiesSecours);
  // Liste à jour chaque fois qu'on ouvre la rubrique « Sauvegarde »
  document.getElementById("bouton-export").closest("details").addEventListener("toggle", afficherCopiesSecours);
  afficherCopiesSecours();
}
