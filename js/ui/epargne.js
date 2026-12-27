// Onglet Livrets : matelas de sécurité, plans d'épargne, objectifs d'achat.

import { comptesActifs, estPlacement, iconeType, porteeDuCompte, totalPar } from "../noyau/comptes.js";
import { dateLisible, moisCourant, nomMois } from "../noyau/dates.js";
import { iconeCategorie, nomCategorie } from "../noyau/categories.js";
import { FREQUENCES, provisions } from "../noyau/recurrences.js";
import { icone } from "../noyau/icones.js";
import { totalEnveloppes, totalMisDeCote, virementsVersLeMois } from "../noyau/epargne.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { depensesMensuelles, partDuCommunEstimee } from "../noyau/operations.js";
import { centimesVersEuros, echapper, eurosVersCentimes, ligneMontant, normaliser, nouvelEnregistrement } from "../noyau/outils.js";
import { rafraichir } from "../rendu.js";
import { montrerNotif, supprimerAvecAnnulation } from "./notifications.js";

// Bandeau du haut : total des livrets et versements nets du mois
export function afficherBandeauLivrets() {
  const zone = document.getElementById("carte-livrets");
  const livrets = comptesActifs().filter(c => c.type === "livret");
  if (livrets.length === 0) {
    zone.innerHTML = "";
    return;
  }
  const ids = new Set(livrets.map(c => c.id));
  const mois = moisCourant();
  let flux = 0;
  for (const v of etat.virements) {
    if (!v.date.startsWith(mois)) continue;
    if (ids.has(v.versId)) flux += v.montant;
    if (ids.has(v.depuisId)) flux -= v.montant;
  }
  const signe = flux >= 0 ? "+" : "−";
  const enveloppes = totalEnveloppes();
  zone.innerHTML = `
    <div class="total-page">
        <div class="petit">Total des livrets</div>
        <div class="gros">${centimesVersEuros(totalPar(c => c.type === "livret"))}</div>
        <div class="petit">${signe} ${centimesVersEuros(Math.abs(flux))} ce mois-ci (versements nets)</div>
    </div>
    ${enveloppes > 0 ? ligneMontant("Dont réservé à tes objectifs d'achat", enveloppes) : ""}`;
}
// Livrets perso uniquement : le matelas et les objectifs d'achat sont privés
// (un livret commun appartient au foyer, il ne couvre pas mes seuls besoins).
const estLivretPerso = c => c.type === "livret" && porteeDuCompte(c.id) === "perso";

export function afficherMatelas() {
  const zone = document.getElementById("carte-matelas");
  const mois = etat.reglages.moisMatelas;
  document.getElementById("choix-mois-matelas").value = String(mois);
  // Ma part du commun : choisie, sinon d'après les versements de chacun, sinon la moitié
  const choisie = etat.reglages.partCommun;
  const estimee = partDuCommunEstimee();
  const part = choisie ?? estimee ?? 50;
  const choixPart = document.getElementById("choix-part-commun");
  choixPart.hidden = !comptesActifs().some(c => c.type === "courant" && porteeDuCompte(c.id) === "commun");
  choixPart.options[0].textContent = estimee === null
    ? "Ma part du commun : 50 % (par défaut)"
    : `Ma part du commun : ${estimee} % (calculée)`;
  choixPart.value = choisie === undefined ? "" : String(choisie);
  const ref = depensesMensuelles(part);
  if (ref.montant <= 0) {
    zone.innerHTML = `<div class="mu">Ajoute des dépenses ou des budgets pour calculer ton objectif.</div>`;
    return;
  }
  const livrets = Math.max(0, totalPar(estLivretPerso) - totalEnveloppes());
  const cible = ref.montant * mois;
  const ratio = livrets / cible;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const couverts = (livrets / ref.montant).toFixed(1).replace(".", ",");
  const atteint = ratio >= 1;
  zone.innerHTML = `
    <div class="mu">Tes livrets perso, hors objectifs d'achat, couvrent</div>
    <div class="moyen">${couverts} mois de dépenses</div>
    <div class="ligne"><span>${centimesVersEuros(livrets)}</span><span>sur ${centimesVersEuros(cible)}</span></div>
    <div class="jauge"><div class="jauge-remplie" data-pct="${pct}" style="width:${pct}%"></div></div>
    ${atteint
      ? `<div class="succes">Objectif atteint</div>`
      : `<div class="mu">Il manque ${centimesVersEuros(cible - livrets)}</div>`}
    <div class="mu">${ref.historique ? "Tes dépenses, en moyenne" : "D'après tes budgets"} : ${centimesVersEuros(ref.montant)} par mois</div>
    ${ref.commun > 0
      ? `<div class="mu">${centimesVersEuros(ref.perso)} perso + ${centimesVersEuros(ref.commun)} pour ta part du commun (${part} %)</div>`
      : ""}`;
}

// Dépenses trimestrielles, annuelles… : combien mettre de côté chaque mois
export function afficherProvisions() {
  const zone = document.getElementById("carte-provisions");
  const liste = provisions();
  if (liste.length === 0) {
    zone.innerHTML = `<div class="mu">Aucune dépense rare. Tes récurrents trimestriels, semestriels ou annuels (assurance, taxe foncière…) apparaîtront ici avec ce qu'il faut mettre de côté chaque mois.</div>`;
    return;
  }
  const total = (portee) => liste.filter(p => p.portee === portee).reduce((s, p) => s + p.mensuel, 0);
  const totaux = [["perso", "perso"], ["commun", "commun"]]
    .filter(([p]) => total(p) > 0)
    .map(([p, t]) => `<strong>${centimesVersEuros(total(p))}</strong> ${t}`).join(" + ");
  zone.innerHTML = `
    <div class="mu">À mettre de côté chaque mois : ${totaux}</div>
    ${liste.map(p => {
      const nom = p.r.note || nomCategorie(p.r.categorie);
      const quand = p.moisRestants === 0 ? "ce mois-ci" : nomMois(p.prochaine);
      return `
      <div class="op">
        <i class="pastille">${iconeCategorie(p.r.categorie)}</i>
        <div>${echapper(nom)}${p.portee === "commun" ? " · commun" : ""}
          <small>${centimesVersEuros(p.r.montant)} ${echapper(FREQUENCES[p.r.frequence] || "")} · prochaine : ${echapper(quand)}</small>
          <small>Devrait être de côté aujourd'hui : ${centimesVersEuros(p.attendu)}</small>
        </div>
        <span>${centimesVersEuros(p.mensuel)}<small>par mois</small></span>
      </div>`;
    }).join("")}`;
}

export function afficherObjectifs() {
  const zone = document.getElementById("liste-objectifs");
  const choix = document.getElementById("objectif-choix");
    document.getElementById("bloc-mises").hidden = etat.objectifs.length === 0;
  const memoire = choix.value;
  zone.innerHTML = "";
  choix.innerHTML = "";
  for (const o of etat.objectifs) {
    const mis = totalMisDeCote(o.id);
    const ratio = mis / o.cible;
    const pct = Math.min(100, Math.round(ratio * 100));
    zone.innerHTML += `
      <div class="budget">
        <div class="budget-ligne">
          <span>${echapper(o.nom)}</span>
          <span>${centimesVersEuros(mis)} <span class="mu-droite">sur ${centimesVersEuros(o.cible)}</span>
            <button class="supprimer" data-objectif="${o.id}"
              aria-label="Supprimer l'objectif">${icone("croix")}</button></span>
        </div>
        <div class="jauge"><div class="jauge-remplie" data-pct="${pct}" style="width:${pct}%"></div></div>
        ${ratio >= 1
          ? `<div class="succes">Objectif atteint</div>`
          : `<small class="mu">Il manque ${centimesVersEuros(o.cible - mis)}</small>`}
      </div>`;
    choix.innerHTML += `<option value="${o.id}">${echapper(o.nom)}</option>`;
  }
  if (etat.objectifs.length === 0) {
    zone.innerHTML = `<div class="mu">Aucun objectif d'achat (voyage, écran…).</div>`;
  }
  zone.innerHTML += `<button type="button" class="lien-action" data-creer="objectif">Nouvel objectif</button>`;
  if (memoire) choix.value = memoire;

  const controle = document.getElementById("controle-objectifs");
  const livrets = totalPar(estLivretPerso);
  const enveloppes = totalEnveloppes();
  if (etat.objectifs.length === 0) {
    controle.innerHTML = "";
  } else if (enveloppes > livrets) {
    controle.innerHTML = `<small class="texte-alerte">Tes objectifs totalisent ${centimesVersEuros(enveloppes)}, mais tes livrets perso ne contiennent que ${centimesVersEuros(livrets)} : vérifie que l'argent est bien de côté.</small>`;
  } else {
    controle.innerHTML = `<small class="mu">${centimesVersEuros(enveloppes)} de tes ${centimesVersEuros(livrets)} de livrets perso sont réservés à tes objectifs.</small>`;
  }
}

export function afficherMises() {
  const zone = document.getElementById("liste-mises");
  zone.innerHTML = "";
  const recentes = [...etat.misesDeCote]
    .sort((a, b) => b.creeLe - a.creeLe)
    .slice(0, 10);
  for (const m of recentes) {
    const o = etat.objectifs.find(x => x.id === m.objectifId);
    const retrait = m.montant < 0;
    zone.innerHTML += `
      <div class="op">
        <div>${echapper(o ? o.nom : "?")}<small>${dateLisible(m.date)}${retrait ? " · Retrait" : ""}</small></div>
        <span class="${retrait ? "" : "revenu"}">${retrait ? "−" : "+"} ${centimesVersEuros(Math.abs(m.montant))}</span>
        <button class="supprimer" data-mise="${m.id}" aria-label="Supprimer">${icone("croix")}</button>
      </div>`;
  }
}

export function ajouterPlan(compteId, texteMontant) {
  const montant = eurosVersCentimes(texteMontant);
  if (!compteId) return { ok: false, message: "Crée d'abord un livret, un PEA ou une assurance vie" };
  if (isNaN(montant) || montant <= 0) return { ok: false, message: "Montant invalide" };
  const existant = etat.plansEpargne.find(p => p.compteId === compteId);
  if (existant) existant.montant = montant;
  else etat.plansEpargne.push({ ...nouvelEnregistrement("e"), compteId: compteId, montant: montant });
  sauvegarder();
  rafraichir();
  return { ok: true, message: existant ? "Plan mis à jour" : "Plan ajouté" };
}

function enregistrerPlan() {
  const r = ajouterPlan(
    document.getElementById("plan-compte").value,
    document.getElementById("plan-montant").value);
  document.getElementById("message-plan").textContent = r.message;
  if (r.ok) document.getElementById("plan-montant").value = "";
}

function dessinerPlans(idZone, filtre) {
  const genre = idZone === "liste-plans-livrets" ? "livret" : "placement";
  const zone = document.getElementById(idZone);
  const plans = etat.plansEpargne.filter(p => {
    const c = etat.comptes.find(x => x.id === p.compteId);
    return c && !c.archive && filtre(c);
  });
  if (plans.length === 0) {
    zone.innerHTML = `<div class="mu">Aucun plan d'épargne.</div>
      <button type="button" class="lien-action" data-creer="plan:${genre}">Ajouter un plan</button>`;
    return;
  }
  zone.innerHTML = plans.map(p => {
    const c = etat.comptes.find(x => x.id === p.compteId);
    const fait = virementsVersLeMois(p.compteId);
    const ratio = fait / p.montant;
    const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    return `
      <div class="budget">
        <div class="budget-ligne">
          <span class="avec-icone">${iconeType(c.type)}<span>${echapper(c.nom)}</span></span>
          <span>${centimesVersEuros(fait)} <span class="mu-droite">sur ${centimesVersEuros(p.montant)}</span>
            <button class="supprimer" data-plan="${p.id}" aria-label="Retirer ce plan">${icone("croix")}</button></span>
        </div>
        <div class="jauge"><div class="jauge-remplie" data-pct="${pct}" style="width:${pct}%"></div></div>
        ${ratio >= 1
          ? `<div class="succes">Fait ce mois-ci</div>`
          : `<small class="mu">Il reste ${centimesVersEuros(p.montant - fait)} à verser</small>`}
      </div>`;
  }).join("") + `<button type="button" class="lien-action" data-creer="plan:${genre}">Ajouter un plan</button>`;
}

export function afficherPlans() {
  dessinerPlans("liste-plans-livrets", c => c.type === "livret");
  dessinerPlans("liste-plans-placements", estPlacement);
}

function retirerPlan(e) {
  const id = e.target.dataset.plan;
  if (!id) return;
  supprimerAvecAnnulation("Plan d'épargne retiré", () => {
    etat.plansEpargne = etat.plansEpargne.filter(p => p.id !== id);
  });
}

export function ajouterObjectif(nomBrut, texteCible) {
  const nom = nomBrut.trim();
  const cible = eurosVersCentimes(texteCible);
  if (nom === "") return { ok: false, message: "Donne un nom à l'objectif" };
  if (isNaN(cible) || cible <= 0) return { ok: false, message: "Montant invalide" };
  if (etat.objectifs.some(o => normaliser(o.nom) === normaliser(nom))) {
    return { ok: false, message: "Cet objectif existe déjà" };
  }
  etat.objectifs.push({ ...nouvelEnregistrement("g"), nom: nom, cible: cible });
  sauvegarder();
  rafraichir();
  return { ok: true, message: "Objectif créé" };
}

function creerObjectif() {
  const r = ajouterObjectif(
    document.getElementById("objectif-nom").value,
    document.getElementById("objectif-cible").value);
  document.getElementById("message-objectif").textContent = r.message;
  if (r.ok) {
    document.getElementById("objectif-nom").value = "";
    document.getElementById("objectif-cible").value = "";
  }
}

function mettreDeCote(sens) {
  const objectifId = document.getElementById("objectif-choix").value;
  const montant = eurosVersCentimes(document.getElementById("objectif-ajout").value);
  const message = document.getElementById("message-objectif-ajout");
  if (!objectifId) {
    message.textContent = "Crée d'abord un objectif";
    return;
  }
  if (isNaN(montant) || montant <= 0) {
    message.textContent = "Montant invalide";
    return;
  }
  const dejaMis = totalMisDeCote(objectifId);
  if (sens < 0 && montant > dejaMis) {
    message.textContent = "Tu ne peux retirer que " + centimesVersEuros(dejaMis) + " au maximum";
    return;
  }
  message.textContent = "";
  etat.misesDeCote.push({
    ...nouvelEnregistrement("m"),
    objectifId: objectifId,
    montant: montant * sens,
    date: new Date().toLocaleDateString("sv-SE")
  });
  document.getElementById("objectif-ajout").value = "";
  sauvegarder();
  rafraichir();
}

function supprimerObjectif(e) {
  const id = e.target.dataset.objectif;
  if (!id) return;
  supprimerAvecAnnulation("Objectif supprimé", () => {
    etat.objectifs = etat.objectifs.filter(o => o.id !== id);
    etat.misesDeCote = etat.misesDeCote.filter(m => m.objectifId !== id);
  });
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initEpargne() {
  document.getElementById("choix-mois-matelas").addEventListener("change", (e) => {
    etat.reglages.moisMatelas = Number(e.target.value);
    sauvegarder();
    rafraichir();
  });
  const choixPart = document.getElementById("choix-part-commun");
  choixPart.innerHTML = `<option value=""></option><option value="0">Ne pas compter le commun</option>`
    + Array.from({ length: 20 }, (_, i) => (i + 1) * 5)
      .map(p => `<option value="${p}">Ma part du commun : ${p} %</option>`).join("");
  choixPart.addEventListener("change", (e) => {
    if (e.target.value === "") delete etat.reglages.partCommun;
    else etat.reglages.partCommun = Number(e.target.value);
    sauvegarder();
    rafraichir();
  });
  document.getElementById("bouton-plan").addEventListener("click", enregistrerPlan);
  document.getElementById("liste-plans-livrets").addEventListener("click", retirerPlan);
  document.getElementById("liste-plans-placements").addEventListener("click", retirerPlan);
  document.getElementById("bouton-objectif-creer").addEventListener("click", creerObjectif);
  document.getElementById("bouton-objectif-ajout").addEventListener("click", () => mettreDeCote(1));
  document.getElementById("bouton-objectif-retrait").addEventListener("click", () => mettreDeCote(-1));
  document.getElementById("liste-objectifs").addEventListener("click", supprimerObjectif);
  document.getElementById("liste-mises").addEventListener("click", (e) => {
    const id = e.target.dataset.mise;
    if (!id) return;
    const mise = etat.misesDeCote.find(m => m.id === id);
    if (!mise) return;
    if (totalMisDeCote(mise.objectifId) - mise.montant < 0) {
      montrerNotif("Impossible : l'objectif deviendrait négatif. Supprime d'abord le retrait lié.");
      return;
    }
    supprimerAvecAnnulation("Ligne supprimée", () => {
      etat.misesDeCote = etat.misesDeCote.filter(m => m.id !== id);
    });
  });
}
