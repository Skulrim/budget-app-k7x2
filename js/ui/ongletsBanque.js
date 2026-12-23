// Onglets de la vue Perso : « Tous », puis un par compte courant perso.
// Le choix reste sur cet appareil. Avec un seul compte, il n'y a pas d'onglets.

import { comptesActifs, porteeDuCompte } from "../noyau/comptes.js";
import { echapper } from "../noyau/outils.js";
import { rafraichir } from "../rendu.js";

const CLE = "budget-onglet-perso";
let choisi = "";
try { choisi = localStorage.getItem(CLE) || ""; } catch (e) {}

function comptesCourants(portee) {
  return comptesActifs().filter(c => c.type === "courant" && porteeDuCompte(c.id) === portee);
}

// Compte affiché dans cette vue ; "" = tous (aussi quand le compte retenu a été archivé ou supprimé)
export function compteAffiche(portee = "perso") {
  if (portee !== "perso") return "";
  const comptes = comptesCourants("perso");
  return comptes.length > 1 && comptes.some(c => c.id === choisi) ? choisi : "";
}

// Étiquette teintée d'une banque, la même partout ; "" s'il n'y a rien à distinguer
export function classeBanque(compteId) {
  const comptes = comptesCourants(porteeDuCompte(compteId));
  const i = comptes.findIndex(c => c.id === compteId);
  return comptes.length > 1 && i !== -1 ? `banque b${i % 6 + 1}` : "";
}

export function afficherOngletsBanque() {
  const zone = document.getElementById("onglets-banque");
  const comptes = comptesCourants("perso");
  const actif = compteAffiche();
  zone.hidden = comptes.length < 2;
  zone.innerHTML = [{ id: "", nom: "Tous" }, ...comptes].map(c =>
    `<button type="button" class="${c.id ? classeBanque(c.id) : ""}${c.id === actif ? " actif" : ""}" aria-pressed="${c.id === actif}" data-banque="${echapper(c.id)}">${echapper(c.nom)}</button>`).join("");
  document.getElementById("titre-comptes-perso").textContent = actif ? "Mon compte" : "Mes comptes courants";
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initOngletsBanque() {
  document.getElementById("onglets-banque").addEventListener("click", (e) => {
    const b = e.target.closest("[data-banque]");
    if (!b) return;
    choisi = b.dataset.banque;
    try { localStorage.setItem(CLE, choisi); } catch (err) {}
    rafraichir();
    // Beaucoup de comptes : l'onglet choisi reste visible
    document.querySelector("#onglets-banque .actif").scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}
