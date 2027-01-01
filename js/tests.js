// Tests automatiques des règles de calcul et de synchronisation (page tests.html).
// Ils travaillent sur l'état en mémoire ; tests.html bloque toute écriture dans le stockage.

import { moisDeLAnnee } from "./noyau/bilan.js";
import { nomBrutCategorie, nomCategorie } from "./noyau/categories.js";
import { calculerSolde, netVerse, porteeDuCompte, valeurPlacementAu } from "./noyau/comptes.js";
import { ajouterMois, ecartMois, jourLisible, moisCourant, moisDecale } from "./noyau/dates.js";
import { cleDe, etat, migrerCreeLe, sauvegarder } from "./noyau/etat.js";
import { chargesFixes, fluxDuMois, trajet } from "./noyau/flux.js";
import { documentsAEnvoyer, fusionnerDistant } from "./noyau/fusion.js";
import { historiqueCompte } from "./noyau/historique.js";
import { ICONES_CATEGORIE, enDessin, iconeEmoji, nomIcone } from "./noyau/icones.js";
import { comparaisonMoisPrecedent, depenseDuMois, depensesMensuelles, depensesParCategorie, entreesPour, partDuCommunEstimee } from "./noyau/operations.js";
import { correspondAuMontant, eurosVersCentimes } from "./noyau/outils.js";
import { bilanAnnuel, seriePlacement } from "./noyau/placements.js";
import { choisirPeriode, periodesUtiles, projeterPlacements, serieTotale, totauxAu, variationEpargne } from "./noyau/patrimoine.js";
import { comparerSolde, dernierControle, montantsDuTexte, mouvementsDuCompte, noterControle, pistesEcart, pointer, rapprocher, rapprocherAjouts } from "./noyau/pointage.js";
import { enregistrerPoint, serieDePoints } from "./noyau/pointSemaine.js";
import { calculerPrevision, resteFinDeMois } from "./noyau/prevision.js";
import { recurrentsAVenir } from "./noyau/previsionBudgets.js";
import { projeter } from "./noyau/projection.js";
import { aValider, dejaTraite, nouvelleEcheance, prochaineEcheance, provisions } from "./noyau/recurrences.js";
import { reponseOperation, reponseVirement } from "./noyau/reponse.js";
import { enregistrementValide } from "./noyau/validation.js";

const resultats = [];
let groupe = "";

function section(nom) {
  groupe = nom;
}

function test(nom, fonction) {
  try {
    fonction();
    resultats.push({ groupe, nom, ok: true });
  } catch (e) {
    resultats.push({ groupe, nom, ok: false, detail: e.message });
  }
}

function egal(obtenu, attendu, quoi = "") {
  const a = JSON.stringify(obtenu), b = JSON.stringify(attendu);
  if (a !== b) throw new Error((quoi ? quoi + " : " : "") + "obtenu " + a + ", attendu " + b);
}

function vrai(valeur, quoi) {
  if (!valeur) throw new Error(quoi || "condition fausse");
}

// État de départ de chaque test : deux comptes perso, un commun, un livret, un PEA
const LISTES = ["comptes", "operations", "virements", "valorisations", "recurrentes", "budgets",
  "objectifs", "misesDeCote", "plansEpargne", "ajustements", "suppressions", "exclusions"];
function repartir() {
  for (const l of LISTES) etat[l] = [];
  etat.coches = [];
  etat.controles = [];
  etat.comptes = [
    { id: "cperso", nom: "Courant", type: "courant", proprietaire: "perso", soldeDepart: 100000, verseDepart: 0, creeLe: 1, modifieLe: 1 },
    { id: "ccommun", nom: "Commun", type: "courant", proprietaire: "commun", soldeDepart: 50000, verseDepart: 0, creeLe: 1, modifieLe: 1 },
    { id: "clivret", nom: "Livret", type: "livret", proprietaire: "perso", soldeDepart: 300000, verseDepart: 0, creeLe: 1, modifieLe: 1 },
    { id: "cpea", nom: "PEA", type: "pea", proprietaire: "perso", soldeDepart: 0, verseDepart: 0, creeLe: 1, modifieLe: 1 }
  ];
}

function op(id, compteId, sens, montant, date, categorie = "autre") {
  return { id, creeLe: 1, modifieLe: 1, compteId, sens, montant, date, categorie, note: "" };
}

function vir(id, depuisId, versId, montant, date) {
  return { id, creeLe: 1, modifieLe: 1, depuisId, versId, montant, date, note: "" };
}

// ===== Montants et dates =====
section("Montants et dates");
test("Saisie d'un montant en euros → centimes", () => {
  egal(eurosVersCentimes("12,5"), 1250);
  egal(eurosVersCentimes("1 200,99"), 120099);
  vrai(isNaN(eurosVersCentimes("abc")), "texte refusé");
});
test("Recherche par montant", () => {
  const trouves = texte => [2500, 2590, 2595, 12500, 120050].filter(m => correspondAuMontant(texte, m));
  egal(trouves("25"), [2500, 2590, 2595]);
  egal(trouves("25,9"), [2590, 2595]);
  egal(trouves("25.90 €"), [2590]);
  egal(trouves("1 200,5"), [120050]);
  egal(trouves("courses"), []);
});
test("Titre d'un jour dans une liste", () => {
  egal(jourLisible("2026-12-22", "2026-12-22"), "Aujourd'hui");
  egal(jourLisible("2026-12-31", "2027-01-01"), "Hier");
  egal(jourLisible("2026-12-18", "2026-12-22"), "Vendredi 18 décembre");
  egal(jourLisible("2025-12-18", "2026-12-22"), "Jeudi 18 décembre 2025");
});
test("Icônes : emojis connus traduits, inconnus gardés et échappés", () => {
  for (const i of ICONES_CATEGORIE) egal(nomIcone(i.emoji), i.nom);
  egal(nomIcone("🛡️"), "bouclier", "avec sélecteur de variante");
  egal(nomIcone("🦄"), null);
  vrai(iconeEmoji("🏠").includes("🏠"), "emoji choisi : gardé en couleur");
  vrai(iconeEmoji(enDessin("🏠")).startsWith("<svg"), "dessin choisi : icône au trait");
  for (const i of ICONES_CATEGORIE) vrai(enDessin(i.emoji).length <= 12);
  vrai(iconeEmoji("<b>").includes("&lt;b&gt;"), "texte échappé");
});
test("Calcul de mois", () => {
  egal(ajouterMois("2026-11", 3), "2027-02");
  egal(ecartMois("2026-11", "2027-02"), 3);
  egal(ecartMois("2027-02", "2026-11"), -3);
});
test("Calendrier : mois passés avec mouvements, mois en cours, douze mois à venir", () => {
  const types = annee => moisDeLAnnee(annee, ["2026-11", "2026-10", "2025-12"], "2026-11").map(m => m.type);
  egal(types("2025"), [...Array(11).fill(null), "passe"]);
  egal(types("2026"), [...Array(9).fill(null), "passe", "courant", "avenir"]);
  egal(types("2027"), [...Array(11).fill("avenir"), null]);
});

// ===== Soldes =====
section("Soldes et placements");
test("Solde = départ + revenus − dépenses ± virements", () => {
  repartir();
  etat.operations = [op("o1", "cperso", "revenu", 200000, "2026-01-28"), op("o2", "cperso", "depense", 5000, "2026-01-29")];
  etat.virements = [vir("v1", "cperso", "clivret", 30000, "2026-01-30")];
  egal(calculerSolde("cperso"), 100000 + 200000 - 5000 - 30000);
  egal(calculerSolde("clivret"), 300000 + 30000);
});
test("Compte disparu : solde nul et portée inconnue, sans plantage", () => {
  repartir();
  egal(calculerSolde("inconnu"), 0);
  egal(porteeDuCompte("inconnu"), null);
});
test("Placement : dernière valorisation + virements postérieurs, sans double comptage", () => {
  repartir();
  etat.valorisations = [
    { id: "va1", creeLe: 10, modifieLe: 10, compteId: "cpea", date: "2026-06-30", valeur: 200000 },
    { id: "va2", creeLe: 20, modifieLe: 20, compteId: "cpea", date: "2026-03-31", valeur: 150000 } // saisie en retard, plus ancienne
  ];
  etat.virements = [
    vir("v1", "cperso", "cpea", 10000, "2026-05-15"), // avant la valorisation de juin : déjà comptée dedans
    vir("v2", "cperso", "cpea", 3000, "2026-07-10")
  ];
  egal(valeurPlacementAu(etat.comptes[3], "2026-07-31"), 203000);
  egal(valeurPlacementAu(etat.comptes[3], "2026-04-30"), 150000);
});

test("Placement : un versement n'est pas un gain, et le bilan par année retrouve les totaux", () => {
  repartir();
  const pea = etat.comptes[3];
  Object.assign(pea, { soldeDepart: 110000, verseDepart: 100000, creeLe: new Date(2025, 5, 1, 12).getTime() });
  etat.valorisations = [
    { id: "va1", creeLe: 10, modifieLe: 10, compteId: "cpea", date: "2025-12-31", valeur: 135000 },
    { id: "va2", creeLe: 20, modifieLe: 20, compteId: "cpea", date: "2026-06-30", valeur: 150000 }
  ];
  etat.virements = [vir("v1", "cperso", "cpea", 20000, "2025-09-10"), vir("v2", "cpea", "cperso", 5000, "2026-07-10")];
  const pts = seriePlacement(pea, "2026-08-01");
  const au = d => pts.find(p => p.date === d);
  egal([pts[0].date, pts[0].valeur, pts[0].verse], ["2025-06-01", 110000, 100000], "départ");
  egal(au("2025-09-10").verse - au("2025-09-09").verse, 20000, "marche du versement");
  vrai(Math.abs(au("2025-09-10").valeur - au("2025-09-09").valeur - 20000) < 100, "la valeur monte d'autant, pas plus");
  egal(au("2026-06-30"), { date: "2026-06-30", valeur: 150000, verse: 120000, releve: true });
  egal([pts.at(-1).valeur, pts.at(-1).verse], [145000, 115000], "retrait");
  const b = bilanAnnuel([pea], "2026-08-01");
  egal(b, { annees: [{ annee: 2026, verse: -5000, gain: 15000 }, { annee: 2025, verse: 20000, gain: 5000 }],
            avant: { verse: 100000, gain: 10000 } });
  const total = cle => b.avant[cle] + b.annees.reduce((s, a) => s + a[cle], 0);
  egal(total("verse"), netVerse(pea, "2026-08-01"));
  egal(total("verse") + total("gain"), valeurPlacementAu(pea, "2026-08-01"));
  egal(bilanAnnuel([], "2026-08-01"), { annees: [], avant: null });
});

// ===== Onglets par banque =====
section("Un compte à la fois");
test("Mouvements, dépenses et comparaison d'une seule banque", () => {
  repartir();
  etat.comptes.push({ ...etat.comptes[0], id: "cposte", nom: "Poste" });
  etat.operations = [op("a", "cperso", "depense", 1000, "2026-12-21"), op("b", "cposte", "depense", 300, "2026-12-21"),
    op("c", "cposte", "depense", 200, "2026-11-05"), op("d", "ccommun", "depense", 900, "2026-12-21")];
  etat.virements = [vir("v1", "cperso", "cposte", 5000, "2026-12-20"), vir("v2", "cperso", "ccommun", 7000, "2026-12-19")];
  const ids = c => entreesPour("perso", c).map(e => e.id).sort().join("");
  egal([ids(""), ids("cperso"), ids("cposte")], ["abcv1v2", "av1v2", "bcv1"]);
  egal([depenseDuMois("perso", "autre", "2026-12"), depenseDuMois("perso", "autre", "2026-12", "cposte")], [1300, 300]);
  egal(depensesParCategorie("perso", "2026-12", 31, "cperso"), [{ categorie: "autre", montant: 1000 }]);
  egal([comparaisonMoisPrecedent("perso", "2026-12-21", "cposte").total, comparaisonMoisPrecedent("perso", "2026-12-21", "cperso").total], [200, 0]);
});

// ===== Matelas =====
section("Matelas de sécurité");
test("Besoins = dépenses perso + ma part des dépenses du commun, sans les virements", () => {
  repartir();
  etat.comptes.push({ id: "xautre", nom: "Autre", type: "externe", proprietaire: "commun", soldeDepart: 0, creeLe: 1, modifieLe: 1 });
  egal(partDuCommunEstimee(), null, "aucun versement");
  for (let n = 1; n <= 3; n++) {
    const m = moisDecale(-n);
    etat.operations.push(op("p" + n, "cperso", "depense", 50000, m + "-10"));
    etat.operations.push(op("c" + n, "ccommun", "depense", 120000, m + "-11"));
    etat.virements.push(vir("vc" + n, "cperso", "ccommun", 65000, m + "-01"));
    etat.virements.push(vir("vr" + n, "ccommun", "cperso", 5000, m + "-20"));
    etat.virements.push(vir("vl" + n, "cperso", "clivret", 20000, m + "-02"));
  }
  egal(partDuCommunEstimee(), null, "l'autre personne n'apparaît pas");
  for (let n = 1; n <= 3; n++) etat.virements.push(vir("va" + n, "xautre", "ccommun", 90000, moisDecale(-n) + "-01"));
  egal(partDuCommunEstimee(), 40);
  const r = depensesMensuelles(40);
  egal([r.perso, r.commun, r.montant], [50000, 48000, 98000]);
  egal(depensesMensuelles(0).montant, 50000, "sans le commun");
});
test("Sans historique : budgets perso + ma part des budgets du commun", () => {
  repartir();
  etat.budgets = [{ portee: "perso", categorie: "loisirs", montant: 20000, modifieLe: 1 }, { portee: "commun", categorie: "courses", montant: 60000, modifieLe: 1 }];
  egal([depensesMensuelles(50).montant, depensesMensuelles(50).historique], [50000, false]);
});

// ===== Récurrents et provisions =====
section("Récurrents et provisions");
const rec = (champs) => ({ id: "rtest", creeLe: 1, compteId: "cperso", sens: "depense", categorie: "autre", montant: 30000, jour: 10, frequence: 3, note: "", debut: "2026-01", traites: [], ...champs });
test("Prochaine échéance d'un trimestriel", () => {
  egal(prochaineEcheance(rec({}), "2026-02"), "2026-04");
  egal(prochaineEcheance(rec({}), "2026-04"), "2026-04");
  egal(prochaineEcheance(rec({ traites: ["2026-04"] }), "2026-04"), "2026-07", "mois déjà validé");
  egal(prochaineEcheance(rec({ debut: "2026-09" }), "2026-02"), "2026-09", "pas encore commencé");
});
test("Récurrent validé sur les deux téléphones avant la synchro : une seule écriture", () => {
  repartir();
  const mois = moisDecale(-1);
  const r = rec({ compteId: "ccommun", frequence: 1, debut: mois, jour: 1, modifieLe: 1 });
  etat.recurrentes = [r];
  const ecrire = () => ({ ...op("", "ccommun", "depense", 30000, mois + "-01"), ...nouvelleEcheance(r, mois) });
  etat.operations = [{ ...ecrire(), modifieLe: 100 }]; // validé ici
  const recu = { ...ecrire(), modifieLe: 200 };        // validé sur l'autre téléphone
  vrai(enregistrementValide("operations", recu), "accepté à la réception");
  fusionnerDistant({ liste: "operations", cle: recu.id, data: recu, supprime: false, modifieLe: 200 });
  egal([etat.operations.length, calculerSolde("ccommun")], [1, 20000]);
  vrai(dejaTraite(r, mois), "écriture reçue avant le récurrent : plus à valider");
  vrai(!aValider().some(x => x.mois === mois), "retiré de l'accueil");
});
test("Provision : montant mensuel et part déjà due", () => {
  repartir();
  etat.recurrentes = [rec({ debut: moisDecale(-1), traites: [moisDecale(-1)] })];
  const [p] = provisions();
  egal([p.mensuel, p.moisRestants, p.attendu], [10000, 2, 10000]);
});
test("Provision : pas d'erreur d'arrondi le mois de l'échéance", () => {
  repartir();
  etat.recurrentes = [rec({ montant: 1000, debut: moisCourant() })];
  const [p] = provisions();
  egal([p.mensuel, p.attendu], [333, 1000]);
});
test("Provision : mensuels, revenus et virements ignorés", () => {
  repartir();
  etat.recurrentes = [rec({ frequence: 1 }), rec({ id: "r2", sens: "revenu" }), { ...rec({ id: "r3" }), type: "virement", depuisId: "cperso", versId: "clivret" }];
  egal(provisions().length, 0);
});

// ===== Contrôle des données =====
section("Contrôle des données (cloud et import)");
test("Opération correcte acceptée", () => {
  vrai(enregistrementValide("operations", op("o1", "cperso", "depense", 1250, "2026-12-01")));
});
test("Opérations malformées refusées", () => {
  for (const [quoi, x] of [
    ["montant texte", { ...op("o1", "c", "depense", 1, "2026-12-01"), montant: "12" }],
    ["montant négatif", op("o1", "c", "depense", -5, "2026-12-01")],
    ["date absente", { ...op("o1", "c", "depense", 5, "2026-12-01"), date: undefined }],
    ["identifiant HTML", op("<b>x</b>", "c", "depense", 5, "2026-12-01")],
    ["note trop longue", { ...op("o1", "c", "depense", 5, "2026-12-01"), note: "x".repeat(500) }]
  ]) {
    vrai(!enregistrementValide("operations", x), quoi + " devrait être refusé");
  }
});
test("Récurrent : fréquence et jour contrôlés", () => {
  vrai(enregistrementValide("recurrentes", rec({})), "trimestriel valide");
  vrai(!enregistrementValide("recurrentes", rec({ frequence: 5 })), "fréquence 5");
  vrai(!enregistrementValide("recurrentes", rec({ jour: 45 })), "jour 45");
});

// ===== Synchronisation =====
section("Synchronisation : le plus récent gagne");
test("Version distante plus récente : appliquée", () => {
  repartir();
  etat.operations = [{ ...op("o1", "cperso", "depense", 1000, "2026-12-01"), modifieLe: 100 }];
  const change = fusionnerDistant({ liste: "operations", cle: "o1", supprime: false, modifieLe: 200, data: { ...op("o1", "cperso", "depense", 2000, "2026-12-01"), modifieLe: 200 } });
  vrai(change, "changement signalé");
  egal(etat.operations[0].montant, 2000);
});
test("Version distante plus ancienne : ignorée", () => {
  repartir();
  etat.operations = [{ ...op("o1", "cperso", "depense", 1000, "2026-12-01"), modifieLe: 300 }];
  fusionnerDistant({ liste: "operations", cle: "o1", supprime: false, modifieLe: 200, data: op("o1", "cperso", "depense", 2000, "2026-12-01") });
  egal(etat.operations[0].montant, 1000);
});
test("Suppression plus récente : appliquée ; plus ancienne : ignorée", () => {
  repartir();
  etat.operations = [{ ...op("o1", "cperso", "depense", 1000, "2026-12-01"), modifieLe: 100 }, { ...op("o2", "cperso", "depense", 1000, "2026-12-01"), modifieLe: 500 }];
  fusionnerDistant({ liste: "operations", cle: "o1", supprime: true, modifieLe: 200, data: null });
  fusionnerDistant({ liste: "operations", cle: "o2", supprime: true, modifieLe: 200, data: null });
  egal(etat.operations.map(o => o.id), ["o2"]);
});
test("Supprimé ici après : pas de résurrection", () => {
  repartir();
  etat.suppressions = [{ liste: "operations", cle: "o1", le: 500, espace: "perso" }];
  fusionnerDistant({ liste: "operations", cle: "o1", supprime: false, modifieLe: 200, data: op("o1", "cperso", "depense", 1000, "2026-12-01") });
  egal(etat.operations.length, 0);
});
test("Document malformé : ignoré, état intact", () => {
  repartir();
  const change = fusionnerDistant({ liste: "operations", cle: "o1", supprime: false, modifieLe: 200, data: { ...op("o1", "cperso", "depense", 1, "2026-12-01"), montant: "beaucoup" } });
  vrai(!change, "aucun changement");
  egal(etat.operations.length, 0);
});
test("Récurrent : les mois validés de chaque appareil s'additionnent", () => {
  repartir();
  etat.recurrentes = [{ ...rec({ id: "r1", traites: ["2026-01"] }), modifieLe: 300 }];
  fusionnerDistant({ liste: "recurrentes", cle: "r1", supprime: false, modifieLe: 200, data: rec({ id: "r1", traites: ["2026-04"] }) });
  egal([...etat.recurrentes[0].traites].sort(), ["2026-01", "2026-04"]);
});
test("Virement perso → commun : la copie partagée cache le compte perso et la note", () => {
  repartir();
  etat.virements = [{ ...vir("v1", "cperso", "ccommun", 60000, "2026-12-01"), note: "secret", modifieLe: 100 }];
  // L'espace de chaque enregistrement est calculé par le suivi des changements (sauvegarder ;
  // l'écriture dans le stockage est bloquée sur cette page)
  sauvegarder();
  const docs = documentsAEnvoyer(0, "commun", { uid: "abc123", prenom: "Membre" });
  const copie = docs.find(d => d.liste === "virements");
  vrai(copie, "copie partagée envoyée");
  egal([copie.data.depuisId, copie.data.note], ["xabc123", ""]);
  vrai(docs.some(d => d.liste === "comptes" && d.cle === "xabc123"), "compte externe envoyé");
});
test("Écriture du commun passée en perso : effacée chez l'autre personne, gardée chez moi", () => {
  repartir();
  etat.operations = [op("odep", "ccommun", "depense", 1000, "2026-12-01")];
  etat.recurrentes = [rec({ id: "rdep", compteId: "ccommun" })];
  sauvegarder();
  etat.operations[0].compteId = "cperso";
  etat.recurrentes[0].compteId = "cperso";
  sauvegarder();
  const auteur = { uid: "abc123", prenom: "Membre" };
  const envois = documentsAEnvoyer(0, "commun", auteur).filter(d => ["odep", "rdep"].includes(d.cle));
  egal(envois.map(d => [d.cle, d.supprime, d.data]), [["odep", true, null], ["rdep", true, null]]);
  const prive = documentsAEnvoyer(0, "perso", auteur).filter(d => d.cle === "odep");
  egal(prive.map(d => [d.supprime, d.data.compteId]), [[false, "cperso"]]);
  // Chez l'autre personne : l'opération est encore dans le commun, la demande l'efface
  repartir();
  etat.operations = [op("odep", "ccommun", "depense", 1000, "2026-12-01")];
  vrai(fusionnerDistant(envois[0]), "suppression appliquée");
  egal(etat.operations.length, 0);
});
test("Écriture remise dans le commun : plus de demande d'effacement", () => {
  repartir();
  etat.operations = [op("oret", "ccommun", "depense", 1000, "2026-12-01")];
  sauvegarder();
  etat.operations[0].compteId = "cperso";
  sauvegarder();
  etat.operations[0].compteId = "ccommun";
  sauvegarder();
  const envois = documentsAEnvoyer(0, "commun", { uid: "abc123", prenom: "Membre" }).filter(d => d.cle === "oret");
  egal(envois.map(d => d.supprime), [false]);
});
test("Déplacement reçu d'un autre de mes appareils : pas de nouvelle demande d'effacement", () => {
  repartir();
  etat.operations = [op("orec", "ccommun", "depense", 1000, "2026-12-01")];
  sauvegarder();
  const le = etat.operations[0].modifieLe + 1;
  fusionnerDistant({ liste: "operations", cle: "orec", supprime: false, modifieLe: le, data: op("orec", "cperso", "depense", 1000, "2026-12-01") });
  sauvegarder();
  egal(etat.suppressions.filter(s => s.cle === "orec"), []);
});
test("Clé d'un budget = portée:catégorie", () => {
  egal(cleDe("budgets", { portee: "perso", categorie: "loisirs" }), "perso:loisirs");
});

test("Coche du commun : partagée, décochée aussi ; coche perso : jamais dans le commun", () => {
  const ops = () => [op("oc1", "ccommun", "depense", 2000, "2026-12-01"), op("oc2", "cperso", "depense", 2000, "2026-12-01")];
  const envois = () => documentsAEnvoyer(0, "commun", { uid: "abc123", prenom: "Membre" }).filter(d => d.liste === "coches" || d.liste === "controles");
  repartir();
  etat.operations = ops();
  sauvegarder();
  pointer(mouvementsDuCompte("ccommun")[0], true);
  pointer(mouvementsDuCompte("cperso")[0], true);
  noterControle("ccommun", "2026-12-22");
  noterControle("cperso", "2026-12-22");
  const date = etat.operations[0].modifieLe;
  sauvegarder();
  egal(etat.operations[0].modifieLe, date, "l'opération n'est pas modifiée");
  const coche = envois();
  egal(coche.map(d => d.cle), ["ccommun_oc1", "v_ccommun"]);
  pointer(mouvementsDuCompte("ccommun")[0], false);
  sauvegarder();
  const decoche = envois().find(d => d.supprime);
  // L'autre téléphone
  repartir();
  etat.operations = ops();
  for (const d of coche) vrai(fusionnerDistant(d), "coche reçue");
  egal([mouvementsDuCompte("ccommun")[0].pointe, mouvementsDuCompte("cperso")[0].pointe, dernierControle("ccommun")], [true, false, "2026-12-22"]);
  vrai(fusionnerDistant({ ...decoche, modifieLe: decoche.modifieLe + 1 }), "décochée");
  egal(mouvementsDuCompte("ccommun")[0].pointe, false);
});
test("Anciennes coches de l'appareil : reprises une seule fois", () => {
  repartir();
  etat.operations = [op("oa1", "ccommun", "depense", 2000, "2026-12-01")];
  etat.pointages = { "ccommun:oa1": -2000, "ccommun:disparu": -100 };
  vrai(migrerCreeLe(), "changement signalé");
  egal([etat.coches.length, etat.pointages, mouvementsDuCompte("ccommun")[0].pointe], [1, undefined, true]);
  vrai(enregistrementValide("coches", etat.coches[0]), "format accepté par la synchro");
});

section("Vérification avec la banque");
test("Montants reconnus dans un texte copié", () => {
  const m = t => montantsDuTexte(t).map(x => x.signe * x.montant || x.montant);
  egal(m("12,50"), [1250]);
  egal(m("25"), [2500]);
  egal(m("18/12/2026 CARREFOUR\n-45,90 €\nSALAIRE +2 150,00 €\nCB 1.234,56"), [-4590, 215000, 123456]);
  egal(m("Le 18.12.2026 PEAGE 7.80 € et 5 €"), [780, 500]);
  egal(m("rien ici, 2026"), []);
});
test("Rapprochement : coche, déjà vu, absent, sans réutiliser un mouvement", () => {
  repartir();
  etat.operations = [op("o1", "cperso", "depense", 500, "2026-12-10"), op("o2", "cperso", "depense", 4590, "2026-12-12"),
    op("o3", "cperso", "depense", 999, "2026-01-01")];
  const r = rapprocher("cperso", montantsDuTexte("-5,00\n-5,00\n-45,90\n-9,99"), "2026-12-20");
  egal([r.trouves.length, r.absents.map(x => x.montant)], [2, [500, 999]]);
  egal(rapprocher("cperso", montantsDuTexte("5,00"), "2026-12-20").dejaVus.length, 1);
  egal(rapprocher("cperso", montantsDuTexte("+45,90 €"), "2026-12-20").absents.length, 1, "sens différent");
});
test("Comparaison du solde, mouvement en attente, montant modifié", () => {
  repartir();
  etat.operations = [op("o1", "cperso", "depense", 500, "2026-12-10"), op("o2", "cperso", "depense", 700, "2026-12-12")];
  etat.virements = [vir("v1", "cperso", "ccommun", 1000, "2026-12-11")];
  egal(comparerSolde("cperso", 97800).ecart, 0);
  egal(comparerSolde("cperso", 100000).restant, null, "rien de coché");
  for (const m of mouvementsDuCompte("cperso")) if (m.donnee.id !== "o2") pointer(m, true);
  egal(comparerSolde("cperso", 98500).restant, 0);
  egal(comparerSolde("cperso", 98400).restant, -100, "vrai écart, pas validable");
  egal(comparerSolde("cperso", 98500, "2026-12-14").anciens.length, 0);
  egal(comparerSolde("cperso", 98500, "2026-12-30").anciens.map(m => m.donnee.id), ["o2"], "en attente depuis trop longtemps");
  egal(mouvementsDuCompte("ccommun")[0].pointe, false, "chaque côté du virement se vérifie à part");
  etat.operations[0].montant = 600;
  egal(mouvementsDuCompte("cperso").find(m => m.donnee.id === "o1").pointe, false);
});

test("Écart : lignes à cocher ou décocher, seules ou ensemble", () => {
  const J = "2026-12-22";
  repartir();
  etat.operations = [op("o1", "cperso", "depense", 10000, "2026-12-20"), op("o2", "cperso", "depense", 8000, "2026-12-19"),
    op("o3", "cperso", "depense", 2000, "2026-12-21"), op("o4", "cperso", "revenu", 400, "2026-12-18")];
  const pistes = restant => pistesEcart("cperso", restant, J).map(p => [p.action, p.mouvements.map(m => m.donnee.id).join("+")]);
  for (const m of mouvementsDuCompte("cperso")) if (m.donnee.id !== "o3") pointer(m, true);
  egal(pistes(10000), [["decocher", "o1"]], "une dépense cochée trop tôt");
  egal(pistes(18000), [["decocher", "o1+o2"]], "deux ensemble");
  egal(pistes(-2000), [["cocher", "o3"]], "une dépense passée, pas cochée");
  egal(pistes(-400), [["decocher", "o4"]], "un revenu coché trop tôt");
  egal(pistes(400), [], "revenu oublié : rien à proposer dans les lignes");
  // Appliquer la piste ramène bien l'écart à zéro
  const banque = calculerSolde("cperso") + 2000 + 18000;
  egal(comparerSolde("cperso", banque, J).restant, 18000);
  for (const m of pistesEcart("cperso", 18000, J)[0].mouvements) pointer(m, false);
  egal(comparerSolde("cperso", banque, J).restant, 0);
});
test("Montants identiques : le bon est coché, sinon la question est posée", () => {
  const J = "2026-12-22";
  const depart = () => {
    repartir();
    etat.operations = [op("oa", "cperso", "depense", 10000, "2026-12-05"), op("ob", "cperso", "depense", 10000, "2026-12-20")];
  };
  const coller = t => {
    const r = rapprocher("cperso", montantsDuTexte(t, J), J);
    return [r.trouves.map(m => m.donnee.id), r.dejaVus.map(m => m.donnee.id), r.absents.length, r.doutes.length];
  };
  depart();
  egal(coller("05/12/2026 LOYER\n-100,00 €"), [["oa"], [], 0, 0], "la date départage");
  egal(coller("05/12/2026 LOYER\n-100,00 €"), [[], ["oa"], 0, 0], "recollé : rien de plus");
  egal(coller("20 déc. MAGASIN -100,00 €\n5 déc. LOYER -100,00 €"), [["ob"], ["oa"], 0, 0], "relevés qui se recouvrent");
  depart();
  egal(coller("-100,00 €"), [[], [], 0, 1], "sans date : aucun n'est coché au hasard");
  egal(coller("-100,00 €\n-100,00 €"), [["ob", "oa"], [], 0, 0], "deux lignes, deux mouvements");
  egal(coller("-100,00 €\n-100,00 €"), [[], ["ob", "oa"], 0, 0]);
  egal(coller("-100,00 €\n-100,00 €\n-100,00 €"), [[], ["ob", "oa"], 1, 0], "le troisième manque");
  depart();
  pointer(mouvementsDuCompte("cperso")[1], true);
  egal(coller("-100,00 €"), [[], [], 0, 1], "un coché, un non : on demande");
  egal(coller("21/12 -100,00 €"), [["ob"], [], 0, 0], "passé à la banque le lendemain");
  depart();
  etat.operations = [op("om", "cperso", "depense", 1399, "2026-11-20")];
  pointer(mouvementsDuCompte("cperso")[0], true);
  egal(coller("20/12/2026 NETFLIX -13,99 €"), [[], [], 1, 0], "abonnement du mois oublié, malgré celui du mois dernier");
});
test("Dates d'un relevé copié", () => {
  const d = t => montantsDuTexte(t, "2026-12-22").map(x => x.date);
  egal(d("Aujourd'hui\nPAIN -1,20 €\nHier\nCAFE -2,00 €\n1er décembre 2026\nBUS -3,00 €"), ["2026-12-22", "2026-12-21", "2026-12-01"]);
  egal(d("PAIN -1,20 €\n18/12\nBUS -3,00 €\n17/12"), ["2026-12-18", "2026-12-17"], "date sous le montant");
  egal(d("18/12\n17/12\nPAIN\nBUS\n-1,20 €\n-3,00 €"), [null, null], "colonnes séparées : on ne devine pas");
  egal(montantsDuTexte("28/12 PAIN -1,20 €", "2027-01-03")[0].date, "2026-12-28");
  egal(d("12,50"), [null]);
});
test("Montant absent ajouté : coché, sans confondre avec un ancien", () => {
  repartir();
  etat.operations = [op("oa", "cperso", "depense", 500, "2026-12-10")];
  const connus = new Set(mouvementsDuCompte("cperso").map(m => m.cle));
  const absent = [{ montant: 500, signe: -1, date: null }];
  egal(rapprocherAjouts("cperso", absent, connus).encore.length, 1);
  etat.operations.push(op("ob", "cperso", "depense", 500, "2026-12-20"));
  egal(rapprocherAjouts("cperso", absent, connus).coches.map(m => m.donnee.id), ["ob"]);
});

section("Prochains mois");
const recu = (id, champs) => ({ id, creeLe: 1, modifieLe: 1, compteId: "cperso", sens: "depense", categorie: "autre",
  montant: 1000, jour: 5, frequence: 1, debut: "2026-12", traites: [], note: "", pourMoisSuivant: false, ...champs });
test("Récurrents, fréquence et budget sans double compte", () => {
  repartir();
  etat.recurrentes = [recu("r1", { traites: ["2026-12"] }), recu("r2", { montant: 6000, frequence: 3, traites: ["2026-12"] }),
    recu("r3", { sens: "revenu", categorie: "salaire", montant: 50000, traites: ["2026-12"] })];
  etat.budgets = [{ portee: "perso", categorie: "autre", montant: 4000, modifieLe: 1 }];
  const p = projeter("perso", 3, [], "2026-12-20");
  egal(p[0].reste, calculerPrevision("perso", "2026-12-20").prevu);
  egal(p[0].reste, 96000);
  egal(p.map(m => m.mois), ["2026-12", "2027-01", "2027-02", "2027-03"]);
  egal([p[1].entrees, p[1].sorties, p[1].reste], [50000, 4000, 46000]);
  egal(p[3].sorties, 7000, "trimestriel, plus gros que le budget");
});
test("Salaire « pour le mois suivant » compté une seule fois", () => {
  repartir();
  etat.recurrentes = [recu("r1", { sens: "revenu", montant: 50000, jour: 28, pourMoisSuivant: true })];
  const avant = projeter("perso", 2, [], "2026-12-20");
  egal(avant.map(m => m.reste), [100000, 50000, 50000]);
  etat.recurrentes[0].traites = ["2026-12"];
  etat.operations = [{ ...op("o1", "cperso", "revenu", 50000, "2026-12-28"), pourMoisSuivant: true }];
  egal(projeter("perso", 2, [], "2026-12-29").map(m => m.reste), [100000, 50000, 50000]);
});
test("Chaque mois repart de zéro, virement vers le commun et hypothèses", () => {
  repartir();
  etat.recurrentes = [recu("r1", { type: "virement", depuisId: "cperso", versId: "ccommun", montant: 2000, debut: "2027-01" })];
  const h = [{ nom: "Sport", sens: "depense", montant: 3000, frequence: 1, debut: "2027-02" },
    { nom: "Vélo", sens: "depense", montant: 10000, frequence: 0, debut: "2027-01" }];
  egal(projeter("perso", 2, h, "2026-12-20").map(m => m.reste), [100000, -12000, -5000]);
  egal(projeter("commun", 2, [], "2026-12-20").map(m => m.reste), [50000, 2000, 2000]);
});

test("Versement de l'autre personne : estimé, sauf s'il est déjà prévu ou déjà fait", () => {
  repartir();
  etat.comptes.push({ id: "xautre", nom: "Autre", type: "externe", proprietaire: "commun", soldeDepart: 0, creeLe: 1, modifieLe: 1 });
  const restes = () => projeter("commun", 2, [], "2026-12-20").slice(1).map(m => m.reste);
  egal(restes(), [0, 0], "aucun versement connu");
  etat.virements = [vir("v0", "xautre", "ccommun", 30000, "2026-12-02")];
  egal(restes(), [30000, 30000], "seulement le mois en cours");
  etat.virements = [vir("v1", "xautre", "ccommun", 60000, "2026-09-02"), vir("v2", "xautre", "ccommun", 62000, "2026-10-02"),
    vir("v3", "xautre", "ccommun", 200000, "2026-11-02")];
  egal(restes(), [62000, 62000], "valeur du milieu");
  egal(projeter("perso", 1, [], "2026-12-20")[1].reste, 0, "rien côté perso");
  etat.virements.push({ ...vir("v4", "xautre", "ccommun", 62000, "2026-12-19"), pourMoisSuivant: true });
  egal(restes(), [62000, 62000], "déjà versé pour janvier : compté une fois");
  etat.virements.pop();
  etat.recurrentes = [recu("r1", { type: "virement", depuisId: "xautre", versId: "ccommun", montant: 65000 })];
  egal(restes(), [65000, 65000], "son récurrent remplace l'estimation");
  etat.recurrentes = [];
  etat.virements = [vir("v5", "xautre", "ccommun", 60000, "2026-09-02")];
  egal(restes(), [0, 0], "un seul versement ancien n'est pas une habitude");
});
test("Récurrent créé sur un téléphone : reçu et compté sur l'autre, sans le compte privé", () => {
  // Chez l'une : son virement vers le commun, une dépense du commun, et une dépense privée
  repartir();
  etat.recurrentes = [recu("rvers", { type: "virement", depuisId: "cperso", versId: "ccommun", montant: 65000, note: "secret" }),
    recu("rloyer", { compteId: "ccommun", montant: 40000 }), recu("rprive", {})];
  sauvegarder();
  const docs = documentsAEnvoyer(0, "commun", { uid: "abc123", prenom: "Membre" });
  // Chez l'autre, avec son propre compte perso
  repartir();
  etat.comptes[0].id = "cautre";
  for (const d of docs) fusionnerDistant(d);
  egal(etat.recurrentes.map(r => r.id).sort(), ["rloyer", "rvers"], "le récurrent privé reste privé");
  const recuChezMoi = etat.recurrentes.find(r => r.id === "rvers");
  egal([recuChezMoi.depuisId, recuChezMoi.note], ["xabc123", ""]);
  egal(projeter("commun", 2, [], "2026-12-20").slice(1).map(m => m.reste), [25000, 25000]);
  egal(calculerPrevision("commun", "2026-12-20").prevu, 50000 + 65000 - 40000, "mois en cours aussi");
  egal(aValider().some(x => x.r.id === "rvers"), false, "à valider seulement chez la personne qui verse");
});
test("Budget : seuls les récurrents du mois pas encore validés restent à venir", () => {
  repartir();
  const b = { portee: "perso", categorie: "autre", montant: 4000, modifieLe: 1 };
  etat.recurrentes = [recu("r1", {}), recu("r2", { montant: 500, traites: ["2026-12"] }), recu("r3", { categorie: "loisirs" }),
    recu("r4", { debut: "2027-01" })];
  egal(recurrentsAVenir(b, "2026-12-20"), 1000);
});

section("Évolution et projection");
test("Total au fil du temps : comptes et placements, versement qui n'est pas un gain", () => {
  repartir();
  const c1 = { id: "ca", nom: "A", type: "courant", soldeDepart: 100000, creeLe: 1 };
  const c2 = { id: "cb", nom: "B", type: "pea", soldeDepart: 50000, verseDepart: 50000, creeLe: 2 };
  etat.comptes = [c1, c2];
  etat.operations = [op("o1", "ca", "depense", 10000, "2026-12-05")];
  etat.virements = [vir("v1", "ca", "cb", 20000, "2026-12-06")];
  etat.valorisations = [{ id: "p0", compteId: "cb", date: "2026-12-01", valeur: 50000, creeLe: 5 },
    { id: "p1", compteId: "cb", date: "2026-12-11", valeur: 71000, creeLe: 2e12 }];
  const s = serieTotale([c1, c2], "2026-12-01", "2026-12-11");
  egal([s.length, s[0].valeur, s[4].valeur, s[10].valeur], [11, 150000, 140400, 141000]);
  egal([s[10].verse, s[5].valeur - s[4].valeur], [70000, 100], "le virement interne ne change pas le total");
});
test("Mois passé : total à la fin du mois, compte archivé compris, et reste sans la paie du mois d'après", () => {
  repartir();
  etat.comptes = [{ id: "ca", nom: "A", type: "courant", soldeDepart: 100000, creeLe: 1 },
    { id: "cl", nom: "L", type: "livret", soldeDepart: 0, archive: true, creeLe: 2 },
    { id: "cx", nom: "X", type: "externe", soldeDepart: 7000, creeLe: 3 }];
  etat.virements = [vir("v1", "ca", "cl", 20000, "2026-11-06"), vir("v2", "cl", "ca", 20000, "2026-12-02")];
  etat.operations = [op("o1", "ca", "depense", 10000, "2026-11-30"), op("o2", "ca", "depense", 5000, "2026-12-01"),
    { ...op("o3", "ca", "revenu", 50000, "2026-11-28"), pourMoisSuivant: true }];
  egal(totauxAu("2026-11-30"), { total: 140000, parts: [{ type: "livret", montant: 20000 }, { type: "courant", montant: 120000 }] });
  egal(totauxAu("2026-12-31"), { total: 135000, parts: [{ type: "courant", montant: 135000 }] });
  egal([resteFinDeMois("perso", "2026-11"), resteFinDeMois("perso", "2026-12"), resteFinDeMois("commun", "2026-11")], [70000, 135000, null]);
});
test("Périodes : seulement celles qui tiennent dans l'historique", () => {
  egal(periodesUtiles("2026-09-01", "2026-12-20").map(p => p.id), ["1m", "3m", "tout"]);
  egal(choisirPeriode("1a", "2026-09-01", "2026-12-20").debut, "2026-09-01");
  egal(choisirPeriode("1m", "2026-01-01", "2026-03-31").debut, "2026-02-28");
});
test("Projection : versements seuls à 0 %, rendement annuel exact", () => {
  const base = { valeur: 100000, verse: 90000, annees: 1 };
  const fin = r => r[r.length - 1];
  egal(fin(projeterPlacements({ ...base, versement: 1000, taux: 0 }, "2026-12-31")),
    { date: "2027-12-31", valeur: 112000, verse: 102000 });
  egal(fin(projeterPlacements({ ...base, versement: 0, taux: 5 }, "2026-12-31")).valeur, 105000);
  egal(fin(projeterPlacements({ ...base, versement: 0, taux: -5 }, "2026-12-31")).valeur, 95000);
});

test("Flux du mois : gardé = gagné − dépenses perso − commun, les deux côtés s'équilibrent", () => {
  repartir();
  etat.operations = [
    { ...op("o1", "cperso", "revenu", 200000, "2026-10-28"), pourMoisSuivant: true },
    op("o2", "cperso", "revenu", 99999, "2026-10-05"), op("o3", "ccommun", "revenu", 70000, "2026-11-05"),
    op("o4", "cperso", "depense", 50000, "2026-11-10", "loisirs"), op("o5", "ccommun", "depense", 80000, "2026-11-10")];
  etat.virements = [vir("v1", "cperso", "ccommun", 90000, "2026-11-02"), vir("v2", "cperso", "clivret", 30000, "2026-11-03"),
    { ...vir("v3", "cperso", "cpea", 5000, "2026-11-29"), pourMoisSuivant: true }];
  const f = fluxDuMois("2026-11");
  egal([f.gagne, f.commun, f.totalDepenses, f.epargne, f.reste, f.garde, f.taux], [200000, 90000, 50000, 30000, 30000, 60000, 30]);
  const total = l => l.reduce((s, x) => s + x.montant, 0);
  egal([total(trajet(f).arrivees), total(trajet(f).departs)], [200000, 200000]);
  // Plus de sorties que de revenus, et de l'épargne reprise
  etat.virements.push(vir("v4", "clivret", "cperso", 40000, "2026-11-20"));
  etat.operations.push(op("o6", "cperso", "depense", 100000, "2026-11-21"));
  const g = fluxDuMois("2026-11");
  egal([g.epargne, g.garde, g.reste], [-10000, -40000, -30000]);
  egal([total(trajet(g).arrivees), total(trajet(g).departs)], [240000, 240000]);
  egal(fluxDuMois("2026-06").taux, null, "sans revenu");
});
test("Trajet : les petites catégories réunies, rien de perdu", () => {
  repartir();
  etat.operations = [op("r", "cperso", "revenu", 100000, "2026-11-01"),
    ...["a", "b", "c", "d", "e", "f", "g"].map((c, i) => op("o" + i, "cperso", "depense", 1000 * (i + 1), "2026-11-02", c))];
  const d = trajet(fluxDuMois("2026-11")).departs;
  egal(d.map(x => [x.type, x.montant]), [["depense", 7000], ["depense", 6000], ["depense", 5000], ["depense", 4000], ["autres", 6000], ["reste", 72000]]);
});
test("Coût sur un an des charges fixes", () => {
  repartir();
  etat.recurrentes = [recu("r1", { montant: 1000, categorie: "abonnements" }), recu("r2", { montant: 6000, frequence: 12, categorie: "assurances" }),
    recu("r3", { sens: "revenu" }), recu("r4", { type: "virement", depuisId: "cperso", versId: "ccommun" })];
  egal(chargesFixes().map(c => [c.r.id, c.parAn, c.abonnement]), [["r1", 12000, true], ["r2", 6000, false]]);
  etat.recurrentes[0].abonnement = false;
  etat.recurrentes[1].abonnement = true;
  egal(chargesFixes().map(c => c.abonnement), [false, true], "le choix passe avant la catégorie");
});

section("Point de la semaine et réponse après saisie");
test("Série : une par semaine, semaine en cours en attente", () => {
  etat.pointsSemaine = [];
  egal([enregistrerPoint("2026-12-01"), enregistrerPoint("2026-12-06"), enregistrerPoint("2026-12-07"), enregistrerPoint("2026-12-20")],
    [true, false, true, true]);
  egal([serieDePoints("2026-12-20").nombre, serieDePoints("2026-12-20").faite], [3, true]);
  egal([serieDePoints("2026-12-22").nombre, serieDePoints("2026-12-22").faite], [3, false]);
});
test("Série : un oubli pardonné, deux de suite ou trop proches la cassent", () => {
  etat.pointsSemaine = ["2026-11-24", "2026-12-08", "2026-12-15"];
  egal([serieDePoints("2026-12-16").nombre, serieDePoints("2026-12-16").semaines.slice(-4)], [3, ["faite", "pardonnee", "faite", "faite"]]);
  etat.pointsSemaine = ["2026-12-01", "2026-12-08"];
  egal([serieDePoints("2026-12-22").nombre, serieDePoints("2026-12-22").dernierOubliee], [2, true]);
  egal([serieDePoints("2026-12-29").nombre, serieDePoints("2026-12-29").record], [0, 2]);
  etat.pointsSemaine = ["2026-11-24", "2026-12-08", "2026-12-22"];
  egal(serieDePoints("2026-12-22").nombre, 2, "oublis trop proches");
});
test("Réponse : budget qui avance, dépassement, autre mois, virement", () => {
  repartir();
  etat.budgets = [{ portee: "perso", categorie: "restaurants", montant: 8000, modifieLe: 1 }];
  etat.operations = [op("o1", "cperso", "depense", 4000, "2026-12-10", "restaurants")];
  const ajouter = (id, montant, date = "2026-12-22") => {
    const o = op(id, "cperso", "depense", montant, date, "restaurants");
    etat.operations.push(o);
    return reponseOperation(o, "2026-12-22");
  };
  const r = ajouter("o2", 2000);
  egal([r.jauge, r.alerte], [{ avant: 50, apres: 75 }, false]);
  vrai(r.texte.includes("20,00") && r.texte.includes("9 jours"), r.texte);
  vrai(ajouter("o3", 3000).alerte, "plafond dépassé");
  egal(ajouter("o4", 100, "2026-11-30").jauge, null);
  etat.virements = [vir("v1", "cperso", "clivret", 1000, "2026-12-22")];
  vrai(reponseVirement(etat.virements[0]).titre.includes("Livret"));
});

// ===== Récurrents en retard et noms =====
section("Récurrents en retard et noms");
function recPasse(id, champs) {
  return { id, creeLe: 1, modifieLe: 1, compteId: "cperso", sens: "depense", categorie: "autre", montant: 1000,
           jour: 5, note: "", frequence: 1, debut: "2026-11", pourMoisSuivant: false, traites: [], ...champs };
}
test("Prévision : un mois passé resté à valider est compté, jusqu'à ce qu'il soit validé ou passé", () => {
  repartir();
  etat.recurrentes = [recPasse("r1", { traites: ["2026-12"] })];
  const p = calculerPrevision("perso", "2026-12-22");
  egal([p.prevu, p.detail.depenses.length, p.detail.depenses[0].retard], [99000, 1, "2026-11"]);
  etat.recurrentes[0].traites = ["2026-11", "2026-12"];
  egal(calculerPrevision("perso", "2026-12-22").prevu, 100000);
});
test("Retard : n'entame pas le budget de ce mois-ci", () => {
  repartir();
  etat.recurrentes = [recPasse("r1", { traites: ["2026-12"] })];
  etat.budgets = [{ portee: "perso", categorie: "autre", montant: 5000 }];
  egal(calculerPrevision("perso", "2026-12-22").prevu, 100000 - 1000 - 5000);
});
test("Retard : la paie du mois dernier « pour le mois suivant » sert ce mois-ci", () => {
  repartir();
  etat.recurrentes = [recPasse("r1", { sens: "revenu", montant: 200000, jour: 28, pourMoisSuivant: true })];
  egal(calculerPrevision("perso", "2026-12-22").prevu, 300000);
});
test("Versement de l'autre personne : ses mois non validés ne se cumulent pas", () => {
  repartir();
  etat.comptes.push({ id: "xautre", nom: "Autre", type: "externe", proprietaire: "commun", soldeDepart: 0, verseDepart: 0, creeLe: 1, modifieLe: 1 });
  etat.recurrentes = [recPasse("r1", { type: "virement", depuisId: "xautre", versId: "ccommun", montant: 7000, debut: "2026-09" })];
  egal(calculerPrevision("commun", "2026-12-22").prevu, 57000);
});
test("Récurrent déjà écrit par l'autre téléphone, pas encore marqué : compté une seule fois", () => {
  repartir();
  etat.recurrentes = [recPasse("r1", { debut: "2026-12" })];
  etat.operations = [{ ...op("x", "cperso", "depense", 1000, "2026-12-05"), id: nouvelleEcheance(etat.recurrentes[0], "2026-12").id }];
  egal(calculerPrevision("perso", "2026-12-22").prevu, 99000);
  egal(recurrentsAVenir({ portee: "perso", categorie: "autre" }, "2026-12-22"), 0);
  egal(prochaineEcheance(etat.recurrentes[0], "2026-12"), "2027-01");
});
test("Nom de catégorie : tel quel pour l'export, échappé une seule fois pour la page", () => {
  const avant = etat.categories;
  etat.categories = [{ id: "cafe", nom: "Café & thé d'ici", sens: "depense", portee: "perso" }];
  egal([nomBrutCategorie("cafe"), nomCategorie("cafe")], ["Café & thé d'ici", "Café &amp; thé d&#39;ici"]);
  etat.categories = avant;
});
test("Épargne prise ce mois-ci : livret et placements, sans les comptes courants", () => {
  repartir();
  etat.operations = [op("o1", "cperso", "depense", 500, "2026-11-10")];
  etat.virements = [vir("v1", "cperso", "clivret", 1000, "2026-11-20"), vir("v2", "cperso", "clivret", 2500, "2026-12-03")];
  egal(variationEpargne("2026-12-22"), 2500);
  etat.operations = [];
  etat.virements = [vir("v2", "cperso", "clivret", 2500, "2026-12-03")];
  egal(variationEpargne("2026-12-22"), null);
});
test("Historique d'un livret : solde après chaque ligne, jusqu'au solde affiché", () => {
  repartir();
  etat.virements = [vir("v1", "cperso", "clivret", 10000, "2026-11-05"), vir("v2", "clivret", "cperso", 4000, "2026-12-10"),
    vir("v3", "cperso", "ccommun", 700, "2026-12-11")];
  etat.operations = [op("o1", "clivret", "revenu", 500, "2026-12-31")];
  etat.ajustements = [{ id: "a1", creeLe: 1, compteId: "clivret", montant: -200, date: "2026-11-20" }];
  const lignes = historiqueCompte(etat.comptes[2]);
  egal(lignes.map(l => [l.donnee.id, l.montant, l.solde]),
    [["o1", 500, 306300], ["v2", -4000, 305800], ["a1", -200, 309800], ["v1", 10000, 310000]]);
  egal(lignes[0].solde, calculerSolde("clivret"));
});
test("Historique d'un placement : la valeur notée remplace le solde, un virement antidaté ne s'y ajoute pas", () => {
  repartir();
  const note = (id, creeLe, valeur, date) => ({ id, creeLe, compteId: "cpea", valeur, date });
  etat.virements = [{ ...vir("v1", "cperso", "cpea", 10000, "2026-11-05"), creeLe: 9 },
    { ...vir("v2", "cperso", "cpea", 3000, "2026-12-01"), creeLe: 5 }, { ...vir("v3", "cperso", "cpea", 1000, "2026-12-01"), creeLe: 7 }];
  etat.valorisations = [note("p1", 6, 14000, "2026-12-01")];
  const lignes = historiqueCompte(etat.comptes[3]);
  egal(lignes.map(l => [l.donnee.id, l.montant, l.solde]),
    [["v3", 1000, 15000], ["p1", 1000, 14000], ["v2", 3000, 13000], ["v1", 10000, 10000]]);
  egal(lignes[0].solde, calculerSolde("cpea"));
});

// ===== Affichage =====
const ko = resultats.filter(r => !r.ok);
const resume = document.getElementById("resume");
resume.textContent = ko.length === 0
  ? "✓ " + resultats.length + " tests réussis"
  : "✗ " + ko.length + " test(s) en échec sur " + resultats.length;
resume.className = ko.length === 0 ? "ok" : "ko";
const echapper = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let html = "", groupeAffiche = "";
for (const r of resultats) {
  if (r.groupe !== groupeAffiche) {
    html += `<h2>${echapper(r.groupe)}</h2>`;
    groupeAffiche = r.groupe;
  }
  html += `<div class="test ${r.ok ? "" : "ko"}">${r.ok ? "✓" : "✗"} ${echapper(r.nom)}${r.ok ? "" : `<small>${echapper(r.detail)}</small>`}</div>`;
}
document.getElementById("resultats").innerHTML = html;
// Pour un lancement automatique (ex. outil de test) : résultat lisible dans la console
console.log(ko.length === 0 ? "TESTS OK (" + resultats.length + ")" : "TESTS EN ÉCHEC : " + ko.map(r => r.nom).join(" | "));
