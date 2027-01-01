const VERSION = "budget-v43";
const FICHIERS = [
  "./", "./index.html", "./style.css", "./bureau.css", "./manifest.json",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
  "./js/main.js",
  "./js/noyau/bilan.js",
  "./js/noyau/categories.js",
  "./js/noyau/comptes.js",
  "./js/noyau/dates.js",
  "./js/noyau/epargne.js",
  "./js/noyau/adoption.js",
  "./js/noyau/espaces.js",
  "./js/noyau/etat.js",
  "./js/noyau/flux.js",
  "./js/noyau/fusion.js",
  "./js/noyau/historique.js",
  "./js/noyau/icones.js",
  "./js/noyau/operations.js",
  "./js/noyau/patrimoine.js",
  "./js/noyau/placements.js",
  "./js/noyau/pointage.js",
  "./js/noyau/pointSemaine.js",
  "./js/noyau/prevision.js",
  "./js/noyau/projection.js",
  "./js/noyau/previsionBudgets.js",
  "./js/noyau/outils.js",
  "./js/noyau/rappels.js",
  "./js/noyau/recurrences.js",
  "./js/noyau/reponse.js",
  "./js/noyau/validation.js",
  "./js/rendu.js",
  "./js/synchro/auth.js",
  "./js/synchro/cloud.js",
  "./js/synchro/config.js",
  "./js/ui/ajustements.js",
  "./js/ui/animations.js",
  "./js/ui/aide.js",
  "./js/ui/accueil.js",
  "./js/ui/bilan.js",
  "./js/ui/budgets.js",
  "./js/ui/categories.js",
  "./js/ui/choixIcone.js",
  "./js/ui/clavier.js",
  "./js/ui/comptes.js",
  "./js/ui/connexion.js",
  "./js/ui/ongletsBanque.js",
  "./js/ui/courbe.js",
  "./js/ui/creation.js",
  "./js/ui/epargne.js",
  "./js/ui/flux.js",
  "./js/ui/graphiques.js",
  "./js/ui/historique.js",
  "./js/ui/mouvements.js",
  "./js/ui/navigation.js",
  "./js/ui/notifications.js",
  "./js/ui/nouvelleCategorie.js",
  "./js/ui/operations.js",
  "./js/ui/placements.js",
  "./js/ui/pointSemaine.js",
  "./js/ui/prevision.js",
  "./js/ui/moisAVenir.js",
  "./js/ui/rappels.js",
  "./js/ui/recurrences.js",
  "./js/ui/reponse.js",
  "./js/ui/saisie.js",
  "./js/ui/sauvegarde.js",
  "./js/ui/selecteurs.js",
  "./js/ui/theme.js",
  "./js/ui/verification.js",
  "./js/ui/projectionPlacements.js",
  "./js/ui/puces.js"
];

// Réseau lent : au-delà de ce délai, on se sert de la copie gardée sur l'appareil
const DELAI_PAGE = 3000;
const DELAI_FICHIER = 6000;

// Pages ouvertes depuis la copie : leurs fichiers en viennent aussi, pour ne pas mélanger deux versions
const pagesHorsLigne = new Set();

self.addEventListener("install", (e) => {
  // La copie est faite ici, en une fois : ses fichiers sont toujours tous de la même version.
  // « reload » : les fichiers viennent du site, pas d'une ancienne copie du navigateur
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(noms =>
    Promise.all(noms.filter(n => n !== VERSION).map(n => caches.delete(n)))));
  self.clients.claim();
});

async function repondre(e) {
  const page = e.request.mode === "navigate";
  if (!page && pagesHorsLigne.has(e.clientId)) {
    const copie = await caches.match(e.request);
    if (copie) return copie;
  }
  const reseau = fetch(e.request, { cache: "no-cache" });
  const delai = new Promise(fin => setTimeout(fin, page ? DELAI_PAGE : DELAI_FICHIER));
  const rapide = await Promise.race([reseau, delai]).catch(() => null);
  if (rapide) return rapide;
  const copie = await caches.match(e.request, { ignoreSearch: page });
  if (!copie) return reseau.catch(() => Response.error()); // rien sur l'appareil : on attend le réseau
  reseau.catch(() => {});
  if (page) pagesHorsLigne.add(e.resultingClientId);
  return copie;
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  if (!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(repondre(e));
});
