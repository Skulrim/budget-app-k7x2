// Petits outils sans lien avec l'appli : formats d'argent, échappement HTML, texte.

export function centimesVersEuros(c) {
  return (c / 100).toLocaleString("fr-FR",
    { style: "currency", currency: "EUR" });
}

export function echapper(texte) {
  return String(texte)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Ancien format d'identifiant : une lettre + l'heure de création (ex. "o1730000000000").
// Ne sert plus qu'à la migration des anciennes données (voir migrerCreeLe).
export function momentDe(id) {
  return Number(id.slice(1)) || 0;
}

// Identifiant unique : une lettre (le type) + 16 caractères hexadécimaux au hasard.
// 64 bits aléatoires : deux appareils ne produiront pas le même identifiant.
function nouvelId(prefixe) {
  const octets = new Uint8Array(8);
  crypto.getRandomValues(octets);
  return prefixe + Array.from(octets, o => o.toString(16).padStart(2, "0")).join("");
}

// Les deux champs communs à tout nouvel enregistrement :
// l'identifiant et la date de création (en millisecondes).
export function nouvelEnregistrement(prefixe) {
  return { id: nouvelId(prefixe), creeLe: Date.now() };
}

export function eurosVersCentimes(texte) {
  const propre = String(texte).replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(propre)) return NaN;
  return Math.round(parseFloat(propre) * 100);
}

// Recherche par montant : « 25 » trouve 25,00 à 25,99 ; « 25,9 » trouve 25,90 à 25,99 ; « 25,90 » le montant exact.
// Renvoie false si le texte n'est pas un montant.
export function correspondAuMontant(texte, centimes) {
  const propre = String(texte).replace(/[\s\u00a0\u202f€]/g, "").replace(".", ",").replace(/^[+\-−]/, "");
  const m = /^(\d+)(?:,(\d{0,2}))?$/.exec(propre);
  if (!m) return false;
  return Math.floor(centimes / 100) === Number(m[1])
    && String(centimes % 100).padStart(2, "0").startsWith(m[2] || "");
}

export function normaliser(texte) {
  return texte.trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function ligneMontant(nom, montant) {
  return `<div class="ligne"><span>${echapper(nom)}</span><strong>${centimesVersEuros(montant)}</strong></div>`;
}

export function somme(liste) {
  return liste.reduce((s, x) => s + x.montant, 0);
}

export function eurosRonds(centimes) {
  return (centimes / 100).toLocaleString("fr-FR",
    { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
}

// Comme centimesVersEuros, mais les centimes sont en petit (pour les gros montants)
export function htmlMontant(c) {
  const t = centimesVersEuros(c);
  const i = t.lastIndexOf(",");
  return i === -1 ? t : t.slice(0, i) + `<small class="centimes">` + t.slice(i) + `</small>`;
}

// « + 12,00 € » ou « − 12,00 € »
export function montantSigne(centimes) {
  return (centimes < 0 ? "− " : "+ ") + centimesVersEuros(Math.abs(centimes));
}

// « Gain + 120,00 € (+4,0 %) »
export function texteGain(valeur, verse) {
  const gain = valeur - verse;
  const pct = verse > 0
    ? ` (${gain < 0 ? "−" : "+"}${(Math.abs(gain) / verse * 100).toFixed(1).replace(".", ",")} %)` : "";
  return "Gain " + montantSigne(gain) + pct;
}

export function majuscule(texte) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
