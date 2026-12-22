// Icônes au trait (SVG), toutes dessinées sur une grille de 24. Aucun accès au DOM.
// Les catégories enregistrent toujours un emoji (format d'origine, lisible par toutes les versions
// de l'appli). Suivi du signe « version texte » (U+FE0E), il est dessiné ici en icône au trait ;
// sinon c'est un emoji choisi librement, affiché tel quel.

import { echapper } from "./outils.js";

const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const r = (x, y, l, h, a) => `<rect x="${x}" y="${y}" width="${l}" height="${h}" rx="${a}"/>`;
const p = (d) => `<path d="${d}"/>`;

const DESSINS = {
  // Catégories et comptes
  maison: p("M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-8h6v8"),
  panier: c(9, 20, 1.2) + c(18, 20, 1.2) + p("M2 3h3l2.6 11.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.2L21 7H6"),
  eclair: p("M13 2L4 14h7l-1 8 9-12h-7z"),
  goutte: p("M12 3l5.4 5.6a7.6 7.6 0 1 1-10.8 0z"),
  wifi: p("M5 12.5a10.5 10.5 0 0 1 14 0M2 9a15 15 0 0 1 20 0M8.5 16a6 6 0 0 1 7 0M12 20h.01"),
  bouclier: p("M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"),
  coeur: p("M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"),
  patte: c(11, 4, 2) + c(18, 8, 2) + c(20, 16, 2) + p("M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"),
  ticket: p("M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM14 5v2M14 11v2M14 17v2"),
  pompe: p("M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"),
  telephone: r(6, 2, 12, 20, 2) + p("M12 18h.01"),
  voiture: p("M5 17H3a1 1 0 0 1-1-1v-4l2-5a2 2 0 0 1 2-1h7l4 5 4 1a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-2M9 17h6M3 11h14M10 6v5") + c(7, 17, 2) + c(17, 17, 2),
  manette: r(2, 6, 20, 12, 4) + p("M6 12h4M8 10v4M15 13h.01M18 11h.01"),
  cadeau: r(2, 7, 20, 5, 1) + p("M20 12v10H4V12M12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"),
  couverts: p("M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2zM21 15v7"),
  repeter: p("M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"),
  etiquette: p("M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01"),
  mallette: r(2, 7, 20, 14, 2) + p("M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"),
  cible: c(12, 12, 10) + c(12, 12, 6) + c(12, 12, 2),
  retour: p("M9 14L4 9l5-5M20 20v-7a4 4 0 0 0-4-4H4"),
  echange: p("M17 3l4 4-4 4M21 7H7M7 13l-4 4 4 4M3 17h14"),
  euro: p("M4 10h11M4 14h9M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12a7.9 7.9 0 0 0 7.8 8 7.7 7.7 0 0 0 5.2-2"),
  cafe: p("M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4zM6 1v3M10 1v3M14 1v3"),
  avion: p("M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"),
  train: r(4, 3, 16, 14, 3) + p("M4 11h16M8 14h.01M16 14h.01M9 17l-2 4M15 17l2 4"),
  livre: p("M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"),
  musique: p("M9 18V5l12-2v13") + c(6, 18, 3) + c(18, 16, 3),
  ecran: r(2, 4, 20, 13, 2) + p("M8 21h8M12 17v4"),
  vetement: p("M20.4 3.5L16 2a4 4 0 0 1-8 0L3.6 3.5a2 2 0 0 0-1.3 2.2l.6 3.5a1 1 0 0 0 1 .8H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.1a1 1 0 0 0 1-.8l.6-3.5a2 2 0 0 0-1.3-2.2z"),
  ciseaux: c(6, 6, 3) + c(6, 18, 3) + p("M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"),
  sport: p("M6 6v12M18 6v12M3 9v6M21 9v6M6 12h12"),
  enfant: c(12, 12, 10) + p("M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"),
  outil: p("M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"),
  plante: p("M12 21v-9M12 12c0-5-4-7-8-7 0 5 3 7 8 7zM12 15c0-4 3-6 8-6 0 4-3 6-8 6z"),
  impots: p("M3 21h18M5 17v-7M10 17v-7M14 17v-7M19 17v-7M12 3l9 5H3z"),
  recu: p("M5 2v20l3-2 2 2 2-2 2 2 2-2 3 2V2l-3 2-2-2-2 2-2-2-2 2zM9 9h6M9 13h6"),
  carte: r(2, 5, 20, 14, 2) + p("M2 10h20"),
  livret: p("M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"),
  courbe: p("M22 6l-8.5 8.5-5-5L2 16M16 6h6v6"),
  parapluie: p("M22 12a10 10 0 0 0-20 0zM18 19a3 3 0 0 1-6 0v-7"),
  // Boutons
  plus: p("M12 5v14M5 12h14"),
  croix: p("M17 7L7 17M7 7l10 10"),
  crayon: p("M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"),
  annuler: p("M3 4v6h6M3.5 15a9 9 0 1 0 2.1-9.4L3 10"),
  medaille: c(12, 8, 6) + p("M8.5 13L7 22l5-3 5 3-1.5-9"),
  cadenas: r(4, 11, 16, 10, 2) + p("M8 11V7a4 4 0 0 1 8 0v4")
};

export function icone(nom) {
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${DESSINS[nom] || DESSINS.etiquette}</svg>`;
}

// Icônes proposées pour une catégorie : l'emoji enregistré, l'icône, son nom, puis les emojis voisins
// que l'on a pu choisir avant l'arrivée de ces icônes
const CHOIX = [
  ["🏠", "maison", "Maison", "🏡🏘🔑🛋"], ["🛒", "panier", "Courses", "🛍🥖🥦"], ["⚡", "eclair", "Électricité", "💡🔌🔋"],
  ["💧", "goutte", "Eau", "🚿🚰"], ["📶", "wifi", "Internet", "🌐📡"], ["🛡", "bouclier", "Assurance", ""],
  ["🩺", "coeur", "Santé", "❤💊🏥🦷👓"], ["🐾", "patte", "Animaux", "🐶🐱🐕🐈🐴🐰"], ["🎉", "ticket", "Sorties", "🎫🎟🎬🎭🥳"],
  ["⛽", "pompe", "Carburant", ""], ["📱", "telephone", "Téléphone", "📞"], ["🚗", "voiture", "Voiture", "🚙🚘🏎🅿"],
  ["🎮", "manette", "Jeux", "🕹🎲"], ["🎁", "cadeau", "Cadeau", "🎂🎄"], ["🍽", "couverts", "Restaurant", "🍴🍕🍔🍟🍣🍝"],
  ["🔁", "repeter", "Abonnement", ""], ["🏷", "etiquette", "Étiquette", ""], ["💼", "mallette", "Travail", ""],
  ["🎯", "cible", "Objectif", ""], ["↩", "retour", "Remboursement", ""], ["🔄", "echange", "Échange", "↔"],
  ["💶", "euro", "Argent", "💰💵🪙💸🤑"], ["☕", "cafe", "Café", "🍺🍷🥂🍹🍻"], ["✈", "avion", "Voyage", "🌴🏖🧳🏝⛱"],
  ["🚆", "train", "Transports", "🚌🚇🚊🚲"], ["📚", "livre", "Livres", "📖🎓🏫"], ["🎵", "musique", "Musique", "🎧🎶🎸"],
  ["📺", "ecran", "Écran", "💻🖥🍿"], ["👕", "vetement", "Vêtements", "👗👟👠👖"], ["💇", "ciseaux", "Coiffeur", "💄💅✂"],
  ["🏋", "sport", "Sport", "⚽🏃💪🏀🎾"], ["👶", "enfant", "Enfant", "🧸🍼🙂😀"], ["🔨", "outil", "Travaux", "🛠🪛🔧🧰"],
  ["🌱", "plante", "Jardin", "🌳🌸🌿🌻"], ["🏛", "impots", "Impôts", "🏦"], ["🧾", "recu", "Facture", "📄📝"]
];

const TRAIT = "\uFE0E";
const simple = (emoji) => String(emoji).replace(/[\uFE0E\uFE0F]/g, "").trim();
const PAR_EMOJI = new Map();
for (const [emoji, nom, , voisins] of CHOIX) {
  for (const e of [emoji, ...voisins]) PAR_EMOJI.set(e, nom);
}

export const ICONES_CATEGORIE = CHOIX.map(([emoji, nom, titre]) => ({ emoji, nom, titre }));

// Nom de l'icône correspondant à un emoji (null si aucune)
export function nomIcone(emoji) {
  return PAR_EMOJI.get(simple(emoji)) || null;
}

// Valeur enregistrée pour demander le dessin au trait plutôt que l'emoji en couleur
export function enDessin(emoji) {
  return simple(emoji) + TRAIT;
}
export function estDessin(emoji) {
  return String(emoji).endsWith(TRAIT) && nomIcone(emoji) !== null;
}

export function iconeEmoji(emoji) {
  const nom = estDessin(emoji) ? nomIcone(emoji) : null;
  return nom ? icone(nom) : `<span class="ic-emoji">${echapper(emoji)}</span>`;
}
