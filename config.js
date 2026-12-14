/*
 * Réglages du site de la MDL : le seul fichier à modifier à l'installation.
 *
 * API_URL      adresse de l'application web du programme de l'API (Apps Script), qui finit par /exec.
 * CACHE_MINUTES durée pendant laquelle le contenu reste en mémoire dans le navigateur avant d'être redemandé.
 * GOATCOUNTER  mesure d'audience sans cookie, facultative (exemple : "https://mdl-llg.goatcounter.com/count").
 *
 * Ce fichier est public : n'y mets jamais de clé, de mot de passe ou de secret.
 */
window.MDL_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbwZ05BileNlH1N7j8SLuFuGOUFBxy6V8UmTtGB0uraABPu8yE6WwCDd0LTOEoZQgWcO/exec",
  CACHE_MINUTES: 10,
  GOATCOUNTER: ""
};
