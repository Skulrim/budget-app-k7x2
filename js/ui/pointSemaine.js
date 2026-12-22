// Accueil : le point de la semaine (série de semaines à jour avec la banque), et la fête quand il est réussi.

import { comptesActifs, porteeDuCompte } from "../noyau/comptes.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { aujourdhui, debutSemaine, quandLisible } from "../noyau/dates.js";
import { dernierControle } from "../noyau/pointage.js";
import { echapper } from "../noyau/outils.js";
import { enregistrerPoint, serieDePoints } from "../noyau/pointSemaine.js";
import { cacherEnDouceur, montrer } from "./animations.js";

const ETAPES = { 4: "Un mois complet à jour", 12: "Trois mois à jour", 26: "Six mois à jour", 52: "Un an à jour" };
const NOMS_SEMAINES = { faite: "à jour", encours: "en cours", pardonnee: "oubliée, sans conséquence", vide: "pas de point" };

function semainesAJour(n) {
  return n + (n > 1 ? " semaines à jour" : " semaine à jour");
}

function points(s) {
  const lecture = s.semaines.map(x => NOMS_SEMAINES[x]).join(", ");
  return `<div class="semaines" role="img" aria-label="Les 8 dernières semaines : ${lecture}">`
    + s.semaines.map(x => `<i class="${x}"></i>`).join("") + `</div>`;
}

export function afficherPointSemaine() {
  const zone = document.getElementById("carte-point");
  const courants = comptesActifs().filter(c => c.type === "courant");
  if (courants.length === 0 || etat.operations.length === 0) {
    zone.innerHTML = "";
    return;
  }
  const s = serieDePoints();
  let titre = semainesAJour(s.nombre), texte;
  if (s.faite) texte = "Prochain point à partir de lundi.";
  else if (s.dernierOubliee) texte = "Semaine dernière oubliée, ce n'est pas grave : fais le point d'ici dimanche pour garder ta série.";
  else if (s.nombre > 0) texte = "Fais le point d'ici dimanche pour continuer ta série.";
  else {
    titre = "Le point de la semaine";
    texte = s.record > 0
      ? `Ton record : ${semainesAJour(s.record)}. On repart ?`
      : "Compare ton solde avec ta banque, ça prend 2 minutes.";
  }
  const portee = courants.some(c => porteeDuCompte(c.id) === "perso") ? "perso" : "commun";
  // Le commun déjà vérifié cette semaine, par l'un ou par l'autre
  const commun = courants.filter(c => porteeDuCompte(c.id) === "commun" && dernierControle(c.id)
    && debutSemaine(dernierControle(c.id)) === debutSemaine(aujourdhui()))
    .map(c => `<span>${echapper(c.nom)} vérifié ${quandLisible(dernierControle(c.id))}</span>`).join("");
  zone.innerHTML = `
    <div class="point-semaine">
      <div><b>${titre}</b><span>${texte}</span>${commun}${s.nombre > 0 || s.record > 0 ? points(s) : ""}</div>
      ${s.faite ? "" : `<button type="button" class="lien-action principal" data-verifier="${portee}">Faire le point</button>`}
    </div>`;
}

// Appelé quand le solde d'un compte courant correspond à la banque. Fête le premier point de la semaine.
export function pointReussi() {
  if (!enregistrerPoint()) return;
  sauvegarder();
  afficherPointSemaine();
  const s = serieDePoints();
  if (document.activeElement) document.activeElement.blur(); // referme le clavier du téléphone
  const etape = ETAPES[s.nombre];
  const texte = etape ? "Belle étape. Tes comptes sont justes et rien ne t'échappe."
    : s.nombre === 1 ? "Ta série commence. Rendez-vous la semaine prochaine."
    : s.nombre === s.record ? "C'est ton record. Rendez-vous la semaine prochaine."
    : "Tes comptes sont justes. Rendez-vous la semaine prochaine.";
  const fete = document.getElementById("fete");
  const confettis = Array.from({ length: etape ? 60 : 28 }, (_, i) => {
    const angle = Math.random() * 2 * Math.PI, distance = 90 + Math.random() * 150;
    return `<i style="--x:${Math.round(Math.cos(angle) * distance)}px;--y:${Math.round(Math.sin(angle) * distance)}px;`
      + `--r:${Math.round(Math.random() * 540)}deg;--d:${Math.round(Math.random() * 200)}ms;background:var(--s${i % 6 + 1})"></i>`;
  }).join("");
  fete.innerHTML = `
    <div class="fete-contenu" role="dialog" aria-modal="true" aria-labelledby="fete-titre">
      <div class="fete-rond"><div class="confettis" aria-hidden="true">${confettis}</div>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" pathLength="1"/></svg></div>
      <h2 id="fete-titre">${etape || semainesAJour(s.nombre)}</h2>
      <p>${texte}</p>
      ${points(s)}
      <button type="button" class="lien-action principal">Continuer</button>
    </div>`;
  montrer(fete);
  fete.querySelector("button").focus({ preventScroll: true });
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initPointSemaine() {
  document.getElementById("fete").addEventListener("click", (e) => {
    if (e.target === e.currentTarget || e.target.closest("button")) cacherEnDouceur(e.currentTarget);
  });
}
