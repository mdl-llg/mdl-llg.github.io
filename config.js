/*
 * Réglages du site de la MDL — le seul fichier à modifier à l'installation.
 *
 * API_URL : l'adresse de l'application web Google Apps Script (elle finit par /exec).
 *           Tant qu'elle est vide, le site affiche le contenu de démonstration
 *           (data/demo.json) et l'espace perso fonctionne en mode démonstration.
 */
window.MDL_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbz63-0PKcJNGRJfxSRIWYoovJGXtqlhSxIyclOsVrdqIWjuiB3p8ACzNZDc91VTuV4h/exec",
  DEMO_DATA: "data/demo.json",
  // Durée pendant laquelle le contenu reste en mémoire dans le navigateur avant d'être redemandé (minutes)
  CACHE_MINUTES: 10,
  // Mesure d'audience sans cookie (GoatCounter) : mettre par exemple "https://mdl-llg.goatcounter.com/count"
  GOATCOUNTER: ""
};
