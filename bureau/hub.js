/* =====================================================================
   Hub des élus de la MDL Louis-le-Grand
   Application d'une page (routes après le #). Toutes les décisions de droits sont prises par le
   programme du hub ; l'interface ne fait que masquer ce qui ne sert à rien.
   Sécurité : tout texte venant des données passe par esc() ; le jeton de session ne vit que le temps
   de l'onglet (sessionStorage) ; aucune ressource externe.
   ===================================================================== */
(function () {
  "use strict";

  var CONFIG = window.MDL_HUB || {};
  var URL_HUB = String(CONFIG.HUB_URL || "");
  var CLE_JETON = "mdl-hub-jeton";
  var CLE_COMME = "mdl-hub-comme";
  var app = document.getElementById("app");
  // Jamais affiché à l'intérieur d'une autre page : elle pourrait faire cliquer sans qu'on le voie.
  if (window.top !== window.self) {
    app.textContent = "Ouvre l’Espace élus dans son propre onglet.";
    return;
  }
  var fenetre = document.getElementById("fenetre");

  var etat = { moi: null, schema: null, annee: "", statuts: [], site: "" };

  /** Icônes du menu : dessins simples au trait, de la couleur du texte. */
  var ICONES = {
    accueil: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    actualites:
      '<rect x="3" y="4" width="15" height="16" rx="1"/><path d="M18 8h3v10a2 2 0 0 1-2 2H5"/><path d="M6 8h9M6 12h9M6 16h6"/>',
    clubs:
      '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M15 14.5c.6-.3 1.3-.5 2-.5 2.8 0 4.5 2.2 4.5 5"/>',
    merch: '<path d="M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3"/><path d="M8 3c.5 2 2 3 4 3s3.5-1 4-3"/>',
    adherents: '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    tresorerie: '<path d="M18 6.5A7 7 0 1 0 18 17.5"/><path d="M3 10h10M3 14h10"/>',
    evenements: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    bureau:
      '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
    site: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    guide: '<path d="M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h14v-4"/>',
    helloasso: '<path d="M12 20s-8-4.5-8-10a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 10-8 10z"/>',
    acces: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M18 5l2 2"/>',
    reglages:
      '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    etat: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'
  };
  function icone(nom) {
    return (
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ICONES[nom] +
      "</svg>"
    );
  }

  var MODULES = [
    ["accueil", "Accueil", icone("accueil")],
    ["actualites", "Actualités et agenda", icone("actualites")],
    ["clubs", "Clubs et pôles", icone("clubs")],
    ["merch", "Pulls et T-shirts", icone("merch")],
    ["adherents", "Adhérents", icone("adherents")],
    ["tresorerie", "Trésorerie", icone("tresorerie")],
    ["evenements", "Événements", icone("evenements")],
    ["bureau", "Bureau", icone("bureau")],
    ["site", "Édition du site", icone("site")],
    ["guide", "Guide", icone("guide")],
    ["helloasso", "HelloAsso", icone("helloasso")],
    ["acces", "Accès", icone("acces")],
    ["reglages", "Réglages", icone("reglages")]
  ];

  /** Rangés à part, en bas du menu : on y va rarement. */
  var ADMINISTRATION = ["helloasso", "acces", "reglages"];

  /* ------------------------------------------------------------------ outils */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function euros(n) {
    var x = Number(n) || 0;
    return x.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  }
  function date(t) {
    var m = String(t || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return esc(t);
    return (
      m[3] +
      "/" +
      m[2] +
      "/" +
      m[1] +
      (m[4] && m[4] + m[5] !== "1200" && m[4] + m[5] !== "0000" ? " " + m[4] + "h" + m[5] : "")
    );
  }
  function jour(t) {
    var m = String(t || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return esc(t);
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  }
  function peut(module, action) {
    var m = etat.moi && etat.moi.modules && etat.moi.modules[module];
    return !!m && m.indexOf(action) >= 0 && (action === "voir" || !etat.moi.comme);
  }
  function voit(donnee) {
    return !!etat.moi && etat.moi.donnees.indexOf(donnee) >= 0;
  }
  function $(sel, racine) {
    return (racine || document).querySelector(sel);
  }
  function $$(sel, racine) {
    return Array.prototype.slice.call((racine || document).querySelectorAll(sel));
  }
  function vrai(v) {
    return v === true || /^(oui|true|vrai|1|x)$/i.test(String(v || "").trim());
  }

  function message(texte, type, duree) {
    var zone = document.getElementById("messages");
    var p = document.createElement("p");
    p.className = "message message--" + (type || "info");
    p.textContent = texte;
    // Deux messages au plus : le nouveau, et le précédent.
    while (zone.children.length > 1) zone.removeChild(zone.firstChild);
    zone.appendChild(p);
    setTimeout(
      function () {
        p.remove();
      },
      duree || (type === "erreur" ? 7000 : 3500)
    );
    return p;
  }

  /* ------------------------------------------------------------------ « c'est bien cliqué » */

  /* Un bouton qui lance une demande se grise et dit « En cours… » jusqu'à la réponse ; une barre avance en haut
     de la page. C'est fait une seule fois ici, pour tous les boutons de l'Espace élus. */
  var dernierClic = null;
  function noterClic(b) {
    dernierClic = b;
    setTimeout(function () {
      if (dernierClic === b) dernierClic = null;
    }, 0);
  }
  document.addEventListener(
    "click",
    function (e) {
      var b = e.target.closest && e.target.closest("button");
      if (b && b.type !== "submit") noterClic(b);
      else if (b && !b.form) noterClic(b);
    },
    true
  );
  document.addEventListener(
    "submit",
    function (e) {
      noterClic(e.submitter || $("button", e.target));
    },
    true
  );

  var enCours = 0;
  var progression = document.createElement("div");
  progression.className = "progression";
  progression.hidden = true;
  progression.setAttribute("role", "progressbar");
  progression.setAttribute("aria-label", "Chargement");
  document.body.appendChild(progression);

  /** Montre qu'une demande est partie ; renvoie la fonction à appeler quand elle est finie. */
  function occuper() {
    var b = dernierClic;
    dernierClic = null;
    enCours++;
    progression.hidden = false;
    var texte = null;
    if (b && !b.classList.contains("occupe")) {
      texte = b.innerHTML;
      b.style.minWidth = b.offsetWidth + "px";
      b.classList.add("occupe");
      b.disabled = true;
      b.textContent = "En cours…";
    }
    return function () {
      enCours--;
      if (!enCours) progression.hidden = true;
      if (texte === null) return;
      b.innerHTML = texte;
      b.classList.remove("occupe");
      b.disabled = false;
      b.style.minWidth = "";
    };
  }

  /* ------------------------------------------------------------------ appels au programme */

  function jeton() {
    try {
      return sessionStorage.getItem(CLE_JETON) || "";
    } catch (e) {
      return "";
    }
  }
  function garderJeton(t) {
    try {
      if (t) sessionStorage.setItem(CLE_JETON, t);
      else sessionStorage.removeItem(CLE_JETON);
    } catch (e) {
      /* navigation privée stricte : la session ne survivra pas au rechargement */
    }
  }
  function comme() {
    try {
      return sessionStorage.getItem(CLE_COMME) || "";
    } catch (e) {
      return "";
    }
  }

  /* Les écrans déjà vus s'affichent tout de suite, puis sont vérifiés en arrière-plan : s'ils ont changé, la page
     se met à jour. Tout est gardé dans la mémoire de l'onglet et oublié à la déconnexion ou au premier
     enregistrement. */
  var LECTURES = [
    "accueil",
    "merch",
    "merch-groupe",
    "merch-suggestions",
    "merch-stats",
    "merch-produits",
    "merch-corriger",
    "codes-promo",
    "evenements",
    "clubs",
    "publications",
    "encaissements",
    "campagnes",
    "adherents",
    "tresorerie",
    "lister",
    "site-etat",
    "acces",
    "etat",
    "evenement-fiche",
    "guide-contexte",
    "newsletters",
    "achats-a-relier"
  ];
  var ecrans = {};
  var serie = 0;

  function oublierEcrans() {
    ecrans = {};
    serie++;
  }

  function api(action, donnees) {
    if (LECTURES.indexOf(action) < 0) {
      return appel(action, donnees).then(function (o) {
        if (
          [
            "guide-contexte",
            "historique",
            "site-chercher",
            "site-reglages",
            "schema",
            "newsletter",
            "newsletter-sources",
            "fichier-lire",
            "merch-image",
            "merch-adhesions",
            "vote-annonce",
            "adherents-a-lier",
            "club-fiche",
            "moi"
          ].indexOf(action) < 0
        )
          oublierEcrans();
        return o;
      });
    }
    var cle = comme() + "|" + action + "|" + JSON.stringify(donnees || {});
    var garde = ecrans[cle];
    if (garde && Date.now() - garde.le < 15000) return Promise.resolve(JSON.parse(garde.texte));
    if (garde) {
      verifierEcran(action, donnees, cle, garde);
      return Promise.resolve(JSON.parse(garde.texte));
    }
    return appel(action, donnees).then(function (o) {
      ecrans[cle] = { texte: JSON.stringify(o), le: Date.now() };
      return o;
    });
  }

  /** Redemande un écran affiché de mémoire ; le redessine s'il a changé et que personne n'est en train d'écrire. */
  function verifierEcran(action, donnees, cle, garde) {
    var adresse = location.hash;
    var avant = serie;
    garde.le = Date.now();
    appel(action, donnees, true)
      .then(function (o) {
        var texte = JSON.stringify(o);
        if (avant !== serie || texte === garde.texte) return;
        ecrans[cle] = { texte: texte, le: Date.now() };
        var actif = document.activeElement;
        var occupe = modifsEnAttente || !fenetre.hidden || (actif && /^(INPUT|TEXTAREA|SELECT)$/.test(actif.tagName));
        if (location.hash === adresse && !occupe) route(true);
      })
      .catch(echec);
  }

  /** Prépare un écran probable pendant que la personne lit la page. */
  function preparer(action, donnees) {
    var cle = comme() + "|" + action + "|" + JSON.stringify(donnees || {});
    if (ecrans[cle]) return;
    var avant = serie;
    appel(action, donnees, true)
      .then(function (o) {
        if (avant === serie && !ecrans[cle]) ecrans[cle] = { texte: JSON.stringify(o), le: Date.now() };
      })
      .catch(function () {});
  }

  /** discret : demande en arrière-plan, sans bouton grisé ni barre. */
  function appel(action, donnees, discret) {
    var fini = discret ? function () {} : occuper();
    return envoyer(action, donnees).then(
      function (o) {
        fini();
        return o;
      },
      function (e) {
        fini();
        throw e instanceof TypeError ? new Error("Pas de réponse : vérifie ta connexion internet et réessaie.") : e;
      }
    );
  }

  function envoyer(action, donnees) {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(URL_HUB)) {
      return Promise.reject(new Error("L’Espace élus n'est pas encore relié à son programme (bureau/config.js)."));
    }
    var corps = Object.assign({}, donnees || {}, { token: jeton() });
    if (comme() && action !== "deconnexion") corps.comme = comme();
    return fetch(URL_HUB + "?action=" + encodeURIComponent(action), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(corps),
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      referrerPolicy: "no-referrer"
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (o) {
        if (o && o.ok === false) {
          if (o.code === "session") {
            garderJeton("");
            garderMoi(null);
            etat.moi = null;
            ecranConnexion("Ta session est terminée : reconnecte-toi.");
          }
          var e = new Error(o.erreur || "Erreur");
          e.code = o.code;
          throw e;
        }
        return o;
      });
  }

  function echec(e) {
    if (e && e.code === "session") return;
    message((e && e.message) || "Erreur", "erreur");
  }

  /* ------------------------------------------------------------------ connexion */

  function ecranConnexion(info) {
    app.innerHTML =
      '<main class="connexion"><div class="connexion__boite">' +
      '<div class="connexion__tete"><img src="/assets/img/logo-bleu.png" alt="MDL Louis-le-Grand" class="connexion__logo">' +
      '<h1 class="crochets">Espace élus</h1></div>' +
      (info ? '<p class="note">' + esc(info) + "</p>" : "") +
      '<form id="f-mail" class="pile"><label>Ton adresse mail<input type="email" name="email" autocomplete="email" required></label>' +
      '<button class="bouton">Recevoir un code</button></form>' +
      '<form id="f-code" class="pile" hidden><p>Si cette adresse a accès à l’Espace élus, un code vient d’y être envoyé.</p>' +
      '<label>Code à 6 chiffres<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" required></label>' +
      '<button class="bouton">Entrer</button> <button type="button" class="lien" id="autre-mail">Changer d’adresse</button></form>' +
      '<p class="petit">Accès réservé aux élus et partenaires de la MDL. Chaque connexion est notée au journal.</p>' +
      "</div></main>";
    var email = "";
    $("#f-mail").addEventListener("submit", function (ev) {
      ev.preventDefault();
      email = ev.target.email.value.trim();
      var b = ev.target.querySelector("button");
      b.disabled = true;
      api("code-demande", { email: email })
        .then(function () {
          $("#f-mail").hidden = true;
          $("#f-code").hidden = false;
          $("#f-code input").focus();
        })
        .catch(echec)
        .then(function () {
          b.disabled = false;
        });
    });
    $("#f-code").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var bouton = ev.target.querySelector("button");
      bouton.disabled = true;
      bouton.textContent = "Un instant…";
      api("code-verif", { email: email, code: ev.target.code.value })
        .then(function (r) {
          garderJeton(r.token);
          entrer(r);
        })
        .catch(function (e) {
          bouton.disabled = false;
          bouton.textContent = "Entrer";
          echec(e);
        });
    });
    $("#autre-mail").addEventListener("click", function () {
      $("#f-mail").hidden = false;
      $("#f-code").hidden = true;
    });
  }

  function deconnecter() {
    api("deconnexion", {}).catch(function () {});
    garderJeton("");
    garderMoi(null);
    oublierEcrans();
    try {
      sessionStorage.removeItem(CLE_COMME);
    } catch (e) {
      /* rien */
    }
    etat.moi = null;
    ecranConnexion("Tu es déconnecté.");
  }

  function demarrer() {
    if (!jeton()) return ecranConnexion();
    var garde = garderMoi();
    if (garde && !comme()) {
      // Retour sur la page : le cadre s'affiche tout de suite, les droits sont revérifiés derrière.
      entrer(garde);
      api("moi")
        .then(function (r) {
          if (JSON.stringify(r.moi) !== JSON.stringify(garde.moi)) entrer(r);
        })
        .catch(function () {});
      return;
    }
    api("moi")
      .then(entrer)
      .catch(function (e) {
        if (e.code !== "session") ecranConnexion(e.message);
      });
  }

  /** Affiche l'Espace élus avec les droits reçus. */
  function entrer(r) {
    etat.moi = r.moi;
    etat.annee = r.annee;
    etat.statuts = r.statuts;
    etat.site = r.site;
    etat.schema = null;
    oublierEcrans();
    if (!r.moi.comme) garderMoi({ moi: r.moi, annee: r.annee, statuts: r.statuts, site: r.site });
    cadre();
    route();
    setTimeout(function () {
      if (!etat.moi) return;
      chargerSchema().catch(function () {});
      if (peut("merch", "voir")) preparer("merch", {});
      if (peut("adherents", "voir")) preparer("adherents", { q: "" });
      if (peut("actualites", "voir") && etat.moi.role !== "club") preparer("newsletters", {});
    }, 2500);
  }

  /** Identité et droits, gardés le temps de l'onglet (sans argument : les lire ; null : les oublier). */
  function garderMoi(r) {
    try {
      if (r === undefined) return JSON.parse(sessionStorage.getItem("mdl-hub-moi") || "null");
      if (r) sessionStorage.setItem("mdl-hub-moi", JSON.stringify(r));
      else sessionStorage.removeItem("mdl-hub-moi");
    } catch (e) {
      /* navigation privée stricte */
    }
    return null;
  }

  /* ------------------------------------------------------------------ cadre et navigation */

  function cadre() {
    var m = etat.moi;
    var visibles = MODULES.filter(function (x) {
      return peut(x[0], "voir");
    });
    var lienMenu = function (x) {
      return (
        '<a href="#/' +
        x[0] +
        '" data-module="' +
        x[0] +
        '"><span class="nav__icone">' +
        x[2] +
        "</span> " +
        esc(x[1]) +
        "</a>"
      );
    };
    var admin = visibles.filter(function (x) {
      return ADMINISTRATION.indexOf(x[0]) >= 0;
    });
    if (m.role === "admin") admin.push(["etat", "État de l’Espace élus", icone("etat")]);
    var liens =
      visibles
        .filter(function (x) {
          return ADMINISTRATION.indexOf(x[0]) < 0;
        })
        .map(lienMenu)
        .join("") + (admin.length ? '<p class="nav__titre">Administration</p>' + admin.map(lienMenu).join("") : "");
    app.innerHTML =
      (m.comme
        ? '<div class="bandeau-comme">Tu vois l’Espace élus comme <strong>' +
          esc(m.email) +
          "</strong> (" +
          esc(m.role) +
          '), en lecture seule. <button class="lien" id="quitter-comme">Revenir à moi</button></div>'
        : "") +
      '<header class="entete"><button class="entete__menu" id="ouvrir-menu" aria-label="Menu" aria-expanded="false">☰</button>' +
      '<a href="#/accueil" class="entete__marque"><img src="/assets/img/logo-blanc.png" alt=""><span>Espace élus</span></a>' +
      '<span class="entete__qui">' +
      esc(m.nom || m.email) +
      " · " +
      esc(m.role) +
      "</span>" +
      '<button class="lien lien--clair" id="sortir">Se déconnecter</button></header>' +
      '<div class="corps"><nav class="nav" id="nav">' +
      liens +
      '</nav><main class="contenu" id="vue" tabindex="-1"></main></div>';
    $("#sortir").addEventListener("click", deconnecter);
    $("#ouvrir-menu").addEventListener("click", function () {
      var nav = $("#nav");
      var ouvert = nav.classList.toggle("nav--ouverte");
      this.setAttribute("aria-expanded", ouvert ? "true" : "false");
    });
    $("#nav").addEventListener("click", function () {
      $("#nav").classList.remove("nav--ouverte");
    });
    if (m.comme)
      $("#quitter-comme").addEventListener("click", function () {
        try {
          sessionStorage.removeItem(CLE_COMME);
        } catch (e) {
          /* rien */
        }
        demarrer();
      });
  }

  /* Vrai tant qu'une page a des choix pas encore enregistrés (codes promo, niveaux). */
  var modifsEnAttente = false;

  var garderPlace = -1;
  function vue(html) {
    modifsEnAttente = false;
    var v = $("#vue");
    v.innerHTML = html;
    var h1 = $("h1", v);
    document.title = (h1 ? h1.textContent.trim() + " · " : "") + "Espace élus · MDL Louis-le-Grand";
    v.focus({ preventScroll: true });
    window.scrollTo(0, garderPlace >= 0 ? garderPlace : 0);
    garderPlace = -1;
    return v;
  }
  function attente() {
    vue('<div class="chargement" role="status"><span class="sablier" aria-hidden="true"></span>Chargement…</div>');
  }
  function titre(t, actions) {
    return (
      '<div class="titre"><h1 class="crochets">' +
      esc(t) +
      "</h1>" +
      (actions ? '<div class="titre__actions">' + actions + "</div>" : "") +
      "</div>"
    );
  }
  function onglets(liste, actif) {
    return (
      '<nav class="onglets">' +
      liste
        .map(function (x) {
          return '<a href="#/' + x[0] + '"' + (x[0] === actif ? ' aria-current="page"' : "") + ">" + esc(x[1]) + "</a>";
        })
        .join("") +
      "</nav>"
    );
  }

  var ROUTES = {};

  function route(discret) {
    if (!etat.moi) return;
    discret = discret === true; // écran redessiné sur place : ni « Chargement », ni retour en haut
    garderPlace = discret ? window.scrollY : -1;
    var h = decodeURIComponent((location.hash || "#/accueil").slice(2));
    var parts = h.split("/");
    var module = parts[0] || "accueil";
    $$("#nav a").forEach(function (a) {
      if (a.getAttribute("data-module") === module) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    var f = ROUTES[module];
    if (!f || (module !== "etat" && module !== "annee" && module !== "journal" && !peut(module, "voir"))) {
      var premier = MODULES.filter(function (x) {
        return peut(x[0], "voir");
      })[0];
      if (premier && premier[0] !== module) {
        location.hash = "#/" + premier[0];
        return;
      }
      vue(titre("Rien à voir ici") + "<p>Ton accès ne comprend aucun module. Demande à un admin.</p>");
      return;
    }
    if (!discret) {
      fermerFenetre();
      attente();
    }
    try {
      f(parts.slice(1));
    } catch (e) {
      echec(e);
    }
  }

  /* ------------------------------------------------------------------ fenêtre (formulaires) */

  var avantFenetre = null;
  var saisieFenetre = false;
  fenetre.addEventListener("input", function (e) {
    if (e.target.form && e.target.name) saisieFenetre = true;
  });
  /** × , fond gris ou Échap : jamais de texte perdu sans prévenir. */
  function quitterFenetre() {
    if (saisieFenetre && !window.confirm("Fermer sans enregistrer ? Ce que tu as écrit sera perdu.")) return;
    fermerFenetre();
  }
  function ouvrirFenetre(html) {
    if (fenetre.hidden) avantFenetre = document.activeElement;
    saisieFenetre = false;
    // Les messages déjà lus ne cachent pas les boutons de la fenêtre.
    $$("#messages .message--ok").forEach(function (m) {
      m.remove();
    });
    fenetre.innerHTML =
      '<div class="fenetre__fond" data-fermer></div><div class="fenetre__boite" role="dialog" aria-modal="true">' +
      '<button class="fenetre__fermer" data-fermer aria-label="Fermer">×</button>' +
      html +
      "</div>";
    fenetre.hidden = false;
    app.inert = true; // le clavier reste dans la fenêtre
    var t = $("h2", fenetre);
    if (t) {
      t.id = t.id || "titre-fenetre";
      $(".fenetre__boite", fenetre).setAttribute("aria-labelledby", t.id);
    }
    document.body.classList.add("sans-defilement");
    $$("[data-fermer]", fenetre).forEach(function (b) {
      b.addEventListener("click", quitterFenetre);
    });
    var champ = $("input, select, textarea", fenetre);
    if (champ) champ.focus();
    return $(".fenetre__boite", fenetre);
  }
  function fermerFenetre() {
    fenetre.hidden = true;
    fenetre.innerHTML = "";
    saisieFenetre = false;
    app.inert = false;
    if (avantFenetre && document.contains(avantFenetre)) avantFenetre.focus();
    avantFenetre = null;
    document.body.classList.remove("sans-defilement");
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !fenetre.hidden) quitterFenetre();
  });

  /* ------------------------------------------------------------------ impression et fichiers */

  function imprimer(titreDoc, html) {
    var zone = document.getElementById("impression");
    zone.innerHTML =
      '<div class="doc"><div class="doc__entete"><img src="/assets/img/logo-bleu.png" alt=""><div><strong>Maison des Lycéens · Louis-le-Grand</strong><br>' +
      esc(titreDoc) +
      '<br><span class="petit">Édité le ' +
      new Date().toLocaleDateString("fr-FR") +
      "</span></div></div>" +
      html +
      "</div>";
    document.body.classList.add("en-impression");
    setTimeout(function () {
      window.print();
      document.body.classList.remove("en-impression");
    }, 150);
  }
  function telecharger(nom, texte, type) {
    var blob = new Blob([texte], { type: type || "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }
  function exporter(cle) {
    api("exporter", { onglet: cle })
      .then(function (r) {
        telecharger(r.nom, r.csv);
        if (r.sensible) message("Export noté au journal. Garde ce fichier pour toi et supprime-le après usage.");
      })
      .catch(echec);
  }

  /* ------------------------------------------------------------------ mise en forme du texte (guide) */

  function texteRiche(t) {
    var lignes = esc(t).split("\n");
    var html = "";
    var liste = false;
    lignes.forEach(function (l) {
      var x = l.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      if (/^- /.test(x)) {
        if (!liste) html += "<ul>";
        liste = true;
        html += "<li>" + x.slice(2) + "</li>";
        return;
      }
      if (liste) html += "</ul>";
      liste = false;
      if (/^## /.test(x)) html += "<h3>" + x.slice(3) + "</h3>";
      else if (x.trim()) html += "<p>" + x + "</p>";
    });
    if (liste) html += "</ul>";
    return html;
  }

  /* ------------------------------------------------------------------ graphique en barres (SVG) */

  /** Barres avec des noms entiers : la largeur suit le nom le plus long, et le graphique défile sur un téléphone. */
  function barres(points, options) {
    options = options || {};
    if (!points || !points.length) return '<p class="note">Pas encore de données.</p>';
    var max = points.reduce(function (m, p) {
      return Math.max(m, Number(p.y) || 0);
    }, 1);
    var long = points.reduce(function (m, p) {
      return Math.max(m, String(p.x).length);
    }, 1);
    // Le graphique prend toute la largeur : au moins 760 unités, réparties entre les barres.
    var pas = Math.max(points.length > 14 ? 44 : 56, long * 7.5 + 12, 760 / points.length);
    var barre = Math.min(56, Math.max(24, pas * 0.45));
    var h = 150;
    var largeur = Math.round(points.length * pas);
    return (
      '<div class="graphique-cadre"><svg class="graphique" width="100%" preserveAspectRatio="xMidYMid meet" viewBox="0 0 ' +
      largeur +
      " " +
      (h + 40) +
      '" role="img" aria-label="' +
      esc(
        (options.titre || "") +
          " : " +
          points
            .map(function (p) {
              return p.x + " " + p.y;
            })
            .join(", ")
      ) +
      '">' +
      points
        .map(function (p, i) {
          var v = Number(p.y) || 0;
          var hh = v ? Math.max(3, Math.round((v / max) * h)) : 0;
          var milieu = i * pas + pas / 2;
          return (
            '<rect x="' +
            (milieu - barre / 2) +
            '" y="' +
            (h - hh + 16) +
            '" width="' +
            barre +
            '" height="' +
            hh +
            '" rx="3"></rect><text x="' +
            milieu +
            '" y="' +
            (h - hh + 11) +
            '" class="graphique__valeur">' +
            esc(v || "") +
            '</text><text x="' +
            milieu +
            '" y="' +
            (h + 34) +
            '" class="graphique__legende">' +
            esc(p.x) +
            "</text>"
          );
        })
        .join("") +
      "</svg></div>"
    );
  }

  function etapesSvg(n, total, retard) {
    var s = '<svg class="etapes" viewBox="0 0 ' + total * 22 + ' 10" aria-label="Étape ' + n + " sur " + total + '">';
    for (var i = 0; i < total; i++)
      s +=
        '<rect x="' +
        i * 22 +
        '" y="0" width="18" height="10" rx="2" class="' +
        (i < n ? (retard ? "fait retard" : "fait") : "") +
        '"></rect>';
    return s + "</svg>";
  }

  /* ================================================================== tableaux génériques */

  function chargerSchema() {
    if (etat.schema && !etat.schemaPerime) return Promise.resolve(etat.schema);
    return api("schema").then(function (r) {
      etat.schemaPerime = false;
      etat.adresses = r.adresses || [];
      etat.schema = {};
      r.onglets.forEach(function (o) {
        etat.schema[o.cle] = o;
      });
      return etat.schema;
    });
  }

  /** Colonnes dont le texte est mis en forme sur le site : elles ont une barre d'outils et un aperçu. */
  var TEXTES_RICHES = [
    "actualites.corps",
    "evenements.description",
    "clubs.description",
    "sections.corps",
    "pages.corps",
    "faq.reponse",
    "annees.faits",
    "formulaires.intro"
  ];
  /** Blocs que le site remplit tout seul, à poser sur une ligne à eux : [code, nom]. */
  var BLOCS_SITE = [
    ["video", "La vidéo de présentation"],
    ["chiffres", "Les grands chiffres"],
    ["adherer", "L’encadré « Adhère à la MDL »"],
    ["adherer-bouton", "Le bouton d’adhésion HelloAsso"],
    ["frise", "Les grandes dates"],
    ["equipe", "Les élus de l’année"],
    ["bureaux", "Tous les bureaux depuis 2013"],
    ["principes", "Les quatre principes de la MDL"],
    ["mdl-cvl", "La comparaison MDL et CVL"],
    ["organigramme", "L’organigramme"],
    ["fonctionnement", "Le fonctionnement en six cartes"],
    ["annee-mdl", "L’année mois par mois"],
    ["statuts", "Le téléchargement des statuts"],
    ["documents", "La liste des documents"],
    ["budget-camemberts", "Le budget en graphiques"],
    ["budget-tableau", "Le tableau du budget"],
    ["rapport-chiffres", "Les chiffres du rapport annuel"],
    ["rapport-bilan", "Le bilan du rapport annuel"],
    ["annees", "Les années de la MDL"],
    ["portes-archives", "L’entrée des archives"],
    ["archives-evenements", "Les événements passés"],
    ["archives-journaux", "Les journaux"],
    ["newsletters", "Les newsletters envoyées"],
    ["presse", "Les articles de presse"],
    ["logos", "Les logos à télécharger"],
    ["plan", "Le plan du lycée"],
    ["pleine-page", "Page en pleine largeur (réglage)"],
    ["aside:newsletter", "L’aperçu de la newsletter, à droite"],
    ["aside:frise", "Les grandes dates, à droite"],
    ["directeur-publication", "La direction de la publication"]
  ];
  function nomBloc(code) {
    var x = BLOCS_SITE.filter(function (b) {
      return b[0] === code;
    })[0];
    if (x) return x[1];
    if (/^form:/.test(code)) return "Formulaire « " + nomChoix("questions", "formulaire", code.slice(5)) + " »";
    if (/^cartes:/.test(code)) return "Les pages de cette rubrique, en cartes";
    if (/^agenda:/.test(code)) return "Les prochaines dates de ce sujet";
    return "";
  }
  /** Nom affiché d'une valeur de menu déroulant (« bal-de-noel » → « Bal de Noël »). */
  function nomChoix(onglet, colonne, valeur) {
    var def = etat.schema && etat.schema[onglet];
    var c =
      def &&
      def.cols.filter(function (x) {
        return x.cle === colonne;
      })[0];
    var p = ((c && c.choix) || []).filter(function (x) {
      return Array.isArray(x) && String(x[0]) === String(valeur);
    })[0];
    return p ? p[1] : String(valeur == null ? "" : valeur);
  }

  /** Adresse affichable d'une image (lien Drive ou fichier du site). */
  function adresseImage(url) {
    url = String(url || "").trim();
    var m = url.match(/(?:\/d\/|id=)([\w-]{20,})/);
    if (m && /google\.com/.test(url)) return "https://lh3.googleusercontent.com/d/" + m[1] + "=w400";
    if (/^https:\/\//.test(url)) return url;
    return url ? "/" + url.replace(/^\/+/, "") : "";
  }

  function barreTexte(id, blocs) {
    var b = function (action, texte, nom) {
      return '<button type="button" data-mise="' + action + '" aria-label="' + nom + '">' + texte + "</button>";
    };
    return (
      '<div class="outils-texte" data-pour="' +
      id +
      '">' +
      b("titre", "Sous-titre", "Mettre en sous-titre") +
      b("gras", "<strong>Gras</strong>", "Mettre en gras") +
      b("italique", "<em>Italique</em>", "Mettre en italique") +
      b("liste", "Liste", "Faire une liste") +
      b("lien", "Lien", "Ajouter un lien") +
      (blocs
        ? '<select data-bloc aria-label="Insérer un bloc"><option value="">Insérer un bloc…</option>' +
          '<optgroup label="Formulaires">' +
          ((etat.schema.questions && etat.schema.questions.cols[0].choix) || [])
            .map(function (x) {
              return '<option value="form:' + esc(x[0]) + '">' + esc(x[1]) + "</option>";
            })
            .join("") +
          '</optgroup><optgroup label="Blocs du site">' +
          BLOCS_SITE.map(function (x) {
            return '<option value="' + x[0] + '">' + esc(x[1]) + "</option>";
          }).join("") +
          "</optgroup></select>"
        : "") +
      '<button type="button" class="outils-texte__voir" data-mise="voir" aria-pressed="false">Aperçu</button></div>' +
      '<div class="outils-lien" hidden><div class="champ"><label>Texte affiché<input type="text" data-lien-texte></label></div>' +
      '<div class="champ"><label>Une page du site<select data-lien-page>' +
      optionsPages() +
      '</select></label></div><div class="champ"><label>ou une adresse<input type="text" inputmode="url" placeholder="https://…" data-lien-url></label></div>' +
      '<div class="actions"><button type="button" class="bouton" data-lien-ok>Insérer le lien</button><button type="button" class="lien" data-lien-non>Annuler</button></div></div>'
    );
  }
  function optionsPages() {
    return (
      '<option value="">Choisir…</option>' +
      (etat.adresses || [])
        .map(function (x) {
          return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + "</option>";
        })
        .join("")
    );
  }

  function champ(c, v) {
    var id = "c-" + c.cle;
    var lab =
      '<label for="' + id + '">' + esc(c.titre) + (c.requis ? ' <span class="requis">*</span>' : "") + "</label>";
    var aide = c.aide ? '<small id="' + id + '-aide">' + esc(c.aide) + "</small>" : "";
    var val = v == null ? "" : String(v);
    var attr =
      ' id="' +
      id +
      '" name="' +
      esc(c.cle) +
      '"' +
      (c.requis ? " required" : "") +
      (aide ? ' aria-describedby="' + id + '-aide"' : "");
    var entree;
    if (c.type === "case" || c.cle === "publie") {
      return (
        '<div class="champ champ--case"><label><input type="checkbox"' +
        attr +
        (vrai(val) ? " checked" : "") +
        "> " +
        esc(c.titre) +
        "</label>" +
        aide +
        "</div>"
      );
    }
    if (/^(paires|liste)/.test(c.type))
      return '<div class="champ">' + lab + aide + champLignes(c, val, attr) + "</div>";
    if (c.type === "long" || c.grand)
      entree =
        (c.riche ? barreTexte(id, c.blocs) : "") +
        "<textarea" +
        attr +
        ' rows="' +
        (c.riche && c.grand ? 14 : 5) +
        '">' +
        esc(val) +
        "</textarea>" +
        (c.riche ? '<div class="apercu-texte" hidden></div>' : "");
    else if (c.choix && (c.choix.length || c.plage)) {
      // Un choix est soit un texte, soit [valeur enregistrée, texte affiché].
      var paires = c.choix.map(function (x) {
        return Array.isArray(x) ? x : [x, x];
      });
      var connu = paires.some(function (x) {
        return String(x[0]) === val || String(x[1]) === val;
      });
      var options = paires
        .map(function (x) {
          var choisi = !c.plusieurs && (String(x[0]) === val || String(x[1]) === val);
          return '<option value="' + esc(x[0]) + '"' + (choisi ? " selected" : "") + ">" + esc(x[1]) + "</option>";
        })
        .join("");
      if (c.plusieurs)
        entree =
          '<div class="etiquettes" data-etiquettes><input type="hidden"' +
          attr +
          ' value="' +
          esc(val) +
          '"><ul></ul><select aria-label="Ajouter : ' +
          esc(c.titre) +
          '"><option value="">Ajouter…</option>' +
          options +
          "</select></div>";
      else
        entree =
          "<select" +
          attr +
          (c.autre ? " data-autre" : "") +
          '><option value=""></option>' +
          options +
          (val && !connu ? '<option value="' + esc(val) + '" selected>' + esc(val) + "</option>" : "") +
          (c.autre ? '<option value="__autre">Autre (à écrire)…</option>' : "") +
          "</select>";
    } else if (c.type === "photo" || c.type === "image" || c.televerser) {
      var src = adresseImage(val);
      entree =
        '<div class="champ-photo" data-photo><img alt="" ' +
        (src ? 'src="' + esc(src) + '"' : "hidden") +
        '><div><input type="file" accept="image/jpeg,image/png,image/webp" class="televerser" aria-label="Choisir une image pour « ' +
        esc(c.titre) +
        ' »" data-action="' +
        (c.televerser || "photo") +
        '" data-pour="' +
        id +
        '"><button type="button" class="lien" data-retirer-photo' +
        (val ? "" : " hidden") +
        '>Retirer l’image</button><details class="replie"><summary>ou coller un lien</summary><input type="text" inputmode="url"' +
        attr +
        ' value="' +
        esc(val) +
        '"><small>Un lien Google Drive partagé avec « Tous les utilisateurs disposant du lien » convient.</small></details></div></div>';
    } else {
      var type =
        {
          date: "date",
          heure: "time",
          dateheure: "datetime-local",
          nombre: "number",
          euros: "number",
          email: "email"
        }[c.type] || "text";
      if (type === "date") val = val.slice(0, 10);
      if (type === "datetime-local") val = val.length === 10 ? val + "T00:00" : val.slice(0, 16);
      entree =
        '<input type="' +
        type +
        '"' +
        attr +
        ' value="' +
        esc(val) +
        '"' +
        (type === "number" ? ' step="any"' : "") +
        (c.type === "lien"
          ? ' inputmode="url" placeholder="' + (c.interne ? "/clubs ou https://…" : "https://…") + '"'
          : "") +
        ">";
      if (c.interne)
        entree +=
          '<select class="choix-page" data-page-pour="' +
          id +
          '" aria-label="Choisir une page du site pour « ' +
          esc(c.titre) +
          ' »">' +
          optionsPages().replace("Choisir…", "Choisir une page du site…") +
          "</select>";
    }
    return '<div class="champ">' + lab + entree + aide + "</div>";
  }

  /** Liste de phrases, ou de couples « premier | second », une par ligne : un petit tableau à remplir. */
  function champLignes(c, val, attr) {
    var titres = c.type.indexOf(":") > 0 ? c.type.slice(c.type.indexOf(":") + 1).split("|") : ["Texte"];
    return (
      '<div class="lignes-edit" data-lignes="' +
      esc(titres.join("|")) +
      '"><textarea hidden' +
      attr +
      ">" +
      esc(val) +
      '</textarea><ol></ol><button type="button" class="bouton bouton--clair" data-plus>+ Ajouter une ligne</button></div>'
    );
  }
  function brancherLignes(boite) {
    var source = $("textarea", boite);
    var titres = boite.getAttribute("data-lignes").split("|");
    var ol = $("ol", boite);
    var garder = function () {
      source.value = $$("li", ol)
        .map(function (li) {
          var v = $$("input", li).map(function (x) {
            return x.value.replace(/\|/g, "/").trim();
          });
          return v.join("").length ? v.join(" | ") : "";
        })
        .filter(Boolean)
        .join("\n");
      source.dispatchEvent(new window.Event("input", { bubbles: true }));
    };
    var ajouter = function (texte) {
      var i = titres.length > 1 ? texte.indexOf("|") : -1;
      var v = titres.length > 1 ? (i < 0 ? ["", texte] : [texte.slice(0, i), texte.slice(i + 1)]) : [texte];
      var li = document.createElement("li");
      li.className = titres.length > 1 ? "deux" : "";
      li.innerHTML =
        v
          .map(function (x, k) {
            return '<input type="text" aria-label="' + esc(titres[k]) + '" value="' + esc(x.trim()) + '">';
          })
          .join("") +
        '<span class="lignes-edit__outils"><button type="button" data-haut aria-label="Monter">↑</button><button type="button" data-bas aria-label="Descendre">↓</button><button type="button" data-moins aria-label="Retirer cette ligne">×</button></span>';
      ol.appendChild(li);
      return li;
    };
    source.value.split("\n").forEach(function (l) {
      if (l.trim()) ajouter(l);
    });
    ol.addEventListener("input", garder);
    ol.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      var li = b && b.closest("li");
      if (!li) return;
      if (b.hasAttribute("data-moins")) li.remove();
      else deplacer(li, b.hasAttribute("data-haut") ? -1 : 1);
      if (document.contains(b)) b.focus();
      garder();
    });
    $("[data-plus]", boite).addEventListener("click", function () {
      $("input", ajouter("")).focus();
    });
  }
  /** Monte (-1) ou descend (1) un élément parmi ses frères de même type. */
  function deplacer(n, sens) {
    var voisin = sens < 0 ? n.previousElementSibling : n.nextElementSibling;
    if (voisin) n.parentNode.insertBefore(n, sens < 0 ? voisin : voisin.nextElementSibling);
  }

  /** Même mise en forme que le site (function md de app.js : un test vérifie que les deux restent identiques). */
  function apercuTexte(texte) {
    var enLigne = function (t) {
      return esc(t)
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<span class="faux-lien">$1</span>')
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    };
    var lignes = String(texte || "")
      .replace(/\r/g, "")
      .split("\n");
    var html = [];
    var i = 0;
    var prendre = function (re) {
      var res = [];
      while (i < lignes.length && re.test(lignes[i])) res.push(lignes[i++]);
      return res;
    };
    while (i < lignes.length) {
      var l = lignes[i];
      var m;
      if (!l.trim()) i++;
      else if ((m = l.trim().match(/^\[([a-z0-9-]+(?::[a-z0-9:-]+)?)\]$/))) {
        var nom = nomBloc(m[1]);
        html.push(
          '<p class="bloc-site' +
            (nom ? "" : " bloc-site--inconnu") +
            '">' +
            esc(nom || "Bloc inconnu : [" + m[1] + "]. Il ne s’affichera pas.") +
            "</p>"
        );
        i++;
      } else if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
        var n = Math.min(4, Math.max(2, m[1].length));
        html.push("<h" + n + ">" + enLigne(m[2]) + "</h" + n + ">");
        i++;
      } else if (/^\s*\|/.test(l)) {
        var rangs = prendre(/^\s*\|/).filter(function (r) {
          return !/^\s*\|[\s:|-]+\|?\s*$/.test(r);
        });
        html.push(
          '<div class="defile"><table class="table">' +
            rangs
              .map(function (r, k) {
                return (
                  "<tr>" +
                  r
                    .trim()
                    .replace(/^\||\|$/g, "")
                    .split("|")
                    .map(function (x) {
                      return (k ? "<td>" : "<th>") + enLigne(x.trim()) + (k ? "</td>" : "</th>");
                    })
                    .join("") +
                  "</tr>"
                );
              })
              .join("") +
            "</table></div>"
        );
      } else if (/^>/.test(l))
        html.push(
          "<blockquote>" +
            apercuTexte(
              prendre(/^>/)
                .map(function (x) {
                  return x.replace(/^>\s?/, "");
                })
                .join("\n")
            ) +
            "</blockquote>"
        );
      else if (/^\s*[-*]\s+/.test(l) || /^\s*\d+[.)]\s+/.test(l)) {
        var num = !/^\s*[-*]\s+/.test(l);
        var puce = num ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/;
        html.push(
          (num ? "<ol>" : "<ul>") +
            prendre(puce)
              .map(function (x) {
                return "<li>" + enLigne(x.replace(puce, "")) + "</li>";
              })
              .join("") +
            (num ? "</ol>" : "</ul>")
        );
      } else {
        var p = [];
        while (
          i < lignes.length &&
          lignes[i].trim() &&
          !/^(#|\||>|\s*[-*]\s|\s*\d+[.)]\s|\[[a-z0-9-]+(:[a-z0-9:-]+)?\]$)/.test(lignes[i].trim())
        )
          p.push(lignes[i++]);
        if (p.length) html.push("<p>" + enLigne(p.join(" ")) + "</p>");
        else i++;
      }
    }
    return html.join("");
  }

  function brancherTexte(barre) {
    var zone = document.getElementById(barre.getAttribute("data-pour"));
    var panneau = barre.nextElementSibling;
    var vueTexte = zone.nextElementSibling;
    var change = function () {
      zone.dispatchEvent(new window.Event("input", { bubbles: true }));
    };
    /** Remplace la sélection ; `dedans` : ce qui reste sélectionné, pour continuer à écrire. */
    var remplacer = function (debut, fin, texte, selDebut, selFin) {
      zone.focus();
      zone.setSelectionRange(debut, fin);
      // execCommand garde le Ctrl+Z du navigateur ; sinon, on remplace directement.
      var fait = false;
      try {
        fait = document.execCommand("insertText", false, texte);
      } catch (e) {
        fait = false;
      }
      if (!fait) zone.setRangeText(texte, debut, fin, "end");
      zone.setSelectionRange(selDebut, selFin);
      change();
    };
    var entourer = function (signe, exemple) {
      var a = zone.selectionStart;
      var b = zone.selectionEnd;
      var t = zone.value.slice(a, b);
      var net = t.trim();
      if (net) a += t.indexOf(net);
      var x = net || exemple;
      remplacer(a, a + net.length, signe + x + signe, a + signe.length, a + signe.length + x.length);
    };
    /** Met un signe devant chaque ligne choisie, ou l'enlève s'il y est déjà. */
    var devant = function (signe, exemple) {
      var a = zone.value.lastIndexOf("\n", zone.selectionStart - 1) + 1;
      var b = zone.value.indexOf("\n", zone.selectionEnd);
      if (b < 0) b = zone.value.length;
      var t = zone.value.slice(a, b);
      var tous = t.split("\n").every(function (l) {
        return !l.trim() || l.indexOf(signe) === 0;
      });
      var x = !t.trim()
        ? signe + exemple
        : t
            .split("\n")
            .map(function (l) {
              if (!l.trim()) return l;
              return tous ? l.slice(signe.length) : signe + l.replace(/^(#{1,4}|-)\s+/, "");
            })
            .join("\n");
      remplacer(a, b, x, t.trim() ? a : a + signe.length, a + x.length);
    };
    var fermerLien = function () {
      panneau.hidden = true;
      zone.focus();
    };
    barre.addEventListener("click", function (e) {
      var b = e.target.closest("[data-mise]");
      if (!b) return;
      var quoi = b.getAttribute("data-mise");
      if (quoi === "voir") {
        var voir = vueTexte.hidden;
        vueTexte.innerHTML = voir ? apercuTexte(zone.value) || "<p>Rien à montrer.</p>" : "";
        vueTexte.hidden = !voir;
        zone.hidden = voir;
        panneau.hidden = true;
        b.setAttribute("aria-pressed", String(voir));
        b.textContent = voir ? "Reprendre l’écriture" : "Aperçu";
        $$("button:not(.outils-texte__voir), select", barre).forEach(function (x) {
          x.disabled = voir;
        });
        return;
      }
      if (quoi === "gras") entourer("**", "texte en gras");
      if (quoi === "italique") entourer("*", "texte en italique");
      if (quoi === "titre") devant("## ", "Sous-titre");
      if (quoi === "liste") devant("- ", "Premier point");
      if (quoi === "lien") {
        $("[data-lien-texte]", panneau).value = zone.value.slice(zone.selectionStart, zone.selectionEnd);
        panneau.hidden = !panneau.hidden;
        if (!panneau.hidden) $("[data-lien-texte]", panneau).focus();
      }
    });
    var bloc = $("[data-bloc]", barre);
    if (bloc)
      bloc.addEventListener("change", function () {
        if (!bloc.value) return;
        var a = zone.selectionEnd;
        var t = "\n\n[" + bloc.value + "]\n\n";
        remplacer(a, a, t, a + t.length, a + t.length);
        bloc.value = "";
      });
    $("[data-lien-non]", panneau).addEventListener("click", fermerLien);
    $("[data-lien-ok]", panneau).addEventListener("click", function () {
      var page = $("[data-lien-page]", panneau);
      var url = $("[data-lien-url]", panneau).value.trim() || page.value;
      if (/^www\./i.test(url)) url = "https://" + url;
      if (!/^(https:\/\/|\/|mailto:)/.test(url))
        return message("Choisis une page, ou colle une adresse qui commence par https://", "erreur");
      var texte =
        $("[data-lien-texte]", panneau).value.trim() ||
        (page.value ? page.options[page.selectedIndex].text.replace(/^.* : /, "") : "ce lien");
      var a = zone.selectionStart;
      var x = "[" + texte.replace(/[[\]]/g, "") + "](" + url.replace(/[\s()]/g, encodeURIComponent) + ")";
      panneau.hidden = true;
      remplacer(a, zone.selectionEnd, x, a + x.length, a + x.length);
      $("[data-lien-url]", panneau).value = page.value = "";
    });
    panneau.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" || e.target.tagName === "BUTTON") return;
      e.preventDefault(); // Entrée insère le lien, sans enregistrer toute la page
      $("[data-lien-ok]", panneau).click();
    });
  }

  function brancherEtiquettes(boite) {
    var cache = $("input", boite);
    var choix = $("select", boite);
    var ul = $("ul", boite);
    var valeurs = function () {
      return cache.value
        .split(/[;,]/)
        .map(function (x) {
          return x.trim();
        })
        .filter(Boolean);
    };
    var poser = function (l, muet) {
      cache.value = l.join(", ");
      ul.innerHTML = l
        .map(function (x) {
          var o = Array.prototype.filter.call(choix.options, function (y) {
            return y.value === x;
          })[0];
          var nom = o ? o.text : x + " (n’existe plus)";
          return (
            "<li>" +
            esc(nom) +
            ' <button type="button" data-oter="' +
            esc(x) +
            '" aria-label="Retirer ' +
            esc(nom) +
            '">×</button></li>'
          );
        })
        .join("");
      if (!muet) cache.dispatchEvent(new window.Event("input", { bubbles: true }));
    };
    choix.addEventListener("change", function () {
      if (choix.value && valeurs().indexOf(choix.value) < 0) poser(valeurs().concat(choix.value));
      choix.value = "";
    });
    ul.addEventListener("click", function (e) {
      var x = e.target.getAttribute("data-oter");
      if (!x) return;
      poser(
        valeurs().filter(function (y) {
          return y !== x;
        })
      );
      choix.focus();
    });
    poser(valeurs(), true);
  }

  /** Branche tous les champs spéciaux d'un formulaire. */
  function brancherChamps(racine) {
    brancherPhotos(racine);
    $$(".outils-texte", racine).forEach(brancherTexte);
    $$("[data-etiquettes]", racine).forEach(brancherEtiquettes);
    $$("[data-lignes]", racine).forEach(brancherLignes);
    $$("[data-page-pour]", racine).forEach(function (s) {
      s.addEventListener("change", function () {
        if (!s.value) return;
        var e = document.getElementById(s.getAttribute("data-page-pour"));
        e.value = s.value;
        e.dispatchEvent(new window.Event("input", { bubbles: true }));
        s.value = "";
      });
    });
    $$("select[data-autre]", racine).forEach(function (s) {
      s.addEventListener("change", function () {
        if (s.value !== "__autre") return;
        var e = document.createElement("input");
        e.type = "text";
        ["id", "name", "required", "aria-describedby"].forEach(function (a) {
          if (s.hasAttribute(a)) e.setAttribute(a, s.getAttribute(a));
        });
        e.placeholder = "Écris ici";
        s.replaceWith(e);
        e.focus();
      });
    });
    $$("[data-photo]", racine).forEach(function (b) {
      var img = $("img", b);
      var url = $("input[type=text]", b);
      var retirer = $("[data-retirer-photo]", b);
      var montrer = function () {
        var src = adresseImage(url.value);
        img.hidden = !src;
        if (src) img.src = src;
        retirer.hidden = !url.value;
      };
      url.addEventListener("input", montrer);
      // Une image qui ne s'affiche pas ici ne s'affichera pas sur le site : on le dit tout de suite.
      img.addEventListener("error", function () {
        if (!img.hidden && url.value) b.classList.add("champ-photo--perdue");
      });
      img.addEventListener("load", function () {
        b.classList.remove("champ-photo--perdue");
      });
      retirer.addEventListener("click", function () {
        url.value = "";
        $("input[type=file]", b).value = "";
        b.classList.remove("champ-photo--perdue");
        url.dispatchEvent(new window.Event("input", { bubbles: true }));
      });
    });
  }

  function lireFormulaire(form, def) {
    var o = {};
    def.cols.forEach(function (c) {
      var e = form.elements[c.cle];
      if (!e) return;
      o[c.cle] = e.type === "checkbox" ? e.checked : e.value;
    });
    return o;
  }

  function brancherPhotos(racine) {
    $$(".televerser", racine).forEach(function (f) {
      f.addEventListener("change", function () {
        var fichier = f.files[0];
        if (!fichier) return;
        var pourLeSite = f.getAttribute("data-action") === "photo";
        if (
          pourLeSite &&
          !window.confirm(
            "Reconnaît-on quelqu’un sur cette image ?\n\nSi oui, il faut son accord écrit, et celui d’un parent s’il a moins de 18 ans.\n\nOK : personne n’est reconnaissable, ou les accords sont réunis."
          )
        ) {
          f.value = "";
          return;
        }
        message("Envoi de la photo…");
        preparerPhoto(fichier)
          .then(function (p) {
            return api(f.getAttribute("data-action"), { type: p.type, nom: fichier.name, donnees: p.donnees });
          })
          .then(function (r) {
            var cible = document.getElementById(f.getAttribute("data-pour"));
            if (!cible) return;
            cible.value = r.url;
            cible.dispatchEvent(new window.Event("input", { bubbles: true }));
            message("Photo envoyée. N’oublie pas d’enregistrer.", "ok");
          })
          .catch(echec);
      });
    });
  }

  /**
   * Photo redessinée avant l'envoi : 1 600 pixels au plus (une photo de téléphone passe de 6 Mo à environ 400 Ko), et
   * sans les informations cachées par le téléphone (lieu, date, appareil). Un petit PNG (logo, affiche) reste tel quel.
   */
  function preparerPhoto(fichier) {
    if (fichier.size > 40 * 1024 * 1024) return Promise.reject(new Error("Photo trop lourde (40 Mo au plus)."));
    if (fichier.type === "image/png" && fichier.size < 1.5 * 1024 * 1024)
      return lireLocal(fichier).then(function (d) {
        return { type: fichier.type, donnees: d };
      });
    return window.createImageBitmap(fichier, { imageOrientation: "from-image" }).then(
      function (img) {
        var r = Math.min(1, 1600 / Math.max(img.width, img.height));
        var toile = document.createElement("canvas");
        toile.width = Math.round(img.width * r);
        toile.height = Math.round(img.height * r);
        var ctx = toile.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, toile.width, toile.height);
        ctx.drawImage(img, 0, 0, toile.width, toile.height);
        return { type: "image/jpeg", donnees: toile.toDataURL("image/jpeg", 0.82) };
      },
      function () {
        throw new Error("Image illisible : enregistre-la en JPEG ou en PNG, puis réessaie.");
      }
    );
  }

  /** Adresse d'une ligne sur le site public, ou "" si elle n'a pas de page à elle. */
  function adressePublique(cle, o) {
    var s = o.slug || "";
    if (cle === "actualites") return s ? "/actualites/" + s : "/actualites";
    if (cle === "evenements") return s ? "/evenements/" + s : "/evenements";
    if (cle === "clubs") return s ? "/clubs/" + s : "/clubs";
    if (cle === "editions") return "/evenements/" + (o.evenement || "");
    if (cle === "sections") return "/clubs/" + (o.club || "") + (s ? "/" + s : "");
    if (cle === "publications") return "/archives/journaux";
    if (cle === "annees") return "/archives/annee-" + (o.annee || "");
    if (cle === "pages") {
      if (o.rubrique === "hors-menu") return "/" + s;
      return "/" + (o.rubrique || "") + (s === o.rubrique ? "" : "/" + s);
    }
    if (cle === "formulaires" || cle === "questions") return "";
    return (
      {
        agenda: "/actualites/agenda",
        equipe: "/la-mdl/equipe",
        faq: "/aide",
        documents: "/aide/documents",
        budget: "/la-mdl/budget",
        lettres: "/actualites/newsletter",
        contacts: "/aide/contacts",
        presse: "/presse",
        lieux: "/evenements/plan"
      }[cle] || "/"
    );
  }
  function lienSite(adresse, texte, classe) {
    return (
      '<a class="' +
      (classe || "lien") +
      '" href="' +
      esc(etat.site + adresse) +
      '" target="_blank" rel="noopener">' +
      esc(texte) +
      "</a>"
    );
  }

  /** Ouvre le vrai site avec le changement posé dessus, dans ce navigateur seulement. Rien n'est enregistré. */
  function ouvrirApercu(onglet, principal, lignes, adresse) {
    try {
      localStorage.setItem(
        "mdl-apercu",
        JSON.stringify({ t: Date.now(), onglet: onglet, principal: principal, lignes: lignes })
      );
    } catch (e) {
      return message("L’aperçu ne marche pas en navigation privée.", "erreur");
    }
    var m = String(adresse || "/").match(/^([^#]*)(#.*)?$/);
    if (!window.open(m[1] + "?apercu" + (m[2] || ""), "mdl-apercu"))
      message("Autorise les fenêtres surgissantes pour voir l’aperçu.", "erreur");
  }

  /** Message avec un bouton (« Annuler », « Voir »). */
  function messageBouton(texte, bouton, fn) {
    $$("#messages .message--ok").forEach(function (m) {
      m.remove();
    });
    var p = message(texte, "ok", 12000);
    var b = document.createElement("button");
    b.className = "lien lien--clair";
    b.textContent = bouton;
    p.appendChild(document.createTextNode(" "));
    p.appendChild(b);
    b.addEventListener("click", function () {
      p.remove();
      fn();
    });
  }
  function restaurer(id, apres, ligne) {
    return api("restaurer", Object.assign({ id: id }, ligne ? { ligne: ligne._ligne, v: ligne._v } : {}))
      .then(function () {
        etat.schemaPerime = true;
        message("C’est remis comme avant.", "ok");
        if (apres) apres();
      })
      .catch(echec);
  }

  /** Formulaire d'une ligne (nouvelle si ligne vide). apres() est appelé une fois enregistré. */
  function formulaireLigne(def, ligne, apres, valeursInitiales) {
    var nouvelle = !ligne;
    var publiable = def.public && !def.reglages;
    var valide = peut(def.module, "valider");
    var cacher = def.cacher || [];
    var cols = def.cols.filter(function (c) {
      if (def.reglages && c.cle !== "valeur") return false;
      if (c.type === "auto" || cacher.indexOf(c.cle) >= 0) return false;
      if (!publiable) return true;
      // La position se règle dans la liste ; l'adresse d'une page est choisie à sa création.
      return !(estPosition(c) || (!nouvelle && c.cle === "slug"));
    });
    var preparer = function (c) {
      var x = Object.assign({}, c);
      if (def.reglages) {
        var t = ligne ? ligne.valeur : "";
        x.titre = ligne.libelle;
        x.type = String(t || "").length > 60 ? "long" : c.type;
      }
      if (def.cle === "_produits" && c.cle === "image") x.televerser = "merch-image-envoyer";
      if (TEXTES_RICHES.indexOf(def.cle + "." + c.cle) >= 0) {
        x.riche = true;
        x.blocs = ["pages", "sections", "evenements"].indexOf(def.cle) >= 0;
      }
      // Le site n'ouvre une nouvelle page que dans ces rubriques.
      if (nouvelle && def.cle === "pages" && c.cle === "rubrique")
        x.choix = c.choix.filter(function (y) {
          return ["la-mdl", "sengager", "archives", "aide"].indexOf(y[0]) >= 0;
        });
      return x;
    };
    var valeur = function (c) {
      if (ligne) return ligne[c.cle];
      if (valeursInitiales && valeursInitiales[c.cle] !== undefined) return valeursInitiales[c.cle];
      if (!publiable) return "";
      if (c.cle === "publie" || c.cle === "ouvert" || (def.cle === "lieux" && c.cle === "public")) return "oui";
      if (c.cle === "annee" && c.requis) return etat.annee;
      if (c.cle === "date" && c.type === "date") return aujourdhui();
      return "";
    };
    var dessiner = function (c) {
      return champ(preparer(c), valeur(c));
    };
    var fin = [];
    var rares = [];
    var debut = cols.filter(function (c) {
      if (!publiable) return true;
      if (c.cle === "publie") return !fin.push(c);
      if (c.avance) return !rares.push(c);
      return true;
    });
    var rarePlein = rares.some(function (c) {
      return ligne && c.type !== "nombre" && String(ligne[c.cle] || "") && ligne[c.cle] !== "non";
    });
    var html =
      "<h2>" +
      esc(nouvelle ? "Ajouter" : publiable ? nomLigne(def, ligne) : "Modifier") +
      " · " +
      esc(def.nom) +
      "</h2>" +
      (def.reglages && ligne ? '<p class="note">' + esc(ligne.aide || "") + "</p>" : "") +
      '<form class="pile formulaire">' +
      debut.map(dessiner).join("") +
      (rares.length
        ? '<details class="replie rares"' +
          (rarePlein ? " open" : "") +
          '><summary>Plus d’options</summary><div class="pile">' +
          rares.map(dessiner).join("") +
          "</div></details>"
        : "") +
      '<div class="pied-formulaire">' +
      fin.map(dessiner).join("") +
      '<div class="actions"><button class="bouton">Enregistrer</button>' +
      (publiable && def.cle !== "formulaires" && def.cle !== "questions"
        ? '<button type="button" class="bouton bouton--clair" data-apercu>Aperçu sur le site</button>'
        : "") +
      "</div></div>" +
      (nouvelle
        ? ""
        : '<div class="actions actions--discretes">' +
          (publiable && def.actions.indexOf("creer") >= 0 && def.cle !== "pages" && def.cle !== "formulaires"
            ? '<button type="button" class="lien" data-double>Dupliquer</button>'
            : "") +
          '<button type="button" class="lien" data-histo>Historique des modifications</button>' +
          (def.actions.indexOf("supprimer") >= 0 && !def.reglages
            ? '<button type="button" class="' +
              (publiable ? "lien lien--danger" : "bouton bouton--danger") +
              '" data-suppr>Supprimer</button>'
            : "") +
          "</div>") +
      '</form><div class="historique"></div>';
    var boite = ouvrirFenetre(html);
    if (
      cols.some(function (c) {
        return preparer(c).riche && c.grand;
      })
    )
      boite.classList.add("fenetre__boite--large");
    brancherChamps(boite);
    var form = $("form", boite);
    // Une colonne cachée garde sa valeur de départ (par exemple le club d'une partie de page).
    var caches = {};
    if (nouvelle) {
      cacher.forEach(function (k) {
        if (valeursInitiales && valeursInitiales[k]) caches[k] = valeursInitiales[k];
      });
      if (publiable && valeursInitiales && valeursInitiales.ordre) caches.ordre = valeursInitiales.ordre;
    }
    if (def.public && !valide && form.elements.publie) {
      var aide = document.createElement("small");
      aide.textContent = "Ta proposition sera mise en ligne après validation par le bureau.";
      form.elements.publie.closest(".champ").appendChild(aide);
    }
    // Nouvelle page : la fin de l'adresse suit le titre tant qu'on ne l'a pas écrite soi-même.
    if (nouvelle && def.cle === "pages") {
      var suivre = true;
      form.elements.slug.addEventListener("input", function () {
        suivre = !this.value;
      });
      form.elements.titre.addEventListener("input", function () {
        if (suivre) form.elements.slug.value = enAdresse(this.value);
      });
    }
    var enregistrer = function () {
      api("enregistrer", {
        onglet: def.cle,
        ligne: ligne ? ligne._ligne : "",
        v: ligne ? ligne._v : "",
        valeurs: Object.assign(caches, lireFormulaire(form, def))
      })
        .then(function (r) {
          fermerFenetre();
          if (def.public) etat.schemaPerime = true; // un nouveau club ou une nouvelle page entre dans les menus déroulants
          if (r.enAttente) message("Enregistré : en attente de validation.", "ok");
          else if (publiable && ligne && r.historique)
            messageBouton("Enregistré. Le site est à jour dans une minute ou deux.", "Annuler", function () {
              restaurer(r.historique, apres);
            });
          else message("Enregistré.", "ok");
          if (apres) apres(r);
        })
        .catch(echec);
    };
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var perdue = $(".champ-photo--perdue", form);
      if (
        perdue &&
        !window.confirm(
          "Une image ne s’affiche pas : elle ne s’affichera pas sur le site non plus. Enregistrer quand même ?"
        )
      )
        return;
      enregistrer();
    });
    // Un champ obligatoire oublié dans « Plus d'options » : la partie s'ouvre.
    form.addEventListener(
      "invalid",
      function (e) {
        var d = e.target.closest("details");
        if (d) d.open = true;
      },
      true
    );
    var voir = $("[data-apercu]", boite);
    if (voir)
      voir.addEventListener("click", function () {
        var v = lireFormulaire(form, def);
        Object.keys(v).forEach(function (k) {
          if (typeof v[k] === "boolean") v[k] = v[k] ? "oui" : "non";
        });
        if (form.elements.publie) v.publie = "oui";
        var o = Object.assign({}, ligne || caches, v);
        if (!o.slug) o.slug = ligne ? "" : enAdresse(o.titre || o.nom || "apercu") || "apercu";
        if (ligne && !ligne.slug) o.slug = enAdresse(ligne.titre || ligne.nom);
        ouvrirApercu(def.cle, def.principal, [{ avant: ligne || null, apres: o }], adressePublique(def.cle, o));
      });
    var double = $("[data-double]", boite);
    if (double)
      double.addEventListener("click", function () {
        var copie = Object.assign({}, ligne, { publie: "non" });
        delete copie.slug;
        delete copie.id;
        formulaireLigne(def, null, apres, copie);
        message("Copie prête : change ce qu’il faut, puis enregistre.", "ok");
      });
    var suppr = $("[data-suppr]", boite);
    if (suppr)
      suppr.addEventListener("click", function () {
        if (
          !window.confirm(
            publiable
              ? "Supprimer « " + nomLigne(def, ligne) + " » du site ? Tu pourras annuler."
              : "Supprimer cette ligne ? Elle restera dans l’historique."
          )
        )
          return;
        api("supprimer", { onglet: def.cle, ligne: ligne._ligne, v: ligne._v })
          .then(function (r) {
            fermerFenetre();
            if (def.public) etat.schemaPerime = true;
            if (publiable && r.historique)
              messageBouton("Supprimé.", "Annuler", function () {
                restaurer(r.historique, apres);
              });
            else message("Supprimé.", "ok");
            if (apres) apres();
          })
          .catch(echec);
      });
    var histo = $("[data-histo]", boite);
    if (histo)
      histo.addEventListener("click", function () {
        api("historique", { onglet: def.cle, ref: ligne[def.principal], ligne: ligne._ligne })
          .then(function (r) {
            $(".historique", boite).innerHTML = r.versions.length
              ? '<h3>Historique des modifications</h3><ul class="liste">' +
                r.versions
                  .map(function (x) {
                    var quoi = changements(def, x);
                    return (
                      "<li><span>" +
                      date(x.date) +
                      " · " +
                      esc(x.par) +
                      (quoi ? '<br><span class="petit">' + esc(quoi) + "</span>" : "") +
                      "</span>" +
                      (x.avant
                        ? ' <button class="lien" data-restaurer="' + x.id + '">Revenir à l’état d’avant</button>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : '<p class="note">Aucune modification faite depuis l’Espace élus.</p>';
            $(".historique", boite).scrollIntoView({ block: "nearest" });
            $$("[data-restaurer]", boite).forEach(function (b) {
              b.addEventListener("click", function () {
                restaurer(
                  b.getAttribute("data-restaurer"),
                  function () {
                    fermerFenetre();
                    if (apres) apres();
                  },
                  ligne
                );
              });
            });
          })
          .catch(echec);
      });
  }

  /** « Titre, Texte de la page » : ce qui a changé dans une version de l'historique. */
  function changements(def, x) {
    if (!x.avant) return "Création";
    if (!x.apres) return "Suppression";
    try {
      var a = JSON.parse(x.avant);
      var b = JSON.parse(x.apres);
      return def.cols
        .filter(function (c) {
          return b[c.cle] !== undefined && String(a[c.cle] == null ? "" : a[c.cle]) !== String(b[c.cle]);
        })
        .map(function (c) {
          return c.titre;
        })
        .join(", ");
    } catch (e) {
      return "";
    }
  }
  function aujourdhui() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function enAdresse(t) {
    return String(t || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/œ/g, "oe")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-/, "")
      .slice(0, 60)
      .replace(/-+$/, "");
  }
  function estPosition(c) {
    return c.cle === "ordre" && c.type === "nombre";
  }

  /** Listes rangées par… : [colonne, du plus récent au plus ancien]. */
  var RANGEMENTS = {
    pages: ["rubrique"],
    faq: ["theme"],
    equipe: ["annee", 1],
    budget: ["annee", 1],
    bas_de_page: ["colonne"],
    documents: ["categorie"],
    editions: ["evenement"],
    publications: ["club"],
    evenements: ["famille"],
    lieux: ["niveau"],
    presse: ["type"]
  };

  function nomLigne(def, o) {
    var v = function (k) {
      return String(o[k] == null ? "" : o[k]).trim();
    };
    var t =
      def.cle === "editions"
        ? nomChoix("editions", "evenement", v("evenement")) + " " + v("annee")
        : def.cle === "formulaires"
          ? v("nom") || v("slug")
          : def.cle === "chiffres"
            ? (v("valeur") + " " + v("libelle")).trim()
            : def.cle === "budget"
              ? v("poste") + " " + v("annee")
              : v(def.principal);
    return t || v("titre") || v("nom") || "(sans titre)";
  }

  function resume(def, o) {
    var groupe = def.public && (RANGEMENTS[def.cle] || [])[0];
    var cols = def.cols
      .filter(function (c) {
        if (def.public && (estPosition(c) || c.cle === "publie" || c.cle === "slug" || c.cle === groupe)) return false;
        if (def.cle === "editions" && c.cle === "annee") return false;
        if (def.cle === "chiffres" && c.cle === "libelle") return false;
        return !c.avance && c.type !== "long" && c.cle !== def.principal && c.type !== "photo" && c.type !== "image";
      })
      .slice(0, 3);
    return cols
      .map(function (c) {
        var v = o[c.cle];
        if (v === "" || v == null) return "";
        if (c.type === "case" || c.cle === "publie") v = vrai(v) ? "✓ " + c.titre.replace(/ \?$/, "") : "";
        else if (c.type === "euros") v = euros(v);
        else if (c.type === "date" || c.type === "dateheure") v = date(v);
        else if (c.choix) v = nomChoix(def.cle, c.cle, v);
        else if (c.type === "lien" && /^https/.test(v))
          v = String(v)
            .replace(/^https:\/\/(www\.)?/, "")
            .split("/")[0];
        return v ? "<span>" + esc(v) + "</span>" : "";
      })
      .join("");
  }

  /**
   * Tableau générique d'un onglet : recherche, groupes, ajout, modification, export, ordre.
   * options : { filtre(o), apres(), initiales, cacher, sansAide, ouvrir (numéro de ligne à ouvrir), clic(o) }
   */
  function tableau(cle, cible, options) {
    options = options || {};
    return chargerSchema().then(function (schema) {
      var def = schema[cle];
      if (def && options.cacher) def = Object.assign({}, def, { cacher: options.cacher });
      if (!def) {
        cible.innerHTML = '<p class="note">Cet onglet ne fait pas partie de ton accès.</p>';
        return;
      }
      return api("lister", { onglet: cle }).then(function (r) {
        var lignes = options.filtre ? r.lignes.filter(options.filtre) : r.lignes;
        var ordre = def.public && def.cols.filter(estPosition)[0];
        if (ordre)
          lignes = lignes
            .map(function (o, i) {
              return [Number(o.ordre) || 0, i, o];
            })
            .sort(function (a, b) {
              return a[0] - b[0] || a[1] - b[1];
            })
            .map(function (x) {
              return x[2];
            });
        var peutCreer = def.actions.indexOf("creer") >= 0 && !def.reglages;
        var peutModifier = def.actions.indexOf("modifier") >= 0;
        var peutRanger = !!ordre && peutModifier && peut(def.module, "valider") && lignes.length > 1;
        if (cle === "clubs" && etat.moi.perimetre && etat.moi.perimetre.length) peutRanger = false;
        var rang = def.public ? RANGEMENTS[cle] : null;
        // Les groupes gardent l'ordre des lignes ; les années vont de la plus récente à la plus ancienne.
        var groupes = [];
        lignes.forEach(function (o) {
          var k = rang ? String(o[rang[0]] || "") : "";
          var g = groupes.filter(function (x) {
            return x[0] === k;
          })[0];
          if (g) g[1].push(o);
          else groupes.push([k, [o]]);
        });
        if (rang && rang[1])
          groupes.sort(function (a, b) {
            return b[0].localeCompare(a[0]);
          });
        else if (
          rang &&
          def.cols.filter(function (c) {
            return c.cle === rang[0] && c.choix;
          }).length
        ) {
          var suite = def.cols
            .filter(function (c) {
              return c.cle === rang[0];
            })[0]
            .choix.map(function (x) {
              return Array.isArray(x) ? x[0] : x;
            });
          var place = function (g) {
            var i = suite.indexOf(g[0]);
            return i < 0 ? 999 : i;
          };
          groupes.sort(function (a, b) {
            return place(a) - place(b);
          });
        }
        var ligneHtml = function (o) {
          var nom = nomLigne(def, o);
          var enAttente =
            def.public &&
            def.cols.some(function (c) {
              return c.cle === "publie";
            }) &&
            !vrai(o.publie);
          // Un club ou un pôle ne modifie que ce qu'il a écrit.
          var fige = !peutModifier || o._mien === false;
          return (
            '<li class="ligne' +
            (enAttente ? " ligne--attente" : "") +
            '" data-ligne="' +
            o._ligne +
            '"><button class="ligne__bouton"' +
            (fige ? " disabled" : "") +
            "><strong>" +
            esc(nom) +
            "</strong>" +
            resume(def, o) +
            (enAttente ? '<em class="pastille">hors ligne</em>' : "") +
            "</button>" +
            (peutRanger
              ? '<span class="ligne__ordre"><button type="button" data-haut aria-label="Monter ' +
                esc(nom) +
                '">↑</button><button type="button" data-bas aria-label="Descendre ' +
                esc(nom) +
                '">↓</button></span>'
              : "") +
            "</li>"
          );
        };
        var replies = groupes.length > 1 && lignes.length > 30;
        var estOuvert = function (g, i) {
          if (!replies) return true;
          if (
            options.montrer &&
            g[1].some(function (o) {
              return o._ligne === options.montrer;
            })
          )
            return true;
          return options.ouverts ? options.ouverts.indexOf(g[0]) >= 0 : !i;
        };
        cible.innerHTML =
          '<div class="tableau">' +
          (def.aide && !options.sansAide ? '<p class="note">' + esc(def.aide) + "</p>" : "") +
          '<div class="tableau__barre">' +
          (!def.public || lignes.length > 7
            ? '<input type="search" placeholder="Rechercher" aria-label="Rechercher dans ' + esc(def.nom) + '">'
            : "") +
          (peutCreer ? '<button class="bouton" data-ajouter>+ Ajouter</button>' : "") +
          (peutRanger ? '<button class="bouton bouton--clair" data-ranger>Changer l’ordre</button>' : "") +
          (def.actions.indexOf("exporter") >= 0
            ? '<button class="bouton bouton--clair" data-exporter>Exporter</button>'
            : "") +
          "</div>" +
          (lignes.length
            ? groupes
                .map(function (g, i) {
                  var liste = '<ul class="lignes">' + g[1].map(ligneHtml).join("") + "</ul>";
                  if (groupes.length < 2) return liste;
                  return (
                    '<details class="groupe" data-groupe="' +
                    esc(g[0]) +
                    '"' +
                    (estOuvert(g, i) ? " open" : "") +
                    "><summary>" +
                    esc(nomChoix(cle, rang[0], g[0]) || "À ranger") +
                    ' <span class="petit">' +
                    g[1].length +
                    "</span></summary>" +
                    liste +
                    "</details>"
                  );
                })
                .join("")
            : '<ul class="lignes"><li class="vide">Rien pour l’instant.</li></ul>') +
          "</div>";
        // Après un enregistrement, la liste revient comme elle était, avec la ligne changée sous les yeux.
        var recharger = function (x) {
          var ouverts = $$(".groupe", cible)
            .filter(function (g) {
              return g.open;
            })
            .map(function (g) {
              return g.getAttribute("data-groupe");
            });
          tableau(
            cle,
            cible,
            Object.assign({}, options, { ouvrir: 0, ouverts: ouverts, montrer: (x && x.ligne) || 0 })
          ).catch(echec);
          if (options.apres) options.apres();
        };
        var parNumero = function (n) {
          return r.lignes.filter(function (x) {
            return x._ligne === n;
          })[0];
        };
        var ouvrir = function (o) {
          if (options.clic) options.clic(o);
          else formulaireLigne(def, o, recharger);
        };
        $$(".ligne__bouton", cible).forEach(function (b) {
          b.addEventListener("click", function () {
            ouvrir(parNumero(Number(b.parentNode.getAttribute("data-ligne"))));
          });
        });
        var ajouter = $("[data-ajouter]", cible);
        if (ajouter)
          ajouter.addEventListener("click", function () {
            // La nouvelle ligne va à la fin de la liste (avant, sans position, elle passait en premier).
            var dernier = lignes.reduce(function (m, o) {
              return Math.max(m, Number(o.ordre) || 0);
            }, 0);
            formulaireLigne(
              def,
              null,
              recharger,
              Object.assign({}, options.initiales, ordre ? { ordre: dernier + 10 } : {})
            );
          });
        var exp = $("[data-exporter]", cible);
        if (exp)
          exp.addEventListener("click", function () {
            exporter(cle);
          });
        var cherche = $("input[type=search]", cible);
        if (cherche)
          cherche.addEventListener("input", function () {
            var q = this.value.toLowerCase();
            $$(".ligne", cible).forEach(function (li) {
              li.hidden = q && li.textContent.toLowerCase().indexOf(q) < 0;
            });
            $$(".groupe", cible).forEach(function (g, i) {
              g.hidden = !$(".ligne:not([hidden])", g);
              g.open = q ? true : !(replies && i);
            });
          });
        if (peutRanger) brancherOrdre(cible, cle, recharger);
        var montree = options.montrer && $('[data-ligne="' + options.montrer + '"]', cible);
        if (montree) {
          montree.classList.add("ligne--changee");
          montree.scrollIntoView({ block: "nearest" });
        }
        if (options.ouvrir && parNumero(options.ouvrir) && peutModifier) ouvrir(parNumero(options.ouvrir));
      });
    });
  }

  /** « Changer l'ordre » : flèches (téléphone, clavier) ou glisser (souris), puis un seul enregistrement. */
  function brancherOrdre(cible, cle, recharger) {
    var boite = $(".tableau", cible);
    var bouton = $("[data-ranger]", cible);
    var tenu = null;
    bouton.addEventListener("click", function () {
      if (boite.classList.contains("en-ordre")) {
        api("reordonner", {
          onglet: cle,
          lignes: $$(".ligne", boite).map(function (li) {
            return Number(li.getAttribute("data-ligne"));
          })
        })
          .then(function () {
            modifsEnAttente = false;
            message("Ordre enregistré.", "ok");
            recharger();
          })
          .catch(echec);
        return;
      }
      boite.classList.add("en-ordre");
      bouton.textContent = "Enregistrer l’ordre";
      bouton.classList.remove("bouton--clair");
      var non = document.createElement("button");
      non.className = "lien";
      non.textContent = "Annuler";
      non.addEventListener("click", function () {
        modifsEnAttente = false;
        recharger();
      });
      bouton.after(non);
      $$("[data-ajouter], [data-exporter], input[type=search]", boite).forEach(function (x) {
        x.hidden = true;
      });
      $$(".ligne", boite).forEach(function (li) {
        li.hidden = false;
        li.draggable = true;
        $(".ligne__bouton", li).disabled = true;
      });
    });
    boite.addEventListener("click", function (e) {
      var b = e.target.closest("[data-haut], [data-bas]");
      if (!b) return;
      deplacer(b.closest(".ligne"), b.hasAttribute("data-haut") ? -1 : 1);
      modifsEnAttente = true;
      b.focus();
    });
    boite.addEventListener("dragstart", function (e) {
      tenu = e.target.closest && e.target.closest(".ligne");
      if (tenu) tenu.classList.add("ligne--tenue");
    });
    boite.addEventListener("dragover", function (e) {
      var sur = e.target.closest(".ligne");
      if (!tenu || !sur || sur === tenu || sur.parentNode !== tenu.parentNode) return; // on reste dans son groupe
      e.preventDefault();
      var r = sur.getBoundingClientRect();
      sur.parentNode.insertBefore(tenu, e.clientY > r.top + r.height / 2 ? sur.nextSibling : sur);
      modifsEnAttente = true;
    });
    boite.addEventListener("dragend", function () {
      if (tenu) tenu.classList.remove("ligne--tenue");
      tenu = null;
    });
  }

  /** Page faite de plusieurs onglets génériques. */
  function pageOnglets(titrePage, module, liste, actif, entete) {
    var choix = liste.filter(function (x) {
      return !x[2] || x[2]();
    });
    var courant =
      choix.filter(function (x) {
        return x[0] === actif;
      })[0] || choix[0];
    var v = vue(
      titre(titrePage) +
        (entete || "") +
        onglets(
          choix.map(function (x) {
            return [module + "/" + x[0], x[1]];
          }),
          module + "/" + courant[0]
        ) +
        '<div id="zone"></div>'
    );
    if (typeof courant[3] === "function") return courant[3]($("#zone", v));
    tableau(courant[0], $("#zone", v), courant[3] || {}).catch(echec);
  }

  function fichesGuide(contexte, cible) {
    if (!peut("guide", "voir")) return;
    api("guide-contexte", { contexte: contexte })
      .then(function (r) {
        if (!r.fiches.length) return;
        cible.innerHTML =
          '<aside class="aide-guide"><h2>Guide de la MDL</h2>' +
          r.fiches
            .map(function (f) {
              return "<details><summary>" + esc(f.titre) + "</summary>" + texteRiche(f.texte) + "</details>";
            })
            .join("") +
          "</aside>";
      })
      .catch(function () {});
  }

  /* ================================================================== Accueil */

  ROUTES.accueil = function () {
    api("accueil")
      .then(function (r) {
        var v = vue(
          titre(
            "Bonjour" + (etat.moi.nom ? " " + etat.moi.nom.split(" ")[0] : ""),
            '<span class="pastille">' + esc(r.annee) + "</span>"
          ) +
            (r.alertes.length
              ? '<section class="bloc"><h2>À traiter</h2><ul class="alertes">' +
                r.alertes
                  .map(function (a) {
                    return (
                      '<li class="alerte alerte--' +
                      esc(a.niveau) +
                      '"><a href="#/' +
                      esc(a.lien) +
                      '">' +
                      esc(a.texte) +
                      "</a></li>"
                    );
                  })
                  .join("") +
                "</ul></section>"
              : "") +
            '<section class="chiffres">' +
            r.chiffres
              .map(function (c) {
                return (
                  '<a class="chiffre" href="#/' +
                  esc(c.lien) +
                  '"><span class="chiffre__valeur">' +
                  esc(c.euros ? euros(c.valeur) : c.valeur) +
                  "</span><span>" +
                  esc(c.titre) +
                  "</span></a>"
                );
              })
              .join("") +
            '</section><div class="grille">' +
            '<section class="bloc"><h2>Mes tâches</h2>' +
            (r.taches.length
              ? '<ul class="liste">' +
                r.taches
                  .map(function (t) {
                    return (
                      "<li" +
                      (t.enRetard ? ' class="en-retard"' : "") +
                      '><label><input type="checkbox" data-tache="' +
                      t._ligne +
                      '"> ' +
                      esc(t.titre) +
                      "</label>" +
                      (t.echeance ? ' <span class="petit">' + jour(t.echeance) + "</span>" : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : '<p class="note">Rien à faire pour toi. 🎉</p>') +
            "</section>" +
            '<section class="bloc"><h2>Les 14 prochains jours</h2>' +
            (r.agenda.length
              ? '<ul class="liste agenda">' +
                r.agenda
                  .map(function (a) {
                    return (
                      '<li><span class="agenda__date">' +
                      jour(a.date) +
                      (a.heure ? " " + esc(a.heure) : "") +
                      '</span> <a href="#/' +
                      esc(a.lien) +
                      '">' +
                      esc(a.titre) +
                      "</a></li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : '<p class="note">Rien de prévu.</p>') +
            "</section>" +
            (r.graphique ? '<section class="bloc bloc--large" id="adhesions"></section>' : "") +
            (r.activite.length
              ? '<section class="bloc"><h2>Activité récente</h2><ul class="liste petit">' +
                r.activite
                  .map(function (a) {
                    return (
                      "<li>" +
                      date(a.date) +
                      " · " +
                      esc(a.par) +
                      " · " +
                      esc(a.quoi) +
                      " dans " +
                      esc(a.onglet) +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul></section>"
              : "") +
            "</div>"
        );
        if (r.graphique) graphiqueAdhesions($("#adhesions", v), r.graphique);
        $$("[data-tache]", v).forEach(function (c) {
          c.addEventListener("change", function () {
            api("tache-etat", { ligne: c.getAttribute("data-tache"), statut: c.checked ? "fait" : "à faire" })
              .then(function () {
                c.closest("li").classList.toggle("fait", c.checked);
              })
              .catch(echec);
          });
        });
      })
      .catch(echec);
  };

  var MOIS = ["janv.", "févr.", "mars", "avril", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

  /** Adhésions par mois : les flèches passent d'une année scolaire à l'autre. */
  function graphiqueAdhesions(zone, g) {
    var i = g.annees.length - 1;
    g.annees.forEach(function (a, k) {
      if (a.annee === etat.annee) i = k;
    });
    var montrer = function () {
      var a = g.annees[i];
      var avant = g.annees[i - 1];
      zone.innerHTML =
        "<h2>" +
        esc(g.titre) +
        '</h2><div class="defile"><button class="bouton bouton--clair" id="annee-avant" aria-label="Année précédente"' +
        (i ? "" : " disabled") +
        ">←</button><strong>" +
        esc(a.annee) +
        " · " +
        a.total +
        ' adhésion(s)</strong><button class="bouton bouton--clair" id="annee-apres" aria-label="Année suivante"' +
        (i < g.annees.length - 1 ? "" : " disabled") +
        ">→</button></div>" +
        barres(
          a.total
            ? a.points.map(function (p) {
                return { x: MOIS[Number(p.x.slice(5)) - 1], y: p.y };
              })
            : [],
          { titre: g.titre + " " + a.annee }
        ) +
        '<p class="petit centre">' +
        [
          a.autres ? "Dont " + a.autres + " enregistrée(s) à une autre période" : "",
          avant && avant.total ? "Année d’avant : " + avant.total + " adhésions" : ""
        ]
          .filter(Boolean)
          .join(" · ") +
        "</p>";
      $("#annee-avant", zone).addEventListener("click", function () {
        i--;
        montrer();
      });
      $("#annee-apres", zone).addEventListener("click", function () {
        i++;
        montrer();
      });
    };
    montrer();
  }

  /* ================================================================== Merch */

  /* Rang des étapes qui ont un comportement particulier (la liste vient du programme). */
  var OUVERTE = 1;
  var VISUEL = 4;
  var FABRICATION = 5;
  var LIVRAISON = 6;
  var ARRIVEE = 7;
  var DISPONIBLE = 8;
  var TERMINEE = 9;
  var anneePulls = "";

  /* ------------------------------------------------------------------ pulls : outils */

  /** Lit un fichier choisi par la personne : adresse « data: » prête à envoyer. */
  function lireLocal(fichier) {
    return new Promise(function (ok, non) {
      if (fichier.size > 4 * 1024 * 1024) return non(new Error("Fichier trop lourd : 4 Mo au plus."));
      var l = new FileReader();
      l.onload = function () {
        ok(l.result);
      };
      l.onerror = function () {
        non(new Error("Fichier illisible."));
      };
      l.readAsDataURL(fichier);
    });
  }

  /** Transforme une réponse « fichier-lire » en fichier du navigateur. */
  function enFichier(r) {
    var brut = window.atob(r.donnees);
    var octets = new Uint8Array(brut.length);
    for (var i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
    return new File([octets], r.nom, { type: r.mime });
  }

  function telechargerDuDrive(id) {
    return api("fichier-lire", { id: id })
      .then(function (r) {
        telechargerBlob(enFichier(r), r.nom);
      })
      .catch(echec);
  }

  /** Fenêtre de confirmation claire. oui() n'est appelé que si la personne confirme. */
  function confirmer(titreBoite, texte, bouton, oui, danger) {
    var boite = ouvrirFenetre(
      "<h2>" +
        esc(titreBoite) +
        "</h2><p>" +
        texte +
        '</p><div class="actions"><button class="bouton' +
        (danger ? " bouton--danger" : "") +
        '" id="oui">' +
        esc(bouton) +
        '</button><button class="bouton bouton--clair" data-non>Annuler</button></div>'
    );
    $("[data-non]", boite).addEventListener("click", fermerFenetre);
    $("#oui", boite).addEventListener("click", function () {
      oui(boite);
    });
  }

  /** Message avec un bouton « Annuler », après une correction. */
  function messageAnnulable(texte, id, apres) {
    var p = message(texte, "ok", 20000);
    if (!id) return;
    var b = document.createElement("button");
    b.className = "lien lien--clair";
    b.textContent = "Annuler";
    p.appendChild(document.createTextNode(" "));
    p.appendChild(b);
    b.addEventListener("click", function () {
      api("merch-annuler", { id: id })
        .then(function () {
          p.remove();
          message("Correction annulée.", "ok");
          apres();
        })
        .catch(echec);
    });
  }

  var ONGLETS_PULLS = [
    ["merch", "Classes et clubs"],
    ["merch/rattacher", "À rattacher"],
    ["merch/corriger", "À corriger"],
    ["merch/encaissements", "Encaissements"],
    ["merch/stats", "Statistiques"],
    ["merch/produits", "Produits et logos"],
    ["merch/codes", "Codes promo"]
  ];
  var compteurs = null;

  /** Le même menu sur toutes les pages des pulls, avec ce qui attend (à rattacher, à encaisser). */
  function ongletsPulls(actif, connus) {
    compteurs = connus ? Object.assign({}, compteurs, connus) : compteurs;
    if (voit("nominatif") && (!compteurs || compteurs.encaissements === undefined || compteurs.corriger === undefined))
      appel("merch", {}, true)
        .then(function (r) {
          compteurs = Object.assign({}, compteurs, compteursDe(r));
          $$("[data-compte]").forEach(function (x) {
            x.innerHTML = badge(compteurs[x.getAttribute("data-compte")]);
          });
        })
        .catch(function () {});
    return (
      '<nav class="onglets">' +
      ONGLETS_PULLS.filter(function (x) {
        if (x[0] === "merch/codes") return voit("boursier");
        return ["merch/rattacher", "merch/encaissements", "merch/corriger"].indexOf(x[0]) < 0 || voit("nominatif");
      })
        .map(function (x) {
          var cle = x[0].split("/")[1];
          var compte = ["rattacher", "encaissements", "corriger", "codes"].indexOf(cle) >= 0;
          return (
            '<a href="#/' +
            x[0] +
            '"' +
            (x[0] === actif ? ' aria-current="page"' : "") +
            ">" +
            esc(x[1]) +
            (compte ? '<span data-compte="' + cle + '">' + badge(compteurs && compteurs[cle]) + "</span>" : "") +
            "</a>"
          );
        })
        .join("") +
      "</nav>"
    );
  }
  function compteursDe(r) {
    return {
      rattacher: r.aRattacher || 0,
      encaissements: r.aEncaisser || 0,
      corriger: r.aCorriger || 0,
      codes: r.codesTrop || 0
    };
  }
  function badge(n) {
    return n ? ' <span class="badge" title="En attente">' + esc(n) + "</span>" : "";
  }

  /** Nom d'une étape à l'écran : le document s'appelle « récapitulatif » pour les élèves. */
  function nomEtape(s) {
    return s === "Tableau à valider" ? "Récapitulatif à valider" : s;
  }

  /**
   * Plusieurs choix, un seul enregistrement. Chaque <select data-choix-groupe> garde sa valeur de départ ; la
   * barre reste collée en bas de l'écran tant que rien n'est enregistré. sauver(liste) reçoit [{ cle, valeur }].
   */
  var BARRE_ENREGISTRER =
    '<div class="a-enregistrer" id="a-enregistrer" role="status" hidden><strong></strong><span class="boutons"><button class="bouton" id="tout-enregistrer">Enregistrer</button><button class="bouton bouton--clair" id="tout-annuler">Annuler</button></span></div>';
  function enregistrerEnsemble(v, sauver) {
    var tous = $$("[data-choix-groupe]", v);
    var depart = tous.map(function (s) {
      return s.value;
    });
    var changes = function () {
      return tous.filter(function (s, i) {
        return s.value !== depart[i];
      });
    };
    var montrer = function () {
      var n = changes().length;
      modifsEnAttente = n > 0;
      $("#a-enregistrer", v).hidden = !n;
      $("#a-enregistrer strong", v).textContent =
        n + (n > 1 ? " modifications pas encore enregistrées" : " modification pas encore enregistrée");
      tous.forEach(function (s, i) {
        s.classList.toggle("modifie", s.value !== depart[i]);
      });
    };
    tous.forEach(function (s) {
      s.addEventListener("change", montrer);
    });
    $("#tout-annuler", v).addEventListener("click", function () {
      tous.forEach(function (s, i) {
        s.value = depart[i];
      });
      montrer();
    });
    $("#tout-enregistrer", v).addEventListener("click", function () {
      sauver(
        changes().map(function (s) {
          return { cle: s.getAttribute("data-choix-groupe"), valeur: s.value };
        })
      );
    });
  }

  function optionsDe(liste, choisi, vide) {
    return (
      (vide === undefined ? "" : '<option value="">' + esc(vide) + "</option>") +
      liste
        .map(function (x) {
          return '<option value="' + esc(x) + '"' + (x === choisi ? " selected" : "") + ">" + esc(x) + "</option>";
        })
        .join("")
    );
  }

  /** Choisir une image sur l'appareil, l'envoyer dans le Drive, puis suite(adresse). */
  function envoyerLogo(champ, nom, suite) {
    champ.addEventListener("change", function () {
      var f = champ.files[0];
      if (!f) return;
      champ.disabled = true;
      message("Envoi du logo…");
      lireLocal(f)
        .then(function (d) {
          return api("merch-image-envoyer", { type: f.type, nom: nom, donnees: d });
        })
        .then(function (x) {
          return suite(x.url);
        })
        .catch(function (e) {
          champ.disabled = false;
          champ.value = "";
          echec(e);
        });
    });
  }

  ROUTES.merch = function (p) {
    if (p[0] === "encaissements") return pageEncaissements();
    if (p[0] === "rattacher") return pageRattacher();
    if (p[0] === "stats") return pageStatsMerch(p[1]);
    if (p[0] === "produits") return pageProduits();
    if (p[0] === "codes") return pageCodes();
    if (p[0] === "corriger") return pageCorriger();
    if (p[0] && p[1] === "compter") return pageComptage(p[0]);
    if (p[0]) return pageGroupe(p[0]);
    var demande = {};
    if (anneePulls) demande.annee = anneePulls;
    api("merch", demande)
      .then(function (r) {
        var four = r.fournisseur;
        var corriger = peut("merch", "modifier") && voit("nominatif") && !four;
        var actions =
          (corriger
            ? '<button class="bouton bouton--clair" id="regrouper">Ranger les nouveaux achats</button> <button class="bouton bouton--clair" id="reunir">Réunir des commandes</button> '
            : "") +
          (peut("merch", "creer") ? '<button class="bouton" id="nouveau-groupe">+ Classe ou club</button>' : "");
        var niveaux = r.niveaux.filter(function (n) {
          return r.groupes.some(function (g) {
            return (g.niveau || "Autres") === n;
          });
        });
        var v = vue(
          titre(four ? "Vos commandes" : "Pulls et T-shirts", actions) +
            (four ? "" : ongletsPulls("merch", compteursDe(r))) +
            '<div class="barre">' +
            choixAnnee("annee-pulls", r.annees, r.annee) +
            (four
              ? ""
              : ' <select id="filtre-niveau" aria-label="Filtrer par niveau">' +
                optionsDe(niveaux, "", "Tous les niveaux") +
                "</select>") +
            ' <select id="filtre-statut" aria-label="Filtrer par étape"><option value="">Toutes les étapes</option>' +
            r.statuts
              .map(function (s) {
                return '<option value="' + esc(s) + '">' + esc(nomEtape(s)) + "</option>";
              })
              .join("") +
            '<option value="retard">En retard</option><option value="argent">Paiement à encaisser</option><option value="adhesion">Adhésion manquante</option><option value="corriger">À corriger</option></select>' +
            ' <select id="tri-pulls" aria-label="Trier">' +
            Object.keys(TRIS)
              .map(function (k) {
                return (
                  '<option value="' + k + '"' + (k === triPulls ? " selected" : "") + ">" + TRIS[k][0] + "</option>"
                );
              })
              .join("") +
            "</select>" +
            ' <input type="search" id="q-groupe" placeholder="Classe ou club" aria-label="Rechercher une classe ou un club"></div>' +
            '<div class="selection" id="selection" hidden><strong id="selection-n"></strong><span class="boutons"><button class="bouton" id="selection-ok">Réunir</button><button class="bouton bouton--clair" id="selection-non">Annuler</button></span></div>' +
            '<div id="listes"></div>'
        );
        var dessiner = function () {
          var s = $("#filtre-statut").value;
          var n = four ? "" : $("#filtre-niveau").value;
          var q = $("#q-groupe").value.toLowerCase();
          var visibles = r.groupes
            .filter(function (g) {
              return (
                (!s ||
                  (s === "retard"
                    ? g.retarde
                    : s === "argent"
                      ? g.aEncaisser
                      : s === "adhesion"
                        ? g.sansAdhesion
                        : s === "corriger"
                          ? g.aCorriger
                          : g.statut === s)) &&
                (!n || (g.niveau || "Autres") === n) &&
                (!q || [g.nom, g.cible, g.couleur, g.modeles].join(" ").toLowerCase().indexOf(q) >= 0)
              );
            })
            .sort(function (a, b) {
              return TRIS[triPulls][1](a, b) || nom(a, b);
            });
          var cartes = function (liste) {
            return (
              '<ul class="cartes">' +
              liste
                .map(function (g) {
                  return carteGroupe(g, r.statuts, four);
                })
                .join("") +
              "</ul>"
            );
          };
          $("#listes", v).innerHTML = !visibles.length
            ? '<p class="vide">' +
              (r.groupes.length ? "Aucune commande avec ces filtres." : "Aucune commande groupée cette année.") +
              "</p>"
            : four
              ? cartes(visibles)
              : niveaux
                  .map(function (x) {
                    var liste = visibles.filter(function (g) {
                      return (g.niveau || "Autres") === x;
                    });
                    return liste.length
                      ? '<section class="niveau"><h2>' +
                          esc(NOMS_NIVEAUX[x] || x) +
                          ' <span class="petit">' +
                          liste.length +
                          "</span></h2>" +
                          cartes(liste) +
                          "</section>"
                      : "";
                  })
                  .join("");
        };
        dessiner();
        ["#filtre-statut", "#filtre-niveau"].forEach(function (x) {
          if ($(x)) $(x).addEventListener("change", dessiner);
        });
        $("#q-groupe").addEventListener("input", dessiner);
        $("#tri-pulls").addEventListener("change", function () {
          triPulls = this.value;
          dessiner();
        });
        $("#annee-pulls").addEventListener("change", function () {
          anneePulls = this.value;
          ROUTES.merch([]);
        });
        brancherRanger(v, function () {
          ROUTES.merch([]);
        });
        if (corriger) brancherReunion(v, r.groupes);
      })
      .catch(echec);
  };

  /** « Ranger les nouveaux achats » et « + Classe ou club », sur la liste et dans « À rattacher ». */
  function boutonsRanger() {
    return (
      (peut("merch", "modifier") && voit("nominatif")
        ? '<button class="bouton bouton--clair" id="regrouper">Ranger les nouveaux achats</button> '
        : "") + (peut("merch", "creer") ? '<button class="bouton" id="nouveau-groupe">+ Classe ou club</button>' : "")
    );
  }
  function brancherRanger(v, apres) {
    var re = $("#regrouper", v);
    if (re)
      re.addEventListener("click", function () {
        api("merch-regrouper")
          .then(function (x) {
            message(
              x.rattaches +
                " article(s) rangé(s), " +
                x.crees +
                " classe(s) ou club(s) créé(s)" +
                (x.restants ? ", " + x.restants + " à rattacher à la main." : "."),
              "ok"
            );
            compteurs = null;
            apres();
          })
          .catch(echec);
      });
    var b = $("#nouveau-groupe", v);
    if (b) b.addEventListener("click", formulaireGroupe);
  }

  /** Onglet « À corriger » : informations incohérentes et articles impossibles à fabriquer, commande par commande. */
  var anneeCorriger = "";
  function pageCorriger() {
    api("merch-corriger", anneeCorriger ? { annee: anneeCorriger } : {})
      .then(function (r) {
        var v = vue(
          titre("Pulls et T-shirts") +
            ongletsPulls(
              "merch/corriger",
              r.annee === etat.annee || !etat.annee ? { corriger: r.groupes.length } : null
            ) +
            '<div class="barre barre--courte">' +
            choixAnnee("annee-corriger", r.annees, r.annee) +
            "</div>" +
            (r.groupes.length
              ? '<ul class="cartes cartes--liste">' +
                r.groupes
                  .map(function (g) {
                    return (
                      '<li class="bloc"><h2><a href="#/merch/' +
                      encodeURIComponent(g.id) +
                      '">' +
                      esc(g.nom) +
                      '</a> <span class="pastille">' +
                      esc(nomEtape(g.statut)) +
                      "</span></h2>" +
                      (g.infos.length
                        ? '<ul class="puces">' +
                          g.infos
                            .map(function (x) {
                              return "<li>" + esc(x) + "</li>";
                            })
                            .join("") +
                          "</ul>"
                        : "") +
                      (g.n
                        ? "<p><strong>" +
                          g.n +
                          " article(s) impossible(s) à fabriquer</strong></p>" +
                          (g.articles.length
                            ? '<ul class="liste petit">' +
                              g.articles
                                .map(function (a) {
                                  return (
                                    "<li><span>" + esc(a.eleve) + "</span><span>" + esc(a.probleme) + "</span></li>"
                                  );
                                })
                                .join("") +
                              "</ul>"
                            : "")
                        : "") +
                      '<a class="bouton bouton--clair" href="#/merch/' +
                      encodeURIComponent(g.id) +
                      '">Corriger</a></li>'
                    );
                  })
                  .join("") +
                "</ul>"
              : "<p>Rien à corriger : tout correspond à la fiche du fournisseur et à HelloAsso. 👌</p>")
        );
        $("#annee-corriger", v).addEventListener("change", function () {
          anneeCorriger = this.value;
          pageCorriger();
        });
      })
      .catch(echec);
  }

  var NOMS_NIVEAUX = {
    "2nde": "Secondes",
    "1re": "Premières",
    Tle: "Terminales",
    "Prépa 1": "Prépas, 1re année",
    "Prépa 2": "Prépas, 2e année"
  };
  var triPulls = "action";
  var nom = function (a, b) {
    return String(a.nom).localeCompare(String(b.nom), "fr", { numeric: true });
  };
  /** Ce qui demande une action : paiements, adhésions, corrections, retard. */
  var urgence = function (g) {
    return (g.aEncaisser ? 4 : 0) + (g.aCorriger ? 3 : 0) + (g.sansAdhesion ? 2 : 0) + (g.retarde ? 1 : 0);
  };
  var TRIS = {
    action: [
      "Ce qui demande une action",
      function (a, b) {
        return urgence(b) - urgence(a);
      }
    ],
    etape: [
      "Par étape",
      function (a, b) {
        return etat.statuts.indexOf(b.statut) - etat.statuts.indexOf(a.statut);
      }
    ],
    recent: [
      "Arrivées à l’étape le plus récemment",
      function (a, b) {
        return String(b.statut_le).localeCompare(String(a.statut_le));
      }
    ],
    ancien: [
      "Arrivées à l’étape il y a le plus longtemps",
      function (a, b) {
        return String(a.statut_le).localeCompare(String(b.statut_le));
      }
    ],
    nom: ["Ordre alphabétique", nom]
  };

  /** Ce que chacun attend, en une phrase. */
  function attendu(g, four) {
    var n = etat.statuts.indexOf(g.statut);
    if (n === VISUEL || g.visuel === "à refaire") {
      if (g.visuel === "à valider") return four ? "La MDL regarde votre visuel" : "Visuel à valider";
      if (g.visuel === "à refaire") return four ? "Visuel à corriger" : "Le fournisseur corrige le visuel";
      if (g.visuel === "validé") return four ? "Visuel validé : lancez la fabrication" : "Visuel validé";
      return four ? "Déposez le visuel" : "En attente du visuel du fournisseur";
    }
    if (!four) return "";
    if (n < VISUEL) return "En attente de la MDL";
    if (n === FABRICATION) return "Indiquez le numéro de colis à l’envoi";
    return "";
  }

  function carteGroupe(g, statuts, four) {
    var n = statuts.indexOf(g.statut) + 1;
    var suite = attendu(g, four);
    return (
      '<li class="carte' +
      (g.retarde ? " carte--retard" : "") +
      '" data-id="' +
      esc(g.id) +
      '" data-statut="' +
      esc(g.statut) +
      '" data-retard="' +
      (g.retarde ? 1 : 0) +
      '"><a href="#/merch/' +
      encodeURIComponent(g.id) +
      '">' +
      (g.image ? '<img class="carte__image" loading="lazy" alt="" src="' + esc(g.image) + '">' : "") +
      "<strong>" +
      esc(g.nom) +
      "</strong>" +
      etapesSvg(n, statuts.length, g.retarde) +
      "<span>" +
      esc(nomEtape(g.statut)) +
      (g.retarde ? " · en retard" : "") +
      " · depuis " +
      esc(g.jours) +
      " j</span>" +
      (suite ? '<span class="pastille">' + esc(suite) + "</span>" : "") +
      (g.aEncaisser
        ? '<span class="pastille pastille--alerte">' + g.aEncaisser + " paiement(s) à encaisser</span>"
        : "") +
      (g.sansAdhesion ? '<span class="pastille pastille--alerte">' + g.sansAdhesion + " sans adhésion</span>" : "") +
      (g.aCorriger ? '<span class="pastille pastille--alerte">À corriger</span>' : "") +
      '<span class="petit">' +
      esc(g.articles) +
      " article(s)" +
      (g.articles < g.minimum && g.statut === etat.statuts[OUVERTE] ? " · minimum " + g.minimum : "") +
      (g.montant !== null ? " · " + euros(g.montant) : "") +
      (g.modeles ? " · " + esc(g.modeles) : "") +
      (g.couleur ? " · " + esc(g.couleur) : "") +
      "</span></a></li>"
    );
  }

  /** « Réunir des commandes » : on touche les cartes, puis on choisit celle à garder. */
  function brancherReunion(v, groupes) {
    var choisis = [];
    var actif = false;
    var montrer = function () {
      $("#selection", v).hidden = !actif;
      v.classList.toggle("en-selection", actif);
      $("#selection-n", v).textContent = choisis.length
        ? choisis.length + " commande(s) choisie(s)"
        : "Touche les commandes à réunir";
      $("#selection-ok", v).disabled = choisis.length < 2;
      $$(".carte", v).forEach(function (c) {
        c.classList.toggle("carte--choisie", choisis.indexOf(c.getAttribute("data-id")) >= 0);
      });
    };
    $("#reunir", v).addEventListener("click", function () {
      actif = !actif;
      choisis = [];
      montrer();
    });
    $("#selection-non", v).addEventListener("click", function () {
      actif = false;
      choisis = [];
      montrer();
    });
    $("#listes", v).addEventListener("click", function (ev) {
      var c = ev.target.closest(".carte");
      if (!actif || !c) return;
      ev.preventDefault();
      var id = c.getAttribute("data-id");
      var i = choisis.indexOf(id);
      if (i >= 0) choisis.splice(i, 1);
      else choisis.push(id);
      montrer();
    });
    $("#selection-ok", v).addEventListener("click", function () {
      var liste = groupes.filter(function (g) {
        return choisis.indexOf(g.id) >= 0;
      });
      var boite = ouvrirFenetre(
        '<h2>Réunir ces commandes</h2><form class="pile"><p>Quelle commande garder ? Les articles des autres la rejoignent, et leurs prochains achats aussi.</p>' +
          liste
            .map(function (g, i) {
              return (
                '<div class="champ champ--case"><label><input type="radio" name="vers" value="' +
                esc(g.id) +
                '"' +
                (i ? "" : " checked") +
                "> " +
                esc(g.nom) +
                ' <span class="petit">' +
                g.articles +
                " article(s) · " +
                esc(nomEtape(g.statut)) +
                "</span></label></div>"
              );
            })
            .join("") +
          '<div class="actions"><button class="bouton">Réunir</button></div></form>'
      );
      $("form", boite).addEventListener("submit", function (ev) {
        ev.preventDefault();
        api("merch-fusionner", { de: choisis, vers: $("input[name=vers]:checked", boite).value })
          .then(function (x) {
            fermerFenetre();
            location.hash = "#/merch/" + encodeURIComponent(x.groupe);
            messageAnnulable("Commandes réunies, " + x.n + " article(s) déplacé(s).", x.annuler, function () {
              location.hash = "#/merch";
            });
          })
          .catch(echec);
      });
    });
  }

  var anneeProduits = "";
  function pageProduits() {
    var corriger = peut("merch", "modifier") && voit("nominatif");
    api("merch-produits", anneeProduits ? { annee: anneeProduits } : {})
      .then(function (r) {
        var sans = r.produits.filter(function (p) {
          return !p.image;
        }).length;
        var v = vue(
          titre(
            "Pulls et T-shirts",
            corriger
              ? '<button class="bouton bouton--clair" id="anciens-logos">Chercher les logos sur HelloAsso</button>'
              : ""
          ) +
            ongletsPulls("merch/produits") +
            '<div class="barre">' +
            choixAnnee("annee-produits", r.annees, r.annee) +
            ' <select id="filtre-logo" aria-label="Filtrer"><option value="">Tous les articles (' +
            r.produits.length +
            ')</option><option value="sans">Sans logo (' +
            sans +
            ")</option></select>" +
            ' <input type="search" id="q-produit" placeholder="Article, classe ou club" aria-label="Rechercher un article"></div>' +
            (r.produits.length
              ? '<ul class="produits">' +
                r.produits
                  .map(function (p, i) {
                    return (
                      '<li data-sans="' +
                      (p.image ? "" : "1") +
                      '">' +
                      (p.image
                        ? '<a href="' +
                          esc(p.image) +
                          '" target="_blank" rel="noopener"><img loading="lazy" alt="" src="' +
                          esc(p.image) +
                          '"></a>'
                        : '<span class="produits__vide">Pas de logo</span>') +
                      "<div><strong>" +
                      esc(p.nom) +
                      '</strong><span class="petit">' +
                      esc(
                        [p.commande, p.modele, p.couleur, p.prix ? euros(p.prix) : "", p.n + " vendu(s)"]
                          .filter(Boolean)
                          .join(" · ")
                      ) +
                      "</span>" +
                      (corriger
                        ? '<label class="lien petit">' +
                          (p.image ? "Changer le logo" : "Ajouter un logo") +
                          '<input type="file" accept="image/png,image/jpeg,image/webp" class="fichier-cache" data-logo="' +
                          i +
                          '"></label>' +
                          (p.tshirt
                            ? ' <button class="lien petit" data-achat="' +
                              i +
                              '">' +
                              (p.prix_achat
                                ? "Coûte " + euros(p.prix_achat) + " à la MDL"
                                : "Indiquer ce qu’il coûte") +
                              "</button>"
                            : "")
                        : "") +
                      "</div></li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : "<p>Aucun pull ni T-shirt cette année-là.</p>")
        );
        var filtrer = function () {
          var q = $("#q-produit", v).value.toLowerCase();
          var s = $("#filtre-logo", v).value;
          $$(".produits li", v).forEach(function (li) {
            li.hidden = (s && !li.getAttribute("data-sans")) || (q && li.textContent.toLowerCase().indexOf(q) < 0);
          });
        };
        $("#q-produit", v).addEventListener("input", filtrer);
        $("#filtre-logo", v).addEventListener("change", filtrer);
        $("#annee-produits", v).addEventListener("change", function () {
          anneeProduits = this.value;
          pageProduits();
        });
        $$("[data-logo]", v).forEach(function (c) {
          var p = r.produits[Number(c.getAttribute("data-logo"))];
          envoyerLogo(c, p.nom, function (url) {
            return api("merch-produit", { boutique: p.boutique, nom: p.nom, image: url }).then(function () {
              message("Logo ajouté. Les élèves le voient aussi dans leur espace.", "ok");
              pageProduits();
            });
          });
        });
        $$("[data-achat]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var p = r.produits[Number(b.getAttribute("data-achat"))];
            var boite = ouvrirFenetre(
              "<h2>Coût de « " +
                esc(p.nom) +
                ' »</h2><form class="pile"><div class="champ"><label>Prix payé au fournisseur pour un T-shirt (€)<input name="prix" type="number" step="0.01" min="0" required value="' +
                esc(p.prix_achat || "") +
                '"></label></div><div class="actions"><button class="bouton">Enregistrer</button></div></form>'
            );
            $("form", boite).addEventListener("submit", function (ev) {
              ev.preventDefault();
              api("merch-produit", { boutique: p.boutique, nom: p.nom, prix_achat: ev.target.prix.value })
                .then(function () {
                  fermerFenetre();
                  message("Coût enregistré.", "ok");
                  pageProduits();
                })
                .catch(echec);
            });
          });
        });
        var b = $("#anciens-logos", v);
        if (b)
          b.addEventListener("click", function () {
            api("merch-images")
              .then(function (x) {
                message(
                  x.n +
                    " logo(s) trouvé(s)." +
                    (x.restent
                      ? " Encore " + x.restent + " boutique(s) à lire : elles suivront toutes seules, ou reclique."
                      : " Toutes les boutiques sont lues."),
                  "ok",
                  9000
                );
                pageProduits();
              })
              .catch(echec);
          });
      })
      .catch(echec);
  }

  function pageCodes() {
    api("codes-promo")
      .then(function (r) {
        var v = vue(
          titre("Pulls et T-shirts") +
            ongletsPulls("merch/codes", {
              codes: r.codes.filter(function (c) {
                return c.trop;
              }).length
            }) +
            (r.codes.length
              ? '<ul class="liste bloc">' +
                r.codes
                  .map(function (c, i) {
                    return (
                      '<li class="' +
                      (c.trop ? "ligne--alerte" : c.famille ? "" : "ligne--attente") +
                      '"><span><strong>' +
                      esc(c.code) +
                      "</strong>" +
                      (c.trop
                        ? ' <span class="pastille pastille--alerte">utilisé ' +
                          c.total +
                          " fois (" +
                          r.max +
                          " au plus)</span>"
                        : "") +
                      '<br><span class="petit">' +
                      (c.n ? c.n + " article(s) cette année" : "pas utilisé cette année") +
                      (c.eleve ? " · " + esc(c.eleve) : "") +
                      "</span>" +
                      (c.trop
                        ? '<ul class="puces petit">' +
                          c.utilisations
                            .map(function (u) {
                              return "<li>" + date(u[0]) + " · " + esc(u[1]) + " · " + esc(u[2]) + "</li>";
                            })
                            .join("") +
                          "</ul>"
                        : "") +
                      "</span>" +
                      (c.auto
                        ? '<span class="petit">' + esc(c.famille) + " (classé tout seul)</span>"
                        : '<select data-choix-groupe="' +
                          i +
                          '" aria-label="Famille du code ' +
                          esc(c.code) +
                          '" class="select-court"' +
                          (peut("merch", "modifier") ? "" : " disabled") +
                          ">" +
                          optionsDe(r.familles, c.famille, "À classer") +
                          "</select>") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul>" +
                BARRE_ENREGISTRER
              : "<p>Aucun code promo utilisé cette année.</p>")
        );
        if (!r.codes.length) return;
        enregistrerEnsemble(v, function (liste) {
          api("code-classer", {
            codes: liste.map(function (x) {
              return { code: r.codes[Number(x.cle)].code, famille: x.valeur };
            })
          })
            .then(function (x) {
              message(
                x.n +
                  " code(s) enregistré(s)." +
                  (x.attendus ? " " + x.attendus + " paiement(s) à encaisser ajouté(s)." : ""),
                "ok"
              );
              compteurs = null;
              pageCodes();
            })
            .catch(echec);
        });
      })
      .catch(echec);
  }

  /** Menu déroulant des années scolaires. */
  function choixAnnee(id, annees, choisie) {
    return (
      '<select id="' +
      id +
      '" aria-label="Année scolaire">' +
      annees
        .map(function (a) {
          return "<option" + (a === choisie ? " selected" : "") + ">" + esc(a) + "</option>";
        })
        .join("") +
      "</select>"
    );
  }

  function formulaireGroupe() {
    var boite = ouvrirFenetre(
      '<h2>Nouvelle commande groupée</h2><form class="pile">' +
        '<div class="champ"><label>Nom<input name="nom" required placeholder="Pulls MP2* 2026"></label></div>' +
        '<div class="champ"><label>Classe ou club (tel qu’écrit dans le nom du produit HelloAsso)<input name="cible" placeholder="MP2*"></label></div>' +
        '<div class="champ"><label>Fournisseur<input name="fournisseur"></label></div>' +
        '<div class="champ"><label>Fin des commandes<input type="date" name="fin_collecte"></label></div>' +
        '<div class="champ"><label>Élu qui suit la commande (mail)<input type="email" name="referent" value="' +
        esc(etat.moi.email) +
        '"></label></div>' +
        '<div class="actions"><button class="bouton">Créer</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target;
      api("merch-creer", {
        nom: f.nom.value,
        cible: f.cible.value,
        fournisseur: f.fournisseur.value,
        fin_collecte: f.fin_collecte.value,
        referent: f.referent.value
      })
        .then(function (r) {
          fermerFenetre();
          location.hash = "#/merch/" + encodeURIComponent(r.id);
        })
        .catch(echec);
    });
  }

  function pageGroupe(id) {
    api("merch-groupe", { id: id })
      .then(function (r) {
        if (etat.moi.role === "fournisseur") return pageFournisseur(r);
        var g = r.groupe;
        var statuts = etat.statuts;
        var n = Math.max(0, statuts.indexOf(g.statut));
        var suivant = statuts[n + 1];
        var modifier = peut("merch", "modifier");
        var nominatif = !!r.articles;
        var corriger = modifier && nominatif;
        var recharger = function () {
          pageGroupe(id);
        };
        var v = vue(
          '<p><a href="#/merch">← Toutes les commandes</a></p>' +
            titre(g.nom, pastilleStatut(g)) +
            (nominatif ? pointCommande(r, modifier) : "") +
            '<section class="bloc">' +
            frise(r, n) +
            '<p class="note">Ce que voient les élèves : « ' +
            esc(r.texteEleve) +
            " »</p>" +
            (n === OUVERTE
              ? "<p>Fin des commandes : <strong>" +
                (g.fin_collecte ? date(g.fin_collecte) : "pas encore fixée") +
                "</strong></p>"
              : "") +
            '<div class="boutons">' +
            (modifier && suivant && n + 1 !== TERMINEE
              ? '<button class="bouton' +
                (n === ARRIVEE ? " bouton--clair" : "") +
                '" id="avancer">Passer à « ' +
                esc(nomEtape(suivant)) +
                " »</button>"
              : "") +
            (modifier && n >= LIVRAISON && n <= DISPONIBLE
              ? '<a class="bouton' +
                (n === ARRIVEE ? "" : " bouton--clair") +
                '" href="#/merch/' +
                encodeURIComponent(g.id) +
                '/compter">Compter le carton</a>'
              : "") +
            (modifier
              ? '<button class="bouton bouton--clair" id="etapes-dates">Modifier les étapes et les dates</button>'
              : "") +
            "</div>" +
            dernierComptage(r.comptages) +
            "</section>" +
            blocVisuel(r, modifier) +
            '<div class="grille"><section class="bloc"><h2>Informations</h2>' +
            infosGroupe(r) +
            galerie(r.images) +
            '<div class="boutons">' +
            (modifier
              ? '<button class="bouton bouton--clair" id="modifier-groupe">Modifier les informations</button>'
              : "") +
            (corriger
              ? '<label class="bouton bouton--clair">' +
                (r.images.length ? "Changer le logo" : "Ajouter un logo") +
                '<input type="file" id="logo-groupe" accept="image/png,image/jpeg,image/webp" class="fichier-cache"></label>'
              : "") +
            "</div>" +
            "</section>" +
            blocQuantites(r) +
            "</div>" +
            blocDocuments(r, nominatif, modifier) +
            (nominatif ? blocArticles(r, modifier) : "") +
            (corriger
              ? '<section class="bloc"><h2>Corriger cette commande</h2><div class="boutons">' +
                '<button class="bouton bouton--clair" id="reclasser">Ranger à nouveau par classe</button>' +
                '<button class="bouton bouton--clair" id="fusion-groupe">Réunir avec une autre</button>' +
                '<button class="bouton bouton--clair" id="supprimer-groupe">Supprimer si elle est vide</button></div>' +
                "</section>"
              : "") +
            '<div id="guide-merch"></div>'
        );
        fichesGuide("merch:" + (g.statut || statuts[0]), $("#guide-merch", v));
        brancherFichiers(v, r, recharger);
        if (nominatif) brancherArticles(v, r, recharger);
        if (corriger) brancherCorrections(v, r, recharger);
        var av = $("#avancer", v);
        if (av)
          av.addEventListener("click", function () {
            formulaireEtape(g, suivant, r);
          });
        var mod = $("#modifier-groupe", v);
        if (mod)
          mod.addEventListener("click", function () {
            formulaireInfos(r, recharger);
          });
        var ed = $("#etapes-dates", v);
        if (ed)
          ed.addEventListener("click", function () {
            formulaireEtapes(r, recharger);
          });
        var logo = $("#logo-groupe", v);
        if (logo)
          envoyerLogo(logo, g.nom, function (url) {
            return api("merch-logo", { id: g.id, image: url }).then(function () {
              message("Logo ajouté.", "ok");
              recharger();
            });
          });
        $$("[data-encaisser]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            formulaireEncaisser(
              r.encaissements.filter(function (x) {
                return x._ligne === Number(b.getAttribute("data-encaisser"));
              })[0],
              recharger
            );
          });
        });
        $$("[data-doc]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            ouvrirDocument(b.getAttribute("data-doc"), r);
          });
        });
      })
      .catch(echec);
  }

  function pastilleStatut(g) {
    return (
      '<span class="pastille' +
      (vrai(g.retarde) ? " pastille--alerte" : "") +
      '">' +
      esc(nomEtape(g.statut || etat.statuts[0])) +
      (vrai(g.retarde) ? " · en retard" : "") +
      "</span>"
    );
  }

  function frise(r, n) {
    return (
      '<ol class="frise">' +
      etat.statuts
        .map(function (s, i) {
          var notes = r.etapes.filter(function (x) {
            return x.statut === s;
          });
          var e = i <= n ? notes[notes.length - 1] : null;
          var le = i <= n && r.dates[s];
          return (
            '<li class="' +
            (i < n ? "faite" : i === n ? "courante" : "") +
            '"><strong>' +
            esc(nomEtape(s)) +
            "</strong>" +
            (le ? '<span class="petit">' + date(String(le).slice(0, 10)) + "</span>" : "") +
            (i === OUVERTE && r.groupe.fin_collecte
              ? '<span class="petit">jusqu’au ' + date(r.groupe.fin_collecte) + "</span>"
              : "") +
            (i === LIVRAISON && r.groupe.arrivee && n <= LIVRAISON
              ? '<span class="petit">arrivée prévue le ' + date(r.groupe.arrivee) + "</span>"
              : "") +
            (e && e.commentaire && e.commentaire !== "Date ajoutée à la main"
              ? '<span class="petit">' + esc(e.commentaire) + "</span>"
              : "") +
            "</li>"
          );
        })
        .join("") +
      "</ol>"
    );
  }

  /** En haut de la page d'une classe : adhésions, paiements à encaisser, articles impossibles à fabriquer. */
  function pointCommande(r, modifier) {
    var vivants = r.articles.filter(function (a) {
      return a.statut !== "Remboursé";
    });
    if (!vivants.length) return "";
    var sans = vivants.filter(function (a) {
      return !a.adherent;
    }).length;
    var faux = vivants.filter(function (a) {
      return a.probleme;
    });
    var attente = r.encaissements.filter(function (e) {
      return !e.recu_le;
    });
    var du = attente.reduce(function (s, e) {
      return s + (Number(e.du) || 0);
    }, 0);
    return (
      '<section class="point">' +
      (sans
        ? '<div class="alerte alerte--moyenne"><strong>' +
          sans +
          " article(s) sans adhésion trouvée</strong>" +
          ' <button class="lien" data-montrer="adhesion">Les voir</button></div>'
        : '<div class="alerte alerte--bonne"><strong>Tout le monde a adhéré</strong></div>') +
      (attente.length
        ? '<div class="alerte alerte--haute"><strong>' +
          attente.length +
          " paiement(s) à encaisser" +
          (du ? " : " + euros(du) : "") +
          '</strong><ul class="liste petit">' +
          attente
            .map(function (e) {
              return (
                "<li><span>" +
                esc(e.eleve || e.email) +
                " · " +
                esc(e.mode) +
                (e.du ? " · " + euros(e.du) : "") +
                "</span>" +
                (modifier ? '<button class="lien" data-encaisser="' + e._ligne + '">Encaisser</button>' : "") +
                "</li>"
              );
            })
            .join("") +
          "</ul></div>"
        : r.encaissements.length
          ? '<div class="alerte alerte--bonne"><strong>Espèces et chèques : tout est encaissé</strong></div>'
          : "") +
      (faux.length
        ? '<div class="alerte alerte--haute"><strong>' +
          faux.length +
          ' article(s) impossibles à fabriquer</strong> <button class="lien" data-montrer="probleme">Les voir</button></div>'
        : "") +
      "</section>"
    );
  }

  /** Documents à ouvrir, et ce qui est déjà rangé dans le Drive. */
  function blocDocuments(r, nominatif, modifier) {
    var trouver = function (debuts) {
      return r.fichiers.filter(function (f) {
        return (
          f.type === "document" &&
          debuts.some(function (d) {
            return f.nom.indexOf(d) === 0;
          })
        );
      })[0];
    };
    var facture = r.fichiers.filter(function (f) {
      return f.type === "facture";
    })[0];
    var lignes = [
      nominatif && ["Liste à vérifier", trouver(["Liste à vérifier"]), "liste"],
      ["Récapitulatif de la commande", trouver(["Récapitulatif", "Tableau des quantités"]), "tableau"],
      [
        "Visuel du fournisseur",
        visuelActuel(r),
        "",
        ["visuel-ajout", "image/png,image/jpeg,image/webp,application/pdf"]
      ],
      ["Feuille de comptage", trouver(["Vérification du colis"]), "comptage"],
      nominatif && ["Liste de distribution", trouver(["Liste de distribution"]), "distribution"],
      voit("compta") && ["Facture", facture, "", ["facture-ajout", "application/pdf"]]
    ].filter(Boolean);
    return (
      '<section class="bloc"><h2>Documents</h2><ul class="liste documents">' +
      lignes
        .map(function (x) {
          var f = x[1];
          var depot = x[3];
          return (
            "<li><span><strong>" +
            x[0] +
            '</strong><br><span class="petit">' +
            (f
              ? "✓ Dans le Drive depuis le " + date(String(f.date).slice(0, 10))
              : depot
                ? "Pas encore déposé par le fournisseur"
                : "Pas encore dans le Drive") +
            '</span></span><span class="boutons">' +
            (depot && modifier
              ? '<label class="bouton bouton--clair">' +
                (f ? "Remplacer" : "Déposer") +
                '<input type="file" class="fichier-cache" id="' +
                depot[0] +
                '" accept="' +
                depot[1] +
                '"></label>'
              : "") +
            (x[2] ? '<button class="bouton bouton--clair" data-doc="' + x[2] + '">Ouvrir</button>' : "") +
            (f && !x[2]
              ? '<button class="bouton bouton--clair" data-ouvrir="' + esc(f.id) + '">Télécharger</button>'
              : "") +
            "</span></li>"
          );
        })
        .join("") +
      '<li><span><strong>Colis Chronopost</strong><br><span class="petit">' +
      (r.suiviColis
        ? "✓ Numéro " + esc(r.groupe.colis) + " noté" + (r.suiviColis.etat ? " · " + esc(r.suiviColis.etat) : "")
        : "Numéro pas encore noté") +
      "</span></span>" +
      (r.suiviColis
        ? '<a class="bouton bouton--clair" target="_blank" rel="noopener" href="' +
          esc(r.suiviColis.lien) +
          '">Suivre</a>'
        : "") +
      "</li></ul>" +
      listeFichiers(r.fichiers) +
      "</section>"
    );
  }

  function infosGroupe(r) {
    var g = r.groupe;
    var four = etat.moi.role === "fournisseur";
    var avis = function (ecrit, lu) {
      return ecrit && lu && ecrit !== lu
        ? ' <span class="pastille pastille--alerte">HelloAsso dit « ' + esc(lu) + " »</span>"
        : "";
    };
    return (
      '<dl class="infos">' +
      [
        ["Classe ou club", esc([g.cible, g.aussi].filter(Boolean).join(" ; "))],
        [
          "Modèle",
          (g.modele || r.tshirts || four ? "" : '<span class="en-retard">Basic ou Organic ? À indiquer.</span> ') +
            esc(r.modeles) +
            avis(g.modele, r.helloasso && r.helloasso.modele)
        ],
        [
          "Couleur",
          (g.couleur ? esc(g.couleur) : '<span class="en-retard">à indiquer</span>') +
            (g.couleur && r.couleurs && !r.tshirts && r.couleurs[g.modele || ""].indexOf(g.couleur) < 0
              ? ' <span class="pastille pastille--alerte">pas dans la fiche' +
                (g.modele ? " " + esc(g.modele) : "") +
                "</span>"
              : "") +
            avis(g.couleur, r.helloasso && r.helloasso.couleurs.length === 1 && r.helloasso.couleurs[0])
        ],
        ["Niveau", four ? "" : esc(r.niveau || "Autres")],
        ["Prix de vente", (r.prix || []).map(euros).join(", ")],
        ["Broderie", esc(g.broderie)],
        [
          "Fournisseur",
          four
            ? ""
            : r.fournisseurs.length
              ? esc(r.fournisseurs.join(", ")) + ' <span class="petit">(voit cette commande)</span>'
              : g.fournisseur
                ? esc(g.fournisseur) + ' <span class="petit">(pas d’accès à l’Espace élus)</span>'
                : ""
        ],
        ["Fin des commandes", date(g.fin_collecte)],
        ["Arrivée estimée", date(g.arrivee)],
        [
          "Colis",
          r.suiviColis
            ? '<a href="' +
              esc(r.suiviColis.lien) +
              '" target="_blank" rel="noopener">Suivre le colis ' +
              esc(g.colis) +
              "</a>" +
              (r.suiviColis.etat ? '<br><span class="petit">' + esc(r.suiviColis.etat) + "</span>" : "")
            : ""
        ],
        ["Visuel validé", esc(g.bat_valide)],
        ["Élu qui suit la commande", esc(g.referent)],
        ["Remarques", g.notes === "Créée automatiquement" ? "" : esc(g.notes)]
      ]
        .filter(function (x) {
          return x[1];
        })
        .map(function (x) {
          return "<dt>" + x[0] + "</dt><dd>" + x[1] + "</dd>";
        })
        .join("") +
      "</dl>"
    );
  }

  /** Informations d'une commande : on ne peut choisir que ce qui existe dans la fiche du fournisseur. */
  function formulaireInfos(r, recharger) {
    var g = r.groupe;
    var champTexte = function (nom, libelle, attributs, aide) {
      return (
        '<div class="champ"><label>' +
        libelle +
        '<input name="' +
        nom +
        '" value="' +
        esc(g[nom]) +
        '"' +
        (attributs || "") +
        "></label>" +
        (aide ? "<small>" + aide + "</small>" : "") +
        "</div>"
      );
    };
    var boite = ouvrirFenetre(
      '<h2>Informations de la commande</h2><form class="pile">' +
        champTexte("nom", "Nom", " required") +
        champTexte("cible", "Classe ou club") +
        '<div class="champ"><label>Niveau<select name="niveau">' +
        optionsDe(r.niveaux, g.niveau, "Automatique" + (g.niveau ? "" : " (" + (r.niveau || "Autres") + ")")) +
        "</select></label></div>" +
        (r.tshirts
          ? '<input type="hidden" name="modele" value="' + esc(g.modele) + '">' + champTexte("couleur", "Couleur")
          : '<div class="champ"><label>Modèle<select name="modele">' +
            optionsDe(["Basic", "Organic"], g.modele, "À indiquer") +
            '</select></label></div><div class="champ"><label>Couleur<select name="couleur"></select></label><small id="aide-couleur"></small></div>') +
        champTexte("fournisseur", "Nom du fournisseur") +
        champTexte(
          "referent",
          "Élu qui suit la commande (mail)",
          ' type="email"',
          "Prévenu par mail : visuel, facture, colis."
        ) +
        champTexte("minimum", "Minimum d’articles", ' type="number" min="0"') +
        '<div class="champ"><label>Remarques<textarea name="notes" rows="3">' +
        esc(g.notes) +
        '</textarea></label></div><div class="actions"><button class="bouton">Enregistrer</button></div></form>'
    );
    var f = $("form", boite);
    if (!r.tshirts) {
      var couleurs = function () {
        var liste = r.couleurs[f.modele.value] || [];
        var garde = f.couleur.value || g.couleur;
        // Une couleur déjà écrite mais absente de la fiche reste affichée tant qu'on ne change pas de modèle.
        var ancienne = garde && liste.indexOf(garde) < 0 && f.modele.value === g.modele ? [garde] : [];
        f.couleur.innerHTML = optionsDe(ancienne.concat(liste), garde, "À indiquer");
        $("#aide-couleur", boite).textContent =
          liste.length + " couleurs possibles" + (f.modele.value ? " en " + f.modele.value : "") + ".";
      };
      f.modele.addEventListener("change", couleurs);
      couleurs();
    }
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var o = { id: g.id, v: g._v };
      ["nom", "cible", "niveau", "modele", "couleur", "fournisseur", "referent", "minimum", "notes"].forEach(
        function (k) {
          o[k] = f[k].value;
        }
      );
      api("merch-infos", o)
        .then(function () {
          fermerFenetre();
          message("Informations enregistrées.", "ok");
          recharger();
        })
        .catch(echec);
    });
  }

  /** Toutes les étapes et toutes les dates au même endroit ; on peut revenir en arrière. */
  function formulaireEtapes(r, recharger) {
    var g = r.groupe;
    var n = Math.max(0, etat.statuts.indexOf(g.statut));
    var aujourdhui = new Date().toLocaleDateString("fr-CA");
    var jourSeul = function (x) {
      return String(x || "").slice(0, 10);
    };
    var plus = {};
    plus[OUVERTE] =
      '<label>Fin des commandes<input type="date" name="fin_collecte" value="' +
      esc(jourSeul(g.fin_collecte)) +
      '"></label>';
    plus[LIVRAISON] =
      '<label>Arrivée prévue<input type="date" name="arrivee" value="' +
      esc(jourSeul(g.arrivee)) +
      '"></label><label>Numéro de colis<input name="colis" autocomplete="off" value="' +
      esc(g.colis) +
      '"></label>';
    var boite = ouvrirFenetre(
      '<h2>Étapes et dates</h2><form class="pile"><p>Choisis l’étape actuelle, en avant ou en arrière. Les élèves la voient avec sa date.</p><ol class="etapes-form">' +
        etat.statuts
          .map(function (s, i) {
            return (
              '<li data-rang="' +
              i +
              '"><label class="etapes-form__nom"><input type="radio" name="statut" value="' +
              esc(s) +
              '"' +
              (i === n ? " checked" : "") +
              "> " +
              esc(nomEtape(s)) +
              '</label><input type="date" data-date="' +
              esc(s) +
              '" max="' +
              aujourdhui +
              '" aria-label="Date : ' +
              esc(nomEtape(s)) +
              '" value="' +
              esc(i <= n ? jourSeul(r.dates[s]) : "") +
              '">' +
              (plus[i] ? '<div class="etapes-form__plus">' + plus[i] + "</div>" : "") +
              "</li>"
            );
          })
          .join("") +
        '</ol><div class="champ champ--case" id="champ-bat" hidden><label><input type="checkbox" name="batValide"> La classe a validé le visuel</label></div>' +
        '<div class="actions"><button class="bouton">Enregistrer</button></div></form>'
    );
    var f = $("form", boite);
    var rang = function () {
      return etat.statuts.indexOf($("input[name=statut]:checked", f).value);
    };
    var suivre = function () {
      var k = rang();
      $$("[data-date]", f).forEach(function (c, i) {
        c.disabled = i > k;
        if (i === k && !c.value) c.value = aujourdhui;
        c.closest("li").classList.toggle("passee", i <= k);
      });
      $("#champ-bat", f).hidden = !(k >= FABRICATION && n < FABRICATION && !g.bat_valide);
    };
    $$("input[name=statut]", f).forEach(function (x) {
      x.addEventListener("change", suivre);
    });
    suivre();
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var dates = {};
      $$("[data-date]", f).forEach(function (c) {
        if (!c.disabled) dates[c.getAttribute("data-date")] = c.value;
      });
      var k = rang();
      api("merch-etapes", {
        id: g.id,
        statut: etat.statuts[k],
        dates: dates,
        fin_collecte: f.fin_collecte.value,
        arrivee: f.arrivee.value,
        colis: f.colis.value,
        batValide: f.batValide.checked
      })
        .then(function (x) {
          fermerFenetre();
          message(
            x.recule ? "La commande est revenue à « " + nomEtape(etat.statuts[k]) + " »." : "Étapes enregistrées.",
            "ok"
          );
          recharger();
          if (k > n) archiverEtape(g.id, k);
        })
        .catch(echec);
    });
  }

  function blocQuantites(r) {
    return (
      '<section class="bloc"><h2>Quantités (' +
      r.total +
      " article" +
      (r.total > 1 ? "s" : "") +
      ")</h2>" +
      (r.total < r.minimum && etat.moi.role !== "fournisseur"
        ? '<p class="alerte alerte--moyenne">Minimum de ' + r.minimum + " articles pas encore atteint.</p>"
        : "") +
      tableQuantites(r.quantites) +
      "</section>"
    );
  }

  /* ------------------------------------------------------------------ visuel, factures, fichiers */

  function visuelActuel(r) {
    return r.fichiers.filter(function (f) {
      return f.type === "visuel" && f.statut !== "remplacé";
    })[0];
  }

  function champFichier(id, accepte, texte) {
    return (
      '<div class="champ"><label for="' +
      id +
      '">' +
      esc(texte) +
      '</label><input type="file" id="' +
      id +
      '" accept="' +
      accepte +
      '"></div>'
    );
  }

  /** Le visuel du fournisseur : on le voit, on l'envoie à la classe, on le valide ou on demande une correction. */
  function blocVisuel(r, modifier) {
    var f = visuelActuel(r);
    var n = etat.statuts.indexOf(r.groupe.statut);
    if (!f && (n < VISUEL - 1 || n > FABRICATION)) return "";
    return (
      '<section class="bloc"><h2>Visuel du fournisseur' +
      (f
        ? ' <span class="pastille' +
          (f.statut === "à refaire" ? " pastille--alerte" : "") +
          '">' +
          esc(f.statut) +
          "</span>"
        : "") +
      "</h2>" +
      (f
        ? '<div class="visuel" id="visuel" data-fichier="' +
          esc(f.id) +
          '"></div>' +
          (f.commentaire ? "<p>Demande de correction : " + esc(f.commentaire) + "</p>" : "") +
          '<div class="boutons"><button class="bouton bouton--clair" id="visuel-partager">Envoyer à la classe</button>' +
          (modifier && f.statut !== "validé"
            ? '<button class="bouton" id="visuel-oui">Valider le visuel</button><button class="bouton bouton--clair" id="visuel-non">Demander une correction</button>'
            : "") +
          "</div>"
        : '<p class="note">Pas encore déposé par le fournisseur : tu recevras un mail. Tu l’as reçu autrement ? Dépose-le dans « Documents ».</p>') +
      "</section>"
    );
  }

  function listeFichiers(fichiers) {
    var liste = fichiers.filter(function (f) {
      return f.type !== "visuel" || f.statut === "remplacé";
    });
    if (!liste.length) return "";
    var noms = { visuel: "Ancien visuel", facture: "Facture", document: "Document" };
    return (
      '<details class="replie"><summary>Fichiers gardés (' +
      liste.length +
      ')</summary><ul class="liste petit">' +
      liste
        .map(function (f) {
          return (
            "<li><span>" +
            noms[f.type] +
            " · " +
            esc(f.nom) +
            " · " +
            date(f.date) +
            '</span><button class="lien" data-ouvrir="' +
            esc(f.id) +
            '">Télécharger</button></li>'
          );
        })
        .join("") +
      "</ul></details>"
    );
  }

  function montrerVisuel(zone, mot) {
    if (!zone) return Promise.resolve(null);
    zone.innerHTML = '<p class="note">Chargement du visuel…</p>';
    return api("fichier-lire", { id: zone.getAttribute("data-fichier") })
      .then(function (r) {
        var fichier = enFichier(r);
        if (/^image\//.test(r.mime)) {
          zone.innerHTML = '<img alt="Visuel du fournisseur">';
          $("img", zone).src = "data:" + r.mime + ";base64," + r.donnees;
        } else {
          zone.innerHTML = '<button class="lien">' + esc(mot || "Ouvrir le visuel (PDF)") + "</button>";
          $("button", zone).addEventListener("click", function () {
            telechargerBlob(fichier, r.nom);
          });
        }
        return fichier;
      })
      .catch(function (e) {
        zone.innerHTML = '<p class="note">' + esc(e.message) + "</p>";
        return null;
      });
  }

  function brancherFichiers(v, r, recharger) {
    var fichier = null;
    montrerVisuel($("#visuel", v)).then(function (f) {
      fichier = f;
    });
    $$("[data-ouvrir]", v).forEach(function (b) {
      b.addEventListener("click", function () {
        telechargerDuDrive(b.getAttribute("data-ouvrir"));
      });
    });
    var f = visuelActuel(r);
    var partager = $("#visuel-partager", v);
    if (partager)
      partager.addEventListener("click", function () {
        if (!fichier) return message("Le visuel est encore en train de charger.");
        envoyerSurWhatsApp(
          fichier,
          "👕 " +
            r.groupe.nom +
            " : voici le visuel du fournisseur. Dites-nous si tout est bon, ou ce qu’il faut changer."
        );
      });
    var oui = $("#visuel-oui", v);
    if (oui)
      oui.addEventListener("click", function () {
        confirmer(
          "Valider le visuel ?",
          "La classe est d’accord. Le fournisseur reçoit un mail et peut lancer la fabrication.",
          "Valider",
          function () {
            api("visuel-avis", { id: f.id, valide: true })
              .then(function () {
                fermerFenetre();
                message("Visuel validé, le fournisseur est prévenu.", "ok");
                recharger();
              })
              .catch(echec);
          }
        );
      });
    var non = $("#visuel-non", v);
    if (non)
      non.addEventListener("click", function () {
        var boite = ouvrirFenetre(
          '<h2>Demander une correction</h2><form class="pile"><div class="champ"><label>Que faut-il changer ?<textarea name="texte" rows="4" required placeholder="Le logo est trop petit, il devrait être sur le cœur."></textarea></label></div><div class="actions"><button class="bouton">Envoyer au fournisseur</button></div></form>'
        );
        $("form", boite).addEventListener("submit", function (ev) {
          ev.preventDefault();
          api("visuel-avis", { id: f.id, valide: false, commentaire: ev.target.texte.value })
            .then(function () {
              fermerFenetre();
              message("Demande envoyée au fournisseur.", "ok");
              recharger();
            })
            .catch(echec);
        });
      });
    [
      ["visuel-ajout", "visuel", "Visuel déposé."],
      ["facture-ajout", "facture", "Facture déposée."]
    ].forEach(function (x) {
      var champ = $("#" + x[0], v);
      if (!champ) return;
      champ.addEventListener("change", function () {
        if (!champ.files[0]) return;
        champ.disabled = true;
        lireLocal(champ.files[0])
          .then(function (d) {
            message("Envoi du fichier…");
            return api("fichier-envoyer", { groupe: r.groupe.id, type: x[1], donnees: d });
          })
          .then(function () {
            message(x[2], "ok");
            recharger();
          })
          .catch(function (e) {
            champ.disabled = false;
            champ.value = "";
            echec(e);
          });
      });
    });
  }

  /* ------------------------------------------------------------------ espace du fournisseur */

  function pageFournisseur(r) {
    var g = r.groupe;
    var n = Math.max(0, etat.statuts.indexOf(g.statut));
    var f = visuelActuel(r);
    var valide = !!g.bat_valide;
    var recharger = function () {
      pageGroupe(g.id);
    };
    var factures = r.fichiers.filter(function (x) {
      return x.type === "facture";
    });
    var aFaire =
      n < VISUEL - 1
        ? "<p><strong>En attente de la MDL.</strong> Vous recevrez le récapitulatif définitif quand les commandes seront closes.</p>"
        : n < FABRICATION && !f
          ? "<p><strong>À vous : déposez le visuel.</strong> La MDL le montre à la classe, puis le valide.</p>"
          : n < FABRICATION && f.statut === "à refaire"
            ? "<p><strong>À vous : le visuel est à corriger.</strong> " + esc(f.commentaire) + "</p>"
            : n < FABRICATION && !valide
              ? "<p><strong>La MDL regarde votre visuel.</strong> Vous recevrez un mail dès qu’il sera validé.</p>"
              : n < FABRICATION
                ? '<p><strong>Visuel validé.</strong> La fabrication peut commencer.</p><button class="bouton" id="f-fabrication">Fabrication lancée</button>'
                : n === FABRICATION
                  ? '<p><strong>En fabrication.</strong> Au moment de l’envoi, indiquez le numéro de colis.</p><button class="bouton" id="f-livraison">Colis envoyé</button>'
                  : n === LIVRAISON
                    ? '<p><strong>En livraison.</strong></p><button class="bouton bouton--clair" id="f-colis">Changer le numéro de colis</button>'
                    : "<p><strong>Commande livrée.</strong> Merci !</p>";
    var v = vue(
      '<p><a href="#/merch">← Vos commandes</a></p>' +
        titre(g.nom, pastilleStatut(g)) +
        '<section class="bloc bloc--action">' +
        aFaire +
        "</section>" +
        '<section class="bloc"><h2>Avancement</h2>' +
        frise(r, n) +
        "</section>" +
        '<div class="grille">' +
        blocQuantites(r) +
        '<section class="bloc"><h2>Le pull</h2>' +
        infosGroupe(r) +
        galerie(r.images) +
        '<button class="bouton bouton--clair" data-doc="tableau">Télécharger le récapitulatif</button></section></div>' +
        '<section class="bloc"><h2>Visuel' +
        (f
          ? ' <span class="pastille' +
            (f.statut === "à refaire" ? " pastille--alerte" : "") +
            '">' +
            esc(f.statut) +
            "</span>"
          : "") +
        "</h2>" +
        (f ? '<div class="visuel" id="visuel" data-fichier="' + esc(f.id) + '"></div>' : "") +
        (n < FABRICATION
          ? champFichier(
              "visuel-ajout",
              "image/png,image/jpeg,image/webp,application/pdf",
              f ? "Déposer une nouvelle version" : "Déposer le visuel (image ou PDF, 4 Mo au plus)"
            )
          : "") +
        "</section>" +
        '<section class="bloc"><h2>Facture</h2>' +
        (factures.length
          ? '<ul class="liste">' +
            factures
              .map(function (x) {
                return (
                  "<li><span>" +
                  esc(x.nom) +
                  " · " +
                  date(x.date) +
                  '</span><button class="lien" data-ouvrir="' +
                  esc(x.id) +
                  '">Télécharger</button></li>'
                );
              })
              .join("") +
            "</ul>"
          : "") +
        champFichier("facture-ajout", "application/pdf", "Déposer la facture (PDF)") +
        "</section>"
    );
    brancherFichiers(v, r, recharger);
    $("[data-doc]", v).addEventListener("click", function () {
      ouvrirDocument("tableau", r);
    });
    var fab = $("#f-fabrication", v);
    if (fab)
      fab.addEventListener("click", function () {
        api("merch-statut", { id: g.id, statut: etat.statuts[FABRICATION] })
          .then(function () {
            message("C’est noté : en fabrication.", "ok");
            recharger();
          })
          .catch(echec);
      });
    var liv = $("#f-livraison", v);
    if (liv)
      liv.addEventListener("click", function () {
        formulaireEtape(g, etat.statuts[LIVRAISON], r);
      });
    var col = $("#f-colis", v);
    if (col)
      col.addEventListener("click", function () {
        formulaireColis(g, recharger);
      });
  }

  var CHAMP_COLIS =
    '<div class="champ"><label>Numéro de colis Chronopost<input name="colis" autocomplete="off" placeholder="XY123456789FR, ou le lien de suivi"></label></div>';

  function formulaireColis(g, apres) {
    var boite = ouvrirFenetre(
      '<h2>Numéro de colis</h2><form class="pile">' +
        CHAMP_COLIS +
        '<div class="champ"><label>Arrivée estimée<input type="date" name="arrivee" value="' +
        esc(String(g.arrivee || "").slice(0, 10)) +
        '"></label></div><div class="actions"><button class="bouton">Enregistrer</button></div></form>'
    );
    $("[name=colis]", boite).value = g.colis || "";
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      api("merch-colis", { id: g.id, colis: ev.target.colis.value, arrivee: ev.target.arrivee.value })
        .then(function () {
          fermerFenetre();
          message("Colis enregistré.", "ok");
          apres();
        })
        .catch(echec);
    });
  }

  /* ------------------------------------------------------------------ articles : distribution et corrections */

  function blocArticles(r, modifier) {
    return (
      '<section class="bloc"><h2>Articles et distribution</h2><div class="barre"><input type="search" id="q-article" placeholder="Nom de l’élève" aria-label="Rechercher un élève">' +
      (modifier ? '<button class="bouton bouton--clair" id="choisir">Déplacer des articles</button>' : "") +
      '</div><div class="selection" id="selection-articles" hidden><strong id="n-articles"></strong><span class="boutons"><button class="bouton bouton--clair" id="tous-articles">Tout choisir</button><button class="bouton" id="deplacer-articles">Déplacer</button><button class="bouton bouton--clair" id="fin-choix">Terminer</button></span></div>' +
      '<p class="note" id="aide-articles">Coche un article quand l’élève l’a récupéré. <button class="lien" id="tout-voir" hidden>Revoir toute la liste</button></p><ul class="liste distribution">' +
      (r.articles
        .map(function (a) {
          return (
            '<li data-article="' +
            a._ligne +
            '" data-adhesion="' +
            (a.adherent || a.statut === "Remboursé" ? "" : "1") +
            '" data-probleme="' +
            (a.probleme ? "1" : "") +
            '"><label><input type="checkbox" class="choix-article" data-choix="' +
            a._ligne +
            '" hidden><input type="checkbox" data-recup="' +
            a._ligne +
            '"' +
            (a.recupere ? " checked" : "") +
            (modifier ? "" : " disabled") +
            "> <strong>" +
            esc(a.eleve || a.email) +
            "</strong> · " +
            esc([a.produit, a.modele, a.coupe, a.taille].filter(Boolean).join(" · ")) +
            "</label>" +
            (a.probleme ? ' <span class="pastille pastille--alerte">' + esc(a.probleme) + "</span>" : "") +
            (a.famille
              ? ' <span class="pastille">' + esc(a.famille) + "</span>"
              : a.code_promo
                ? ' <span class="pastille">code promo</span>'
                : "") +
            (a.statut === "Remboursé" ? ' <span class="pastille pastille--alerte">remboursé</span>' : "") +
            (a.adherent ? "" : ' <span class="pastille pastille--alerte">pas adhérent</span>') +
            (modifier
              ? '<span class="distribution__actions">' +
                (a.adherent
                  ? ""
                  : '<button class="lien petit" data-adherent="' + a._ligne + '">relier à une adhésion</button>') +
                '<button class="lien petit" data-corriger="' +
                a._ligne +
                '">corriger la taille</button></span>'
              : "") +
            "</li>"
          );
        })
        .join("") || '<li class="vide">Aucun article dans cette commande.</li>') +
      "</ul></section>"
    );
  }

  function brancherArticles(v, r, recharger) {
    var g = r.groupe;
    $$("[data-recup]", v).forEach(function (c) {
      c.addEventListener("change", function () {
        api("merch-recupere", { ligne: c.getAttribute("data-recup"), recupere: c.checked })
          .then(function (x) {
            message(x.restants ? x.restants + " article(s) encore à distribuer." : "Tout est distribué !", "ok");
          })
          .catch(function (e) {
            c.checked = !c.checked;
            echec(e);
          });
      });
    });
    $$("[data-corriger]", v).forEach(function (b) {
      b.addEventListener("click", function () {
        corrigerArticle(
          r.articles.filter(function (a) {
            return String(a._ligne) === b.getAttribute("data-corriger");
          })[0],
          r
        );
      });
    });
    $$("[data-adherent]", v).forEach(function (b) {
      b.addEventListener("click", function () {
        relierAdhesion(
          r.articles.filter(function (a) {
            return String(a._ligne) === b.getAttribute("data-adherent");
          })[0],
          g,
          recharger
        );
      });
    });
    $$("[data-montrer]", v).forEach(function (b) {
      b.addEventListener("click", function () {
        $$(".distribution li", v).forEach(function (li) {
          li.hidden = !li.getAttribute("data-" + b.getAttribute("data-montrer"));
        });
        $("#tout-voir", v).hidden = false;
        $("#q-article", v).closest("section").scrollIntoView({ behavior: "smooth" });
      });
    });
    $("#tout-voir", v).addEventListener("click", function () {
      this.hidden = true;
      $$(".distribution li", v).forEach(function (li) {
        li.hidden = false;
      });
    });
    $("#q-article", v).addEventListener("input", function () {
      var t = this.value.toLowerCase();
      $$(".distribution li", v).forEach(function (li) {
        li.hidden = t && li.textContent.toLowerCase().indexOf(t) < 0;
      });
    });
    var choisir = $("#choisir", v);
    if (!choisir) return;
    var cases = $$("[data-choix]", v);
    var choisis = function () {
      return cases
        .filter(function (c) {
          return c.checked;
        })
        .map(function (c) {
          return Number(c.getAttribute("data-choix"));
        });
    };
    var compter = function () {
      var n = choisis().length;
      $("#n-articles", v).textContent = n ? n + " article(s) choisi(s)" : "Coche les articles à déplacer";
      $("#deplacer-articles", v).disabled = !n;
    };
    var mode = function (actif) {
      $("#selection-articles", v).hidden = !actif;
      choisir.hidden = actif;
      $("#aide-articles", v).hidden = actif;
      cases.forEach(function (c) {
        c.hidden = !actif;
        c.checked = false;
      });
      $$("[data-recup]", v).forEach(function (c) {
        c.hidden = actif;
      });
      compter();
    };
    choisir.addEventListener("click", function () {
      mode(true);
    });
    $("#fin-choix", v).addEventListener("click", function () {
      mode(false);
    });
    $("#tous-articles", v).addEventListener("click", function () {
      cases.forEach(function (c) {
        if (!c.closest("li").hidden) c.checked = true;
      });
      compter();
    });
    cases.forEach(function (c) {
      c.addEventListener("change", compter);
    });
    $("#deplacer-articles", v).addEventListener("click", function () {
      deplacerArticles(choisis(), g, recharger);
    });
  }

  function autresGroupes(g) {
    return api("merch", { annee: g.annee }).then(function (r) {
      return r.groupes
        .filter(function (x) {
          return x.id !== g.id;
        })
        .sort(function (a, b) {
          return a.nom.localeCompare(b.nom, "fr", { numeric: true });
        });
    });
  }

  function optionsGroupes(groupes, choisi) {
    return groupes
      .map(function (x) {
        return (
          '<option value="' + esc(x.id) + '"' + (x.id === choisi ? " selected" : "") + ">" + esc(x.nom) + "</option>"
        );
      })
      .join("");
  }

  /** Déplace les articles choisis : autre commande, nouvelle commande, ou « à rattacher ». */
  function deplacerArticles(lignes, g, recharger) {
    autresGroupes(g)
      .then(function (autres) {
        var boite = ouvrirFenetre(
          "<h2>Déplacer " +
            lignes.length +
            ' article(s)</h2><form class="pile"><div class="champ"><label>Vers<select name="groupe">' +
            optionsGroupes(autres) +
            '<option value="+">+ Nouvelle commande…</option><option value="-">Sortir de toute commande</option></select></label></div>' +
            '<div class="champ" id="champ-nouveau" hidden><label>Nom de la nouvelle commande<input name="nouveau" placeholder="PCSI 2"></label></div>' +
            '<p class="note" id="aide-sortir" hidden>Les articles sortis ne seront plus rangés automatiquement : ils attendent dans « À rattacher ».</p>' +
            '<div class="actions"><button class="bouton">Déplacer</button></div></form>'
        );
        var choix = $("[name=groupe]", boite);
        var suivre = function () {
          $("#champ-nouveau", boite).hidden = choix.value !== "+";
          $("#aide-sortir", boite).hidden = choix.value !== "-";
        };
        choix.addEventListener("change", suivre);
        suivre();
        $("form", boite).addEventListener("submit", function (ev) {
          ev.preventDefault();
          var nouveau = ev.target.nouveau.value.trim();
          if (choix.value === "+" && !nouveau) return message("Donne un nom à la nouvelle commande.", "erreur");
          api("merch-ranger", {
            lignes: lignes,
            groupe: /^[+-]$/.test(choix.value) ? "" : choix.value,
            nouveau: choix.value === "+" ? nouveau : ""
          })
            .then(function (x) {
              fermerFenetre();
              recharger();
              messageAnnulable(x.n + " article(s) déplacé(s).", x.annuler, recharger);
            })
            .catch(echec);
        });
      })
      .catch(echec);
  }

  function brancherCorrections(v, r, recharger) {
    var g = r.groupe;
    $("#fusion-groupe", v).addEventListener("click", function () {
      autresGroupes(g)
        .then(function (autres) {
          if (!autres.length) return message("Il n’y a pas d’autre commande cette année.", "erreur");
          var boite = ouvrirFenetre(
            "<h2>Réunir « " +
              esc(g.nom) +
              ' » avec une autre</h2><form class="pile"><p>Les articles rejoignent la commande choisie, et « ' +
              esc(g.nom) +
              ' » disparaît.</p><div class="champ"><label>Commande à garder<select name="vers">' +
              optionsGroupes(autres) +
              '</select></label></div><div class="actions"><button class="bouton">Réunir</button></div></form>'
          );
          $("form", boite).addEventListener("submit", function (ev) {
            ev.preventDefault();
            api("merch-fusionner", { de: [g.id], vers: ev.target.vers.value })
              .then(function (x) {
                fermerFenetre();
                location.hash = "#/merch/" + encodeURIComponent(x.groupe);
                messageAnnulable("Commandes réunies, " + x.n + " article(s) déplacé(s).", x.annuler, function () {
                  location.hash = "#/merch/" + encodeURIComponent(g.id);
                });
              })
              .catch(echec);
          });
        })
        .catch(echec);
    });
    $("#supprimer-groupe", v).addEventListener("click", function () {
      confirmer(
        "Supprimer « " + g.nom + " » ?",
        "Seulement possible si elle ne contient aucun article.",
        "Supprimer",
        function () {
          api("merch-supprimer", { id: g.id })
            .then(function (x) {
              fermerFenetre();
              location.hash = "#/merch";
              messageAnnulable("Commande supprimée.", x.annuler, function () {
                location.hash = "#/merch/" + encodeURIComponent(g.id);
              });
            })
            .catch(echec);
        },
        true
      );
    });
    $("#reclasser", v).addEventListener("click", function () {
      api("merch-reclasser", { id: g.id })
        .then(function (a) {
          if (!a.vers.length && !a.inconnus) return message("Tout est déjà bien rangé dans cette commande.", "ok");
          var boite = ouvrirFenetre(
            '<h2>Ranger à nouveau</h2><p>Voici ce qui va se passer :</p><ul class="liste">' +
              a.vers
                .map(function (x) {
                  return (
                    "<li><span>" +
                    esc(x.nom) +
                    (x.nouvelle ? ' <span class="pastille">nouvelle</span>' : "") +
                    "</span><strong>" +
                    x.n +
                    " article(s)</strong></li>"
                  );
                })
                .join("") +
              (a.inconnus
                ? "<li><span>À rattacher (classe inconnue)</span><strong>" + a.inconnus + " article(s)</strong></li>"
                : "") +
              (a.restent ? "<li><span>Restent ici</span><strong>" + a.restent + " article(s)</strong></li>" : "") +
              '</ul><div class="actions"><button class="bouton" id="oui">Ranger</button></div>'
          );
          $("#oui", boite).addEventListener("click", function () {
            api("merch-reclasser", { id: g.id, appliquer: true })
              .then(function (x) {
                fermerFenetre();
                recharger();
                messageAnnulable(x.n + " article(s) rangé(s).", x.annuler, recharger);
              })
              .catch(echec);
          });
        })
        .catch(echec);
    });
  }

  /** Quantités par logo, type et coupe (en lignes) et par taille (en colonnes), comme la feuille de comptage. */
  function grilleQuantites(quantites) {
    var ordre = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"];
    var tailles = ordre.filter(function (x) {
      return (
        ["XS", "S", "M", "L", "XL", "XXL"].indexOf(x) >= 0 ||
        quantites.some(function (q) {
          return q.taille === x;
        })
      );
    });
    quantites.forEach(function (q) {
      if (tailles.indexOf(q.taille) < 0) tailles.push(q.taille);
    });
    var lignes = [];
    var parCle = {};
    quantites.forEach(function (q) {
      var k = [q.logo, q.type, q.coupe].join("|");
      if (!parCle[k]) {
        parCle[k] = { cle: k, nom: [q.type, q.coupe, q.logo].filter(Boolean).join(" · "), n: {}, total: 0 };
        lignes.push(parCle[k]);
      }
      parCle[k].n[q.taille] = (parCle[k].n[q.taille] || 0) + q.n;
      parCle[k].total += q.n;
    });
    lignes.sort(function (a, b) {
      return a.cle.localeCompare(b.cle);
    });
    return {
      tailles: tailles,
      lignes: lignes,
      total: lignes.reduce(function (s, l) {
        return s + l.total;
      }, 0)
    };
  }

  function tableQuantites(quantites) {
    if (!quantites.length) return '<p class="note">Aucun article rattaché.</p>';
    var g = grilleQuantites(quantites);
    return (
      '<table class="table table--quantites"><thead><tr><th>Article</th>' +
      g.tailles
        .map(function (x) {
          return "<th>" + esc(x) + "</th>";
        })
        .join("") +
      "<th>Total</th></tr></thead><tbody>" +
      g.lignes
        .map(function (l) {
          return (
            "<tr><td>" +
            esc(l.nom) +
            "</td>" +
            g.tailles
              .map(function (x) {
                return "<td>" + (l.n[x] || "") + "</td>";
              })
              .join("") +
            "<td><strong>" +
            l.total +
            "</strong></td></tr>"
          );
        })
        .join("") +
      "</tbody></table>"
    );
  }

  function galerie(images) {
    if (!images || !images.length) return "";
    return (
      '<div class="galerie">' +
      images
        .map(function (x) {
          return (
            '<a href="' +
            esc(x.image) +
            '" target="_blank" rel="noopener"><img loading="lazy" src="' +
            esc(x.image) +
            '" alt="' +
            esc(x.nom) +
            '"></a>'
          );
        })
        .join("") +
      "</div>"
    );
  }

  /** Corrige un article : seules les tailles et les coupes qui existent pour ce modèle et cette couleur sont proposées. */
  function corrigerArticle(a, r) {
    if (!a) return;
    var g = r.groupe;
    var possible = r.choix[a.type] || { tailles: [], coupes: [] };
    var choix = function (nom, libelle, liste, v) {
      var connue = !v || liste.indexOf(v) >= 0;
      return (
        '<div class="champ"><label>' +
        libelle +
        '<select name="' +
        nom +
        '">' +
        (connue ? "" : '<option value="' + esc(v) + '" selected>' + esc(v) + " (n’existe pas)</option>") +
        optionsDe(liste, v, v ? undefined : "—") +
        "</select></label></div>"
      );
    };
    var boite = ouvrirFenetre(
      "<h2>Corriger l’article de " +
        esc(a.eleve || a.email) +
        '</h2><form class="pile"><p>' +
        esc([a.produit, g.modele, g.couleur].filter(Boolean).join(" · ")) +
        "</p>" +
        (a.probleme ? '<p class="alerte alerte--haute">À corriger : ' + esc(a.probleme) + ".</p>" : "") +
        choix("taille", "Taille", possible.tailles, a.taille) +
        choix("coupe", "Coupe", possible.coupes, a.vue || "Unisexe") +
        choix("modele", "Logo", ["Avec logo", "Sans logo"], a.modele) +
        (a.lie
          ? '<p class="petit">Commande reliée à la main à une adhésion. <button type="button" class="lien" id="changer-lien">Changer ou retirer ce lien</button></p>'
          : "") +
        '<p class="note">HelloAsso ne change pas : la correction vaut pour l’Espace élus et l’espace de l’élève.</p>' +
        '<div class="actions"><button class="bouton">Enregistrer</button></div></form>'
    );
    var changer = $("#changer-lien", boite);
    if (changer)
      changer.addEventListener("click", function () {
        relierAdhesion(a, g, function () {
          pageGroupe(g.id);
        });
      });
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target;
      api("merch-article", { ligne: a._ligne, taille: f.taille.value, coupe: f.coupe.value, modele: f.modele.value })
        .then(function () {
          fermerFenetre();
          message("Article corrigé.", "ok");
          pageGroupe(g.id);
        })
        .catch(echec);
    });
  }

  /** Un acheteur « pas adhérent » a souvent adhéré avec un autre mail ou un nom écrit autrement : on le relie. */
  function relierAdhesion(a, g, recharger) {
    api("merch-adhesions", { id: g.id })
      .then(function (r) {
        var simple = function (x) {
          return String(x || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
        };
        var mots = simple(a.eleve)
          .split(/[^a-z]+/)
          .filter(function (x) {
            return x.length > 2;
          });
        var boite = ouvrirFenetre(
          "<h2>Adhésion de " +
            esc(a.eleve || a.email) +
            "</h2><p>Cherche l’élève dans les adhérents " +
            esc(g.annee) +
            '. La commande apparaîtra aussi dans son espace.</p><input type="search" id="q-adhesion" placeholder="Nom, prénom ou classe" aria-label="Rechercher un adhérent"><ul class="liste" id="adhesions"></ul>' +
            (a.lie ? '<p><button class="lien" id="delier">Retirer le lien actuel</button></p>' : "")
        );
        var relier = function (numero, texte) {
          api("merch-lier", { ligne: a._ligne, numero: numero })
            .then(function () {
              fermerFenetre();
              message(texte, "ok");
              recharger();
            })
            .catch(echec);
        };
        var chercher = function () {
          var q = simple($("#q-adhesion", boite).value).split(/\s+/).filter(Boolean);
          var trouves = r.adherents
            .filter(function (m) {
              var t = simple(m.slice(1).join(" "));
              return q.length
                ? q.every(function (x) {
                    return t.indexOf(x) >= 0;
                  })
                : mots.some(function (x) {
                    return t.indexOf(x) >= 0;
                  });
            })
            .slice(0, 12);
          $("#adhesions", boite).innerHTML =
            trouves
              .map(function (m) {
                return (
                  "<li><span><strong>" +
                  esc([m[1], m[2]].join(" ")) +
                  "</strong> · " +
                  esc(m[3] || "classe inconnue") +
                  '</span><button class="bouton bouton--clair" data-numero="' +
                  esc(m[0]) +
                  '">C’est cet élève</button></li>'
                );
              })
              .join("") ||
            '<li class="vide">' +
              (q.length ? "Aucun adhérent trouvé." : "Aucun nom proche : cherche ci-dessus.") +
              "</li>";
          $$("[data-numero]", boite).forEach(function (b) {
            b.addEventListener("click", function () {
              relier(b.getAttribute("data-numero"), "Commande reliée à l’adhésion.");
            });
          });
        };
        $("#q-adhesion", boite).addEventListener("input", chercher);
        chercher();
        if (a.lie)
          $("#delier", boite).addEventListener("click", function () {
            relier("", "Lien retiré.");
          });
      })
      .catch(echec);
  }

  /* ------------------------------------------------------------------ comptage d'un carton */

  function dernierComptage(comptages) {
    var c = (comptages || [])[(comptages || []).length - 1];
    if (!c) return "";
    return (
      '<div class="alerte ' +
      (c.resultat === "conforme" ? "alerte--bonne" : "alerte--haute") +
      '"><strong>Comptage du ' +
      date(c.date) +
      " : " +
      esc(c.resultat === "conforme" ? "tout est là (" + c.total + " articles)" : "des écarts") +
      "</strong>" +
      (c.ecarts ? '<br><span class="lignes-texte">' + esc(c.ecarts) + "</span>" : "") +
      '<br><span class="petit">' +
      esc(c.par) +
      "</span></div>"
    );
  }

  function brouillonComptage(id, valeur) {
    var cle = "mdl-comptage-" + id;
    try {
      if (valeur === undefined) return JSON.parse(localStorage.getItem(cle) || "null");
      if (valeur) localStorage.setItem(cle, JSON.stringify(valeur));
      else localStorage.removeItem(cle);
    } catch (e) {
      /* pas de mémoire : le comptage vit le temps de la page */
    }
    return null;
  }

  /** Comptage au doigt. Les quantités attendues restent cachées jusqu'à la fin. */
  function pageComptage(id) {
    api("merch-groupe", { id: id })
      .then(function (r) {
        var g = r.groupe;
        var etatC = brouillonComptage(id) || { compte: {}, lignes: [] };
        var compte = etatC.compte;
        var lignes = r.grille.lignes.concat(etatC.lignes);
        var tailles = r.grille.tailles;
        var total = function () {
          return Object.keys(compte).reduce(function (s, k) {
            return s + compte[k];
          }, 0);
        };
        var garder = function () {
          brouillonComptage(id, { compte: compte, lignes: etatC.lignes });
        };
        var dessiner = function () {
          var v = vue(
            '<p><a href="#/merch/' +
              encodeURIComponent(id) +
              '">← ' +
              esc(g.nom) +
              "</a></p>" +
              titre("Compter le carton") +
              '<p class="note">Touche une taille à chaque article sorti du carton. Les quantités commandées sont cachées pour ne pas influencer le comptage ; tu les verras à la fin. Le comptage reste sur cet appareil si tu fermes la page.</p>' +
              lignes
                .map(function (l, i) {
                  return (
                    '<section class="bloc compteur"><h2>' +
                    esc(l.type) +
                    ' <span class="pastille">' +
                    esc(l.coupe) +
                    "</span>" +
                    (l.logo ? ' <span class="pastille pastille--alerte">' + esc(l.logo) + "</span>" : "") +
                    '</h2><div class="compteur__tailles">' +
                    tailles
                      .map(function (t) {
                        var k = [l.logo, l.type, l.coupe, t].join("|");
                        return (
                          '<div class="compteur__case"><button type="button" class="compteur__plus' +
                          (compte[k] ? " plein" : "") +
                          '" data-plus="' +
                          esc(k) +
                          '" aria-label="Ajouter un ' +
                          esc([l.type, l.coupe, l.logo, "taille " + t].filter(Boolean).join(", ")) +
                          '"><span>' +
                          esc(t) +
                          "</span><strong>" +
                          (compte[k] || 0) +
                          '</strong></button><button type="button" class="compteur__moins" data-moins="' +
                          esc(k) +
                          '" aria-label="Retirer un">−</button></div>'
                        );
                      })
                      .join("") +
                    '</div><p class="petit">Total de la ligne : <strong data-ligne-total="' +
                    i +
                    '"></strong></p></section>'
                  );
                })
                .join("") +
              '<p><button class="lien" id="autre-ligne">Il y a un article d’un autre type dans le carton</button></p>' +
              '<div class="compteur__pied"><span><strong id="total-comptage"></strong> article(s)</span>' +
              '<button class="lien lien--clair" id="vider-comptage">Recommencer</button><button class="bouton bouton--clair" id="finir-comptage">Terminer</button></div>'
          );
          var majTotaux = function () {
            $("#total-comptage", v).textContent = total();
            $$("[data-ligne-total]", v).forEach(function (x) {
              var l = lignes[Number(x.getAttribute("data-ligne-total"))];
              x.textContent = tailles.reduce(function (s, t) {
                return s + (compte[[l.logo, l.type, l.coupe, t].join("|")] || 0);
              }, 0);
            });
          };
          majTotaux();
          var changer = function (k, n) {
            compte[k] = Math.max(0, (compte[k] || 0) + n);
            if (!compte[k]) delete compte[k];
            garder();
            $$("[data-plus]", v).forEach(function (b) {
              if (b.getAttribute("data-plus") !== k) return;
              $("strong", b).textContent = compte[k] || 0;
              b.classList.toggle("plein", !!compte[k]);
            });
            majTotaux();
            if (navigator.vibrate) navigator.vibrate(n > 0 ? 15 : [10, 40, 10]);
          };
          $$("[data-plus]", v).forEach(function (b) {
            b.addEventListener("click", function () {
              changer(b.getAttribute("data-plus"), 1);
            });
          });
          $$("[data-moins]", v).forEach(function (b) {
            b.addEventListener("click", function () {
              changer(b.getAttribute("data-moins"), -1);
            });
          });
          $("#autre-ligne", v).addEventListener("click", ajouterLigne);
          $("#vider-comptage", v).addEventListener("click", function () {
            if (total() && !window.confirm("Remettre tous les compteurs à zéro ?")) return;
            compte = {};
            etatC.lignes = [];
            lignes = r.grille.lignes.slice();
            brouillonComptage(id, null);
            dessiner();
          });
          $("#finir-comptage", v).addEventListener("click", function () {
            var b = this;
            if (!total()) return message("Compte au moins un article.", "erreur");
            b.disabled = true;
            api("merch-comptage", { id: id, compte: compte })
              .then(function (x) {
                brouillonComptage(id, null);
                resultatComptage(g, x);
              })
              .catch(function (e) {
                b.disabled = false;
                echec(e);
              });
          });
        };
        var ajouterLigne = function () {
          var liste = function (nom, libelle, valeurs) {
            return (
              '<div class="champ"><label>' +
              libelle +
              '<select name="' +
              nom +
              '">' +
              valeurs
                .map(function (x) {
                  return '<option value="' + esc(x) + '">' + esc(x || "—") + "</option>";
                })
                .join("") +
              "</select></label></div>"
            );
          };
          var boite = ouvrirFenetre(
            '<h2>Autre type d’article</h2><form class="pile">' +
              liste("type", "Type", ["Avec capuche", "Sans capuche", "T-shirt", "Pull"]) +
              liste("coupe", "Coupe", ["Homme", "Femme", "Unisexe"]) +
              liste("logo", "Logo", ["Avec logo", "Sans logo", ""]) +
              '<div class="actions"><button class="bouton">Ajouter la ligne</button></div></form>'
          );
          $("form", boite).addEventListener("submit", function (ev) {
            ev.preventDefault();
            var l = { type: ev.target.type.value, coupe: ev.target.coupe.value, logo: ev.target.logo.value };
            fermerFenetre();
            if (
              lignes.some(function (x) {
                return x.type === l.type && x.coupe === l.coupe && x.logo === l.logo;
              })
            )
              return message("Cette ligne existe déjà.", "erreur");
            etatC.lignes.push(l);
            lignes.push(l);
            garder();
            dessiner();
          });
        };
        dessiner();
      })
      .catch(echec);
  }

  function resultatComptage(g, r) {
    var rang = etat.statuts.indexOf(g.statut);
    var texte =
      "Bonjour, nous avons compté le carton « " +
      g.nom +
      " » : " +
      r.ecarts
        .map(function (e) {
          return e.texte;
        })
        .join(" ; ") +
      ". Pouvez-vous vérifier de votre côté ? Merci, la MDL Louis-le-Grand";
    var v = vue(
      '<p><a href="#/merch/' +
        encodeURIComponent(g.id) +
        '">← ' +
        esc(g.nom) +
        "</a></p>" +
        titre(r.ecarts.length ? "Il y a des écarts" : "Tout est là !") +
        '<section class="bloc"><p><strong>' +
        r.total +
        "</strong> article(s) comptés.</p>" +
        (r.ecarts.length
          ? '<table class="table"><thead><tr><th>Article</th><th>Taille</th><th>Commandés</th><th>Comptés</th></tr></thead><tbody>' +
            r.ecarts
              .map(function (e) {
                return (
                  "<tr><td>" +
                  esc(e.article) +
                  "</td><td>" +
                  esc(e.taille) +
                  "</td><td>" +
                  e.attendu +
                  '</td><td class="en-retard"><strong>' +
                  e.recu +
                  "</strong></td></tr>"
                );
              })
              .join("") +
            "</tbody></table>"
          : "<p>Le carton correspond exactement aux commandes.</p>") +
        '<div class="boutons">' +
        (r.ecarts.length
          ? '<a class="bouton" target="_blank" rel="noopener" href="https://wa.me/?text=' +
            encodeURIComponent(texte) +
            '">Prévenir le fournisseur sur WhatsApp</a><button class="bouton bouton--clair" id="recompter">Recompter</button>'
          : "") +
        (rang < DISPONIBLE
          ? '<button class="bouton' +
            (r.ecarts.length ? " bouton--clair" : "") +
            '" id="rendre-dispo">Passer à « ' +
            esc(etat.statuts[DISPONIBLE]) +
            " »</button>"
          : "") +
        "</div></section>"
    );
    var re = $("#recompter", v);
    if (re)
      re.addEventListener("click", function () {
        pageComptage(g.id);
      });
    var b = $("#rendre-dispo", v);
    if (b)
      b.addEventListener("click", function () {
        b.disabled = true;
        api("merch-statut", { id: g.id, statut: etat.statuts[DISPONIBLE], commentaire: "Après comptage" })
          .then(function () {
            message("Les élèves voient que la commande est disponible.", "ok");
            location.hash = "#/merch/" + encodeURIComponent(g.id);
            archiverEtape(g.id, DISPONIBLE);
          })
          .catch(function (e) {
            b.disabled = false;
            echec(e);
          });
      });
  }

  /* ------------------------------------------------------------------ documents (image, PDF, WhatsApp) */

  function parNom(a, b) {
    return String(a.eleve || a.email).localeCompare(String(b.eleve || b.email), "fr");
  }

  /** Contenu d'un document et message qui l'accompagne. */
  function contenuDocument(type, r) {
    var g = r.groupe;
    var infos = [
      r.modeles && "Modèle : " + r.modeles,
      g.couleur && "Couleur : " + g.couleur,
      g.broderie && "Broderie : " + g.broderie
    ]
      .filter(Boolean)
      .join("   ·   ");
    var q = grilleQuantites(r.quantites);
    var vivants = (r.articles || [])
      .filter(function (a) {
        return a.statut !== "Remboursé";
      })
      .sort(parNom);
    var modele = function (a) {
      if (a.type === "T-shirt") return a.type;
      return a.type === "Pull" && !g.modele ? a.produit : (g.modele ? g.modele + " " : "") + a.type.toLowerCase();
    };
    var tableauTailles = function (vide) {
      return {
        table: {
          grille: true,
          hauteur: vide ? 84 : 0,
          colonnes: [{ titre: "Article", large: 3.4 }]
            .concat(
              q.tailles.map(function (t) {
                return { titre: t, centre: true };
              })
            )
            .concat([{ titre: "Total", centre: true, large: 1.2 }]),
          lignes: q.lignes
            .map(function (l) {
              return [l.nom]
                .concat(
                  q.tailles.map(function (t) {
                    return vide ? "" : l.n[t] || "";
                  })
                )
                .concat([vide ? "" : l.total]);
            })
            .concat(
              vide
                ? []
                : [
                    ["Total"]
                      .concat(
                        q.tailles.map(function (t) {
                          return q.lignes.reduce(function (s, l) {
                            return s + (l.n[t] || 0);
                          }, 0);
                        })
                      )
                      .concat([q.total])
                  ]
            ),
          gras: function (i, k) {
            return !vide && (i === q.lignes.length || k === q.tailles.length + 1);
          }
        }
      };
    };
    var jourCourt = new Date().toLocaleDateString("fr-FR");
    var contact = "Maison des Lycéens · Louis-le-Grand · mdl.llg.contact@gmail.com";
    if (type === "liste")
      return {
        archive: "Liste à vérifier",
        noms: true,
        doc: {
          titre: "Liste à vérifier · " + g.nom,
          sousTitre: "Maison des Lycéens · Louis-le-Grand · " + jourCourt,
          blocs: [
            {
              texte:
                "Voici la liste de tous les pulls commandés par votre groupe. Vérifiez chacun votre ligne dès que possible : modèle, logo, coupe et taille.",
              gras: true
            },
            {
              texte:
                "Une erreur, ou un nom qui manque ? Prévenez la MDL tout de suite. La commande est lancée dès que tout le monde a vérifié ; ensuite, plus rien ne peut être changé."
            },
            infos ? { texte: infos } : null,
            {
              table: {
                colonnes: [
                  { titre: "Élève", large: 3 },
                  { titre: "Modèle", large: 2 },
                  { titre: "Logo", large: 1.4 },
                  { titre: "Coupe", large: 1.2 },
                  { titre: "Taille", centre: true }
                ],
                lignes: vivants.map(function (a) {
                  return [a.eleve || "(nom manquant)", modele(a), a.modele || "–", a.vue || "Unisexe", a.taille || "?"];
                })
              }
            }
          ].filter(Boolean),
          pied: vivants.length + " article(s) · " + contact
        },
        message:
          "📋 " +
          g.nom +
          " : voici la liste des pulls commandés. Vérifiez tous votre ligne dès que possible (modèle, logo, coupe, taille) pour qu’on puisse lancer la commande. Une erreur ? Dites-le vite, après on ne peut plus rien changer !"
      };
    if (type === "tableau")
      return {
        archive: "Récapitulatif",
        avecImage: true,
        noms: false,
        doc: {
          titre: "Récapitulatif · " + g.nom,
          sousTitre: "Récapitulatif de la commande · " + jourCourt,
          blocs: (infos ? [{ texte: infos }] : []).concat([tableauTailles(false)]),
          pied: contact
        },
        message: "👕 " + g.nom + " : voici le récapitulatif de la commande (" + q.total + " articles)."
      };
    if (type === "comptage")
      return {
        archive: "Vérification du colis",
        noms: false,
        doc: {
          titre: "Vérification du colis · " + g.nom,
          sousTitre: "Feuille de comptage · " + jourCourt,
          blocs: [{ texte: "Compté par :                                        Date :" }, tableauTailles(true)]
        },
        message: "Feuille de comptage : " + g.nom
      };
    return {
      archive: "Liste de distribution",
      noms: true,
      doc: {
        titre: "Distribution · " + g.nom,
        sousTitre: "Maison des Lycéens · Louis-le-Grand · " + jourCourt,
        blocs: [
          {
            table: {
              grille: true,
              colonnes: [
                { titre: "Élève", large: 2.6 },
                { titre: "Article", large: 2.6 },
                { titre: "Taille", centre: true },
                { titre: "Récupéré", centre: true, large: 1.2 },
                { titre: "Signature", large: 2 }
              ],
              lignes: vivants.map(function (a) {
                return [
                  a.eleve || a.email,
                  [modele(a), a.vue, a.modele].filter(Boolean).join(" · "),
                  a.taille,
                  a.recupere ? "✓" : "",
                  ""
                ];
              })
            }
          }
        ],
        pied: contact
      },
      message: "Liste de distribution : " + g.nom
    };
  }

  function nomFichier(t) {
    return String(t)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\*/g, " etoile")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function telechargerBlob(blob, nom) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
  }

  /** Envoi d'un fichier sur WhatsApp : partage direct sur téléphone, sinon copie puis WhatsApp Web. */
  function partageTactile(fichier) {
    var tactile = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    return !!(tactile && navigator.canShare && navigator.canShare({ files: [fichier] }));
  }
  function envoyerSurWhatsApp(fichier, texte) {
    if (partageTactile(fichier))
      return navigator.share({ files: [fichier], text: texte }).catch(function (e) {
        if (e && e.name !== "AbortError") message("Le partage n’a pas marché : télécharge le document.", "erreur");
      });
    var ouvrir = function () {
      window.open("https://web.whatsapp.com/", "_blank", "noopener");
    };
    var telechargement = function () {
      telechargerBlob(fichier, fichier.name);
      message("Fichier téléchargé. Dans WhatsApp, choisis le groupe et joins-le avec le trombone.", "ok", 9000);
      ouvrir();
    };
    // Le presse-papiers n'accepte que le PNG.
    if (fichier.type !== "image/png" || !navigator.clipboard || !window.ClipboardItem) return telechargement();
    return navigator.clipboard
      .write([new ClipboardItem({ "image/png": fichier })])
      .then(function () {
        message("Image copiée. Dans WhatsApp, choisis le groupe puis colle-la : Ctrl+V (Cmd+V sur Mac).", "ok", 9000);
        ouvrir();
      })
      .catch(telechargement);
  }

  /** Image de la commande, pour le récapitulatif : le visuel du fournisseur si c'est une image, sinon le logo. */
  function imageCommande(r) {
    var f = visuelActuel(r);
    if (f && f.statut !== "à refaire" && /^image\//.test(f.mime))
      return appel("fichier-lire", { id: f.id }, true).then(function (x) {
        return "data:" + x.mime + ";base64," + x.donnees;
      });
    if (!r.images.length) return Promise.resolve("");
    return appel("merch-image", { id: r.groupe.id, url: r.images[0].image }, true).then(function (x) {
      return x.donnees;
    });
  }

  function fabriquerDocument(type, r) {
    var c = contenuDocument(type, r);
    return (
      c.avecImage
        ? imageCommande(r).catch(function () {
            return "";
          })
        : Promise.resolve("")
    )
      .then(function (image) {
        if (image) c.doc.blocs.splice(1, 0, { image: image, hauteur: 520 });
        return window.MDL_DOCUMENTS.creer(c.doc);
      })
      .then(function (d) {
        var nom = nomFichier(c.doc.titre);
        return {
          contenu: c,
          canvas: d.canvas,
          png: new File([d.png], nom + ".png", { type: "image/png" }),
          pdf: new File([d.pdf], nom + ".pdf", { type: "application/pdf" })
        };
      });
  }

  /** Range le PDF d'un document dans le Drive de la MDL. Le même document, le même jour, n'est gardé qu'une fois. */
  function rangerDocument(r, d) {
    if (!voit("nominatif") || !peut("merch", "modifier")) return Promise.resolve(false);
    return lireLocal(d.pdf)
      .then(function (x) {
        return appel(
          "fichier-envoyer",
          {
            groupe: r.groupe.id,
            type: "document",
            nom: d.contenu.archive + " - " + r.groupe.nom + " - " + new Date().toLocaleDateString("fr-CA"),
            noms: d.contenu.noms,
            donnees: x
          },
          true
        );
      })
      .then(function () {
        oublierEcrans();
        return true;
      });
  }

  /** En avançant d'étape, le document de cette étape part tout seul dans le Drive, même si personne ne l'ouvre. */
  function archiverEtape(id, rang) {
    var type = rang === DISPONIBLE ? "distribution" : rang === 2 ? "liste" : rang === 3 ? "tableau" : "";
    if (!type || !voit("nominatif") || !peut("merch", "modifier")) return;
    appel("merch-groupe", { id: id }, true)
      .then(function (r) {
        if (!r.articles || !r.articles.length) return false;
        return fabriquerDocument(type, r).then(function (d) {
          return rangerDocument(r, d).then(function (fait) {
            if (fait) message("« " + d.contenu.archive + " » est rangé dans le Drive.", "ok");
          });
        });
      })
      .catch(function (e) {
        message("Le document de cette étape n’a pas pu être rangé dans le Drive : " + e.message, "erreur");
      });
  }

  /** Aperçu d'un document, puis envoi ou téléchargement. La copie PDF part dans le Drive dès l'ouverture. */
  function ouvrirDocument(type, r) {
    var boite = ouvrirFenetre('<p class="chargement">Création du document…</p>');
    fabriquerDocument(type, r)
      .then(function (d) {
        var c = d.contenu;
        var png = d.png;
        var pdf = d.pdf;
        rangerDocument(r, d).catch(function (e) {
          message("Le document est prêt, mais la copie dans le Drive a échoué : " + e.message, "erreur");
        });
        if (!document.body.contains(boite)) return;
        var mobile = partageTactile(png);
        boite = ouvrirFenetre(
          "<h2>" +
            esc(c.doc.titre) +
            '</h2><div class="boutons"><button class="bouton" id="doc-wa">Envoyer sur WhatsApp</button>' +
            (mobile ? '<button class="bouton bouton--clair" id="doc-wa-pdf">Envoyer le PDF</button>' : "") +
            '<button class="bouton bouton--clair" id="doc-pdf">Télécharger le PDF</button><button class="bouton bouton--clair" id="doc-png">Télécharger l’image</button></div>' +
            (mobile
              ? '<p class="note">Pour envoyer sur WhatsApp : touche le bouton, choisis WhatsApp, puis le groupe. L’image est déjà jointe.</p>'
              : '<p class="note">Pour envoyer sur WhatsApp :</p><ol class="note"><li>Clique sur « Envoyer sur WhatsApp » : l’image est copiée et WhatsApp s’ouvre.</li><li>Choisis le groupe.</li><li>Colle l’image avec Ctrl+V (Cmd+V sur Mac), puis envoie.</li></ol>') +
            '<div class="apercu-doc" id="apercu-doc"></div>'
        );
        d.canvas.setAttribute("role", "img");
        d.canvas.setAttribute("aria-label", "Aperçu : " + c.doc.titre);
        $("#apercu-doc", boite).appendChild(d.canvas);
        $("#doc-pdf", boite).addEventListener("click", function () {
          telechargerBlob(pdf, pdf.name);
        });
        $("#doc-png", boite).addEventListener("click", function () {
          telechargerBlob(png, png.name);
        });
        if (mobile)
          $("#doc-wa-pdf", boite).addEventListener("click", function () {
            envoyerSurWhatsApp(pdf, c.message);
          });
        $("#doc-wa", boite).addEventListener("click", function () {
          envoyerSurWhatsApp(png, c.message);
        });
      })
      .catch(function (e) {
        fermerFenetre();
        echec(e);
      });
  }

  function formulaireEtape(g, suivant, r) {
    var four = etat.moi.role === "fournisseur";
    var n = etat.statuts.indexOf(suivant);
    var extra = "";
    if (n === OUVERTE)
      extra =
        '<div class="champ"><label>Fin des commandes<input type="date" name="fin_collecte" value="' +
        esc(String(g.fin_collecte || "").slice(0, 10)) +
        '"></label></div>';
    if ((n === VISUEL || n === VISUEL - 1) && !four)
      extra =
        '<div class="champ"><label>Couleur' +
        (r.tshirts
          ? '<input name="couleur"' + (n === VISUEL ? " required" : "") + ' value="' + esc(g.couleur) + '">'
          : '<select name="couleur"' +
            (n === VISUEL ? " required" : "") +
            ">" +
            optionsDe(
              (g.couleur && r.couleurs[g.modele || ""].indexOf(g.couleur) < 0 ? [g.couleur] : []).concat(
                r.couleurs[g.modele || ""]
              ),
              g.couleur,
              "À indiquer"
            ) +
            "</select>") +
        "</label><small>Le fournisseur la voit tout de suite.</small></div>";
    if (n === FABRICATION && !g.bat_valide && !four)
      extra =
        '<div class="champ champ--case"><label><input type="checkbox" name="batValide" required> La classe a validé le visuel</label></div>';
    if (n === LIVRAISON)
      extra =
        CHAMP_COLIS +
        '<div class="champ"><label>Arrivée estimée<input type="date" name="arrivee" required></label></div>';
    var boite = ouvrirFenetre(
      "<h2>Passer à « " +
        esc(nomEtape(suivant)) +
        ' »</h2><form class="pile">' +
        (four
          ? ""
          : '<div class="champ"><label>Date<input type="date" name="jour" required max="' +
            new Date().toLocaleDateString("fr-CA") +
            '" value="' +
            new Date().toLocaleDateString("fr-CA") +
            '"></label></div>') +
        extra +
        '<div class="champ"><label>Commentaire (facultatif)<textarea name="commentaire" rows="3"></textarea></label></div><div class="actions"><button class="bouton">Confirmer</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target;
      var val = function (nom) {
        return f[nom] ? f[nom].value : "";
      };
      api("merch-statut", {
        id: g.id,
        statut: suivant,
        date: val("jour"),
        commentaire: f.commentaire.value,
        fin_collecte: val("fin_collecte"),
        arrivee: val("arrivee"),
        couleur: val("couleur"),
        colis: val("colis"),
        batValide: f.batValide ? f.batValide.checked : false
      })
        .then(function () {
          fermerFenetre();
          message("Étape enregistrée.", "ok");
          pageGroupe(g.id);
          if (!four) archiverEtape(g.id, n);
        })
        .catch(echec);
    });
  }

  function pageRattacher() {
    api("merch-suggestions")
      .then(function (r) {
        // Une ligne par produit : on choisit une fois pour tous les élèves, et le choix est retenu.
        var produits = [];
        var connus = {};
        r.articles.forEach(function (a) {
          var k = a.boutique + "|" + a.produit;
          if (!connus[k]) {
            connus[k] = { boutique: a.boutique, produit: a.produit, articles: [], suggestions: {} };
            produits.push(connus[k]);
          }
          connus[k].articles.push(a);
          connus[k].suggestions[a.suggestion || ""] = 1;
        });
        var groupes = r.groupes.slice().sort(function (a, b) {
          return a.nom.localeCompare(b.nom, "fr", { numeric: true });
        });
        var select = function (attribut, choisi) {
          return (
            "<select " +
            attribut +
            ' aria-label="Classe ou club"><option value="">Choisir…</option>' +
            optionsGroupes(groupes, choisi) +
            "</select>"
          );
        };
        var v = vue(
          titre("Pulls et T-shirts", boutonsRanger()) +
            ongletsPulls("merch/rattacher", { rattacher: r.articles.length }) +
            (produits.length
              ? '<ul class="liste bloc" id="a-rattacher">' +
                produits
                  .map(function (a, i) {
                    var uniques = Object.keys(a.suggestions);
                    return (
                      '<li class="produit"><span><strong>' +
                      esc(a.produit) +
                      '</strong><br><span class="petit">' +
                      esc(a.boutique) +
                      " · " +
                      a.articles.length +
                      " article(s)</span></span>" +
                      select('data-produit="' + i + '"', uniques.length === 1 ? uniques[0] : "") +
                      '<details class="replie"><summary>Élève par élève</summary><ul class="liste petit">' +
                      a.articles
                        .map(function (x) {
                          return (
                            "<li><span>" +
                            esc(x.eleve || "(sans nom)") +
                            (x.taille ? " · " + esc(x.taille) : "") +
                            "</span>" +
                            select('data-article="' + x._ligne + '"', uniques.length > 1 ? x.suggestion : "") +
                            "</li>"
                          );
                        })
                        .join("") +
                      "</ul></details></li>"
                    );
                  })
                  .join("") +
                '</ul><button class="bouton" id="rattacher">Enregistrer</button>'
              : "<p>Tout est rattaché. 👌</p>")
        );
        brancherRanger(v, pageRattacher);
        var b = $("#rattacher", v);
        if (!b) return;
        b.addEventListener("click", function () {
          var choix = [];
          $$(".produit", v).forEach(function (li) {
            var s = $("[data-produit]", li);
            var p = produits[Number(s.getAttribute("data-produit"))];
            var seuls = {};
            $$("[data-article]", li).forEach(function (x) {
              if (x.value) (seuls[x.value] = seuls[x.value] || []).push(Number(x.getAttribute("data-article")));
            });
            var pris = Object.keys(seuls).reduce(function (t, k) {
              return t.concat(seuls[k]);
            }, []);
            Object.keys(seuls).forEach(function (k) {
              choix.push({ groupe: k, lignes: seuls[k], retenir: false });
            });
            var reste = p.articles
              .map(function (a) {
                return a._ligne;
              })
              .filter(function (l) {
                return pris.indexOf(l) < 0;
              });
            if (s.value && reste.length) choix.push({ groupe: s.value, lignes: reste, retenir: !pris.length });
          });
          if (!choix.length) return message("Choisis au moins une commande.", "erreur");
          api("merch-rattacher", { choix: choix })
            .then(function (x) {
              message(x.n + " article(s) rattaché(s).", "ok");
              pageRattacher();
            })
            .catch(echec);
        });
      })
      .catch(echec);
  }

  function pageStatsMerch(annee) {
    api("merch-stats", annee ? { annee: annee } : {})
      .then(function (r) {
        var modifier = peut("merch", "modifier");
        var chiffre = function (valeur, nom) {
          return (
            '<div class="chiffre"><span class="chiffre__valeur">' + valeur + "</span><span>" + nom + "</span></div>"
          );
        };
        var resultat = function (p) {
          return p.resultat !== undefined ? euros(p.resultat) : "–";
        };
        var avis = [
          r.aClasser && voit("boursier")
            ? r.aClasser + " achat(s) avec un code promo pas encore classé : le résultat peut changer."
            : "",
          r.sansPrix
            ? r.sansPrix + " T-shirt(s) comptés sans gain ni perte : indique leur coût dans « Produits et logos »."
            : ""
        ].filter(Boolean);
        var v = vue(
          titre("Pulls et T-shirts") +
            ongletsPulls("merch/stats") +
            '<div class="barre barre--courte">' +
            choixAnnee("annee-stats", r.annees, r.annee) +
            "</div>" +
            '<section class="chiffres">' +
            chiffre(r.articles, "articles vendus") +
            chiffre(euros(r.encaisse + r.attendu), "encaissés") +
            chiffre(euros(r.cout), "pour le fournisseur") +
            chiffre(euros(r.resultat), "de résultat pour la MDL") +
            "</section>" +
            '<section class="bloc calcul"><h2>Le calcul</h2><dl class="infos">' +
            "<dt>Encaissé en ligne</dt><dd>" +
            euros(r.montant) +
            "</dd>" +
            (r.encaisse - r.montant
              ? "<dt>Espèces et chèques reçus</dt><dd>+ " + euros(r.encaisse - r.montant) + "</dd>"
              : "") +
            (r.attendu ? "<dt>Espèces et chèques à encaisser</dt><dd>+ " + euros(r.attendu) + "</dd>" : "") +
            "<dt>À payer au fournisseur</dt><dd>− " +
            euros(r.cout) +
            "</dd><dt><strong>Résultat pour la MDL</strong></dt><dd><strong>" +
            euros(r.resultat) +
            "</strong></dd></dl>" +
            '<p class="note">Soit ' +
            r.pulls +
            " pull(s) × " +
            euros(1) +
            (r.reductions ? " − " + euros(r.reductions) + " de réductions payées par la MDL (boursiers)" : "") +
            (r.tshirts ? (r.tshirts > 0 ? " + " : " − ") + euros(Math.abs(r.tshirts)) + " sur les T-shirts" : "") +
            ".</p></section>" +
            (avis.length ? '<p class="note">' + avis.map(esc).join("<br>") + "</p>" : "") +
            '<section class="bloc"><h2>Par niveau</h2>' +
            barres(r.articles ? r.niveaux : [], { titre: "Articles par niveau" }) +
            "</section>" +
            '<section class="bloc"><h2>Par classe ou club</h2><div class="defile"><table class="table"><thead><tr><th>Classe ou club</th><th>Niveau</th><th>Articles</th><th>Encaissé en ligne</th><th>Résultat pour la MDL' +
            (voit("boursier") ? "" : " (sans les réductions)") +
            "</th></tr></thead><tbody>" +
            r.classes
              .map(function (p) {
                return (
                  '<tr><td><a href="#/merch/' +
                  encodeURIComponent(p.id) +
                  '">' +
                  esc(p.nom) +
                  "</a></td><td>" +
                  (modifier
                    ? '<select class="select-court" data-choix-groupe="' +
                      esc(p.id) +
                      '" aria-label="Niveau de ' +
                      esc(p.nom) +
                      '">' +
                      optionsDe(NIVEAUX, p.choisi, "Auto : " + (p.niveau || "à préciser")) +
                      "</select>"
                    : esc(p.niveau || "Autres")) +
                  "</td><td>" +
                  p.quantite +
                  "</td><td>" +
                  euros(p.montant) +
                  "</td><td>" +
                  resultat(p) +
                  "</td></tr>"
                );
              })
              .join("") +
            "</tbody></table></div>" +
            '<details class="replie"><summary>Voir le détail par article HelloAsso</summary><div class="defile"><table class="table"><thead><tr><th>Article</th><th>Vendus</th><th>Encaissé en ligne</th><th>Résultat pour la MDL</th></tr></thead><tbody>' +
            r.produits
              .map(function (p) {
                return (
                  "<tr><td>" +
                  esc(p.produit) +
                  "</td><td>" +
                  p.quantite +
                  "</td><td>" +
                  euros(p.montant) +
                  "</td><td>" +
                  resultat(p) +
                  "</td></tr>"
                );
              })
              .join("") +
            "</tbody></table></div></details></section>" +
            BARRE_ENREGISTRER
        );
        $("#annee-stats", v).addEventListener("change", function () {
          if (
            modifsEnAttente &&
            !window.confirm("Tes modifications ne sont pas enregistrées. Continuer quand même ?")
          ) {
            this.value = r.annee;
            return;
          }
          pageStatsMerch(this.value);
        });
        enregistrerEnsemble(v, function (liste) {
          api("merch-niveau", {
            niveaux: liste.map(function (x) {
              return { id: x.cle, niveau: x.valeur };
            })
          })
            .then(function (x) {
              message(x.n + " niveau(x) enregistré(s).", "ok");
              pageStatsMerch(r.annee);
            })
            .catch(echec);
        });
      })
      .catch(echec);
  }
  var NIVEAUX = ["2nde", "1re", "Tle", "Prépa 1", "Prépa 2", "Clubs", "Autres"];

  /** Note un paiement reçu en espèces ou par chèque. */
  function formulaireEncaisser(e, apres) {
    var boite = ouvrirFenetre(
      "<h2>Encaisser</h2><p>" +
        esc([e.eleve, e.objet].filter(Boolean).join(" · ")) +
        '</p><form class="pile"><div class="champ"><label>Mode<select name="mode">' +
        optionsDe(["espèces", "chèque"], e.mode) +
        "</select></label></div>" +
        '<div class="champ"><label>Montant reçu (€)<input name="recu" type="number" step="0.01" min="0" required value="' +
        esc(e.du) +
        '"></label></div>' +
        '<div id="champs-cheque"><div class="champ"><label>N° du chèque<input name="cheque_numero"></label></div><div class="champ"><label>Banque<input name="cheque_banque"></label></div></div>' +
        '<div class="actions"><button class="bouton">Valider</button></div></form>'
    );
    var f = $("form", boite);
    var suivre = function () {
      $("#champs-cheque", boite).hidden = f.mode.value !== "chèque";
    };
    f.mode.addEventListener("change", suivre);
    suivre();
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      api("encaisser", {
        ligne: e._ligne,
        mode: f.mode.value,
        recu: f.recu.value,
        cheque_numero: f.cheque_numero.value,
        cheque_banque: f.cheque_banque.value
      })
        .then(function () {
          fermerFenetre();
          message("Encaissé.", "ok");
          apres();
        })
        .catch(echec);
    });
  }

  /** Le bordereau imprimé part aussi en PDF dans le Drive de la MDL. */
  function rangerBordereauPdf(x) {
    window.MDL_DOCUMENTS.creer({
      titre: "Bordereau de remise de chèques",
      sousTitre: "Maison des Lycéens · Louis-le-Grand · " + new Date().toLocaleDateString("fr-FR"),
      blocs: [
        {
          table: {
            colonnes: [
              { titre: "N°", large: 1.4 },
              { titre: "Banque", large: 1.6 },
              { titre: "Objet", large: 3 },
              { titre: "Montant", centre: true, large: 1.2 }
            ],
            lignes: x.cheques.map(function (c) {
              return [c.numero || "–", c.banque || "–", c.objet || "", euros(c.montant)];
            })
          }
        },
        { texte: x.cheques.length + " chèque(s) · total " + euros(x.total), gras: true }
      ],
      pied: "Maison des Lycéens · Louis-le-Grand · mdl.llg.contact@gmail.com"
    })
      .then(function (d) {
        return lireLocal(new File([d.pdf], "bordereau.pdf", { type: "application/pdf" }));
      })
      .then(function (donnees) {
        return appel("bordereau-ranger", { donnees: donnees }, true);
      })
      .then(function () {
        message("Bordereau rangé dans le Drive (Pulls et T-shirts › Bordereaux de remise de chèques).", "ok");
      })
      .catch(function (e) {
        message("Le bordereau n’a pas pu être rangé dans le Drive : " + e.message, "erreur");
      });
  }

  function pageEncaissements() {
    api("encaissements")
      .then(function (r) {
        var attente = r.lignes.filter(function (e) {
          return !e.recu_le;
        });
        var recus = r.lignes.filter(function (e) {
          return e.recu_le;
        });
        var v = vue(
          titre(
            "Pulls et T-shirts",
            peut("merch", "exporter")
              ? '<button class="bouton bouton--clair" id="bordereau">Bordereau de remise de chèques</button>'
              : ""
          ) +
            ongletsPulls("merch/encaissements", { encaissements: attente.length }) +
            '<section class="bloc"><h2>En attente (' +
            attente.length +
            ")</h2>" +
            (attente.length
              ? '<ul class="liste">' +
                attente
                  .map(function (e) {
                    return (
                      '<li class="' +
                      (e.aRelancer ? "en-retard" : "") +
                      '"><div><strong>' +
                      esc(e.objet) +
                      "</strong> · " +
                      esc(e.mode) +
                      (e.du ? " · " + euros(e.du) : "") +
                      '<br><span class="petit">' +
                      esc(e.email) +
                      " · commande " +
                      esc(e.commande) +
                      " · " +
                      date(e.date) +
                      (e.relance_le ? " · relancé le " + date(e.relance_le) : "") +
                      "</span></div>" +
                      (peut("merch", "modifier")
                        ? '<div class="boutons"><button class="bouton" data-encaisser="' +
                          e._ligne +
                          '">Encaisser</button><a class="bouton bouton--clair" data-relancer="' +
                          e._ligne +
                          '" href="mailto:' +
                          encodeURIComponent(e.email) +
                          "?subject=" +
                          encodeURIComponent("MDL : paiement de ta commande") +
                          "&body=" +
                          encodeURIComponent(
                            "Bonjour,\n\nTu as commandé « " +
                              e.objet +
                              " » avec un paiement en " +
                              e.mode +
                              ". Pense à le déposer à la MDL.\n\nMerci !\nLa MDL"
                          ) +
                          '">Relancer</a></div>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : '<p class="note">Rien en attente.</p>') +
            '</section><section class="bloc"><h2>Reçus (' +
            recus.length +
            ')</h2><ul class="liste petit">' +
            recus
              .map(function (e) {
                return (
                  "<li>" +
                  date(e.recu_le) +
                  " · " +
                  esc(e.objet) +
                  " · " +
                  euros(e.recu) +
                  " · " +
                  esc(e.mode) +
                  (e.cheque_numero ? " n° " + esc(e.cheque_numero) : "") +
                  (e.remis_le ? " · remis en banque le " + date(e.remis_le) : "") +
                  ' <button class="lien" data-recu="' +
                  e._ligne +
                  '">Reçu</button></li>'
                );
              })
              .join("") +
            "</ul></section>"
        );
        $$("[data-encaisser]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var e = r.lignes.filter(function (x) {
              return x._ligne === Number(b.getAttribute("data-encaisser"));
            })[0];
            formulaireEncaisser(e, pageEncaissements);
          });
        });
        $$("[data-relancer]", v).forEach(function (a) {
          a.addEventListener("click", function () {
            api("relance", { ligne: a.getAttribute("data-relancer") }).catch(echec);
          });
        });
        $$("[data-recu]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var e = r.lignes.filter(function (x) {
              return x._ligne === Number(b.getAttribute("data-recu"));
            })[0];
            imprimer(
              "Reçu de paiement",
              "<p>La Maison des Lycéens de Louis-le-Grand a reçu la somme de <strong>" +
                euros(e.recu) +
                "</strong> en " +
                esc(e.mode) +
                (e.cheque_numero ? " (chèque n° " + esc(e.cheque_numero) + ")" : "") +
                " le " +
                date(e.recu_le) +
                ", pour : " +
                esc(e.objet) +
                " (commande " +
                esc(e.commande) +
                ').</p><p class="signature">Pour la MDL :</p>'
            );
          });
        });
        var bord = $("#bordereau", v);
        if (bord)
          bord.addEventListener("click", function () {
            api("bordereau")
              .then(function (x) {
                if (!x.cheques.length) return message("Aucun chèque à remettre.");
                imprimer(
                  "Bordereau de remise de chèques",
                  '<table class="table"><thead><tr><th>N°</th><th>Banque</th><th>Objet</th><th>Montant</th></tr></thead><tbody>' +
                    x.cheques
                      .map(function (c) {
                        return (
                          "<tr><td>" +
                          esc(c.numero) +
                          "</td><td>" +
                          esc(c.banque) +
                          "</td><td>" +
                          esc(c.objet) +
                          "</td><td>" +
                          euros(c.montant) +
                          "</td></tr>"
                        );
                      })
                      .join("") +
                    "</tbody></table><p><strong>" +
                    x.cheques.length +
                    " chèque(s) · total " +
                    euros(x.total) +
                    "</strong></p>"
                );
                rangerBordereauPdf(x);
                if (
                  peut("merch", "valider") &&
                  window.confirm("Marquer ces " + x.cheques.length + " chèques comme remis en banque ?")
                )
                  api("remise-banque", {
                    lignes: x.cheques.map(function (c) {
                      return c._ligne;
                    })
                  })
                    .then(function () {
                      pageEncaissements();
                    })
                    .catch(echec);
              })
              .catch(echec);
          });
      })
      .catch(echec);
  }

  /* ================================================================== Trésorerie */

  ROUTES.tresorerie = function () {
    api("tresorerie")
      .then(function (r) {
        var table = function (t, liste) {
          return (
            '<section class="bloc"><h2>' +
            t +
            "</h2>" +
            (liste.length
              ? '<table class="table"><thead><tr><th>Compte</th><th>Montant</th></tr></thead><tbody>' +
                liste
                  .map(function (c) {
                    return (
                      "<tr><td>" +
                      esc(c.libelle || c.compte) +
                      ' <span class="petit">' +
                      esc(c.compte) +
                      "</span></td><td>" +
                      euros(c.montant) +
                      "</td></tr>"
                    );
                  })
                  .join("") +
                "</tbody></table>"
              : '<p class="note">Rien pour cet exercice.</p>') +
            "</section>"
          );
        };
        var v = vue(
          titre(
            "Trésorerie",
            (r.lien
              ? '<a class="bouton bouton--clair" target="_blank" rel="noopener" href="' +
                esc(r.lien) +
                '">Ouvrir Paheko</a>'
              : "") +
              (peut("tresorerie", "modifier") && voit("compta")
                ? '<button class="bouton bouton--clair" id="synchro">Mettre à jour</button>'
                : "")
          ) +
            (r.erreur ? '<p class="alerte alerte--haute">Dernière mise à jour ratée : ' + esc(r.erreur) + "</p>" : "") +
            (r.compta
              ? '<p class="note">Exercice ' +
                esc(r.exercice) +
                ", lu dans Paheko le " +
                date(r.synchro) +
                '. Tout se saisit dans Paheko ; ici, on lit seulement.</p><section class="chiffres">' +
                [
                  ["Banque", r.banque],
                  ["Caisse", r.caisse],
                  ["Recettes", r.produits],
                  ["Dépenses", r.charges],
                  ["Résultat", r.produits - r.charges]
                ]
                  .map(function (x) {
                    return (
                      '<div class="chiffre"><span class="chiffre__valeur">' +
                      euros(x[1]) +
                      "</span><span>" +
                      x[0] +
                      "</span></div>"
                    );
                  })
                  .join("") +
                '</section><div class="grille">' +
                table("Recettes", r.recettes) +
                table("Dépenses", r.depenses) +
                "</div>" +
                table("Comptes de trésorerie", r.tresorerie)
              : '<p class="note">' +
                (voit("compta")
                  ? "La compta Paheko n’est pas encore synchronisée."
                  : "Les montants sont réservés aux personnes qui ont le droit « compta ».") +
                "</p>") +
            '<div id="guide-treso"></div>'
        );
        fichesGuide("tresorerie", $("#guide-treso", v));
        var s = $("#synchro", v);
        if (s)
          s.addEventListener("click", function () {
            api("paheko-synchro")
              .then(function (x) {
                message(x.ok ? x.comptes + " comptes mis à jour." : x.raison, x.ok ? "ok" : "erreur");
                ROUTES.tresorerie([]);
              })
              .catch(echec);
          });
      })
      .catch(echec);
  };

  /* ================================================================== HelloAsso */

  ROUTES.helloasso = function () {
    api("campagnes")
      .then(function (r) {
        var v = vue(
          titre(
            "Campagnes HelloAsso",
            peut("helloasso", "modifier")
              ? '<button class="bouton bouton--clair" id="synchro">Chercher les nouvelles campagnes</button>'
              : ""
          ) +
            '<p class="note">Chaque formulaire HelloAsso est classé (adhésion, billetterie, pulls et T-shirts…). L’Espace élus propose un classement d’après le type ; confirme-le. <strong>L’année compte pour les adhésions :</strong> elle vient du titre du formulaire, pas de la date du paiement. Si tu la changes, les adhérents et commandes déjà enregistrés passent dans la bonne année.</p>' +
            '<table class="table"><thead><tr><th>Campagne</th><th>Ventes</th><th>Année</th><th>Usage</th></tr></thead><tbody>' +
            r.campagnes
              .map(function (c) {
                var sel =
                  '<select data-ligne="' +
                  c._ligne +
                  '" data-v="' +
                  esc(c._v) +
                  '"' +
                  (peut("helloasso", "modifier") ? "" : " disabled") +
                  ' aria-label="Usage">' +
                  r.usages
                    .map(function (u) {
                      return (
                        "<option" +
                        (u === (c.usage === "à classer" ? c.suggestion : c.usage) ? " selected" : "") +
                        ">" +
                        esc(u) +
                        "</option>"
                      );
                    })
                    .join("") +
                  "</select>";
                return (
                  "<tr" +
                  (c.usage === "à classer" ? ' class="ligne--attente"' : "") +
                  "><td><strong>" +
                  esc(c.titre) +
                  '</strong><br><span class="petit">' +
                  esc(c.type) +
                  (c.usage === "à classer" ? " · à classer" : "") +
                  "</span></td><td>" +
                  c.ventes +
                  (c.montant ? " · " + euros(c.montant) : "") +
                  '</td><td><select data-annee="' +
                  c._ligne +
                  '"' +
                  (peut("helloasso", "modifier") ? "" : " disabled") +
                  ' aria-label="Année scolaire">' +
                  r.annees
                    .map(function (a) {
                      return "<option" + (a === c.annee ? " selected" : "") + ">" + esc(a) + "</option>";
                    })
                    .join("") +
                  '</select><br><span class="petit">' +
                  (c.annee_par === "titre"
                    ? "lue dans le titre"
                    : c.annee_par === "dates"
                      ? "d’après les dates"
                      : c.annee_par === "élu"
                        ? "choisie par un élu"
                        : "à vérifier") +
                  "</span></td><td>" +
                  sel +
                  (peut("helloasso", "modifier")
                    ? ' <button class="lien" data-classer="' + c._ligne + '">Enregistrer</button>'
                    : "") +
                  "</td></tr>"
                );
              })
              .join("") +
            "</tbody></table>"
        );
        $$("[data-classer]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var s = $('select[data-ligne="' + b.getAttribute("data-classer") + '"]', v);
            api("campagne-classer", {
              ligne: s.getAttribute("data-ligne"),
              v: s.getAttribute("data-v"),
              usage: s.value,
              annee: $('select[data-annee="' + b.getAttribute("data-classer") + '"]', v).value
            })
              .then(function (x) {
                message(
                  x.deplaces ? "Classée. " + x.deplaces + " ligne(s) passée(s) dans la bonne année." : "Classée.",
                  "ok"
                );
                ROUTES.helloasso();
              })
              .catch(echec);
          });
        });
        var s = $("#synchro", v);
        if (s)
          s.addEventListener("click", function () {
            api("campagnes-synchro")
              .then(function (x) {
                message(x.nouvelles + " nouvelle(s) campagne(s).", "ok");
                ROUTES.helloasso();
              })
              .catch(echec);
          });
      })
      .catch(echec);
  };

  /* ================================================================== Adhérents */

  /** Le même menu sur toutes les pages des adhérents. */
  var comptesAdh = null;
  /** Menu des adhérents, avec un compteur rouge sur ce qui attend (à vérifier, achats sans adhérent). */
  function ongletsAdherents(actif, n) {
    if (!voit("nominatif")) return "";
    if (n) comptesAdh = Object.assign({}, comptesAdh, n.annee && n.annee !== etat.annee ? {} : n);
    if (!comptesAdh || comptesAdh.aVerifier === undefined || comptesAdh.aRelier === undefined)
      appel("adherents", {}, true)
        .then(function (r) {
          comptesAdh = Object.assign({}, comptesAdh, { aVerifier: r.aVerifier || 0, aRelier: r.aRelier || 0 });
          $$("[data-compte-adh]").forEach(function (x) {
            x.innerHTML = badge(comptesAdh[x.getAttribute("data-compte-adh")]);
          });
        })
        .catch(function () {});
    var compte = function (cle) {
      return '<span data-compte-adh="' + cle + '">' + badge(comptesAdh && comptesAdh[cle]) + "</span>";
    };
    return (
      '<nav class="onglets">' +
      [
        ["adherents", "Adhérents", ""],
        ["adherents/verifier", "À vérifier", "aVerifier"],
        ["adherents/relier", "Achats sans adhérent", "aRelier"],
        ["adherents/liste", "Liste de l’administration", ""]
      ]
        .map(function (x) {
          return (
            '<a href="#/' +
            x[0] +
            '"' +
            (x[0] === actif ? ' aria-current="page"' : "") +
            ">" +
            esc(x[1]) +
            (x[2] ? compte(x[2]) : "") +
            "</a>"
          );
        })
        .join("") +
      "</nav>"
    );
  }

  /** Liste officielle : import d'un fichier Excel ou CSV, avec un aperçu avant de remplacer. */
  function pageListeAdmin() {
    var importer = peut("adherents", "modifier");
    var v = vue(
      titre("Adhérents") +
        ongletsAdherents("adherents/liste") +
        (importer
          ? '<section class="bloc"><h2>Importer une liste du lycée</h2><p>Choisis le fichier Excel (.xlsx) ou CSV de l’administration. Il doit avoir une ligne de titres avec <strong>Nom</strong>, <strong>Prénom</strong> et <strong>Classe</strong> (ou Division) ; les autres colonnes sont ignorées.</p>' +
            '<div class="champ"><label>Année de la liste<select id="liste-annee">' +
            optionsDe([etat.annee].concat(anneesPassees(etat.annee, 8)), etat.annee) +
            "</select></label><small>Une liste d’une année passée ne remplace pas la liste actuelle : elle complète la classe des adhérents de cette année-là.</small></div>" +
            champFichier("liste-fichier", ".xlsx,.csv,.txt,.tsv", "Fichier de la liste") +
            '<p class="note">Un aperçu s’affiche avant de remplacer la liste. Elle reste dans le Sheet privé.</p></section>'
          : "") +
        '<details class="bloc"><summary>Voir et corriger la liste actuelle</summary><div id="zone"></div></details>'
    );
    var details = $("details", v);
    details.addEventListener("toggle", function () {
      if (details.open && !$("#zone", v).innerHTML) tableau("_liste_admin", $("#zone", v)).catch(echec);
    });
    var champ = $("#liste-fichier", v);
    if (!champ) return;
    champ.addEventListener("change", function () {
      var f = champ.files[0];
      if (!f) return;
      champ.disabled = true;
      window.MDL_TABLEUR.lire(f)
        .then(function (valeurs) {
          message("Lecture de la liste…");
          var annee = $("#liste-annee", v).value;
          return api("liste-importer", { valeurs: valeurs, annee: annee }).then(function (a) {
            apercuListe(a, valeurs, annee);
          });
        })
        .catch(echec)
        .then(function () {
          champ.disabled = false;
          champ.value = "";
        });
    });
  }

  function anneesPassees(annee, n) {
    var debut = Number(String(annee).slice(0, 4));
    var res = [];
    for (var i = 1; i <= n; i++) res.push(debut - i + "-" + (debut - i + 1));
    return res;
  }

  function apercuListe(a, valeurs, annee) {
    if (a.passee) {
      var b = ouvrirFenetre(
        "<h2>Liste " +
          esc(annee) +
          " : " +
          a.total +
          " élèves</h2><p>" +
          a.retrouves +
          " adhérent(s) " +
          esc(annee) +
          " retrouvé(s) dans cette liste, dont " +
          a.completes +
          " dont la classe sera ajoutée ou vérifiée. La liste actuelle ne change pas.</p>" +
          (a.inconnues.length
            ? '<p class="alerte alerte--moyenne">Classes non reconnues : ' + esc(a.inconnues.join(", ")) + "</p>"
            : "") +
          '<form class="pile"><div class="actions"><button class="bouton">Compléter les adhérents ' +
          esc(annee) +
          "</button></div></form>"
      );
      $("form", b).addEventListener("submit", function (ev) {
        ev.preventDefault();
        api("liste-importer", { valeurs: valeurs, annee: annee, confirmer: true })
          .then(function (x) {
            fermerFenetre();
            message(x.completes + " adhérent(s) " + annee + " complété(s) avec leur classe.", "ok", 8000);
          })
          .catch(echec);
      });
      return;
    }
    var boite = ouvrirFenetre(
      "<h2>" +
        a.total +
        " élèves trouvés</h2>" +
        (a.anormal
          ? '<p class="alerte alerte--haute">Attention : cette liste est beaucoup plus courte que l’actuelle (' +
            a.avant +
            " élèves). Vérifie que le fichier est complet.</p>"
          : "") +
        '<ul class="liste"><li><span>Nouveaux</span><strong>' +
        a.ajoutes +
        "</strong></li><li><span>Partis</span><strong>" +
        a.partis +
        "</strong></li><li><span>Ont changé de classe</span><strong>" +
        a.changes +
        "</strong></li><li><span>Classes différentes</span><strong>" +
        a.classes +
        "</strong></li>" +
        (a.sansClasse ? "<li><span>Sans classe</span><strong>" + a.sansClasse + "</strong></li>" : "") +
        "</ul>" +
        (a.inconnues.length
          ? '<p class="alerte alerte--moyenne">Classes non reconnues : ' + esc(a.inconnues.join(", ")) + "</p>"
          : "") +
        '<p class="petit">Premières lignes : ' +
        a.exemple
          .map(function (e) {
            return esc([e.prenom, e.nom, e.classe].join(" "));
          })
          .join(" · ") +
        '</p><form class="pile">' +
        (a.anormal
          ? '<div class="champ champ--case"><label><input type="checkbox" name="forcer" required> La liste est bien complète</label></div>'
          : "") +
        '<div class="actions"><button class="bouton">Remplacer la liste</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      api("liste-importer", { valeurs: valeurs, confirmer: true, forcer: !!a.anormal })
        .then(function (x) {
          fermerFenetre();
          message(x.total + " élèves importés. Les adhérents ont été comparés à la nouvelle liste.", "ok", 8000);
          location.hash = "#/adherents/verifier";
        })
        .catch(echec);
    });
  }

  /** Adhérents introuvables ou à corriger : un clic relie l'adhérent à l'élève de la liste. */
  function pageVerifier() {
    api("adherents-a-lier")
      .then(function (r) {
        var modifier = peut("adherents", "modifier");
        var nomDe = function (e) {
          return e[1] + " " + e[0] + (e[2] ? " · " + e[2] : "");
        };
        var v = vue(
          titre("Adhérents") +
            ongletsAdherents("adherents/verifier", { aVerifier: r.adherents.length }) +
            '<p class="note">Le nom écrit à l’adhésion n’est pas dans la liste du lycée : souvent, un parent a mis le sien. Choisis le bon élève : l’adhérent prend son nom et sa classe. L’ancien nom est gardé, tu peux annuler.</p>' +
            (r.eleves.length
              ? ""
              : '<p class="alerte alerte--haute">La liste du lycée est vide : <a href="#/adherents/liste">importe-la d’abord</a>.</p>') +
            '<div class="barre"><input type="search" id="q-lien" placeholder="Nom ou mail" aria-label="Rechercher un adhérent"></div>' +
            (r.adherents.length
              ? '<ul class="liste bloc">' +
                r.adherents
                  .map(function (m, i) {
                    return (
                      '<li data-adherent="' +
                      i +
                      '"><span><strong>' +
                      esc(m.prenom + " " + m.nom) +
                      "</strong>" +
                      (m.classe ? " · " + esc(m.classe) : "") +
                      '<br><span class="petit">' +
                      esc(m.email) +
                      " · " +
                      esc(String(m.statut).replace(/ \(peut-être.*$/, "")) +
                      '</span></span><span class="boutons">' +
                      (modifier && m.propose
                        ? '<button class="bouton" data-lier="' + i + '">C’est ' + esc(nomDe(m.propose)) + "</button>"
                        : "") +
                      (modifier
                        ? '<button class="bouton bouton--clair" data-chercher="' +
                          i +
                          '">Chercher dans la liste</button>'
                        : "") +
                      "</span></li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : "<p>Tous les adhérents sont vérifiés. 👌</p>") +
            (r.lies.length
              ? '<details class="bloc"><summary>Liens choisis à la main (' +
                r.lies.length +
                ')</summary><ul class="liste petit">' +
                r.lies
                  .map(function (m) {
                    return (
                      "<li><span>" +
                      esc(m.nom) +
                      " · " +
                      esc(m.classe) +
                      " · n° " +
                      esc(m.numero) +
                      "</span>" +
                      (modifier
                        ? '<button class="lien" data-delier="' + esc(m.numero) + '">Annuler le lien</button>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul></details>"
              : "")
        );
        $("#q-lien", v).addEventListener("input", function () {
          var q = this.value.toLowerCase();
          $$("[data-adherent]", v).forEach(function (li) {
            li.hidden = q && li.textContent.toLowerCase().indexOf(q) < 0;
          });
        });
        var lier = function (i, eleve, forcer) {
          var m = r.adherents[i];
          return api("adherent-lier", { numero: m.numero, eleve: eleve, forcer: !!forcer })
            .then(function () {
              fermerFenetre();
              var li = $('[data-adherent="' + i + '"]', v);
              if (li) li.remove();
              message(nomDe(eleve) + " : relié.", "ok");
            })
            .catch(function (e) {
              if (e.code !== "doublon") return echec(e);
              confirmer("Déjà adhérent", esc(e.message), "Relier quand même", function () {
                lier(i, eleve, true);
              });
            });
        };
        $$("[data-lier]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var i = Number(b.getAttribute("data-lier"));
            lier(i, r.adherents[i].propose);
          });
        });
        $$("[data-delier]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            api("adherent-delier", { numero: b.getAttribute("data-delier") })
              .then(function () {
                message("Lien annulé.", "ok");
                pageVerifier();
              })
              .catch(echec);
          });
        });
        var index = r.eleves.map(function (e) {
          return simple(e.join(" "));
        });
        $$("[data-chercher]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var i = Number(b.getAttribute("data-chercher"));
            var m = r.adherents[i];
            var boite = ouvrirFenetre(
              "<h2>Qui est " +
                esc(m.prenom + " " + m.nom) +
                ' ?</h2><div class="champ"><label>Nom, prénom ou classe dans la liste du lycée<input type="search" id="q-eleve" autocomplete="off"></label></div><ul class="liste" id="eleves"></ul>'
            );
            var q = $("#q-eleve", boite);
            q.value = m.nom;
            var montrer = function () {
              var mots = simple(q.value).split(" ").filter(Boolean);
              var trouves = [];
              for (var k = 0; k < index.length && trouves.length < 15 && mots.length; k++)
                if (
                  mots.every(function (x) {
                    return index[k].indexOf(x) >= 0;
                  })
                )
                  trouves.push(k);
              $("#eleves", boite).innerHTML =
                trouves
                  .map(function (k) {
                    return (
                      "<li><span>" +
                      esc(nomDe(r.eleves[k])) +
                      '</span><button class="bouton bouton--clair" data-eleve="' +
                      k +
                      '">C’est cet élève</button></li>'
                    );
                  })
                  .join("") ||
                '<li class="vide">Aucun élève trouvé : essaie seulement le prénom, ou une partie du nom.</li>';
            };
            q.addEventListener("input", montrer);
            montrer();
            $("#eleves", boite).addEventListener("click", function (ev) {
              var x = ev.target.closest("[data-eleve]");
              if (x) lier(i, r.eleves[Number(x.getAttribute("data-eleve"))]);
            });
          });
        });
      })
      .catch(echec);
  }

  function simple(t) {
    return String(t || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9*]+/g, " ")
      .trim();
  }

  /** Achats faits avec un autre mail que celui de l'adhésion : un élu confirme à qui ils sont. */
  function pageARelier() {
    api("achats-a-relier")
      .then(function (r) {
        var v = vue(
          titre("Adhérents") +
            ongletsAdherents("adherents/relier", { aRelier: r.achats.length }) +
            '<p class="note">Quand un élève achète avec un autre mail que celui de son adhésion, rien ne prouve que l’achat est à lui : n’importe qui peut écrire n’importe quel nom sur HelloAsso. Relie l’achat seulement si tu es sûr (en cas de doute, demande à l’élève). Il peut aussi le faire lui-même, dans « Mon espace », avec un code envoyé à l’autre adresse. Un choix sert pour les prochains achats faits avec la même adresse.</p>' +
            (r.achats.length
              ? '<ul class="liste bloc">' +
                r.achats
                  .map(function (a, i) {
                    return (
                      "<li><span><strong>" +
                      esc(a.nom) +
                      "</strong> · " +
                      esc(a.quoi) +
                      '<br><span class="petit">acheté avec ' +
                      esc(a.email) +
                      " le " +
                      date(a.date) +
                      '</span></span><span class="boutons">' +
                      a.candidats
                        .map(function (c) {
                          return (
                            '<button class="bouton bouton--clair" data-relier="' +
                            i +
                            '" data-compte="' +
                            esc(c.email) +
                            '">' +
                            esc((c.classe || c.annee) + " · " + c.email + (c.verifie ? "" : " (à vérifier)")) +
                            "</button>"
                          );
                        })
                        .join("") +
                      '<button class="lien" data-relier="' +
                      i +
                      '" data-compte="">Aucun d’eux</button></span></li>'
                    );
                  })
                  .join("") +
                "</ul>"
              : "<p>Rien à relier. 👌</p>")
        );
        $$("[data-relier]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var a = r.achats[Number(b.getAttribute("data-relier"))];
            b.disabled = true;
            api("achat-relier", { onglet: a.onglet, ligne: a.ligne, compte: b.getAttribute("data-compte") })
              .then(pageARelier)
              .catch(function (e) {
                b.disabled = false;
                echec(e);
              });
          });
        });
      })
      .catch(echec);
  }

  ROUTES.adherents = function (p) {
    if (p[0] === "relier") return pageARelier();
    if (p[0] === "liste") return pageListeAdmin();
    if (p[0] === "verifier") return pageVerifier();
    var q = "";
    var annee = "";
    var afficher = function () {
      api("adherents", annee ? { q: q, annee: annee } : { q: q })
        .then(function (r) {
          var v = vue(
            titre(
              "Adhérents " + r.annee,
              peut("adherents", "creer") && voit("nominatif")
                ? '<button class="bouton" id="manuel">+ Adhésion espèces ou chèque</button>'
                : ""
            ) +
              ongletsAdherents("adherents", r) +
              '<div class="barre barre--courte">' +
              choixAnnee("annee-adherents", r.annees, r.annee) +
              "</div>" +
              '<section class="chiffres"><div class="chiffre"><span class="chiffre__valeur">' +
              r.total +
              "</span><span>adhérents</span>" +
              (r.doublons
                ? '<span class="petit">et ' +
                  r.doublons +
                  " adhésion(s) payée(s) en double, comptée(s) dans l’argent</span>"
                : "") +
              "</div>" +
              (r.taux !== null
                ? '<div class="chiffre"><span class="chiffre__valeur">' +
                  r.taux +
                  " %</span><span>des élèves</span></div>"
                : "") +
              (voit("nominatif") && r.aVerifier
                ? '<a class="chiffre" href="#/adherents/verifier"><span class="chiffre__valeur">' +
                  r.aVerifier +
                  "</span><span>à vérifier →</span></a>"
                : "") +
              "</section>" +
              '<section class="bloc"><h2>Par niveau</h2>' +
              barres(r.total ? r.niveaux : [], { titre: "Adhérents par niveau" }) +
              "</section>" +
              (r.liste
                ? '<section class="bloc"><form id="recherche" class="barre"><input type="search" name="q" value="' +
                  esc(q) +
                  '" placeholder="Nom, mail, classe, numéro" aria-label="Rechercher un adhérent"><button class="bouton">Rechercher</button></form>' +
                  (peut("adherents", "modifier")
                    ? '<p><button class="lien" id="fusion">Fusionner deux adresses d’un même élève</button></p>'
                    : "") +
                  '<ul class="liste">' +
                  r.liste
                    .map(function (m) {
                      return (
                        '<li><button class="lien" data-fiche="' +
                        esc(m.email) +
                        '"><strong>' +
                        esc(m.prenom + " " + m.nom) +
                        "</strong></button> · " +
                        esc(m.classe) +
                        " · n° " +
                        esc(m.numero) +
                        " · " +
                        esc(m.source) +
                        (m.statut_classe && m.statut_classe !== "vérifiée"
                          ? ' <span class="pastille">classe ' + esc(m.statut_classe) + "</span>"
                          : "") +
                        (m.a_verifier
                          ? ' <span class="pastille pastille--alerte">' + esc(m.a_verifier) + "</span>"
                          : "") +
                        (m.homonyme && peut("adherents", "modifier")
                          ? ' <button class="lien" data-homonyme="' +
                            esc(m.numero) +
                            '">Ce sont bien deux personnes</button>'
                          : "") +
                        "</li>"
                      );
                    })
                    .join("") +
                  "</ul></section>"
                : '<p class="note">La liste nominative est réservée aux personnes qui ont le droit « nominatif ».</p>')
          );
          $("#annee-adherents", v).addEventListener("change", function () {
            annee = this.value;
            afficher();
          });
          var f = $("#recherche", v);
          if (f)
            f.addEventListener("submit", function (ev) {
              ev.preventDefault();
              q = ev.target.q.value;
              afficher();
            });
          $$("[data-homonyme]", v).forEach(function (b) {
            b.addEventListener("click", function () {
              confirmer(
                "Deux adhérents portent ce nom",
                "As-tu vérifié auprès d’eux (mail, classe) ? Si l’un des deux a payé en se faisant passer pour l’autre, n’accepte pas : retire son adhésion dans 🔒 Adhérents.",
                "Ce sont deux personnes",
                function () {
                  api("adherent-homonyme", { numero: b.getAttribute("data-homonyme") })
                    .then(function () {
                      fermerFenetre();
                      message("Noté : cet adhérent peut voter.", "ok");
                      afficher();
                    })
                    .catch(echec);
                }
              );
            });
          });
          $$("[data-fiche]", v).forEach(function (b) {
            b.addEventListener("click", function () {
              api("adherent-fiche", { email: b.getAttribute("data-fiche") })
                .then(function (x) {
                  ouvrirFenetre(
                    "<h2>" +
                      esc(b.textContent) +
                      '</h2><p class="petit">' +
                      esc(b.getAttribute("data-fiche")) +
                      "</p>" +
                      '<h3>Adhésions</h3><ul class="liste">' +
                      x.adhesions
                        .map(function (a) {
                          return (
                            "<li>" +
                            esc(a.annee) +
                            " · n° " +
                            esc(a.numero) +
                            " · " +
                            esc(a.classe) +
                            " · " +
                            esc(a.source) +
                            "</li>"
                          );
                        })
                        .join("") +
                      "</ul>" +
                      '<h3>Billets</h3><ul class="liste">' +
                      (x.billets
                        .map(function (a) {
                          return "<li>" + date(a.date) + " · " + esc(a.evenement) + " · " + euros(a.montant) + "</li>";
                        })
                        .join("") || '<li class="vide">Aucun</li>') +
                      "</ul>" +
                      '<h3>Commandes</h3><ul class="liste">' +
                      (x.commandes
                        .map(function (a) {
                          return (
                            "<li>" +
                            date(a.date) +
                            " · " +
                            esc(a.produit) +
                            " · " +
                            euros(a.montant) +
                            (a.recupere ? " · récupéré" : "") +
                            "</li>"
                          );
                        })
                        .join("") || '<li class="vide">Aucune</li>') +
                      "</ul>"
                  );
                })
                .catch(echec);
            });
          });
          var fu = $("#fusion", v);
          if (fu)
            fu.addEventListener("click", function () {
              var boite = ouvrirFenetre(
                '<h2>Fusionner deux adresses</h2><form class="pile"><p class="note">Toutes les lignes (adhésions, billets, commandes, encaissements, clubs) de l’ancienne adresse passent sur la nouvelle.</p><div class="champ"><label>Ancienne adresse<input type="email" name="ancien" required></label></div><div class="champ"><label>Adresse à garder<input type="email" name="nouveau" required></label></div><div class="actions"><button class="bouton">Fusionner</button></div></form>'
              );
              $("form", boite).addEventListener("submit", function (ev) {
                ev.preventDefault();
                api("adherent-fusion", { ancien: ev.target.ancien.value, nouveau: ev.target.nouveau.value })
                  .then(function (x) {
                    fermerFenetre();
                    message(x.n + " ligne(s) mises à jour.", "ok");
                    afficher();
                  })
                  .catch(echec);
              });
            });
          var ma = $("#manuel", v);
          if (ma)
            ma.addEventListener("click", function () {
              var boite = ouvrirFenetre(
                '<h2>Adhésion payée en espèces ou par chèque</h2><form class="pile">' +
                  '<div class="champ"><label>Prénom<input name="prenom" required></label></div><div class="champ"><label>Nom<input name="nom" required></label></div>' +
                  '<div class="champ"><label>Mail de l’élève<input type="email" name="email" required></label></div><div class="champ"><label>Classe<input name="classe"></label></div>' +
                  '<div class="champ"><label>Pour l’année scolaire<select name="annee">' +
                  r.saisie
                    .map(function (a) {
                      return "<option>" + esc(a) + "</option>";
                    })
                    .join("") +
                  "</select></label></div>" +
                  '<div class="champ"><label>Mode<select name="mode"><option>espèces</option><option>chèque</option></select></label></div>' +
                  '<div class="champ"><label>Montant reçu (€)<input type="number" step="0.01" name="montant" required></label></div><div class="champ"><label>N° du chèque<input name="cheque_numero"></label></div>' +
                  '<div class="actions"><button class="bouton">Enregistrer</button></div></form>'
              );
              $("form", boite).addEventListener("submit", function (ev) {
                ev.preventDefault();
                var f = ev.target;
                api("adherent-manuel", {
                  prenom: f.prenom.value,
                  nom: f.nom.value,
                  email: f.email.value,
                  classe: f.classe.value,
                  annee: f.annee.value,
                  mode: f.mode.value,
                  montant: f.montant.value,
                  cheque_numero: f.cheque_numero.value
                })
                  .then(function (x) {
                    fermerFenetre();
                    message("Adhésion " + x.numero + " enregistrée.", "ok");
                    afficher();
                  })
                  .catch(echec);
              });
            });
        })
        .catch(echec);
    };
    afficher();
  };

  /* ================================================================== Événements */

  ROUTES.evenements = function (p) {
    if (p[0] === "site")
      return pageOngletsEvenements("evenements/site", function (z) {
        tableau("evenements", z).catch(echec);
      });
    if (p[0] === "billets")
      return pageOngletsEvenements("evenements/billets", function (z) {
        tableau("_billets", z).catch(echec);
      });
    if (p[0] && p[0] !== "annee") return pageEvenement(p[0]);
    api("evenements", p[1] ? { annee: p[1] } : {})
      .then(function (r) {
        var modifier = peut("evenements", "creer");
        var passes = r.evenements.filter(function (e) {
          return e.date && e.date < r.aujourdhui;
        });
        var avenir = r.evenements.filter(function (e) {
          return passes.indexOf(e) < 0;
        });
        var v = vue(
          titre("Événements", modifier ? '<button class="bouton" id="nouvel-evt">+ Nouvel événement</button>' : "") +
            ongletsEvenements("evenements") +
            '<div class="barre barre--courte">' +
            choixAnnee("annee-evt", r.annees, r.annee) +
            "</div>" +
            "<h2>À venir</h2>" +
            '<ul class="cartes">' +
            (avenir.map(carteEvenement).join("") || '<li class="vide">Aucun événement à venir.</li>') +
            "</ul>" +
            (r.billetteries.length
              ? '<h2 class="suite">Billetteries HelloAsso sans fiche</h2><p class="note">Elles vendent, mais aucun événement n’y est relié. Crée une fiche pour suivre la préparation et les ventes au même endroit.</p><ul class="liste bloc">' +
                r.billetteries
                  .map(function (b, i) {
                    return (
                      "<li><span><strong>" +
                      esc(b.nom) +
                      '</strong><br><span class="petit">' +
                      b.vendus +
                      " billet(s) · " +
                      euros(b.montant) +
                      "</span></span>" +
                      (modifier
                        ? '<button class="bouton bouton--clair" data-creer="' + i + '">Créer la fiche</button>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : "") +
            (passes.length
              ? '<h2 class="suite">Passés</h2><ul class="cartes">' +
                passes.reverse().map(carteEvenement).join("") +
                "</ul>"
              : "")
        );
        $("#annee-evt", v).addEventListener("change", function () {
          location.hash = "#/evenements/annee/" + this.value;
        });
        var n = $("#nouvel-evt", v);
        if (n)
          n.addEventListener("click", function () {
            formulaireEvenement();
          });
        $$("[data-creer]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            formulaireEvenement(r.billetteries[Number(b.getAttribute("data-creer"))]);
          });
        });
      })
      .catch(echec);
  };

  function ongletsEvenements(actif) {
    return onglets(
      [
        ["evenements", "Événements"],
        ["evenements/site", "Pages du site"]
      ].concat(voit("nominatif") ? [["evenements/billets", "Billets vendus"]] : []),
      actif
    );
  }
  function pageOngletsEvenements(actif, remplir) {
    var v = vue(titre("Événements") + ongletsEvenements(actif) + '<div id="zone"></div>');
    remplir($("#zone", v));
  }

  function jauge(vendus, objectif) {
    if (!objectif) return "";
    return (
      '<progress max="' +
      objectif +
      '" value="' +
      Math.min(vendus, objectif) +
      '" aria-label="' +
      vendus +
      " billets sur " +
      objectif +
      '"></progress>'
    );
  }

  function carteEvenement(e) {
    return (
      '<li class="carte"><a href="#/evenements/' +
      encodeURIComponent(e.id) +
      '">' +
      (/^https:\/\//.test(e.image)
        ? '<img class="carte__image" loading="lazy" alt="" src="' + esc(e.image) + '">'
        : "") +
      "<strong>" +
      esc(e.nom) +
      "</strong><span>" +
      (e.date ? jour(e.date) : "date à fixer") +
      (e.lieu ? " · " + esc(e.lieu) : "") +
      "</span>" +
      (e.billetterie
        ? "<span><strong>" +
          e.vendus +
          "</strong>" +
          (e.objectif ? " / " + e.objectif : "") +
          " billets · " +
          euros(e.montant) +
          "</span>" +
          jauge(e.vendus, e.objectif)
        : '<span class="petit">Billetterie non reliée</span>') +
      '<span class="petit">Autorisation : ' +
      esc(e.autorisation || "à demander") +
      (e.taches ? " · " + e.taches + " tâche(s) à faire" : "") +
      "</span></a></li>"
    );
  }

  function formulaireEvenement(billetterie) {
    var b = billetterie || {};
    var boite = ouvrirFenetre(
      '<h2>Nouvel événement</h2><form class="pile"><div class="champ"><label>Nom<input name="nom" required value="' +
        esc(b.nom) +
        '"></label></div><div class="champ"><label>Date<input type="date" name="date" required></label></div>' +
        '<div class="champ"><label>Lieu<input name="lieu"></label></div><div class="champ"><label>Budget (€)<input type="number" step="any" name="budget"></label></div><div class="champ"><label>Responsable (mail)<input type="email" name="responsable" value="' +
        esc(etat.moi.email) +
        '"></label></div>' +
        '<div class="champ champ--case"><label><input type="checkbox" name="retro" checked> Créer les tâches de préparation, avec leurs dates</label></div><div class="champ champ--case"><label><input type="checkbox" name="direction" checked> Préparer la demande d’autorisation à la direction</label></div>' +
        '<div class="actions"><button class="bouton">Créer</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target;
      api("evenement-creer", {
        nom: f.nom.value,
        date: f.date.value,
        lieu: f.lieu.value,
        budget: f.budget.value,
        responsable: f.responsable.value,
        retroplanning: f.retro.checked,
        direction: f.direction.checked,
        billetterie: b.slug || ""
      })
        .then(function (r) {
          fermerFenetre();
          message("Événement créé" + (r.taches ? ", avec " + r.taches + " tâche(s)." : "."), "ok");
          location.hash = "#/evenements/" + encodeURIComponent(r.id);
        })
        .catch(echec);
    });
  }

  function pageEvenement(id) {
    Promise.all([api("evenement-fiche", { id: id }), chargerSchema()])
      .then(function (x) {
        var r = x[0];
        var e = r.evenement;
        var b = r.billets;
        var modifier = peut("evenements", "modifier");
        var recharger = function () {
          pageEvenement(id);
        };
        var faites = r.taches.filter(function (t) {
          return t.statut === "fait";
        }).length;
        var v = vue(
          '<p><a href="#/evenements">← Événements</a></p>' +
            titre(e.nom, '<span class="pastille">' + (e.date ? jour(e.date) : "date à fixer") + "</span>") +
            '<section class="bloc"><h2>Billetterie HelloAsso</h2>' +
            (b.relie || b.vendus
              ? '<div class="chiffres"><div class="chiffre"><span class="chiffre__valeur">' +
                b.vendus +
                (b.objectif ? " / " + b.objectif : "") +
                '</span><span>billets vendus</span></div><div class="chiffre"><span class="chiffre__valeur">' +
                euros(b.montant) +
                "</span><span>encaissés</span></div></div>" +
                jauge(b.vendus, b.objectif) +
                (b.jours.length > 1
                  ? "<h3>Ventes par jour</h3>" +
                    barres(
                      b.jours.map(function (y) {
                        return { x: y.x.slice(8) + "/" + y.x.slice(5, 7), y: y.y };
                      }),
                      { titre: "Billets vendus par jour" }
                    )
                  : "") +
                (b.tarifs.length
                  ? '<table class="table"><thead><tr><th>Tarif</th><th>Billets</th><th>Montant</th></tr></thead><tbody>' +
                    b.tarifs
                      .map(function (t) {
                        return (
                          "<tr><td>" + esc(t.tarif) + "</td><td>" + t.n + "</td><td>" + euros(t.montant) + "</td></tr>"
                        );
                      })
                      .join("") +
                    "</tbody></table>"
                  : '<p class="note">Aucun billet vendu pour l’instant.</p>')
              : '<p class="note">Relie la billetterie pour voir les ventes ici, mises à jour toutes seules.</p>') +
            (modifier
              ? '<button class="bouton bouton--clair" id="relier">' +
                (b.relie ? "Changer la billetterie ou l’objectif" : "Relier la billetterie") +
                "</button>"
              : "") +
            "</section>" +
            '<div class="grille"><section class="bloc"><h2>Préparation' +
            (r.taches.length ? ' <span class="pastille">' + faites + " / " + r.taches.length + "</span>" : "") +
            '</h2><ul class="liste">' +
            (r.taches
              .map(function (t) {
                return (
                  '<li class="' +
                  (t.statut === "fait"
                    ? "fait"
                    : t.echeance < new Date().toISOString().slice(0, 10)
                      ? "en-retard"
                      : "") +
                  '"><label><input type="checkbox" data-tache="' +
                  t._ligne +
                  '"' +
                  (t.statut === "fait" ? " checked" : "") +
                  "> " +
                  esc(String(t.titre).replace(" (" + e.nom + ")", "")) +
                  '</label> <span class="petit">' +
                  jour(t.echeance) +
                  "</span></li>"
                );
              })
              .join("") || '<li class="vide">Aucune tâche.</li>') +
            "</ul>" +
            (r.direction.length
              ? '<h3>Direction</h3><ul class="liste">' +
                r.direction
                  .map(function (d) {
                    return "<li>" + esc(d.objet) + " <strong>" + esc(d.statut) + "</strong></li>";
                  })
                  .join("") +
                '</ul><a href="#/bureau/direction">Gérer les demandes</a>'
              : "") +
            "</section>" +
            '<div><section class="bloc"><h2>Fiche</h2><dl class="infos">' +
            [
              ["Lieu", esc(e.lieu)],
              ["Responsable", esc(e.responsable)],
              ["Autorisation", esc(e.autorisation)],
              ["Budget", e.budget ? euros(e.budget) : ""],
              ["Participants", esc(e.participants)],
              ["Bilan", esc(e.bilan)]
            ]
              .filter(function (y) {
                return y[1];
              })
              .map(function (y) {
                return "<dt>" + y[0] + "</dt><dd>" + y[1] + "</dd>";
              })
              .join("") +
            "</dl>" +
            (modifier ? '<button class="lien" id="modif-evt">Modifier la fiche et le bilan</button>' : "") +
            '</section><section class="bloc"><h2>Page du site</h2>' +
            (r.page
              ? "<p><strong>" +
                esc(r.page.nom) +
                "</strong>" +
                (r.page.enLigne ? "" : ' <span class="pastille pastille--alerte">hors ligne</span>') +
                "<br>" +
                esc(r.page.accroche) +
                '</p><div class="boutons"><a class="bouton bouton--clair" target="_blank" rel="noopener" href="' +
                esc(etat.site) +
                "/evenements/" +
                esc(r.page.slug) +
                '">Voir</a><a class="bouton bouton--clair" href="#/evenements/site">Modifier</a></div>'
              : '<p class="note">Aucune page du site n’est reliée.</p>') +
            '</section><section class="bloc"><h2>Jour J</h2><button class="bouton bouton--clair" id="checklist">Imprimer la checklist</button>' +
            (r.contacts ? '<p class="petit">Contacts d’urgence : ' + esc(r.contacts) + "</p>" : "") +
            "</section></div></div>" +
            '<div id="guide-evt"></div>'
        );
        fichesGuide("evenements", $("#guide-evt", v));
        var m = $("#modif-evt", v);
        if (m)
          m.addEventListener("click", function () {
            var def = etat.schema._evenements_orga;
            // Billetterie, page et objectif se choisissent dans une liste, pas à la main.
            formulaireLigne(
              Object.assign({}, def, {
                cols: def.cols.filter(function (c) {
                  return ["id", "billetterie", "evenement", "objectif"].indexOf(c.cle) < 0;
                })
              }),
              e,
              recharger
            );
          });
        var re = $("#relier", v);
        if (re)
          re.addEventListener("click", function () {
            relierEvenement(r, recharger);
          });
        $("#checklist", v).addEventListener("click", function () {
          imprimer(
            "Checklist · " + e.nom + " · " + e.date,
            '<ul class="checklist">' +
              r.checklist
                .map(function (c) {
                  return "<li>☐ " + esc(c) + "</li>";
                })
                .join("") +
              "</ul>" +
              (r.contacts ? "<h3>Contacts d’urgence</h3><p>" + esc(r.contacts) + "</p>" : "")
          );
        });
        $$("[data-tache]", v).forEach(function (c) {
          c.addEventListener("change", function () {
            api("tache-etat", { ligne: c.getAttribute("data-tache"), statut: c.checked ? "fait" : "à faire" })
              .then(function () {
                c.closest("li").classList.toggle("fait", c.checked);
              })
              .catch(echec);
          });
        });
      })
      .catch(echec);
  }

  function relierEvenement(r, apres) {
    var e = r.evenement;
    var choisie = r.billets.relie ? r.billets.relie.slug : "";
    var boite = ouvrirFenetre(
      '<h2>Billetterie et page du site</h2><form class="pile"><div class="champ"><label>Billetterie HelloAsso<select name="billetterie"><option value="">Aucune</option>' +
        r.billetteries
          .map(function (b) {
            return (
              '<option value="' +
              esc(b.slug) +
              '"' +
              (b.slug === choisie ? " selected" : "") +
              ">" +
              esc(b.titre + " (" + b.annee + ")") +
              "</option>"
            );
          })
          .join("") +
        '</select></label></div><div class="champ"><label>Nombre de places, ou objectif<input type="number" min="0" name="objectif" value="' +
        esc(r.billets.objectif || "") +
        '"></label><small>HelloAsso ne donne pas ce nombre : écris-le ici pour voir la jauge.</small></div><div class="champ"><label>Page du site<select name="evenement"><option value="">Aucune</option>' +
        r.pages
          .map(function (p) {
            return (
              '<option value="' +
              esc(p.slug) +
              '"' +
              (p.slug === e.evenement ? " selected" : "") +
              ">" +
              esc(p.nom) +
              "</option>"
            );
          })
          .join("") +
        '</select></label></div><div class="actions"><button class="bouton">Enregistrer</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target;
      api("evenement-relier", {
        id: e.id,
        billetterie: f.billetterie.value,
        objectif: f.objectif.value,
        evenement: f.evenement.value
      })
        .then(function () {
          fermerFenetre();
          message("Enregistré.", "ok");
          apres();
        })
        .catch(echec);
    });
  }

  /* ================================================================== Clubs, actualités, bureau, site, réglages */

  ROUTES.clubs = function (p) {
    if (p[0]) return pageClub(p[0], p[1]);
    api("clubs")
      .then(function (r) {
        // Un responsable n'a qu'un club : on l'ouvre directement.
        if (r.clubs.length === 1 && etat.moi.role === "club") return pageClub(r.clubs[0].slug);
        var creer = peut("clubs", "creer") && etat.moi.role !== "club";
        var groupe = function (t, liste) {
          if (!liste.length) return "";
          return (
            (t ? '<h2 class="suite">' + t + "</h2>" : "") +
            '<ul class="cartes">' +
            liste
              .map(function (c) {
                var manque = [c.whatsapp ? "" : "WhatsApp", c.acces ? "" : "mail du responsable"].filter(Boolean);
                return (
                  '<li class="carte"><a href="#/clubs/' +
                  encodeURIComponent(c.slug) +
                  '"><strong>' +
                  esc(c.nom) +
                  "</strong><span>" +
                  esc(c.quand || "horaire à préciser") +
                  '</span><span class="petit">' +
                  c.inscrits +
                  " inscrit(s)" +
                  (c.responsables ? " · " + esc(c.responsables) : "") +
                  "</span>" +
                  (c.enLigne ? "" : '<span class="pastille pastille--alerte">hors ligne</span>') +
                  (manque.length && c.statut === "actif"
                    ? '<span class="petit">Manque : ' + manque.join(", ") + "</span>"
                    : "") +
                  "</a></li>"
                );
              })
              .join("") +
            "</ul>"
          );
        };
        var actifs = r.clubs.filter(function (c) {
          return c.statut === "actif";
        });
        var v = vue(
          titre("Clubs et pôles", creer ? '<button class="bouton" id="nouveau-club">+ Club</button>' : "") +
            '<p class="note">Tout est sur la fiche du club : ses infos, sa page du site, son groupe WhatsApp, ses responsables et ses inscrits.</p>' +
            '<div class="barre"><input type="search" id="q-club" placeholder="Chercher un club" aria-label="Chercher un club"></div>' +
            groupe("", actifs) +
            groupe(
              "En sommeil",
              r.clubs.filter(function (c) {
                return c.statut !== "actif";
              })
            )
        );
        $("#q-club", v).addEventListener("input", function () {
          var q = simple(this.value);
          $$(".carte", v).forEach(function (c) {
            c.hidden = q && simple(c.textContent).indexOf(q) < 0;
          });
        });
        var n = $("#nouveau-club", v);
        if (n)
          n.addEventListener("click", function () {
            chargerSchema()
              .then(function (s) {
                formulaireLigne(
                  s.clubs,
                  null,
                  function () {
                    ROUTES.clubs([]);
                  },
                  { statut: "actif", publie: "oui" }
                );
              })
              .catch(echec);
          });
      })
      .catch(echec);
  };

  function pageClub(slug, partie) {
    Promise.all([api("club-fiche", { slug: slug }), chargerSchema()])
      .then(function (x) {
        var r = x[0];
        var c = r.club;
        var modifier = peut("clubs", "modifier");
        var base = "clubs/" + encodeURIComponent(slug);
        var actif = partie || "infos";
        var recharger = function () {
          pageClub(slug, partie);
        };
        var v = vue(
          (etat.moi.role === "club" ? "" : '<p><a href="#/clubs">← Tous les clubs</a></p>') +
            titre(
              c.nom,
              (vrai(c.publie) ? "" : '<span class="pastille pastille--alerte">hors ligne</span>') +
                '<a class="bouton bouton--clair" target="_blank" rel="noopener" href="' +
                esc(etat.site) +
                "/clubs/" +
                esc(slug) +
                '">Voir sur le site</a>'
            ) +
            onglets(
              [
                [base, "Infos"],
                [base + "/page", "Page du site"]
              ]
                .concat(r.contacts ? [[base + "/contacts", "WhatsApp et responsables"]] : [])
                .concat(r.inscrits ? [[base + "/inscrits", "Inscrits (" + r.inscrits.length + ")"]] : []),
              partie ? base + "/" + partie : base
            ) +
            '<div id="zone"></div>'
        );
        var z = $("#zone", v);
        if (actif === "page") {
          z.innerHTML =
            '<p class="note">Seulement pour les clubs qui ont une grande page, comme le Théâtre ou Musica : chaque partie devient un onglet de la page. Un petit club n’en a pas besoin, sa description suffit.</p><div id="parties"></div>';
          tableau("sections", $("#parties", z), {
            sansAide: true,
            filtre: function (o) {
              return o.club === slug || simple(o.club) === simple(c.nom);
            },
            initiales: { club: slug },
            cacher: ["club", "slug"]
          }).catch(echec);
          return;
        }
        if (actif === "contacts" && r.contacts) return contactsClub(z, r, slug, modifier, recharger);
        if (actif === "inscrits" && r.inscrits) return inscritsClub(z, r, c);
        z.innerHTML =
          '<section class="bloc"><dl class="infos">' +
          etat.schema.clubs.cols
            .filter(function (k) {
              return !k.avance && k.cle !== "nom" && k.cle !== "ordre" && c[k.cle];
            })
            .map(function (k) {
              var t = k.type === "case" ? (vrai(c[k.cle]) ? "Oui" : "Non") : c[k.cle];
              return (
                "<dt>" +
                esc(k.titre) +
                "</dt><dd>" +
                (/^https:\/\//.test(t)
                  ? '<a href="' + esc(t) + '" target="_blank" rel="noopener">Ouvrir</a>'
                  : esc(t)) +
                "</dd>"
              );
            })
            .join("") +
          "</dl>" +
          (modifier ? '<button class="bouton" id="modif-club">Modifier</button>' : "") +
          "</section>";
        var m = $("#modif-club", z);
        if (m)
          m.addEventListener("click", function () {
            formulaireLigne(etat.schema.clubs, c, recharger);
          });
      })
      .catch(echec);
  }

  function contactsClub(z, r, slug, modifier, recharger) {
    var chef = etat.moi.role === "club";
    z.innerHTML =
      '<form class="pile bloc"><div class="champ"><label>Lien du groupe WhatsApp<input type="url" name="whatsapp" placeholder="https://chat.whatsapp.com/…"' +
      (modifier ? "" : " readonly") +
      '></label><small>Montré seulement aux adhérents inscrits au club.</small></div><div class="champ"><label>Mails des responsables<input name="emails"' +
      (modifier && !chef ? "" : " readonly") +
      "></label><small>" +
      (chef
        ? "Pour ajouter un responsable, demande au bureau."
        : "Séparés par des virgules. Jamais montrés sur le site.") +
      "</small></div>" +
      (modifier ? '<div class="actions"><button class="bouton">Enregistrer</button></div>' : "") +
      "</form>" +
      ((r.acces || []).length
        ? '<section class="bloc"><h2>Accès à l’Espace élus</h2><p class="note">Avec un accès, un responsable modifie la page de son club, publie des actualités et voit ses inscrits.</p><ul class="liste">' +
          r.acces
            .map(function (a) {
              return (
                "<li><span>" +
                esc(a.email) +
                "</span>" +
                (a.entre
                  ? '<span class="pastille">a un accès</span>'
                  : peut("acces", "modifier")
                    ? '<button class="bouton bouton--clair" data-acces="' + esc(a.email) + '">Donner un accès</button>'
                    : '<span class="petit">pas d’accès</span>') +
                "</li>"
              );
            })
            .join("") +
          "</ul></section>"
        : "");
    var f = $("form", z);
    f.whatsapp.value = r.prive.whatsapp || "";
    f.emails.value = r.prive.emails || "";
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      api("club-prive", { slug: slug, whatsapp: f.whatsapp.value, emails: f.emails.value })
        .then(function () {
          message("Enregistré.", "ok");
          recharger();
        })
        .catch(echec);
    });
    $$("[data-acces]", z).forEach(function (b) {
      b.addEventListener("click", function () {
        var mail = b.getAttribute("data-acces");
        confirmer(
          "Donner un accès ?",
          "<strong>" +
            esc(mail) +
            "</strong> pourra modifier la page du club, publier des actualités et voir le nom et la classe des inscrits. Tu peux retirer l’accès à tout moment.",
          "Donner l’accès",
          function () {
            api("acces-enregistrer", { email: mail, role: "club", perimetre: "club:" + slug, actif: true })
              .then(function () {
                fermerFenetre();
                message("Accès donné. La personne se connecte avec un code reçu par mail.", "ok", 8000);
                recharger();
              })
              .catch(echec);
          }
        );
      });
    });
  }

  function inscritsClub(z, r, c) {
    z.innerHTML =
      '<section class="bloc">' +
      (r.inscrits.length
        ? '<div class="barre"><input type="search" id="q-inscrit" placeholder="Nom ou classe" aria-label="Rechercher un inscrit"><button class="bouton bouton--clair" id="imprimer-inscrits">Imprimer la liste</button></div><table class="table"><thead><tr><th>Élève</th><th>Classe</th><th>Inscrit le</th></tr></thead><tbody>' +
          r.inscrits
            .map(function (i) {
              return (
                "<tr><td><strong>" +
                esc([i.prenom, i.nom].join(" ").trim() || i.email || "Nom inconnu") +
                "</strong>" +
                (i.adherent ? "" : ' <span class="pastille pastille--alerte">pas adhérent cette année</span>') +
                (i.email ? '<br><span class="petit">' + esc(i.email) + "</span>" : "") +
                "</td><td>" +
                esc(i.classe) +
                "</td><td>" +
                date(i.date) +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table>"
        : '<p class="note">Personne n’a encore rejoint le club depuis le site.</p>') +
      '<p class="note">Ces noms restent entre responsables : ne les publie pas et ne les transmets pas.</p></section>';
    var q = $("#q-inscrit", z);
    if (!q) return;
    q.addEventListener("input", function () {
      var t = simple(q.value);
      $$("tbody tr", z).forEach(function (l) {
        l.hidden = t && simple(l.textContent).indexOf(t) < 0;
      });
    });
    $("#imprimer-inscrits", z).addEventListener("click", function () {
      imprimer(
        "Inscrits · " + c.nom,
        '<table class="table"><thead><tr><th>Élève</th><th>Classe</th><th>Présent</th></tr></thead><tbody>' +
          r.inscrits
            .map(function (i) {
              return (
                "<tr><td>" + esc([i.nom, i.prenom].join(" ")) + "</td><td>" + esc(i.classe) + "</td><td>☐</td></tr>"
              );
            })
            .join("") +
          "</tbody></table>"
      );
    });
  }

  ROUTES.actualites = function (p) {
    if (p[0] === "newsletter" && p[1]) return pageLettre(p[1]);
    var bureau = etat.moi.role === "admin" || etat.moi.role === "bureau";
    pageOnglets(
      "Actualités et agenda",
      "actualites",
      [
        ["actualites", "Actualités"],
        ["agenda", "Agenda"],
        [
          "publications",
          "Dernières publications",
          function () {
            return bureau;
          },
          pagePublications
        ],
        [
          "newsletter",
          "Newsletter",
          function () {
            return bureau;
          },
          pageNewsletters
        ]
      ],
      p[0]
    );
  };

  /** Ce que les clubs et les pôles ont publié, avec un bouton pour retirer du site. */
  function pagePublications(z) {
    api("publications")
      .then(function (r) {
        z.innerHTML =
          '<p class="note">Les clubs et les pôles publient sans validation. Ici, tu vois qui a publié quoi et tu peux retirer un article du site tout de suite. Pour retirer l’accès de quelqu’un : <a href="#/acces">Accès</a>.</p>' +
          (r.publications.length
            ? '<ul class="liste bloc">' +
              r.publications
                .map(function (p, i) {
                  return (
                    "<li><span><strong>" +
                    esc(p.titre) +
                    '</strong><br><span class="petit">' +
                    (p.onglet === "agenda" ? "Agenda" : "Actualité") +
                    " · " +
                    esc(p.par) +
                    " · " +
                    date(p.date) +
                    "</span></span>" +
                    (!p.existe
                      ? '<span class="petit">supprimé ou renommé</span>'
                      : p.enLigne
                        ? '<button class="bouton bouton--clair" data-retirer="' + i + '">Retirer du site</button>'
                        : '<span class="pastille">hors ligne</span>') +
                    "</li>"
                  );
                })
                .join("") +
              "</ul>"
            : "<p>Rien de publié depuis la mise à jour.</p>");
        $$("[data-retirer]", z).forEach(function (b) {
          b.addEventListener("click", function () {
            var p = r.publications[Number(b.getAttribute("data-retirer"))];
            api("enregistrer", { onglet: p.onglet, ligne: p.ligne, v: p.v, valeurs: { publie: false } })
              .then(function () {
                message("Retiré du site. Le texte est gardé, hors ligne.", "ok");
                pagePublications(z);
              })
              .catch(echec);
          });
        });
      })
      .catch(echec);
  }

  /* ================================================================== Newsletter */

  var TYPES_BLOCS = {
    evenements: "Événements",
    actus: "Actualités",
    calendrier: "Calendrier (automatique)",
    texte: "Texte libre",
    bouton: "Bouton",
    image: "Image"
  };
  var STATUT_LETTRE = { brouillon: "Brouillon", "envoi en cours": "Envoi en cours", envoyée: "Envoyée" };

  function pageNewsletters(zone) {
    api("newsletters")
      .then(function (r) {
        zone.innerHTML =
          '<div class="chiffres"><div class="chiffre"><span class="chiffre__valeur">' +
          r.abonnes +
          "</span><span>abonnés</span></div></div>" +
          (peut("actualites", "creer")
            ? '<p><a class="bouton" href="#/actualites/newsletter/nouvelle">+ Nouvelle newsletter</a></p>'
            : "") +
          '<p class="note">La newsletter se remplit toute seule avec l’agenda et les actualités du site. Tu ajustes, tu copies pour l’ENT et tu envoies aux abonnés.</p>' +
          (r.newsletters.length
            ? '<ul class="liste bloc">' +
              r.newsletters
                .map(function (n) {
                  return (
                    '<li><a href="#/actualites/newsletter/' +
                    esc(n.id) +
                    '"><strong>' +
                    esc(n.titre) +
                    '</strong></a> <span class="petit">modifiée le ' +
                    date(n.maj_le) +
                    '</span> <span class="pastille' +
                    (n.statut === "brouillon" ? "" : " pastille--alerte") +
                    '">' +
                    esc(STATUT_LETTRE[n.statut] || n.statut) +
                    (n.total ? " · " + n.envoyes + " / " + n.total : "") +
                    "</span></li>"
                  );
                })
                .join("") +
              "</ul>"
            : '<p class="vide">Aucune newsletter pour le moment.</p>');
      })
      .catch(echec);
  }

  /** Nouvelle newsletter déjà remplie avec ce que le site connaît. */
  function lettreParDefaut(sources, newsletters) {
    var numero =
      newsletters.reduce(function (m, n) {
        var x = String(n.titre).match(/n°\s*(\d+)/);
        return x ? Math.max(m, Number(x[1])) : m;
      }, 1) + 1;
    var mois = new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    var evenements = sources.evenements.slice(0, 8).map(function (e, i) {
      return Object.assign({}, e, { une: i === 0 });
    });
    return {
      numero: String(numero),
      titre: "",
      date: mois.charAt(0).toUpperCase() + mois.slice(1),
      intro:
        "Bonjour à toutes et à tous,\n\nVoici les nouvelles de la MDL et les prochains rendez-vous à ne pas manquer.",
      signature: "À très vite,\n**L’équipe de la MDL**",
      blocs: [
        { type: "evenements", titre: "À venir", elements: evenements },
        { type: "actus", titre: "Ça s’est passé", elements: sources.actus.slice(0, 3) },
        { type: "calendrier", titre: "Le calendrier", elements: [] }
      ].filter(function (b) {
        return b.type === "calendrier" || b.elements.length;
      })
    };
  }

  function pageLettre(id) {
    var nouvelle = id === "nouvelle";
    Promise.all([
      appel("newsletter-sources"),
      api("newsletters"),
      nouvelle ? Promise.resolve(null) : appel("newsletter", { id: id })
    ])
      .then(function (r) {
        var n = r[2] ? r[2].newsletter : { id: "", statut: "brouillon", maj_le: "", total: 0, envoyes: 0 };
        var contenu = r[2] ? n.contenu : lettreParDefaut(r[0], r[1].newsletters);
        editeurLettre(n, contenu, r[0], r[1]);
      })
      .catch(echec);
  }

  /** Affiche la mise en page de la newsletter : les styles sont posés un par un (la page interdit les styles en ligne). */
  function poserLettre(html, cible) {
    var source = new DOMParser().parseFromString(html, "text/html").body;
    var copier = function (de, vers) {
      Array.prototype.forEach.call(de.childNodes, function (x) {
        if (x.nodeType === 3) return vers.appendChild(document.createTextNode(x.textContent));
        if (x.nodeType !== 1) return;
        var e = document.createElement(x.tagName);
        Array.prototype.forEach.call(x.attributes, function (a) {
          if (a.name === "style") e.style.cssText = a.value;
          else if (
            /^(href|src|alt|width|height|align|bgcolor|cellpadding|cellspacing|border|role|colspan)$/.test(a.name)
          )
            e.setAttribute(a.name, a.value);
        });
        if (x.tagName === "A") {
          e.target = "_blank";
          e.rel = "noopener";
        }
        copier(x, e);
        vers.appendChild(e);
      });
    };
    cible.textContent = "";
    copier(source, cible);
  }

  function editeurLettre(n, c, sources, infos) {
    var modifie = !n.id;
    var fige = n.statut === "envoi en cours" || !peut("actualites", n.id ? "modifier" : "creer");
    var adresse = location.hash;
    var html = function () {
      return window.MDL_LETTRE.html(c, { site: sources.site, lienEnLigne: n.lien || "" });
    };
    var v = vue(
      '<p><a href="#/actualites/newsletter">← Newsletters</a></p>' +
        titre(
          c.titre || "Newsletter n° " + c.numero,
          '<span class="pastille" id="etat-lettre">' +
            esc(STATUT_LETTRE[n.statut] || n.statut) +
            (n.total ? " · " + n.envoyes + " / " + n.total : "") +
            "</span>"
        ) +
        (fige && n.statut === "envoi en cours"
          ? '<p class="alerte">L’envoi est en cours : il continue tout seul, même si tu fermes la page.</p>'
          : "") +
        '<div class="lettre"><form class="lettre__form" id="form-lettre"></form><div class="lettre__apercu"><div class="boutons lettre__actions">' +
        (fige ? "" : '<button type="button" class="bouton" id="l-enregistrer">Enregistrer</button>') +
        '<button type="button" class="bouton bouton--clair" id="l-copier">Copier pour l’ENT</button>' +
        (peut("actualites", "modifier")
          ? '<button type="button" class="bouton bouton--clair" id="l-test">M’envoyer un test</button>'
          : "") +
        (peut("actualites", "valider") && n.statut === "brouillon"
          ? '<button type="button" class="bouton" id="l-envoyer">Envoyer aux abonnés</button>'
          : "") +
        '</div><div class="lettre__page" id="l-apercu"></div></div></div>'
    );
    var form = $("#form-lettre", v);
    var attente = 0;
    var apercu = function () {
      clearTimeout(attente);
      attente = setTimeout(function () {
        poserLettre(html(), $("#l-apercu", v));
      }, 120);
    };

    var texte = function (chemin, libelle, valeur, grand, aide) {
      var champ = grand
        ? '<textarea rows="' + grand + '" data-chemin="' + chemin + '">' + esc(valeur) + "</textarea>"
        : '<input data-chemin="' + chemin + '" value="' + esc(valeur) + '">';
      return (
        '<div class="champ"><label>' +
        libelle +
        champ +
        "</label>" +
        (aide ? "<small>" + aide + "</small>" : "") +
        "</div>"
      );
    };
    var outils = function (chemin, i, total, nom) {
      return (
        '<span class="lettre__outils"><button type="button" data-monter="' +
        chemin +
        '"' +
        (i === 0 ? " disabled" : "") +
        ' aria-label="Monter ' +
        esc(nom) +
        '">↑</button><button type="button" data-descendre="' +
        chemin +
        '"' +
        (i === total - 1 ? " disabled" : "") +
        ' aria-label="Descendre ' +
        esc(nom) +
        '">↓</button><button type="button" data-retirer="' +
        chemin +
        '" aria-label="Retirer ' +
        esc(nom) +
        '">✕</button></span>'
      );
    };
    var element = function (b, e, i, j) {
      var ch = "blocs." + i + ".elements." + j;
      var ev = b.type === "evenements";
      return (
        '<details class="lettre__element"' +
        (e.titre ? "" : " open") +
        "><summary>" +
        esc(e.titre || "Nouveau") +
        (ev && e.une ? ' <span class="pastille pastille--alerte">à la une</span>' : "") +
        outils(ch, j, b.elements.length, e.titre || "l’élément") +
        "</summary>" +
        texte(ch + ".titre", "Titre", e.titre) +
        (ev
          ? '<div class="lettre__deux"><div class="champ"><label>Jour<input type="date" data-chemin="' +
            ch +
            '.jour" value="' +
            esc(e.jour) +
            '"></label><small>Sert au calendrier.</small></div>' +
            texte(ch + ".date", "Date affichée", e.date) +
            texte(ch + ".lieu", "Lieu", e.lieu) +
            texte(ch + ".prix", "Prix", e.prix) +
            "</div>"
          : "") +
        texte(ch + ".texte", "Texte", e.texte, 3) +
        '<div class="lettre__deux">' +
        texte(ch + ".lien", "Lien (https://…)", e.lien) +
        (ev ? texte(ch + ".bouton", "Texte du bouton", e.bouton) : "") +
        "</div>" +
        (ev
          ? texte(ch + ".image", "Image (adresse https://…)", e.image) +
            '<div class="champ champ--case"><label><input type="checkbox" data-chemin="' +
            ch +
            '.une"' +
            (e.une ? " checked" : "") +
            "> À la une (grande carte bleue)</label></div>"
          : "") +
        "</details>"
      );
    };
    var bloc = function (b, i) {
      var liste = b.type === "evenements" || b.type === "actus";
      var source = b.type === "evenements" ? sources.evenements : sources.actus;
      var pris = (b.elements || []).map(function (e) {
        return e.titre;
      });
      var libres = liste
        ? source
            .map(function (e, k) {
              return { e: e, k: k };
            })
            .filter(function (x) {
              return pris.indexOf(x.e.titre) < 0;
            })
        : [];
      var ch = "blocs." + i;
      return (
        '<section class="bloc lettre__bloc"><h2>' +
        TYPES_BLOCS[b.type] +
        outils(ch, i, c.blocs.length, TYPES_BLOCS[b.type]) +
        "</h2>" +
        (b.type === "bouton" ? "" : texte(ch + ".titre", "Titre du bloc", b.titre)) +
        (b.type === "calendrier"
          ? '<p class="note">Il reprend toutes les dates des événements ci-dessus : il ne peut pas les contredire.</p>'
          : "") +
        (b.type === "texte"
          ? texte(ch + ".texte", "Texte", b.texte, 6, "**gras** et [texte du lien](https://…)")
          : "") +
        (b.type === "bouton"
          ? texte(ch + ".texte", "Texte du bouton", b.texte) + texte(ch + ".lien", "Lien (https://…)", b.lien)
          : "") +
        (b.type === "image"
          ? texte(ch + ".image", "Adresse de l’image (https://…)", b.image) +
            texte(ch + ".texte", "Description", b.texte)
          : "") +
        (liste
          ? b.elements
              .map(function (e, j) {
                return element(b, e, i, j);
              })
              .join("") +
            '<div class="champ"><label>Ajouter<select data-ajouter-element="' +
            i +
            '"><option value="">Choisir…</option>' +
            libres
              .map(function (x) {
                return (
                  '<option value="' + x.k + '">' + esc((x.e.date ? x.e.date + " · " : "") + x.e.titre) + "</option>"
                );
              })
              .join("") +
            '<option value="vide">Autre (à écrire)</option></select></label></div>'
          : "") +
        "</section>"
      );
    };
    var dessiner = function () {
      form.innerHTML =
        '<fieldset class="lettre__cadre"' +
        (fige ? " disabled" : "") +
        '><section class="bloc"><h2>En-tête</h2><div class="lettre__deux">' +
        texte("numero", "Numéro", c.numero) +
        texte("date", "Date affichée", c.date) +
        "</div>" +
        texte("titre", "Titre (vide : « Newsletter n° … »)", c.titre) +
        texte("intro", "Introduction", c.intro, 5, "**gras** et [texte du lien](https://…)") +
        "</section>" +
        c.blocs.map(bloc).join("") +
        '<section class="bloc"><h2>Ajouter un bloc</h2><div class="boutons">' +
        Object.keys(TYPES_BLOCS)
          .map(function (t) {
            return (
              '<button type="button" class="bouton bouton--clair" data-bloc="' + t + '">' + TYPES_BLOCS[t] + "</button>"
            );
          })
          .join("") +
        "</div></section>" +
        '<section class="bloc"><h2>Signature</h2>' +
        texte("signature", "Signature", c.signature, 3) +
        "</section>" +
        (n.id && n.statut === "brouillon" && peut("actualites", "supprimer")
          ? '<p><button type="button" class="lien" id="l-supprimer">Supprimer ce brouillon</button></p>'
          : "") +
        "</fieldset>";
      var s = $("#l-supprimer", form);
      if (s)
        s.addEventListener("click", function () {
          if (!window.confirm("Supprimer définitivement ce brouillon ?")) return;
          api("newsletter-supprimer", { id: n.id })
            .then(function () {
              modifie = false;
              location.hash = "#/actualites/newsletter";
            })
            .catch(echec);
        });
      apercu();
    };
    var viser = function (chemin) {
      var parts = chemin.split(".");
      var dernier = parts.pop();
      return {
        parent: parts.reduce(function (o, k) {
          return o[k];
        }, c),
        cle: dernier
      };
    };
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
    });
    form.addEventListener("input", function (ev) {
      var ch = ev.target.getAttribute("data-chemin");
      if (!ch) return;
      var x = viser(ch);
      x.parent[x.cle] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value;
      modifie = true;
      apercu();
    });
    form.addEventListener("change", function (ev) {
      var i = ev.target.getAttribute("data-ajouter-element");
      if (i === null || !ev.target.value) return;
      var b = c.blocs[Number(i)];
      var source = b.type === "evenements" ? sources.evenements : sources.actus;
      b.elements.push(
        ev.target.value === "vide"
          ? { titre: "", jour: "", date: "", lieu: "", prix: "", texte: "", lien: "", bouton: "" }
          : Object.assign({}, source[Number(ev.target.value)])
      );
      modifie = true;
      dessiner();
    });
    form.addEventListener("click", function (ev) {
      var b = ev.target.closest("button");
      if (!b) return;
      var t = b.getAttribute("data-bloc");
      if (t) {
        c.blocs.push({ type: t, titre: "", texte: "", lien: "", image: "", elements: [] });
        modifie = true;
        return dessiner();
      }
      var ch = b.getAttribute("data-monter") || b.getAttribute("data-descendre") || b.getAttribute("data-retirer");
      if (!ch) return;
      ev.preventDefault();
      var x = viser(ch);
      var k = Number(x.cle);
      var y = x.parent.splice(k, 1)[0];
      if (b.hasAttribute("data-monter")) x.parent.splice(k - 1, 0, y);
      if (b.hasAttribute("data-descendre")) x.parent.splice(k + 1, 0, y);
      modifie = true;
      dessiner();
    });

    /** Enregistre si besoin, puis continue. */
    var enregistrer = function () {
      if (!modifie) return Promise.resolve();
      return api("newsletter-enregistrer", { id: n.id, maj_le: n.maj_le, contenu: c }).then(function (r) {
        modifie = false;
        n.id = r.id;
        n.maj_le = r.maj_le || "";
        if (location.hash === adresse && /nouvelle$/.test(adresse)) {
          adresse = "#/actualites/newsletter/" + r.id;
          history.replaceState(null, "", adresse);
        }
      });
    };
    var occuper = function (b, fn) {
      b.disabled = true;
      fn()
        .catch(echec)
        .then(function () {
          b.disabled = false;
        });
    };
    var brancher = function (id, fn) {
      var b = $(id, v);
      if (b)
        b.addEventListener("click", function () {
          occuper(b, fn);
        });
    };
    brancher("#l-enregistrer", function () {
      return enregistrer().then(function () {
        message("Newsletter enregistrée.", "ok");
      });
    });
    brancher("#l-copier", function () {
      return copierLettre(html(), $("#l-apercu", v)).then(function () {
        message("Copiée : ouvre un nouveau message dans l’ENT et colle (Ctrl+V, ou Cmd+V sur Mac).", "ok");
      });
    });
    brancher("#l-test", function () {
      return enregistrer()
        .then(function () {
          return api("newsletter-test", { id: n.id });
        })
        .then(function (r) {
          message("Test envoyé à " + r.email + ".", "ok");
        });
    });
    brancher("#l-envoyer", function () {
      return enregistrer().then(function () {
        confirmerEnvoi(n, c, infos);
      });
    });
    dessiner();
  }

  function copierLettre(html, apercu) {
    if (navigator.clipboard && window.ClipboardItem)
      return navigator.clipboard
        .write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([apercu.innerText], { type: "text/plain" })
          })
        ])
        .catch(function () {
          return copierSelection(apercu);
        });
    return copierSelection(apercu);
  }
  function copierSelection(zone) {
    var s = window.getSelection();
    var p = document.createRange();
    p.selectNodeContents(zone);
    s.removeAllRanges();
    s.addRange(p);
    var ok = document.execCommand("copy");
    s.removeAllRanges();
    return ok
      ? Promise.resolve()
      : Promise.reject(new Error("Ton navigateur refuse la copie : sélectionne l’aperçu et copie-le."));
  }

  function confirmerEnvoi(n, c, infos) {
    var jours = infos.parJour ? Math.ceil(infos.abonnes / infos.parJour) : 0;
    var boite = ouvrirFenetre(
      "<h2>Envoyer « " +
        esc(c.titre || "Newsletter n° " + c.numero) +
        " »</h2><p>Elle partira à <strong>" +
        infos.abonnes +
        " abonné(s)</strong>, un mail par personne, avec un lien de désinscription. Elle sera aussi mise en ligne sur le site.</p>" +
        (jours > 1 || !infos.parJour
          ? '<p class="alerte alerte--moyenne">Google limite les mails par jour : il en reste ' +
            infos.parJour +
            " aujourd’hui. L’envoi continuera tout seul les jours suivants.</p>"
          : "") +
        '<p class="note">Un envoi ne peut pas être annulé. As-tu relu le test reçu par mail ?</p><div class="actions"><button class="bouton" id="envoyer-oui">Envoyer maintenant</button></div>'
    );
    $("#envoyer-oui", boite).addEventListener("click", function () {
      var b = this;
      b.disabled = true;
      api("newsletter-envoyer", { id: n.id })
        .then(function (r) {
          fermerFenetre();
          message("C’est parti pour " + r.total + " abonné(s) !", "ok");
          location.hash = "#/actualites/newsletter";
        })
        .catch(function (e) {
          b.disabled = false;
          echec(e);
        });
    });
  }

  ROUTES.bureau = function (p) {
    pageOnglets(
      "Bureau",
      "bureau",
      [
        ["taches", "Tâches", null, { initiales: { statut: "à faire", assignee: etat.moi.email } }],
        [
          "messages",
          "Messages reçus",
          function () {
            return voit("messages");
          },
          function (z) {
            pageMessages(z);
          }
        ],
        [
          "reunions",
          "Réunions",
          null,
          function (z) {
            pageReunions(z);
          }
        ],
        ["decisions", "Décisions"],
        ["direction", "Demandes à la direction"],
        ["contacts", "Fournisseurs et partenaires"],
        ["votes", "Votes", null, pageVotes]
      ].map(function (x) {
        var cles = {
          taches: "_taches",
          decisions: "_decisions",
          direction: "_demandes_direction",
          contacts: "_contacts_pro"
        };
        if (cles[x[0]] && typeof x[3] !== "function") {
          var opts = x[3];
          return [
            x[0],
            x[1],
            x[2],
            function (z) {
              tableau(cles[x[0]], z, opts).catch(echec);
            }
          ];
        }
        return x;
      }),
      p[0]
    );
  };

  /** Votes : la liste habituelle, plus l'annonce aux adhérents. */
  function pageVotes(z) {
    z.innerHTML = '<div id="annonces"></div><div id="votes"></div>';
    var modifier = peut("bureau", "modifier");
    var afficher = function () {
      tableau("_votes", $("#votes", z), { apres: annonces }).catch(echec);
      annonces();
    };
    var annonces = function () {
      if (!modifier) return;
      api("lister", { onglet: "_votes" })
        .then(function (r) {
          var ouverts = r.lignes.filter(function (v) {
            return vrai(v.ouvert);
          });
          $("#annonces", z).innerHTML = ouverts.length
            ? '<section class="bloc"><h2>Prévenir les adhérents</h2><ul class="liste">' +
              ouverts
                .map(function (v) {
                  return (
                    "<li><span>" +
                    esc(v.titre) +
                    '</span><button class="bouton bouton--clair" data-annoncer="' +
                    esc(v.id) +
                    '">Annoncer ce vote</button></li>'
                  );
                })
                .join("") +
              "</ul></section>"
            : "";
          $$("[data-annoncer]", z).forEach(function (b) {
            b.addEventListener("click", function () {
              annoncerVote(b.getAttribute("data-annoncer"));
            });
          });
        })
        .catch(echec);
    };
    afficher();
  }

  function annoncerVote(id) {
    api("vote-annonce", { id: id })
      .then(function (a) {
        var boite = ouvrirFenetre(
          '<h2>Annoncer le vote</h2><p class="note">Un bandeau s’affiche déjà dans l’espace des adhérents.</p><h3>Message pour l’ENT et WhatsApp</h3><textarea rows="8" id="texte-vote" aria-label="Message à copier"></textarea><div class="actions"><button class="bouton" id="copier-vote">Copier le message</button></div><h3 class="suite">Mail à tous les adhérents</h3>' +
            (a.prevenu
              ? "<p>Déjà envoyé le " + date(a.prevenu) + ".</p>"
              : a.possible
                ? "<p>" +
                  a.nombre +
                  ' adhérents recevront un mail, en quelques heures.</p><button class="bouton bouton--clair" id="mail-vote">Envoyer à tous les adhérents</button>'
                : "<p>Pas possible aujourd’hui : " +
                  a.nombre +
                  " adhérents, et " +
                  a.parJour +
                  " mails disponibles. Un compte Gmail gratuit est limité à 100 par jour ; avec Google Workspace, ce bouton s’activera tout seul.</p>")
        );
        var t = $("#texte-vote", boite);
        t.value = a.texte;
        $("#copier-vote", boite).addEventListener("click", function () {
          t.select();
          navigator.clipboard.writeText(t.value).then(
            function () {
              message("Message copié.", "ok");
            },
            function () {
              message("Sélectionne le texte et copie-le avec Ctrl+C.", "erreur");
            }
          );
        });
        var m = $("#mail-vote", boite);
        if (m)
          m.addEventListener("click", function () {
            confirmer(
              "Envoyer " + a.nombre + " mails ?",
              "Chaque adhérent reçoit un mail avec le lien pour voter. C’est possible une seule fois par vote.",
              "Envoyer",
              function () {
                api("vote-prevenir", { id: id })
                  .then(function (x) {
                    fermerFenetre();
                    message(x.nombre + " mails en route.", "ok", 8000);
                  })
                  .catch(echec);
              }
            );
          });
      })
      .catch(echec);
  }

  function pageMessages(z) {
    api("lister", { onglet: "_formulaires" })
      .then(function (r) {
        var lignes = r.lignes.slice().reverse();
        z.innerHTML =
          '<p class="note">Ce que les visiteurs envoient par les formulaires du site : contact, idée, création de club. Le même message arrive aussi par mail. Change son état pour que l’équipe sache qui s’en occupe.</p><ul class="liste messages-site">' +
          (lignes
            .map(function (m) {
              return (
                '<li class="' +
                (m.statut === "nouveau" ? "ligne--attente" : "") +
                '"><details><summary><strong>' +
                esc(m.formulaire) +
                "</strong> · " +
                date(m.date) +
                " · " +
                esc(m.statut) +
                '<br><span class="petit">' +
                esc(m.resume) +
                '</span></summary><pre class="message-texte">' +
                esc(m.donnees) +
                "</pre>" +
                (peut("bureau", "modifier")
                  ? '<div class="boutons">' +
                    ["en cours", "traité"]
                      .map(function (s) {
                        return (
                          '<button class="bouton bouton--clair" data-etat="' +
                          s +
                          '" data-ligne="' +
                          m._ligne +
                          '">' +
                          s +
                          "</button>"
                        );
                      })
                      .join("") +
                    (m.email
                      ? '<a class="bouton bouton--clair" href="mailto:' + encodeURIComponent(m.email) + '">Répondre</a>'
                      : "") +
                    "</div>"
                  : "") +
                "</details></li>"
              );
            })
            .join("") || '<li class="vide">Aucun message.</li>') +
          "</ul>";
        $$("[data-etat]", z).forEach(function (b) {
          b.addEventListener("click", function () {
            api("message-etat", { ligne: b.getAttribute("data-ligne"), statut: b.getAttribute("data-etat") })
              .then(function () {
                pageMessages(z);
              })
              .catch(echec);
          });
        });
      })
      .catch(echec);
  }

  function pageReunions(z) {
    z.innerHTML = '<div id="reu"></div>';
    tableau("_reunions", $("#reu", z), { initiales: { date: new Date().toISOString().slice(0, 10) } })
      .then(function () {
        if (!peut("bureau", "modifier")) return;
        $$(".ligne", z).forEach(function (li) {
          var b = document.createElement("button");
          b.className = "lien";
          b.textContent = "Compte rendu";
          b.addEventListener("click", function () {
            api("compte-rendu", { ligne: li.getAttribute("data-ligne") })
              .then(function (r) {
                window.open(r.url, "_blank", "noopener");
              })
              .catch(echec);
          });
          li.appendChild(b);
        });
      })
      .catch(echec);
  }

  ROUTES.guide = function (p) {
    api("lister", { onglet: "_guide" })
      .then(function (r) {
        var fiche =
          p[0] &&
          r.lignes.filter(function (f) {
            return f.id === p[0];
          })[0];
        if (fiche) {
          var v = vue(
            '<p><a href="#/guide">← Guide</a></p>' +
              titre(fiche.titre) +
              '<p class="petit">' +
              esc(fiche.rubrique) +
              (fiche.maj_le ? " · mis à jour le " + date(fiche.maj_le) : "") +
              '</p><article class="fiche">' +
              texteRiche(fiche.texte) +
              "</article>" +
              (peut("guide", "modifier")
                ? '<button class="bouton bouton--clair" id="modif">Modifier la fiche</button>'
                : "")
          );
          var m = $("#modif", v);
          if (m)
            m.addEventListener("click", function () {
              chargerSchema().then(function (s) {
                formulaireLigne(
                  s._guide,
                  Object.assign({}, fiche, { maj_le: new Date().toISOString().slice(0, 19), maj_par: etat.moi.email }),
                  function () {
                    ROUTES.guide(p);
                  }
                );
              });
            });
          return;
        }
        var rubriques = {};
        r.lignes.forEach(function (f) {
          (rubriques[f.rubrique || "Autres"] = rubriques[f.rubrique || "Autres"] || []).push(f);
        });
        var v2 = vue(
          titre(
            "Guide de la MDL",
            peut("guide", "creer") ? '<button class="bouton" id="nouvelle">+ Fiche</button>' : ""
          ) +
            '<input type="search" id="q-guide" placeholder="Chercher une procédure" aria-label="Chercher dans le guide">' +
            Object.keys(rubriques)
              .map(function (k) {
                return (
                  '<section class="bloc"><h2>' +
                  esc(k) +
                  '</h2><ul class="liste">' +
                  rubriques[k]
                    .map(function (f) {
                      return (
                        '<li data-texte="' +
                        esc((f.titre + " " + f.texte).toLowerCase()) +
                        '"><a href="#/guide/' +
                        encodeURIComponent(f.id) +
                        '">' +
                        esc(f.titre) +
                        "</a></li>"
                      );
                    })
                    .join("") +
                  "</ul></section>"
                );
              })
              .join("") ||
            '<p class="note">Le guide est vide : un admin peut l’importer depuis le document « Procédures/conseils MDL » (voir INSTALLATION-HUB.md).</p>'
        );
        $("#q-guide", v2).addEventListener("input", function () {
          var q = this.value.toLowerCase();
          $$("[data-texte]", v2).forEach(function (li) {
            li.hidden = q && li.getAttribute("data-texte").indexOf(q) < 0;
          });
        });
        var n = $("#nouvelle", v2);
        if (n)
          n.addEventListener("click", function () {
            chargerSchema().then(function (s) {
              formulaireLigne(
                s._guide,
                null,
                function () {
                  ROUTES.guide([]);
                },
                { maj_par: etat.moi.email }
              );
            });
          });
      })
      .catch(echec);
  };

  /* ================================================================== Édition du site */

  /**
   * Écrans de réglages : { clé: [titre, explication, page du site, réglages] }. Chaque écran s'enregistre d'un coup.
   */
  var ECRANS_REGLAGES = {
    bandeau: [
      "Annonce en haut du site",
      "Un bandeau rose en haut de toutes les pages : ouverture d’une billetterie, vote, date limite…",
      "/",
      ["bandeau_texte", "bandeau_lien", "bandeau_fin", "bandeau_mode"]
    ],
    accueil: [
      "Photo et textes de l’accueil",
      "La grande photo, le titre et la vidéo tout en haut de la page d’accueil.",
      "/",
      [
        "accueil_photo",
        "accueil_photo_credit",
        "accueil_surtitre",
        "accueil_titre",
        "accueil_accroche",
        "video_youtube",
        "accueil_video_texte"
      ]
    ],
    infos: [
      "Adhésion, année et contact",
      "Ces informations sont reprises partout sur le site.",
      "/adherer",
      ["adhesion_prix", "adhesion_lien", "annee_scolaire", "email_contact", "adresse"]
    ],
    rapport: [
      "Bilan du rapport annuel",
      "Les chiffres et le bilan de la page « Rapport annuel ». Le titre et le texte de la page se changent dans « Textes des pages ».",
      "/la-mdl/rapport-annuel",
      ["rapport_chiffres", "rapport_reussites", "rapport_ameliorer"]
    ],
    histoire: [
      "Grandes dates et calendrier",
      "La frise de « Notre histoire », l’année mois par mois et la version des statuts de « Comment fonctionne la MDL ? ».",
      "/la-mdl/histoire",
      ["frise_dates", "calendrier_mdl", "statuts_version"]
    ],
    messages: [
      "Page introuvable, chargement et adresse",
      "On y touche rarement.",
      "/page-introuvable",
      ["erreur_titre", "erreur_texte", "chargement_texte", "site_url"]
    ]
  };

  /** L'accueil de l'édition, par endroit du site : [écran, nom, explication, mots pour la recherche, module]. */
  var PLAN_EDITION = [
    [
      "Page d’accueil",
      [
        [
          "bandeau",
          "Annonce en haut du site",
          "Le bandeau rose, sur toutes les pages",
          "bandeau alerte message urgent"
        ],
        ["accueil", "Photo et textes de l’accueil", "Grande photo, titre, vidéo", "image titre video youtube credit"],
        ["tuiles", "Grandes photos", "Les six photos « Ce que fait la MDL »", "tuiles images accueil"],
        ["chiffres", "Grands chiffres", "Adhérents, clubs, année de création…", "nombre statistiques accueil"]
      ]
    ],
    [
      "Pages",
      [
        [
          "pages",
          "Textes des pages",
          "Qui sommes-nous, Histoire, S’engager, Mentions légales…",
          "texte page parents confidentialite presse"
        ],
        ["faq", "Questions fréquentes", "Les réponses de la page Aide", "faq aide"],
        ["documents", "Documents à télécharger", "Statuts, rapports, fiches", "pdf statuts fichiers"],
        ["rapport", "Bilan du rapport annuel", "Chiffres, réussites, améliorations", "rapport bilan"],
        [
          "histoire",
          "Grandes dates et calendrier",
          "La frise et l’année mois par mois",
          "frise histoire dates statuts"
        ],
        ["budget", "Budget", "Les chiffres de « Où va ton adhésion ? »", "argent comptes depenses recettes"]
      ]
    ],
    [
      "Équipe et contact",
      [
        ["equipe", "Équipe", "Les élus, année par année", "elus president bureau photo membres"],
        [
          "infos",
          "Adhésion, année et contact",
          "Prix, lien HelloAsso, mail, adresse",
          "prix adhesion helloasso adresse mail annee"
        ],
        ["contacts", "Contacts", "Qui reçoit les messages du site", "mail adresse formulaire"]
      ]
    ],
    [
      "Événements et clubs",
      [
        [
          "#/evenements/site",
          "Pages des événements",
          "Bals, tournois, pulls, yearbook, salles",
          "soiree bal pull yearbook foyer",
          "evenements"
        ],
        [
          "editions",
          "Éditions passées",
          "Dates, affiches et photos de chaque année",
          "archives photos affiche",
          "evenements"
        ],
        ["#/clubs", "Clubs", "Descriptions, horaires, responsables", "horaire logo responsable", "clubs"],
        ["publications", "Journaux et publications", "Les numéros du Capharnaüm", "journal capharnaum"]
      ]
    ],
    [
      "Formulaires et menus",
      [
        ["formulaires", "Formulaires", "Ouvrir, fermer, changer les questions", "questions candidature inscription"],
        ["menu_mobile", "Menu du téléphone", "Les boutons en bas de l’écran", "menu mobile navigation"],
        ["bas_de_page", "Bas de page", "Liens rapides, contacts, réseaux", "pied footer instagram reseaux"]
      ]
    ],
    [
      "Archives et réglages rares",
      [
        ["annees", "Années de la MDL", "Une page d’archives par année", "archives presidence"],
        ["presse", "Presse", "Les articles sur la MDL", "journal article"],
        ["lettres", "Newsletters envoyées", "La liste se remplit toute seule", "newsletter lettre"],
        ["lieux", "Lieux du plan", "Le plan interactif du lycée", "plan salle carte"],
        [
          "messages",
          "Page introuvable, chargement et adresse",
          "Les petits textes techniques",
          "erreur 404 dragon chargement domaine"
        ]
      ]
    ]
  ];

  /** Où se modifie une ligne ou un réglage : l'adresse de l'écran, avec la ligne à ouvrir. */
  function ecranDe(onglet, ligne, cle) {
    if (onglet === "reglages") {
      var e = Object.keys(ECRANS_REGLAGES).filter(function (k) {
        return ECRANS_REGLAGES[k][3].indexOf(cle) >= 0;
      })[0];
      return "#/site/" + (e || "infos");
    }
    if (onglet === "questions") return "#/site/formulaires/" + encodeURIComponent(cle || "");
    return "#/site/" + onglet + (ligne ? "/l" + ligne : "");
  }
  function nomOnglet(cle) {
    return cle === "reglages" ? "Réglages du site" : etat.schema && etat.schema[cle] ? etat.schema[cle].nom : cle;
  }

  ROUTES.site = function (p) {
    chargerSchema()
      .then(function (s) {
        var cle = p[0] || "";
        if (!cle) return accueilSite();
        if (cle === "reglages") return (location.hash = "#/site/infos");
        if (ECRANS_REGLAGES[cle]) return pageReglagesSite(cle);
        if (cle === "formulaires" && p[1] && !/^l\d+$/.test(p[1])) return pageFormulaireSite(p[1]);
        if (!s[cle] || !s[cle].public) return accueilSite();
        var ligne = Number((String(p[1] || "").match(/^l(\d+)$/) || [])[1] || 0);
        var adresse = adressePublique(cle, {}).replace(/\/$/, "") || "/";
        var v = vue(
          retourSite() +
            titre(
              s[cle].nom,
              ["publications", "formulaires", "annees", "editions", "pages"].indexOf(cle) < 0
                ? lienSite(adresse, "Voir sur le site", "bouton bouton--clair")
                : ""
            ) +
            '<div id="zone"></div>'
        );
        var options = { ouvrir: cle === "formulaires" ? 0 : ligne };
        if (cle === "formulaires")
          options.clic = function (o) {
            location.hash = "#/site/formulaires/" + encodeURIComponent(o.slug);
          };
        return tableau(cle, $("#zone", v), options);
      })
      .catch(echec);
  };
  function retourSite(texte, adresse) {
    return '<p><a href="' + (adresse || "#/site") + '">← ' + esc(texte || "Édition du site") + "</a></p>";
  }

  function accueilSite() {
    var s = etat.schema;
    var visible = function (x) {
      if (x[0].charAt(0) === "#") return peut(x[4], "voir");
      if (ECRANS_REGLAGES[x[0]]) return !!s.reglages;
      return !!s[x[0]];
    };
    var adresse = function (x) {
      return x[0].charAt(0) === "#" ? x[0] : "#/site/" + x[0];
    };
    var v = vue(
      titre("Édition du site", lienSite("/", "Voir le site", "bouton bouton--clair")) +
        '<form class="recherche-site" role="search"><label for="cherche-site">Que veux-tu changer ?</label>' +
        '<div><input type="search" id="cherche-site" placeholder="Un mot ou une phrase du site : « 15 € », « foyer », « Musica »…" autocomplete="off"><button class="bouton">Chercher</button></div></form>' +
        '<div id="trouves"></div>' +
        '<div id="plan-site">' +
        '<div class="raccourcis-site">' +
        (s.actualites && s.actualites.actions.indexOf("creer") >= 0
          ? '<button class="bouton" data-nouveau="actualites">+ Écrire un article</button>'
          : "") +
        (s.agenda && s.agenda.actions.indexOf("creer") >= 0
          ? '<button class="bouton" data-nouveau="agenda">+ Ajouter une date</button>'
          : "") +
        (s.reglages ? '<a class="bouton bouton--clair" href="#/site/bandeau">Annonce en haut du site</a>' : "") +
        '</div><div id="controles"></div><div class="plan-site">' +
        PLAN_EDITION.map(function (g) {
          var liste = g[1].filter(visible);
          if (!liste.length) return "";
          return (
            '<section class="bloc"><h2>' +
            g[0] +
            "</h2><ul>" +
            liste
              .map(function (x) {
                return (
                  '<li><a href="' +
                  adresse(x) +
                  '"><strong>' +
                  esc(x[1]) +
                  '</strong><span class="petit">' +
                  esc(x[2]) +
                  '</span></a><span data-compte-site="' +
                  esc(x[0]) +
                  '"></span></li>'
                );
              })
              .join("") +
            "</ul></section>"
          );
        }).join("") +
        '</div><div id="recents"></div></div>'
    );
    $$("[data-nouveau]", v).forEach(function (b) {
      b.addEventListener("click", function () {
        formulaireLigne(s[b.getAttribute("data-nouveau")], null, null);
      });
    });
    brancherRecherche(v, visible, adresse);
    api("site-etat")
      .then(function (r) {
        if (!document.contains(v) || !$("#controles", v)) return;
        montrerControles(v, r);
      })
      .catch(echec);
  }

  function montrerControles(v, r) {
    $$("[data-compte-site]", v).forEach(function (x) {
      var cle = x.getAttribute("data-compte-site");
      var c = r.comptes[cle];
      if (cle === "bandeau") x.innerHTML = r.bandeau ? '<em class="pastille">affichée</em>' : "";
      else if (c && c.caches) x.innerHTML = '<em class="pastille">' + c.caches + " hors ligne</em>";
    });
    var ligne = function (p) {
      return (
        "<li><span>" +
        esc(p.texte) +
        '</span><a class="lien" href="' +
        esc(ecranDe(p.onglet, p.ligne, p.cle)) +
        '">Corriger</a></li>'
      );
    };
    var graves = r.problemes.filter(function (p) {
      return p.grave;
    });
    var autres = r.problemes.filter(function (p) {
      return !p.grave;
    });
    $("#controles", v).innerHTML =
      (graves.length
        ? '<section class="alerte alerte--haute"><h2>À corriger</h2><ul class="liste">' +
          graves.map(ligne).join("") +
          "</ul></section>"
        : "") +
      (autres.length
        ? '<details class="bloc"><summary>' +
          (autres.length > 1 ? autres.length + " détails à vérifier" : "1 détail à vérifier") +
          ' sur le site</summary><ul class="liste">' +
          autres.map(ligne).join("") +
          "</ul></details>"
        : "") +
      (!r.problemes.length
        ? '<p class="note">Contrôle du site : rien à corriger (liens, formulaires, photos de soirée, coordonnées).</p>'
        : "");
    var peutDefaire = peut("site", "valider");
    $("#recents", v).innerHTML = r.recents.length
      ? '<details class="bloc"><summary>Derniers changements</summary><ul class="liste">' +
        r.recents
          .map(function (h) {
            return (
              "<li><span><strong>" +
              esc(h.onglet === "editions" ? nomChoix("editions", "evenement", h.quoi) : h.quoi || "(sans titre)") +
              '</strong> · <span class="petit">' +
              esc(nomOnglet(h.onglet)) +
              "<br>" +
              { ajout: "Ajouté", suppression: "Supprimé", modification: "Modifié" }[h.type] +
              " par " +
              esc(h.par) +
              ", " +
              date(h.date) +
              "</span></span>" +
              (peutDefaire && h.type !== "ajout"
                ? '<button class="bouton bouton--clair" data-defaire="' +
                  h.id +
                  '">' +
                  (h.type === "suppression" ? "Remettre" : "Annuler ce changement") +
                  "</button>"
                : "") +
              "</li>"
            );
          })
          .join("") +
        "</ul></details>"
      : "";
    $$("[data-defaire]", v).forEach(function (b) {
      b.addEventListener("click", function () {
        restaurer(b.getAttribute("data-defaire"), accueilSite);
      });
    });
  }

  /** Recherche : les écrans tout de suite, puis tous les textes du site avec « Chercher » (ou Entrée). */
  function brancherRecherche(v, visible, adresse) {
    var champCherche = $("#cherche-site", v);
    var zone = $("#trouves", v);
    var numero = 0;
    var simple = function (t) {
      return enAdresse(t).replace(/-/g, " ");
    };
    var ecrans = function (q) {
      var res = [];
      PLAN_EDITION.forEach(function (g) {
        g[1].filter(visible).forEach(function (x) {
          if (simple(x[1] + " " + x[2]).indexOf(q) >= 0 || (" " + x[3]).indexOf(" " + q) >= 0) res.push(x);
        });
      });
      return res;
    };
    var dessiner = function (q, textes, total) {
      var l = ecrans(simple(q));
      $("#plan-site", v).hidden = !!q;
      if (!q) return (zone.innerHTML = "");
      zone.innerHTML =
        (l.length
          ? '<section class="bloc"><h2>Écrans</h2><ul class="liste">' +
            l
              .map(function (x) {
                return (
                  '<li><a href="' +
                  adresse(x) +
                  '"><strong>' +
                  esc(x[1]) +
                  '</strong></a><span class="petit">' +
                  esc(x[2]) +
                  "</span></li>"
                );
              })
              .join("") +
            "</ul></section>"
          : "") +
        (textes
          ? '<section class="bloc"><h2>Dans les textes du site</h2>' +
            (textes.length
              ? '<ul class="liste">' +
                textes
                  .map(function (x) {
                    return (
                      '<li><span><a href="' +
                      esc(ecranDe(x.onglet, x.ligne, x.cle)) +
                      '"><strong>' +
                      esc(x.onglet === "editions" ? nomChoix("editions", "evenement", x.nom) : x.nom) +
                      '</strong></a> · <span class="petit">' +
                      esc(nomOnglet(x.onglet)) +
                      "<br>" +
                      esc(x.extrait) +
                      "</span></span></li>"
                    );
                  })
                  .join("") +
                "</ul>" +
                (total > textes.length
                  ? '<p class="note">Et ' + (total - textes.length) + " autres : précise ta recherche.</p>"
                  : "")
              : '<p class="note">Aucun texte ne contient « ' + esc(q) + " ». Essaie avec moins de mots.</p>") +
            "</section>"
          : '<p class="note">Appuie sur « Chercher » pour chercher aussi dans tous les textes du site.</p>');
    };
    champCherche.addEventListener("input", function () {
      numero++;
      dessiner(this.value.trim());
    });
    $(".recherche-site", v).addEventListener("submit", function (e) {
      e.preventDefault();
      var q = champCherche.value.trim();
      if (q.length < 3) return message("Écris au moins trois lettres.", "erreur");
      var n = ++numero;
      api("site-chercher", { q: q })
        .then(function (r) {
          if (n === numero) dessiner(q, r.resultats, r.total);
        })
        .catch(echec);
    });
  }

  /** Un écran de réglages : tous les champs ensemble, un seul bouton Enregistrer. */
  function pageReglagesSite(cle) {
    var e = ECRANS_REGLAGES[cle];
    api("site-reglages")
      .then(function (r) {
        var liste = e[3]
          .map(function (k) {
            return r.reglages.filter(function (x) {
              return x.cle === k;
            })[0];
          })
          .filter(Boolean);
        var montre = function (x) {
          return x.valeur || x.defaut;
        };
        var v = vue(
          retourSite() +
            titre(e[0], lienSite(e[2], "Voir sur le site", "bouton bouton--clair")) +
            '<p class="note">' +
            esc(e[1]) +
            "</p>" +
            '<form class="pile bloc formulaire">' +
            liste
              .map(function (x) {
                var c = { cle: x.cle, titre: x.nom, aide: x.aide, type: x.type };
                if (/^choix:/.test(x.type)) {
                  c.type = "choix";
                  c.choix = x.type.slice(6).split("|");
                }
                if (x.type === "interne") {
                  c.type = "lien";
                  c.interne = true;
                }
                if (x.cle === "bandeau_texte" || x.cle === "erreur_texte") c.type = "long";
                return champ(c, montre(x));
              })
              .join("") +
            (r.modifiable
              ? '<div class="actions"><button class="bouton">Enregistrer</button><button type="button" class="bouton bouton--clair" data-apercu>Aperçu sur le site</button>' +
                (cle === "bandeau" && liste[0].valeur
                  ? '<button type="button" class="lien" data-vider>Retirer l’annonce</button>'
                  : "") +
                "</div>"
              : '<p class="note">Seul le bureau modifie ces réglages.</p>') +
            "</form>"
        );
        var form = $("form", v);
        brancherChamps(form);
        if (!r.modifiable)
          $$("input, select, textarea, button", form).forEach(function (x) {
            x.disabled = true;
          });
        /** Seulement ce qui a changé (un texte d'origine laissé tel quel ne compte pas). */
        var changes = function () {
          var res = {};
          liste.forEach(function (x) {
            var n = form.elements[x.cle].value.trim();
            var a = montre(x).trim();
            if (/^(paires|liste)/.test(x.type))
              a = a
                .split("\n")
                .map(function (l) {
                  return l
                    .split("|")
                    .map(function (y) {
                      return y.trim();
                    })
                    .join(" | ");
                })
                .join("\n");
            if (n !== a) res[x.cle] = n;
          });
          return res;
        };
        var suivre = function () {
          modifsEnAttente = Object.keys(changes()).length > 0;
        };
        form.addEventListener("input", suivre);
        form.addEventListener("change", suivre);
        var sauver = function (valeurs) {
          var avant = {};
          Object.keys(valeurs).forEach(function (k) {
            avant[k] = liste.filter(function (x) {
              return x.cle === k;
            })[0].valeur;
          });
          return api("site-reglages-enregistrer", { valeurs: valeurs, avant: avant })
            .then(function () {
              modifsEnAttente = false;
              if (valeurs.annee_scolaire) etat.annee = valeurs.annee_scolaire;
              message("Enregistré. Le site est à jour dans une minute ou deux.", "ok");
              pageReglagesSite(cle);
            })
            .catch(echec);
        };
        form.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var valeurs = changes();
          if (!Object.keys(valeurs).length) return message("Rien n’a changé.");
          sauver(valeurs);
        });
        var voir = $("[data-apercu]", form);
        if (voir)
          voir.addEventListener("click", function () {
            ouvrirApercu(
              "reglages",
              "cle",
              liste.map(function (x) {
                return { avant: { cle: x.cle }, apres: { cle: x.cle, valeur: form.elements[x.cle].value.trim() } };
              }),
              e[2]
            );
          });
        var vider = $("[data-vider]", form);
        if (vider)
          vider.addEventListener("click", function () {
            sauver({ bandeau_texte: "" });
          });
      })
      .catch(echec);
  }

  /** Un formulaire du site : ses réglages, où il s'affiche, et ses questions. */
  function pageFormulaireSite(slug) {
    api("lister", { onglet: "formulaires" })
      .then(function (r) {
        var def = etat.schema.formulaires;
        var f = r.lignes.filter(function (x) {
          return String(x.slug) === slug;
        })[0];
        if (!f) {
          location.hash = "#/site/formulaires";
          return;
        }
        var recharger = function () {
          pageFormulaireSite(slug);
        };
        var v = vue(
          retourSite("Formulaires", "#/site/formulaires") +
            titre(
              nomLigne(def, f),
              def.actions.indexOf("modifier") >= 0
                ? '<button class="bouton" id="regler">Réglages du formulaire</button>'
                : ""
            ) +
            '<section class="bloc"><p><strong>' +
            (vrai(f.ouvert) ? "Ouvert" : "Fermé") +
            "</strong>" +
            (f.ouverture ? " · ouvre le " + date(f.ouverture) : "") +
            (f.fermeture ? " · ferme le " + date(f.fermeture) : "") +
            (vrai(f.adherents) ? " · réservé aux adhérents" : "") +
            '</p><p id="pose" class="petit"></p></section><h2>Questions</h2><div id="zone"></div>'
        );
        var b = $("#regler", v);
        if (b)
          b.addEventListener("click", function () {
            formulaireLigne(def, f, function () {
              location.hash === "#/site/formulaires/" + encodeURIComponent(slug) ? recharger() : 0;
            });
          });
        tableau("questions", $("#zone", v), {
          filtre: function (o) {
            return String(o.formulaire) === slug;
          },
          initiales: { formulaire: slug, type: "text" },
          cacher: ["formulaire"]
        }).catch(echec);
        // Où est-il affiché ? Un formulaire qui n'est posé nulle part ne se voit pas.
        Promise.all(
          ["pages", "sections", "evenements"].map(function (k) {
            return etat.schema[k] ? api("lister", { onglet: k }) : { lignes: [] };
          })
        )
          .then(function (x) {
            var ou = [];
            ["pages", "sections", "evenements"].forEach(function (k, i) {
              x[i].lignes.forEach(function (o) {
                if (String(o.corps || o.description || "").indexOf("[form:" + slug + "]") >= 0)
                  ou.push(lienSite(adressePublique(k, o), o.titre || o.nom));
              });
            });
            var n = $("#pose", v);
            if (!n) return;
            if (slug === "contact") ou.push(lienSite("/aide/contacts", "Contacts"));
            n.innerHTML = ou.length
              ? "Affiché sur : " + ou.join(", ")
              : "Il n’est affiché sur aucune page. Ouvre une page dans « Textes des pages », puis « Insérer un bloc… » et choisis ce formulaire.";
          })
          .catch(echec);
      })
      .catch(echec);
  }

  var THEMES_REGLAGES = [
    ["Messages vus par les élèves", /^(statut_texte_|distribution_infos)/],
    ["Pulls et T-shirts", /^(seuil_|minimum_|fournisseurs)/],
    ["Événements", /^(retroplanning|checklist_)/],
    ["Adresses et dossiers", /^(dossier_drive|modele_)/],
    ["Autres", /./]
  ];

  ROUTES.reglages = function () {
    Promise.all([api("lister", { onglet: "_hub_reglages" }), chargerSchema()])
      .then(function (x) {
        var def = x[1]._hub_reglages;
        var modifier = def.actions.indexOf("modifier") >= 0;
        var lignes = x[0].lignes;
        var pris = {};
        var v = vue(
          titre(
            "Réglages de l’Espace élus",
            etat.moi.role === "admin"
              ? '<a class="bouton bouton--clair" href="#/annee">Assistant « Nouvelle année »</a>'
              : ""
          ) +
            THEMES_REGLAGES.map(function (t) {
              var liste = lignes.filter(function (o) {
                // Plus utilisé depuis que la Trésorerie montre seulement Paheko.
                return o.cle !== "postes" && !pris[o.cle] && t[1].test(o.cle) && (pris[o.cle] = 1);
              });
              if (!liste.length) return "";
              return (
                '<section class="bloc"><h2>' +
                t[0] +
                '</h2><ul class="liste reglages">' +
                liste
                  .map(function (o) {
                    return (
                      "<li><span><strong>" +
                      esc(o.libelle) +
                      "</strong>" +
                      (o.aide ? '<br><span class="petit">' + esc(o.aide) + "</span>" : "") +
                      '<br><span class="lignes-texte reglages__valeur">' +
                      (String(o.valeur) ? esc(o.valeur) : "(vide)") +
                      "</span></span>" +
                      (modifier
                        ? '<button class="bouton bouton--clair" data-reglage="' + o._ligne + '">Modifier</button>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul></section>"
              );
            }).join("")
        );
        $$("[data-reglage]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            formulaireLigne(
              def,
              lignes.filter(function (o) {
                return String(o._ligne) === b.getAttribute("data-reglage");
              })[0],
              ROUTES.reglages
            );
          });
        });
      })
      .catch(echec);
  };

  /* ================================================================== Accès et journal */

  ROUTES.acces = function () {
    api("acces")
      .then(function (r) {
        var NOMS_ROLES = {
          admin: ["Admin", "Voit et modifie tout, gère les accès."],
          bureau: ["Bureau", "Voit et modifie tout, sauf les accès et les réglages."],
          pole: ["Pôle", "Publie des actualités, prépare les événements, modifie le site. Ne voit aucun nom d’élève."],
          club: [
            "Responsable de club",
            "Modifie la page de son club, publie des actualités, voit le nom et la classe de ses inscrits."
          ],
          fournisseur: [
            "Fournisseur",
            "Voit ses commandes de pulls et les quantités, dépose le visuel et la facture. Jamais un nom d’élève."
          ],
          lecture: ["Lecture seule", "Regarde sans rien modifier, et sans voir les noms."]
        };
        var nomClub = {};
        r.clubs.forEach(function (c) {
          c.codes.forEach(function (k) {
            nomClub["club:" + k] = c.nom;
          });
        });
        var nomGroupe = {};
        r.groupes.forEach(function (g) {
          nomGroupe["groupe:" + g.id.toLowerCase()] = g.nom;
        });
        var codes = function (t) {
          return String(t || "")
            .split(/[;,]/)
            .map(function (x) {
              return x.trim().toLowerCase();
            })
            .filter(Boolean);
        };
        /** « club:echecs ; groupe:tous » → « Échecs, toutes les commandes ». */
        var lisible = function (perimetre) {
          return codes(perimetre)
            .map(function (k) {
              return k === "groupe:tous"
                ? "toutes les commandes"
                : nomClub[k] || nomGroupe[k] || k.replace(/^\w+:/, "");
            })
            .filter(function (x, i, t) {
              return t.indexOf(x) === i;
            })
            .join(", ");
        };
        var admin = peut("acces", "modifier");
        var v = vue(
          titre(
            "Accès à l’Espace élus",
            admin ? '<button class="bouton" id="ajouter">+ Donner un accès</button>' : ""
          ) +
            '<nav class="onglets"><a href="#/acces" aria-current="page">Personnes</a><a href="#/journal">Journal des accès</a></nav>' +
            (r.admins < 2 ? '<p class="alerte alerte--haute">Un seul admin actif : nomme un deuxième admin.</p>' : "") +
            '<ul class="liste acces">' +
            r.acces
              .map(function (a) {
                var droits = r.droits.filter(function (d) {
                  return d.email === a.email;
                });
                return (
                  '<li class="' +
                  (!a.actif || a.expire ? "inactif" : "") +
                  '"><div><strong>' +
                  esc(a.nom || a.email) +
                  "</strong> · " +
                  esc((NOMS_ROLES[a.role] || [a.role])[0]) +
                  (a.perimetre ? " · " + esc(lisible(a.perimetre)) : "") +
                  (a.jusqu_au ? " · jusqu’au " + date(a.jusqu_au) : "") +
                  (!a.actif ? " · inactif" : a.expire ? " · expiré" : "") +
                  '<br><span class="petit">' +
                  esc(a.email) +
                  (a.donnees.length ? " · données : " + esc(a.donnees.join(", ")) : "") +
                  "</span>" +
                  (droits.length
                    ? '<ul class="petit">' +
                      droits
                        .map(function (d) {
                          return (
                            "<li>" +
                            (d.sens === "retrait" ? "− " : "+ ") +
                            esc(d.module + " / " + d.action) +
                            (d.jusqu_au ? " jusqu’au " + date(d.jusqu_au) : "") +
                            " (par " +
                            esc(d.par) +
                            ")" +
                            (admin ? ' <button class="lien" data-annuler="' + d._ligne + '">annuler</button>' : "") +
                            "</li>"
                          );
                        })
                        .join("") +
                      "</ul>"
                    : "") +
                  "</div>" +
                  (admin
                    ? '<div class="boutons"><button class="bouton bouton--clair" data-modifier="' +
                      esc(a.email) +
                      '">Modifier</button><button class="bouton bouton--clair" data-droit="' +
                      esc(a.email) +
                      '">Droit précis</button>' +
                      (a.actif && a.email !== etat.moi.email
                        ? '<button class="bouton bouton--clair" data-comme="' + esc(a.email) + '">Voir comme</button>'
                        : "") +
                      "</div>"
                    : "") +
                  "</li>"
                );
              })
              .join("") +
            "</ul>" +
            '<details class="bloc"><summary>Ce que donne chaque rôle</summary><table class="table petit"><thead><tr><th>Rôle</th><th>Modules</th><th>Données</th></tr></thead><tbody>' +
            r.roles
              .map(function (role) {
                var s = r.socles[role];
                var mods = s.tout
                  ? "tout"
                  : Object.keys(s.modules)
                      .map(function (m) {
                        return m + " (" + s.modules[m].join(", ") + ")";
                      })
                      .join(" ; ");
                return (
                  "<tr><td>" +
                  esc(NOMS_ROLES[role][0]) +
                  "</td><td>" +
                  esc(mods) +
                  "</td><td>" +
                  esc(s.donnees.join(", ") || "–") +
                  "</td></tr>"
                );
              })
              .join("") +
            '</tbody></table><p class="petit">Le statut boursier n’est dans aucun rôle sauf admin : il se donne nommément (« Droit précis » → données → boursier). Un fournisseur ne voit jamais de nom.</p></details>'
        );
        var formAcces = function (a) {
          a = a || {};
          var deja = codes(a.perimetre);
          var boite = ouvrirFenetre(
            "<h2>" +
              (a.email ? "Modifier un accès" : "Donner un accès") +
              '</h2><form class="pile">' +
              '<div class="champ"><label>Mail<input type="email" name="email" required value="' +
              esc(a.email) +
              '"' +
              (a.email ? " readonly" : "") +
              "></label></div>" +
              '<div class="champ"><label>Nom<input name="nom" value="' +
              esc(a.nom) +
              '"></label></div>' +
              '<fieldset class="choix"><legend>Rôle</legend>' +
              r.roles
                .map(function (x) {
                  return (
                    '<label class="choix__carte"><input type="radio" name="role" value="' +
                    x +
                    '" required' +
                    (x === a.role ? " checked" : "") +
                    "><span><strong>" +
                    NOMS_ROLES[x][0] +
                    '</strong><span class="petit">' +
                    NOMS_ROLES[x][1] +
                    "</span></span></label>"
                  );
                })
                .join("") +
              "</fieldset>" +
              '<fieldset class="choix" id="p-club" hidden><legend>Quel club ?</legend><input type="search" id="q-p" placeholder="Chercher un club" aria-label="Chercher un club"><div class="cases">' +
              r.clubs
                .map(function (c, i) {
                  return (
                    '<label><input type="checkbox" data-club="' +
                    i +
                    '"' +
                    (c.codes.some(function (k) {
                      return deja.indexOf("club:" + k) >= 0;
                    })
                      ? " checked"
                      : "") +
                    "> " +
                    esc(c.nom) +
                    "</label>"
                  );
                })
                .join("") +
              "</div></fieldset>" +
              '<fieldset class="choix" id="p-fournisseur" hidden><legend>Quelles commandes ?</legend><label class="choix__carte"><input type="radio" name="etendue" value="tous"' +
              (!deja.length || deja.indexOf("groupe:tous") >= 0 ? " checked" : "") +
              '><span><strong>Toutes les commandes</strong><span class="petit">Y compris les prochaines. Le plus simple.</span></span></label><label class="choix__carte"><input type="radio" name="etendue" value="choix"' +
              (deja.length && deja.indexOf("groupe:tous") < 0 ? " checked" : "") +
              '><span><strong>Seulement certaines</strong></span></label><div class="cases" id="p-groupes">' +
              r.groupes
                .map(function (g) {
                  return (
                    '<label><input type="checkbox" data-groupe="' +
                    esc(g.id) +
                    '"' +
                    (deja.indexOf("groupe:" + g.id.toLowerCase()) >= 0 ? " checked" : "") +
                    "> " +
                    esc(g.nom) +
                    "</label>"
                  );
                })
                .join("") +
              "</div></fieldset>" +
              '<div class="champ"><label>Actif jusqu’au<input type="date" name="jusqu_au" value="' +
              esc(a.jusqu_au) +
              '"></label><small id="aide-fin"></small></div>' +
              '<div class="champ champ--case"><label><input type="checkbox" name="actif"' +
              (a.actif === false ? "" : " checked") +
              "> Accès actif</label></div>" +
              '<p class="alerte" id="resume-acces" hidden></p>' +
              '<div class="actions"><button class="bouton">Enregistrer</button></div></form>'
          );
          var f = $("form", boite);
          var perimetre = function () {
            var role = f.role.value;
            if (role === "club")
              return $$("[data-club]:checked", boite)
                .reduce(function (t, c) {
                  return t.concat(r.clubs[Number(c.getAttribute("data-club"))].codes);
                }, [])
                .map(function (k) {
                  return "club:" + k;
                })
                .join(" ; ");
            if (role === "fournisseur")
              return f.etendue.value === "tous"
                ? "groupe:tous"
                : $$("[data-groupe]:checked", boite)
                    .map(function (c) {
                      return "groupe:" + c.getAttribute("data-groupe");
                    })
                    .join(" ; ");
            // Les autres rôles gardent un ancien périmètre s'ils en avaient un.
            return role === a.role ? a.perimetre || "" : "";
          };
          var suivre = function () {
            var role = f.role.value;
            $("#p-club", boite).hidden = role !== "club";
            $("#p-fournisseur", boite).hidden = role !== "fournisseur";
            $("#p-groupes", boite).hidden = f.etendue.value !== "choix";
            f.jusqu_au.required = role === "fournisseur";
            $("#aide-fin", boite).textContent =
              role === "fournisseur" ? "Obligatoire pour un fournisseur." : "Facultatif : vide = sans fin.";
            var s = $("#resume-acces", boite);
            s.hidden = !role;
            if (role)
              s.textContent =
                NOMS_ROLES[role][0] +
                (lisible(perimetre()) ? " : " + lisible(perimetre()) : "") +
                ". " +
                NOMS_ROLES[role][1];
          };
          boite.addEventListener("change", suivre);
          suivre();
          $("#q-p", boite).addEventListener("input", function () {
            var q = simple(this.value);
            $$("#p-club .cases label", boite).forEach(function (l) {
              l.hidden = q && simple(l.textContent).indexOf(q) < 0;
            });
          });
          f.addEventListener("submit", function (ev) {
            ev.preventDefault();
            var p = perimetre();
            if (f.role.value === "club" && !p) return message("Choisis au moins un club.", "erreur");
            if (f.role.value === "fournisseur" && !p) return message("Choisis au moins une commande.", "erreur");
            api("acces-enregistrer", {
              email: f.email.value,
              nom: f.nom.value,
              role: f.role.value,
              perimetre: p,
              jusqu_au: f.jusqu_au.value,
              actif: f.actif.checked
            })
              .then(function () {
                fermerFenetre();
                message("Accès enregistré.", "ok");
                ROUTES.acces();
              })
              .catch(echec);
          });
        };
        var aj = $("#ajouter", v);
        if (aj)
          aj.addEventListener("click", function () {
            formAcces();
          });
        $$("[data-modifier]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            formAcces(
              r.acces.filter(function (a) {
                return a.email === b.getAttribute("data-modifier");
              })[0]
            );
          });
        });
        $$("[data-droit]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            var boite = ouvrirFenetre(
              "<h2>Droit précis pour " +
                esc(b.getAttribute("data-droit")) +
                '</h2><form class="pile">' +
                '<div class="champ"><label>Ajouter ou retirer<select name="sens"><option value="ajout">ajouter</option><option value="retrait">retirer</option></select></label></div>' +
                '<div class="champ"><label>Module<select name="module"><option value="donnees">données sensibles</option>' +
                r.modules
                  .map(function (m) {
                    return "<option>" + m + "</option>";
                  })
                  .join("") +
                "</select></label></div>" +
                '<div class="champ"><label>Action ou donnée<select name="action">' +
                r.donnees
                  .concat(r.actions)
                  .map(function (a) {
                    return "<option>" + a + "</option>";
                  })
                  .join("") +
                "</select></label></div>" +
                '<div class="champ"><label>Jusqu’au (facultatif)<input type="date" name="jusqu_au"></label></div><div class="actions"><button class="bouton">Enregistrer</button></div></form>'
            );
            $("form", boite).addEventListener("submit", function (ev) {
              ev.preventDefault();
              var f = ev.target;
              api("acces-droit", {
                email: b.getAttribute("data-droit"),
                sens: f.sens.value,
                module: f.module.value,
                action: f.action.value,
                jusqu_au: f.jusqu_au.value
              })
                .then(function () {
                  fermerFenetre();
                  message("Droit enregistré.", "ok");
                  ROUTES.acces();
                })
                .catch(echec);
            });
          });
        });
        $$("[data-annuler]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            api("acces-annuler", { ligne: b.getAttribute("data-annuler") })
              .then(function () {
                ROUTES.acces();
              })
              .catch(echec);
          });
        });
        $$("[data-comme]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            try {
              sessionStorage.setItem(CLE_COMME, b.getAttribute("data-comme"));
            } catch (e) {
              /* rien */
            }
            location.hash = "#/accueil";
            demarrer();
          });
        });
      })
      .catch(echec);
  };

  ROUTES.journal = function () {
    if (!peut("acces", "voir")) return vue("<p>Réservé.</p>");
    api("journal", {})
      .then(function (r) {
        vue(
          titre("Journal des accès") +
            '<nav class="onglets"><a href="#/acces">Personnes</a><a href="#/journal" aria-current="page">Journal des accès</a></nav>' +
            '<p class="note">Connexions, exports, changements de droits et actions sur les données sensibles. Gardé 1 an (3 ans pour les droits, exports et actions sensibles). Ne contient aucune donnée d’élève.</p>' +
            '<table class="table petit"><thead><tr><th>Date</th><th>Qui</th><th>Quoi</th><th>Détail</th></tr></thead><tbody>' +
            r.lignes
              .map(function (l) {
                return (
                  "<tr><td>" +
                  date(l.date) +
                  "</td><td>" +
                  esc(l.email) +
                  "</td><td>" +
                  esc(l.type) +
                  "</td><td>" +
                  esc(l.detail) +
                  "</td></tr>"
                );
              })
              .join("") +
            "</tbody></table>"
        );
      })
      .catch(echec);
  };

  ROUTES.etat = function () {
    if (etat.moi.role !== "admin") return vue("<p>Réservé aux admins.</p>");
    api("etat")
      .then(function (r) {
        var lignes = [];
        var ligne = function (theme, t, ok, detail, lien) {
          lignes.push({ theme: theme, t: t, ok: ok, detail: detail, lien: lien });
        };
        var recent = function (d, heures) {
          return !!d && Date.now() - new Date(d).getTime() < heures * 3600000;
        };
        ligne(
          "Installation",
          "Version " + r.version,
          !r.aInstaller.length,
          r.aInstaller.length
            ? "Il manque des colonnes dans : " +
                esc(r.aInstaller.join(", ")) +
                ". Lance <strong>mettreAJourOnglets</strong> dans le programme de l’API."
            : "Tous les onglets sont à jour"
        );
        ligne("Installation", "Lecture rapide", r.lecture === "ok", r.lecture === "ok" ? "active" : esc(r.lecture));
        ligne(
          "Tâches automatiques",
          "Tâche de chaque heure",
          recent(r.tacheHoraire, 3),
          r.tacheHoraire ? "dernière : " + date(r.tacheHoraire) : "jamais lancée"
        );
        ligne(
          "Tâches automatiques",
          "Tâche de chaque nuit",
          recent(r.tacheQuotidienne, 50),
          r.tacheQuotidienne ? "dernière : " + date(r.tacheQuotidienne) : "jamais lancée"
        );
        ligne(
          "Tâches automatiques",
          "Sauvegarde du Sheet privé",
          recent(r.sauvegarde, 50),
          r.sauvegarde ? "dernière : " + date(r.sauvegarde) : "aucune"
        );
        ligne(
          "HelloAsso",
          "Lien avec HelloAsso",
          r.helloasso.relie && !r.helloasso.erreur,
          !r.helloasso.relie ? "API_URL ou HUB_CLE manquant" : esc(r.helloasso.erreur || "OK")
        );
        ligne(
          "HelloAsso",
          "Dernières ventes reçues",
          r.ventes.some(function (x) {
            return x[1];
          }),
          r.ventes
            .map(function (x) {
              return esc(x[0]) + " : " + (x[1] ? date(x[1]) : "aucune");
            })
            .join(" · ")
        );
        ligne(
          "HelloAsso",
          "Campagnes à classer",
          !r.aClasser,
          r.aClasser ? r.aClasser + " à classer" : "toutes classées",
          "helloasso"
        );
        ligne(
          "Données",
          "Pulls à rattacher",
          !r.aRattacher,
          r.aRattacher ? r.aRattacher + " article(s) sans commande" : "tout est rangé",
          "merch/rattacher"
        );
        ligne(
          "Données",
          "Adhérents vérifiés",
          !r.adherentsAVerifier,
          r.adherents - r.adherentsAVerifier + " sur " + r.adherents,
          "adherents/verifier"
        );
        ligne(
          "Données",
          "Liste du lycée",
          r.eleves > 0,
          r.eleves ? r.eleves + " élèves" + (r.listeLe ? ", importée le " + date(r.listeLe) : "") : "vide",
          "adherents/liste"
        );
        ligne(
          "Services",
          "Compta Paheko",
          r.paheko.configure && !r.paheko.erreur,
          !r.paheko.configure
            ? "identifiants absents des propriétés du script"
            : r.paheko.erreur
              ? esc(r.paheko.erreur)
              : "lue le " + date(r.paheko.synchro)
        );
        ligne(
          "Services",
          "Suivi des colis",
          !r.colis.erreur,
          r.colis.erreur
            ? esc(r.colis.erreur)
            : r.colis.configure
              ? "actif"
              : "pas réglé (facultatif) : les dates d’arrivée s’écrivent à la main"
        );
        ligne(
          "Services",
          "Mails",
          !r.fileMails && r.mailsRestants > 40,
          r.mailsRestants + " encore possibles aujourd’hui, " + r.fileMails + " en attente"
        );
        ligne(
          "Accès",
          "Admins",
          r.admins >= 2,
          r.admins < 2 ? "un seul : nomme un deuxième admin" : r.admins + " admins actifs",
          "acces"
        );
        ligne(
          "Accès",
          "Accès qui se terminent dans le mois",
          true,
          r.expirent.length
            ? r.expirent
                .map(function (x) {
                  return esc(x.nom) + " (" + date(x.le) + ")";
                })
                .join(", ")
            : "aucun",
          "acces"
        );
        ligne("Accès", "Sessions ouvertes", true, String(r.sessions));
        var html = function (liste) {
          return (
            '<ul class="liste etat">' +
            liste
              .map(function (l) {
                return (
                  '<li class="' +
                  (l.ok ? "ok" : "en-retard") +
                  '"><span><strong>' +
                  (l.ok ? "✓ " : "→ ") +
                  esc(l.t) +
                  "</strong><br>" +
                  l.detail +
                  "</span>" +
                  (l.lien ? '<a href="#/' + l.lien + '">Ouvrir</a>' : "") +
                  "</li>"
                );
              })
              .join("") +
            "</ul>"
          );
        };
        var soucis = lignes.filter(function (l) {
          return !l.ok;
        });
        var themes = lignes
          .map(function (l) {
            return l.theme;
          })
          .filter(function (t, i, x) {
            return x.indexOf(t) === i;
          });
        var v = vue(
          titre(
            "État de l’Espace élus",
            '<button class="bouton bouton--clair" id="verifier">Tout vérifier maintenant</button>'
          ) +
            '<p class="alerte ' +
            (soucis.length ? "alerte--moyenne" : "alerte--bonne") +
            '"><strong>' +
            (soucis.length ? soucis.length + " point(s) à regarder" : "Tout va bien") +
            "</strong></p>" +
            (soucis.length ? '<section class="bloc"><h2>À regarder</h2>' + html(soucis) + "</section>" : "") +
            themes
              .map(function (t) {
                var bons = lignes.filter(function (l) {
                  return l.theme === t && l.ok;
                });
                return bons.length
                  ? '<details class="bloc"' +
                      (soucis.length ? "" : " open") +
                      "><summary>" +
                      t +
                      " (" +
                      bons.length +
                      " ✓)</summary>" +
                      html(bons) +
                      "</details>"
                  : "";
              })
              .join("") +
            (r.erreurs.length
              ? '<details class="bloc"><summary>Dernières erreurs techniques (' +
                r.erreurs.length +
                ')</summary><ul class="liste petit">' +
                r.erreurs
                  .map(function (e) {
                    return "<li>" + date(e.date) + " · " + esc(e.detail) + "</li>";
                  })
                  .join("") +
                "</ul></details>"
              : "")
        );
        $("#verifier", v).addEventListener("click", function () {
          var essais = [
            ["HelloAsso", "campagnes-synchro"],
            ["Paheko", "paheko-synchro"]
          ];
          var rates = [];
          Promise.all(
            essais.map(function (x) {
              return api(x[1]).then(
                function (y) {
                  if (y.ok === false) rates.push(x[0] + " : " + (y.raison || "erreur"));
                },
                function (e) {
                  rates.push(x[0] + " : " + e.message);
                }
              );
            })
          ).then(function () {
            message(
              rates.length ? "Problème : " + rates.join(" ; ") : "HelloAsso et Paheko répondent bien.",
              rates.length ? "erreur" : "ok",
              9000
            );
            ROUTES.etat();
          });
        });
      })
      .catch(echec);
  };

  ROUTES.annee = function () {
    if (etat.moi.role !== "admin") return vue("<p>Réservé aux admins.</p>");
    api("annee-apercu")
      .then(function (r) {
        var v = vue(
          titre("Nouvelle année : " + r.actuelle + " → " + r.suivante) +
            '<form class="pile bloc" id="annee"><p>Coche ce que l’assistant doit faire :</p>' +
            r.etapes
              .map(function (e) {
                return (
                  '<div class="champ champ--case"><label><input type="checkbox" name="etape" value="' +
                  e.id +
                  '" checked> ' +
                  esc(e.texte) +
                  "</label></div>"
                );
              })
              .join("") +
            '<div class="champ"><label>Pour confirmer, tape « ' +
            esc(r.suivante) +
            ' »<input name="confirmation" required></label></div><div class="actions"><button class="bouton bouton--danger">Lancer</button></div></form>' +
            '<section class="bloc"><h2>À faire à la main ensuite</h2><ul class="liste">' +
            r.rappels
              .map(function (x) {
                return "<li>☐ " + esc(x) + "</li>";
              })
              .join("") +
            "</ul></section>"
        );
        $("#annee", v).addEventListener("submit", function (ev) {
          ev.preventDefault();
          var f = ev.target;
          api("annee-lancer", {
            confirmation: f.confirmation.value,
            etapes: $$("input[name=etape]:checked", f).map(function (c) {
              return c.value;
            })
          })
            .then(function (x) {
              message("Bienvenue en " + x.annee + " ! Fait : " + x.fait.join(", "), "ok");
              demarrer();
            })
            .catch(echec);
        });
      })
      .catch(echec);
  };

  /* ------------------------------------------------------------------ démarrage */

  var adresseAvant = location.hash;
  window.addEventListener("hashchange", function () {
    if (modifsEnAttente && location.hash !== adresseAvant) {
      if (!window.confirm("Tes modifications ne sont pas enregistrées. Quitter quand même ?")) {
        history.replaceState(null, "", adresseAvant || "#/accueil");
        return;
      }
      modifsEnAttente = false;
    }
    adresseAvant = location.hash;
    route();
  });
  window.addEventListener("beforeunload", function (e) {
    if (modifsEnAttente) e.preventDefault();
  });
  demarrer();
})();
