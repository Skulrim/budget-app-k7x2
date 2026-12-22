// Écran « Vérifier avec ma banque » : comparer le solde, retrouver des montants, cocher les mouvements.

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { calculerSolde, comptesActifs, estPlacement, porteeDuCompte } from "../noyau/comptes.js";
import { jourLisible, quandLisible } from "../noyau/dates.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, eurosVersCentimes } from "../noyau/outils.js";
import { JOURS_RECHERCHE, comparerSolde, dernierControle, montantsDuTexte, mouvementsDuCompte, noterControle, pointer, rapprocher } from "../noyau/pointage.js";
import { afficherVue, retourner } from "./navigation.js";
import { pointReussi } from "./pointSemaine.js";
import { ouvrirSaisiePreremplie } from "./saisie.js";

const MAX_LIGNES = 100;
const v = { compteId: "", tout: false, coches: new Set(), absents: [], bilan: "" };
const $ = id => document.getElementById(id);

function viderCompte() {
  v.tout = false;
  v.coches = new Set(); // cochés pendant cette visite : restent affichés, pour pouvoir corriger
  v.absents = [];
  v.bilan = "";
  $("verif-solde").value = "";
  $("verif-texte").value = "";
}

function pluriel(n, mot) {
  return n + " " + mot.split(" ").map(m => n > 1 ? m + "s" : m).join(" ");
}

// Perso et Commun, sous le bouton de vérification : « Compte commun vérifié mardi 22 décembre »
export function afficherControles() {
  for (const portee of ["perso", "commun"]) {
    $("controles-" + portee).innerHTML = comptesActifs()
      .filter(c => c.type === "courant" && porteeDuCompte(c.id) === portee && dernierControle(c.id))
      .map(c => `<div class="mu">${echapper(c.nom)} vérifié ${quandLisible(dernierControle(c.id))}</div>`).join("");
  }
}

function afficherComparaison() {
  const zone = $("verif-resultat");
  const texte = $("verif-solde").value.trim();
  const banque = eurosVersCentimes(texte);
  if (texte === "" || isNaN(banque)) {
    zone.innerHTML = `<div class="mu">Dans l'appli : ${centimesVersEuros(calculerSolde(v.compteId))}</div>`
      + (dernierControle(v.compteId) ? `<div class="mu">Vérifié ${quandLisible(dernierControle(v.compteId))}</div>` : "");
    return;
  }
  const c = comparerSolde(v.compteId, banque);
  const compte = etat.comptes.find(x => x.id === v.compteId);
  if (compte && (c.ecart === 0 || c.ecartSansAttente === 0)) {
    if (noterControle(v.compteId)) {
      sauvegarder();
      afficherControles();
    }
    if (compte.type === "courant") pointReussi();
  }
  if (c.ecart === 0) {
    zone.innerHTML = `<p class="verdict succes">Même solde que ta banque : tout est à jour.</p>`
      + (c.attente > 0 ? `<button type="button" class="lien-action principal" id="verif-tout-cocher">Tout marquer comme vérifié</button>` : "");
    return;
  }
  if (c.ecartSansAttente === 0) {
    zone.innerHTML = `<p class="verdict succes">Tout correspond : ce qui n'est pas coché n'est pas encore passé à la banque.</p>`;
    return;
  }
  const montant = centimesVersEuros(Math.abs(c.ecart));
  let html = `<p class="verdict texte-alerte">${montant} d'écart</p><div class="mu">`
    + (c.ecart < 0
      ? "Ta banque a moins que l'appli : il manque sans doute une dépense ici."
      : "Ta banque a plus que l'appli : il manque sans doute une rentrée ici, ou une dépense n'est pas encore passée à la banque.")
    + `</div>`;
  if (c.suspect) {
    html += `<div class="mu">« ${nomMouvement(c.suspect)} » du ${jourLisible(c.suspect.date).toLowerCase()} fait exactement ce montant : il n'est peut-être pas encore passé.</div>`;
  }
  html += `<button type="button" class="lien-action" data-reglage="bloc-ajustement">Je ne trouve pas : ajuster le solde</button>`;
  zone.innerHTML = html;
}

function nomMouvement(m) {
  if (m.type === "op") return nomCategorie(m.donnee.categorie);
  const autre = etat.comptes.find(c => c.id === (m.montant < 0 ? m.donnee.versId : m.donnee.depuisId));
  return (m.montant < 0 ? "Virement vers " : "Virement de ") + echapper(autre ? autre.nom : "?");
}

function signe(montant) {
  return (montant > 0 ? "+ " : "− ") + centimesVersEuros(Math.abs(montant));
}

function afficherAbsents() {
  $("verif-absents").innerHTML = (v.bilan ? `<p class="verdict">${v.bilan}</p>` : "") + v.absents.map((x, i) => `
    <div class="op">
      <div>${x.signe === 0 ? "" : (x.signe > 0 ? "+ " : "− ")}${centimesVersEuros(x.montant)}<small>Absent de l'appli</small></div>
      <button type="button" class="lien-action principal" data-absent-ajouter="${i}">Ajouter</button>
      <button type="button" class="supprimer" data-absent-ignorer="${i}" aria-label="Ignorer ce montant">${icone("croix")}</button>
    </div>`).join("");
}

function afficherListe() {
  const tous = mouvementsDuCompte(v.compteId);
  const visibles = tous.filter(m => v.tout || !m.pointe || v.coches.has(m.cle));
  const reste = tous.filter(m => !m.pointe).length;
  $("verif-reste").textContent = tous.length === 0 ? "Aucun mouvement sur ce compte."
    : reste === 0 ? "Tout est vérifié." : pluriel(reste, "mouvement") + " à vérifier";
  $("verif-voir-tout").hidden = tous.length === reste;
  $("verif-voir-tout").textContent = v.tout ? "Masquer les vérifiés" : "Voir aussi les vérifiés";
  let jour = null;
  $("verif-liste").innerHTML = visibles.slice(0, MAX_LIGNES).map(m => {
    const titre = m.date === jour ? "" : `<div class="jour">${jourLisible(m.date)}</div>`;
    jour = m.date;
    return titre + `
      <label class="op cliquable${m.pointe ? " verifie" : ""}">
        <i class="pastille">${m.type === "op" ? iconeCategorie(m.donnee.categorie) : icone("echange")}</i>
        <div>${nomMouvement(m)}${m.donnee.note ? `<small>${echapper(m.donnee.note)}</small>` : ""}</div>
        <span class="${m.montant > 0 ? "revenu" : ""}">${signe(m.montant)}</span>
        <input type="checkbox" data-pointer="${m.cle}"${m.pointe ? " checked" : ""}>
      </label>`;
  }).join("") + (visibles.length > MAX_LIGNES
    ? `<div class="mu">Les ${MAX_LIGNES} plus récents sont affichés.</div>` : "");
}

export function afficherVerification() {
  afficherControles();
  if ($("vue-verification").hidden) return;
  // Un montant absent vient d'être ajouté : il est coché tout de suite et quitte la liste
  if (v.absents.length > 0) {
    const r = rapprocher(v.compteId, v.absents);
    if (r.trouves.length > 0) {
      for (const m of r.trouves) v.coches.add(m.cle);
      v.absents = v.absents.filter(x => r.absents.includes(x));
      if (v.absents.length === 0) v.bilan = "Tous les montants sont dans l'appli.";
      sauvegarder();
    }
  }
  afficherComparaison();
  afficherAbsents();
  afficherListe();
}

function chercherMontants() {
  const montants = montantsDuTexte($("verif-texte").value);
  if (montants.length === 0) {
    v.absents = [];
    v.bilan = "Aucun montant reconnu. Exemple : 12,50";
    afficherAbsents();
    return;
  }
  const r = rapprocher(v.compteId, montants);
  for (const m of [...r.trouves, ...r.dejaVus]) v.coches.add(m.cle);
  v.absents = r.absents;
  const ok = r.trouves.length + r.dejaVus.length;
  v.bilan = r.absents.length === 0
    ? (ok > 1 ? `Les ${ok} montants sont dans l'appli.` : "Ce montant est dans l'appli.")
    : `${ok} sur ${montants.length} ${ok > 1 ? "retrouvés" : "retrouvé"} dans les ${JOURS_RECHERCHE} derniers jours.`;
  $("verif-texte").value = "";
  sauvegarder();
  afficherVerification();
}

function ouvrirVerification(portee) {
  const comptes = comptesActifs().filter(c => porteeDuCompte(c.id) === portee && !estPlacement(c));
  if (comptes.length === 0) return;
  if (!comptes.some(c => c.id === v.compteId)) v.compteId = (comptes.find(c => c.type === "courant") || comptes[0]).id;
  viderCompte();
  const choix = $("verif-compte");
  choix.innerHTML = comptes.map(c => `<option value="${echapper(c.id)}">${echapper(c.nom)}</option>`).join("");
  choix.value = v.compteId;
  choix.hidden = comptes.length < 2;
  afficherVue("verification");
  afficherVerification();
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initVerification() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-verifier]");
    if (b) ouvrirVerification(b.dataset.verifier);
  });
  $("fermer-verification").addEventListener("click", () => retourner());
  $("verif-compte").addEventListener("change", (e) => {
    v.compteId = e.target.value;
    viderCompte();
    afficherVerification();
  });
  $("verif-solde").addEventListener("input", afficherComparaison);
  $("verif-chercher").addEventListener("click", chercherMontants);
  $("verif-voir-tout").addEventListener("click", () => {
    v.tout = !v.tout;
    afficherListe();
  });
  $("verif-resultat").addEventListener("click", (e) => {
    if (e.target.id !== "verif-tout-cocher") return;
    for (const m of mouvementsDuCompte(v.compteId)) pointer(m, true);
    sauvegarder();
    afficherVerification();
  });
  $("verif-absents").addEventListener("click", (e) => {
    const ajouter = e.target.dataset.absentAjouter, ignorer = e.target.dataset.absentIgnorer;
    if (ajouter !== undefined) {
      const x = v.absents[Number(ajouter)];
      ouvrirSaisiePreremplie({ compteId: v.compteId, montant: x.montant, sens: x.signe > 0 ? "revenu" : "depense" });
    } else if (ignorer !== undefined) {
      v.absents.splice(Number(ignorer), 1);
      afficherAbsents();
    }
  });
  $("verif-liste").addEventListener("change", (e) => {
    const m = mouvementsDuCompte(v.compteId).find(x => x.cle === e.target.dataset.pointer);
    if (!m) return;
    pointer(m, e.target.checked);
    v.coches.add(m.cle);
    sauvegarder();
    e.target.closest(".op").classList.toggle("verifie", e.target.checked);
    afficherVerification();
  });
}
