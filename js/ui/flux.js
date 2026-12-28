// Écran Analyse : ce que je garde chaque mois, le trajet de mon argent, et le coût des abonnements.

import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { moisCourant, moisDecale, moisEntre } from "../noyau/dates.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { chargesFixes, fluxDuMois, trajet } from "../noyau/flux.js";
import { centimesVersEuros, echapper, eurosRonds } from "../noyau/outils.js";
import { FREQUENCES } from "../noyau/recurrences.js";

let moisChoisi = null; // null = le dernier mois terminé

const enMois = (mois, format) => new Date(mois + "-15T12:00:00").toLocaleDateString("fr-FR", { month: format });

// « d'avril », « d'octobre », « de mai »
const deMois = mois => {
  const nom = enMois(mois, "long");
  return (/^[aeiou]/.test(nom) ? "d'" : "de ") + nom;
};

export function afficherFlux() {
  const zone = document.getElementById("carte-flux");
  const courant = moisCourant();
  const mois = moisEntre(moisDecale(-5), courant).map(m => ({ mois: m, flux: fluxDuMois(m) }));
  const avecRevenu = mois.filter(m => m.flux.taux !== null);
  if (avecRevenu.length === 0) {
    zone.innerHTML = `<div class="bloc"><h2>Ce que tu gardes</h2><div class="mu">Dès qu'un revenu sera noté sur un compte perso, tu verras ici ce que tu en gardes.</div></div>`;
    return;
  }
  const vu = avecRevenu.find(m => m.mois === moisChoisi)
    || avecRevenu.filter(m => m.mois !== courant).pop() || avecRevenu[0];
  const { flux } = vu;
  const enCours = vu.mois === courant;
  const max = Math.max(1, ...avecRevenu.map(m => m.flux.taux));

  const colonnes = mois.map(({ mois: m, flux: f }) => `
    <button type="button" class="histo-col${m === vu.mois ? " courant" : ""}" data-mois-flux="${m}" aria-pressed="${m === vu.mois}"${f.taux === null ? " disabled" : ""}>
      <small class="histo-val${f.taux < 0 ? " texte-alerte" : ""}">${f.taux === null ? "—" : String(f.taux).replace("-", "−") + " %"}</small>
      <span class="histo-zone"><span class="histo-barre" style="height:${f.taux > 0 ? Math.max(4, Math.round(f.taux / max * 100)) : 0}%"></span></span>
      <small class="histo-mois">${enMois(m, "short")}</small>
    </button>`).join("");

  zone.innerHTML = `
    <div class="bloc c5">
    <h2>Ce que tu gardes</h2>
    <div class="moyen${flux.garde < 0 ? " texte-alerte" : ""}">${flux.garde < 0 ? "− " : ""}${centimesVersEuros(Math.abs(flux.garde))}</div>
    <div class="mu">${flux.garde < 0
      ? `Il est parti plus que les ${centimesVersEuros(flux.gagne)} gagnés en ${enMois(vu.mois, "long")}`
      : `${enCours ? "Gardés pour l'instant" : "Gardés"} sur les ${centimesVersEuros(flux.gagne)} gagnés en ${enMois(vu.mois, "long")}`}</div>
    <div class="histo flux-mois">${colonnes}</div>
    </div>
    <div class="bloc c7">
    <h2>Le trajet de ton argent ${deMois(vu.mois)}</h2>
    ${dessinerTrajet(flux)}
    </div>`;
}

const NOMS_ARRIVEE = { gagne: "Gagné", commun: "Revenu du commun", epargne: "Pris sur l'épargne", reste: "Pris sur ton compte" };
const NOMS_DEPART = { commun: "Vers le commun", autres: "Autres dépenses", epargne: "Mis de côté", reste: "Resté sur ton compte" };
// Une couleur par destination ; les dépenses ont toutes la même
const COULEURS = { gagne: 1, commun: 4, depense: 3, autres: 3, epargne: 1, reste: 2 };

const LARGEUR = 130, PLEIN = 190, BARRE = 8, LIGNE = 42;

// Chaque ligne à droite a au moins la hauteur de son texte ; les rubans gardent la vraie proportion.
function dessinerTrajet(flux) {
  const { arrivees, departs } = trajet(flux);
  const total = departs.reduce((s, d) => s + d.montant, 0);
  const haut = montant => montant / total * PLEIN;
  const lignes = departs.map(d => Math.max(LIGNE, haut(d.montant) + 6));
  const H = Math.max(PLEIN, lignes.reduce((s, h) => s + h, 0));
  let gauche = (H - PLEIN) / 2, droite = 0;
  const x1 = BARRE, x2 = LARGEUR - BARRE, xm = LARGEUR / 2;

  let yArrivee = gauche;
  const barresArrivee = arrivees.map(a => {
    const h = haut(a.montant);
    const barre = `<rect class="f${a.type === "gagne" ? 1 : 6}" x="0" y="${yArrivee.toFixed(1)}" width="${BARRE}" height="${h.toFixed(1)}"/>`;
    yArrivee += h;
    return barre;
  }).join("");

  const rubans = departs.map((d, i) => {
    const h = haut(d.montant);
    const y2 = droite + (lignes[i] - h) / 2;
    const [a, b, c, e] = [gauche, y2, y2 + h, gauche + h].map(v => v.toFixed(1));
    gauche += h;
    droite += lignes[i];
    const f = "f" + COULEURS[d.type];
    return `<path class="ruban ${f}" d="M${x1},${a} C${xm},${a} ${xm},${b} ${x2},${b} V${c} C${xm},${c} ${xm},${e} ${x1},${e} Z"/>
      <rect class="${f}" x="${x2}" y="${b}" width="${BARRE}" height="${Math.max(2, h).toFixed(1)}"/>`;
  }).join("");

  const pct = montant => {
    const p = montant / total * 100;
    return p < 1 ? "< 1 %" : Math.round(p) + " %";
  };
  return `
    <div class="trajet-source">${arrivees.map(a => `<span>${NOMS_ARRIVEE[a.type]} <strong>${eurosRonds(a.montant)}</strong></span>`).join("")}</div>
    <div class="trajet">
      <svg viewBox="0 0 ${LARGEUR} ${H.toFixed(1)}" width="${LARGEUR}" height="${H.toFixed(1)}" aria-hidden="true">${barresArrivee}${rubans}</svg>
      <div>${departs.map((d, i) => `
        <div class="trajet-ligne" style="height:${lignes[i].toFixed(1)}px">
          <div><span>${d.type === "depense" ? nomCategorie(d.categorie) : NOMS_DEPART[d.type]}</span><small>${pct(d.montant)}</small></div>
          <strong>${eurosRonds(d.montant)}</strong>
        </div>`).join("")}</div>
    </div>`;
}

// ===== Abonnements =====
export function afficherAbonnements() {
  const zone = document.getElementById("carte-abonnements");
  const ouvert = Boolean(document.querySelector("#choix-abonnements[open]"));
  const charges = chargesFixes();
  const liste = charges.filter(c => c.abonnement);
  const gerer = `<button type="button" class="lien-action" data-reglage="bloc-recurrents">Gérer mes récurrents</button>`;
  if (charges.length === 0) {
    zone.innerHTML = `<div class="mu">Ajoute tes abonnements dans les récurrents pour voir ce qu'ils coûtent sur un an.</div>${gerer}`;
    return;
  }
  const total = l => l.reduce((s, c) => s + c.parAn, 0);
  const commun = total(liste.filter(c => c.portee === "commun"));
  const nom = r => r.note ? echapper(r.note) : nomCategorie(r.categorie);
  const rythme = ({ r, portee }) => `<small>${centimesVersEuros(r.montant)} ${FREQUENCES[r.frequence || 1]}${portee === "commun" ? " · commun" : ""}</small>`;
  zone.innerHTML = (liste.length === 0
    ? `<div class="mu">Aucun abonnement pour l'instant. Coche-les dans la liste ci-dessous.</div>`
    : `<div class="moyen">${eurosRonds(total(liste))} par an</div>
      <div class="mu">Soit ${eurosRonds(total(liste) / 12)} par mois${commun > 0 ? `, dont ${eurosRonds(commun / 12)} payés par le commun` : ""}</div>`
      + liste.map(c => `
      <div class="op">
        <i class="pastille">${iconeCategorie(c.r.categorie)}</i>
        <div>${nom(c.r)}${rythme(c)}</div>
        <span>${eurosRonds(c.parAn)}<small>par an</small></span>
      </div>`).join(""))
    + `<details class="repliable" id="choix-abonnements"${ouvert ? " open" : ""}>
      <summary>Choisir ce qui est un abonnement</summary>
      ${charges.map(c => `
      <label class="op">
        <input type="checkbox" data-abonnement="${c.r.id}"${c.abonnement ? " checked" : ""}>
        <div>${nom(c.r)}${rythme(c)}</div>
      </label>`).join("")}
    </details>${gerer}`;
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initFlux() {
  document.getElementById("carte-flux").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mois-flux]");
    if (!b) return;
    moisChoisi = b.dataset.moisFlux;
    afficherFlux();
  });
  document.getElementById("carte-abonnements").addEventListener("change", (e) => {
    const r = etat.recurrentes.find(x => x.id === e.target.dataset.abonnement);
    if (!r) return;
    r.abonnement = e.target.checked;
    sauvegarder();
    afficherAbonnements();
  });
}
