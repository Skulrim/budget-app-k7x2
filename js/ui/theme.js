// Thèmes de couleurs et mode automatique.

const CLE_THEME = "budget-style";
const CLE_ANCIENNE = "budget-theme"; // thèmes d'avant la refonte

const NOMS_THEMES = ["creme", "terracotta", "bleu-rose", "pastel", "ludique", "foret", "ocean", "argente",
  "sombre", "minuit", "dore", "orargent", "auto"];

// Premier lancement après la refonte : le thème déjà choisi est gardé. La même règle est dans index.html (couleurs posées avant l'affichage).
export function themeEnregistre() {
  try {
    const choix = localStorage.getItem(CLE_THEME);
    if (choix) return choix;
    const ancien = localStorage.getItem(CLE_ANCIENNE);
    return NOMS_THEMES.includes(ancien) ? ancien : "creme";
  } catch (e) {
    return "creme";
  }
}

function themeEffectif(choix) {
  if (choix === "auto") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "creme";
  }
  return choix;
}

export function appliquerTheme(nom) {
  if (!NOMS_THEMES.includes(nom)) nom = "creme";
  try { localStorage.setItem(CLE_THEME, nom); } catch (e) {}
  document.documentElement.setAttribute("data-theme", themeEffectif(nom));
  const fond = getComputedStyle(document.documentElement).getPropertyValue("--fond").trim();
  document.querySelector('meta[name="theme-color"]').setAttribute("content", fond);
  document.getElementById("choix-theme").value = nom;
}

// Branche les écouteurs d'événements de ce module (appelé une fois par main.js)
export function initTheme() {
  document.getElementById("choix-theme").addEventListener("change", (e) => appliquerTheme(e.target.value));
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (themeEnregistre() === "auto") appliquerTheme("auto");
  });
}
