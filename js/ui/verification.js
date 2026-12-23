// Écran « Vérifier avec ma banque » : comparer le solde, retrouver des montants, cocher les mouvements.

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { calculerSolde, comptesActifs, estPlacement, porteeDuCompte } from "../noyau/comptes.js";
import { aujourdhui, dateLisible, jourLisible, joursAvant, quandLisible } from "../noyau/dates.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, eurosVersCentimes } from "../noyau/outils.js";
import { JOURS_ATTENTE, JOURS_RECHERCHE, aCocherJusquAu, comparerSolde, dernierControle, montantsDuTexte, mouvementsDuCompte, noterControle, pistesEcart, pointer, rapprocher, rapprocherAjouts } from "../noyau/pointage.js";
import { ajouterAjustement } from "./ajustements.js";
import { etatSynchro } from "./connexion.js";
import { afficherVue, retourner } from "./navigation.js";
import { pointReussi } from "./pointSemaine.js";
import { compteAffiche } from "./ongletsBanque.js";
import { ouvrirSaisiePreremplie } from "./saisie.js";

const MAX_LIGNES = 100;
const MAX_CHOIX = 3;
const JOURS_VISIBLES = 15; // les lignes cochées plus anciennes sont repliées
const JOURS_PASSES = 7; // un mouvement plus ancien est normalement passé à la banque
const v = { compteId: "", tout: false, coches: new Set(), plusDeChoix: false, absents: [], doutes: [], connus: new Set(), bilan: "", valide: false,
            pistes: [], attendu: null }; // attendu : montant de l'écart, en cours d'ajout dans l'appli
const $ = id => document.getElementById(id);

function viderCompte() {
  v.tout = false;
  v.coches = new Set(); // changées pendant cette visite : restent affichées, pour pouvoir corriger
  v.plusDeChoix = false;
  v.absents = [];
  v.doutes = [];
  v.valide = false;
  v.attendu = null;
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
      .filter(c => c.type === "courant" && porteeDuCompte(c.id) === portee && dernierControle(c.id)
        && (!compteAffiche(portee) || c.id === compteAffiche(portee)))
      .map(c => `<div class="mu">${echapper(c.nom)} vérifié ${quandLisible(dernierControle(c.id))}</div>`).join("");
  }
}

function afficherComparaison() {
  const zone = $("verif-resultat");
  const texte = $("verif-solde").value.trim();
  const banque = eurosVersCentimes(texte);
  const vuLe = dernierControle(v.compteId);
  const ligneVu = vuLe ? `<div class="mu">Dernier point validé : ${quandLisible(vuLe)}</div>` : "";
  if (texte === "" || isNaN(banque)) {
    zone.innerHTML = `<div class="mu">Dans l'appli : ${centimesVersEuros(calculerSolde(v.compteId))}</div>` + ligneVu;
    return;
  }
  const c = comparerSolde(v.compteId, banque);
  const appli = calculerSolde(v.compteId);
  const ligne = (nom, m, classe = "") => `<div class="ligne ${classe}"><span>${nom}</span><strong>${m}</strong></div>`;
  v.pistes = [];
  if (c.ecart === 0) {
    zone.innerHTML = ligne("Dans l'appli", centimesVersEuros(appli)) + ligne("Sur ta banque", centimesVersEuros(banque))
      + blocValider("Même solde que ta banque.", c.attente > 0 ? "Les lignes pas encore cochées le seront." : "") + ligneVu;
    return;
  }
  if (c.restant === null) {
    const vieux = anciensACocher().length;
    zone.innerHTML = ligne("Dans l'appli", centimesVersEuros(appli)) + ligne("Sur ta banque", centimesVersEuros(banque))
      + `<p class="verdict">Commence par cocher</p>
      <div class="mu">Coche dans la liste ce que tu vois sur ta banque. L'appli saura alors ce qui est en attente et ce qui manque vraiment.</div>`
      + (vieux >= 3 ? `<button type="button" class="lien-action principal" data-cocher-anciens>${texteAnciens(vieux)}</button>` : "") + ligneVu;
    return;
  }
  const detail = ligne("Dans l'appli", centimesVersEuros(appli))
    + (c.attente > 0 ? ligne(c.attente > 1 ? `Sans les ${c.attente} lignes en attente` : "Sans la ligne en attente", signe(-c.sommeAttente)) : "")
    + ligne("Ta banque devrait afficher", centimesVersEuros(appli - c.sommeAttente), "total")
    + ligne("Elle affiche", centimesVersEuros(banque));
  if (c.restant === 0) {
    const a = c.anciens[0];
    zone.innerHTML = detail + blocValider("Tout s'explique.", a
      ? `À contrôler : « ${nomMouvement(a)} » du ${dateLisible(a.date)}${c.anciens.length > 1 ? ` et ${pluriel(c.anciens.length - 1, "autre")}` : ""}, toujours en attente après ${JOURS_ATTENTE} jours. Doublon ?` : "")
      + ligneVu;
    return;
  }
  const montant = centimesVersEuros(Math.abs(c.restant));
  const plus = c.restant > 0;
  v.pistes = pistesEcart(v.compteId, c.restant);
  // Des choix courts, dépliés un par un : le plus probable d'abord
  const groupe = (action, titre) => {
    const pistes = v.pistes.map((p, i) => ({ ...p, i })).filter(p => p.action === action);
    if (pistes.length === 0) return "";
    return `
    <details class="solution" name="solution">
      <summary><span>${titre}</span><small>${pistes.length > 1 ? pistes.length + " possibles" : "1 possible"}</small></summary>
      <div class="mu">Touche ${pistes.length > 1 ? "la bonne" : "la ligne"} pour la ${action === "decocher" ? "décocher" : "cocher"}.</div>
      ${pistes.map(p => `<button type="button" class="choix" data-piste="${p.i}">${p.mouvements.map(ligneChoix).join("")}</button>`).join("")}
    </details>`;
  };
  zone.innerHTML = detail + `
    <p class="verdict texte-alerte">Il reste ${montant} à expliquer</p>
    <div class="mu">Ta banque a ${montant} de ${plus ? "plus" : "moins"} que prévu. C'est quoi ?</div>
    <div class="solutions">
    ${groupe("decocher", plus ? "Une dépense pas encore passée" : "Un revenu pas encore passé")}
    ${groupe("cocher", plus ? "Un revenu déjà passé" : "Une dépense déjà passée")}
    <button type="button" class="solution-directe" data-ecart-ajouter="${c.restant}"><span>${plus ? "Un revenu oublié" : "Une dépense oubliée"}</span><small>Ajouter ${montant}</small></button>
    <details class="solution" name="solution">
      <summary><span>Je ne sais pas</span></summary>
      <div class="mu">Cherche ${plus ? "une dépense en double, trop élevée ou cochée trop tôt" : "un revenu en double ou coché trop tôt, ou une dépense notée trop petite"}. En dernier recours, ajuste le solde.</div>
      <button type="button" class="lien-action" data-ecart-ajuster="${c.restant}">Ajuster de ${signe(c.restant)}</button>
    </details>
    </div>` + ligneVu;
}

// Un mouvement dans un bouton de choix : icône, nom, date, montant
function ligneChoix(m) {
  return `<span class="choix-ligne"><i class="pastille">${m.type === "op" ? iconeCategorie(m.donnee.categorie) : icone("echange")}</i>
    <span>${nomMouvement(m)}<small>${dateLisible(m.date)}${m.donnee.note ? " · " + echapper(m.donnee.note) : ""}${m.pointe ? " · coché" : ""}</small></span>
    <strong>${signe(m.montant)}</strong></span>`;
}

function blocValider(verdict, remarque) {
  return v.valide ? `<p class="verdict succes">Point validé.</p>`
    : `<p class="verdict succes">${verdict}</p>${remarque ? `<div class="mu">${remarque}</div>` : ""}
      <button type="button" class="lien-action principal" id="verif-valider">Valider le point</button>`;
}

function anciensACocher() {
  return aCocherJusquAu(v.compteId, joursAvant(aujourdhui(), JOURS_PASSES));
}

function texteAnciens(nb) {
  return `Cocher les ${nb} d'avant le ${dateLisible(joursAvant(aujourdhui(), JOURS_PASSES - 1))}`;
}

function cocherAnciens() {
  const vieux = anciensACocher();
  if (!confirm(`Cocher ${vieux.length} mouvements de plus de ${JOURS_PASSES} jours ?\n\nIls sont normalement passés à la banque. Si l'un ne l'est pas, l'écart le montrera.`)) return;
  for (const m of vieux) pointer(m, true);
  v.valide = false;
  sauvegarder();
  afficherVerification();
}

// Solutions proposées sous l'écart
function reglerEcart(bouton) {
  const d = bouton.dataset;
  if (d.piste !== undefined) {
    const p = v.pistes[Number(d.piste)];
    if (!p) return;
    for (const m of p.mouvements) {
      pointer(m, p.action === "cocher");
      v.coches.add(m.cle);
    }
    sauvegarder();
    afficherVerification();
  } else if (d.ecartAjouter !== undefined) {
    const montant = Number(d.ecartAjouter);
    v.attendu = { montant: Math.abs(montant), signe: Math.sign(montant), date: null };
    retenirConnus();
    ouvrirSaisiePreremplie({ compteId: v.compteId, montant: Math.abs(montant), sens: montant > 0 ? "revenu" : "depense" });
  } else if (d.ecartAjuster !== undefined) {
    const montant = Number(d.ecartAjuster);
    if (confirm(`Ajuster le solde de ${signe(montant)} ?\n\nL'appli corrige le solde sans ajouter de dépense ni de revenu. À faire seulement si tu ne trouves pas la cause.`)) {
      ajouterAjustement(v.compteId, montant);
    }
  }
}

// Seulement quand l'écart est nul ou expliqué par les mouvements en attente
function validerPoint() {
  const c = comparerSolde(v.compteId, eurosVersCentimes($("verif-solde").value));
  if (c.ecart !== 0 && c.restant !== 0) return;
  if (c.ecart === 0) for (const m of mouvementsDuCompte(v.compteId)) if (!m.pointe) pointer(m, true);
  noterControle(v.compteId);
  v.valide = true;
  sauvegarder();
  afficherVerification();
  const compte = etat.comptes.find(x => x.id === v.compteId);
  if (compte && compte.type === "courant") pointReussi();
}

function nomMouvement(m) {
  if (m.type === "op") return nomCategorie(m.donnee.categorie);
  const autre = etat.comptes.find(c => c.id === (m.montant < 0 ? m.donnee.versId : m.donnee.depuisId));
  return (m.montant < 0 ? "Virement vers " : "Virement de ") + echapper(autre ? autre.nom : "?");
}

function signe(montant) {
  return (montant > 0 ? "+ " : "− ") + centimesVersEuros(Math.abs(montant));
}

// Une seule question à la fois, les lignes les plus probables d'abord
function htmlDoute(montant) {
  const d = v.doutes[0];
  if (!d) return "";
  const lignes = [...d.candidats].sort((a, b) => Number(a.pointe) - Number(b.pointe));
  const visibles = v.plusDeChoix ? lignes : lignes.slice(0, MAX_CHOIX);
  return `
    <div class="doute">
      <b>${montant(d.x)} : lequel est-ce ?</b>${v.doutes.length > 1 ? `<div class="mu">Encore ${v.doutes.length} à préciser</div>` : ""}
      ${visibles.map(m => `<button type="button" class="choix" data-choix="${m.cle}">${ligneChoix(m)}</button>`).join("")}
      <div class="actions-rec">
        ${lignes.length > visibles.length ? `<button type="button" class="lien-action" data-plus-de-choix>Voir ${lignes.length - visibles.length} de plus</button>` : ""}
        <button type="button" class="lien-action" data-choix="">Aucun : il manque</button>
      </div>
    </div>`;
}

function afficherAbsents() {
  const montant = x => (x.signe === 0 ? "" : (x.signe > 0 ? "+ " : "− ")) + centimesVersEuros(x.montant)
    + (x.date ? " du " + dateLisible(x.date) : "");
  $("verif-absents").innerHTML = (v.bilan ? `<p class="verdict">${v.bilan}</p>` : "")
    + htmlDoute(montant)
    + v.absents.map((x, i) => `
    <div class="op">
      <div>${montant(x)}<small>Absent de l'appli</small></div>
      <button type="button" class="lien-action principal" data-absent-ajouter="${i}">Ajouter</button>
      <button type="button" class="supprimer" data-absent-ignorer="${i}" aria-label="Ignorer ce montant">${icone("croix")}</button>
    </div>`).join("");
}

function afficherSynchro() {
  const compte = etat.comptes.find(c => c.id === v.compteId);
  const partage = compte && compte.proprietaire === "commun";
  const s = partage ? etatSynchro() : null;
  $("verif-synchro").textContent = s ? (s.ok ? "Coches partagées. " : "") + s.texte : "";
  $("verif-synchro").className = s && !s.ok ? "mu texte-alerte" : "mu";
}

function afficherListe() {
  const tous = mouvementsDuCompte(v.compteId);
  const reste = tous.filter(m => !m.pointe).length;
  // Toujours visibles : ce qui reste à cocher, et les lignes récentes, cochées ou non
  const depuis = joursAvant(aujourdhui(), JOURS_VISIBLES);
  const repliees = tous.filter(m => m.pointe && m.date < depuis && !v.coches.has(m.cle));
  const cachees = new Set(v.tout ? [] : repliees.map(m => m.cle));
  const visibles = tous.filter(m => !cachees.has(m.cle));
  $("verif-reste").textContent = tous.length === 0 ? "Aucun mouvement sur ce compte."
    : reste === 0 ? "Tout est coché." : `${pluriel(reste, "ligne")} à cocher`;
  $("verif-voir-tout").hidden = repliees.length === 0;
  $("verif-voir-tout").textContent = v.tout ? "Replier les anciennes lignes cochées" : "Voir les anciennes lignes cochées";
  // Raccourci pour l'historique : inutile de cocher un par un ce qui est passé depuis longtemps
  const vieux = anciensACocher().length;
  $("verif-anciens").hidden = vieux < 3;
  $("verif-anciens").textContent = texteAnciens(vieux);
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
  // Le montant de l'écart vient d'être ajouté dans l'appli : il a été vu sur la banque, donc il est coché
  if (v.attendu && rapprocherAjouts(v.compteId, [v.attendu], v.connus).coches.length > 0) {
    v.attendu = null;
    retenirConnus();
    sauvegarder();
  }
  // Un montant absent vient d'être ajouté : il est coché tout de suite et quitte la liste
  if (v.absents.length > 0) {
    const r = rapprocherAjouts(v.compteId, v.absents, v.connus);
    v.absents = r.encore;
    if (r.coches.length > 0) {
      retenirConnus();
      if (v.absents.length === 0 && v.doutes.length === 0) v.bilan = "Tous les montants sont dans l'appli.";
      sauvegarder();
    }
  }
  // Mouvements supprimés ou cochés entre-temps (peut-être sur l'autre téléphone)
  if (v.doutes.length > 0) {
    const actuels = new Map(mouvementsDuCompte(v.compteId).map(m => [m.cle, m]));
    for (const d of v.doutes) d.candidats = d.candidats.map(m => actuels.get(m.cle)).filter(Boolean);
  }
  afficherComparaison();
  afficherAbsents();
  afficherSynchro();
  afficherListe();
}

function retenirConnus() {
  v.connus = new Set(mouvementsDuCompte(v.compteId).map(m => m.cle));
}

function chercherMontants() {
  const montants = montantsDuTexte($("verif-texte").value);
  v.absents = [];
  v.doutes = [];
  if (montants.length === 0) {
    v.bilan = "Aucun montant reconnu. Exemple : 12,50";
    afficherAbsents();
    return;
  }
  const r = rapprocher(v.compteId, montants);
  v.absents = r.absents;
  v.doutes = r.doutes;
  retenirConnus();
  const parties = [];
  if (r.trouves.length > 0) parties.push(r.trouves.length + (r.trouves.length > 1 ? " cochés" : " coché"));
  if (r.dejaVus.length > 0) parties.push(r.dejaVus.length + " déjà " + (r.dejaVus.length > 1 ? "cochés" : "coché"));
  if (r.doutes.length > 0) parties.push(r.doutes.length + " à préciser");
  if (r.absents.length > 0) parties.push(r.absents.length + (r.absents.length > 1 ? " absents" : " absent") + ` des ${JOURS_RECHERCHE} derniers jours`);
  v.bilan = parties.join(", ") + ".";
  $("verif-texte").value = "";
  sauvegarder();
  afficherVerification();
}

function choisirDoute(cle) {
  const d = v.doutes.shift();
  v.plusDeChoix = false;
  if (!d) return;
  if (cle === "") {
    v.absents.push(d.x);
  } else {
    const m = mouvementsDuCompte(v.compteId).find(x => x.cle === cle);
    if (m && !m.pointe) pointer(m, true);
    // Un mouvement ne sert qu'une fois
    for (const autre of v.doutes) autre.candidats = autre.candidats.filter(x => x.cle !== cle);
  }
  if (v.doutes.length === 0) v.bilan = v.absents.length === 0 ? "Tous les montants sont dans l'appli." : "";
  sauvegarder();
  afficherVerification();
}

function ouvrirVerification(portee) {
  const comptes = comptesActifs().filter(c => porteeDuCompte(c.id) === portee && !estPlacement(c));
  if (comptes.length === 0) return;
  if (compteAffiche(portee)) v.compteId = compteAffiche(portee);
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
  $("verif-solde").addEventListener("input", () => {
    v.valide = false;
    v.attendu = null;
    afficherComparaison();
  });
  document.addEventListener("synchro", () => {
    if (!$("vue-verification").hidden) afficherSynchro();
  });
  $("verif-chercher").addEventListener("click", chercherMontants);
  $("verif-voir-tout").addEventListener("click", () => {
    v.tout = !v.tout;
    afficherListe();
  });
  $("verif-resultat").addEventListener("click", (e) => {
    if (e.target.id === "verif-valider") validerPoint();
    else if (e.target.dataset.cocherAnciens !== undefined) cocherAnciens();
    else {
      const bouton = e.target.closest("button");
      if (bouton) reglerEcart(bouton);
    }
  });
  $("verif-anciens").addEventListener("click", cocherAnciens);
  $("verif-absents").addEventListener("click", (e) => {
    const choix = e.target.closest("[data-choix]");
    if (choix) {
      choisirDoute(choix.dataset.choix);
      return;
    }
    if (e.target.dataset.plusDeChoix !== undefined) {
      v.plusDeChoix = true;
      afficherAbsents();
      return;
    }
    const ajouter = e.target.dataset.absentAjouter, ignorer = e.target.dataset.absentIgnorer;
    if (ajouter !== undefined) {
      const x = v.absents[Number(ajouter)];
      ouvrirSaisiePreremplie({ compteId: v.compteId, montant: x.montant, sens: x.signe > 0 ? "revenu" : "depense", date: x.date });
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
    v.valide = false;
    sauvegarder();
    e.target.closest(".op").classList.toggle("verifie", e.target.checked);
    afficherVerification();
  });
}
