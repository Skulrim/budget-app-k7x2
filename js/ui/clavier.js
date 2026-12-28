// Sur ordinateur : N ajoute une opération, Entrée valide, Échap ferme, 1 à 5 changent d'écran.
// Rien de tout cela n'agit sur téléphone.

export const bureau = window.matchMedia("(min-width: 960px) and (min-height: 500px)"); // même règle que bureau.css

// Fenêtre -> bouton qui la ferme, de la plus haute à la plus basse
const FERMETURES = [
  ["panneau-categorie", "nc-annuler"],
  ["panneau-creation", "creation-annuler"],
  ["panneau-recurrence", "annuler-recurrence"],
  ["panneau-saisie", "fermer-saisie"],
  ["panneau-prevision", "fermer-prevision"],
  ["panneau-aide", "aide-fermer"]
];
const CHAMPS_TEXTE = "input:not([type=checkbox]):not([type=range]):not([type=file])";

const $ = id => document.getElementById(id);
const visible = el => el.getClientRects().length > 0;
const fenetreOuverte = () => FERMETURES.find(([id]) => !$(id).hidden);

// Bouton principal du formulaire où l'on écrit, sinon celui de la fenêtre
function boutonDeValidation(champ) {
  const principal = zone => zone && [...zone.querySelectorAll(".saisie > button:not(.lien-action)")].find(visible);
  const formulaire = champ.closest(".saisie");
  if (!formulaire) return null;
  return [...formulaire.querySelectorAll(":scope > button:not(.lien-action)")].find(visible)
    || principal(champ.closest(".panneau-contenu"));
}

function fermer() {
  const ouverte = fenetreOuverte();
  if (ouverte) {
    $(ouverte[1]).click();
    return;
  }
  const retour = [...document.querySelectorAll(".retour")].find(visible);
  if (retour) retour.click();
}

function toucher(e) {
  if (!bureau.matches || e.defaultPrevented || e.repeat || e.isComposing) return;
  if (e.ctrlKey || e.altKey || e.metaKey || !$("fete").hidden) return;
  const ecrit = e.target.matches("input, select, textarea");

  if (e.key === "Enter") {
    // La connexion a déjà sa propre touche Entrée
    if (!e.target.matches(CHAMPS_TEXTE) || e.target.id === "connexion-mdp") return;
    const bouton = boutonDeValidation(e.target);
    if (!bouton) return;
    e.preventDefault();
    bouton.click();
  } else if (e.key === "Escape") {
    // Hors d'une fenêtre, Échap dans un champ ne doit pas faire quitter l'écran
    if (fenetreOuverte() || !ecrit) fermer();
  } else if (!ecrit && !fenetreOuverte()) {
    if (e.key.toLowerCase() === "n") {
      e.preventDefault(); // sinon le « n » s'écrit dans le montant
      $("bouton-plus").click();
    } else if (/^(Digit|Numpad)[1-5]$/.test(e.code) && !e.shiftKey) {
      document.querySelectorAll(".barre [data-vue]")[Number(e.code.slice(-1)) - 1].click();
    }
  }
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initClavier() {
  document.addEventListener("keydown", toucher);
  // Une fenêtre s'ouvre : on peut écrire tout de suite. (Sur téléphone, le clavier cacherait l'écran.)
  const guetteur = new MutationObserver(changements => {
    if (!bureau.matches) return;
    for (const { target } of changements) {
      const champ = !target.hidden && [...target.querySelectorAll(CHAMPS_TEXTE)].find(visible);
      if (!champ) continue;
      champ.focus({ preventScroll: true });
      champ.select();
    }
  });
  for (const [id] of FERMETURES) guetteur.observe($(id), { attributes: true, attributeFilter: ["hidden"] });
}
