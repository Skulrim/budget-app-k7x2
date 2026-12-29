// Catégories : recherche, icônes, identifiants, détection de doublons.

import { porteeDuCompte } from "./comptes.js";
import { etat } from "./etat.js";
import { enDessin, iconeEmoji } from "./icones.js";
import { echapper, normaliser } from "./outils.js";

export function categoriesPour(compteId, sens) {
  const portee = porteeDuCompte(compteId);
  return etat.categories.filter(cat =>
    cat.sens === sens && (cat.portee === portee || cat.portee === "tous"));
}

// Nom tel quel, hors de la page (export Excel)
export function nomBrutCategorie(id) {
  const cat = etat.categories.find(c => c.id === id);
  return cat ? cat.nom : id;
}

// Nom prêt à être placé dans la page : déjà échappé, ne pas l'échapper une seconde fois
export function nomCategorie(id) {
  return echapper(nomBrutCategorie(id));
}

export function creerIdCategorie(nom) {
  const base = normaliser(nom).replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "categorie";
  let id = base;
  let n = 2;
  while (etat.categories.some(c => c.id === id)) {
    id = base + "-" + n;
    n++;
  }
  return id;
}

export function trouverCategorieSimilaire(nom, sens, portee) {
  const n = normaliser(nom);
  if (n === "") return { exacte: null, proches: [] };
  const memeSens = etat.categories.filter(c =>
    c.sens === sens
    && (c.portee === portee || c.portee === "tous" || portee === "tous"));
  const exacte = memeSens.find(c => normaliser(c.nom) === n) || null;
  const proches = memeSens
    .filter(c => c !== exacte
      && (normaliser(c.nom).includes(n) || n.includes(normaliser(c.nom))))
    .slice(0, 3);
  return { exacte, proches };
}

const ICONES_DEFAUT = {
  "logement": "🏠", "courses": "🛒", "electricite": "⚡", "eau": "💧", "internet": "📶",
  "assurances": "🛡️", "sante": "🩺", "animaux": "🐾", "sorties": "🎉",
  "carburant": "⛽", "telephone": "📱", "assurance-voiture": "🚗", "loisirs": "🎮",
  "anniversaires": "🎁", "restaurants": "🍽️", "abonnements": "🔁", "autre": "🏷️",
  "salaire": "💼", "primes": "🎯", "remboursements": "↩️", "revente": "🔄", "autre-revenu": "💶"
};

// L'emoji choisi par la personne, sinon le dessin prévu pour cette catégorie
export function emojiCategorie(id) {
  const cat = etat.categories.find(c => c.id === id);
  return (cat && cat.icone) || enDessin(ICONES_DEFAUT[id] || "🏷️");
}

export function iconeCategorie(id) {
  return iconeEmoji(emojiCategorie(id));
}

// Icône suivie du nom, alignés
export function etiquetteCategorie(id) {
  return `<span class="avec-icone">${iconeCategorie(id)}<span>${nomCategorie(id)}</span></span>`;
}
