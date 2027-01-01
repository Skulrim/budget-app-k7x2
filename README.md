# budget-app-k7x2

Appli de budget personnelle et de couple : comptes perso, compte commun, livrets et placements.
Elle fonctionne dans le navigateur et s'installe sur l'écran d'accueil du téléphone ou sur un ordinateur (PWA), même hors connexion.

En ligne : https://skulrim.github.io/budget-app-k7x2/

## Ce que fait l'appli

- **Saisie rapide** (bouton +) : dépenses, revenus et virements, avec catégories en puces.
- **Récurrents** : loyer, salaire, abonnements, virements… à valider chaque mois (ou trimestre, semestre, année).
- **Prévision de fin de mois**, budgets par catégorie, calendrier de l'année en touchant le nom du mois (mois passés et prévision des douze prochains, avec simulation de dépenses).
- **Épargne** : historique de chaque compte avec le solde après chaque ligne, livrets, placements (PEA, assurance vie) avec courbes et projection, matelas de sécurité (en mois de dépenses perso), objectifs d'achat, provisions pour les dépenses rares.
- **Analyse** : ce qu'on garde chaque mois, trajet de l'argent, évolution, coût des abonnements.
- **Synchronisation** entre appareils et avec l'autre personne du foyer.
- **Sauvegarde** : export / import JSON, export CSV des mouvements pour Excel.

## Organisation du code

Pas de compilation ni de dépendance : HTML, CSS et modules JavaScript servis tels quels.

| Dossier | Rôle |
|---|---|
| `index.html`, `style.css` | La page et son apparence |
| `bureau.css` | Ce qui change sur ordinateur (à partir de 960 px de large) ; le téléphone ne l'utilise pas |
| `js/main.js`, `js/rendu.js` | Démarrage et rafraîchissement de l'affichage |
| `js/noyau/` | Règles de calcul et données, **sans accès à la page** (soldes, prévisions, fusion, contrôle des données) |
| `js/ui/` | Chaque écran ou fenêtre de l'appli |
| `js/synchro/` | Connexion Google et synchronisation Firestore |
| `sw.js` | Service worker : fonctionnement hors connexion |
| `tests.html`, `js/tests.js` | Tests automatiques des règles de calcul |
| `firestore.rules` | Règles de sécurité Firestore recommandées |

### Données

Tout est stocké dans le navigateur (`localStorage`, clé `budget-etat-v1`). Les montants sont en **centimes** (entiers), les dates en `AAAA-MM-JJ`.

### Synchronisation

- Deux espaces Firestore : `users/{uid}/records` (privé) et `foyers/maison/records` (partagé par les deux comptes du foyer).
- Un enregistrement = un document `liste~clé`. Pour chacun, **la version la plus récente l'emporte** ; une suppression laisse une trace pour ne pas ressusciter ailleurs.
- Un virement perso → commun est partagé sous forme anonymisée (le compte perso et la note ne quittent pas l'espace privé).
- L'heure de l'appareil est comparée à celle du serveur, et corrigée si elle est décalée de plus d'une minute.
- Tout document reçu du cloud est contrôlé avant d'entrer dans les données locales.

## Mettre à jour l'appli en ligne

1. Modifier les fichiers.
2. **Augmenter le numéro de version** en haut de `sw.js` (`budget-vNN`) : sans ça, les téléphones peuvent garder l'ancienne version.
3. Ouvrir `tests.html` (en local ou en ligne) et vérifier que tous les tests passent.
4. Commit puis push sur `main` : GitHub Pages republie le site en une à deux minutes.

## Tester en local

Servir le dossier avec un petit serveur web (les modules JavaScript ne fonctionnent pas en ouvrant le fichier directement), par exemple :

```
python -m http.server 8765
```

Puis ouvrir http://localhost:8765/ (l'appli) ou http://localhost:8765/tests.html (les tests).
La page de tests ne peut rien écrire dans le stockage du navigateur : elle ne touche jamais aux données.

## Sécurité

La configuration Firebase de `js/synchro/config.js` est publique par nature (elle est envoyée à chaque navigateur).
La protection des données repose sur les **règles Firestore** : voir `firestore.rules`, à copier dans la console Firebase
(Firestore Database → Règles) en remplaçant les deux identifiants par ceux des comptes du foyer (Authentication → Utilisateurs).
Il est aussi conseillé de restreindre la clé d'API au domaine du site dans la console Google Cloud.
