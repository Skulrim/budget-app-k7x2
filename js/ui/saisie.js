// Panneau « + » : saisie et modification d'opérations et de virements.

import { aujourdhui, ajouterMois, dateValide } from "../noyau/dates.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { eurosVersCentimes, nouvelEnregistrement } from "../noyau/outils.js";
import { FREQUENCES, dejaTraite, nouvelleEcheance } from "../noyau/recurrences.js";
import { rafraichir } from "../rendu.js";
import { montrerNotif, supprimerAvecAnnulation } from "./notifications.js";
import { repondreOperation, repondreVirement } from "./reponse.js";
import { remplirChoixCategories } from "./selecteurs.js";

// État partagé du panneau « + » : quel élément est en cours de modification ?
// (un objet, car un module ne peut pas réaffecter une variable importée)
// compteImpose : la saisie est ouverte pour un compte précis, à ne pas remplacer par le dernier utilisé
export const edition = { operation: null, virement: null, recurrence: null, compteImpose: false };

// Si on valide un récurrent « mois suivant » depuis ce panneau, ce qu'on crée porte la même marque
function marqueMoisSuivant() {
  if (!edition.recurrence) return {};
  const r = etat.recurrentes.find(x => x.id === edition.recurrence.id);
  return r && r.pourMoisSuivant ? { pourMoisSuivant: true } : {};
}

// Récurrent validé sur l'autre téléphone pendant que la fenêtre était ouverte : on n'écrit rien de plus
function valideEntreTemps() {
  const r = edition.recurrence && etat.recurrentes.find(x => x.id === edition.recurrence.id);
  if (!r || !dejaTraite(r, edition.recurrence.mois)) return false;
  document.getElementById("panneau-saisie").hidden = true;
  preparerSaisie();
  montrerNotif("Déjà validé sur l'autre téléphone");
  return true;
}

// Mouvement supprimé sur l'autre téléphone pendant qu'on le modifiait : on le dit, et rien n'est écrit
function supprimeEntreTemps() {
  const { operation, virement } = edition;
  if (operation ? etat.operations.some(x => x.id === operation)
    : !virement || etat.virements.some(x => x.id === virement)) return false;
  document.getElementById("panneau-saisie").hidden = true;
  preparerSaisie();
  montrerNotif("Supprimé sur l'autre téléphone entre-temps : rien n'a été modifié");
  return true;
}

// Identifiant de la nouvelle écriture : celui de l'échéance si on valide un récurrent
function identite(prefixe, type) {
  const r = edition.recurrence && etat.recurrentes.find(x => x.id === edition.recurrence.id);
  return r && (r.type === "virement") === (type === "virement")
    ? nouvelleEcheance(r, edition.recurrence.mois) : nouvelEnregistrement(prefixe);
}

function ajouterVirement() {
  if (valideEntreTemps() || supprimeEntreTemps()) return;
  const montant = eurosVersCentimes(document.getElementById("virement-montant").value);
  const date = document.getElementById("date-virement").value;
  const depuis = document.getElementById("virement-depuis").value;
  const vers = document.getElementById("virement-vers").value;
  const message = document.getElementById("message-virement");
  if (isNaN(montant) || montant <= 0) {
    message.textContent = "Montant invalide";
    return;
  }
  if (!dateValide(date)) {
    message.textContent = "Date invalide (pas dans le futur)";
    return;
  }
  if (depuis === vers) {
    message.textContent = "Choisis deux comptes différents";
    return;
  }
  message.textContent = "";
  const champs = {
    depuisId: depuis,
    versId: vers,
    montant: montant,
    date: date,
    note: document.getElementById("note-virement").value.trim().slice(0, 80),
    ...marqueMoisSuivant()
  };
  if (edition.virement) {
    const v = etat.virements.find(x => x.id === edition.virement);
    Object.assign(v, champs);
  } else {
    etat.virements.push({ ...identite("v", "virement"), ...champs });
  }
  marquerRecurrenceTraitee();
  const nouveau = edition.virement ? null : etat.virements[etat.virements.length - 1];
  edition.virement = null;
  document.getElementById("virement-montant").value = "";
  document.getElementById("panneau-saisie").hidden = true;
  sauvegarder();
  rafraichir();
  if (nouveau) repondreVirement(nouveau);
}

function ouvrirEditionVirement(id) {
  const v = etat.virements.find(x => x.id === id);
  if (!v) return;
  const depuis = document.getElementById("virement-depuis");
  const vers = document.getElementById("virement-vers");
  depuis.value = v.depuisId;
  vers.value = v.versId;
  if (depuis.value !== v.depuisId || vers.value !== v.versId) {
    montrerNotif("Un des comptes est archivé : réactive-le pour modifier ce virement.");
    return;
  }
  preparerSaisie();
  edition.virement = id;
  document.getElementById("supprimer-edition").hidden = false;
  afficherFormulaire("virement");
  document.getElementById("virement-montant").value = (v.montant / 100).toFixed(2).replace(".", ",");
  document.getElementById("date-virement").value = v.date;
  document.getElementById("note-virement").value = v.note || "";
  document.getElementById("bouton-virement").textContent = "Enregistrer la modification";
  document.getElementById("titre-edition").textContent = "Modifier le virement";
  document.getElementById("titre-edition").hidden = false;
  document.getElementById("annuler-edition").hidden = false;
  document.querySelector("#panneau-saisie .bascule").hidden = true;
  document.getElementById("panneau-saisie").hidden = false;
}

export function preparerSaisie() {
  edition.compteImpose = false;
  edition.operation = null;
  edition.virement = null;
  edition.recurrence = null;
  for (const id of ["date-operation", "date-virement"]) {
    const champ = document.getElementById(id);
    champ.value = aujourdhui();
    champ.max = aujourdhui();
  }
  document.getElementById("montant").value = "";
  document.getElementById("virement-montant").value = "";
  document.getElementById("note-operation").value = "";
  document.getElementById("note-virement").value = "";
  document.getElementById("message").textContent = "";
  document.getElementById("message-virement").textContent = "";
  document.getElementById("bouton-ajouter").textContent = "Ajouter";
  document.getElementById("bouton-virement").textContent = "Virer";
  document.getElementById("titre-edition").textContent = "Modifier l'opération";
  document.getElementById("annuler-edition").hidden = true;
  document.getElementById("titre-edition").hidden = true;
  document.getElementById("supprimer-edition").hidden = true;
  document.querySelector("#panneau-saisie .bascule").hidden = false;
  document.getElementById("repeter").value = "0";
}

function marquerRecurrenceTraitee() {
  if (!edition.recurrence) return;
  const r = etat.recurrentes.find(x => x.id === edition.recurrence.id);
  if (r && !r.traites.includes(edition.recurrence.mois)) {
    r.traites.push(edition.recurrence.mois);
  }
  edition.recurrence = null;
}

function ajouterOperation() {
  if (valideEntreTemps() || supprimeEntreTemps()) return;
  const montant = eurosVersCentimes(document.getElementById("montant").value);
  const date = document.getElementById("date-operation").value;
  const compteId = document.getElementById("choix-compte").value;
  const message = document.getElementById("message");
  if (isNaN(montant) || montant <= 0) {
    message.textContent = "Montant invalide";
    return;
  }
  if (!dateValide(date)) {
    message.textContent = "Date invalide (pas dans le futur)";
    return;
  }
  if (!compteId) {
    message.textContent = "Crée d'abord un compte (Réglages)";
    return;
  }
  if (!document.getElementById("choix-categorie").value) {
    message.textContent = "Choisis une catégorie";
    return;
  }
  message.textContent = "";
  const champs = {
    compteId: compteId,
    sens: document.getElementById("choix-sens").value,
    montant: montant,
    date: date,
    categorie: document.getElementById("choix-categorie").value,
    note: document.getElementById("note-operation").value.trim().slice(0, 80),
    ...marqueMoisSuivant()
  };
  const frequence = Number(document.getElementById("repeter").value);
  let nouvelle = null, enPlus = "";
  if (edition.operation) {
    const op = etat.operations.find(o => o.id === edition.operation);
    Object.assign(op, champs);
  } else {
    nouvelle = { ...identite("o", "operation"), ...champs };
    etat.operations.push(nouvelle);
    if (frequence > 0) {
      // L'opération du jour est déjà saisie : le récurrent démarre à la prochaine échéance
      const jour = Number(date.slice(8, 10));
      etat.recurrentes.push({
        ...nouvelEnregistrement("r"),
        compteId: champs.compteId, sens: champs.sens, categorie: champs.categorie,
        montant: champs.montant, jour: jour, note: champs.note,
        frequence: frequence, debut: ajouterMois(date.slice(0, 7), frequence),
        pourMoisSuivant: false, traites: []
      });
      enPlus = "Récurrent créé : " + FREQUENCES[frequence] + ", le " + jour;
    }
  }
  marquerRecurrenceTraitee();
  edition.operation = null;
  document.getElementById("montant").value = "";
  document.getElementById("panneau-saisie").hidden = true;
  sauvegarder();
  rafraichir();
  if (nouvelle) repondreOperation(nouvelle, enPlus);
}

function ouvrirEdition(id) {
  const op = etat.operations.find(o => o.id === id);
  if (!op) return;
  const choixCompte = document.getElementById("choix-compte");
  choixCompte.value = op.compteId;
  if (choixCompte.value !== op.compteId) {
    montrerNotif("Ce compte est archivé : réactive-le pour modifier cette opération.");
    return;
  }
  preparerSaisie();
  edition.operation = id;
  document.getElementById("supprimer-edition").hidden = false;
  afficherFormulaire("operation");
  document.getElementById("montant").value = (op.montant / 100).toFixed(2).replace(".", ",");
  document.getElementById("date-operation").value = op.date;
  document.getElementById("choix-sens").value = op.sens;
  remplirChoixCategories();
  document.getElementById("choix-categorie").value = op.categorie;
  document.getElementById("note-operation").value = op.note || "";
  document.getElementById("bouton-ajouter").textContent = "Enregistrer la modification";
  document.getElementById("annuler-edition").hidden = false;
  document.getElementById("titre-edition").hidden = false;
  document.querySelector("#panneau-saisie .bascule").hidden = true;
  document.getElementById("panneau-saisie").hidden = false;
}

// Nouvelle opération déjà remplie (ex. un montant vu à la banque et absent de l'appli)
export function ouvrirSaisiePreremplie({ compteId, montant, sens, date }) {
  preparerSaisie();
  if (date && dateValide(date)) document.getElementById("date-operation").value = date;
  afficherFormulaire("operation");
  document.getElementById("choix-compte").value = compteId;
  edition.compteImpose = true;
  document.getElementById("choix-sens").value = sens;
  remplirChoixCategories();
  // Ligne oubliée : on ne sait souvent plus d'où elle vient. « Autre », sauf si cette catégorie a été supprimée
  const categorie = document.getElementById("choix-categorie");
  const autre = sens === "revenu" ? "autre-revenu" : "autre";
  if ([...categorie.options].some(o => o.value === autre)) categorie.value = autre;
  document.getElementById("montant").value = (montant / 100).toFixed(2).replace(".", ",");
  document.getElementById("panneau-saisie").hidden = false;
}

export function cliquerEdition(e) {
  if (e.target.closest("button")) return; // croix de suppression
  const op = e.target.closest("[data-edit]");
  if (op) {
    ouvrirEdition(op.dataset.edit);
    return;
  }
  const vir = e.target.closest("[data-edit-virement]");
  if (vir) ouvrirEditionVirement(vir.dataset.editVirement);
}

export function afficherFormulaire(nom) {
  document.getElementById("formulaire-operation").hidden = (nom !== "operation");
  document.getElementById("formulaire-virement").hidden = (nom !== "virement");
  document.getElementById("onglet-operation").classList.toggle("actif", nom === "operation");
  document.getElementById("onglet-virement").classList.toggle("actif", nom === "virement");
  // « Répéter » : seulement pour une nouvelle opération (pas en modification, ni en validation d'un récurrent)
  document.getElementById("ligne-repeter").hidden = Boolean(edition.operation || edition.recurrence);
}

// Supprime l'opération ou le virement ouvert dans la fenêtre (avec « Annuler » pendant quelques secondes)
function supprimerEdition() {
  const { operation, virement } = edition;
  document.getElementById("panneau-saisie").hidden = true;
  preparerSaisie();
  if (operation) {
    supprimerAvecAnnulation("Opération supprimée", () => {
      etat.operations = etat.operations.filter(o => o.id !== operation);
    });
  } else if (virement) {
    supprimerAvecAnnulation("Virement supprimé", () => {
      etat.virements = etat.virements.filter(v => v.id !== virement);
    });
  }
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initSaisie() {
  document.getElementById("supprimer-edition").addEventListener("click", supprimerEdition);
  document.getElementById("annuler-edition").addEventListener("click", () => {
    document.getElementById("panneau-saisie").hidden = true;
    preparerSaisie();
  });
  document.getElementById("bouton-plus").addEventListener("click", () => {
    preparerSaisie();
    afficherFormulaire("operation");
    document.getElementById("panneau-saisie").hidden = false;
  });
  document.getElementById("fermer-saisie").addEventListener("click", () => {
    document.getElementById("panneau-saisie").hidden = true;
    preparerSaisie();
  });
  document.getElementById("panneau-saisie").addEventListener("click", (e) => {
    if (e.target !== e.currentTarget) return;
    document.getElementById("panneau-saisie").hidden = true;
    preparerSaisie();
  });
  document.getElementById("onglet-operation").addEventListener("click", () => afficherFormulaire("operation"));
  document.getElementById("onglet-virement").addEventListener("click", () => afficherFormulaire("virement"));
  document.getElementById("bouton-ajouter").addEventListener("click", ajouterOperation);
  document.getElementById("bouton-virement").addEventListener("click", ajouterVirement);
}
