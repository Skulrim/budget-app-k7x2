// Écran « Prochains mois » : ce qu'il restera à la fin de chaque mois, avec des dépenses imaginées (« et si… »).

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { comptesActifs, porteeDuCompte } from "../noyau/comptes.js";
import { ajouterMois, moisCourant, nomMois } from "../noyau/dates.js";
import { icone } from "../noyau/icones.js";
import { centimesVersEuros, echapper, eurosVersCentimes } from "../noyau/outils.js";
import { projeter } from "../noyau/projection.js";
import { FREQUENCES } from "../noyau/recurrences.js";
import { afficherVue, retourner } from "./navigation.js";

// Les hypothèses ne sont jamais enregistrées : elles disparaissent quand on ferme l'appli
const s = { portee: "perso", nb: 6, hypotheses: { perso: [], commun: [] }, ouverts: new Set() };
const $ = id => document.getElementById(id);

function majuscule(texte) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

function signe(montant) {
  return (montant > 0 ? "+ " : "− ") + centimesVersEuros(Math.abs(montant));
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
  } else if (l.type === "hypothese") {
    dessin = icone("plus");
    texte = `<b>${echapper(l.nom)}</b> (simulation)`;
  } else {
    dessin = iconeCategorie(l.categorie);
    texte = nomCategorie(l.categorie) + (l.type === "budget" ? " (budget)" : note);
  }
  return `<span class="avec-icone"><i class="pastille">${dessin}</i><span>${texte}</span></span>`;
}

// Barre d'un mois (ce qui est déjà pris, l'ajout simulé, ce qu'il reste), puis sorties et rentrées
function barreMois(m, sans) {
  if (m.entrees === null) return "";
  const ajout = Math.min(m.sorties, Math.max(0, sans.reste - m.reste));
  const parts = [["prises", m.sorties - ajout], ["ajout", ajout], ["reste", Math.max(0, m.reste)]];
  return `<span class="mois-barre" aria-hidden="true">`
    + parts.filter(p => p[1] > 0).map(p => `<i class="${p[0]}" style="flex-grow:${p[1]}"></i>`).join("") + `</span>
        <span class="mois-montants"><span>Sorties <b>${centimesVersEuros(m.sorties)}</b></span><span>Rentrées <b>${centimesVersEuros(m.entrees)}</b></span></span>`;
}

function htmlMois(m, sans) {
  const change = m.reste - sans.reste;
  const detail = m.entrees === null
    ? `<div class="mu">Le détail du mois en cours est sur l'accueil : touche la prévision.</div>`
    : "";
  return `
    <details class="mois-prevu${m.reste < 0 ? " negatif" : ""}" data-mois-prevu="${m.mois}"${s.ouverts.has(m.mois) ? " open" : ""}>
      <summary>
        <span class="mois-prevu-nom">${majuscule(nomMois(m.mois))}${m.entrees === null ? `
          <small>Avec ton solde actuel</small>` : ""}</span>
        <span class="mois-prevu-reste">${centimesVersEuros(m.reste)}
          ${change !== 0 ? `<small>${centimesVersEuros(sans.reste)} sans l'ajout</small>` : ""}</span>
        ${barreMois(m, sans)}
      </summary>
      ${m.lignes.map(l => `<div class="ligne">${nomLigne(l)}<span>${signe(l.montant)}</span></div>`).join("")}
      ${detail}
    </details>`;
}

export function afficherProchainsMois() {
  if ($("vue-prochains").hidden) return;
  const hypotheses = s.hypotheses[s.portee];
  for (const b of document.querySelectorAll("[data-portee-prochains]")) {
    b.classList.toggle("actif", b.dataset.porteeProchains === s.portee);
  }
  $("hypotheses").innerHTML = hypotheses.map((h, i) => `
    <div class="op">
      <div>${echapper(h.nom)}<small>${h.frequence === 0 ? "Une fois, en " : majuscule(FREQUENCES[h.frequence]) + ", dès "}${nomMois(h.debut)}</small></div>
      <span>${signe(h.sens === "revenu" ? h.montant : -h.montant)}</span>
      <button type="button" class="supprimer" data-hypothese="${i}" aria-label="Retirer de la simulation">${icone("croix")}</button>
    </div>`).join("");
  const aDesComptes = comptesActifs().some(c => c.type === "courant" && porteeDuCompte(c.id) === s.portee);
  $("prochains-plus").hidden = !aDesComptes || s.nb >= 12;
  if (!aDesComptes) {
    $("prochains-liste").innerHTML = `<div class="mu">Ajoute d'abord un compte courant ${s.portee}.</div>`;
    return;
  }
  const avec = projeter(s.portee, s.nb, hypotheses);
  const sans = projeter(s.portee, s.nb);
  // Sans rentrée connue, tous les mois à venir seraient négatifs : on le dit
  const sansRentree = sans.slice(1).every(m => !m.lignes.some(l => l.montant > 0 && l.type !== "reserve"));
  $("prochains-liste").innerHTML = (sansRentree ? `
    <div class="rappel"><span>${s.portee === "perso"
      ? "Ton salaire n'est pas compté : ajoute-le en récurrent."
      : "Aucun versement récurrent vers le commun n'est compté."}</span>
      <button type="button" class="lien-action" data-reglage="bloc-recurrents">Ajouter</button></div>` : "")
    + `<div class="mois-legende"><span><i class="prises"></i>Récurrents et budgets</span>${hypotheses.length > 0
      ? `<span><i class="ajout"></i>Simulation</span>` : ""}<span><i class="reste"></i>Il reste</span></div>`
    + avec.map((m, i) => htmlMois(m, sans[i])).join("");
}

function ajouterHypothese() {
  const montant = eurosVersCentimes($("hypothese-montant").value);
  if (isNaN(montant) || montant <= 0) {
    $("message-hypothese").textContent = "Montant invalide";
    return;
  }
  $("message-hypothese").textContent = "";
  const sens = $("hypothese-sens").value;
  s.hypotheses[s.portee].push({
    nom: $("hypothese-nom").value.trim().slice(0, 40) || (sens === "revenu" ? "Rentrée" : "Dépense"),
    montant: montant, sens: sens,
    frequence: Number($("hypothese-frequence").value),
    debut: $("hypothese-debut").value
  });
  $("hypothese-montant").value = "";
  $("hypothese-nom").value = "";
  afficherProchainsMois();
}

function ouvrir() {
  $("hypothese-debut").innerHTML = Array.from({ length: 13 }, (_, n) => ajouterMois(moisCourant(), n))
    .map(m => `<option value="${m}">Dès ${nomMois(m)}</option>`).join("");
  $("hypothese-debut").selectedIndex = 1;
  $("message-hypothese").textContent = "";
  s.nb = 6;
  s.ouverts.clear();
  afficherVue("prochains");
  afficherProchainsMois();
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initProchainsMois() {
  $("hypothese-frequence").innerHTML = Object.entries(FREQUENCES)
    .map(([n, nom]) => `<option value="${n}">${majuscule(nom)}</option>`).join("") + `<option value="0">Une seule fois</option>`;
  $("ouvrir-prochains").addEventListener("click", ouvrir);
  $("fermer-prochains").addEventListener("click", () => retourner());
  $("bouton-hypothese").addEventListener("click", ajouterHypothese);
  $("prochains-plus").addEventListener("click", () => {
    s.nb = 12;
    afficherProchainsMois();
  });
  $("vue-prochains").addEventListener("click", (e) => {
    const portee = e.target.closest("[data-portee-prochains]");
    if (portee) {
      s.portee = portee.dataset.porteeProchains;
      afficherProchainsMois();
    }
    const retirer = e.target.closest("[data-hypothese]");
    if (retirer) {
      s.hypotheses[s.portee].splice(Number(retirer.dataset.hypothese), 1);
      afficherProchainsMois();
    }
  });
  // Un mois déplié le reste quand la liste est redessinée
  $("prochains-liste").addEventListener("toggle", (e) => {
    const mois = e.target.dataset.moisPrevu;
    if (!mois) return;
    if (e.target.open) s.ouverts.add(mois);
    else s.ouverts.delete(mois);
  }, true);
}
