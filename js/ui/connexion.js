// Réglages : connexion au compte de synchronisation et état de la synchronisation.

import { effacerDonneesLocales } from "../noyau/etat.js";
import { echapper } from "../noyau/outils.js";
import { rafraichirTout } from "../rendu.js";
import { connecter, deconnecter, demarrerAuth, estConfigure, utilisateur } from "../synchro/auth.js";
import { arreterCloud, demarrerCloud, envoyerMaintenant, oublierCompteDeLAppareil, relancer } from "../synchro/cloud.js";
import { exporterSauvegarde } from "./sauvegarde.js";
import { remplirChoixCategories, remplirChoixComptes } from "./selecteurs.js";

let texteCloud = "";
let codeCloud = "";

const TEXTES_CLOUD = {
  "synchro": "Synchronisation en cours…",
  "hors-ligne": "Hors connexion : tes changements seront envoyés plus tard.",
  "refus": "Accès refusé : vérifie que les règles de sécurité Firestore sont publiées (et que ton compte y figure).",
  "erreur": "Erreur de synchronisation : vérifie que la base Firestore est créée, puis réessaie.",
  "autre-compte": "Cet appareil contient les données d'un autre compte : synchronisation désactivée pour ne pas les mélanger.",
  "commun-refuse": "Espace commun non rejoint : les données du commun restent locales sur cet appareil."
};

function messageErreur(e) {
  const code = e && e.code ? e.code : "";
  if (code === "auth/network-request-failed" || e instanceof TypeError || !navigator.onLine) {
    return "Pas de connexion internet";
  }
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) {
    return "E-mail ou mot de passe incorrect";
  }
  if (code === "auth/too-many-requests") return "Trop d'essais : réessaie dans quelques minutes";
  return "Connexion impossible";
}

// Pour les écrans dont les données sont partagées : { ok, texte }
export function etatSynchro() {
  if (!estConfigure() || !utilisateur()) return { ok: false, texte: "Non connecté : rien n'est partagé avec l'autre téléphone." };
  return { ok: codeCloud === "ok" || codeCloud === "synchro", texte: texteCloud };
}

export function afficherConnexion() {
  const statut = document.getElementById("statut-synchro");
  const formulaire = document.getElementById("formulaire-connexion");
  const bloc = document.getElementById("bloc-deconnexion");
  const autreCompte = document.getElementById("bloc-autre-compte");
  const u = utilisateur();
  formulaire.hidden = true;
  bloc.hidden = true;
  autreCompte.hidden = true;
  if (!estConfigure()) {
    statut.textContent = "Synchronisation non configurée (valeurs Firebase manquantes dans js/synchro/config.js).";
  } else if (u) {
    statut.innerHTML = "Connecté : <b>" + echapper(u.email) + "</b>"
      + (texteCloud ? "<br>" + echapper(texteCloud) : "");
    bloc.hidden = false;
    autreCompte.hidden = codeCloud !== "autre-compte";
  } else {
    statut.textContent = "Non connecté : l'appli fonctionne en local sur cet appareil.";
    formulaire.hidden = false;
  }
}

function surStatutCloud(code) {
  codeCloud = code;
  if (code === "ok") {
    texteCloud = "Synchronisé à " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  } else {
    texteCloud = TEXTES_CLOUD[code] || "";
  }
  afficherConnexion();
  document.dispatchEvent(new CustomEvent("synchro"));
}

// Des données venues du cloud ont été appliquées : on redessine tout
function surMiseAJour() {
  remplirChoixComptes();
  remplirChoixCategories();
  rafraichirTout();
}

function surChangementAuth(u) {
  if (u) {
    demarrerCloud({ uid: u.uid, email: u.email }, {
      statut: surStatutCloud,
      miseAJour: surMiseAJour,
      confirmer: (texte) => confirm(texte),
      alerte: (texte) => alert(texte)
    }).catch(() => surStatutCloud("erreur"));
  } else {
    arreterCloud();
    texteCloud = "";
    codeCloud = "";
  }
  afficherConnexion();
}

async function seConnecter() {
  const email = document.getElementById("connexion-email").value.trim();
  const mdp = document.getElementById("connexion-mdp").value;
  const message = document.getElementById("message-connexion");
  if (email === "" || mdp === "") {
    message.textContent = "Saisis ton e-mail et ton mot de passe";
    return;
  }
  message.textContent = "Connexion…";
  try {
    await connecter(email, mdp);
    message.textContent = "";
    document.getElementById("connexion-mdp").value = "";
  } catch (e) {
    message.textContent = messageErreur(e);
  }
}

// L'appareil contient les données d'un autre compte : on les met de côté, on oublie le lien
// avec cet ancien compte, puis on recharge. Le compte connecté repart alors de son propre cloud.
function changerDeCompte() {
  const u = utilisateur();
  if (!u || codeCloud !== "autre-compte") return;
  if (!confirm("Effacer de cet appareil les données de l'autre compte et utiliser " + u.email + " ?\n\n"
      + "Elles restent dans le cloud de l'autre compte, et une copie est gardée sur l'appareil. "
      + "Les modifications pas encore synchronisées ne seront pas dans le cloud : "
      + "si tu as un doute, annule et exporte d'abord une sauvegarde.")) return;
  if (!effacerDonneesLocales(false)) {
    if (!confirm("Impossible de garder une copie sur l'appareil (espace insuffisant).\n\n"
        + "Effacer quand même, sans copie ? Annule pour exporter d'abord une sauvegarde.")) return;
    if (!effacerDonneesLocales(true)) {
      alert("Effacement impossible : le navigateur refuse l'accès au stockage.");
      return;
    }
  }
  oublierCompteDeLAppareil();
  location.reload();
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initConnexion() {
  document.getElementById("bouton-connexion").addEventListener("click", seConnecter);
  document.getElementById("connexion-mdp").addEventListener("keydown", (e) => {
    if (e.key === "Enter") seConnecter();
  });
  document.getElementById("bouton-export-autre-compte").addEventListener("click", exporterSauvegarde);
  document.getElementById("bouton-changer-compte").addEventListener("click", changerDeCompte);
  document.getElementById("bouton-deconnexion").addEventListener("click", () => {
    deconnecter().catch(() => {});
  });
  window.addEventListener("online", () => relancer(true));
  let cacheeDepuis = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cacheeDepuis = Date.now();
      envoyerMaintenant();
    } else {
      relancer(Date.now() - cacheeDepuis > 10000);
    }
  });
  if (!estConfigure()) {
    afficherConnexion();
    return;
  }
  document.getElementById("statut-synchro").textContent = "Vérification de la connexion…";
  demarrerAuth(surChangementAuth).catch(() => {
    document.getElementById("statut-synchro").textContent = "Hors connexion : l'appli fonctionne en local.";
  });
}
