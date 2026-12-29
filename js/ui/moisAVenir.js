// Accueil d'un mois à venir : ce qu'il devrait rester sur chaque compte, et les dépenses imaginées (« et si… »).

import { MOIS_A_VENIR } from "../noyau/bilan.js";
import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { comptesActifs, porteeDuCompte } from "../noyau/comptes.js";
import { ecartMois, moisCourant, nomMois } from "../noyau/dates.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, eurosVersCentimes } from "../noyau/outils.js";
import { projeter } from "../noyau/projection.js";
import { FREQUENCES } from "../noyau/recurrences.js";

// Les hypothèses ne sont jamais enregistrées : elles disparaissent quand on ferme l'appli.
// Elles restent d'un mois à l'autre : une dépense répétée se voit aussi sur les mois suivants.
const hypotheses = { perso: [], commun: [] };
const NOMS = { commun: "Compte commun", perso: "Mes comptes perso" };
let moisVu = null;
let redessiner = () => {};
const $ = id => document.getElementById(id);

const majuscule = texte => texte.charAt(0).toUpperCase() + texte.slice(1);
const signe = montant => (montant > 0 ? "+ " : "− ") + centimesVersEuros(Math.abs(montant));

export const aUnCompte = portee =>
  comptesActifs().some(c => c.type === "courant" && porteeDuCompte(c.id) === portee);

// Aucune rentrée connue sur douze mois : tous les mois sembleraient négatifs
const sansRentree = projection =>
  !projection.slice(1).some(m => m.lignes.some(l => l.montant > 0 && l.type !== "reserve" && l.type !== "hypothese"));

// Mois à venir où un compte finirait dans le rouge, simulation comprise (en rouge dans le calendrier)
export function moisNegatifs() {
  const negatifs = new Set();
  for (const p of ["perso", "commun"]) {
    if (!aUnCompte(p)) continue;
    const projection = projeter(p, MOIS_A_VENIR, hypotheses[p]);
    if (sansRentree(projection)) continue;
    for (const m of projection.slice(1)) if (m.reste < 0) negatifs.add(m.mois);
  }
  return negatifs;
}

// Chaque ligne a une icône et un seul bloc de texte : tout reste aligné
function nomLigne(l) {
  const note = l.note ? " · " + echapper(l.note) : "";
  let dessin, texte;
  if (l.type === "virement") {
    dessin = icone("echange");
    texte = echapper(l.depuis) + " → " + echapper(l.vers) + note;
  } else if (l.type === "reserve") {
    dessin = icone("euro");
    texte = "Déjà reçu ou viré pour ce mois";
  } else if (l.type === "versement") {
    dessin = icone("echange");
    texte = "Versement de " + echapper(l.nom) + " (d'après les derniers mois)";
  } else if (l.type === "hypothese") {
    dessin = icone("plus");
    texte = `<b>${echapper(l.nom)}</b> (simulation)`;
  } else {
    dessin = iconeCategorie(l.categorie);
    texte = nomCategorie(l.categorie) + (l.type === "budget" ? " (budget)" : note);
  }
  return `<span class="avec-icone"><i class="pastille">${dessin}</i><span>${texte}</span></span>`;
}

// Barre du mois : ce qui est déjà pris, l'ajout simulé, ce qu'il reste
function barreMois(m, sans) {
  const ajout = Math.min(m.sorties, Math.max(0, sans.reste - m.reste));
  const parts = [["prises", m.sorties - ajout], ["ajout", ajout], ["reste", Math.max(0, m.reste)]];
  return `<div class="mois-barre" aria-hidden="true">${parts.filter(p => p[1] > 0)
    .map(p => `<i class="${p[0]}" style="flex-grow:${p[1]}"></i>`).join("")}</div>
    <div class="mois-montants"><span>Sorties <b>${centimesVersEuros(m.sorties)}</b></span><span>Rentrées <b>${centimesVersEuros(m.entrees)}</b></span></div>`;
}

function htmlCompte(p) {
  const rang = ecartMois(moisCourant(), moisVu);
  const projection = projeter(p, MOIS_A_VENIR, hypotheses[p]);
  const m = projection[rang];
  const sans = projeter(p, MOIS_A_VENIR)[rang];
  return `<h2>${NOMS[p]}</h2>
    ${sansRentree(projection) ? `
    <div class="rappel"><span>${p === "perso"
      ? "Ton salaire n'est pas compté : ajoute-le en récurrent."
      : "Aucun versement récurrent vers le commun n'est compté."}</span>
      <button type="button" class="lien-action" data-reglage="bloc-recurrents">Ajouter</button></div>` : ""}
    <div class="mu">Il devrait rester fin ${nomMois(moisVu)}</div>
    <div class="moyen${m.reste < 0 ? " texte-alerte" : ""}">${centimesVersEuros(m.reste)}</div>
    ${m.reste !== sans.reste ? `<div class="mu">${centimesVersEuros(sans.reste)} sans la simulation</div>` : ""}
    <div class="mois-prevu${m.reste < 0 ? " negatif" : ""}">${barreMois(m, sans)}
      ${m.lignes.map(l => `<div class="ligne">${nomLigne(l)}<span>${signe(l.montant)}</span></div>`).join("")}</div>`;
}

function htmlHypotheses() {
  const deuxComptes = aUnCompte("perso") && aUnCompte("commun");
  return ["commun", "perso"].flatMap(p => hypotheses[p].map((h, i) => `
    <div class="op">
      <div>${echapper(h.nom)}<small>${h.frequence === 0 ? "Une fois, en " : majuscule(FREQUENCES[h.frequence]) + ", dès "}${nomMois(h.debut)}${deuxComptes ? (p === "commun" ? " · commun" : " · perso") : ""}</small></div>
      <span>${signe(h.sens === "revenu" ? h.montant : -h.montant)}</span>
      <button type="button" class="supprimer" data-hypothese="${p}:${i}" aria-label="Retirer de la simulation">${icone("croix")}</button>
    </div>`)).join("");
}

export function dessinerAvenir(mois) {
  if (mois !== moisVu) $("message-hypothese").textContent = "";
  moisVu = mois;
  const presents = ["commun", "perso"].filter(aUnCompte);
  for (const p of ["commun", "perso"]) {
    const zone = $("avenir-" + p);
    zone.hidden = !presents.includes(p);
    zone.classList.toggle("seul", presents.length === 1);
    zone.innerHTML = zone.hidden ? "" : htmlCompte(p);
  }
  const choix = $("hypothese-portee");
  choix.hidden = presents.length < 2;
  if (!presents.includes(choix.value)) choix.value = presents[0];
  $("hypotheses").innerHTML = htmlHypotheses();
}

function ajouterHypothese() {
  const message = $("message-hypothese");
  const montant = eurosVersCentimes($("hypothese-montant").value);
  if (isNaN(montant) || montant <= 0) {
    message.textContent = "Montant invalide";
    return;
  }
  const portee = $("hypothese-portee").value;
  const sens = $("hypothese-sens").value;
  const rang = ecartMois(moisCourant(), moisVu);
  const avant = projeter(portee, rang, hypotheses[portee])[rang].reste;
  hypotheses[portee].push({
    nom: $("hypothese-nom").value.trim().slice(0, 40) || (sens === "revenu" ? "Rentrée" : "Dépense"),
    montant: montant, sens: sens,
    frequence: Number($("hypothese-frequence").value),
    debut: moisVu
  });
  $("hypothese-montant").value = "";
  $("hypothese-nom").value = "";
  redessiner();
  // Sur téléphone, le résultat est plus haut dans la page : on le redit ici
  const apres = projeter(portee, rang, hypotheses[portee])[rang].reste;
  message.textContent = `${NOMS[portee]} : il resterait ${centimesVersEuros(apres)} au lieu de ${centimesVersEuros(avant)}.`;
}

// Branche les écouteurs d'événements de ce module (appelé une fois par bilan.js).
// apresChangement : redessine l'Accueil, calendrier compris
export function initMoisAVenir(apresChangement) {
  redessiner = apresChangement;
  $("hypothese-frequence").innerHTML = `<option value="0">Une seule fois</option>` + Object.entries(FREQUENCES)
    .map(([n, nom]) => `<option value="${n}">${majuscule(nom)}</option>`).join("");
  $("bouton-hypothese").addEventListener("click", ajouterHypothese);
  $("hypotheses").addEventListener("click", (e) => {
    const retirer = e.target.closest("[data-hypothese]");
    if (!retirer) return;
    const [portee, rang] = retirer.dataset.hypothese.split(":");
    hypotheses[portee].splice(Number(rang), 1);
    $("message-hypothese").textContent = "";
    redessiner();
  });
}
