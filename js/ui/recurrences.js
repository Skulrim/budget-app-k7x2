// Récurrences : carte « À valider », fenêtre de création / modification, liste.

import { etiquetteCategorie, iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { dateEcheance, dateLisible, moisCourant, moisDecale, nomMois } from "../noyau/dates.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, eurosVersCentimes, nouvelEnregistrement } from "../noyau/outils.js";
import { FREQUENCES, aValider, dejaTraite, nouvelleEcheance } from "../noyau/recurrences.js";
import { rafraichir } from "../rendu.js";
import { montrerNotif, supprimerAvecAnnulation } from "./notifications.js";
import { afficherFormulaire, edition, preparerSaisie } from "./saisie.js";
import { dessinerRecurrence } from "./puces.js";
import { repondreOperation, repondreVirement } from "./reponse.js";
import { remplirChoixCategories, remplirChoixCategoriesRec } from "./selecteurs.js";

export function afficherAValider() {
  const zone = document.getElementById("carte-a-valider");
  const items = aValider();
  if (items.length === 0) {
    zone.innerHTML = "";
    return;
  }
  zone.innerHTML = `<h2>À valider</h2>` + items.map(({ r, mois, date }) => {
    const virement = r.type === "virement";
    const signe = virement ? "" : (r.sens === "revenu" ? "+ " : "− ");
    let titre;
    if (virement) {
      const de = etat.comptes.find(c => c.id === r.depuisId);
      const vers = etat.comptes.find(c => c.id === r.versId);
      titre = `<span class="avec-icone">${icone("echange")}<span>${echapper(de.nom)} → ${echapper(vers.nom)}</span></span>`;
    } else {
      titre = etiquetteCategorie(r.categorie);
    }
    const boutons = ["valider", "modifier", "passer"].map(act => `
      <button type="button" class="lien-action${act === "valider" ? " principal" : ""}" data-rec="${r.id}" data-mois="${mois}" data-act="${act}">
        ${act === "valider" ? "Valider" : act === "modifier" ? "Modifier" : "Passer"}</button>`).join("");
    return `
      <div class="budget">
        <div class="budget-ligne">
          ${titre}
          <span>${signe}${centimesVersEuros(r.montant)}</span>
        </div>
        <small class="mu">Prévu le ${dateLisible(date)}${r.note ? " · " + echapper(r.note) : ""}</small>
        <div class="actions-rec">${boutons}</div>
      </div>`;
  }).join("");
}

function ouvrirRecurrence(r, mois) {
  const virement = r.type === "virement";
  if (virement) {
    const depuis = document.getElementById("virement-depuis");
    const vers = document.getElementById("virement-vers");
    depuis.value = r.depuisId;
    vers.value = r.versId;
    if (depuis.value !== r.depuisId || vers.value !== r.versId) return;
  } else {
    const choixCompte = document.getElementById("choix-compte");
    choixCompte.value = r.compteId;
    if (choixCompte.value !== r.compteId) return;
  }
  preparerSaisie();
  edition.recurrence = { id: r.id, mois: mois };
  const date = dateEcheance(mois, r.jour);
  const montant = (r.montant / 100).toFixed(2).replace(".", ",");
  if (virement) {
    afficherFormulaire("virement");
    document.getElementById("virement-montant").value = montant;
    document.getElementById("date-virement").value = date;
    document.getElementById("note-virement").value = r.note || "";
    document.getElementById("bouton-virement").textContent = "Valider";
    document.getElementById("titre-edition").textContent = "Valider le virement prévu";
  } else {
    afficherFormulaire("operation");
    document.getElementById("montant").value = montant;
    document.getElementById("date-operation").value = date;
    document.getElementById("choix-sens").value = r.sens;
    remplirChoixCategories();
    document.getElementById("choix-categorie").value = r.categorie;
    document.getElementById("note-operation").value = r.note || "";
    document.getElementById("bouton-ajouter").textContent = "Valider";
    document.getElementById("titre-edition").textContent = "Valider l'opération prévue";
  }
  document.getElementById("titre-edition").hidden = false;
  document.getElementById("annuler-edition").hidden = false;
  document.querySelector("#panneau-saisie .bascule").hidden = true;
  document.getElementById("panneau-saisie").hidden = false;
}

function majChampsRecurrence() {
  const virement = document.getElementById("rec-type").value === "virement";
  document.getElementById("rec-champs-operation").hidden = virement;
  document.getElementById("rec-champs-virement").hidden = !virement;
  const revenu = document.getElementById("rec-sens").value === "revenu";
  document.getElementById("rec-usage").hidden = !(virement || revenu);
}

// Identifiant du récurrent en cours de modification (null = création)
let enEdition = null;

const $ = id => document.getElementById(id);

function viderFormulaireRecurrence() {
  $("rec-montant").value = "";
  $("rec-jour").value = "";
  $("rec-note").value = "";
}

// Repasse le formulaire en mode « Nouveau »
function quitterEdition() {
  enEdition = null;
  $("titre-recurrence").textContent = "Nouveau récurrent";
  $("bouton-recurrence").textContent = "Enregistrer";
  const garder = $("rec-debut").querySelector('option[value="garder"]');
  if (garder) garder.remove();
  $("rec-debut").value = "0";
}

function fermerFenetre() {
  $("panneau-recurrence").hidden = true;
  quitterEdition();
  viderFormulaireRecurrence();
  $("message-recurrence").textContent = "";
}

// Nouvelle récurrence : fenêtre vide, sur « Dépense »
function ouvrirNouvelleRecurrence() {
  quitterEdition();
  viderFormulaireRecurrence();
  $("rec-type").value = "operation";
  if ($("rec-sens").value !== "depense") {
    $("rec-sens").value = "depense";
    remplirChoixCategoriesRec();
  }
  $("rec-usage").value = "courant";
  $("rec-frequence").value = "1";
  majChampsRecurrence();
  $("message-recurrence").textContent = "";
  $("panneau-recurrence").hidden = false;
  dessinerRecurrence();
}

// Remplit le formulaire avec un récurrent existant. Renvoie un message d'erreur, ou "" si tout va bien.
function ouvrirEditionRecurrence(r) {
  const virement = r.type === "virement";
  $("rec-type").value = virement ? "virement" : "operation";
  if (virement) {
    $("rec-depuis").value = r.depuisId;
    $("rec-vers").value = r.versId;
    if ($("rec-depuis").value !== r.depuisId || $("rec-vers").value !== r.versId) {
      return "Un des comptes de ce virement est archivé : réactive-le pour modifier ce récurrent.";
    }
  } else {
    $("rec-compte").value = r.compteId;
    if ($("rec-compte").value !== r.compteId) {
      return "Ce compte est archivé : réactive-le pour modifier ce récurrent.";
    }
    $("rec-sens").value = r.sens;
    remplirChoixCategoriesRec();
    $("rec-categorie").value = r.categorie;
  }
  $("rec-usage").value = r.pourMoisSuivant ? "suivant" : "courant";
  majChampsRecurrence();
  $("rec-montant").value = (r.montant / 100).toFixed(2).replace(".", ",");
  $("rec-jour").value = String(r.jour);
  $("rec-frequence").value = String(r.frequence || 1);
  $("rec-note").value = r.note || "";
  // Premier passage : par défaut, on garde le calendrier actuel
  const debut = $("rec-debut");
  if (!debut.querySelector('option[value="garder"]')) {
    const option = document.createElement("option");
    option.value = "garder";
    debut.prepend(option);
  }
  debut.querySelector('option[value="garder"]').textContent = "Calendrier inchangé (depuis " + nomMois(r.debut) + ")";
  debut.value = "garder";
  enEdition = r.id;
  $("titre-recurrence").textContent = "Modifier le récurrent";
  $("bouton-recurrence").textContent = "Enregistrer la modification";
  $("message-recurrence").textContent = "";
  $("panneau-recurrence").hidden = false;
  dessinerRecurrence();
  return "";
}

function enregistrerRecurrence() {
  const type = $("rec-type").value;
  const montant = eurosVersCentimes($("rec-montant").value);
  const jour = Number($("rec-jour").value);
  const message = $("message-recurrence");
  let base;
  if (type === "virement") {
    const depuisId = $("rec-depuis").value;
    const versId = $("rec-vers").value;
    if (!depuisId || !versId) {
      message.textContent = "Choisis deux comptes";
      return;
    }
    if (depuisId === versId) {
      message.textContent = "Choisis deux comptes différents";
      return;
    }
    base = {
      type: "virement", depuisId: depuisId, versId: versId,
      pourMoisSuivant: $("rec-usage").value === "suivant"
    };
  } else {
    const compteId = $("rec-compte").value;
    const categorie = $("rec-categorie").value;
    if (!compteId || !categorie) {
      message.textContent = "Choisis un compte et une catégorie";
      return;
    }
    const sens = $("rec-sens").value;
    base = {
      compteId: compteId, sens: sens, categorie: categorie,
      pourMoisSuivant: sens === "revenu" && $("rec-usage").value === "suivant"
    };
  }
  if (isNaN(montant) || montant <= 0) {
    message.textContent = "Montant invalide";
    return;
  }
  if (!Number.isInteger(jour) || jour < 1 || jour > 31) {
    message.textContent = "Le jour doit être entre 1 et 31";
    return;
  }
  const frequence = Number($("rec-frequence").value);
  const note = $("rec-note").value.trim().slice(0, 80);
  const choixDebut = $("rec-debut").value;

  if (enEdition) {
    const i = etat.recurrentes.findIndex(x => x.id === enEdition);
    if (i === -1) {
      fermerFenetre();
      montrerNotif("Ce récurrent n'existe plus (supprimé entre-temps)");
      return;
    }
    const ancien = etat.recurrentes[i];
    // Calendrier : inchangé, sauf si la fréquence change (on repart de ce mois-ci, sinon
    // d'anciens mois jamais prévus apparaîtraient « à valider »), ou si un autre départ est choisi.
    let debut = ancien.debut;
    let remarque = "";
    if (choixDebut !== "garder") {
      debut = moisDecale(Number(choixDebut));
    } else if (frequence !== (ancien.frequence || 1)) {
      debut = moisCourant();
      remarque = " (nouveau rythme à partir de ce mois-ci)";
    }
    // Les mois déjà validés (traites) sont conservés : rien n'est proposé deux fois
    etat.recurrentes[i] = {
      id: ancien.id, creeLe: ancien.creeLe, ...base,
      montant: montant, jour: jour, frequence: frequence, note: note,
      debut: debut, traites: ancien.traites || []
    };
    if (ancien.abonnement !== undefined) etat.recurrentes[i].abonnement = ancien.abonnement;
    fermerFenetre();
    montrerNotif("Récurrent modifié" + remarque);
    sauvegarder();
    rafraichir();
    return;
  }

  etat.recurrentes.push({
    ...nouvelEnregistrement("r"), ...base, montant: montant, jour: jour,
    frequence: frequence, note: note,
    debut: moisDecale(Number(choixDebut)),
    traites: []
  });
  fermerFenetre();
  montrerNotif("Récurrent ajouté");
  sauvegarder();
  rafraichir();
}

export function afficherRecurrentes() {
  const zone = document.getElementById("liste-recurrentes");
  if (etat.recurrentes.length === 0) {
    zone.innerHTML = `<div class="mu">Aucune opération ni virement récurrent.</div>`;
    return;
  }
  zone.innerHTML = etat.recurrentes.map(r => {
    const note = r.note ? `<small>${echapper(r.note)}</small>` : "";
    const rythme = "Le " + r.jour + ", " + (FREQUENCES[r.frequence || 1] || "chaque mois");
    const boutons = `<button class="supprimer" data-rec-edit="${r.id}" aria-label="Modifier">${icone("crayon")}</button>
          <button class="supprimer" data-rec-supp="${r.id}" aria-label="Supprimer">${icone("croix")}</button>`;
    if (r.type === "virement") {
      const de = etat.comptes.find(c => c.id === r.depuisId);
      const vers = etat.comptes.find(c => c.id === r.versId);
      // Créé sur l'autre téléphone (compte « externe ») : c'est là-bas qu'il se modifie
      const deLAutre = [de, vers].some(c => c && c.type === "externe");
      return `
        <div class="op">
          <i class="pastille">${icone("echange")}</i>
          <div>${deLAutre ? "Versement" : "Virement"}<small>${rythme} · ${de ? echapper(de.nom) : "?"} → ${vers ? echapper(vers.nom) : "?"}</small>${note}</div>
          <span>${centimesVersEuros(r.montant)}</span>
          ${deLAutre ? "" : boutons}
        </div>`;
    }
    const compte = etat.comptes.find(c => c.id === r.compteId);
    const signe = r.sens === "revenu" ? "+" : "−";
    return `
      <div class="op">
        <i class="pastille">${iconeCategorie(r.categorie)}</i>
        <div>${nomCategorie(r.categorie)}<small>${rythme} · ${compte ? echapper(compte.nom) : "?"}</small>${note}</div>
        <span>${signe} ${centimesVersEuros(r.montant)}</span>
        ${boutons}
      </div>`;
  }).join("");
}

export function initRecurrences() {
  document.getElementById("carte-a-valider").addEventListener("click", (e) => {
    const id = e.target.dataset.rec;
    if (!id) return;
    const r = etat.recurrentes.find(x => x.id === id);
    const mois = e.target.dataset.mois;
    if (!r || dejaTraite(r, mois)) return;
    const act = e.target.dataset.act;
    if (act === "modifier") {
      ouvrirRecurrence(r, mois);
      return;
    }
    let repondre = null;
    if (act === "valider") {
      const date = dateEcheance(mois, r.jour);
      // Un récurrent « mois suivant » transmet sa marque à ce qu'il crée
      const suivant = r.pourMoisSuivant ? { pourMoisSuivant: true } : {};
      if (r.type === "virement") {
        etat.virements.push({
          ...nouvelleEcheance(r, mois), depuisId: r.depuisId, versId: r.versId,
          montant: r.montant, date: date, note: r.note || "", ...suivant
        });
        const nouveau = etat.virements[etat.virements.length - 1];
        repondre = () => repondreVirement(nouveau);
      } else {
        etat.operations.push({
          ...nouvelleEcheance(r, mois), compteId: r.compteId, sens: r.sens, montant: r.montant,
          date: date, categorie: r.categorie, note: r.note || "", ...suivant
        });
        const nouvelle = etat.operations[etat.operations.length - 1];
        repondre = () => repondreOperation(nouvelle);
      }
    }
    r.traites.push(mois);
    sauvegarder();
    rafraichir();
    if (repondre) repondre();
  });
  document.getElementById("liste-recurrentes").addEventListener("click", (e) => {
    const aModifier = e.target.dataset.recEdit;
    if (aModifier) {
      const r = etat.recurrentes.find(x => x.id === aModifier);
      if (!r) return;
      const erreur = ouvrirEditionRecurrence(r);
      if (erreur) montrerNotif(erreur);
      return;
    }
    const id = e.target.dataset.recSupp;
    if (!id) return;
    if (id === enEdition) fermerFenetre();
    supprimerAvecAnnulation("Opération récurrente supprimée", () => {
      etat.recurrentes = etat.recurrentes.filter(r => r.id !== id);
    });
  });
  document.getElementById("bouton-recurrence").addEventListener("click", enregistrerRecurrence);
  document.getElementById("annuler-recurrence").addEventListener("click", fermerFenetre);
  document.getElementById("nouvelle-recurrence").addEventListener("click", ouvrirNouvelleRecurrence);
  // Clic sur le fond sombre : on ferme, comme la fenêtre « + »
  document.getElementById("panneau-recurrence").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) fermerFenetre();
  });
  document.getElementById("rec-type").addEventListener("change", majChampsRecurrence);
  document.getElementById("rec-sens").addEventListener("change", majChampsRecurrence);
}
