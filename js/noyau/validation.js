// Contrôle du format d'une sauvegarde importée.

export function etatValide(e) {
  if (!e || !Array.isArray(e.comptes) || !Array.isArray(e.operations)
    || !Array.isArray(e.virements)) return false;
  const dateOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const idOk = id => /^[a-z][a-z0-9]+$/.test(id);
  const montantOk = m => Number.isInteger(m) && m > 0;
  const creeOk = x => x.creeLe === undefined || Number.isInteger(x.creeLe);
  const listes = ["comptes", "operations", "virements", "valorisations",
    "misesDeCote", "plansEpargne", "recurrentes", "objectifs", "ajustements"];
  if (!listes.every(nom => (e[nom] || []).every(creeOk))) return false;
  const ids = new Set(e.comptes.map(c => c.id));
  return e.comptes.every(c => idOk(c.id) && Number.isInteger(c.soldeDepart)
      && (c.archive === undefined || typeof c.archive === "boolean"))
    && e.operations.every(o => idOk(o.id) && dateOk(o.date) && montantOk(o.montant)
      && ["revenu", "depense"].includes(o.sens) && ids.has(o.compteId))
    && e.virements.every(v => idOk(v.id) && dateOk(v.date) && montantOk(v.montant)
      && ids.has(v.depuisId) && ids.has(v.versId))
    && (e.budgets || []).every(b => ["commun", "perso"].includes(b.portee)
      && montantOk(b.montant) && /^[a-z0-9-]+$/.test(b.categorie))
        && (e.categories || []).every(c => /^[a-z0-9-]+$/.test(c.id)
         && ["depense", "revenu"].includes(c.sens)
         && (c.icone === undefined || (typeof c.icone === "string" && c.icone.length <= 12)))
    && (e.valorisations || []).every(v => idOk(v.id) && dateOk(v.date)
      && Number.isInteger(v.valeur) && ids.has(v.compteId))
      && (e.reglages === undefined || ([3, 4, 5, 6].includes(e.reglages.moisMatelas)
         && (e.reglages.dernierExport === undefined || dateOk(e.reglages.dernierExport))
         && (e.reglages.partCommun === undefined || (Number.isInteger(e.reglages.partCommun)
           && e.reglages.partCommun >= 0 && e.reglages.partCommun <= 100))))
      && (e.objectifs || []).every(o => idOk(o.id) && montantOk(o.cible))
    && (e.misesDeCote || []).every(m => idOk(m.id) && dateOk(m.date)
      && Number.isInteger(m.montant) && m.montant !== 0
      && (e.objectifs || []).some(o => o.id === m.objectifId))
      && (e.badges || []).every(x => /^[a-z-]+$/.test(x.id) && dateOk(x.date))
      && (e.bilansVus || []).every(m => /^\d{4}-\d{2}$/.test(m))
       && (e.plansEpargne || []).every(p => idOk(p.id) && montantOk(p.montant) && ids.has(p.compteId))
    && (e.ajustements || []).every(a => idOk(a.id) && dateOk(a.date)
      && Number.isInteger(a.montant) && a.montant !== 0 && ids.has(a.compteId))
    && e.operations.every(o => o.note === undefined
         || (typeof o.note === "string" && o.note.length <= 80))
    && e.virements.every(v => v.note === undefined
         || (typeof v.note === "string" && v.note.length <= 80))
    && (e.recurrentes || []).every(r => idOk(r.id) && montantOk(r.montant)
         && Number.isInteger(r.jour) && r.jour >= 1 && r.jour <= 31
         && /^\d{4}-\d{2}$/.test(r.debut)
         && Array.isArray(r.traites) && r.traites.every(m => /^\d{4}-\d{2}$/.test(m))
         && (r.note === undefined || (typeof r.note === "string" && r.note.length <= 80))
         && (r.type === "virement"
             ? ids.has(r.depuisId) && ids.has(r.versId)
             : ["revenu", "depense"].includes(r.sens) && ids.has(r.compteId)
               && /^[a-z0-9-]+$/.test(r.categorie)));
}

// ===== Contrôle d'un enregistrement reçu du cloud =====
// Chaque document est vérifié seul, avant d'entrer dans l'état local : un document mal formé
// (montant en texte, date absente…) casserait les calculs, et un identifiant arbitraire finirait
// dans le HTML. Les liens vers d'autres enregistrements (compteId…) ne sont vérifiés que sur
// leur forme : le compte peut arriver un peu plus tard (synchro partielle).
// Volontairement tolérant sur les champs facultatifs ou apparus au fil des versions.

const TYPES_COMPTE = ["courant", "livret", "pea", "assurance-vie", "externe"];
const FREQUENCES_OK = [1, 2, 3, 6, 12];

const estDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const estMois = m => typeof m === "string" && /^\d{4}-\d{2}$/.test(m);
const estId = id => typeof id === "string" && id.length <= 64 && /^[a-z][a-z0-9]+$/.test(id);
const estIdCategorie = id => typeof id === "string" && id.length <= 64 && /^[a-z0-9-]+$/.test(id);
const estEntier = n => Number.isSafeInteger(n);
const estMontant = m => Number.isSafeInteger(m) && m > 0;
const estTexte = (t, max) => typeof t === "string" && t.trim() !== "" && t.length <= max;
const facultatif = (v, test) => v === undefined || test(v);
const estBooleen = b => typeof b === "boolean";
const estNote = n => typeof n === "string" && n.length <= 80;
const estPortee = p => p === "perso" || p === "commun";

const REGLES = {
  comptes: x => estId(x.id) && estTexte(x.nom, 200) && TYPES_COMPTE.includes(x.type)
    && facultatif(x.proprietaire, estPortee) && estEntier(x.soldeDepart)
    && facultatif(x.verseDepart, estEntier) && facultatif(x.archive, estBooleen)
    && facultatif(x.horsPrevision, estBooleen),
  operations: x => estId(x.id) && estDate(x.date) && estMontant(x.montant)
    && (x.sens === "revenu" || x.sens === "depense") && estId(x.compteId)
    && estIdCategorie(x.categorie) && facultatif(x.note, estNote)
    && facultatif(x.pourMoisSuivant, estBooleen),
  virements: x => estId(x.id) && estDate(x.date) && estMontant(x.montant)
    && estId(x.depuisId) && estId(x.versId) && x.depuisId !== x.versId
    && facultatif(x.note, estNote) && facultatif(x.pourMoisSuivant, estBooleen),
  valorisations: x => estId(x.id) && estDate(x.date) && estEntier(x.valeur) && estId(x.compteId),
  misesDeCote: x => estId(x.id) && estDate(x.date) && estEntier(x.montant) && x.montant !== 0
    && estId(x.objectifId),
  plansEpargne: x => estId(x.id) && estMontant(x.montant) && estId(x.compteId),
  objectifs: x => estId(x.id) && estTexte(x.nom, 200) && estMontant(x.cible),
  ajustements: x => estId(x.id) && estDate(x.date) && estEntier(x.montant) && x.montant !== 0
    && estId(x.compteId),
  recurrentes: x => estId(x.id) && estMontant(x.montant)
    && estEntier(x.jour) && x.jour >= 1 && x.jour <= 31 && estMois(x.debut)
    && Array.isArray(x.traites) && x.traites.every(estMois)
    && facultatif(x.frequence, f => FREQUENCES_OK.includes(f))
    && facultatif(x.note, estNote) && facultatif(x.pourMoisSuivant, estBooleen)
    && facultatif(x.abonnement, estBooleen)
    && (x.type === "virement"
      ? estId(x.depuisId) && estId(x.versId) && x.depuisId !== x.versId
      : (x.sens === "revenu" || x.sens === "depense") && estId(x.compteId) && estIdCategorie(x.categorie)),
  categories: x => estIdCategorie(x.id) && estTexte(x.nom, 200)
    && (x.sens === "revenu" || x.sens === "depense")
    && (estPortee(x.portee) || x.portee === "tous")
    && facultatif(x.icone, i => typeof i === "string" && i.length <= 12),
  budgets: x => estPortee(x.portee) && estIdCategorie(x.categorie) && estMontant(x.montant),
  exclusions: x => estMois(x.mois) && estPortee(x.portee) && typeof x.cle === "string"
    && /^(r:[a-z][a-z0-9]+|b:(perso|commun):[a-z0-9-]+)$/.test(x.cle)
    && x.id === "x" + x.mois + "_" + x.cle,
  coches: x => estId(x.compteId) && estId(x.cible) && estEntier(x.montant)
    && x.id === x.compteId + "_" + x.cible,
  controles: x => estId(x.compteId) && estDate(x.date) && x.id === "v_" + x.compteId
};

// true si cet enregistrement de la liste `liste` peut entrer dans l'état local
export function enregistrementValide(liste, x) {
  const regle = REGLES[liste];
  if (!regle || !x || typeof x !== "object" || Array.isArray(x)) return false;
  if (!facultatif(x.creeLe, estEntier)) return false;
  if (!facultatif(x.auteur, a => typeof a === "string" && a.length <= 128)) return false;
  return regle(x);
}
