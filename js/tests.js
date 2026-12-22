// Tests automatiques des règles de calcul et de synchronisation (page tests.html).
// Ils travaillent sur l'état en mémoire ; tests.html bloque toute écriture dans le stockage.

import { calculerSolde, porteeDuCompte, valeurPlacementAu } from "./noyau/comptes.js";
import { ajouterMois, ecartMois, moisCourant, moisDecale } from "./noyau/dates.js";
import { cleDe, etat, sauvegarder } from "./noyau/etat.js";
import { documentsAEnvoyer, fusionnerDistant } from "./noyau/fusion.js";
import { depensesMensuelles } from "./noyau/operations.js";
import { correspondAuMontant, eurosVersCentimes } from "./noyau/outils.js";
import { prochaineEcheance, provisions } from "./noyau/recurrences.js";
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
test("Calcul de mois", () => {
  egal(ajouterMois("2026-11", 3), "2027-02");
  egal(ecartMois("2026-11", "2027-02"), 3);
  egal(ecartMois("2027-02", "2026-11"), -3);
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

// ===== Matelas =====
section("Matelas de sécurité");
test("Besoins = dépenses perso + versements nets au commun (pas les dépenses du commun)", () => {
  repartir();
  for (let n = 1; n <= 3; n++) {
    const m = moisDecale(-n);
    etat.operations.push(op("p" + n, "cperso", "depense", 50000, m + "-10"));
    etat.operations.push(op("c" + n, "ccommun", "depense", 120000, m + "-11"));
    etat.virements.push(vir("vc" + n, "cperso", "ccommun", 60000, m + "-01"));
    etat.virements.push(vir("vr" + n, "ccommun", "cperso", 5000, m + "-20"));
    etat.virements.push(vir("vl" + n, "cperso", "clivret", 20000, m + "-02"));
  }
  const r = depensesMensuelles();
  egal([r.perso, r.versements, r.montant], [50000, 55000, 105000]);
});
test("Sans historique : budgets perso + virements récurrents vers le commun ramenés au mois", () => {
  repartir();
  etat.budgets = [{ portee: "perso", categorie: "loisirs", montant: 20000, modifieLe: 1 }, { portee: "commun", categorie: "courses", montant: 99999, modifieLe: 1 }];
  etat.recurrentes = [
    { id: "r1", creeLe: 1, type: "virement", depuisId: "cperso", versId: "ccommun", montant: 60000, jour: 1, frequence: 1, debut: moisCourant(), traites: [] },
    { id: "r2", creeLe: 1, type: "virement", depuisId: "cperso", versId: "ccommun", montant: 30000, jour: 1, frequence: 3, debut: moisCourant(), traites: [] }
  ];
  egal(depensesMensuelles().montant, 20000 + 60000 + 10000);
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
