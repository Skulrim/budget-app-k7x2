// Point d'entrée : branche les écouteurs de chaque module, puis démarre l'appli.

import { charger, incidentChargement } from "./noyau/etat.js";
import { brancherRendu } from "./rendu.js";
import { afficherAjustements, initAjustements } from "./ui/ajustements.js";
import { afficherAccueilDuMois, initBilan } from "./ui/bilan.js";
import { afficherBudgets, afficherBudgetsAccueil, initBudgets } from "./ui/budgets.js";
import { afficherCategories, initCategories } from "./ui/categories.js";
import { afficherComptes, afficherGestionComptes, afficherPatrimoine, initComptes, majChampVerse } from "./ui/comptes.js";
import { afficherBandeauLivrets, afficherMatelas, afficherMises, afficherObjectifs, afficherPlans, afficherProvisions, initEpargne } from "./ui/epargne.js";
import { afficherRepartition, afficherCourbeEpargne, afficherHistogrammeMois, initGraphiques } from "./ui/graphiques.js";
import { afficherPrevision, initPrevision } from "./ui/prevision.js";
import { afficherMouvements, initMouvements, remplirFiltresMouvements } from "./ui/mouvements.js";
import { afficherVue, initNavigation } from "./ui/navigation.js";
import { initNotifications } from "./ui/notifications.js";
import { afficherOngletsBanque, initOngletsBanque } from "./ui/ongletsBanque.js";
import { afficherOperations, initOperations } from "./ui/operations.js";
import { afficherBandeauPlacements, afficherBilanPlacements, afficherCourbeTotale, afficherCourbesPlacements, afficherValorisations, initPlacements } from "./ui/placements.js";
import { afficherAbonnements, afficherFlux, initFlux } from "./ui/flux.js";
import { initCourbes } from "./ui/courbe.js";
import { afficherProjection, initProjection } from "./ui/projectionPlacements.js";
import { afficherRappels, initRappels } from "./ui/rappels.js";
import { afficherAValider, afficherRecurrentes, initRecurrences } from "./ui/recurrences.js";
import { initSaisie } from "./ui/saisie.js";
import { initConnexion } from "./ui/connexion.js";
import { exporterSauvegarde, initSauvegarde } from "./ui/sauvegarde.js";
import { initSelecteurs, remplirChoixBudget, remplirChoixCategories, remplirChoixCategoriesRec, remplirChoixComptes } from "./ui/selecteurs.js";
import { appliquerTheme, initTheme, themeEnregistre } from "./ui/theme.js";
import { initNouvelleCategorie } from "./ui/nouvelleCategorie.js";
import { initCreation } from "./ui/creation.js";
import { initAide, ouvrirAideSiNouveau } from "./ui/aide.js";
import { afficherBadgeAccueil, initAccueil } from "./ui/accueil.js";
import { animerMontants } from "./ui/animations.js";
import { initPuces } from "./ui/puces.js";
import { afficherPointSemaine, initPointSemaine } from "./ui/pointSemaine.js";
import { initReponse } from "./ui/reponse.js";
import { afficherVerification, initVerification } from "./ui/verification.js";
import { afficherProchainsMois, initProchainsMois } from "./ui/prochainsMois.js";
import { initClavier } from "./ui/clavier.js";
import { initChoixIcone } from "./ui/choixIcone.js";

// Les écrans à redessiner à chaque changement, dans l'ordre d'origine
function rafraichir() {
  afficherOngletsBanque();
  afficherComptes();
  afficherOperations();
  afficherBudgets();
  afficherBudgetsAccueil();
  afficherPrevision();
  afficherValorisations();
  afficherBandeauPlacements();
  afficherCourbeTotale();
  afficherProjection();
  afficherBilanPlacements();
  afficherCourbesPlacements();
  afficherPatrimoine();
  afficherGestionComptes();
  afficherAjustements();
  afficherMatelas();
  afficherProvisions();
  afficherBandeauLivrets();
  afficherObjectifs();
  afficherMises();
  afficherPointSemaine();
  afficherAccueilDuMois();
  afficherCategories();
  afficherPlans();
  afficherRappels();
  remplirFiltresMouvements();
  afficherMouvements();
  afficherAValider();
  afficherRecurrentes();
  remplirChoixCategoriesRec();
  afficherRepartition();
  afficherCourbeEpargne();
  afficherFlux();
  afficherAbonnements();
  afficherHistogrammeMois();
  afficherVerification();
  afficherProchainsMois();
  afficherBadgeAccueil();
  animerMontants();
}

// Données locales illisibles au démarrage : on prévient, une fois l'écran affiché
const TEXTES_INCIDENT = {
  "illisible": "Les données enregistrées sur cet appareil étaient illisibles.\n\n"
    + "Une copie intacte a été mise de côté dans le navigateur, sans être modifiée.\n\n"
    + "L'appli repart de zéro : si tu es connecté, tes données reviennent du cloud. "
    + "Sinon, importe ta dernière sauvegarde (Réglages).",
  "copie-impossible": "Les données enregistrées sur cet appareil sont illisibles, et l'espace manque pour en garder une copie.\n\n"
    + "Pour ne pas les écraser, plus rien n'est enregistré sur cet appareil. "
    + "Libère de l'espace (ou importe ta dernière sauvegarde), puis recharge.",
  "stockage-inaccessible": "Le navigateur refuse l'accès au stockage de l'appli (navigation privée ?).\n\n"
    + "Rien ne sera enregistré sur cet appareil pendant cette session."
};

function signalerIncident() {
  const incident = incidentChargement();
  if (!incident) return;
  setTimeout(() => alert(TEXTES_INCIDENT[incident.raison] || TEXTES_INCIDENT.illisible), 300);
}

function rafraichirTout() {
  remplirChoixCategories();
  remplirChoixBudget();
  rafraichir();
}

// Les autres modules appellent rafraichir() via rendu.js, sans connaître les écrans
brancherRendu({ rafraichir, rafraichirTout });

// Les données locales sont chargées EN PREMIER, avant que la synchronisation ne démarre :
// si une erreur survenait plus loin, l'appli ne pourrait pas écraser tes données par un état vide.
charger();
signalerIncident(); // juste après le chargement : même si la suite du démarrage échouait

initNavigation();
initChoixIcone();
initAjustements();
initTheme();
initSelecteurs();
initNouvelleCategorie();
initCreation();
initComptes();
initBudgets();
initCategories();
initEpargne();
initPlacements();
initCourbes();
initFlux();
initProjection();
initSaisie();
initPuces();
initOperations();
initOngletsBanque();
initNotifications();
initBilan();
initRappels(exporterSauvegarde);
initSauvegarde();
initConnexion();
initMouvements();
initRecurrences();
initGraphiques();
initPrevision();
initVerification();
initPointSemaine();
initReponse();
initProchainsMois();
initAide();
initAccueil();
initClavier();

// Démarrage
appliquerTheme(themeEnregistre());
remplirChoixComptes();
remplirChoixCategories();
majChampVerse();
remplirChoixBudget();
rafraichir();
afficherVue("accueil");
ouvrirAideSiNouveau();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("../sw.js", import.meta.url));
}