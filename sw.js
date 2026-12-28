const VERSION = "budget-v39";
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
  "./js/ui/mouvements.js",
  "./js/ui/navigation.js",
  "./js/ui/notifications.js",
  "./js/ui/nouvelleCategorie.js",
  "./js/ui/operations.js",
  "./js/ui/placements.js",
  "./js/ui/pointSemaine.js",
  "./js/ui/prevision.js",
  "./js/ui/prochainsMois.js",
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

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(noms =>
    Promise.all(noms.filter(n => n !== VERSION).map(n => caches.delete(n)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  if (!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then(rep => {
        if (rep.ok) {
          const copie = rep.clone();
          caches.open(VERSION).then(c => c.put(e.request, copie));
        }
        return rep;
      })
      .catch(() => caches.match(e.request).then(rep => rep || Response.error()))
  );
});