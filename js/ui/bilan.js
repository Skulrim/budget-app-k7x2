// Accueil d'un autre mois, choisi dans le calendrier qui s'ouvre en touchant le nom du mois :
//  - mois passé : le même écran que le mois en cours, avec les chiffres de ce mois-là ;
//  - mois à venir : ce qu'il devrait rester, et le détail de la prévision.

import { calculerBilan, MOIS_A_VENIR, moisDeLAnnee } from "../noyau/bilan.js";
import { etiquetteCategorie } from "../noyau/categories.js";
import { porteeDuCompte } from "../noyau/comptes.js";
import { ajouterMois, aujourdhui, dateEcheance, moisCourant, moisDecale, moisPrecedent } from "../noyau/dates.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { fluxDuMois } from "../noyau/flux.js";
import { depenseDuMois, moisAvecMouvements } from "../noyau/operations.js";
import { centimesVersEuros, echapper, htmlMontant, ligneMontant } from "../noyau/outils.js";
import { totauxAu } from "../noyau/patrimoine.js";
import { resteFinDeMois } from "../noyau/prevision.js";
import { bureau } from "./clavier.js";
import { htmlPatrimoine } from "./comptes.js";
import { htmlRepartition } from "./graphiques.js";
import { cliquerBudget } from "./mouvements.js";
import { afficherTitre, animerJauges, definirTitreAccueil, surChangementDeVue } from "./navigation.js";
import { aUnCompte, dessinerAvenir, initMoisAVenir, moisNegatifs } from "./moisAVenir.js";

let moisVu = null;       // null = le mois en cours
let choixOuvert = false; // calendrier déplié sous le titre
let anneeVue = "";       // année affichée par le calendrier
let portee = "perso";    // dépenses et budgets affichés

const $ = id => document.getElementById(id);
const signe = montant => (montant < 0 ? "− " : "+ ") + centimesVersEuros(Math.abs(montant));

// « novembre », ou « novembre 2025 » si ce n'est pas l'année en cours
function nomDuMois(mois) {
  const options = { month: "long" };
  if (mois.slice(0, 4) !== moisCourant().slice(0, 4)) options.year = "numeric";
  return new Date(mois + "-15T12:00:00").toLocaleDateString("fr-FR", options);
}
const majuscule = texte => texte.charAt(0).toUpperCase() + texte.slice(1);

// Mois qui ont des mouvements, du plus récent au plus ancien, mois en cours compris
function moisDisponibles() {
  return [...new Set([...moisAvecMouvements("perso"), ...moisAvecMouvements("commun")])]
    .filter(m => m <= moisCourant()).sort().reverse();
}

// Un mois à venir n'a de prévision que s'il y a un compte courant
function moisOuvrable(mois, connus) {
  const { type } = moisDeLAnnee(mois.slice(0, 4), connus, moisCourant()).find(m => m.mois === mois);
  return type === "avenir" ? aUnCompte("perso") || aUnCompte("commun") : type !== null;
}

function dessinerTitre(connus) {
  const courant = moisCourant();
  const vu = moisVu || courant;
  const nom = majuscule(nomDuMois(vu));
  definirTitreAccueil(connus.length < 2 && !moisOuvrable(ajouterMois(courant, 1), connus) ? nom : `
    <button id="choisir-mois" type="button" aria-expanded="${choixOuvert}" aria-label="${nom}, changer de mois">${nom}<i aria-hidden="true"></i></button>`);
  if (!$("vue-accueil").hidden) afficherTitre("accueil");

  $("retour-mois").hidden = !moisVu;
  $("retour-mois").textContent = "Revenir à " + nomDuMois(courant);

  const zone = $("choix-mois");
  zone.hidden = !choixOuvert;
  if (!choixOuvert) return;
  const premiere = connus[connus.length - 1].slice(0, 4);
  const derniere = ajouterMois(courant, MOIS_A_VENIR).slice(0, 4);
  const negatifs = moisNegatifs();
  const fleche = (sens, texte, bloque) => `<button type="button" class="${sens < 0 ? "avant" : "apres"}" data-annee="${sens}"
    aria-label="${texte}"${bloque ? " disabled" : ""}><i aria-hidden="true"></i></button>`;
  zone.innerHTML = `
    <div class="annee">${fleche(-1, "Année précédente", anneeVue <= premiere)}<strong aria-live="polite">${anneeVue}</strong>${fleche(1, "Année suivante", anneeVue >= derniere)}</div>
    <div class="douze-mois">${moisDeLAnnee(anneeVue, connus, courant).map(({ mois: m, type }) => {
      const actif = m === vu;
      const court = new Date(m + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "short" });
      return `<button type="button" data-mois-accueil="${m}" class="${[type, actif ? "actif" : "", negatifs.has(m) ? "negatif" : ""].filter(Boolean).join(" ")}"
        aria-label="${nomDuMois(m)}${type === "avenir" ? ", prévision" : ""}${negatifs.has(m) ? ", dans le rouge" : ""}" aria-pressed="${actif}"${moisOuvrable(m, connus) ? "" : " disabled"}>${majuscule(court)}</button>`;
    }).join("")}</div>`;
}

function carteReste(p, mois) {
  const reste = resteFinDeMois(p, mois);
  if (reste === null) return "";
  return `
    <section class="prevision${reste < 0 ? " negatif" : ""}">
      <div class="prevision-haut">
        <span>${p === "commun" ? "Compte commun" : "Mes comptes perso"}</span>
        <span class="prev-montant">${htmlMontant(reste)}</span>
      </div>
    </section>`;
}

function carteGarde(mois) {
  const f = fluxDuMois(mois);
  const bilan = calculerBilan(mois);
  const lignes = [ligneMontant("Dépenses perso", f.totalDepenses)];
  if (f.commun !== 0) lignes.push(ligneMontant(f.commun > 0 ? "Versé au commun" : "Reçu du commun", Math.abs(f.commun)));
  if (f.epargne !== 0) lignes.push(ligneMontant(f.epargne > 0 ? "Mis de côté" : "Pris sur l'épargne", Math.abs(f.epargne)));
  if (bilan.plansTotal > 0) {
    lignes.push(`<div class="ligne"><span>Plans d'épargne tenus</span><strong>${bilan.plansTenus} sur ${bilan.plansTotal}</strong></div>`);
  }
  const phrase = f.gagne === 0 ? "Aucun revenu noté ce mois-là"
    : f.garde < 0 ? `Il est parti plus que les ${centimesVersEuros(f.gagne)} gagnés`
    : `Gardés sur les ${centimesVersEuros(f.gagne)} gagnés`;
  return `<h2>Ce que tu as gardé</h2>
    ${f.gagne > 0 || f.garde < 0 ? `<div class="moyen${f.garde < 0 ? " texte-alerte" : ""}">${f.garde < 0 ? "− " : ""}${centimesVersEuros(Math.abs(f.garde))}</div>` : ""}
    <div class="mu">${phrase}</div>
    <div class="legende">${lignes.join("")}</div>`;
}

function carteBudgets(mois) {
  const budgets = etat.budgets.filter(b => b.portee === portee);
  if (budgets.length === 0) return `<h2>Budgets</h2><div class="mu">Aucun budget.</div>`;
  let respectes = 0;
  const lignes = budgets.map(b => {
    const depense = depenseDuMois(b.portee, b.categorie, mois);
    const reste = b.montant - depense;
    if (reste >= 0) respectes++;
    const pct = Math.min(100, Math.round(depense / b.montant * 100));
    return `
      <div class="budget cliquable" data-detail="${b.portee}:${echapper(b.categorie)}" data-mois="${mois}">
        <div class="budget-ligne">
          ${etiquetteCategorie(b.categorie)}
          <span>${centimesVersEuros(depense)} <span class="mu-droite">sur ${centimesVersEuros(b.montant)}</span></span>
        </div>
        <div class="jauge"><div class="jauge-remplie${reste < 0 ? " alerte" : ""}" data-pct="${pct}" style="width:${pct}%"></div></div>
        ${reste < 0 ? `<small class="texte-alerte">Dépassé de ${centimesVersEuros(-reste)}</small>` : ""}
      </div>`;
  }).join("");
  return `<h2>Budgets : ${respectes} respecté${respectes > 1 ? "s" : ""} sur ${budgets.length}</h2>
    <div class="mu">Comparés à tes plafonds d'aujourd'hui.</div>${lignes}`;
}

function dessinerMois(mois) {
  const fin = dateEcheance(mois, 31);
  const avant = dateEcheance(moisPrecedent(mois), 31);
  const { total, parts } = totauxAu(fin);
  const nom = nomDuMois(mois);
  $("passe-patrimoine").innerHTML = htmlPatrimoine({ titre: "Total fin " + nom, total, parts,
    note: signe(total - totauxAu(avant).total) + " sur le mois" });

  const restes = carteReste("commun", mois) + carteReste("perso", mois);
  $("passe-restes").innerHTML = `<h2>Ce qu'il restait fin ${nom}</h2><div class="previsions">${restes}</div>`;
  $("passe-restes").hidden = restes === "";
  $("passe-garde").innerHTML = carteGarde(mois);

  const aDuCommun = etat.comptes.some(c => c.type === "courant" && porteeDuCompte(c.id) === "commun");
  if (!aDuCommun) portee = "perso";
  $("passe-portee").hidden = !aDuCommun;
  for (const b of $("passe-portee").children) {
    b.classList.toggle("actif", b.dataset.porteePasse === portee);
    b.setAttribute("aria-pressed", String(b.dataset.porteePasse === portee));
  }
  $("passe-depenses").innerHTML = `<h2>Où est parti l'argent</h2>${htmlRepartition(portee, "", mois)}
    <button type="button" class="lien-action" data-mouvements="${portee}" data-mois="${mois}">Voir les mouvements</button>`;
  $("passe-budgets").innerHTML = carteBudgets(mois);
}

// Les quinze premiers jours : une ligne pour découvrir le mois qui vient de se terminer, jusqu'à ce qu'il soit vu
function dessinerInvitation(mois) {
  const dernier = moisDecale(-1);
  const utile = mois.includes(dernier) && !etat.bilansVus.includes(dernier) && Number(aujourdhui().slice(8)) <= 15;
  $("carte-bilan").innerHTML = !utile ? "" : `
    <div class="rappel"><span>${majuscule(nomDuMois(dernier))} est terminé.</span>
      <button type="button" class="lien-action" data-mois-accueil="${dernier}">Voir le mois</button></div>`;
}

export function afficherAccueilDuMois() {
  const mois = moisDisponibles();
  if (moisVu && (moisVu === moisCourant() || !moisOuvrable(moisVu, mois))) moisVu = null;
  dessinerTitre(mois);
  dessinerInvitation(mois);
  const genre = !moisVu ? "" : moisVu < moisCourant() ? "passe" : "avenir";
  for (const bloc of $("vue-accueil").children) {
    if (bloc.id === "choix-mois" || bloc.id === "retour-mois") continue;
    bloc.hidden = genre ? !bloc.classList.contains(genre) : bloc.matches(".passe, .avenir");
  }
  if (genre === "passe") dessinerMois(moisVu);
  if (genre === "avenir") dessinerAvenir(moisVu);
}

function choisirMois(mois) {
  moisVu = mois === moisCourant() ? null : mois;
  // Sur ordinateur le calendrier tient sur une ligne : il reste là pour passer d'un mois à l'autre
  choixOuvert = Boolean(moisVu) && bureau.matches;
  anneeVue = (moisVu || moisCourant()).slice(0, 4);
  if (moisVu === moisDecale(-1) && !etat.bilansVus.includes(moisVu)) {
    etat.bilansVus.push(moisVu);
    sauvegarder();
  }
  afficherAccueilDuMois();
  animerJauges();
  window.scrollTo(0, 0);
  // Le bouton touché a été redessiné : la navigation au clavier reprend au même endroit
  ($("choix-mois").querySelector(".actif:not([disabled])") || $("choisir-mois"))?.focus({ preventScroll: true });
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initBilan() {
  initMoisAVenir(afficherAccueilDuMois);
  $("titre-page").addEventListener("click", (e) => {
    if (!e.target.closest("#choisir-mois")) return;
    choixOuvert = !choixOuvert;
    anneeVue = (moisVu || moisCourant()).slice(0, 4);
    afficherAccueilDuMois();
    $("choisir-mois")?.focus({ preventScroll: true });
  });
  $("vue-accueil").addEventListener("click", (e) => {
    const m = e.target.closest("[data-mois-accueil]");
    if (m) choisirMois(m.dataset.moisAccueil);
    if (e.target.closest("#retour-mois")) choisirMois(moisCourant());
    const a = e.target.closest("[data-annee]");
    if (a) {
      anneeVue = String(Number(anneeVue) + Number(a.dataset.annee));
      dessinerTitre(moisDisponibles());
      const fleches = [...$("choix-mois").querySelectorAll("[data-annee]")];
      (fleches.find(f => f.dataset.annee === a.dataset.annee && !f.disabled) || fleches.find(f => !f.disabled))?.focus({ preventScroll: true });
    }
    const p = e.target.closest("[data-portee-passe]");
    if (p) {
      portee = p.dataset.porteePasse;
      dessinerMois(moisVu);
      animerJauges();
    }
  });
  $("passe-depenses").addEventListener("click", cliquerBudget);
  $("passe-budgets").addEventListener("click", cliquerBudget);
  // On retrouve le mois en cours en revenant sur l'Accueil, sauf au retour d'un détour (Mouvements…)
  surChangementDeVue((nom, detour) => {
    if (detour || (!moisVu && !choixOuvert)) return;
    moisVu = null;
    choixOuvert = false;
    afficherAccueilDuMois();
  });
}
