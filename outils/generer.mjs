/*
 * Prépare le site avant sa mise en ligne (lancé par .github/workflows/publier.yml, jamais dans le navigateur).
 *
 * Pourquoi : GitHub Pages répond « 404 introuvable » pour toutes les adresses sauf l'accueil, car les pages sont
 * dessinées par app.js. Google n'enregistre pas ces pages, et WhatsApp ou Instagram montrent le même aperçu partout.
 * Ce programme lit le contenu public de l'API et crée, pour chaque page, un petit fichier avec son titre, son texte de
 * présentation et son image. Il crée aussi :
 *   contenu.json   copie du contenu public : première visite instantanée, et site lisible même si Google est en panne ;
 *   sitemap.xml    liste des pages pour Google ;
 *   agenda.ics     agenda auquel les élèves s'abonnent depuis leur téléphone.
 * Il ne lit que ce que l'API montre déjà à tout le monde. En cas de panne de l'API, le site est publié tel quel.
 *
 * Usage : node outils/generer.mjs <dossier de sortie> [contenu.json local, pour les essais]
 */
import fs from "node:fs";
import path from "node:path";

const RACINE = path.resolve(import.meta.dirname, "..");
const SORTIE = path.resolve(process.argv[2] || path.join(RACINE, "_site"));
const LOCAL = process.argv[3];
const SITE = (process.env.SITE_URL || "https://mdl-llg.github.io").replace(/\/+$/, "");
const NOM = "MDL Louis-le-Grand";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
const oui = (v) => /^(oui|true|vrai|1|x)$/i.test(String(v ?? "").trim());
const publie = (l) => (l || []).filter((x) => x.publie === undefined || x.publie === "" || oui(x.publie));
const slugOk = (s) => /^[\w-]{1,80}$/.test(String(s || ""));

/** Texte simple d'une page : sans Markdown ni blocs spéciaux, coupé à la fin d'un mot. */
function resume(t, max = 155) {
  const x = String(t || "")
    .replace(/^\s*(\[[a-z0-9:-]+\]|\|.*|#+ .*)\s*$/gim, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return x.length > max ? x.slice(0, max).replace(/\s+\S*$/, "") + "…" : x;
}

function image(url) {
  if (!/^https:\/\//.test(url || "")) return url && /^\/?assets\//.test(url) ? SITE + "/" + url.replace(/^\//, "") : "";
  const m = String(url).match(/(?:\/d\/|id=)([\w-]{20,})/);
  return m && /google\.com/.test(url) ? "https://lh3.googleusercontent.com/d/" + m[1] + "=w1200" : url;
}

/** Toutes les pages du site : [adresse, titre, présentation, image]. */
function pages(d) {
  const annee = ((d.reglages || []).find((r) => r.cle === "annee_scolaire") || {}).valeur || "";
  const l = [
    ["/actualites", "Actualités", "Comptes rendus, annonces, coulisses : la vie de la MDL et de ses clubs."],
    ["/actualites/agenda", "Agenda", "Soirées, tournois, assemblées : toutes les dates de la MDL de Louis-le-Grand."],
    [
      "/evenements",
      "Événements et services",
      "Bals, Fête du lycée, pulls de classe, yearbook, tournois : tout ce que la MDL organise."
    ],
    ["/clubs", "Clubs " + annee, "Tous les clubs du lycée Louis-le-Grand : jours, horaires, lieux et responsables."],
    ["/clubs/emploi-du-temps", "Emploi du temps des clubs", "Qui se réunit quand, et où."],
    ["/clubs/en-sommeil", "Clubs en sommeil", "Des clubs à reprendre facilement."],
    ["/aide", "Questions fréquentes", "Adhésion, billets, pulls, clubs : les réponses de la MDL."],
    ["/aide/contacts", "Nous contacter", "Écrire à la bonne personne de la MDL de Louis-le-Grand."],
    ["/suivi", "Suivi des commandes", "Où en est le pull de ta classe ou de ton club ?"],
    ["/mon-espace", "Mon espace", "Ta carte d'adhérent, tes billets, tes commandes, tes clubs et les votes."],
    ["/plan-du-site", "Plan du site", "Toutes les pages du site de la MDL."],
    ["/archives/annees", "Année par année", "Chaque année de la MDL depuis 2013."],
    ["/archives/evenements", "Les événements passés", "Toutes les éditions des événements de la MDL."],
    ["/archives/journaux", "Journaux et publications", "Les journaux des clubs, numéro par numéro."],
    ["/archives/documents", "Documents officiels", "Rapports annuels, statuts et comptes rendus."]
  ];
  publie(d.pages).forEach((p) => {
    if (!slugOk(p.slug) || !slugOk(p.rubrique)) return;
    const u =
      p.rubrique === "hors-menu" ? "/" + p.slug : p.slug === p.rubrique ? "/" + p.slug : `/${p.rubrique}/${p.slug}`;
    l.push([u, p.titre, resume(p.chapo || p.corps), p.image]);
  });
  publie(d.actualites).forEach(
    (a) =>
      slugOk(a.slug) && l.push(["/actualites/" + a.slug, a.titre, resume(a.chapo || a.corps), a.affiche || a.image])
  );
  publie(d.evenements).forEach(
    (e) => slugOk(e.slug) && l.push(["/evenements/" + e.slug, e.nom, resume(e.accroche || e.description), e.image])
  );
  publie(d.clubs).forEach(
    (c) =>
      slugOk(c.slug) && l.push(["/clubs/" + c.slug, c.nom, resume(c.accroche || c.description), c.image || c.affiche])
  );
  (d.sections || []).forEach(
    (s) => slugOk(s.club) && slugOk(s.slug) && l.push([`/clubs/${s.club}/${s.slug}`, s.titre, resume(s.corps), s.image])
  );
  (d.annees || []).forEach(
    (a) =>
      /^\d{4}-\d{4}$/.test(a.annee) &&
      l.push(["/archives/annee-" + a.annee, "Archives " + a.annee, resume(a.resume), a.photo])
  );
  const vues = new Set(["/"]);
  return l.filter((x) => !vues.has(x[0]) && vues.add(x[0]));
}

/** index.html avec le titre, la présentation et l'aperçu de cette page. */
function habiller(modele, [url, titre, texte, img]) {
  const adresse = SITE + (url === "/" ? "/" : url + "/");
  const t = url === "/" ? "" : titre + " · " + NOM;
  let h = modele;
  const mettre = (motif, valeur) => {
    if (!motif.test(h)) throw new Error("index.html a changé : balise introuvable " + motif);
    h = h.replace(motif, (_, a, b) => a + esc(valeur) + b);
  };
  if (t) {
    mettre(/(<title>)[^<]*(<\/title>)/, t);
    mettre(/(<meta property="og:title" content=")[^"]*(">)/, titre + " · " + NOM);
    if (texte) {
      mettre(/(<meta name="description" content=")[^"]*(">)/, texte);
      mettre(/(<meta property="og:description" content=")[^"]*(">)/, texte);
    }
  }
  const i = image(img);
  if (i) {
    mettre(/(<meta property="og:image" content=")[^"]*(">)/, i);
    h = h.replace(/<meta property="og:image:(width|height|alt)"[^>]*>\n/g, "");
  } else mettre(/(<meta property="og:image" content=")[^"]*(">)/, SITE + "/assets/img/apercu.jpg");
  mettre(/(<link rel="canonical" href=")[^"]*(">)/, adresse);
  mettre(/(<meta property="og:url" content=")[^"]*(">)/, adresse);
  h = h.replace("</head>", '<meta name="mdl-copie" content="1">\n</head>');
  if (t)
    h = h.replace(
      '<div class="chargement" role="status">',
      () =>
        `<div class="visuellement-cache"><h1>${esc(titre)}</h1><p>${esc(texte)}</p></div>\n  <div class="chargement" role="status">`
    );
  return h;
}

/** Agenda public au format iCalendar (lignes de 75 octets au plus, comme le demande la norme). */
function ics(d) {
  const t = (x) =>
    String(x || "")
      .replace(/([\\;,])/g, "\\$1")
      .replace(/\r?\n/g, "\\n");
  const jourOk = (s) => /^\d{4}-\d{2}-\d{2}/.test(s || "") && !isNaN(new Date(String(s).slice(0, 10) + "T12:00:00Z"));
  const jour = (s) => String(s).slice(0, 10).replace(/-/g, "");
  const plus = (s, n) => {
    const x = new Date(String(s).slice(0, 10) + "T12:00:00Z");
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const plier = (l) => {
    const res = [];
    let c = "";
    for (const ch of l) {
      if (Buffer.byteLength(c + ch) > 73) {
        res.push(c);
        c = " ";
      }
      c += ch;
    }
    return res.concat(c).join("\r\n");
  };
  const maintenant = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MDL Louis-le-Grand//Agenda//FR",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:MDL Louis-le-Grand",
    "X-WR-TIMEZONE:Europe/Paris",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "BEGIN:VTIMEZONE",
    "TZID:Europe/Paris",
    "BEGIN:DAYLIGHT",
    "DTSTART:19810329T020000",
    "TZOFFSETFROM:+0100",
    "TZOFFSETTO:+0200",
    "TZNAME:CEST",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "DTSTART:19961027T030000",
    "TZOFFSETFROM:+0200",
    "TZOFFSETTO:+0100",
    "TZNAME:CET",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
    "END:STANDARD",
    "END:VTIMEZONE"
  ];
  publie(d.agenda)
    .filter((a) => jourOk(a.date_debut))
    .map((a) => (a.date_fin && !jourOk(a.date_fin) ? { ...a, date_fin: "" } : a))
    .forEach((a) => {
      const hd = /^\d{2}:\d{2}/.test(a.heure_debut || "") ? a.heure_debut.slice(0, 5) : "";
      let quand;
      if (hd) {
        let hf = /^\d{2}:\d{2}/.test(a.heure_fin || "") ? a.heure_fin.slice(0, 5) : "";
        let jf = a.date_fin || a.date_debut;
        if (hf && hf <= hd && String(jf).slice(0, 10) === String(a.date_debut).slice(0, 10)) jf = plus(jf, 1); // finit après minuit
        if (!hf) {
          const h = Number(hd.slice(0, 2)) + 1;
          hf = String(h % 24).padStart(2, "0") + hd.slice(2);
          if (h > 23) jf = plus(jf, 1);
        }
        const h = (x) => "T" + x.replace(":", "") + "00";
        quand = [
          "DTSTART;TZID=Europe/Paris:" + jour(a.date_debut) + h(hd),
          "DTEND;TZID=Europe/Paris:" + jour(jf) + h(hf)
        ];
      } else
        quand = [
          "DTSTART;VALUE=DATE:" + jour(a.date_debut),
          "DTEND;VALUE=DATE:" + jour(plus(a.date_fin || a.date_debut, 1))
        ];
      lignes.push(
        "BEGIN:VEVENT",
        "UID:" + t(a.id || jour(a.date_debut) + a.titre) + "@mdl-llg",
        "DTSTAMP:" + maintenant,
        ...quand,
        "SUMMARY:" + t(a.titre),
        "LOCATION:" + t(a.lieu || "Lycée Louis-le-Grand"),
        "DESCRIPTION:" + t([a.description, SITE + "/actualites/agenda"].filter(Boolean).join("\n")),
        "END:VEVENT"
      );
    });
  return lignes.concat("END:VCALENDAR").map(plier).join("\r\n") + "\r\n";
}

async function lireContenu() {
  if (LOCAL) return JSON.parse(fs.readFileSync(LOCAL, "utf8"));
  const config = fs.readFileSync(path.join(RACINE, "config.js"), "utf8");
  const api = (config.match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/) || [])[0];
  if (!api) throw new Error("adresse de l'API absente de config.js");
  let derniere;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(api + "?action=content", { signal: AbortSignal.timeout(90000) });
      const d = await r.json();
      if (!d || d.ok === false || !Array.isArray(d.pages) || !d.pages.length) throw new Error("contenu vide");
      return d;
    } catch (e) {
      derniere = e;
      await new Promise((ok) => setTimeout(ok, 10000));
    }
  }
  throw derniere;
}

fs.rmSync(SORTIE, { recursive: true, force: true });
fs.mkdirSync(SORTIE, { recursive: true });
/* Un élément à la fois : Node refuse de copier le dépôt entier dans « _site », qui est à l'intérieur. */
const EXCLUS = [".git", ".github", "outils", "_site", "node_modules", "README.md"];
fs.readdirSync(RACINE)
  .filter((n) => !EXCLUS.includes(n) && path.join(RACINE, n) !== SORTIE)
  .forEach((n) => fs.cpSync(path.join(RACINE, n), path.join(SORTIE, n), { recursive: true }));
fs.writeFileSync(path.join(SORTIE, ".nojekyll"), "");
let d;
try {
  d = await lireContenu();
} catch (e) {
  console.log("::warning::Contenu non lu (" + e.message + ") : le site est publié sans pages d'aperçu.");
}
if (d) {
  const modele = fs.readFileSync(path.join(RACINE, "index.html"), "utf8");
  const liste = pages(d);
  liste.forEach((p) => {
    const dossier = path.join(SORTIE, p[0]);
    if (!path.resolve(dossier).startsWith(SORTIE + path.sep)) return;
    fs.mkdirSync(dossier, { recursive: true });
    fs.writeFileSync(path.join(dossier, "index.html"), habiller(modele, p));
  });
  const accueil = habiller(modele, ["/", "", "", ""]);
  fs.writeFileSync(path.join(SORTIE, "index.html"), accueil);
  // Page d'erreur : jamais enregistrée par Google.
  fs.writeFileSync(
    path.join(SORTIE, "404.html"),
    accueil
      .replace(/<link rel="canonical"[^>]*>\n/, "")
      .replace("</head>", '<meta name="robots" content="noindex">\n</head>')
  );
  fs.writeFileSync(path.join(SORTIE, "contenu.json"), JSON.stringify(d));
  fs.writeFileSync(path.join(SORTIE, "agenda.ics"), ics(d));
  fs.writeFileSync(
    path.join(SORTIE, "sitemap.xml"),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      ["/"]
        .concat(liste.filter((p) => p[0] !== "/mon-espace").map((p) => p[0] + "/"))
        .map((u) => `<url><loc>${esc(SITE + u)}</loc></url>`)
        .join("\n") +
      "\n</urlset>\n"
  );
  fs.writeFileSync(
    path.join(SORTIE, "robots.txt"),
    "User-agent: *\nDisallow: /mon-espace\n\nSitemap: " + SITE + "/sitemap.xml\n"
  );
  console.log(liste.length + 1 + " pages, agenda et plan du site créés.");
}
