// Tout le calcul de dates et de mois (aucun accès au DOM).

export function moisCourant() {
  return new Date().toLocaleDateString("sv-SE").slice(0, 7);
}

export function joursRestants() {
  const d = new Date();
  const dernierJour = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return dernierJour - d.getDate();
}

export function moisDecale(decalage) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + decalage);
  return d.toLocaleDateString("sv-SE").slice(0, 7);
}

export function dateValide(texte) {
  return /^\d{4}-\d{2}-\d{2}$/.test(texte) && texte <= aujourdhui();
}

export function aujourdhui() {
  return new Date().toLocaleDateString("sv-SE");
}

export function enJours(dateTexte) {
  const [a, m, j] = dateTexte.split("-").map(Number);
  return Math.floor(Date.UTC(a, m - 1, j) / 86400000);
}

// Le jour situé `nb` jours avant
export function joursAvant(dateTexte, nb) {
  return new Date((enJours(dateTexte) - nb) * 86400000).toISOString().slice(0, 10);
}

export function veille(dateTexte) {
  return joursAvant(dateTexte, 1);
}

export function debutSemaine(dateTexte) {
  const n = enJours(dateTexte);
  return n - ((n + 3) % 7);
}

export function moisPrecedent(mois) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(a, m - 2, 1).toLocaleDateString("sv-SE").slice(0, 7);
}

export function nomMois(mois) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
}

export function joursDepuis(dateTexte) {
  return enJours(aujourdhui()) - enJours(dateTexte);
}

// « 18 déc. » (avec l'année si ce n'est pas celle en cours)
export function dateLisible(dateTexte, reference = aujourdhui()) {
  const options = { day: "numeric", month: "short" };
  if (dateTexte.slice(0, 4) !== reference.slice(0, 4)) options.year = "numeric";
  return new Date(dateTexte + "T12:00:00").toLocaleDateString("fr-FR", options);
}

// Titre d'un jour dans une liste : « Aujourd'hui », « Hier », « Jeudi 18 décembre »
export function jourLisible(dateTexte, reference = aujourdhui()) {
  const ecart = enJours(reference) - enJours(dateTexte);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Hier";
  const options = { weekday: "long", day: "numeric", month: "long" };
  if (dateTexte.slice(0, 4) !== reference.slice(0, 4)) options.year = "numeric";
  const texte = new Date(dateTexte + "T12:00:00").toLocaleDateString("fr-FR", options);
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// Dans une phrase : « aujourd'hui », « hier », « jeudi 18 décembre »
export function quandLisible(dateTexte, reference = aujourdhui()) {
  return jourLisible(dateTexte, reference).toLowerCase();
}

export function dateDuMoment(ms) {
  return new Date(ms).toLocaleDateString("sv-SE");
}

export function dernierJourDuMois(mois) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(a, m, 0).getDate();
}

export function dateEcheance(mois, jour) {
  const j = Math.min(jour, dernierJourDuMois(mois));
  return mois + "-" + String(j).padStart(2, "0");
}

export function moisEntre(debut, fin) {
  const liste = [];
  let [a, m] = debut.split("-").map(Number);
  const [af, mf] = fin.split("-").map(Number);
  while (a < af || (a === af && m <= mf)) {
    liste.push(a + "-" + String(m).padStart(2, "0"));
    m++;
    if (m > 12) { m = 1; a++; }
  }
  return liste;
}

export function moisCourt(mois) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
}

// Mois (« 2026-11 ») décalé de n mois, n pouvant dépasser 12
export function ajouterMois(mois, n) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(a, m - 1 + n, 1).toLocaleDateString("sv-SE").slice(0, 7);
}

// Nombre de mois entre deux mois (positif si `mois` est après `debut`)
export function ecartMois(debut, mois) {
  const [a1, m1] = debut.split("-").map(Number);
  const [a2, m2] = mois.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}