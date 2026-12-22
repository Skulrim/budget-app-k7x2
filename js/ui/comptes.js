// Écrans des comptes : listes, patrimoine, création, archivage.

import { NOMS_TYPES, TYPES_PLACEMENT, calculerSolde, comptesActifs, estPlacement, iconeType, netVerse, ordreType, totalPar, valeurEstimee } from "../noyau/comptes.js";
import { serieEpargne } from "../noyau/epargne.js";
import { etat, sauvegarder } from "../noyau/etat.js";
import { centimesVersEuros, echapper, eurosVersCentimes, ligneMontant, normaliser, nouvelEnregistrement, htmlMontant } from "../noyau/outils.js";
import { rafraichir } from "../rendu.js";
import { surSortieReglages } from "./navigation.js";
import { remplirChoixCategories, remplirChoixComptes } from "./selecteurs.js";

// Couleur de chaque type de compte (numéro de la palette --s1 à --s6 du thème)
const COULEUR_TYPE = { "pea": 1, "livret": 2, "assurance-vie": 3, "courant": 4 };

function detailPlacement(compte) {
  const verse = netVerse(compte);
  const gain = valeurEstimee(compte) - verse;
  const signe = gain >= 0 ? "+" : "−";
  const pct = verse > 0
    ? " (" + signe + (Math.abs(gain) / verse * 100).toFixed(1).replace(".", ",") + " %)"
    : "";
  return `<small class="detail">Versé ${centimesVersEuros(verse)} · Gain ${signe} ${centimesVersEuros(Math.abs(gain))}${pct}</small>`;
}

function dessinerComptes(idZone, filtre) {
  const zone = document.getElementById(idZone);
  // Dans l'onglet Placements, toucher une carte ouvre la mise à jour de sa valeur
  const touche = idZone === "liste-placements";
  zone.innerHTML = comptesActifs().filter(filtre).map(compte => `
    <div class="carte${touche ? " cliquable" : ""}"${touche ? ` data-creer="valo:${compte.id}"` : ""}>
      <i class="pastille t-${echapper(compte.type)}">${iconeType(compte.type)}</i>
      <div>
        <span>${echapper(compte.nom)}</span>
        ${estPlacement(compte) ? detailPlacement(compte) : ""}
        ${touche ? `<small class="detail">Touche pour mettre à jour la valeur</small>` : ""}
      </div>
      <strong>${centimesVersEuros(calculerSolde(compte.id))}</strong>
    </div>`).join("");
}

function dessinerComptesParType() {
  const zone = document.getElementById("liste-comptes");
  const types = [...new Set(comptesActifs().map(c => c.type))]
    .sort((a, b) => ordreType(a) - ordreType(b));
  let html = "";
  types.forEach((type, i) => {
    html += `
      <div class="ligne groupe">
        <span><i class="point pt${COULEUR_TYPE[type] || 6}"></i>${echapper(NOMS_TYPES[type] || type)}</span>
        <strong>${centimesVersEuros(totalPar(c => c.type === type))}</strong>
      </div>
      <div id="groupe-${i}"></div>`;
  });
  zone.innerHTML = html;
  types.forEach((type, i) => dessinerComptes("groupe-" + i, c => c.type === type));
}

export function afficherComptes() {
  dessinerComptesParType();
  dessinerComptes("liste-comptes-perso",
    c => c.type === "courant" && c.proprietaire !== "commun");
  dessinerComptes("liste-comptes-commun",
    c => c.type === "courant" && c.proprietaire === "commun");
  dessinerComptes("liste-livrets", c => c.type === "livret");
  dessinerComptes("liste-placements", estPlacement);
}

// Identifiant du compte en cours de renommage (null = aucun)
let enRenommage = null;

// Un nom de compte doit être unique (sans tenir compte des majuscules ni des accents)
function nomDejaPris(nom, saufId) {
  const n = normaliser(nom);
  return etat.comptes.some(c => c.id !== saufId && normaliser(c.nom) === n);
}

export function afficherGestionComptes() {
  const actifs = document.getElementById("gestion-comptes");
  const archives = document.getElementById("comptes-archives");
  // Redessiné à chaque changement (synchro comprise) : on garde ce qui est en cours de saisie
  const enCours = document.getElementById("renommer-nom");
  const saisie = enCours ? enCours.value : null;
  let htmlActifs = "", htmlArchives = "";
  for (const c of etat.comptes.filter(c => c.type !== "externe")) {
    const commun = c.proprietaire === "commun" ? " · commun" : "";
    const ligne = c.id === enRenommage ? `
      <div class="op">
        <div>
          <div class="saisie">
            <input id="renommer-nom" type="text" maxlength="60" value="${echapper(c.nom)}" placeholder="Nouveau nom">
          </div>
          <div class="actions-rec">
            <button type="button" class="lien-action" data-renommer-ok="${c.id}">Enregistrer</button>
            <button type="button" class="lien-action" data-renommer-annuler="1">Annuler</button>
          </div>
          ${c.proprietaire === "commun" ? `<small>Le nouveau nom sera aussi visible par l'autre personne.</small>` : ""}
        </div>
      </div>` : `
      <div class="op">
        <div>${echapper(c.nom)}<small>${echapper(NOMS_TYPES[c.type] || c.type)}${commun}</small></div>
        <button class="supprimer" data-renommer="${c.id}" aria-label="Renommer « ${echapper(c.nom)} »">✎</button>
        <button class="lien-action" data-id="${c.id}"
          data-action="${c.archive ? "reactiver" : "archiver"}">
          ${c.archive ? "Réactiver" : "Archiver"}</button>
      </div>`;
    if (c.archive) htmlArchives += ligne;
    else htmlActifs += ligne;
  }
  actifs.innerHTML = htmlActifs;
  archives.innerHTML = htmlArchives;
  const champ = document.getElementById("renommer-nom");
  if (champ && saisie !== null) champ.value = saisie;
}

// Renomme un compte. Renvoie { ok, message }.
export function renommerCompte(id, nomBrut) {
  const compte = etat.comptes.find(c => c.id === id);
  if (!compte || compte.type === "externe") return { ok: false, message: "Compte introuvable" };
  const nom = String(nomBrut).trim().slice(0, 60);
  if (nom === "") return { ok: false, message: "Donne un nom au compte" };
  if (nom === compte.nom) return { ok: true, message: "" };
  if (nomDejaPris(nom, id)) return { ok: false, message: "Ce nom existe déjà" };
  compte.nom = nom;
  sauvegarder();
  remplirChoixComptes();
  remplirChoixCategories();
  rafraichir();
  return { ok: true, message: "Compte renommé" };
}

function quitterRenommage() {
  enRenommage = null;
  const champ = document.getElementById("renommer-nom");
  if (champ) champ.remove();
  afficherGestionComptes();
}

function gererRenommage(e) {
  const message = document.getElementById("message-gestion");
  if (e.target.dataset.renommer) {
    enRenommage = e.target.dataset.renommer;
    message.textContent = "";
    const ancien = document.getElementById("renommer-nom");
    if (ancien) ancien.remove(); // on ne reprend pas la saisie d'un autre compte
    afficherGestionComptes();
    const champ = document.getElementById("renommer-nom");
    champ.focus();
    champ.select();
  } else if (e.target.dataset.renommerOk) {
    const r = renommerCompte(e.target.dataset.renommerOk, document.getElementById("renommer-nom").value);
    message.textContent = r.message;
    if (r.ok) quitterRenommage();
  } else if (e.target.dataset.renommerAnnuler) {
    message.textContent = "";
    quitterRenommage();
  }
}

function toucheRenommage(e) {
  if (e.target.id !== "renommer-nom") return;
  if (e.key === "Enter") {
    const bouton = document.querySelector("[data-renommer-ok]");
    if (bouton) bouton.click();
  } else if (e.key === "Escape") {
    const bouton = document.querySelector("[data-renommer-annuler]");
    if (bouton) bouton.click();
  }
}

function changerArchivage(e) {
  const id = e.target.dataset.id;
  const action = e.target.dataset.action;
  if (!id || !action) return;
  const compte = etat.comptes.find(c => c.id === id);
  const message = document.getElementById("message-gestion");
  if (action === "archiver") {
    const solde = calculerSolde(id);
    if (solde !== 0) {
      message.textContent = "Solde de " + centimesVersEuros(solde)
        + " : vire d'abord l'argent vers un autre compte.";
      return;
    }
    if (!confirm("Archiver « " + compte.nom + " » ? Son historique est conservé.")) return;
    compte.archive = true;
  } else {
    compte.archive = false;
  }
  message.textContent = "";
  sauvegarder();
  remplirChoixComptes();
  remplirChoixCategories();
  rafraichir();
}

// Courbe discrète en fond du bandeau (réutilise la série d'épargne)
function sparkline(serie) {
  if (serie.length < 2) return "";
  const L = 300, H = 60;
  const valeurs = serie.map(p => p.valeur);
  const min = Math.min(...valeurs);
  const ecart = (Math.max(...valeurs) - min) || 1;
  const x = i => i * L / (serie.length - 1);
  const y = v => H - 6 - (v - min) / ecart * (H - 16);
  const ligne = "M" + serie.map((p, i) => x(i).toFixed(1) + "," + y(p.valeur).toFixed(1)).join(" L");
  return `<svg class="spark" viewBox="0 0 ${L} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path class="spark-aire" d="${ligne} L${L},${H} L0,${H} Z"/>
    <path class="spark-ligne" d="${ligne}"/></svg>`;
}

// Carte du haut de l'accueil : bandeau coloré (total général) + répartition par type de compte
export function afficherPatrimoine() {
  const estTreso = c => c.type === "courant";
  const epargne = totalPar(c => !estTreso(c));
  const treso = totalPar(estTreso);
  const total = epargne + treso;

  // Variation de l'épargne ce mois-ci : valeur actuelle moins celle de fin du mois dernier
  const serie = serieEpargne();
  let variation = "";
  if (serie.length >= 2) {
    const delta = serie[serie.length - 1].valeur - serie[serie.length - 2].valeur;
    variation = `<div class="petit">Épargne : ${delta >= 0 ? "+" : "−"} ${centimesVersEuros(Math.abs(delta))} ce mois-ci (versements inclus)</div>`;
  }

  // Répartition : seuls les types avec un total positif entrent dans la barre
  const types = [...new Set(comptesActifs().map(c => c.type))]
    .sort((a, b) => ordreType(a) - ordreType(b));
  const parts = types.map(t => ({ type: t, montant: totalPar(c => c.type === t) }))
    .filter(p => p.montant > 0);
  const base = parts.reduce((s, p) => s + p.montant, 0);
  const barre = parts.map(p =>
    `<i class="pt${COULEUR_TYPE[p.type] || 6}" style="width:${(p.montant / base * 100).toFixed(1)}%"></i>`).join("");
  const legende = parts.map(p => `
    <div class="legende-ligne">
      <i class="point pt${COULEUR_TYPE[p.type] || 6}"></i><span>${echapper(NOMS_TYPES[p.type] || p.type)}</span>
      <span class="mu-droite">${Math.round(p.montant / base * 100)} %</span>
      <strong>${centimesVersEuros(p.montant)}</strong>
    </div>`).join("");

  document.getElementById("carte-patrimoine").innerHTML = `
    <div class="hero patrimoine-hero">
      ${sparkline(serie)}
      <div>
        <div class="petit">Total général</div>
        <div class="gros" data-cle="patrimoine" data-montant="${total}">${htmlMontant(total)}</div>
        ${variation}
      </div>
      <i class="hero-icone" aria-hidden="true">💰</i>
    </div>
    <div class="prev-corps corps-patrimoine">
      ${ligneMontant("Épargne et placements", epargne)}
      ${ligneMontant("Trésorerie (comptes courants)", treso)}
      ${base > 0 ? `<div class="prev-barre">${barre}</div><div class="legende">${legende}</div>` : ""}
    </div>`;
}

export function majChampVerse() {
  const type = document.getElementById("compte-type").value;
  document.getElementById("compte-verse").hidden = !TYPES_PLACEMENT.includes(type);
}

// Crée un compte. Renvoie { ok, message } : sert aux Réglages et à l'aide de démarrage.
export function ajouterCompte(nomBrut, type, proprietaire, texteSolde, texteVerse) {
  const nom = nomBrut.trim();
  const texte = texteSolde.trim();
  const solde = texte === "" ? 0 : eurosVersCentimes(texte);
  if (nom === "") return { ok: false, message: "Donne un nom au compte" };
  if (isNaN(solde)) return { ok: false, message: "Solde invalide" };
  if (nomDejaPris(nom, null)) {
    return { ok: false, message: "Ce nom existe déjà" };
  }
  let verse = 0;
  if (TYPES_PLACEMENT.includes(type)) {
    verse = eurosVersCentimes(texteVerse);
    if (isNaN(verse) || verse < 0) return { ok: false, message: "Indique le total déjà versé" };
  }
  etat.comptes.push({
    ...nouvelEnregistrement("c"),
    nom: nom,
    type: type,
    proprietaire: proprietaire,
    soldeDepart: solde,
    verseDepart: verse
  });
  sauvegarder();
  remplirChoixComptes();
  remplirChoixCategories();
  rafraichir();
  return { ok: true, message: "Compte créé" };
}

function creerCompte() {
  const r = ajouterCompte(
    document.getElementById("compte-nom").value,
    document.getElementById("compte-type").value,
    document.getElementById("compte-proprio").value,
    document.getElementById("compte-solde").value,
    document.getElementById("compte-verse").value);
  document.getElementById("message-compte").textContent = r.message;
  if (r.ok) {
    document.getElementById("compte-nom").value = "";
    document.getElementById("compte-solde").value = "";
    document.getElementById("compte-verse").value = "";
  }
}
// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initComptes() {
  for (const id of ["gestion-comptes", "comptes-archives"]) {
    const zone = document.getElementById(id);
    zone.addEventListener("click", changerArchivage);
    zone.addEventListener("click", gererRenommage);
    zone.addEventListener("keydown", toucheRenommage);
  }
  surSortieReglages(quitterRenommage);
  document.getElementById("compte-type").addEventListener("change", majChampVerse);
  document.getElementById("bouton-compte").addEventListener("click", creerCompte);
}
