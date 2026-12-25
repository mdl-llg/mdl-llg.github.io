/* =====================================================================
   Site de la Maison des Lycéens de Louis-le-Grand — application
   Un seul fichier, sans bibliothèque ni compilation. Tout le contenu vient du
   Google Sheet, par l'API Apps Script (adresse dans config.js).

   Sécurité : tout ce qui vient du Sheet ou de l'API est échappé avant d'être
   affiché (esc) ; les autorisations sont toujours vérifiées par l'API, jamais
   seulement ici. Le jeton de session est le seul secret gardé dans le navigateur.
   ===================================================================== */
(function () {
  "use strict";

  var CONFIG = window.MDL_CONFIG || {};
  var BASE = "/";
  var API = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(CONFIG.API_URL || "") ? CONFIG.API_URL : "";
  var DATA = null;
  var CLE_CACHE = "mdl-contenu-v2";
  var CLE_SESSION = "mdl-session";

  /* ================================================================ Outils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /* Adresse prête à mettre dans un attribut : aucun caractère ne permet d'en sortir, même sans esc(). */
  function lien(p) {
    if (!p) return "#";
    p = String(p).replace(/["'<>`\s\\]/g, function (c) {
      return encodeURIComponent(c) === c ? "%27" : encodeURIComponent(c);
    });
    if (/^(https?:|mailto:|tel:|#)/.test(p)) return p;
    return BASE + p.replace(/^\/+/, "");
  }
  function estExterne(p) {
    return /^https?:/.test(p || "");
  }
  function oui(v) {
    return /^(oui|true|vrai|1|x)$/i.test(String(v || "").trim());
  }
  function parOrdre(a, b) {
    return (Number(a.ordre) || 0) - (Number(b.ordre) || 0);
  }
  function stockage(cle, valeur) {
    try {
      if (valeur === undefined) return JSON.parse(localStorage.getItem(cle) || "null");
      if (valeur === null) localStorage.removeItem(cle);
      else localStorage.setItem(cle, JSON.stringify(valeur));
    } catch (e) {
      return null;
    }
  }
  var MOIS = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre"
  ];
  var MOIS_COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var JOURS_ABR = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  var MOIS_ABR = MOIS_COURT;
  function enDate(s) {
    if (!s) return null;
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  function dateLongue(s) {
    var d = enDate(s);
    if (!d) return esc(s || "");
    return (
      JOURS[d.getDay()] +
      " " +
      d.getDate() +
      (d.getDate() === 1 ? "er" : "") +
      " " +
      MOIS[d.getMonth()] +
      " " +
      d.getFullYear()
    );
  }
  function dateCourte(s) {
    var d = enDate(s);
    if (!d) return esc(s || "");
    return d.getDate() + " " + MOIS[d.getMonth()] + " " + d.getFullYear();
  }
  function aujourdhui() {
    var d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function anneeScolaireDe(s) {
    var d = enDate(s);
    if (!d) return "";
    var a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
    return a + "-" + (a + 1);
  }
  function reglage(cle, defaut) {
    var r = (DATA.reglages || []).filter(function (x) {
      return x.cle === cle;
    })[0];
    return r && r.valeur !== "" ? r.valeur : defaut || "";
  }
  /** Crédit de la grande photo : vidé par un élu, il disparaît (avant, le nom d'origine revenait sous une autre photo). */
  function creditAccueil() {
    var pose = (DATA.reglages || []).some(function (x) {
      return x.cle === "accueil_photo_credit";
    });
    return reglage("accueil_photo_credit", pose ? "" : "Photo : Antoine Dupierre");
  }
  /** Texte annuel changé dans l'Espace élus : une ligne par élément, « premier | second ». Vide : le texte d'origine. */
  function lignesReglage(cle, defaut) {
    var v = String(reglage(cle)).trim();
    if (!v) return defaut;
    return v
      .split(/\r?\n/)
      .filter(function (l) {
        return l.trim();
      })
      .map(function (l) {
        if (typeof defaut[0] === "string") return l.trim();
        var i = l.indexOf("|");
        return i < 0 ? ["", l.trim()] : [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      });
  }
  /* Lien Drive → image affichable */
  function image(url, largeur) {
    if (!url) return "";
    var m = String(url).match(/(?:\/d\/|id=)([\w-]{20,})/);
    if (m && /google\.com/.test(url)) return "https://lh3.googleusercontent.com/d/" + m[1] + "=w" + (largeur || 1200);
    return lien(url);
  }
  function visuel(nom, image_, teinte) {
    if (image_) return '<img src="' + esc(image(image_, 800)) + '" alt="" loading="lazy">';
    return (
      '<div class="visuel ' +
      (teinte ? "visuel--" + teinte : "") +
      '"><span class="crochets">' +
      esc(nom) +
      "</span></div>"
    );
  }
  function teinteDe(texte) {
    var t = ["", "nuit", "rose", "ardoise"],
      h = 0;
    for (var i = 0; i < (texte || "").length; i++) h = (h + texte.charCodeAt(i)) % 97;
    return t[h % t.length];
  }
  /* Vidéo YouTube : accepte l'identifiant seul ou n'importe quel lien YouTube */
  function sansAccent(t) {
    return String(t || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }
  function idYoutube(v) {
    var m = String(v || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : String(v || "").trim() || "W346rT5oPos";
  }
  /* Une case « lien » du Google Sheet peut contenir un lien, ou les mots « Bientôt » / « Non disponible » */
  function etatLien(v) {
    v = String(v || "").trim();
    if (!v) return "";
    if (/^(https?:|\/|mailto:|assets\/)/i.test(v)) return "lien";
    if (/bient[oô]t|soon|prochainement/i.test(v)) return "bientot";
    if (/non dispo|indispo|pas dispo/i.test(v)) return "indisponible";
    if (/complet/i.test(v)) return "complet";
    if (/ferm/i.test(v)) return "ferme";
    return "lien";
  }
  function boutonLien(v, texte, classe) {
    var e = etatLien(v);
    if (!e) return "";
    classe = classe || "bouton";
    if (e === "lien")
      return (
        '<a class="' +
        classe +
        '" href="' +
        esc(lien(v)) +
        '"' +
        (estExterne(v) ? ' target="_blank" rel="noopener"' : "") +
        ">" +
        esc(texte) +
        "</a>"
      );
    var t = { bientot: "Bientôt disponible", indisponible: "Non disponible", complet: "Complet", ferme: "Fermé" }[e];
    return '<span class="' + classe + ' bouton--inactif" aria-disabled="true">' + esc(texte) + " · " + t + "</span>";
  }
  /* Ouverture et fermeture datées (billetteries, inscriptions) : renvoie l'état et un texte */
  function etatOuverture(ouverture, fermeture, complet) {
    var maintenant = new Date(),
      o = ouverture ? enDateHeure(ouverture) : null,
      f = fermeture ? enDateHeure(fermeture) : null;
    if (o && !/T\d/.test(String(ouverture))) o.setHours(0, 0, 0);
    if (oui(complet)) return { etat: "complet", texte: "Complet" };
    if (o && maintenant < o) {
      var j = Math.ceil((new Date(o.getFullYear(), o.getMonth(), o.getDate()) - aujourdhui()) / 86400000);
      var heure =
        o.getHours() || o.getMinutes() ? " à " + o.getHours() + " h " + String(o.getMinutes()).padStart(2, "0") : "";
      return {
        etat: "bientot",
        texte: j <= 0 ? "Ouvre aujourd'hui" + heure : j === 1 ? "Ouvre demain" + heure : "Ouvre dans " + j + " jours",
        date: o
      };
    }
    if (f && maintenant > f) return { etat: "ferme", texte: "Fermée" };
    return { etat: "ouvert", texte: "" };
  }
  function enDateHeure(v) {
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return null;
    var d = new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
    if (!m[4]) d.setHours(23, 59, 59); /* une date de fermeture sans heure compte jusqu'au soir */
    return d;
  }
  function boutonBilletterie(o, texte) {
    texte = texte || "Billetterie";
    if (!o || !o.billetterie) return "";
    var et = etatOuverture(o.billetterie_ouverture, o.billetterie_fermeture, o.billetterie_complet);
    if (et.etat === "complet")
      return '<span class="bouton bouton--inactif" aria-disabled="true">' + esc(texte) + " · Complet</span>";
    if (et.etat === "ferme")
      return '<span class="bouton bouton--inactif" aria-disabled="true">' + esc(texte) + " fermée</span>";
    if (et.etat === "bientot")
      return (
        '<span class="bouton bouton--inactif" aria-disabled="true">' + esc(texte) + " · " + esc(et.texte) + "</span>"
      );
    return boutonLien(o.billetterie, texte);
  }
  function titrePage(t) {
    document.title = (t ? t + " · " : "") + "MDL Louis-le-Grand";
  }

  /* ================================================================ Markdown simple */
  function enLigne(s) {
    s = esc(s);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, t, u) {
      var h = u.replace(/&amp;/g, "&");
      var ext = estExterne(h);
      return '<a href="' + esc(lien(h)) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">" + t + "</a>";
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    s = s.replace(/([\w.+-]+@[\w-]+\.[\w.]+)/g, function (m) {
      return '<a href="mailto:' + m + '">' + m + "</a>";
    });
    return s;
  }
  function md(texte) {
    var lignes = String(texte || "")
      .replace(/\r/g, "")
      .split("\n");
    var html = [],
      i = 0;
    while (i < lignes.length) {
      var l = lignes[i];
      if (!l.trim()) {
        i++;
        continue;
      }
      var w = l.trim().match(/^\[([a-z0-9-]+(?::[a-z0-9:-]+)?)\]$/);
      if (w) {
        html.push('<div data-widget="' + esc(w[1]) + '"></div>');
        i++;
        continue;
      }
      var h = l.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        var n = Math.min(4, Math.max(2, h[1].length));
        html.push("<h" + n + ">" + enLigne(h[2]) + "</h" + n + ">");
        i++;
        continue;
      }
      if (/^\|/.test(l.trim())) {
        var rangs = [];
        while (i < lignes.length && /^\|/.test(lignes[i].trim())) {
          rangs.push(lignes[i].trim());
          i++;
        }
        html.push(tableauMd(rangs));
        continue;
      }
      if (/^>\s?/.test(l)) {
        var q = [];
        while (i < lignes.length && /^>/.test(lignes[i])) {
          q.push(lignes[i].replace(/^>\s?/, ""));
          i++;
        }
        html.push("<blockquote>" + md(q.join("\n")) + "</blockquote>");
        continue;
      }
      if (/^\s*[-*]\s+/.test(l)) {
        var li = [];
        while (i < lignes.length && /^\s*[-*]\s+/.test(lignes[i])) {
          li.push("<li>" + enLigne(lignes[i].replace(/^\s*[-*]\s+/, "")) + "</li>");
          i++;
        }
        html.push("<ul>" + li.join("") + "</ul>");
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(l)) {
        var ol = [];
        while (i < lignes.length && /^\s*\d+[.)]\s+/.test(lignes[i])) {
          ol.push("<li>" + enLigne(lignes[i].replace(/^\s*\d+[.)]\s+/, "")) + "</li>");
          i++;
        }
        html.push("<ol>" + ol.join("") + "</ol>");
        continue;
      }
      var p = [];
      while (
        i < lignes.length &&
        lignes[i].trim() &&
        !/^(#|\||>|\s*[-*]\s|\s*\d+[.)]\s|\[[a-z0-9-]+(:[a-z0-9:-]+)?\]$)/.test(lignes[i].trim())
      ) {
        p.push(lignes[i]);
        i++;
      }
      if (p.length) html.push("<p>" + enLigne(p.join(" ")) + "</p>");
      else i++;
    }
    return html.join("\n");
  }
  function tableauMd(rangs) {
    var cell = function (r) {
      return r
        .replace(/^\||\|$/g, "")
        .split("|")
        .map(function (c) {
          return c.trim();
        });
    };
    var tete = cell(rangs[0]);
    var corps = rangs.slice(1).filter(function (r) {
      return !/^\|[\s:|-]+\|?$/.test(r);
    });
    var t =
      '<div class="tableau-defile"><table><thead><tr>' +
      tete
        .map(function (c) {
          return "<th>" + enLigne(c) + "</th>";
        })
        .join("") +
      "</tr></thead><tbody>";
    corps.forEach(function (r) {
      t +=
        "<tr>" +
        cell(r)
          .map(function (c) {
            return "<td>" + enLigne(c) + "</td>";
          })
          .join("") +
        "</tr>";
    });
    return t + "</tbody></table></div>";
  }

  /* ================================================================ Aperçu depuis l'Espace élus */
  /* « Aperçu » dans l'Espace élus ouvre le site avec ?apercu : le changement, gardé dans ce navigateur seulement, est
     posé par-dessus le contenu. Rien n'est envoyé ni enregistré, et personne d'autre ne le voit. */
  var APERCU = null;
  (function () {
    if (!/[?&]apercu\b/.test(location.search)) return;
    var a = stockage("mdl-apercu");
    if (a && a.onglet && Date.now() - a.t < 3600000) APERCU = a;
  })();
  function avecApercu(d) {
    if (!APERCU || !d) return d;
    d = JSON.parse(JSON.stringify(d));
    var liste = (d[APERCU.onglet] = d[APERCU.onglet] || []);
    (APERCU.lignes || []).forEach(function (l) {
      var cles = Object.keys(l.avant || {}).filter(function (k) {
        return k !== "ordre" && k !== "publie";
      });
      // La ligne la plus proche de celle qui a été ouverte (le contenu public ne porte pas de numéro de ligne).
      var mieux = -1,
        note = 0;
      if (cles.length)
        liste.forEach(function (o, i) {
          var n = cles.filter(function (k) {
            return String(o[k] == null ? "" : o[k]) === String(l.avant[k] == null ? "" : l.avant[k]);
          }).length;
          if (String(o[APERCU.principal]) !== String(l.avant[APERCU.principal])) n -= 100;
          if (n > note) {
            note = n;
            mieux = i;
          }
        });
      if (mieux >= 0) liste[mieux] = Object.assign({}, liste[mieux], l.apres);
      else liste.push(Object.assign({}, l.apres));
    });
    return d;
  }
  function bandeauApercu() {
    if (!APERCU) return;
    var b = document.createElement("p");
    b.className = "apercu-elus";
    b.setAttribute("role", "status");
    b.innerHTML = "<strong>Aperçu.</strong> Rien n’est encore en ligne : reviens dans l’Espace élus pour enregistrer.";
    document.body.appendChild(b);
  }

  /* ================================================================ Données */
  function chargerContenu() {
    if (!API) return Promise.reject(new Error("Adresse de l'API absente de config.js"));
    if (/[?&]frais/.test(location.search)) {
      stockage(CLE_CACHE, null);
      history.replaceState(null, "", location.pathname + location.hash);
    }
    var cache = stockage(CLE_CACHE);
    var reseau = fetch(API + "?action=content")
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        if (!d || d.ok === false) throw new Error((d && d.erreur) || "Contenu indisponible");
        stockage(CLE_CACHE, { t: Date.now(), d: d });
        return d;
      });
    /* Contenu déjà connu (visite précédente, sinon copie publiée avec le site) : affiché tout de suite, puis remplacé
       dès que l'API répond s'il a changé. */
    if (cache && cache.d) {
      reseau.then(rafraichir).catch(function () {});
      return Promise.resolve(cache.d);
    }
    if (!document.querySelector('meta[name="mdl-copie"]')) return reseau;
    return fetch("/contenu.json")
      .then(function (r) {
        return r.json();
      })
      .then(
        function (d) {
          if (!d || !d.pages) return reseau;
          reseau.then(rafraichir).catch(function () {});
          return d;
        },
        function () {
          return reseau;
        }
      );
  }
  /** Le contenu a changé pendant la visite : la page se met à jour sans bouger, sauf si la personne écrit. */
  function rafraichir(d) {
    var sans = function (x) {
      return JSON.stringify(Object.assign({}, x, { genere: "" }));
    };
    d = avecApercu(d);
    if (!DATA || sans(DATA) === sans(d)) return;
    var saisie = Array.prototype.some.call(
      document.querySelectorAll("#contenu input, #contenu textarea"),
      function (c) {
        return c.type !== "checkbox" && c.type !== "radio" && c.value !== c.defaultValue;
      }
    );
    if (saisie || document.querySelector(".modale, .tiroir.ouvert")) return;
    DATA = d;
    rendreEntete();
    if (cheminCourant() !== "/mon-espace") afficher(true);
    else marquerActif("/mon-espace");
  }
  function publie(liste) {
    return (liste || []).filter(function (x) {
      return x.publie === undefined || x.publie === "" || oui(x.publie);
    });
  }
  function pages(rubrique) {
    return publie(DATA.pages)
      .filter(function (p) {
        return p.rubrique === rubrique;
      })
      .sort(parOrdre);
  }
  function pageDe(slug) {
    return publie(DATA.pages).filter(function (p) {
      return p.slug === slug;
    })[0];
  }
  function clubDe(slug) {
    return publie(DATA.clubs).filter(function (c) {
      return c.slug === slug;
    })[0];
  }
  function evenementDe(slug) {
    return (DATA.evenements || []).filter(function (e) {
      return e.slug === slug;
    })[0];
  }
  function actusLiees(cle) {
    return publie(DATA.actualites)
      .filter(function (a) {
        return (
          String(a.lie_a || "")
            .split(",")
            .map(function (s) {
              return s.trim();
            })
            .indexOf(cle) >= 0
        );
      })
      .sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      });
  }
  function datesAVenir(filtre) {
    var j = aujourdhui();
    return publie(DATA.agenda)
      .filter(function (a) {
        var fin = enDate(a.date_fin) || enDate(a.date_debut);
        return fin && fin >= j && (!filtre || filtre(a));
      })
      .sort(function (a, b) {
        return String(a.date_debut).localeCompare(String(b.date_debut));
      });
  }

  /* ================================================================ API (Apps Script) */
  /* Appel à l'API. En cas de refus, l'erreur porte le message prévu pour le visiteur et un code
     (« session », « reconnexion », « connexion »…) qui permet de réagir. */
  function api(action, corps) {
    if (!API) return Promise.reject(new Error("Le site n'est pas encore relié à son API."));
    if (["join-club", "vote", "update-infos", "logout", "logout-all", "link-verify"].indexOf(action) >= 0)
      memoireEspace(null);
    return fetch(API + "?action=" + encodeURIComponent(action), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(corps || {})
    })
      .then(
        function (r) {
          return r.json();
        },
        function () {
          throw new Error("Connexion impossible : vérifie ta connexion internet, puis réessaie.");
        }
      )
      .then(function (d) {
        if (!d || d.ok === false) {
          var e = new Error((d && d.erreur) || "Erreur du serveur : réessaie dans un instant.");
          e.code = (d && d.code) || "";
          if (e.code === "session") {
            garderSession(null);
            ACCES = null;
          }
          throw e;
        }
        return d;
      });
  }
  /* Lien vers la connexion, avec retour à la page actuelle */
  function lienConnexion() {
    return lien("/mon-espace?retour=" + encodeURIComponent(cheminCourant()));
  }
  /* Ordinateur partagé : la session vit le temps de l'onglet (sessionStorage), sinon 30 jours. */
  function session() {
    try {
      var s = JSON.parse(sessionStorage.getItem(CLE_SESSION) || "null");
      if (s) return s;
    } catch (e) {
      /* navigation privée stricte */
    }
    return stockage(CLE_SESSION);
  }
  function garderSession(s, partage) {
    try {
      sessionStorage.removeItem(CLE_SESSION);
      if (s && partage) sessionStorage.setItem(CLE_SESSION, JSON.stringify(s));
    } catch (e) {
      /* navigation privée stricte */
    }
    stockage(CLE_SESSION, partage ? null : s);
  }

  /* ================================================================ Navigation */
  var MENU = [
    {
      cle: "la-mdl",
      nom: "La MDL",
      url: "/la-mdl",
      colonnes: [
        {
          titre: "Nous connaître",
          liens: [
            ["/la-mdl", "Qui sommes-nous", "Notre mission, nos principes, la MDL et le CVL"],
            ["/la-mdl/histoire", "Notre histoire", "De 2013 à aujourd'hui"],
            ["/la-mdl/equipe", "L'équipe", "Les onze élus de l'année"]
          ]
        },
        {
          titre: "Transparence",
          liens: [
            ["/la-mdl/fonctionnement", "Fonctionnement et statuts", "Adhérents, AG, CA, bureau"],
            ["/la-mdl/budget", "Budget", "Où va ton adhésion"],
            ["/la-mdl/rapport-annuel", "Rapport annuel", "Le bilan de l'année"]
          ]
        }
      ],
      carte: {
        surtitre: "Adhérer",
        titre: "Adhère à la MDL pour 15 €",
        texte: "Participe aux événements, commande ton pull, rejoins les clubs.",
        url: "/adherer"
      }
    },
    {
      cle: "actualites",
      nom: "Actualités",
      url: "/actualites",
      colonnes: [
        {
          liens: [
            ["/actualites", "Toutes les actualités", "Comptes rendus, annonces, coulisses"],
            ["/actualites/agenda", "Agenda", "Toutes les dates à venir"],
            ["/actualites/newsletter", "La newsletter de la MDL", "L'essentiel, une fois par trimestre"]
          ]
        }
      ],
      carte: "derniere-actu"
    },
    {
      cle: "evenements",
      nom: "Événements et services",
      url: "/evenements",
      colonnes: "evenements",
      carte: "prochaine-date"
    },
    {
      cle: "clubs",
      nom: "Clubs",
      url: "/clubs",
      colonnes: [
        {
          liens: [
            ["/clubs", "Tous les clubs", "Les clubs de l'année"],
            ["/clubs/emploi-du-temps", "Emploi du temps", "Qui se réunit quand"],
            ["/clubs/en-sommeil", "Clubs en sommeil", "À reprendre facilement"],
            ["/sengager/creer-un-club", "Créer un club", "En cinq minutes"]
          ]
        }
      ],
      carte: "actu-club"
    },
    {
      cle: "sengager",
      nom: "S'engager",
      url: "/sengager",
      colonnes: [
        {
          titre: "Lancer un projet",
          liens: [
            ["/sengager/creer-un-club", "Créer un club", "La fiche de club en ligne"],
            ["/sengager/reprendre-un-club", "Reprendre un club", "Relancer un club en sommeil"],
            ["/sengager/monter-une-piece", "Monter une pièce", "Créer une troupe"],
            ["/sengager/financer-un-projet", "Financer un projet", "Demander un budget"]
          ]
        },
        {
          titre: "Participer",
          liens: [
            ["/sengager/elections", "Élections", "Se présenter au CA"],
            ["/sengager/assemblee-generale", "Assemblée générale", "Une fois par an, en janvier"],
            ["/sengager/benevoles", "Bénévoles", "Donner un coup de main"],
            ["/sengager/idees", "Boîte à idées", "Proposer une idée"]
          ]
        }
      ],
      carte: {
        surtitre: "S'engager",
        titre: "Crée ton club",
        texte: "Une fiche, une validation, et ton club a sa page, son budget et sa salle.",
        url: "/sengager/creer-un-club"
      }
    },
    {
      cle: "archives",
      nom: "Archives",
      url: "/archives",
      colonnes: [
        {
          titre: "Explorer",
          liens: [
            ["/archives", "Toutes les archives", "Le point de départ"],
            ["/archives/annees", "Année par année", "Chaque année de la MDL depuis 2013"],
            ["/archives/evenements", "Les événements passés", "Toutes les éditions"],
            ["/archives/journaux", "Journaux et publications", "Les numéros des clubs"],
            ["/archives/documents", "Documents officiels", "Rapports, statuts, comptes rendus"]
          ]
        },
        {
          titre: "La mémoire",
          liens: [
            ["/archives/bureaux", "Les bureaux", "Tous les élus depuis 2013"],
            ["/archives/temoignages", "Témoignages", "Ils ont fait la MDL"],
            ["/archives/contribuer", "Contribuer", "Envoyer vos souvenirs"]
          ]
        }
      ],
      carte: {
        surtitre: "Témoignage",
        titre: "« Il fallait que les élèves gèrent leur propre association »",
        texte: "Zakary Hammoutou, premier président, raconte.",
        url: "/archives/temoignages"
      }
    },
    {
      cle: "aide",
      nom: "Aide & contact",
      url: "/aide",
      colonnes: [
        {
          liens: [
            ["/aide", "Questions fréquentes", "Adhésion, billets, pulls, clubs"],
            ["/aide/contacts", "Nous contacter", "Le bon interlocuteur selon le sujet"],
            ["/aide/parents", "Parents", "L'essentiel pour les familles"],
            ["/aide/documents", "Documents", "Statuts, rapports, fiches"],
            ["/aide/signaler", "Signaler un problème", "Matériel, photo, comportement"]
          ]
        }
      ],
      carte: {
        surtitre: "Parents",
        titre: "Vous êtes parent ?",
        texte: "Adhésion, soirées, droit à l'image : l'essentiel.",
        url: "/aide/parents"
      }
    }
  ];
  /* Familles d'événements, dans l'ordre de la page. La 4e valeur indique si la famille figure dans le menu. */
  var FAMILLES = [
    ["soirees", "Soirées", "Fête du lycée, bals : les grandes soirées de l'année.", 1],
    ["journees", "Journées à thèmes", "Halloween, Mardi Gras, Spirit Week : des journées pas comme les autres.", 1],
    ["sports", "Sports", "Basket, football, volley : contre les autres lycées et entre classes.", 1],
    ["services", "Services", "Pulls, t-shirts, photos de classe et yearbook.", 1],
    ["divers", "Divers", "LLG Got Talent, QPUC, concert d'orgue.", 0],
    ["salles", "Salles", "Le foyer, la salle de la MDL et le plan du lycée.", 0],
    ["hier", "Événements d'hier", "Ils ont marqué l'histoire de la MDL.", 1]
  ];
  function evenementsDe(famille) {
    return (DATA.evenements || [])
      .filter(function (e) {
        return e.famille === famille && oui(e.publie);
      })
      .sort(parOrdre);
  }
  function urlFamille(f) {
    var evs = evenementsDe(f[0]);
    return f[0] === "hier" && evs.length === 1 ? "/evenements/" + evs[0].slug : "/evenements#" + f[0];
  }
  var FAMILLES_CLUBS = [
    "Arts et création",
    "Scène et musique",
    "Sciences et techniques",
    "Débat et société",
    "Jeux",
    "Sport",
    "Médias",
    "Convivialité"
  ];

  var ICONES = {
    actualites:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/></svg>',
    evenements:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20l5-14 9 9-14 5z"/><path d="M14 4l1 2M19 9l2 1M17 3l-1 3M21 7l-3 1"/></svg>',
    adherer:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    aide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/></svg>',
    etoile2:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
    perso:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    accueil:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    agenda:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    clubs:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c.8-3 3.2-5 6-5s5.2 2 6 5M14 15.5c.6-.3 1.3-.5 2-.5 2.8 0 5.2 2 6 5"/></svg>'
  };

  /* Menu du bas sur téléphone : onglet « 📱 Menu du téléphone » du Google Sheet (4 ou 5 lignes) */
  var MENU_MOBILE_DEFAUT = [
    ["Accueil", "/", "accueil"],
    ["Actualités", "/actualites", "actualites"],
    ["Agenda", "/actualites/agenda", "agenda"],
    ["Mon espace", "/mon-espace", "perso"]
  ].map(function (x, i) {
    return { texte: x[0], lien: x[1], icone: x[2], ordre: i + 1 };
  });
  function iconeDe(l) {
    l = String(l || "");
    if (l === "/") return "accueil";
    if (/agenda/.test(l)) return "agenda";
    if (/actualit/.test(l)) return "actualites";
    if (/mon-espace/.test(l)) return "perso";
    if (/clubs/.test(l)) return "clubs";
    if (/evenement/.test(l)) return "evenements";
    if (/adherer/.test(l)) return "adherer";
    if (/aide|contact/.test(l)) return "aide";
    return "etoile2";
  }
  function rendreEntete() {
    var alerte = "";
    var bt = reglage("bandeau_texte"),
      fin = enDate(reglage("bandeau_fin"));
    var ferme = stockage("mdl-bandeau-ferme") === bt;
    if (bt && !ferme && (!fin || fin >= aujourdhui())) {
      var mode = sansAccent(reglage("bandeau_mode", "fixe"));
      var cible = reglage("bandeau_lien");
      var contenu = esc(bt);
      if (/repet|boucle/.test(mode))
        contenu = Array(8).join(esc(bt) + '<span class="bandeau-alerte__point" aria-hidden="true">•</span>');
      var interieur = cible
        ? '<a href="' +
          esc(lien(cible)) +
          '"' +
          (estExterne(cible) ? ' target="_blank" rel="noopener"' : "") +
          ">" +
          contenu +
          "</a>"
        : "<span>" + contenu + "</span>";
      if (/defil|repet|boucle/.test(mode)) {
        alerte =
          '<div class="bandeau-alerte bandeau-alerte--defile' +
          (/repet|boucle/.test(mode) ? " bandeau-alerte--repete" : "") +
          '" id="bandeau-alerte"><span class="visuellement-cache">' +
          esc(bt) +
          '</span><div class="bandeau-alerte__piste" aria-hidden="true"><div class="bandeau-alerte__ruban">' +
          interieur +
          '</div><div class="bandeau-alerte__ruban">' +
          interieur +
          "</div></div>" +
          '<button type="button" aria-label="Fermer l\'annonce" data-fermer-bandeau>×</button></div>';
      } else {
        alerte =
          '<div class="bandeau-alerte" id="bandeau-alerte"><div class="conteneur"><span class="bandeau-alerte__texte">' +
          interieur +
          (cible ? " →" : "") +
          "</span>" +
          '<button type="button" aria-label="Fermer l\'annonce" data-fermer-bandeau>×</button></div></div>';
      }
    }
    var nav = MENU.map(function (r) {
      return (
        '<li class="nav__rubrique" data-rubrique="' +
        r.cle +
        '"><a href="' +
        lien(r.url) +
        '" aria-haspopup="true" aria-expanded="false">' +
        esc(r.nom) +
        "</a>" +
        '<div class="mega" role="region" aria-label="' +
        esc(r.nom) +
        '"><div class="conteneur mega__grille"><div class="mega__colonnes">' +
        colonnesMega(r) +
        "</div>" +
        carteMega(r) +
        "</div></div></li>"
      );
    }).join("");
    var tiroir = MENU.map(function (r) {
      var liens = toutesLesPages(r);
      return (
        "<details><summary>" +
        esc(r.nom) +
        "</summary><ul>" +
        liens
          .map(function (l) {
            return '<li><a href="' + lien(l[0]) + '">' + esc(l[1]) + "</a></li>";
          })
          .join("") +
        "</ul></details>"
      );
    }).join("");
    document.getElementById("haut").innerHTML =
      alerte +
      '<header class="entete"><div class="conteneur entete__ligne">' +
      '<a class="entete__logo" href="' +
      lien("/") +
      '"><img src="assets/img/logo-bleu.png" alt="Maison des Lycéens, lycée Louis-le-Grand — accueil" width="70" height="44"></a>' +
      '<nav class="nav" aria-label="Menu principal"><ul>' +
      nav +
      "</ul></nav>" +
      '<div class="entete__actions">' +
      '<a class="entete__perso" href="' +
      lien("/mon-espace") +
      '" aria-label="Mon espace">' +
      ICONES.perso +
      "<span>Mon espace</span></a>" +
      '<a class="bouton bouton--petit" href="' +
      lien("/adherer") +
      '">Adhérer</a>' +
      '<button class="bouton-menu" type="button" aria-label="Ouvrir le menu" aria-expanded="false" data-ouvrir-tiroir><span></span><span></span><span></span></button></div>' +
      "</div></header>" +
      '<div class="tiroir" id="tiroir" role="dialog" aria-modal="true" aria-label="Menu"><div class="conteneur"><div class="tiroir__tete"><img src="assets/img/logo-bleu.png" alt="" style="height:40px"><button class="tiroir__fermer" type="button" aria-label="Fermer le menu" data-fermer-tiroir>×</button></div>' +
      tiroir +
      '<div class="tiroir__bas"><a class="bouton" href="' +
      lien("/adherer") +
      '">Adhérer</a><a class="bouton bouton--secondaire" href="' +
      lien("/mon-espace") +
      '">Mon espace</a></div></div></div>';
    var bas = (
      DATA.menu_mobile && DATA.menu_mobile.length ? DATA.menu_mobile.slice().sort(parOrdre) : MENU_MOBILE_DEFAUT
    )
      .filter(function (x) {
        return x.texte && x.lien;
      })
      .slice(0, 5);
    document.getElementById("bas").innerHTML =
      rendrePied() +
      '<nav class="barre-bas" aria-label="Raccourcis" style="grid-template-columns:repeat(' +
      bas.length +
      ',1fr)">' +
      bas
        .map(function (x) {
          var ic = ICONES[sansAccent(x.icone).replace(/[^a-z]/g, "")] || ICONES[iconeDe(x.lien)] || ICONES.etoile2;
          return (
            '<a href="' + esc(lien(x.lien)) + '" data-raccourci="' + esc(x.lien) + '">' + ic + esc(x.texte) + "</a>"
          );
        })
        .join("") +
      "</nav>";
    brancherEntete();
  }
  function toutesLesPages(r) {
    if (r.colonnes === "evenements")
      return liensEvenements().map(function (x) {
        return [x[0], x[1]];
      });
    var res = [];
    r.colonnes.forEach(function (c) {
      c.liens.forEach(function (x) {
        res.push([x[0], x[1]]);
      });
    });
    return res;
  }
  function liensEvenements() {
    return [["/evenements", "Tous les événements", "Tout ce que la MDL organise dans l'année"]].concat(
      FAMILLES.filter(function (f) {
        return f[3] && evenementsDe(f[0]).length;
      }).map(function (f) {
        return [urlFamille(f), f[1], f[2]];
      })
    );
  }
  function colonnesMega(r) {
    if (r.colonnes === "evenements") {
      return liensEvenements()
        .map(function (x) {
          return (
            '<a class="mega__lien" href="' +
            lien(x[0]) +
            '"><strong>' +
            esc(x[1]) +
            "</strong><span>" +
            esc(x[2]) +
            "</span></a>"
          );
        })
        .join("");
    }
    return r.colonnes
      .map(function (c) {
        return (
          (c.titre ? '<p class="mega__titre-col">' + esc(c.titre) + "</p>" : "") +
          c.liens
            .map(function (l) {
              return (
                '<a class="mega__lien" href="' +
                lien(l[0]) +
                '"><strong>' +
                esc(l[1]) +
                "</strong><span>" +
                esc(l[2]) +
                "</span></a>"
              );
            })
            .join("")
        );
      })
      .join("");
  }
  function carteMega(r) {
    var c = r.carte;
    if (c === "derniere-actu" || c === "actu-club") {
      var actus = publie(DATA.actualites)
        .filter(function (a) {
          return c === "derniere-actu" || /club:/.test(a.lie_a || "");
        })
        .sort(function (a, b) {
          return String(b.date).localeCompare(String(a.date));
        });
      var a = actus[0];
      if (!a) return "";
      c = {
        surtitre: c === "actu-club" ? "Actualité d'un club" : "Dernière actualité",
        titre: a.titre,
        texte: dateCourte(a.date),
        url: "/actualites/" + a.slug
      };
    } else if (c === "prochaine-date") {
      var d = datesAVenir()[0];
      if (!d) return "";
      c = { surtitre: "Prochain rendez-vous", titre: d.titre, texte: dateLongue(d.date_debut), url: urlDate(d) };
    }
    if (!c) return "";
    return (
      '<a class="mega__carte" href="' +
      lien(c.url) +
      '"><p class="surtitre">' +
      esc(c.surtitre) +
      "</p><strong>" +
      esc(c.titre) +
      "</strong><span>" +
      esc(c.texte) +
      "</span></a>"
    );
  }
  function brancherEntete() {
    /* Méga-menu : il s'ouvre au survol d'une rubrique et ne se ferme que lorsque la souris
       quitte tout l'en-tête (panneau compris). Passer d'une rubrique à l'autre demande un court
       arrêt sur le nom : traverser les noms en diagonale pour rejoindre le panneau ne change rien. */
    var entete = document.querySelector(".entete");
    var rubriques = Array.prototype.slice.call(document.querySelectorAll(".nav__rubrique"));
    var ouverte = null,
      tOuvrir = null,
      tFermer = null;
    function fermerTout() {
      clearTimeout(tOuvrir);
      rubriques.forEach(function (r) {
        r.classList.remove("ouvert");
        r.querySelector(".mega").classList.remove("ouvert");
        r.querySelector("a").setAttribute("aria-expanded", "false");
      });
      ouverte = null;
      entete.classList.remove("menu-ouvert");
    }
    function ouvrir(r) {
      clearTimeout(tFermer);
      if (ouverte === r) return;
      var deja = !!ouverte;
      fermerTout();
      r.classList.add("ouvert");
      r.querySelector(".mega").classList.add("ouvert");
      r.querySelector("a").setAttribute("aria-expanded", "true");
      r.querySelector(".mega").classList.toggle("sans-animation", deja);
      ouverte = r;
      entete.classList.add("menu-ouvert");
    }
    rubriques.forEach(function (r) {
      var lienR = r.querySelector("a"),
        mega = r.querySelector(".mega");
      lienR.addEventListener("mouseenter", function () {
        clearTimeout(tOuvrir);
        clearTimeout(tFermer);
        tOuvrir = setTimeout(
          function () {
            ouvrir(r);
          },
          ouverte ? 260 : 80
        );
      });
      lienR.addEventListener("mouseleave", function () {
        clearTimeout(tOuvrir);
      });
      mega.addEventListener("mouseenter", function () {
        clearTimeout(tOuvrir);
        clearTimeout(tFermer);
      });
      r.addEventListener("focusin", function () {
        ouvrir(r);
      });
    });
    entete.addEventListener("mouseleave", function () {
      clearTimeout(tOuvrir);
      tFermer = setTimeout(fermerTout, 380);
    });
    entete.addEventListener("mouseenter", function () {
      clearTimeout(tFermer);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        fermerTout();
        fermerTiroir();
      }
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".entete")) fermerTout();
    });
    document.querySelector("[data-ouvrir-tiroir]").addEventListener("click", function () {
      document.getElementById("tiroir").classList.add("ouvert");
      document.body.style.overflow = "hidden";
      this.setAttribute("aria-expanded", "true");
      isoler(true);
      document.querySelector("[data-fermer-tiroir]").focus();
    });
    document.querySelector("[data-fermer-tiroir]").addEventListener("click", fermerTiroir);
    var fb = document.querySelector("[data-fermer-bandeau]");
    if (fb)
      fb.addEventListener("click", function () {
        stockage("mdl-bandeau-ferme", reglage("bandeau_texte"));
        document.getElementById("bandeau-alerte").remove();
      });
    window.addEventListener(
      "scroll",
      function () {
        entete.classList.toggle("entete--defile", window.scrollY > 10);
      },
      { passive: true }
    );
    window.fermerMenus = fermerTout;
  }

  /* ---------------------------------------------------------------- Animations discrètes */
  var REDUIT = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var observateur = null;
  function animer(racine) {
    var cibles = racine.querySelectorAll(
      ".section__tete, .grille > *, .dates > li, .chiffre, .principe, .bloc-texte > *, .camembert, .organigramme, .frise li, .portrait, .tuile, .carte-mdl-cvl, .etape, h2.titre-section"
    );
    if (REDUIT || !("IntersectionObserver" in window)) return;
    if (observateur) observateur.disconnect();
    observateur = new IntersectionObserver(
      function (entrees) {
        entrees.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add("visible");
          if (e.target.classList.contains("chiffre")) compterUn(e.target);
          observateur.unobserve(e.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    Array.prototype.forEach.call(cibles, function (c) {
      var freres = c.parentNode ? Array.prototype.indexOf.call(c.parentNode.children, c) : 0;
      c.classList.add("apparait");
      c.style.setProperty("--retard", Math.min(freres, 8) * 70 + "ms");
      observateur.observe(c);
    });
  }
  function compterUn(el) {
    var n = el.querySelector("strong");
    if (!n || n.getAttribute("data-compte")) return;
    var texte = n.textContent,
      m = texte.match(/(\d[\d\s\u202f]*)/);
    if (!m || /^\d{4}$/.test(m[1].trim())) return;
    var cible = Number(m[1].replace(/\D/g, "")),
      debut = null;
    n.setAttribute("data-compte", "1");
    var pas = function (t) {
      if (!debut) debut = t;
      var x = Math.min(1, (t - debut) / 1100),
        v = Math.round(cible * (1 - Math.pow(1 - x, 3)));
      n.textContent = texte.replace(
        m[1],
        String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") + (m[1].match(/\s$/) ? " " : "")
      );
      if (x < 1) requestAnimationFrame(pas);
      else n.textContent = texte;
    };
    requestAnimationFrame(pas);
  }

  function fermerTiroir() {
    var t = document.getElementById("tiroir");
    if (!t || !t.classList.contains("ouvert")) return;
    t.classList.remove("ouvert");
    document.body.style.overflow = "";
    isoler(false);
    var b = document.querySelector("[data-ouvrir-tiroir]");
    b.setAttribute("aria-expanded", "false");
    b.focus();
  }
  /** Tant qu'un menu ou une vidéo est ouvert par-dessus la page, le clavier et les lecteurs d'écran y restent. */
  function isoler(oui_) {
    document.querySelectorAll(".entete, #contenu, #bas, .bandeau-alerte").forEach(function (n) {
      n.inert = oui_;
    });
  }
  function marquerActif(chemin) {
    var premier = "/" + (chemin.split("/")[1] || "");
    document.querySelectorAll(".nav__rubrique").forEach(function (r) {
      var cle = r.getAttribute("data-rubrique");
      r.classList.toggle("actif", premier === "/" + cle || (cle === "aide" && premier === "/aide"));
    });
    /* Un seul raccourci actif : le plus précis (« Agenda » plutôt que « Actualités ») */
    var raccourcis = Array.prototype.slice.call(document.querySelectorAll("[data-raccourci]"));
    var meilleur = raccourcis
      .map(function (a) {
        return a.getAttribute("data-raccourci");
      })
      .filter(function (c) {
        return c === "/" ? chemin === "/" : chemin === c || chemin.indexOf(c + "/") === 0;
      })
      .sort(function (x, y) {
        return y.length - x.length;
      })[0];
    raccourcis.forEach(function (a) {
      var actif = a.getAttribute("data-raccourci") === meilleur;
      a.classList.toggle("actif", actif);
      if (actif) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  /* Bas de page : il vient de l'onglet « Bas de page » du Google Sheet (une ligne = un lien).
     Si l'onglet est vide, on affiche les liens par défaut ci-dessous. */
  var PIED_DEFAUT = [
    ["Liens rapides", "Adhérer", "/adherer"],
    ["Liens rapides", "Agenda", "/actualites/agenda"],
    ["Liens rapides", "Clubs", "/clubs"],
    ["Liens rapides", "Questions fréquentes", "/aide"],
    ["Liens rapides", "Espace presse", "/presse"],
    ["Contacts", "mdl.llg.contact@gmail.com", "mdl.llg.contact@gmail.com"],
    ["Contacts", "mdl.llg.pull@gmail.com", "mdl.llg.pull@gmail.com"],
    ["Contacts", "mdl.llg.yearbook@gmail.com", "mdl.llg.yearbook@gmail.com"],
    ["Réseaux", "YouTube", "https://www.youtube.com/watch?v=W346rT5oPos"],
    ["Réseaux", "La newsletter de la MDL", "/actualites/newsletter"]
  ].map(function (x, i) {
    return { colonne: x[0], texte: x[1], lien: x[2], ordre: i + 1 };
  });
  function lienPied(l) {
    l = String(l || "").trim();
    if (/^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/i.test(l)) return "mailto:" + l;
    if (/^www\./i.test(l)) return "https://" + l;
    return l;
  }
  function rendrePied() {
    var lignes = (DATA.bas_de_page && DATA.bas_de_page.length ? DATA.bas_de_page : PIED_DEFAUT)
      .filter(function (x) {
        return x.texte && x.lien && (x.publie === undefined || x.publie === "" || oui(x.publie));
      })
      .sort(parOrdre);
    var colonnes = [];
    lignes.forEach(function (x) {
      var c = String(x.colonne || "Liens").trim();
      if (colonnes.indexOf(c) < 0) colonnes.push(c);
    });
    return (
      '<footer class="pied"><div class="conteneur"><div class="pied__grille">' +
      '<div><img class="pied__logo" src="assets/img/logo-blanc.png" alt="Maison des Lycéens, lycée Louis-le-Grand"><address>' +
      esc(reglage("adresse", "Lycée Louis-le-Grand, 123 rue Saint-Jacques, 75005 Paris")) +
      '<br><a href="' +
      lien("/evenements/plan?lieu=mdl") +
      '">Trouver le foyer et la MDL →</a></address></div>' +
      colonnes
        .slice(0, 3)
        .map(function (c) {
          return (
            "<div><h2>" +
            esc(c) +
            "</h2><ul>" +
            lignes
              .filter(function (x) {
                return String(x.colonne || "Liens").trim() === c;
              })
              .map(function (x) {
                var u = lienPied(x.lien);
                return (
                  '<li><a href="' +
                  esc(lien(u)) +
                  '"' +
                  (estExterne(u) ? ' target="_blank" rel="noopener"' : "") +
                  ">" +
                  esc(x.texte) +
                  "</a></li>"
                );
              })
              .join("") +
            "</ul></div>"
          );
        })
        .join("") +
      '</div><div class="pied__bas"><a href="' +
      lien("/mentions-legales") +
      '">Mentions légales</a><a href="' +
      lien("/confidentialite") +
      '">Confidentialité</a><a href="' +
      lien("/accessibilite") +
      '">Accessibilité</a><a href="' +
      lien("/la-mdl/fonctionnement") +
      '">Statuts</a><a href="' +
      lien("/plan-du-site") +
      '">Plan du site</a><span>Site géré par les élèves de la MDL</span></div></div></footer>'
    );
  }

  /* ================================================================ Gabarits communs */
  function ariane(elts) {
    if (!elts || !elts.length) return "";
    var tout = [["/", "Accueil"]].concat(elts);
    return (
      '<nav class="ariane" aria-label="Fil d\'Ariane"><ol>' +
      tout
        .map(function (e, i) {
          return i === tout.length - 1
            ? '<li aria-current="page">' + esc(e[1]) + "</li>"
            : '<li><a href="' + lien(e[0]) + '">' + esc(e[1]) + "</a></li>";
        })
        .join("") +
      "</ol></nav>"
    );
  }
  function tete(o) {
    return (
      '<div class="tete-page ' +
      (o.ciel ? "tete-page--ciel" : "") +
      '"><div class="conteneur">' +
      ariane(o.ariane) +
      '<div style="margin-top:22px">' +
      (o.surtitre ? '<p class="surtitre">' + esc(o.surtitre) + "</p>" : "") +
      "<h1>" +
      esc(o.titre) +
      "</h1>" +
      (o.etiquettes || "") +
      (o.chapo ? '<p class="chapo">' + enLigne(o.chapo) + "</p>" : "") +
      (o.apres || "") +
      "</div></div></div>"
    );
  }
  function carte(o) {
    return (
      '<a class="carte" href="' +
      lien(o.url) +
      '"' +
      (estExterne(o.url) ? ' target="_blank" rel="noopener"' : "") +
      ">" +
      (o.sansImage ? "" : '<div class="carte__image">' + visuel(o.nom || o.titre, o.image, o.teinte) + "</div>") +
      '<div class="carte__corps">' +
      (o.etiquettes ? '<div class="etiquettes">' + o.etiquettes + "</div>" : "") +
      '<h3 class="carte__titre">' +
      esc(o.titre) +
      "</h3>" +
      (o.texte ? '<p class="carte__texte">' + esc(o.texte) + "</p>" : "") +
      (o.meta ? '<p class="carte__meta">' + esc(o.meta) + "</p>" : "") +
      "</div></a>"
    );
  }
  function carteActu(a) {
    return carte({
      url: "/actualites/" + a.slug,
      titre: a.titre,
      image: a.image,
      teinte: teinteDe(a.titre),
      nom: a.categorie,
      etiquettes: (categoriesDe(a).length ? categoriesDe(a) : ["Actualité"])
        .map(function (c) {
          return '<span class="etiquette">' + esc(c) + "</span>";
        })
        .join(""),
      texte: a.chapo,
      meta: dateCourte(a.date)
    });
  }
  function urlDate(d) {
    var l = String(d.lie_a || "")
      .split(",")[0]
      .trim();
    if (/^evenement:/.test(l)) return "/evenements/" + l.split(":")[1];
    if (/^club:/.test(l)) return "/clubs/" + l.split(":")[1];
    return "/actualites/agenda#" + (d.id || "");
  }
  function ligneDate(d) {
    var dt = enDate(d.date_debut);
    var meta = [d.heure_debut ? d.heure_debut.replace(":", " h ") : "", d.lieu].filter(Boolean).join(" · ");
    if (d.date_fin && d.date_fin !== d.date_debut)
      meta = "jusqu'au " + dateCourte(d.date_fin) + (meta ? " · " + meta : "");
    var actions =
      boutonBilletterie(d).replace('class="bouton', 'class="bouton bouton--petit') +
      '<a class="bouton bouton--petit bouton--secondaire" href="' +
      esc(lienGoogleAgenda(d)) +
      '" target="_blank" rel="noopener">Google Agenda</a>' +
      '<button class="bouton bouton--petit bouton--secondaire" type="button" data-ics="' +
      esc(d.id || "") +
      '" aria-label="Ajouter « ' +
      esc(d.titre) +
      ' » au calendrier du téléphone">Calendrier</button>';
    return (
      '<li class="date" id="' +
      esc(d.id || "") +
      '"><div class="date__jour"><strong>' +
      (dt ? dt.getDate() : "") +
      "</strong><span>" +
      (dt ? MOIS_COURT[dt.getMonth()] : "") +
      "</span></div>" +
      '<div><a class="date__titre" href="' +
      lien(urlDate(d)) +
      '" style="text-decoration:none">' +
      esc(d.titre) +
      '</a><div class="date__meta">' +
      esc(meta) +
      (d.type ? ' · <span class="etiquette">' + esc(d.type) + "</span>" : "") +
      "</div>" +
      (d.description ? '<div class="date__meta">' + esc(d.description) + "</div>" : "") +
      '</div><div class="date__actions">' +
      actions +
      "</div></li>"
    );
  }
  /** « 20 h → minuit » le même jour : la soirée finit le lendemain. */
  function finitApresMinuit(d) {
    return !!(
      d.heure_debut &&
      d.heure_fin &&
      d.heure_fin <= d.heure_debut &&
      (!d.date_fin || d.date_fin === d.date_debut)
    );
  }
  function lienGoogleAgenda(d) {
    var f = function (date, heure) {
      return String(date || "").replace(/-/g, "") + (heure ? "T" + heure.replace(":", "") + "00" : "");
    };
    var debut = f(d.date_debut, d.heure_debut);
    var fin = d.heure_debut
      ? f(d.date_fin || d.date_debut, d.heure_fin || d.heure_debut)
      : f(d.date_fin || d.date_debut);
    if (finitApresMinuit(d)) {
      var lendemain = enDate(d.date_debut);
      lendemain.setDate(lendemain.getDate() + 1);
      fin = f(
        lendemain.getFullYear() +
          "-" +
          String(lendemain.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(lendemain.getDate()).padStart(2, "0"),
        d.heure_fin
      );
    }
    if (!d.heure_debut) {
      var x = enDate(d.date_fin || d.date_debut);
      x.setDate(x.getDate() + 1);
      fin = x.getFullYear() + String(x.getMonth() + 1).padStart(2, "0") + String(x.getDate()).padStart(2, "0");
    }
    return (
      "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" +
      encodeURIComponent(d.titre) +
      "&dates=" +
      debut +
      "/" +
      fin +
      "&ctz=Europe/Paris&location=" +
      encodeURIComponent(d.lieu || "Lycée Louis-le-Grand") +
      "&details=" +
      encodeURIComponent((d.description || "") + "\n" + location.origin + lien(urlDate(d)))
    );
  }
  /** Fichier .ics d'une date : s'ouvre dans le calendrier de l'iPhone, d'Android ou d'Outlook. */
  function texteIcs(d) {
    var t = function (x) {
      return String(x || "")
        .replace(/([\\;,])/g, "\\$1")
        .replace(/\r?\n/g, "\\n");
    };
    var j = function (s) {
      return String(s).slice(0, 10).replace(/-/g, "");
    };
    var h = function (s) {
      return "T" + String(s).replace(":", "").slice(0, 4) + "00";
    };
    var fin = enDate(d.date_fin || d.date_debut),
      lignes;
    if (d.heure_debut) {
      var f = new Date(fin);
      var hf = String(d.heure_fin || d.heure_debut).split(":");
      f.setHours(Number(hf[0]) + (d.heure_fin ? 0 : 1), Number(hf[1]) || 0);
      if (finitApresMinuit(d)) f.setDate(f.getDate() + 1);
      var n2 = function (n) {
        return String(n).padStart(2, "0");
      };
      lignes = [
        "DTSTART;TZID=Europe/Paris:" + j(d.date_debut) + h(d.heure_debut),
        "DTEND;TZID=Europe/Paris:" +
          f.getFullYear() +
          n2(f.getMonth() + 1) +
          n2(f.getDate()) +
          "T" +
          n2(f.getHours()) +
          n2(f.getMinutes()) +
          "00"
      ];
    } else {
      fin.setDate(fin.getDate() + 1);
      lignes = [
        "DTSTART;VALUE=DATE:" + j(d.date_debut),
        "DTEND;VALUE=DATE:" +
          fin.getFullYear() +
          String(fin.getMonth() + 1).padStart(2, "0") +
          String(fin.getDate()).padStart(2, "0")
      ];
    }
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MDL Louis-le-Grand//Agenda//FR", "BEGIN:VEVENT"]
      .concat(
        "UID:" + t(d.id || slugTitre(d.titre)) + "@mdl-llg",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""),
        lignes,
        "SUMMARY:" + t(d.titre),
        "LOCATION:" + t(d.lieu || "Lycée Louis-le-Grand"),
        "DESCRIPTION:" + t((d.description ? d.description + "\n" : "") + location.origin + lien(urlDate(d))),
        "END:VEVENT",
        "END:VCALENDAR"
      )
      .join("\r\n");
  }
  function telechargerIcs(id) {
    var d = (DATA.agenda || []).filter(function (x) {
      return x.id === id;
    })[0];
    if (!d) return;
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texteIcs(d)], { type: "text/calendar;charset=utf-8" }));
    a.download = slugTitre(d.titre) + ".ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 1000);
  }
  function blocActus(cle, titre) {
    var actus = actusLiees(cle);
    if (!actus.length) return "";
    return (
      '<section class="section section--ciel"><div class="conteneur"><div class="section__tete">' +
      titreSection(titre || "Actualités") +
      '</div><div class="grille">' +
      actus.slice(0, 6).map(carteActu).join("") +
      "</div></div></section>"
    );
  }

  function faqItem(q) {
    return (
      "<details><summary>" +
      esc(q.question) +
      '</summary><div class="reponse texte">' +
      md(q.reponse) +
      "</div></details>"
    );
  }

  /* ================================================================ Widgets dans les textes */
  var WIDGETS = {
    video: function () {
      var id = idYoutube(reglage("video_youtube"));
      return (
        '<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/' +
        esc(id) +
        '?cc_load_policy=1&hl=fr" title="La MDL en 3 minutes" allow="encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>'
      );
    },
    chiffres: function () {
      return (
        '<div class="section--nuit" style="padding:32px 20px;border-radius:6px;margin:0 0 1.6em">' +
        chiffresHtml() +
        "</div>"
      );
    },
    adherer: function () {
      return (
        '<div class="encadre-rose" style="margin:1.6em 0"><h3>Adhère à la MDL pour ' +
        esc(reglage("adhesion_prix", "15 €")) +
        '</h3><p>Participe aux événements, commande ton pull, rejoins les clubs et vote pour élire le conseil d\'administration.</p><a class="bouton" href="' +
        lien("/adherer") +
        "\">J'adhère</a></div>"
      );
    },
    "adherer-bouton": function () {
      return (
        '<div class="boutons" style="margin:0 0 1.6em"><a class="bouton" href="' +
        esc(lien(reglage("adhesion_lien", "/aide/contacts"))) +
        '" target="_blank" rel="noopener">Adhérer sur HelloAsso · ' +
        esc(reglage("adhesion_prix", "15 €")) +
        '</a><a class="bouton bouton--secondaire" href="' +
        lien("/mon-espace") +
        '">Déjà adhérent ? Mon espace</a></div>'
      );
    },
    frise: function (compacte) {
      var f = [
        ["2010", "Une circulaire invite les lycées à créer des Maisons des lycéens, gérées par les élèves"],
        [
          "2011",
          "La loi permet aux lycéens de plus de 16 ans de diriger une association ; des élèves créent l'association Musica"
        ],
        ["Décembre 2013", "Naissance de la MDL, qui reprend les fonds du foyer socio-éducatif et intègre Musica"],
        ["2014", "Premier numéro du Capharnaüm et première grande soirée annuelle du lycée"],
        ["2019", "Première édition de LLG Got Talent"],
        ["2023-2024", "La MDL fête ses dix ans avec ses anciens présidents"],
        ["Mai 2024", "Premier LLG MUN, plus de 200 participants"],
        ["2025-2026", "Record de 30 clubs actifs"],
        ["Mai 2026", "Premier Inter-lycée parisien de basketball, huit lycées réunis"]
      ];
      return (
        '<ol class="frise' +
        (compacte ? " frise--compacte" : "") +
        '">' +
        lignesReglage("frise_dates", f)
          .map(function (x) {
            return (
              '<li class="' +
              (/naissance de la mdl/i.test(x[1]) ? "fort" : "") +
              '"><strong>' +
              esc(x[0]) +
              "</strong>" +
              esc(x[1]) +
              "</li>"
            );
          })
          .join("") +
        "</ol>"
      );
    },
    "portes-archives": function () {
      return portesArchives();
    },
    "archives-evenements": function () {
      return archivesEvenements();
    },
    "archives-journaux": function () {
      return archivesJournaux();
    },
    "frise-longue": function () {
      return "";
    } /* la frise des archives a été retirée */,
    equipe: function () {
      var annee = reglage("annee_scolaire");
      var membres = (DATA.equipe || [])
        .filter(function (m) {
          return m.annee === annee;
        })
        .sort(parOrdre);
      return (
        '<div class="grille grille--4" style="margin-bottom:1.6em">' +
        membres
          .map(function (m) {
            return (
              '<div class="portrait"><div class="portrait__photo">' +
              visuel(initiales(m.nom), m.photo, teinteDe(m.nom)) +
              "</div><strong>" +
              esc(m.nom) +
              "</strong><span>" +
              esc(m.role) +
              "</span>" +
              (m.phrase ? '<p class="carte__texte">' + esc(m.phrase) + "</p>" : "") +
              "</div>"
            );
          })
          .join("") +
        "</div>"
      );
    },
    principes: function () {
      var p = [
        [
          "eleves",
          "Par et pour les élèves",
          "Toutes les décisions, y compris financières, sont prises par des élèves élus."
        ],
        ["porte", "Ouverte à tous", "Lycéens comme préparatoriens peuvent adhérer, voter et se présenter."],
        ["balance", "Neutre", "Indépendante de toute organisation politique, commerciale ou religieuse."],
        ["coeur", "Bénévole", "Aucun élu n'est rémunéré : chacun donne de son temps."]
      ];
      return (
        '<div class="principes">' +
        p
          .map(function (x) {
            return (
              '<div class="principe">' + ICO[x[0]] + "<strong>" + esc(x[1]) + "</strong><p>" + esc(x[2]) + "</p></div>"
            );
          })
          .join("") +
        "</div>"
      );
    },
    "mdl-cvl": function () {
      var l = function (dt, dd) {
        return "<div><dt>" + dt + "</dt><dd>" + dd + "</dd></div>";
      };
      return (
        '<div class="mdl-cvl"><div class="carte-mdl-cvl carte-mdl-cvl--mdl"><h3>La MDL</h3><p class="sous">Maison des Lycéens</p><dl>' +
        l("Ce que c'est", "Une association loi 1901, indépendante du lycée, dont le siège est au lycée") +
        l("Qui la dirige", "Onze élèves élus par les adhérents, dont un président ou une présidente élève") +
        l("Qui en fait partie", "Tous les élèves qui adhèrent, du lycée comme des classes préparatoires") +
        l("Son rôle", "Organiser et financer : clubs, ateliers, soirées, événements, pulls, yearbook") +
        l("Son argent", "Son propre budget, voté et géré par les élèves") +
        '</dl></div><div class="carte-mdl-cvl carte-mdl-cvl--cvl"><h3>Le CVL</h3><p class="sous">Conseil de la vie lycéenne</p><dl>' +
        l("Ce que c'est", "Une instance officielle du lycée, prévue par le Code de l'éducation") +
        l(
          "Qui le dirige",
          "Le proviseur le préside ; un lycéen élu en est le vice-président et siège au conseil d'administration du lycée"
        ) +
        l(
          "Qui en fait partie",
          "Dix lycéens élus pour deux ans par tous les lycéens, avec des représentants des personnels et des parents"
        ) +
        l(
          "Son rôle",
          "Représenter les élèves et donner leur avis sur la vie au lycée : organisation, santé, bien-être…"
        ) +
        l(
          "Son argent",
          "Pas de budget géré par les élèves : il fait des propositions sur l'utilisation des fonds de vie lycéenne"
        ) +
        "</dl></div></div>" +
        '<p class="ensemble"><strong>Ensemble.</strong> Depuis 2013, la MDL et le CVL se réunissent régulièrement pour se coordonner et mènent des projets communs : Semaine de Noël, Spirit Week, pique-nique de rentrée, collectes solidaires. En résumé : le CVL porte la voix des élèves auprès de la direction ; la MDL leur donne les moyens de faire.</p>'
      );
    },
    organigramme: function () {
      var bt = function (titre, texte, cl) {
        return (
          '<div class="org-boite ' + (cl || "") + '"><strong>' + titre + "</strong><span>" + texte + "</span></div>"
        );
      };
      var fl = function (t) {
        return '<div class="org-fleche">' + t + "</div>";
      };
      return (
        '<div class="organigramme" role="img" aria-label="Organisation de la MDL : les adhérents élisent le conseil d\'administration, qui élit le bureau ; le bureau accompagne les clubs, les pôles et les événements.">' +
        '<div class="org-ligne">' +
        bt(
          "Les adhérents",
          "Tous les élèves, lycéens et préparatoriens, qui ont payé leur cotisation de " +
            esc(reglage("adhesion_prix", "15 €")) +
            ". Une voix chacun.",
          "org-boite--ciel"
        ) +
        "</div>" +
        fl("se réunissent et votent") +
        '<div class="org-ligne org-ligne--2">' +
        bt(
          "L'assemblée générale · janvier",
          "Le bureau présente l'année et les comptes ; les adhérents posent leurs questions et votent les changements de statuts."
        ) +
        bt("Les élections · février", "Les adhérents élisent onze élèves au conseil d'administration, pour un an.") +
        "</div>" +
        fl("élisent") +
        '<div class="org-ligne">' +
        bt(
          "Le conseil d'administration · 11 élus",
          "Vote le budget, les projets et les dépenses ; se réunit au moins trois fois par an et décide à la majorité.",
          "org-boite--nuit"
        ) +
        "</div>" +
        fl("élit en son sein") +
        '<div class="org-ligne">' +
        bt(
          "Le bureau",
          "Président·e, vice-président·e, secrétaire général·e, trésorier·e et leurs adjoints : il prépare et applique les décisions, gère le quotidien.",
          "org-boite--nuit"
        ) +
        "</div>" +
        fl("accompagne et finance") +
        '<div class="org-ligne org-ligne--3">' +
        bt("Les clubs", "Une trentaine, chacun mené par un ou deux responsables élèves.") +
        bt("Les pôles", "Théâtre et Musica, avec leurs intervenants rémunérés ; LLG MUN ; MEP.") +
        bt("Événements et services", "Soirées, journées à thème, pulls, yearbook, foyer.") +
        "</div>" +
        '<div class="org-ligne org-ligne--2" style="margin-top:14px">' +
        bt(
          "Le lycée",
          "Le proviseur autorise les activités ; les comptes de la MDL sont transmis chaque année au conseil d'administration du lycée.",
          "org-boite--trait"
        ) +
        bt("Le CVL", "Réunions régulières pour se coordonner et mener des projets communs.", "org-boite--trait") +
        "</div></div>"
      );
    },
    fonctionnement: function () {
      var c = [
        [
          "eleves",
          "Les adhérents",
          "Tout élève qui paie sa cotisation devient membre, pour l'année scolaire. Il vote à l'assemblée générale et aux élections, et peut se présenter. L'adhésion n'est jamais obligatoire, mais certaines activités sont réservées aux adhérents."
        ],
        [
          "assemblee",
          "L'assemblée générale",
          "Elle réunit tous les membres au moins une fois par an, en janvier. Le bureau y présente le rapport d'activité et les comptes, et les adhérents débattent des orientations."
        ],
        [
          "table",
          "Le conseil d'administration",
          "Onze élèves au plus, élus pour un an. Il se réunit au moins trois fois par an et décide à la majorité : budget des clubs, organisation des événements, dépenses."
        ],
        [
          "mallette",
          "Le bureau",
          "Élu par le conseil parmi ses membres. Il prépare les réunions, applique les décisions et gère le quotidien : comptes, commandes, salles, communication."
        ],
        [
          "urne",
          "Les élections",
          "Candidatures en janvier, vote début février. Les nouveaux élus suivent l'équipe en place jusqu'en juin, puis prennent leurs fonctions à la rentrée : c'est la passation."
        ],
        [
          "etoile",
          "Les clubs",
          "Chaque club a un ou deux responsables, élèves adhérents, qui présentent leur projet et leur budget à la MDL au début de l'année."
        ]
      ];
      return (
        '<div class="cartes-fonctionnement">' +
        c
          .map(function (x) {
            return (
              '<div class="carte-fonction principe">' +
              ICO[x[0]] +
              "<strong>" +
              esc(x[1]) +
              "</strong><p>" +
              esc(x[2]) +
              "</p></div>"
            );
          })
          .join("") +
        "</div>"
      );
    },
    "annee-mdl": function () {
      var e = [
        ["Septembre", "Les élus de février prennent leurs fonctions ; rentrée, adhésions, présentation des clubs."],
        [
          "Octobre – novembre",
          "Commandes des pulls, photos de classe, enquête de satisfaction, premier conseil d'administration."
        ],
        ["Décembre", "Bal de Noël et Semaine de Noël, avec le CVL."],
        ["Janvier", "Assemblée générale et dépôt des candidatures au conseil d'administration."],
        ["Février", "Élections : les adhérents votent pour onze candidats au plus."],
        ["Février – juin", "Les nouveaux élus suivent l'équipe en place pour apprendre le fonctionnement."],
        ["Juin", "Rapport annuel, bilan des comptes et passation."]
      ];
      return (
        '<ol class="annee-mdl">' +
        lignesReglage("calendrier_mdl", e)
          .map(function (x) {
            return '<li class="etape"><strong>' + esc(x[0]) + "</strong><span>" + esc(x[1]) + "</span></li>";
          })
          .join("") +
        "</ol>"
      );
    },
    statuts: function () {
      var d = (DATA.documents || []).filter(function (x) {
        return /statuts/i.test(x.titre);
      })[0];
      var bouton =
        d && d.lien
          ? '<a class="bouton" href="' +
            esc(lien(d.lien)) +
            '" target="_blank" rel="noopener" download>Télécharger les statuts (PDF)</a>'
          : '<span class="note">Le PDF des statuts sera bientôt disponible ici.</span>';
      return (
        '<div class="telechargement"><p><strong>Statuts de la Maison des Lycéens de Louis-le-Grand</strong><br><span class="note">' +
        esc(reglage("statuts_version", "Version en vigueur, approuvée par l'assemblée générale du 24 mai 2022")) +
        "</span></p>" +
        bouton +
        "</div>"
      );
    },
    "budget-camemberts": function () {
      return camemberts();
    },
    "budget-tableau": function () {
      return tableauBudget();
    },
    "rapport-chiffres": function () {
      var c = [
        ["30", "clubs actifs, un record"],
        ["32", "événements organisés dans l'année"],
        ["1 984", "pulls commandés"],
        ["43 / 45", "classes ont eu leur pull"],
        ["21", "candidats au CA, dont 3 préparatoriens"]
      ];
      return (
        '<div class="chiffres-rapport">' +
        lignesReglage("rapport_chiffres", c)
          .map(function (x) {
            return '<div class="chiffre"><strong>' + esc(x[0]) + "</strong><span>" + esc(x[1]) + "</span></div>";
          })
          .join("") +
        "</div>"
      );
    },
    "rapport-bilan": function () {
      var ok = [
        "Un record de 30 clubs actifs",
        "Deux nouvelles soirées, le Bal de Noël et le Bal de la Saint-Valentin, complètes",
        "Une assemblée générale qui a rempli le petit parloir",
        "21 candidatures au CA, contre 11 l'année précédente",
        "Le premier Inter-lycée parisien de basketball : huit lycées réunis",
        "Un LLG MUN de près de 400 participants"
      ];
      var amel = [
        "Annoncer plus tôt et plus clairement les événements",
        "Mieux associer les élèves des classes préparatoires",
        "Repenser les t-shirts de promo : 56 vendus seulement",
        "Fiabiliser le vote, réorganisé trois fois sur Pronote",
        "Sécuriser les salles : le Bal de printemps a dû être annulé et remboursé"
      ];
      return (
        '<div class="deux-colonnes"><div class="colonne-bilan"><h3>Nos réussites</h3><ul>' +
        lignesReglage("rapport_reussites", ok)
          .map(function (x) {
            return "<li>" + esc(x) + "</li>";
          })
          .join("") +
        '</ul></div><div class="colonne-bilan colonne-bilan--rose"><h3>Ce que nous allons améliorer</h3><ul>' +
        lignesReglage("rapport_ameliorer", amel)
          .map(function (x) {
            return "<li>" + esc(x) + "</li>";
          })
          .join("") +
        "</ul></div></div>"
      );
    },
    newsletters: function () {
      return WIDGETS.lettres();
    },
    lettres: function () {
      var l = (DATA.lettres || []).slice().sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      });
      if (!l.length) return '<p class="note">Les newsletters envoyées seront publiées ici.</p>';
      return (
        "<ul>" +
        l
          .map(function (x) {
            return (
              '<li><a href="' +
              esc(lien(x.lien)) +
              '" target="_blank" rel="noopener">' +
              esc(x.titre) +
              "</a> · " +
              dateCourte(x.date) +
              "</li>"
            );
          })
          .join("") +
        "</ul>"
      );
    },
    annees: function () {
      return (
        '<div class="grille grille--4">' +
        (DATA.annees || [])
          .slice()
          .sort(function (a, b) {
            return b.annee.localeCompare(a.annee);
          })
          .map(function (a) {
            return carte({
              url: "/archives/annee-" + a.annee,
              titre: a.annee,
              nom: a.annee,
              image: a.photo,
              teinte: teinteDe(a.annee),
              texte: a.presidence ? "Présidence : " + a.presidence : ""
            });
          })
          .join("") +
        "</div>"
      );
    },
    bureaux: function () {
      return tableauBureaux();
    },
    documents: function () {
      var docs = DATA.documents || [];
      var cats = [];
      docs.forEach(function (d) {
        if (cats.indexOf(d.categorie) < 0) cats.push(d.categorie);
      });
      return cats
        .map(function (c) {
          return (
            "<h2>" +
            esc(c) +
            "</h2><ul>" +
            docs
              .filter(function (d) {
                return d.categorie === c;
              })
              .map(function (d) {
                if (oui(d.reserve_adherents))
                  return (
                    "<li>" +
                    esc(d.titre) +
                    ' <span class="etiquette">Adhérents</span> — ' +
                    lienReserve("doc|" + d.titre, "Télécharger") +
                    "</li>"
                  );
                return (
                  "<li>" +
                  (d.lien
                    ? '<a href="' +
                      esc(lien(d.lien)) +
                      '"' +
                      (estExterne(d.lien) ? ' target="_blank" rel="noopener"' : "") +
                      ">" +
                      esc(d.titre) +
                      "</a>"
                    : esc(d.titre) + ' <span class="note">(bientôt disponible)</span>') +
                  (d.date ? ' <span class="note">· ' + esc(d.date) + "</span>" : "") +
                  "</li>"
                );
              })
              .join("") +
            "</ul>"
          );
        })
        .join("");
    },
    logos: function () {
      var l = [
        ["logo-original.jpg", "Logo couleur original"],
        ["logo-noir.png", "Logo noir, fond transparent"],
        ["logo-blanc.png", "Logo blanc, fond transparent"],
        ["logo-signature.jpg", "Signature"]
      ];
      return (
        '<div class="grille grille--4">' +
        l
          .map(function (x) {
            return (
              '<a class="carte" href="assets/img/' +
              x[0] +
              '" download><div class="carte__image" style="background:' +
              (/blanc/.test(x[0]) ? "#02205f" : "#fff") +
              ';display:flex;align-items:center;justify-content:center;padding:16px"><img src="assets/img/' +
              x[0] +
              '" alt="' +
              esc(x[1]) +
              '" style="object-fit:contain;max-height:100%"></div><div class="carte__corps"><h3 class="carte__titre" style="font-size:16px">' +
              esc(x[1]) +
              '</h3><p class="carte__meta">Télécharger</p></div></a>'
            );
          })
          .join("") +
        "</div>"
      );
    },
    presse: function () {
      var p = (DATA.presse || []).filter(function (x) {
        return x.type === "article";
      });
      if (!p.length) return '<p class="note">Liste à venir.</p>';
      return (
        "<ul>" +
        p
          .map(function (x) {
            return (
              "<li>" +
              (x.lien
                ? '<a href="' + esc(lien(x.lien)) + '" target="_blank" rel="noopener">' + esc(x.titre) + "</a>"
                : esc(x.titre)) +
              " — " +
              esc(x.media) +
              (x.date ? ", " + esc(x.date) : "") +
              "</li>"
            );
          })
          .join("") +
        "</ul>"
      );
    },
    plan: function () {
      return "<div data-plan></div>";
    },
    /* Mentions légales : le nom vient de l'onglet Équipe, il change donc tout seul à la passation. */
    "directeur-publication": function () {
      var p = (DATA.equipe || []).filter(function (m) {
        return m.annee === reglage("annee_scolaire") && /^pr[ée]sident/i.test(m.role);
      })[0];
      return (
        "<p><strong>Direction de la publication.</strong> " +
        (p ? esc(p.nom) + ", " + esc(p.role.toLowerCase()) + " de la MDL" : "La présidence en exercice de la MDL") +
        ".</p>"
      );
    }
  };
  /* ---------------------------------------------------------------- Archives */
  function portesArchives() {
    var annees = (DATA.annees || []).slice().sort(function (a, b) {
      return String(a.annee).localeCompare(String(b.annee));
    });
    var eds = DATA.editions || [],
      evs = [];
    eds.forEach(function (x) {
      if (evs.indexOf(x.evenement) < 0) evs.push(x.evenement);
    });
    var pubs = DATA.publications || [],
      docs = DATA.documents || [];
    var photo = function (l) {
      return l.filter(function (x) {
        return x && etatLien(x) === "lien";
      })[0];
    };
    var grandes = [
      [
        "/archives/annees",
        "Année par année",
        annees.length ? annees.length + " années, depuis " + annees[0].annee : "",
        "Le bureau, les faits marquants et une photo pour chaque année de la MDL.",
        photo(
          annees
            .map(function (a) {
              return a.photo;
            })
            .reverse()
        ),
        ICO.assemblee
      ],
      [
        "/archives/evenements",
        "Les événements passés",
        eds.length ? eds.length + " éditions de " + evs.length + " événements" : "",
        "Soirées, journées à thèmes, tournois : toutes les éditions, avec dates, lieux, affiches et photos.",
        photo(
          eds.map(function (x) {
            return x.affiche;
          })
        ),
        ICO.etoile
      ],
      [
        "/archives/journaux",
        "Journaux et publications",
        pubs.length ? pubs.length + " numéros" : "",
        "Le Capharnaüm et les autres journaux des clubs, numéro par numéro.",
        photo(
          pubs.map(function (x) {
            return x.couverture;
          })
        ),
        ICO.table
      ],
      [
        "/archives/documents",
        "Documents officiels",
        docs.length ? docs.length + " documents" : "",
        "Rapports annuels, statuts, comptes rendus d'assemblée générale.",
        "",
        ICO.mallette
      ]
    ];
    var petites = [
      ["/archives/bureaux", "Tous les bureaux", "Les élus depuis 2013"],
      ["/archives/temoignages", "Témoignages", "Ils ont fait la MDL"],
      ["/archives/contribuer", "Contribuer", "Envoyer vos souvenirs"]
    ];
    return (
      '<div class="portes">' +
      grandes
        .map(function (g) {
          return (
            '<a class="porte" href="' +
            lien(g[0]) +
            '">' +
            (g[4]
              ? '<span class="porte__image"><img src="' + esc(image(g[4], 800)) + '" alt="" loading="lazy"></span>'
              : '<span class="porte__image porte__image--icone">' + (g[5] || "") + "</span>") +
            '<span class="porte__corps"><strong>' +
            esc(g[1]) +
            "</strong>" +
            (g[2] ? '<span class="porte__compte">' + esc(g[2]) + "</span>" : "") +
            "<span>" +
            esc(g[3]) +
            '</span><span class="porte__fleche" aria-hidden="true">→</span></span></a>'
          );
        })
        .join("") +
      '</div><div class="portes-petites">' +
      petites
        .map(function (x) {
          return '<a href="' + lien(x[0]) + '"><strong>' + esc(x[1]) + "</strong><span>" + esc(x[2]) + "</span></a>";
        })
        .join("") +
      "</div>"
    );
  }
  function archivesEvenements() {
    var eds = DATA.editions || [];
    var evs = (DATA.evenements || []).filter(function (e) {
      return eds.some(function (x) {
        return x.evenement === e.slug;
      });
    });
    if (!evs.length) return '<p class="note">Les éditions des événements apparaîtront ici.</p>';
    return FAMILLES.map(function (f) {
      var l = evs
        .filter(function (e) {
          return e.famille === f[0];
        })
        .sort(parOrdre);
      if (!l.length) return "";
      return (
        "<h2>" +
        esc(f[1]) +
        '</h2><div class="grille grille--4">' +
        l
          .map(function (e) {
            var x = eds
              .filter(function (y) {
                return y.evenement === e.slug;
              })
              .sort(function (a, b) {
                return String(a.annee).localeCompare(String(b.annee));
              });
            var aff = x
              .filter(function (y) {
                return etatLien(y.affiche) === "lien";
              })
              .pop();
            return carte({
              url: "/evenements/" + e.slug + "#editions",
              titre: e.nom,
              image: aff ? aff.affiche : e.image,
              teinte: teinteDe(e.nom),
              texte:
                x.length +
                " édition" +
                (x.length > 1 ? "s" : "") +
                (x.length ? ", de " + x[0].annee + " à " + x[x.length - 1].annee : "")
            });
          })
          .join("") +
        "</div>"
      );
    }).join("");
  }
  function archivesJournaux() {
    var pubs = DATA.publications || [];
    if (!pubs.length) return '<p class="note">Les journaux apparaîtront ici.</p>';
    var clubs = [];
    pubs.forEach(function (x) {
      if (clubs.indexOf(x.club) < 0) clubs.push(x.club);
    });
    return clubs
      .map(function (c) {
        var cl = clubDe(c) || { nom: c };
        return (
          "<h2>" +
          esc(cl.nom) +
          '</h2><div class="grille grille--4 grille-journaux">' +
          pubs
            .filter(function (x) {
              return x.club === c;
            })
            .map(function (x) {
              var e = etatLien(x.lien);
              return (
                '<div class="journal">' +
                (x.couverture && etatLien(x.couverture) === "lien"
                  ? '<img src="' + esc(image(x.couverture, 500)) + '" alt="" loading="lazy">'
                  : '<div class="journal__vide">' + esc(x.numero ? "N° " + x.numero : cl.nom) + "</div>") +
                "<strong>" +
                esc(x.titre) +
                "</strong><span>" +
                esc([x.numero ? "N° " + x.numero : "", x.date].filter(Boolean).join(" · ")) +
                "</span>" +
                (e ? boutonLien(x.lien, "Lire", "bouton bouton--petit bouton--secondaire") : "") +
                "</div>"
              );
            })
            .join("") +
          "</div>"
        );
      })
      .join("");
  }
  var ARCHIVES_DEFAUT = {
    annees: [
      "Année par année",
      "Chaque année de la MDL depuis sa création : le bureau, les faits marquants, une photo.",
      "[annees]"
    ],
    evenements: [
      "Les événements passés",
      "Toutes les éditions des événements de la MDL, avec leurs dates, leurs lieux, leurs affiches et leurs photos.",
      "[archives-evenements]"
    ],
    journaux: ["Journaux et publications", "Les journaux des clubs, numéro par numéro.", "[archives-journaux]"],
    documents: [
      "Documents officiels",
      "Rapports annuels, statuts et comptes rendus. Certains documents sont réservés aux adhérents connectés.",
      "[documents]"
    ]
  };
  function pageArchives(b) {
    var d = ARCHIVES_DEFAUT[b];
    if (!d) return null;
    return pageTexte({ slug: b, rubrique: "archives", titre: d[0], chapo: d[1], corps: "[pleine-page]\n" + d[2] }, [
      filRubrique("archives"),
      ["", d[0]]
    ]);
  }
  function widget(nom) {
    if (/^form:/.test(nom)) return formulaire(nom.slice(5));
    if (/^cartes:/.test(nom)) {
      var r = nom.slice(7);
      return (
        '<div class="grille">' +
        pages(r)
          .filter(function (p) {
            return p.slug !== r;
          })
          .map(function (p) {
            return carte({ url: "/" + r + "/" + p.slug, titre: p.titre, texte: p.chapo, sansImage: true });
          })
          .join("") +
        "</div>"
      );
    }
    if (/^agenda:/.test(nom)) {
      var c = nom.slice(7);
      var d = datesAVenir(function (a) {
        return (a.type && a.type.toLowerCase().replace(/\s+/g, "-") === c) || String(a.lie_a || "").indexOf(c) >= 0;
      });
      return d.length
        ? '<ul class="dates">' + d.map(ligneDate).join("") + "</ul>"
        : '<p class="note">Pas de date annoncée pour le moment. <a href="' +
            lien("/actualites/agenda") +
            "\">Voir tout l'agenda</a>.</p>";
    }
    return WIDGETS[nom] ? WIDGETS[nom]() : "";
  }
  function remplirWidgets(racine) {
    racine.querySelectorAll("[data-widget]").forEach(function (n) {
      n.outerHTML = widget(n.getAttribute("data-widget"));
    });
    racine.querySelectorAll("[data-plan]").forEach(function (n) {
      planInteractif(n);
    });
    brancherFormulaires(racine);
    racine.querySelectorAll("[data-imprimer]").forEach(function (b) {
      b.addEventListener("click", function () {
        window.print();
      });
    });
  }
  function euros(m) {
    var n = Number(m) || 0;
    var s = Math.abs(n)
      .toFixed(2)
      .replace(".", ",")
      .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (n < 0 ? "− " : n > 0 ? "+ " : "") + s + " €";
  }
  function extrait(t) {
    var l =
      String(t || "")
        .split("\n")
        .filter(function (x) {
          return x.trim() && !/^\s*(\||#|>|\[[a-z])/.test(x);
        })[0] || "";
    l = l.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_]/g, "");
    return l.length > 150 ? l.slice(0, 147).replace(/\s+\S*$/, "") + "…" : l;
  }
  function initiales(nom) {
    return String(nom || "")
      .split(/[\s-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function (x) {
        return x[0];
      })
      .join("");
  }
  /* ---------------------------------------------------------------- Budget */
  var POSTES = ["Adhésions", "Divers", "Soirées", "Événements", "Clubs", "Ateliers", "Pulls et t-shirts"];
  var COULEURS = ["#02205f", "#c9d5e8", "#e277b4", "#a9c4ea", "#4b6a9e", "#ffc9e9", "#6884b4", "#2d4f8f"];
  function nombre(v) {
    if (v === "" || v === null || v === undefined) return null;
    var n = Number(String(v).replace(/\s/g, "").replace(",", "."));
    return isNaN(n) ? null : n;
  }
  function eurosSimple(n) {
    return (
      Math.abs(n)
        .toFixed(2)
        .replace(".", ",")
        .replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €"
    );
  }
  function anneesBudget() {
    var a = [];
    (DATA.budget || []).forEach(function (l) {
      if (a.indexOf(l.annee) < 0) a.push(l.annee);
    });
    return a.sort();
  }
  function ligneBudget(annee, poste) {
    return (DATA.budget || []).filter(function (l) {
      return l.annee === annee && l.poste === poste;
    })[0];
  }
  function soldeDe(l) {
    if (!l) return null;
    var s0 = nombre(l.solde);
    if (s0 !== null) return s0;
    var r = nombre(l.recettes),
      d = nombre(l.depenses);
    return r !== null && d !== null ? r - d : null;
  }
  function donut(parts, titre) {
    var total = parts.reduce(function (s0, p) {
      return s0 + p[1];
    }, 0);
    if (!total) return "";
    var a0 = -Math.PI / 2,
      R = 60,
      r = 36,
      cx = 70,
      cy = 70,
      chemins = "";
    parts.forEach(function (p, i) {
      var a1 = a0 + (p[1] / total) * Math.PI * 2,
        g = a1 - a0 > Math.PI ? 1 : 0;
      var pt = function (rr, a) {
        return (cx + rr * Math.cos(a)).toFixed(2) + " " + (cy + rr * Math.sin(a)).toFixed(2);
      };
      if (p[1] / total > 0.9999) a1 = a0 + Math.PI * 2 - 0.0001;
      chemins +=
        '<path d="M' +
        pt(R, a0) +
        " A" +
        R +
        " " +
        R +
        " 0 " +
        g +
        " 1 " +
        pt(R, a1) +
        " L" +
        pt(r, a1) +
        " A" +
        r +
        " " +
        r +
        " 0 " +
        g +
        " 0 " +
        pt(r, a0) +
        'Z" fill="' +
        p[2] +
        '"><title>' +
        esc(p[0]) +
        " : " +
        eurosSimple(p[1]) +
        " (" +
        Math.round((p[1] / total) * 100) +
        " %)</title></path>";
      a0 = a1;
    });
    return '<svg viewBox="0 0 140 140" role="img" aria-label="' + esc(titre) + '">' + chemins + "</svg>";
  }
  function camemberts() {
    var annees = anneesBudget().filter(function (a) {
      return POSTES.some(function (p) {
        var l = ligneBudget(a, p);
        return l && nombre(l.recettes) !== null;
      });
    });
    var a = annees[annees.length - 1];
    if (!a) return '<p class="note">Les recettes et dépenses détaillées seront publiées ici.</p>';
    var bloc = function (cle, titre) {
      var parts = POSTES.map(function (p, i) {
        var l = ligneBudget(a, p);
        return [p, l ? nombre(l[cle]) || 0 : 0, COULEURS[i]];
      })
        .filter(function (x) {
          return x[1] > 0;
        })
        .sort(function (x, y) {
          return y[1] - x[1];
        });
      var total = parts.reduce(function (s0, x) {
        return s0 + x[1];
      }, 0);
      return (
        '<div class="camembert"><h3>' +
        titre +
        " " +
        esc(a) +
        '</h3><p class="total">' +
        eurosSimple(total) +
        '</p><div class="camembert__corps">' +
        donut(parts, titre) +
        '<ul class="legende">' +
        parts
          .map(function (x) {
            return (
              '<li><i style="background:' +
              x[2] +
              '"></i><span>' +
              esc(x[0]) +
              '<br><small class="leger">' +
              eurosSimple(x[1]) +
              "</small></span><b>" +
              Math.round((x[1] / total) * 100) +
              " %</b></li>"
            );
          })
          .join("") +
        "</ul></div></div>"
      );
    };
    return '<div class="camemberts">' + bloc("recettes", "Recettes") + bloc("depenses", "Dépenses") + "</div>";
  }
  function tableauBudget() {
    var annees = anneesBudget().slice(-4);
    if (!annees.length) return "";
    var indispo = '<span class="indispo">Données indisponibles</span>';
    var cell = function (v, signe) {
      return v === null
        ? '<td class="nombre">' + indispo + "</td>"
        : '<td class="nombre' +
            (signe && v > 0 ? " positif" : "") +
            '">' +
            (signe ? euros(v) : eurosSimple(v)) +
            "</td>";
    };
    var ligne = function (nom, fn, cl, signe) {
      return (
        '<tr class="' +
        (cl || "") +
        '"><td>' +
        esc(nom) +
        "</td>" +
        annees
          .map(function (a) {
            return cell(fn(a), signe);
          })
          .join("") +
        "</tr>"
      );
    };
    var corps = ligne(
      "Balance d'ouverture",
      function (a) {
        return soldeDe(ligneBudget(a, "Balance d'ouverture"));
      },
      "solde",
      false
    );
    POSTES.forEach(function (p) {
      corps += ligne(
        p,
        function (a) {
          return soldeDe(ligneBudget(a, p));
        },
        "",
        true
      );
    });
    corps += ligne(
      "Livret A",
      function (a) {
        return soldeDe(ligneBudget(a, "Livret A"));
      },
      "",
      true
    );
    corps += ligne(
      "Inconnu",
      function (a) {
        return soldeDe(ligneBudget(a, "Inconnu"));
      },
      "",
      true
    );
    corps += ligne(
      "Résultat de l'année",
      function (a) {
        var t = 0;
        for (var i = 0; i < POSTES.length; i++) {
          var v = soldeDe(ligneBudget(a, POSTES[i]));
          if (v === null) return null;
          t += v;
        }
        return t;
      },
      "total",
      true
    );
    corps += ligne(
      "Balance de clôture",
      function (a) {
        return soldeDe(ligneBudget(a, "Balance de clôture"));
      },
      "solde",
      false
    );
    return (
      '<div class="tableau-defile"><table class="tableau-budget"><thead><tr><th>Poste</th>' +
      annees
        .map(function (a) {
          return '<th class="nombre">' + esc(a) + "</th>";
        })
        .join("") +
      "</tr></thead><tbody>" +
      corps +
      "</tbody></table></div>"
    );
  }
  var ICO = (function () {
    var s0 = function (d) {
      return (
        '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        d +
        "</svg>"
      );
    };
    return {
      eleves: s0(
        '<circle cx="11" cy="11" r="4"/><circle cx="22" cy="12" r="3.2"/><path d="M3.5 26c.9-4.6 3.9-7.4 7.5-7.4s6.6 2.8 7.5 7.4"/><path d="M17.5 19.6c1.2-.9 2.7-1.4 4.5-1.4 3 0 5.4 2.3 6.2 6"/>'
      ),
      porte: s0('<path d="M7 28V5h13v23"/><path d="M20 7l6 2v19H7"/><circle cx="16.5" cy="17" r="1"/>'),
      balance: s0(
        '<path d="M16 5v22M9 27h14M6 9h20"/><path d="M8 9l-4 8a4 4 0 0 0 8 0z"/><path d="M24 9l-4 8a4 4 0 0 0 8 0z"/>'
      ),
      coeur: s0('<path d="M16 27s-10-6.1-10-13.2A5.6 5.6 0 0 1 16 10a5.6 5.6 0 0 1 10 3.8C26 20.9 16 27 16 27z"/>'),
      assemblee: s0(
        '<path d="M4 26h24"/><path d="M8 26v-7h16v7"/><circle cx="10" cy="10" r="2.5"/><circle cx="16" cy="8" r="2.5"/><circle cx="22" cy="10" r="2.5"/>'
      ),
      table: s0(
        '<rect x="5" y="12" width="22" height="8" rx="2"/><circle cx="9" cy="7" r="2"/><circle cx="16" cy="6" r="2"/><circle cx="23" cy="7" r="2"/><path d="M9 20v6M23 20v6"/>'
      ),
      mallette: s0(
        '<rect x="4" y="10" width="24" height="16" rx="2"/><path d="M12 10V7a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3M4 17h24"/>'
      ),
      urne: s0('<path d="M6 16h20v11H6z"/><path d="M11 16V6h10v10"/><path d="M14 10h4"/>'),
      etoile: s0('<path d="M16 4l3.6 7.4 8.1 1.2-5.9 5.7 1.4 8.1L16 22.6l-7.2 3.8 1.4-8.1-5.9-5.7 8.1-1.2z"/>')
    };
  })();
  function titreSection(t) {
    return '<h2 class="titre-section">' + esc(t) + "</h2>";
  }
  function chiffresHtml() {
    var cs = (DATA.chiffres || []).slice().sort(parOrdre);
    return (
      '<div class="chiffres' +
      (cs.length === 4 ? " chiffres--4" : "") +
      '">' +
      cs
        .map(function (c) {
          return '<div class="chiffre"><strong>' + esc(c.valeur) + "</strong><span>" + esc(c.libelle) + "</span></div>";
        })
        .join("") +
      "</div>"
    );
  }
  function tableauBureaux() {
    var eq = DATA.equipe || [];
    var annees = [];
    eq.forEach(function (m) {
      if (annees.indexOf(m.annee) < 0) annees.push(m.annee);
    });
    annees.sort().reverse();
    return annees
      .map(function (a) {
        var ms = eq
          .filter(function (m) {
            return m.annee === a;
          })
          .sort(parOrdre);
        var bureau = ms.filter(function (m) {
          return !/^Administrat/i.test(m.role);
        });
        var admins = ms.filter(function (m) {
          return /^Administrat/i.test(m.role);
        });
        return (
          '<details class="faq"' +
          (a === annees[0] ? " open" : "") +
          "><summary>" +
          esc(a) +
          '</summary><div class="reponse">' +
          (bureau.length
            ? '<div class="tableau-defile"><table><tbody>' +
              bureau
                .map(function (m) {
                  return "<tr><td>" + esc(m.role) + "</td><td><strong>" + esc(m.nom) + "</strong></td></tr>";
                })
                .join("") +
              "</tbody></table></div>"
            : '<p class="note">Rôles à compléter.</p>') +
          (admins.length
            ? "<p><strong>Administrateurs et administratrices :</strong> " +
              admins
                .map(function (m) {
                  return esc(m.nom);
                })
                .join(" · ") +
              "</p>"
            : "") +
          '<p><a href="' +
          lien("/archives/annee-" + a) +
          "\">L'année " +
          esc(a) +
          " en archives →</a></p></div></details>"
        );
      })
      .join("");
  }

  /* ================================================================ Formulaires */
  /* Les formulaires se règlent dans le Google Sheet : onglet « 🧾 Formulaires » (bouton, messages, ouverture)
     et onglet « 🧾 Questions des formulaires » (une ligne par question). L'API vérifie chaque envoi. */
  function reglagesFormulaire(cle) {
    var r = (DATA.formulaires || []).filter(function (x) {
      return x.slug === cle;
    })[0];
    var qs = (DATA.questions || [])
      .filter(function (q) {
        return q.formulaire === cle && q.question;
      })
      .sort(parOrdre);
    if (!r || !qs.length) return null;
    return {
      champs: qs.map(function (q) {
        return [
          q.slug || slugTitre(q.question).replace(/-/g, "_"),
          q.type || "text",
          q.question,
          oui(q.obligatoire) ? 1 : 0,
          String(q.choix || "")
            .split(/\s*;\s*/)
            .filter(String),
          q.aide || ""
        ];
      }),
      bouton: r.bouton || "Envoyer",
      intro: r.intro || "",
      message: r.message || "",
      adherent: oui(r.adherents),
      ferme: r.ouvert !== undefined && r.ouvert !== "" && !oui(r.ouvert),
      ouverture: r.ouverture,
      fermeture: r.fermeture,
      messageFerme: r.message_ferme
    };
  }
  function formulaire(cle) {
    if (cle === "lettre") cle = "newsletter";
    var f = reglagesFormulaire(cle);
    if (!f) return "";
    var et = etatOuverture(f.ouverture, f.fermeture);
    if (f.ferme || et.etat === "ferme")
      return (
        '<p class="encadre-rose">' +
        esc(
          f.messageFerme ||
            "Ce formulaire est fermé pour le moment. Les prochaines dates seront annoncées dans l'agenda et la newsletter de la MDL."
        ) +
        "</p>"
      );
    if (et.etat === "bientot")
      return (
        '<p class="encadre-rose">Ce formulaire ' + esc(et.texte.charAt(0).toLowerCase() + et.texte.slice(1)) + ".</p>"
      );
    var s = session();
    var h =
      '<form class="formulaire" data-formulaire="' +
      esc(cle) +
      '" data-message="' +
      esc(f.message) +
      '" novalidate>' +
      (f.intro ? '<div class="texte">' + md(f.intro) + "</div>" : "");
    if (f.adherent)
      h +=
        '<p class="note">Formulaire réservé aux adhérents de la MDL. ' +
        (s
          ? "Tu es connecté·e : tes informations sont jointes."
          : '<a href="' +
            lienConnexion() +
            '">Connecte-toi</a> pour l\'envoyer. Pas encore adhérent ? <a href="' +
            lien("/adherer") +
            '">Adhère ici</a>.') +
        "</p>";
    /* Piège à robots : un champ invisible que seul un robot remplit */
    h +=
      '<div class="piege" aria-hidden="true"><label>Laisse ce champ vide <input type="text" name="site_web" tabindex="-1" autocomplete="off"></label></div>';
    var params = new URLSearchParams(location.search);
    f.champs.forEach(function (c, i) {
      var nom = esc(c[0]),
        id = "f-" + esc(cle) + "-" + nom,
        req = c[3] ? " required" : "",
        label = esc(c[2]) + (c[3] ? " *" : "");
      var aide = c[5] ? '<span class="aide">' + esc(c[5]) + "</span>" : "";
      var val = params.get(c[0]) || "";
      if (c[1] === "fixe")
        h +=
          '<div class="champ"><label for="' +
          id +
          '">' +
          label +
          '</label><input id="' +
          id +
          '" type="text" name="' +
          nom +
          '" value="' +
          esc(reglage("annee_scolaire")) +
          '" readonly></div>';
      else if (c[1] === "textarea")
        h +=
          '<div class="champ"><label for="' +
          id +
          '">' +
          label +
          "</label>" +
          aide +
          '<textarea id="' +
          id +
          '" name="' +
          nom +
          '"' +
          req +
          ">" +
          esc(val) +
          "</textarea></div>";
      else if (c[1] === "case")
        h +=
          '<div class="champ"><label class="case"><input type="checkbox" name="' +
          nom +
          '" value="oui"' +
          req +
          "> <span>" +
          label +
          "</span></label>" +
          aide +
          "</div>";
      else if (c[1] === "cases")
        h +=
          '<div class="champ"><fieldset><legend>' +
          label +
          "</legend>" +
          aide +
          (c[4] || [])
            .map(function (o) {
              return (
                '<label class="case"><input type="checkbox" name="' +
                nom +
                '" value="' +
                esc(o) +
                '"> <span>' +
                esc(o) +
                "</span></label>"
              );
            })
            .join("") +
          "</fieldset></div>";
      else if (/^select/.test(c[1])) {
        var opts = c[4] || [];
        if (c[1] === "select-sommeil")
          opts = publie(DATA.clubs)
            .filter(function (x) {
              return x.statut === "sommeil";
            })
            .map(function (x) {
              return x.nom;
            });
        if (c[1] === "select-contacts")
          opts = (DATA.contacts || [])
            .slice()
            .sort(parOrdre)
            .map(function (x) {
              return x.sujet;
            });
        if (c[1] === "select-sommeil" && val) {
          var cl = clubDe(val);
          if (cl) val = cl.nom;
        }
        h +=
          '<div class="champ"><label for="' +
          id +
          '">' +
          label +
          "</label>" +
          aide +
          '<select id="' +
          id +
          '" name="' +
          nom +
          '"' +
          req +
          '><option value="">Choisir…</option>' +
          opts
            .map(function (o) {
              return "<option" + (o === val ? " selected" : "") + ">" + esc(o) + "</option>";
            })
            .join("") +
          "</select></div>";
      } else
        h +=
          '<div class="champ"><label for="' +
          id +
          '">' +
          label +
          "</label>" +
          aide +
          '<input id="' +
          id +
          '" type="' +
          esc(c[1]) +
          '" name="' +
          nom +
          '" value="' +
          esc(val) +
          '"' +
          req +
          (c[1] === "number" ? ' min="0"' : "") +
          "></div>";
    });
    var mailFacultatif = f.champs.some(function (c) {
      return c[1] === "email" && !c[3];
    });
    h +=
      '<p class="note formulaire__rgpd">' +
      (mailFacultatif && !f.adherent
        ? "<strong>Tu peux rester anonyme :</strong> sans adresse, la MDL ne sait pas qui écrit, même si tu es connecté·e. "
        : "") +
      (cle === "newsletter"
        ? "Ton adresse sert seulement à envoyer la newsletter, jusqu'à ta désinscription. "
        : "Tes réponses sont lues par les élus de la MDL pour traiter ta demande, puis effacées du site au bout de 12 mois. ") +
      '<a href="' +
      lien("/confidentialite") +
      '">Tes données et tes droits</a></p>';
    return (
      h +
      '<div><button class="bouton" type="submit">' +
      esc(f.bouton) +
      '</button></div><div class="retour" role="status" aria-live="polite"></div></form>'
    );
  }
  function brancherFormulaires(racine) {
    racine.querySelectorAll("form[data-formulaire]").forEach(function (form) {
      var ouvertLe = Date.now();
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var retour = form.querySelector(".retour");
        var manquants = [];
        var nomDe = function (c) {
          var l = c.labels && c.labels[0];
          return l ? l.textContent.replace(/\s*\*\s*$/, "").trim() : c.name;
        };
        form.querySelectorAll("[required]").forEach(function (c) {
          var vide = c.type === "checkbox" ? !c.checked : !String(c.value).trim();
          if (vide) manquants.push(c);
          c.setAttribute("aria-invalid", vide ? "true" : "false");
        });
        var mail = form.querySelector("input[type=email]");
        if (mail && mail.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail.value)) {
          manquants.push(mail);
          mail.setAttribute("aria-invalid", "true");
        }
        if (manquants.length) {
          retour.innerHTML =
            '<p class="message message--erreur">À compléter ou à corriger : ' +
            esc(manquants.map(nomDe).join(", ")) +
            ".</p>";
          manquants[0].focus();
          return;
        }
        var donnees = {};
        new FormData(form).forEach(function (v, k) {
          donnees[k] = donnees[k] ? donnees[k] + ", " + v : v;
        });
        var piege = donnees.site_web || "";
        delete donnees.site_web;
        var bouton = form.querySelector("button[type=submit]");
        bouton.disabled = true;
        var cle = form.getAttribute("data-formulaire");
        var reserve = (reglagesFormulaire(cle) || {}).adherent,
          s = session();
        api(cle === "newsletter" ? "newsletter" : "form", {
          form: cle,
          data: donnees,
          /* La connexion n'est jointe qu'aux formulaires réservés aux adhérents : ailleurs, l'anonymat est respecté. */
          token: reserve && s ? s.token : undefined,
          page: location.pathname,
          piege: piege,
          duree: Date.now() - ouvertLe
        })
          .then(function () {
            var m = form.getAttribute("data-message");
            form.reset();
            retour.innerHTML =
              '<p class="message message--ok">' +
              (m
                ? esc(m)
                : "Merci ! " +
                  (cle === "newsletter"
                    ? "Un mail de confirmation vient de t'être envoyé."
                    : "Ta demande a bien été envoyée aux élus de la MDL.")) +
              "</p>";
          })
          .catch(function (err) {
            var suite =
              err.code === "connexion" || err.code === "session"
                ? ' <a href="' + lienConnexion() + '">Se connecter</a>'
                : " Si le problème continue, écris à mdl.llg.contact@gmail.com.";
            retour.innerHTML = '<p class="message message--erreur">' + esc(err.message) + suite + "</p>";
          })
          .then(function () {
            bouton.disabled = false;
          });
      });
    });
  }

  /* ================================================================ Pages */
  function slugTitre(t) {
    return String(t)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }
  function urlPage(p) {
    if (p.rubrique === "hors-menu") return "/" + p.slug;
    if (p.slug === p.rubrique) return "/" + p.rubrique;
    return "/" + p.rubrique + "/" + p.slug;
  }
  function pageTexte(p, fil) {
    titrePage(p.titre);
    var corps = String(p.corps || "");
    if (p.slug === "archives") {
      if (corps.indexOf("[portes-archives]") < 0) corps = "[portes-archives]\n\n" + corps;
      if (corps.indexOf("[pleine-page]") < 0) corps = "[pleine-page]\n" + corps;
    }
    var marque = (corps.match(/^\[aside:([a-z-]+)\]\s*$/m) || [])[1];
    var avecFrise = marque === "frise";
    corps = corps.replace(/^\[aside:[a-z-]+\]\s*$/m, "");
    var pleine = /\[pleine-page\]/.test(corps);
    corps = corps.replace(/^\[pleine-page\]\s*$/m, "");
    var titres = [];
    var contenu = md(corps).replace(/<h2>([\s\S]*?)<\/h2>/g, function (m, t) {
      var id = "s-" + slugTitre(t);
      titres.push([id, t.replace(/<[^>]+>/g, "")]);
      return '<h2 id="' + id + '">' + t + "</h2>";
    });
    var aside = "";
    if (avecFrise) aside += '<div class="encadre-frise"><p>Les grandes dates</p>' + WIDGETS.frise(true) + "</div>";
    else if (marque === "lettre" || marque === "newsletter") aside += apercuLettre();
    else if (titres.length > 2)
      aside +=
        '<nav class="sommaire" aria-label="Sur cette page"><p>Sur cette page</p><ol>' +
        titres
          .map(function (t) {
            return '<li><a href="#' + t[0] + '">' + t[1] + "</a></li>";
          })
          .join("") +
        "</ol></nav>";
    var voisines =
      p.rubrique === "hors-menu"
        ? []
        : pages(p.rubrique).map(function (x) {
            return [urlPage(x), x.slug === "la-mdl" ? "Qui sommes-nous" : x.titre.replace(/ \d{4}-\d{4}$/, "")];
          });
    if (p.rubrique === "aide")
      voisines = [
        ["/aide", "Questions fréquentes"],
        ["/aide/contacts", "Nous contacter"]
      ].concat(voisines);
    if (p.rubrique === "actualites")
      voisines = [
        ["/actualites", "Toutes les actualités"],
        ["/actualites/agenda", "Agenda"]
      ].concat(voisines);
    var r = filRubrique(p.rubrique);
    if (voisines.length > 1)
      aside +=
        '<nav class="voisines" aria-label="' +
        esc(r ? r[1] : "") +
        '"><p>' +
        esc(r ? r[1] : "Dans cette rubrique") +
        "</p><ul>" +
        voisines
          .map(function (v) {
            return (
              '<li><a href="' +
              lien(v[0]) +
              '"' +
              (v[0] === urlPage(p) ? ' aria-current="page"' : "") +
              ">" +
              esc(v[1]) +
              "</a></li>"
            );
          })
          .join("") +
        "</ul></nav>";
    if (pleine) aside = "";
    var photo = p.image
      ? '<figure class="photo-page"><img src="' + esc(image(p.image, 1600)) + '" alt="" loading="lazy"></figure>'
      : "";
    return (
      tete({ titre: p.titre, chapo: p.chapo, ariane: fil }) +
      '<div class="conteneur"><div class="page-grille' +
      (avecFrise ? " page-grille--large-aside" : "") +
      (aside ? "" : " page-grille--seule") +
      (pleine ? " page-grille--pleine" : "") +
      '"><div class="texte bloc-texte' +
      (avecFrise ? " histoire" : "") +
      '">' +
      photo +
      contenu +
      "</div>" +
      (aside ? '<aside class="encadre-page">' + aside + "</aside>" : "") +
      "</div></div>"
    );
  }
  /* Aperçu de la prochaine Lettre, construit automatiquement avec l'agenda et les dernières actualités */
  function pageNewsletter() {
    return pageDe("newsletter") || pageDe("lettre");
  }
  function nomNewsletter() {
    var p = pageNewsletter();
    return p && p.titre ? p.titre : "La newsletter de la MDL";
  }
  function apercuLettre() {
    var m = aujourdhui().getMonth(),
      an = aujourdhui().getFullYear();
    var prochaine =
      m >= 8 ? "début janvier " + (an + 1) : m <= 2 ? "début avril " + an : "à la rentrée de septembre " + an;
    var dates = datesAVenir().slice(0, 3);
    var actus = publie(DATA.actualites)
      .sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      })
      .slice(0, 2);
    return (
      '<div class="apercu-lettre"><div class="apercu-lettre__tete"><img src="assets/img/logo-blanc.png" alt=""><div><strong>' +
      esc(nomNewsletter()) +
      '</strong><span>Aperçu de la prochaine newsletter</span></div></div><div class="apercu-lettre__corps">' +
      (dates.length
        ? '<p class="surtitre">Au programme</p><ul>' +
          dates
            .map(function (d) {
              var dt = enDate(d.date_debut);
              return (
                '<li><a href="' +
                lien(urlDate(d)) +
                '"><span class="apercu-lettre__date">' +
                dt.getDate() +
                " " +
                MOIS_COURT[dt.getMonth()] +
                "</span>" +
                esc(d.titre) +
                "</a></li>"
              );
            })
            .join("") +
          "</ul>"
        : "") +
      (actus.length
        ? '<p class="surtitre">Ça s\'est passé</p><ul>' +
          actus
            .map(function (a) {
              return '<li><a href="' + lien("/actualites/" + a.slug) + '">' + esc(a.titre) + "</a></li>";
            })
            .join("") +
          "</ul>"
        : "") +
      '<p class="apercu-lettre__pied">Prochaine newsletter : ' +
      prochaine +
      "</p></div></div>" +
      '<ul class="pastilles"><li><strong>3</strong> newsletters par an</li><li><strong>5 min</strong> de lecture</li><li><strong>1 clic</strong> pour se désinscrire</li></ul>'
    );
  }
  function filRubrique(cle) {
    var r = MENU.filter(function (m) {
      return m.cle === cle;
    })[0];
    return r ? [r.url, r.nom] : null;
  }

  var TUILES_DEFAUT = [
    {
      titre: "Les soirées",
      texte: "Bals, Fête du lycée : les grandes soirées de l'année",
      lien: "/evenements#soirees"
    },
    { titre: "Les clubs", texte: "30 clubs créés et animés par des élèves", lien: "/clubs" },
    { titre: "Les pulls", texte: "Un pull par classe, dessiné par la classe", lien: "/evenements/pulls" },
    { titre: "Le yearbook", texte: "Plus de 200 pages de souvenirs chaque année", lien: "/evenements/yearbook" },
    {
      titre: "Théâtre et Musica",
      texte: "Les ateliers avec intervenants, financés par la MDL",
      lien: "/clubs/theatre"
    },
    { titre: "Le LLG MUN", texte: "La simulation de l'ONU organisée au lycée", lien: "/clubs/llg-mun" }
  ];
  function pageAccueil() {
    titrePage("");
    var photo = reglage("accueil_photo", "assets/photos/lycee-cour-honneur-1600.webp");
    var parDefaut = /lycee-cour-honneur-1600\.webp$/.test(photo);
    var photoMobile = reglage("accueil_photo_mobile", parDefaut ? "assets/photos/lycee-cour-honneur-800.webp" : "");
    var actus = publie(DATA.actualites)
      .sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      })
      .slice(0, 3);
    var dates = datesAVenir().slice(0, 3);
    var tuiles = DATA.tuiles && DATA.tuiles.length ? DATA.tuiles.slice().sort(parOrdre) : TUILES_DEFAUT;
    var teintes = ["", "tuile--ardoise", "tuile--nuit2"];
    return (
      '<section class="hero">' +
      '<img class="hero__photo" src="' +
      esc(image(photo, 1800)) +
      '"' +
      (photoMobile
        ? ' srcset="' +
          esc(image(photoMobile, 800)) +
          " 800w, " +
          (parDefaut ? lien("assets/photos/lycee-cour-honneur-1200.webp") + " 1200w, " : "") +
          esc(image(photo, 1800)) +
          ' 1600w" sizes="100vw"'
        : "") +
      ' alt="La cour d\'honneur du lycée Louis-le-Grand au coucher du soleil" fetchpriority="high">' +
      '<div class="hero__voile"></div><div class="conteneur">' +
      '<p class="surtitre">' +
      esc(reglage("accueil_surtitre", "Lycée Louis-le-Grand")) +
      "</p><h1>" +
      esc(reglage("accueil_titre", "Maison des Lycéens")) +
      '</h1><p class="hero__accroche">' +
      esc(reglage("accueil_accroche", "Par les élèves, pour les élèves, depuis 2013.")) +
      "</p>" +
      '<button class="hero__video" type="button" data-video><span class="hero__lecture" aria-hidden="true"></span><span class="texte-video">' +
      esc(reglage("accueil_video_texte", "La MDL en 3 minutes")) +
      "</span></button>" +
      '</div><span class="hero__defiler" aria-hidden="true"></span>' +
      (creditAccueil() ? '<span class="hero__credit">' + esc(creditAccueil()) + "</span>" : "") +
      "</section>" +
      (actus.length
        ? '<section class="section"><div class="conteneur"><div class="section__tete">' +
          titreSection("Ça s'est passé à la MDL") +
          '<a class="lien-fleche" href="' +
          lien("/actualites") +
          '">Toutes les actualités</a></div><div class="grille">' +
          actus.map(carteActu).join("") +
          "</div></div></section>"
        : "") +
      (dates.length
        ? '<section class="section section--ciel"><div class="conteneur"><div class="section__tete">' +
          titreSection("À venir") +
          '<a class="lien-fleche" href="' +
          lien("/actualites/agenda") +
          '">Tout l\'agenda</a></div><ul class="dates">' +
          dates.map(ligneDate).join("") +
          "</ul></div></section>"
        : "") +
      '<section class="section section--nuit"><div class="conteneur"><div class="section__tete">' +
      titreSection("La MDL en chiffres") +
      "</div>" +
      chiffresHtml() +
      "</div></section>" +
      '<section class="section"><div class="conteneur"><div class="section__tete">' +
      titreSection("Ce que fait la MDL") +
      '</div><div class="tuiles">' +
      tuiles
        .map(function (t, i) {
          return (
            '<a class="tuile ' +
            (t.image ? "" : teintes[i % 3]) +
            '" href="' +
            lien(t.lien) +
            '">' +
            (t.image
              ? '<div class="tuile__fond" style="background-image:url(\'' + esc(image(t.image, 1000)) + "')\"></div>"
              : "") +
            '<span class="tuile__fleche" aria-hidden="true">→</span><div class="tuile__texte"><strong>' +
            esc(t.titre) +
            "</strong><span>" +
            esc(t.texte) +
            "</span></div></a>"
          );
        })
        .join("") +
      "</div></div></section>" +
      '<section class="section section--ciel"><div class="conteneur adhesion"><div>' +
      titreSection("Adhère à la MDL pour " + reglage("adhesion_prix", "15 €")) +
      "<p style=\"margin-top:18px\">L'adhésion fait vivre toute l'association. Elle te permet de participer aux événements et aux soirées, d'acheter ton pull de classe, de rejoindre les clubs et les ateliers Musica et Théâtre, et de voter pour élire le conseil d'administration. Une difficulté financière ? Écris-nous en toute discrétion, nous trouverons une solution.</p></div>" +
      '<div><div class="boutons"><a class="bouton" href="' +
      lien("/adherer") +
      '">J\'adhère</a><a class="bouton bouton--secondaire" href="' +
      lien("/aide") +
      '">Pourquoi adhérer ?</a></div></div></div></section>'
    );
  }

  function pageActualites() {
    titrePage("Actualités");
    /* Les filtres viennent des catégories réellement utilisées dans le Google Sheet (articles en ligne).
       Les catégories habituelles gardent leur ordre ; les nouvelles s'ajoutent à la suite. */
    var ordre = [
        "Vie de la MDL",
        "Soirées",
        "Événements",
        "Clubs",
        "Théâtre",
        "Musica",
        "LLG MUN",
        "Pulls et yearbook"
      ],
      vues = [];
    publie(DATA.actualites)
      .sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      })
      .forEach(function (a) {
        categoriesDe(a).forEach(function (c) {
          if (vues.indexOf(c) < 0) vues.push(c);
        });
      });
    var cats = ["Tout"].concat(
      ordre.filter(function (c) {
        return vues.indexOf(c) >= 0;
      }),
      vues.filter(function (c) {
        return ordre.indexOf(c) < 0;
      })
    );
    return (
      tete({
        titre: "Actualités",
        chapo: "Comptes rendus, annonces, coulisses : toute la vie de la MDL et de ses clubs.",
        ariane: [["/actualites", "Actualités"]]
      }) +
      '<div class="conteneur" style="padding-bottom:64px" data-liste-actus><input class="recherche" type="search" placeholder="Rechercher un article" aria-label="Rechercher un article"><div class="filtres" role="group" aria-label="Catégories">' +
      cats
        .map(function (c, i) {
          return (
            '<button class="filtre" type="button" aria-pressed="' +
            (i === 0) +
            '" data-cat="' +
            esc(c) +
            '">' +
            esc(c) +
            "</button>"
          );
        })
        .join("") +
      '</div><div class="grille" data-resultats></div><div style="margin-top:28px;text-align:center"><button class="bouton bouton--secondaire" type="button" data-plus>Voir plus</button></div></div>'
    );
  }
  /* Une actualité peut avoir plusieurs catégories, séparées par des virgules */
  function categoriesDe(a) {
    return String(a.categorie || "")
      .split(/\s*[,;\n]\s*/)
      .map(function (c) {
        return c.trim();
      })
      .filter(String);
  }
  function brancherActualites(racine) {
    var bloc = racine.querySelector("[data-liste-actus]");
    if (!bloc) return;
    var cat = "Tout",
      q = "",
      n = 12;
    var toutes = publie(DATA.actualites).sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });
    function maj() {
      var l = toutes.filter(function (a) {
        return (
          (cat === "Tout" || categoriesDe(a).indexOf(cat) >= 0) &&
          (!q || (a.titre + " " + a.chapo + " " + a.corps).toLowerCase().indexOf(q) >= 0)
        );
      });
      bloc.querySelector("[data-resultats]").innerHTML =
        l.slice(0, n).map(carteActu).join("") || '<p class="note">Aucun article.</p>';
      bloc.querySelector("[data-plus]").style.display = l.length > n ? "" : "none";
    }
    bloc.querySelectorAll("[data-cat]").forEach(function (b) {
      b.addEventListener("click", function () {
        cat = b.getAttribute("data-cat");
        n = 12;
        bloc.querySelectorAll("[data-cat]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
        maj();
      });
    });
    bloc.querySelector(".recherche").addEventListener("input", function (e) {
      q = e.target.value.toLowerCase().trim();
      maj();
    });
    bloc.querySelector("[data-plus]").addEventListener("click", function () {
      n += 12;
      maj();
    });
    maj();
  }
  function pageArticle(slug) {
    var a = publie(DATA.actualites).filter(function (x) {
      return x.slug === slug;
    })[0];
    if (!a) return null;
    titrePage(a.titre);
    var liens = String(a.lie_a || "")
      .split(",")
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean)
      .map(function (l) {
        var t = l.split(":"),
          o = t[0] === "club" ? clubDe(t[1]) : evenementDe(t[1]);
        return o
          ? carte({
              url: (t[0] === "club" ? "/clubs/" : "/evenements/") + o.slug,
              titre: o.nom,
              texte: o.accroche,
              image: o.image,
              teinte: teinteDe(o.nom)
            })
          : "";
      })
      .join("");
    var memes = publie(DATA.actualites)
      .filter(function (x) {
        return (
          x.slug !== a.slug &&
          categoriesDe(x).some(function (c) {
            return categoriesDe(a).indexOf(c) >= 0;
          })
        );
      })
      .slice(0, 3);
    var mots = String(a.corps).split(/\s+/).length / 200;
    var partage = encodeURIComponent(location.href);
    var visuelArticle = etatLien(a.affiche) === "lien" ? a.affiche : etatLien(a.image) === "lien" ? a.image : "";
    return (
      tete({
        titre: a.titre,
        chapo: a.chapo,
        surtitre: categoriesDe(a).join(" · "),
        ariane: [
          ["/actualites", "Actualités"],
          ["", a.titre]
        ],
        apres:
          '<p class="leger" style="margin-top:14px">' +
          dateLongue(a.date) +
          (a.auteur ? " · " + esc(a.auteur) : "") +
          " · " +
          Math.max(1, Math.round(mots)) +
          " min de lecture</p>"
      }) +
      '<div class="conteneur" style="padding-bottom:48px"><div class="page-grille page-grille--large-aside' +
      (visuelArticle ? "" : " page-grille--seule") +
      '"><div>' +
      '<div class="texte">' +
      md(a.corps) +
      '</div><div class="boutons" style="margin-top:24px"><button class="bouton bouton--petit bouton--secondaire" type="button" data-copier>Copier le lien</button><a class="bouton bouton--petit bouton--secondaire" href="https://wa.me/?text=' +
      partage +
      '" target="_blank" rel="noopener">Partager sur WhatsApp</a></div>' +
      (liens ? '<h2 style="margin-top:48px">Lié à</h2><div class="grille">' + liens + "</div>" : "") +
      "</div>" +
      (visuelArticle
        ? '<aside class="encadre-page encadre-page--image"><figure class="affiche"><a href="' +
          esc(image(visuelArticle, 1600)) +
          '" target="_blank" rel="noopener"><img src="' +
          esc(image(visuelArticle, 900)) +
          '" alt="' +
          (a.affiche ? "Affiche : " : "") +
          esc(a.titre) +
          '"></a>' +
          (a.affiche ? "<figcaption>L'affiche</figcaption>" : "") +
          "</figure></aside>"
        : "") +
      "</div></div>" +
      (memes.length
        ? '<section class="section section--ciel"><div class="conteneur"><h2>À lire aussi</h2><div class="grille">' +
          memes.map(carteActu).join("") +
          "</div></div></section>"
        : "")
    );
  }

  function pageAgenda() {
    titrePage("Agenda");
    var types = [];
    publie(DATA.agenda).forEach(function (a) {
      if (a.type && types.indexOf(a.type) < 0) types.push(a.type);
    });
    return (
      tete({
        titre: "Agenda",
        chapo: "Toutes les dates de la MDL, des clubs et des événements du lycée auxquels nous participons.",
        ariane: [
          ["/actualites", "Actualités"],
          ["", "Agenda"]
        ]
      }) +
      '<div class="conteneur" style="padding-bottom:64px" data-agenda><div class="vue-boutons"><button class="filtre" type="button" aria-pressed="true" data-vue="liste">Liste</button><button class="filtre" type="button" aria-pressed="false" data-vue="calendrier">Calendrier</button></div>' +
      '<div class="filtres" role="group" aria-label="Types"><button class="filtre" type="button" aria-pressed="true" data-type="">Tout</button>' +
      types
        .map(function (t) {
          return (
            '<button class="filtre" type="button" aria-pressed="false" data-type="' +
            esc(t) +
            '">' +
            esc(t) +
            "</button>"
          );
        })
        .join("") +
      '</div><div data-vue-contenu></div><p class="note" style="margin-top:28px">L\'emploi du temps hebdomadaire des clubs a sa propre page : <a href="' +
      lien("/clubs/emploi-du-temps") +
      '">emploi du temps des clubs</a>.</p>' +
      (document.querySelector('meta[name="mdl-copie"]')
        ? '<p class="note"><a href="webcal://' +
          esc(location.host) +
          "/agenda.ics\">S'abonner à l'agenda</a> : toutes les dates arrivent et se mettent à jour dans le calendrier du téléphone.</p>"
        : "") +
      "</div>"
    );
  }
  function brancherAgenda(racine) {
    var bloc = racine.querySelector("[data-agenda]");
    if (!bloc) return;
    var vue = "liste",
      type = "",
      mois = aujourdhui();
    mois.setDate(1);
    function maj() {
      var c = bloc.querySelector("[data-vue-contenu]");
      if (vue === "liste") {
        var d = datesAVenir(function (a) {
          return !type || a.type === type;
        });
        if (!d.length) {
          c.innerHTML = '<p class="note">Aucune date annoncée pour le moment.</p>';
          return;
        }
        var h = "",
          courant = "";
        d.forEach(function (x) {
          var dt = enDate(x.date_debut),
            m = MOIS[dt.getMonth()] + " " + dt.getFullYear();
          if (m !== courant) {
            h += (courant ? "</ul>" : "") + '<h2 class="mois">' + m + '</h2><ul class="dates">';
            courant = m;
          }
          h += ligneDate(x);
        });
        c.innerHTML = h + "</ul>";
      } else {
        var debut = new Date(mois),
          jour1 = (debut.getDay() + 6) % 7;
        var nb = new Date(debut.getFullYear(), debut.getMonth() + 1, 0).getDate();
        var h2 =
          '<div class="calendrier-nav"><button class="filtre" type="button" data-mois="-1" aria-label="Mois précédent">←</button><strong>' +
          MOIS[debut.getMonth()] +
          " " +
          debut.getFullYear() +
          '</strong><button class="filtre" type="button" data-mois="1" aria-label="Mois suivant">→</button></div><div class="calendrier">' +
          ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."]
            .map(function (j) {
              return '<div class="jour-nom">' + j + "</div>";
            })
            .join("");
        for (var i = 0; i < jour1; i++) h2 += '<div class="hors"></div>';
        for (var j = 1; j <= nb; j++) {
          var iso =
            debut.getFullYear() +
            "-" +
            String(debut.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(j).padStart(2, "0");
          var evs = publie(DATA.agenda).filter(function (a) {
            return (!type || a.type === type) && a.date_debut <= iso && (a.date_fin || a.date_debut) >= iso;
          });
          h2 +=
            '<div><span class="num">' +
            j +
            "</span>" +
            evs
              .map(function (a) {
                return '<a href="' + lien(urlDate(a)) + '">' + esc(a.titre) + "</a>";
              })
              .join("") +
            "</div>";
        }
        c.innerHTML = h2 + "</div>";
        c.querySelectorAll("[data-mois]").forEach(function (b) {
          b.addEventListener("click", function () {
            mois.setMonth(mois.getMonth() + Number(b.getAttribute("data-mois")));
            maj();
          });
        });
      }
    }
    bloc.querySelectorAll("[data-vue]").forEach(function (b) {
      b.addEventListener("click", function () {
        vue = b.getAttribute("data-vue");
        bloc.querySelectorAll("[data-vue]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
        maj();
      });
    });
    bloc.querySelectorAll("[data-type]").forEach(function (b) {
      b.addEventListener("click", function () {
        type = b.getAttribute("data-type");
        bloc.querySelectorAll("[data-type]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
        maj();
      });
    });
    maj();
  }

  function pageEvenements() {
    titrePage("Événements et services");
    var familles = FAMILLES.filter(function (f) {
      return evenementsDe(f[0]).length;
    });
    return (
      tete({
        titre: "Événements et services",
        chapo:
          "Des soirées aux pulls de classe, du yearbook aux tournois contre Henri-IV : voici tout ce que la MDL organise pour les élèves de Louis-le-Grand, chaque année.",
        ariane: [["/evenements", "Événements et services"]],
        apres:
          '<nav class="raccourcis-familles" aria-label="Aller à">' +
          familles
            .map(function (f) {
              return '<a href="' + lien("/evenements#" + f[0]) + '">' + esc(f[1]) + "</a>";
            })
            .join("") +
          "</nav>"
      }) +
      FAMILLES.map(function (f, i) {
        var evs = evenementsDe(f[0]);
        if (!evs.length) return "";
        return (
          '<section class="section section--famille ' +
          (i % 2 ? "" : "section--ciel") +
          '" id="' +
          f[0] +
          '" style="padding:44px 0"><div class="conteneur"><div class="section__tete"><div><h2>' +
          esc(f[1]) +
          '</h2><p style="margin:6px 0 0">' +
          esc(f[2]) +
          '</p></div></div><div class="grille">' +
          evs
            .map(function (e) {
              return carte({
                url: "/evenements/" + e.slug,
                titre: e.nom,
                texte: e.accroche,
                image: e.image,
                teinte: teinteDe(e.nom),
                meta: e.quand
              });
            })
            .join("") +
          "</div></div></section>"
        );
      }).join("")
    );
  }
  function pageEvenement(slug) {
    var e = evenementDe(slug);
    if (!e || (!oui(e.publie) && slug !== "bal-de-printemps")) return null;
    titrePage(e.nom);
    var famille = FAMILLES.filter(function (f) {
      return f[0] === e.famille;
    })[0] || ["", ""];
    if (slug === "plan")
      return (
        tete({
          titre: "Le plan du lycée",
          chapo: "Choisis un niveau, cherche un lieu : sa fiche s'ouvre à côté du plan.",
          ariane: [
            ["/evenements", "Événements et services"],
            ["/evenements#salles", "Salles"],
            ["", "Plan du lycée"]
          ]
        }) + '<div class="conteneur" style="padding-bottom:64px"><div data-plan></div></div>'
      );
    var eds = (DATA.editions || [])
      .filter(function (x) {
        return x.evenement === slug;
      })
      .sort(function (a, b) {
        return String(b.annee).localeCompare(String(a.annee));
      });
    var infos = [
      ["Quand", e.quand],
      ["Où", e.ou],
      ["Prix", e.prix],
      ["Public", e.public]
    ].filter(function (x) {
      return x[1];
    });
    /* À droite : seulement l'affiche de l'année scolaire en cours (les autres sont dans le tableau des éditions) */
    var avecAffiche = eds.filter(function (x) {
      return x.affiche && etatLien(x.affiche) === "lien" && anneeScolaireEdition(x) === reglage("annee_scolaire");
    })[0];
    var billet = boutonBilletterie(e);
    var aside =
      '<aside class="aside-pile">' +
      (infos.length || billet
        ? '<div class="infos"><h2>Infos pratiques</h2><dl>' +
          infos
            .map(function (x) {
              return "<div><dt>" + x[0] + "</dt><dd>" + esc(x[1]) + "</dd></div>";
            })
            .join("") +
          "</dl>" +
          billet +
          "</div>"
        : "") +
      (e.contact
        ? '<div class="infos" style="background:var(--ciel-2)"><h2>Contact</h2><p style="margin:0"><a href="mailto:' +
          esc(e.contact) +
          '">' +
          esc(e.contact) +
          "</a></p></div>"
        : "") +
      (avecAffiche
        ? '<figure class="affiche"><a href="' +
          esc(image(avecAffiche.affiche, 1600)) +
          '" target="_blank" rel="noopener"><img src="' +
          esc(image(avecAffiche.affiche, 800)) +
          '" alt="Affiche ' +
          esc(e.nom + " " + avecAffiche.annee) +
          '" loading="lazy"></a><figcaption>L\'affiche ' +
          esc(avecAffiche.annee) +
          "</figcaption></figure>"
        : "") +
      "</aside>";
    var aDesAffiches = eds.some(function (x) {
      return x.affiche;
    });
    var editions = eds.length
      ? '<h2 id="editions">Les éditions</h2>' +
        '<div class="tableau-defile"><table class="tableau-editions"><thead><tr>' +
        (aDesAffiches ? "<th>Affiche</th>" : "") +
        "<th>Année</th><th>Date et lieu</th><th>En bref</th><th>Photos</th></tr></thead><tbody>" +
        eds
          .map(function (x) {
            var aff = !aDesAffiches
              ? ""
              : "<td>" +
                (etatLien(x.affiche) === "lien"
                  ? '<a class="vignette-affiche" href="' +
                    esc(image(x.affiche, 1600)) +
                    '" target="_blank" rel="noopener" aria-label="Affiche ' +
                    esc(x.annee) +
                    '"><img src="' +
                    esc(image(x.affiche, 200)) +
                    '" alt="" loading="lazy"></a>'
                  : '<span class="etat-lien">' +
                    esc(x.affiche ? (etatLien(x.affiche) === "bientot" ? "Bientôt" : "Non disponible") : "") +
                    "</span>") +
                "</td>";
            return (
              "<tr>" +
              aff +
              "<td><strong>" +
              esc(x.annee) +
              "</strong></td><td>" +
              esc([x.date, x.lieu].filter(Boolean).join(", ")) +
              "</td><td>" +
              esc(x.resume) +
              "</td><td>" +
              cellulePhotos(x, slug) +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table></div>"
      : "";
    var faqs = (DATA.faq || [])
      .filter(function (q) {
        return q.page && (q.page === slug || q.page === e.famille);
      })
      .sort(parOrdre);
    var faq = faqs.length
      ? '<h2 id="questions">Questions fréquentes</h2><div class="faq faq--compacte">' +
        faqs.map(faqItem).join("") +
        "</div>"
      : "";
    var corps =
      '<div class="conteneur" style="padding-top:40px;padding-bottom:56px"><div class="colonnes"><div class="texte">' +
      md(e.description) +
      editions +
      faq +
      formulaireEvenement(slug, e.description) +
      "</div>" +
      aside +
      "</div></div>";
    return (
      tete({
        titre: e.nom,
        chapo: e.accroche,
        surtitre: famille[1],
        ariane: [
          ["/evenements", "Événements et services"],
          ["/evenements#" + e.famille, famille[1]],
          ["", e.nom]
        ],
        ciel: true
      }) +
      corps +
      blocActus("evenement:" + slug, "Actualités liées")
    );
  }
  /* Année scolaire d'une édition : « 2026-2027 » écrit tel quel, ou déduite de l'année et du mois de la date
     (septembre à décembre 2026 → 2026-2027 ; janvier à août 2027 → 2026-2027) */
  function anneeScolaireEdition(ed) {
    var a = String(ed.annee || "").trim();
    if (/^\d{4}\s*-\s*\d{4}$/.test(a)) return a.replace(/\s/g, "");
    var n = parseInt(a, 10);
    if (!n) return "";
    var mois = [
        "janvier",
        "fevrier",
        "mars",
        "avril",
        "mai",
        "juin",
        "juillet",
        "aout",
        "septembre",
        "octobre",
        "novembre",
        "decembre"
      ],
      d = sansAccent(ed.date),
      m = -1;
    mois.forEach(function (x, i) {
      if (d.indexOf(x) >= 0) m = i;
    });
    return m >= 8 ? n + "-" + (n + 1) : n - 1 + "-" + n;
  }
  /* Un formulaire du Google Sheet dont le code est l'adresse de l'événement s'affiche sur sa page (ex. LLG Got Talent) */
  function formulaireEvenement(slug, description) {
    var cle = slug === "llg-got-talent" ? "got-talent" : slug;
    if (!reglagesFormulaire(cle)) return "";
    if (String(description || "").indexOf("[form:" + cle + "]") >= 0) return "";
    return '<h2 id="inscription">Inscription</h2>' + formulaire(cle);
  }
  /* Photos d'une édition : lien, « Bientôt », « Non disponible », ou réservées aux adhérents connectés */
  function cellulePhotos(x, slug) {
    var v = x.photos_drive;
    if (!v) return "";
    if (oui(x.reserve_adherents) || v === "reserve")
      return lienReserve("edition|" + slug + "|" + x.annee, "Voir les photos");
    var e = etatLien(v);
    if (e === "lien") return '<a href="' + esc(lien(v)) + '" target="_blank" rel="noopener">Voir</a>';
    return '<span class="etat-lien">' + (e === "bientot" ? "Bientôt" : "Non disponible") + "</span>";
  }
  /* Contenus réservés : visibles sur les pages normales quand on est connecté */
  function lienReserve(cle, texte) {
    var s = session();
    if (!s) return '<a class="reserve" href="' + lienConnexion() + '">🔒 Adhérents : se connecter</a>';
    return '<span class="reserve" data-reserve="' + esc(cle) + '" data-texte="' + esc(texte) + '">Chargement…</span>';
  }
  var ACCES = null;
  function brancherReserve(racine) {
    var els = racine.querySelectorAll("[data-reserve]");
    if (!els.length) return;
    var s = session();
    var charge = ACCES
      ? Promise.resolve(ACCES)
      : api("acces", { token: s.token }).then(function (d) {
          ACCES = d;
          return d;
        });
    charge
      .then(function (d) {
        els.forEach(function (el) {
          var l = (d.liens || {})[el.getAttribute("data-reserve")];
          if (l && etatLien(l) === "lien")
            el.innerHTML =
              '<a href="' +
              esc(lien(l)) +
              '" target="_blank" rel="noopener">' +
              esc(el.getAttribute("data-texte")) +
              "</a>";
          else
            el.innerHTML =
              '<span class="etat-lien">' + (l && etatLien(l) === "bientot" ? "Bientôt" : "Non disponible") + "</span>";
        });
      })
      .catch(function () {
        els.forEach(function (el) {
          el.innerHTML = '<a href="' + lienConnexion() + '">🔒 Adhérents : se connecter</a>';
        });
      });
  }

  /* ---------------------------------------------------------------- Plan interactif */
  var NIVEAUX = [
    ["", "Tous les niveaux"],
    ["moliere", "Niveau cour (Molière)"],
    ["vh", "Niveau cour (Victor-Hugo)"],
    ["etages", "1er et 2e étages"],
    ["vh2", "2e étage (Victor-Hugo)"],
    ["cours", "Cours"]
  ];
  function planInteractif(noeud) {
    var connecte = !!session();
    var lieux = (DATA.lieux || []).filter(function (l) {
      return oui(l.public) || connecte;
    });
    var params = new URLSearchParams(location.search);
    noeud.innerHTML =
      '<div class="plan-outil"><div><div class="plan-niveaux" role="group" aria-label="Niveaux">' +
      NIVEAUX.map(function (n, i) {
        return (
          '<button class="filtre" type="button" data-niveau="' +
          n[0] +
          '" aria-pressed="' +
          (i === 0) +
          '">' +
          esc(n[1]) +
          "</button>"
        );
      }).join("") +
      "</div>" +
      '<input class="recherche" type="search" list="liste-lieux" placeholder="Je cherche… (Foyer, MDL, Amphithéâtre)" aria-label="Chercher un lieu"><datalist id="liste-lieux">' +
      lieux
        .map(function (l) {
          return '<option value="' + esc(l.nom) + '">';
        })
        .join("") +
      "</datalist>" +
      '<div class="plan-cadre"><div class="plan-interieur"><img src="assets/img/plan-llg.svg" alt="Plan du lycée Louis-le-Grand" width="1440" height="810"><svg class="plan-zones" viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid meet">' +
      lieux
        .map(function (l) {
          return (
            '<rect class="zone" tabindex="0" role="button" aria-label="' +
            esc(l.nom) +
            '" data-lieu="' +
            esc(l.id) +
            '" x="' +
            Number(l.x) +
            '" y="' +
            Number(l.y) +
            '" width="' +
            Number(l.w) +
            '" height="' +
            Number(l.h) +
            '" rx="4"></rect>'
          );
        })
        .join("") +
      '</svg></div></div><p class="note">' +
      (window.innerWidth < 760 ? "Fais glisser le plan pour le parcourir. " : "") +
      (connecte
        ? "Version complète (adhérents connectés)."
        : "Version publique : seuls les lieux de la vie lycéenne sont indiqués.") +
      '</p></div><aside class="plan-fiche" aria-live="polite"><h2>Choisis un lieu</h2><p>Touche une zone du plan ou cherche un lieu.</p><ul class="plan-liste">' +
      lieux
        .map(function (l) {
          return '<li><button type="button" data-aller="' + esc(l.id) + '">' + esc(l.nom) + "</button></li>";
        })
        .join("") +
      "</ul></aside></div>";
    var fiche = noeud.querySelector(".plan-fiche");
    function choisir(id) {
      var l = lieux.filter(function (x) {
        return x.id === id;
      })[0];
      if (!l) return;
      noeud.querySelectorAll(".zone").forEach(function (z) {
        z.classList.toggle("choisie", z.getAttribute("data-lieu") === id);
      });
      var nom = NIVEAUX.filter(function (n) {
        return n[0] === l.niveau;
      })[0];
      fiche.innerHTML =
        '<p class="surtitre">' +
        esc(nom ? nom[1] : "") +
        "</p><h2>" +
        esc(l.nom) +
        "</h2>" +
        (l.description ? "<p>" + esc(l.description) + "</p>" : "") +
        (l.acces ? "<p><strong>Accès :</strong> " + esc(l.acces) + "</p>" : "") +
        (l.lien ? '<p><a class="bouton bouton--petit" href="' + lien(l.lien) + '">Voir la page</a></p>' : "") +
        '<p class="note">Lien direct : ' +
        esc(location.origin + lien("/evenements/plan?lieu=" + l.id)) +
        '</p><p><button class="filtre" type="button" data-tout>Tous les lieux</button></p>';
      fiche.querySelector("[data-tout]").addEventListener("click", function () {
        planInteractif(noeud);
      });
      if (window.innerWidth < 960 && arguments[1]) fiche.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    function filtrer(n) {
      noeud.querySelectorAll("[data-niveau]").forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-niveau") === n);
      });
      noeud.querySelectorAll(".zone").forEach(function (z) {
        var l = lieux.filter(function (x) {
          return x.id === z.getAttribute("data-lieu");
        })[0];
        z.classList.toggle("estompee", !!n && l.niveau !== n);
      });
    }
    noeud.querySelectorAll("[data-niveau]").forEach(function (b) {
      b.addEventListener("click", function () {
        filtrer(b.getAttribute("data-niveau"));
      });
    });
    noeud.querySelectorAll(".zone").forEach(function (z) {
      z.addEventListener("click", function () {
        choisir(z.getAttribute("data-lieu"), true);
      });
      z.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choisir(z.getAttribute("data-lieu"));
        }
      });
    });
    noeud.querySelectorAll("[data-aller]").forEach(function (b) {
      b.addEventListener("click", function () {
        choisir(b.getAttribute("data-aller"), true);
      });
    });
    noeud.querySelector(".recherche").addEventListener("change", function (e) {
      var v = e.target.value.toLowerCase();
      var l = lieux.filter(function (x) {
        return x.nom.toLowerCase() === v || x.nom.toLowerCase().indexOf(v) >= 0;
      })[0];
      if (l) {
        filtrer(l.niveau === "cours" ? "" : l.niveau);
        choisir(l.id);
      }
    });
    if (params.get("lieu")) {
      var l0 = lieux.filter(function (x) {
        return x.id === params.get("lieu");
      })[0];
      if (l0) {
        filtrer(l0.niveau === "cours" ? "" : l0.niveau);
        choisir(l0.id);
      }
    }
  }

  /* ---------------------------------------------------------------- Clubs */
  function etiquettesClub(c) {
    return (
      '<span class="etiquette">' +
      esc(c.famille) +
      "</span>" +
      (oui(c.nouveau) ? '<span class="etiquette etiquette--rose">Nouveau</span>' : "") +
      (c.statut === "sommeil" ? '<span class="etiquette etiquette--rose">En sommeil</span>' : "")
    );
  }
  function pageClubs() {
    titrePage("Clubs");
    var tous = publie(DATA.clubs);
    var poles = tous
      .filter(function (c) {
        return c.type === "pole";
      })
      .sort(function (a, b) {
        return a.nom.localeCompare(b.nom, "fr");
      });
    return (
      tete({
        titre: "Les clubs",
        chapo:
          "Créés et animés par des élèves, financés par la MDL : il y a forcément un club pour toi. Et s'il n'existe pas, tu peux le créer en cinq minutes.",
        ariane: [["/clubs", "Clubs"]]
      }) +
      '<div class="conteneur"><h2 class="visuellement-cache">Les pôles</h2><div class="grille grille--4">' +
      poles
        .map(function (c) {
          return (
            '<a class="pole" href="' +
            lien("/clubs/" + c.slug) +
            '"><div class="pole__visuel">' +
            visuel(c.nom, c.image, "ardoise") +
            '</div><div class="pole__corps"><strong>' +
            esc(c.nom) +
            "</strong><span>" +
            esc(c.accroche) +
            "</span></div></a>"
          );
        })
        .join("") +
      '</div></div><section class="section" data-liste-clubs><div class="conteneur"><div class="section__tete">' +
      titreSection("Les clubs " + reglage("annee_scolaire")) +
      '<a class="lien-fleche" href="' +
      lien("/clubs/emploi-du-temps") +
      '">Emploi du temps</a></div>' +
      '<input class="recherche" type="search" placeholder="Rechercher un club" aria-label="Rechercher un club"><div class="filtres" role="group" aria-label="Familles"><button class="filtre" type="button" aria-pressed="true" data-famille="">Tous</button>' +
      FAMILLES_CLUBS.map(function (f) {
        return (
          '<button class="filtre" type="button" aria-pressed="false" data-famille="' +
          esc(f) +
          '">' +
          esc(f) +
          "</button>"
        );
      }).join("") +
      '</div><div class="grille" data-resultats></div></div></section>' +
      '<section class="section section--ciel"><div class="conteneur adhesion"><div><h2>Clubs en sommeil</h2><p>Ces clubs n\'ont pas de responsable cette année. Reprends-en un : le nom, l\'histoire et parfois le matériel t\'attendent.</p></div><div class="boutons"><a class="bouton" href="' +
      lien("/clubs/en-sommeil") +
      '">Voir les clubs en sommeil</a><a class="bouton bouton--secondaire" href="' +
      lien("/sengager/creer-un-club") +
      '">Créer un club</a></div></div></section>'
    );
  }
  function brancherClubs(racine) {
    var bloc = racine.querySelector("[data-liste-clubs]");
    if (!bloc) return;
    var fam = "",
      q = "";
    var clubs = publie(DATA.clubs)
      .filter(function (c) {
        return c.type !== "pole" && c.statut === "actif";
      })
      .sort(function (a, b) {
        return a.nom.localeCompare(b.nom, "fr");
      });
    function maj() {
      var l = clubs.filter(function (c) {
        return (
          (!fam || c.famille === fam) &&
          (!q || (c.nom + " " + c.accroche + " " + c.description).toLowerCase().indexOf(q) >= 0)
        );
      });
      bloc.querySelector("[data-resultats]").innerHTML =
        l
          .map(function (c) {
            return carte({
              url: "/clubs/" + c.slug,
              titre: c.nom,
              texte: c.accroche,
              image: c.image || c.affiche,
              teinte: teinteDe(c.nom),
              etiquettes: etiquettesClub(c),
              meta: [c.jour, c.heure].filter(Boolean).join(", ")
            });
          })
          .join("") || '<p class="note">Aucun club ne correspond.</p>';
    }
    bloc.querySelectorAll("[data-famille]").forEach(function (b) {
      b.addEventListener("click", function () {
        fam = b.getAttribute("data-famille");
        bloc.querySelectorAll("[data-famille]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
        maj();
      });
    });
    bloc.querySelector(".recherche").addEventListener("input", function (e) {
      q = e.target.value.toLowerCase().trim();
      maj();
    });
    maj();
  }
  function pageSommeil() {
    titrePage("Clubs en sommeil");
    var l = publie(DATA.clubs)
      .filter(function (c) {
        return c.statut === "sommeil";
      })
      .sort(function (a, b) {
        return a.nom.localeCompare(b.nom, "fr");
      });
    return (
      tete({
        titre: "Clubs en sommeil",
        chapo:
          "Ces clubs ont existé et n'ont pas de responsable cette année. Les reprendre est très simple : il suffit de remplir une fiche de club. Le nom, l'histoire, le groupe WhatsApp et parfois le matériel t'attendent déjà.",
        ariane: [
          ["/clubs", "Clubs"],
          ["", "Clubs en sommeil"]
        ]
      }) +
      '<div class="conteneur" style="padding-bottom:64px"><div class="grille">' +
      l
        .map(function (c) {
          return (
            '<div class="carte"><div class="carte__corps"><div class="etiquettes"><span class="etiquette">' +
            esc(c.famille) +
            '</span></div><h3 class="carte__titre">' +
            esc(c.nom) +
            '</h3><p class="carte__texte">' +
            esc(c.accroche) +
            '</p><p class="carte__meta">Dernière année : ' +
            esc(c.derniere_annee) +
            '</p><div class="boutons"><a class="bouton bouton--petit" href="' +
            lien("/sengager/reprendre-un-club?club=" + c.slug) +
            '">Reprendre ce club</a><a class="bouton bouton--petit bouton--secondaire" href="' +
            lien("/clubs/" + c.slug) +
            '">Sa page</a></div></div></div>'
          );
        })
        .join("") +
      '</div><p style="margin-top:28px">Clubs plus anciens : algorithmique, origami, écologie, café littéraire, club féministe, culture arabe, culture chinoise, séries et philosophie, pétanque, Internet, piano, BD, vidéo.</p></div>'
    );
  }
  function pageEmploiDuTemps() {
    titrePage("Emploi du temps des clubs");
    var jours = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
    var clubs = publie(DATA.clubs).filter(function (c) {
      return c.statut === "actif" && c.jour;
    });
    var sans = publie(DATA.clubs).filter(function (c) {
      return c.statut === "actif" && !c.jour;
    });
    return (
      tete({
        titre: "Emploi du temps des clubs",
        chapo:
          "Tous les créneaux de l'année, fixés avec les responsables de clubs à la rentrée pour éviter les conflits.",
        ariane: [
          ["/clubs", "Clubs"],
          ["", "Emploi du temps"]
        ]
      }) +
      '<div class="conteneur" style="padding-bottom:64px"><div class="edt">' +
      jours
        .map(function (j) {
          return (
            '<div class="edt__jour"><h3>' +
            j +
            "</h3>" +
            clubs
              .filter(function (c) {
                return c.jour.toLowerCase().indexOf(j) >= 0;
              })
              .sort(function (a, b) {
                return String(a.heure).localeCompare(String(b.heure));
              })
              .map(function (c) {
                return (
                  '<a href="' +
                  lien("/clubs/" + c.slug) +
                  '"><strong>' +
                  esc(c.nom) +
                  "</strong>" +
                  esc(c.heure) +
                  (c.lieu ? "<br>" + esc(c.lieu) : "") +
                  "</a>"
                );
              })
              .join("") +
            "</div>"
          );
        })
        .join("") +
      "</div>" +
      (sans.length
        ? '<p class="note" style="margin-top:24px">Créneaux à confirmer : ' +
          sans
            .map(function (c) {
              return '<a href="' + lien("/clubs/" + c.slug) + '">' + esc(c.nom) + "</a>";
            })
            .join(" · ") +
          "</p>"
        : "") +
      '<p><button class="bouton bouton--secondaire" type="button" data-imprimer>Imprimer ou enregistrer en PDF</button></p></div>'
    );
  }
  function pageClub(slug, sous) {
    var c = clubDe(slug);
    if (!c) return null;
    titrePage(c.nom);
    var sections = (DATA.sections || [])
      .filter(function (s) {
        return s.club === slug;
      })
      .map(function (s) {
        return s.slug ? s : Object.assign({}, s, { slug: slugTitre(s.titre) }); // ajoutée sans adresse
      })
      .sort(parOrdre);
    var pubs = (DATA.publications || []).filter(function (p) {
      return p.club === slug;
    });
    var s = session();
    var estPole = c.type === "pole";
    var fil = [
      ["/clubs", "Clubs"],
      ["", c.nom]
    ];
    var nav = "";
    var contenu;
    if (estPole && sections.length) {
      nav =
        '<div class="filtres" role="navigation" aria-label="' +
        esc(c.nom) +
        '" style="margin-top:24px"><a class="filtre" href="' +
        lien("/clubs/" + slug) +
        '"' +
        (sous ? "" : ' aria-current="page"') +
        ' style="text-decoration:none">Présentation</a>' +
        sections
          .map(function (x) {
            return (
              '<a class="filtre" href="' +
              lien("/clubs/" + slug + "/" + x.slug) +
              '"' +
              (sous === x.slug ? ' aria-current="page"' : "") +
              ' style="text-decoration:none">' +
              esc(x.titre) +
              "</a>"
            );
          })
          .join("") +
        "</div>";
      if (sous) {
        var sec = sections.filter(function (x) {
          return x.slug === sous;
        })[0];
        if (!sec) return null;
        fil = [
          ["/clubs", "Clubs"],
          ["/clubs/" + slug, c.nom],
          ["", sec.titre]
        ];
        contenu = "<h2>" + esc(sec.titre) + "</h2>" + md(sec.corps);
      } else {
        contenu =
          md(c.description) +
          '<div class="grille grille--2" style="margin-top:28px">' +
          sections
            .map(function (x) {
              return carte({
                url: "/clubs/" + slug + "/" + x.slug,
                titre: x.titre,
                sansImage: true,
                texte: extrait(x.corps)
              });
            })
            .join("") +
          "</div>";
      }
    } else {
      contenu =
        md(c.description) +
        sections
          .map(function (x) {
            return "<h2>" + esc(x.titre) + "</h2>" + md(x.corps);
          })
          .join("");
    }
    if (pubs.length)
      contenu +=
        "<h2>" +
        (slug === "podcasts" ? "Les séries" : "Tous les numéros") +
        '</h2><div class="tableau-defile"><table><thead><tr><th>N°</th><th>Date</th><th>Thème</th></tr></thead><tbody>' +
        pubs
          .map(function (p) {
            return (
              "<tr><td><strong>" +
              esc(p.numero) +
              "</strong></td><td>" +
              esc(p.date) +
              "</td><td>" +
              (p.lien
                ? '<a href="' + esc(lien(p.lien)) + '" target="_blank" rel="noopener">' + esc(p.titre) + "</a>"
                : esc(p.titre)) +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table></div>";
    if (c.photos_drive)
      contenu +=
        '<p><a class="bouton bouton--secondaire" href="' +
        esc(lien(c.photos_drive)) +
        '" target="_blank" rel="noopener">Toutes les photos et archives (Drive)</a></p>';
    var infos = [
      ["Quand", [c.jour, c.heure].filter(Boolean).join(", ")],
      ["Où", c.lieu],
      ["Public", c.public],
      ["Intervenant", c.intervenant],
      ["Responsables", c.responsables]
    ].filter(function (x) {
      return x[1];
    });
    var aside =
      '<aside class="aside-pile"><div class="infos"><h2>En bref</h2><dl>' +
      infos
        .map(function (x) {
          return (
            "<div><dt>" +
            x[0] +
            "</dt><dd>" +
            esc(x[1]) +
            (x[0] === "Où" && c.lieu_plan
              ? ' · <a href="' + lien("/evenements/plan?lieu=" + c.lieu_plan) + '">plan</a>'
              : "") +
            "</dd></div>"
          );
        })
        .join("") +
      "</dl>" +
      (c.statut === "sommeil"
        ? '<a class="bouton" href="' + lien("/sengager/reprendre-un-club?club=" + slug) + '">Reprendre ce club</a>'
        : s
          ? '<a class="bouton" href="' + lien("/mon-espace#clubs") + '">Rejoindre le groupe</a>'
          : '<a class="bouton" href="' +
            lien("/mon-espace") +
            '">Rejoindre le groupe</a><p class="note" style="margin:8px 0 0">Réservé aux adhérents connectés.</p>') +
      "</div>" +
      (c.instagram
        ? '<div class="infos" style="background:var(--ciel-2)"><h2>Liens</h2><p style="margin:0"><a href="https://www.instagram.com/' +
          esc(encodeURIComponent(String(c.instagram).replace(/^@/, ""))) +
          '" target="_blank" rel="noopener">Instagram @' +
          esc(String(c.instagram).replace(/^@/, "")) +
          "</a></p></div>"
        : "") +
      (c.affiche
        ? '<div><img src="' +
          esc(image(c.affiche, 900)) +
          '" alt="Affiche ' +
          esc(c.nom) +
          '" style="border-radius:6px"></div>'
        : "") +
      '<div class="infos" style="background:var(--ciel-2)"><h2>Contact</h2><p style="margin:0">' +
      (c.contact
        ? '<a href="mailto:' + esc(c.contact) + '">' + esc(c.contact) + "</a>"
        : '<a href="' + lien("/aide/contacts") + '">Écrire à la MDL</a>') +
      "</p></div></aside>";
    return (
      tete({
        titre: c.nom,
        chapo: c.accroche,
        surtitre: estPole ? "Pôle" : "Club",
        etiquettes: '<div class="etiquettes" style="margin-bottom:14px">' + etiquettesClub(c) + "</div>",
        ariane: fil,
        ciel: true,
        apres: nav
      }) +
      '<div class="conteneur" style="padding-top:40px;padding-bottom:56px"><div class="colonnes"><div class="texte">' +
      contenu +
      "</div>" +
      aside +
      "</div></div>" +
      blocActus("club:" + slug, "Actualités du club")
    );
  }

  /* ---------------------------------------------------------------- Rubriques avec pages */
  function pageRubrique(cle, slug) {
    var p = pageDe(slug || cle);
    if (!p || (p.rubrique !== cle && !(cle === "la-mdl" && p.slug === "la-mdl"))) return null;
    var r = filRubrique(cle);
    var fil = slug && slug !== cle ? [r, ["", p.titre]] : [[r[0], r[1]]];
    return pageTexte(p, fil);
  }
  function pageAnnee(annee) {
    var a = (DATA.annees || []).filter(function (x) {
      return x.annee === annee;
    })[0];
    if (!a) return null;
    titrePage("Archives " + annee);
    var debut = Number(annee.slice(0, 4));
    var eq = (DATA.equipe || [])
      .filter(function (m) {
        return m.annee === annee;
      })
      .sort(parOrdre);
    var actus = publie(DATA.actualites).filter(function (x) {
      return anneeScolaireDe(x.date) === annee;
    });
    var eds = (DATA.editions || []).filter(function (x) {
      return (
        x.annee === annee ||
        (/^\d{4}$/.test(x.annee) &&
          Number(x.annee) === debut + 1 &&
          /janv|févr|mars|avr|mai|juin|juil/i.test(x.date || "")) ||
        (/^\d{4}$/.test(x.annee) && Number(x.annee) === debut && /sept|oct|nov|déc/i.test(x.date || ""))
      );
    });
    var pubs = (DATA.publications || []).filter(function (p) {
      var m = String(p.date).match(/(\d{4})/);
      if (!m) return p.date === annee;
      var y = Number(m[1]);
      return (
        (y === debut && /sept|oct|nov|déc/i.test(p.date)) || (y === debut + 1 && !/sept|oct|nov|déc/i.test(p.date))
      );
    });
    var idx = (DATA.annees || [])
      .map(function (x) {
        return x.annee;
      })
      .sort();
    var i = idx.indexOf(annee);
    return (
      tete({
        titre: annee,
        chapo: a.resume,
        surtitre: "Archives" + (a.presidence ? " · présidence : " + a.presidence : ""),
        ariane: [
          ["/archives", "Archives"],
          ["", annee]
        ],
        ciel: true
      }) +
      '<div class="conteneur" style="padding-top:40px;padding-bottom:64px"><div class="texte" style="max-width:none">' +
      (a.faits ? md(a.faits) : "") +
      "<h2>Le conseil d'administration</h2>" +
      (eq.length
        ? "<p>" +
          eq
            .map(function (m) {
              return (
                "<strong>" + esc(m.nom) + "</strong>" + (/^Administrat/.test(m.role) ? "" : " (" + esc(m.role) + ")")
              );
            })
            .join(" · ") +
          "</p>"
        : '<p class="note">À compléter.</p>') +
      (eds.length
        ? "<h2>Les événements</h2><ul>" +
          eds
            .map(function (x) {
              var e = evenementDe(x.evenement);
              return e
                ? '<li><a href="' +
                    lien("/evenements/" + e.slug) +
                    '">' +
                    esc(e.nom) +
                    "</a> — " +
                    esc([x.date, x.lieu, x.resume].filter(Boolean).join(", ")) +
                    "</li>"
                : "";
            })
            .join("") +
          "</ul>"
        : "") +
      (pubs.length
        ? "<h2>Les publications</h2><ul>" +
          pubs
            .map(function (p) {
              var c = clubDe(p.club);
              return (
                "<li>" +
                esc(c ? c.nom : p.club) +
                " n° " +
                esc(p.numero) +
                " — " +
                esc(p.titre) +
                " (" +
                esc(p.date) +
                ")</li>"
              );
            })
            .join("") +
          "</ul>"
        : "") +
      (actus.length ? '<h2>Les articles</h2><div class="grille">' + actus.map(carteActu).join("") + "</div>" : "") +
      (a.rapport
        ? '<p style="margin-top:24px"><a class="bouton bouton--secondaire" href="' +
          esc(lien(a.rapport)) +
          '">Le rapport annuel</a></p>'
        : "") +
      '<div class="boutons" style="margin-top:40px">' +
      (i > 0
        ? '<a class="bouton bouton--secondaire" href="' +
          lien("/archives/annee-" + idx[i - 1]) +
          '">← ' +
          idx[i - 1] +
          "</a>"
        : "") +
      (i < idx.length - 1
        ? '<a class="bouton bouton--secondaire" href="' +
          lien("/archives/annee-" + idx[i + 1]) +
          '">' +
          idx[i + 1] +
          " →</a>"
        : "") +
      "</div></div></div>"
    );
  }
  function pageFaq() {
    titrePage("Questions fréquentes");
    var faq = (DATA.faq || []).slice().sort(parOrdre);
    var themes = [];
    faq.forEach(function (q) {
      if (themes.indexOf(q.theme) < 0) themes.push(q.theme);
    });
    return (
      tete({
        titre: "Questions fréquentes",
        chapo:
          "Tu ne trouves pas ta réponse ? Écris-nous : " + reglage("email_contact", "mdl.llg.contact@gmail.com") + ".",
        ariane: [["/aide", "Aide & contact"]]
      }) +
      '<div class="conteneur" style="padding-bottom:64px" data-faq><input class="recherche" type="search" placeholder="Rechercher une question" aria-label="Rechercher une question"><div class="filtres">' +
      themes
        .map(function (t) {
          return (
            '<a class="filtre" style="text-decoration:none" href="#theme-' +
            esc(t.toLowerCase().replace(/[^a-z]+/g, "-")) +
            '">' +
            esc(t) +
            "</a>"
          );
        })
        .join("") +
      "</div>" +
      themes
        .map(function (t) {
          return (
            '<div class="faq-theme" id="theme-' +
            esc(t.toLowerCase().replace(/[^a-z]+/g, "-")) +
            '"><h2>' +
            esc(t) +
            '</h2><div class="faq">' +
            faq
              .filter(function (q) {
                return q.theme === t;
              })
              .map(faqItem)
              .join("") +
            "</div></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function brancherFaq(racine) {
    var bloc = racine.querySelector("[data-faq]");
    if (!bloc) return;
    bloc.querySelector(".recherche").addEventListener("input", function (e) {
      var q = e.target.value.toLowerCase().trim();
      bloc.querySelectorAll(".faq details").forEach(function (d) {
        var ok = !q || d.textContent.toLowerCase().indexOf(q) >= 0;
        d.style.display = ok ? "" : "none";
        if (q && ok) d.open = true;
      });
    });
  }
  /** Suivi public des commandes groupées (pulls, t-shirts) : classe, étape et texte, jamais de nom. */
  function pageSuivi() {
    titrePage("Suivi des commandes");
    return (
      tete({
        titre: "Suivi des commandes",
        chapo:
          "Où en est le pull de ta classe ou de ton club ? Les étapes sont mises à jour par la MDL et le fournisseur.",
        ariane: [["", "Suivi des commandes"]]
      }) +
      '<div class="conteneur section"><label class="suivi__recherche">Ta classe ou ton club<input type="search" data-suivi-q placeholder="Exemple : MP2*"></label><div data-suivi><p class="note">Chargement…</p></div></div>'
    );
  }
  function brancherSuivi(main) {
    var zone = main.querySelector("[data-suivi]");
    if (!zone) return;
    if (!API) {
      zone.innerHTML = '<p class="note">Le suivi sera bientôt disponible.</p>';
      return;
    }
    fetch(API + "?action=suivi", { credentials: "omit" })
      .then(function (r) {
        return r.json();
      })
      .then(function (d) {
        if (!d.ok) throw new Error(d.erreur || "erreur");
        zone.innerHTML = d.groupes.length
          ? '<div class="commandes">' +
            d.groupes
              .map(function (g) {
                return (
                  '<article class="commande" data-nom="' +
                  esc(sansAccent((g.cible || "") + " " + g.nom).toLowerCase()) +
                  '"><div class="commande__corps"><h3>' +
                  esc(g.nom) +
                  "</h3>" +
                  (g.retarde ? '<p><span class="etiquette etiquette--rose">Retard signalé</span></p>' : "") +
                  suiviCommande(g) +
                  (g.statut === ETAPES_MERCH[1]
                    ? '<p class="note">' +
                      esc(g.articles) +
                      " article(s) commandé(s) sur " +
                      esc(g.minimum) +
                      " minimum.</p>"
                    : "") +
                  "</div></article>"
                );
              })
              .join("") +
            "</div>"
          : '<p class="note">Aucune commande groupée en cours cette année.</p>';
        var q = main.querySelector("[data-suivi-q]");
        if (q)
          q.addEventListener("input", function () {
            var v = sansAccent(q.value).toLowerCase().trim();
            Array.prototype.forEach.call(zone.querySelectorAll("[data-nom]"), function (a) {
              a.hidden = v && a.getAttribute("data-nom").indexOf(v) < 0;
            });
          });
      })
      .catch(function () {
        zone.innerHTML = '<p class="note">Le suivi est momentanément indisponible. Réessaie dans un instant.</p>';
      });
  }
  function pageContacts() {
    titrePage("Nous contacter");
    var insta = publie(DATA.clubs)
      .filter(function (c) {
        return c.instagram && c.statut !== "sommeil";
      })
      .map(function (c) {
        return { compte: String(c.instagram).replace(/^@/, ""), nom: c.nom };
      })
      .sort(function (a, b) {
        return a.nom.localeCompare(b.nom, "fr");
      });
    return (
      tete({
        titre: "Nous contacter",
        chapo: "Choisis le sujet de ta demande : ton message arrivera directement à la bonne personne.",
        ariane: [
          ["/aide", "Aide & contact"],
          ["", "Nous contacter"]
        ]
      }) +
      '<div class="conteneur" style="padding-bottom:64px"><div class="colonnes"><div>' +
      formulaire("contact") +
      "</div>" +
      '<aside class="aside-pile"><div class="infos"><h2>Par sujet</h2><dl>' +
      (DATA.contacts || [])
        .slice()
        .sort(parOrdre)
        .map(function (c) {
          return (
            "<div><dt>" +
            esc(c.sujet) +
            '</dt><dd><a href="mailto:' +
            esc(c.email) +
            '">' +
            esc(c.email) +
            "</a></dd></div>"
          );
        })
        .join("") +
      "</dl></div>" +
      '<div class="infos" style="background:var(--ciel-2)"><h2>Adresse</h2><p style="margin:0">Maison des Lycéens<br>Lycée Louis-le-Grand<br>123 rue Saint-Jacques, 75005 Paris<br><a href="' +
      lien("/evenements/plan?lieu=mdl") +
      '">Nous trouver dans le lycée</a></p></div>' +
      (insta.length
        ? '<div class="infos" style="background:var(--ciel-2)"><h2>Instagram</h2><ul style="margin:0;padding-left:18px">' +
          insta
            .map(function (i) {
              return (
                '<li><a href="https://www.instagram.com/' +
                esc(i.compte) +
                '" target="_blank" rel="noopener">@' +
                esc(i.compte) +
                "</a> · " +
                esc(i.nom) +
                "</li>"
              );
            })
            .join("") +
          "</ul></div>"
        : "") +
      "</aside></div></div>"
    );
  }
  function pagePlanDuSite() {
    titrePage("Plan du site");
    return (
      tete({ titre: "Plan du site", ariane: [["", "Plan du site"]] }) +
      '<div class="conteneur" style="padding-bottom:64px"><div class="grille">' +
      MENU.map(function (r) {
        return (
          '<div><h2 style="font-size:20px"><a href="' +
          lien(r.url) +
          '">' +
          esc(r.nom) +
          "</a></h2><ul>" +
          toutesLesPages(r)
            .map(function (l) {
              return '<li><a href="' + lien(l[0]) + '">' + esc(l[1]) + "</a></li>";
            })
            .join("") +
          "</ul></div>"
        );
      }).join("") +
      '<div><h2 style="font-size:20px">Accessibles partout</h2><ul><li><a href="' +
      lien("/adherer") +
      '">Adhérer</a></li><li><a href="' +
      lien("/mon-espace") +
      '">Mon espace</a></li><li><a href="' +
      lien("/presse") +
      '">Espace presse</a></li><li><a href="' +
      lien("/mentions-legales") +
      '">Mentions légales</a></li><li><a href="' +
      lien("/confidentialite") +
      '">Confidentialité</a></li><li><a href="' +
      lien("/accessibilite") +
      '">Accessibilité</a></li></ul></div></div></div>'
    );
  }
  function page404() {
    titrePage("Page introuvable");
    return (
      '<div class="conteneur page-404"><img src="assets/img/logo-bleu.png" alt=""><h1>' +
      esc(reglage("erreur_titre", "Page introuvable")) +
      "</h1><p>" +
      esc(reglage("erreur_texte", "Le dragon a cherché partout, mais cette page n'existe pas (ou plus).")) +
      '</p><div class="boutons" style="justify-content:center"><a class="bouton" href="' +
      lien("/") +
      '">Retour à l\'accueil</a><a class="bouton bouton--secondaire" href="' +
      lien("/plan-du-site") +
      '">Plan du site</a></div></div>'
    );
  }

  /* ---------------------------------------------------------------- Espace perso */
  function pageEspace() {
    titrePage("Mon espace");
    var s = session();
    if (!s)
      return (
        tete({
          titre: "Mon espace",
          chapo: "Entre l'adresse e-mail de ton adhésion ou de ton achat. Tu vas recevoir un code à 6 chiffres.",
          ariane: [["", "Mon espace"]]
        }) +
        '<div class="conteneur" style="padding-bottom:64px" data-connexion>' +
        '<form class="formulaire" data-etape="email"><div class="champ"><label for="email-connexion">Adresse e-mail</label><input id="email-connexion" type="email" autocomplete="email" required></div><label class="case"><input type="checkbox" name="partage"> <span>Ordinateur partagé (CDI, salle info) : me déconnecter tout seul</span></label><div><button class="bouton" type="submit">Recevoir mon code</button></div><div class="retour" role="status" aria-live="polite"></div></form>' +
        '<p>Pas encore adhérent ? <a href="' +
        lien("/adherer") +
        '">Adhère ici</a>. Un souci ? <a href="' +
        lien("/aide") +
        '">Questions fréquentes</a>.</p></div>'
      );
    return (
      tete({ titre: "Mon espace", ariane: [["", "Mon espace"]] }) +
      '<div class="conteneur" style="padding-bottom:64px" data-tableau-bord><div class="chargement" style="min-height:30vh"><img src="assets/img/logo-bleu.png" alt="Chargement"></div></div>'
    );
  }
  function brancherEspace(racine) {
    var conn = racine.querySelector("[data-connexion]");
    if (conn) {
      var form = conn.querySelector("form"),
        email = "";
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var retour = form.querySelector(".retour"),
          btn = form.querySelector("button");
        if (form.getAttribute("data-etape") === "email") {
          email = form.querySelector("#email-connexion").value.trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
            retour.innerHTML = '<p class="message message--erreur">Adresse e-mail invalide.</p>';
            return;
          }
          btn.disabled = true;
          var suite = function () {
            form.setAttribute("data-etape", "code");
            form.querySelector(".champ").innerHTML =
              '<label for="code-connexion">Code reçu par mail</label><span class="aide">Envoyé à ' +
              esc(email) +
              ' si cette adresse est connue de la MDL. Valable 10 minutes.</span><input id="code-connexion" class="code-saisie" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>';
            btn.textContent = "Me connecter";
            btn.disabled = false;
            retour.innerHTML = "";
            form.querySelector("#code-connexion").focus();
          };
          api("login-request", { email: email })
            .then(suite)
            .catch(function (err) {
              btn.disabled = false;
              retour.innerHTML = '<p class="message message--erreur">' + esc(err.message) + "</p>";
            });
        } else {
          var code = form.querySelector("#code-connexion").value.replace(/\D/g, ""),
            partage = form.querySelector("[name=partage]").checked;
          btn.disabled = true;
          var ok = function (t) {
            garderSession({ token: t, email: email }, partage);
            ACCES = null;
            var retourPage = new URLSearchParams(location.search).get("retour");
            naviguer(retourPage && /^\/[^/]/.test(retourPage) ? retourPage : "/mon-espace", true);
          };
          api("login-verify", { email: email, code: code, courte: partage })
            .then(function (d) {
              ok(d.token);
            })
            .catch(function (err) {
              btn.disabled = false;
              retour.innerHTML = '<p class="message message--erreur">' + esc(err.message) + "</p>";
            });
        }
      });
      return;
    }
    var tb = racine.querySelector("[data-tableau-bord]");
    if (!tb) return;
    var s = session();
    var montrer = function (d) {
      tb.innerHTML = d.limite ? espaceLimite(d) : tableauDeBord(d);
      brancherTableauDeBord(tb, d);
    };
    // Déjà ouvert dans cet onglet : affiché tout de suite, puis mis à jour s'il a changé.
    var garde = memoireEspace();
    garde = garde && garde.token === s.token ? garde.d : null;
    if (garde) montrer(garde);
    api("me", { token: s.token })
      .then(function (d) {
        memoireEspace({ token: s.token, d: d });
        if (!document.body.contains(tb)) return;
        var ecrit = tb.contains(document.activeElement) && document.activeElement.matches("input, select, textarea");
        if (!garde || (!ecrit && JSON.stringify(garde) !== JSON.stringify(d))) montrer(d);
      })
      .catch(function (err) {
        if (err.code === "session") {
          memoireEspace(null);
          naviguer("/mon-espace", true);
          return;
        }
        if (garde) return;
        tb.innerHTML =
          '<p class="message message--erreur">Impossible de charger ton espace (' +
          esc(err.message) +
          ').</p><p><button class="bouton bouton--secondaire" data-deconnexion>Se déconnecter</button></p>';
        tb.querySelector("[data-deconnexion]").addEventListener("click", deconnexion);
      });
  }
  /** Dernier affichage de l'espace, gardé le temps de l'onglet (sans argument : le lire ; null : l'oublier). */
  function memoireEspace(x) {
    try {
      if (x === undefined) return JSON.parse(sessionStorage.getItem("mdl-espace") || "null");
      if (x) sessionStorage.setItem("mdl-espace", JSON.stringify(x));
      else sessionStorage.removeItem("mdl-espace");
    } catch (e) {
      /* navigation privée stricte */
    }
    return null;
  }
  var BOUTON_PARTOUT =
    '<button class="bouton bouton--secondaire" type="button" data-deconnexion-partout>Me déconnecter partout</button>';
  /** Un achat fait avec une autre adresse : l'élève le relie lui-même, avec un code envoyé à cette adresse. */
  function relierAchats() {
    return (
      '<section class="bloc" id="relier"><h2>Il manque un achat ?</h2><p>Un billet ou un pull acheté avec une autre adresse (la tienne ou celle d\'un parent) n\'arrive pas ici tout seul. Écris cette adresse : elle va recevoir un code.</p>' +
      '<form data-relier-achats><div class="champ"><label for="autre-mail">Adresse utilisée pour l\'achat</label><input id="autre-mail" type="email" autocomplete="off" required></div>' +
      '<button class="bouton bouton--petit" type="submit" style="margin-top:10px">Envoyer le code</button><div class="retour" role="status" aria-live="polite"></div></form></section>'
    );
  }
  function brancherRelier(tb, s) {
    var form = tb.querySelector("[data-relier-achats]");
    if (!form) return;
    var autre = "";
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var r = form.querySelector(".retour"),
        btn = form.querySelector("button"),
        saisieCode = form.querySelector("#code-relier");
      var echec = function (err) {
        btn.disabled = false;
        r.innerHTML = '<p class="message message--erreur">' + esc(err.message) + "</p>";
      };
      btn.disabled = true;
      if (!saisieCode) {
        autre = form.querySelector("#autre-mail").value.trim().toLowerCase();
        api("link-request", { token: s.token, email: autre })
          .then(function () {
            form.querySelector(".champ").innerHTML =
              '<label for="code-relier">Code reçu</label><span class="aide">Envoyé à ' +
              esc(autre) +
              ' si des achats à ton nom ont été faits avec cette adresse. Valable 10 minutes.</span><input id="code-relier" class="code-saisie" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>';
            btn.textContent = "Relier mes achats";
            btn.disabled = false;
            r.innerHTML = "";
            form.querySelector("#code-relier").focus();
          })
          .catch(echec);
        return;
      }
      api("link-verify", { token: s.token, email: autre, code: saisieCode.value })
        .then(function () {
          naviguer("/mon-espace", true);
        })
        .catch(echec);
    });
  }
  /** Ancien adhérent ou acheteur non adhérent : ses achats, et de quoi (ré)adhérer. */
  function espaceLimite(d) {
    return (
      '<div class="espace-tete"><h2>Bonjour' +
      (d.prenom ? " " + esc(d.prenom) : "") +
      '</h2></div><div class="infos espace-limite"><h2>' +
      (d.derniere ? "Ton adhésion " + esc(d.derniere) + " est terminée" : "Tu n'es pas adhérent·e de la MDL") +
      "</h2><p>Tu retrouves ici tes billets et tes commandes. " +
      (d.derniere
        ? "Pour retrouver ta carte, tes clubs, les votes, les groupes WhatsApp et les photos, adhère pour " +
          esc(d.annee) +
          "."
        : "La carte, les clubs et les photos sont réservés aux adhérents, élèves de Louis-le-Grand.") +
      "</p>" +
      (d.derniere ? '<p><a class="bouton" href="' + lien("/adherer") + '">Réadhérer</a></p>' : "") +
      '</div><section class="espace-billets"><h2>Mes billets</h2>' +
      carnetBillets(d.billets || []) +
      '</section><div class="tableau-bord"><section class="bloc bloc--large"><h2>Mes commandes</h2>' +
      listeCommandes(d.commandes || []) +
      '</section></div><p><button class="bouton bouton--secondaire" type="button" data-deconnexion>Se déconnecter</button> ' +
      BOUTON_PARTOUT +
      "</p>"
    );
  }
  function carnetBillets(billets) {
    if (!billets.length)
      return '<p class="note">Aucun billet pour le moment. Les billets achetés sur HelloAsso apparaissent ici tout seuls.</p>';
    var auj = aujourdhui();
    var l = billets.map(function (b) {
      var d = b.date_evenement ? enDate(b.date_evenement) : null;
      return { b: b, d: d, passe: !!(d && d < auj) };
    });
    var avenir = l
      .filter(function (x) {
        return !x.passe;
      })
      .sort(function (a, b) {
        return (a.d || 9e15) - (b.d || 9e15);
      });
    var passes = l
      .filter(function (x) {
        return x.passe;
      })
      .sort(function (a, b) {
        return b.d - a.d;
      });
    var tous = avenir.concat(passes),
      couleurs = ["nuit", "ardoise", "rose"];
    return (
      '<div class="carnet" data-carnet><div class="carnet__piste" tabindex="0" aria-label="Mes billets : fais glisser pour voir les autres">' +
      tous
        .map(function (x, i) {
          var b = x.b,
            d = x.d;
          return (
            '<article class="billet billet--' +
            couleurs[i % 3] +
            (x.passe ? " billet--passe" : "") +
            (b.qrcode ? "" : " billet--sans-qr") +
            '" aria-label="Billet ' +
            esc(b.evenement) +
            '">' +
            '<header class="billet__tete"><img src="assets/img/logo-blanc.png" alt=""><span>' +
            (x.passe ? "Passé" : i === 0 ? "Prochain billet" : "À venir") +
            "</span></header>" +
            '<div class="billet__corps"><h3>' +
            esc(b.evenement) +
            "</h3>" +
            '<div class="billet__infos">' +
            (d
              ? "<div><span>Date</span><strong>" +
                JOURS_ABR[d.getDay()] +
                " " +
                d.getDate() +
                " " +
                MOIS_ABR[d.getMonth()] +
                "</strong></div>"
              : "") +
            (b.heure ? "<div><span>Heure</span><strong>" + esc(b.heure) + "</strong></div>" : "") +
            (b.lieu ? "<div><span>Lieu</span><strong>" + esc(b.lieu) + "</strong></div>" : "") +
            "<div><span>Tarif</span><strong>" +
            esc(b.tarif || "—") +
            "</strong></div>" +
            (b.nom ? "<div><span>Au nom de</span><strong>" + esc(b.nom) + "</strong></div>" : "") +
            "</div></div>" +
            '<div class="billet__dechirure" aria-hidden="true"></div>' +
            '<footer class="billet__pied">' +
            (b.qrcode
              ? '<div class="qr billet__qr" data-qr="' + esc(b.qrcode) + '"></div>'
              : '<p class="billet__sans-qr">Le QR code de ce billet est dans ton mail de HelloAsso' +
                (b.pdf ? " et dans le PDF" : "") +
                ".</p>") +
            '<div class="billet__actions">' +
            (b.commande ? '<span class="billet__num">Commande n° ' + esc(b.commande) + "</span>" : "") +
            (b.pdf
              ? '<button class="bouton bouton--petit" type="button" data-pdf="billet|' +
                esc(b.commande) +
                "|" +
                esc(b.item || "") +
                '">Billet PDF</button>'
              : "") +
            "</div></footer>" +
            (x.passe ? '<span class="billet__tampon" aria-hidden="true">Passé</span>' : "") +
            "</article>"
          );
        })
        .join("") +
      "</div>" +
      (tous.length > 1
        ? '<div class="carnet__nav"><button type="button" class="carnet__fleche" data-carnet-prec aria-label="Billet précédent">←</button><div class="carnet__points">' +
          tous
            .map(function (x, i) {
              return (
                '<button type="button" aria-label="Billet ' +
                (i + 1) +
                '" data-carnet-point="' +
                i +
                '"' +
                (i === 0 ? ' aria-current="true"' : "") +
                "></button>"
              );
            })
            .join("") +
          '</div><button type="button" class="carnet__fleche" data-carnet-suiv aria-label="Billet suivant">→</button></div>'
        : "") +
      "</div>"
    );
  }
  /* Commandes : une icône par produit, le détail en étiquettes, l'avancement en étapes */
  var ICONES_PRODUITS = {
    pull: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M17 7c2 3 4 4 7 4s5-1 7-4l9 4 4 13-6 2-2-6v21H12V20l-2 6-6-2 4-13z"/><path d="M12 38h24"/></svg>',
    tshirt:
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M17 7c2 3 4 4 7 4s5-1 7-4l10 5-4 8-5-2v23H16V18l-5 2-4-8z"/></svg>',
    yearbook:
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 8h24a4 4 0 0 1 4 4v28H14a4 4 0 0 1-4-4z"/><path d="M10 36a4 4 0 0 1 4-4h24M18 16h12M18 22h8"/></svg>',
    photo:
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="6" y="12" width="36" height="26" rx="3"/><path d="M17 12l3-5h8l3 5"/><circle cx="24" cy="25" r="7"/></svg>',
    autre:
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 16l16-8 16 8v18l-16 8-16-8z"/><path d="M8 16l16 8 16-8M24 24v18"/></svg>'
  };
  function produitDe(c) {
    var t = sansAccent((c.type || "") + " " + (c.produit || "") + " " + (c.detail || ""));
    if (/t-?shirt|\btee/.test(t)) return "tshirt";
    if (/pull|sweat|hoodie|capuche|crewneck/.test(t)) return "pull";
    if (/yearbook|livre/.test(t)) return "yearbook";
    if (/photo/.test(t)) return "photo";
    return "autre";
  }
  /** La dernière étape, dite du point de vue de l'élève. */
  function nomEtape(e) {
    return e === "Terminée" ? "Récupéré" : e === "Tableau à valider" ? "Récapitulatif à valider" : e;
  }
  function suiviCommande(s) {
    return (
      '<div class="suivi-commande"><ol class="etapes-commande etapes-commande--longue" aria-label="Étape ' +
      s.etape +
      " sur " +
      s.etapes +
      " : " +
      esc(nomEtape(s.statut)) +
      '">' +
      ETAPES_MERCH.map(function (e, k) {
        return (
          '<li class="' +
          (k < s.etape ? "fait" : "") +
          (k === s.etape - 1 ? " actuel" : "") +
          '" data-nom="' +
          esc(nomEtape(e)) +
          " (" +
          (k + 1) +
          "/" +
          s.etapes +
          ')">' +
          esc(nomEtape(e)) +
          "</li>"
        );
      }).join("") +
      '</ol><p class="note">' +
      (s.depuis ? "<strong>" + esc(nomEtape(s.statut)) + "</strong> depuis le " + esc(s.depuis) + ". " : "") +
      esc(s.texte) +
      (s.colis ? " Suivi du colis : " + esc(s.colis) : "") +
      "</p></div>"
    );
  }
  /* Les mêmes étapes que l'Espace élus, dans le même ordre. */
  var ETAPES_MERCH = [
    "Demande reçue",
    "Commandes ouvertes",
    "Liste à vérifier",
    "Tableau à valider",
    "Visuel à valider",
    "En fabrication",
    "En livraison",
    "Arrivée, à compter",
    "Disponible",
    "Terminée"
  ];
  function listeCommandes(cs) {
    if (!cs.length) return '<p class="note">Aucune commande pour le moment.</p>';
    var annees = [];
    cs.forEach(function (c) {
      if (c.annee && annees.indexOf(c.annee) < 0) annees.push(c.annee);
    });
    if (annees.length > 1)
      return annees
        .map(function (a) {
          return (
            '<h3 class="annee-commandes">' +
            esc(a) +
            "</h3>" +
            listeCommandesAnnee(
              cs.filter(function (c) {
                return c.annee === a;
              })
            )
          );
        })
        .join("");
    return listeCommandesAnnee(cs);
  }
  function listeCommandesAnnee(cs) {
    var etapes = ["Payé", "En fabrication", "Livré"];
    return (
      '<div class="commandes">' +
      cs
        .map(function (c) {
          var i = etapes.map(sansAccent).indexOf(sansAccent(c.statut)),
            rembourse = /rembours|annul/i.test(c.statut || "");
          var details = String(c.detail || "")
            .split(/\s*[·|\n]\s*|\s*,\s+/)
            .map(function (x) {
              return x.trim();
            })
            .filter(String);
          return (
            '<article class="commande">' +
            (/^https:\/\//.test(c.image || "")
              ? '<a class="commande__image" href="' +
                esc(c.image) +
                '" target="_blank" rel="noopener"><img loading="lazy" src="' +
                esc(c.image) +
                '" alt="' +
                esc(c.produit || "Produit") +
                '"></a>'
              : '<div class="commande__icone">' + ICONES_PRODUITS[produitDe(c)] + "</div>") +
            '<div class="commande__corps"><h3>' +
            esc(c.produit || c.type || "Commande") +
            "</h3>" +
            (details.length
              ? '<p class="commande__details">' +
                details
                  .map(function (x) {
                    return '<span class="etiquette">' + esc(x) + "</span>";
                  })
                  .join("") +
                "</p>"
              : "") +
            (rembourse
              ? '<p><span class="etiquette etiquette--rose">' + esc(c.statut) + "</span></p>"
              : c.suivi
                ? suiviCommande(c.suivi)
                : '<ol class="etapes-commande" aria-label="Avancement : ' +
                  esc(c.statut || "") +
                  '">' +
                  etapes
                    .map(function (e, k) {
                      return (
                        '<li class="' +
                        (k <= Math.max(i, 0) ? "fait" : "") +
                        (k === Math.max(i, 0) ? " actuel" : "") +
                        '">' +
                        e +
                        "</li>"
                      );
                    })
                    .join("") +
                  "</ol>") +
            "</div></article>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function tableauDeBord(d) {
    var m = d.membre || {};
    var clubsActifs = publie(DATA.clubs)
      .filter(function (c) {
        return c.statut === "actif";
      })
      .sort(function (a, b) {
        return a.nom.localeCompare(b.nom, "fr");
      });
    var mes = (d.clubs || []).map(function (c) {
      return c.slug;
    });
    var badge = oui(m.classe_verifiee)
      ? '<span class="badge-classe badge-classe--ok">✓ Classe vérifiée</span>'
      : '<span class="badge-classe">Classe à vérifier</span>';
    var wa = d.whatsapp || {},
      liensWa = (wa.liens || []).filter(function (x) {
        return x[1];
      });
    var acces = (d.acces || []).slice().sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });
    return (
      '<div class="espace-tete"><h2>Bonjour ' +
      esc(m.prenom) +
      '</h2><p class="espace-tete__infos"><span>' +
      esc(m.classe) +
      "</span>" +
      badge +
      "<span>Adhérent·e " +
      esc(m.annee) +
      "</span></p></div>" +
      ((d.votes || []).some(function (v) {
        return !v.deja;
      })
        ? '<p class="bandeau-vote"><strong>Un vote est ouvert.</strong> Ton avis compte, deux minutes suffisent. <a class="bouton bouton--petit" href="#votes" data-vers-votes>Voter</a></p>'
        : "") +
      '<div class="espace-grille"><section class="espace-carte"><h2>Ma carte d\'adhérent</h2>' +
      '<div class="carte-adherent"><div><img class="logo" src="assets/img/logo-blanc.png" alt=""><strong>' +
      esc(m.prenom) +
      " " +
      esc(m.nom) +
      "</strong><span>" +
      esc(m.classe) +
      " · " +
      esc(m.annee) +
      "</span><br><span>Adhérent·e n° " +
      esc(m.numero) +
      '</span></div><div class="qr" data-qr="' +
      esc(m.qrcode || "MDL-LLG|" + m.numero + "|" + m.annee) +
      '"></div></div>' +
      '<p class="note">' +
      (m.qrcode
        ? "Ce QR code est celui de ton adhésion HelloAsso."
        : "Montre cette carte à l'entrée des événements réservés aux adhérents.") +
      "</p>" +
      (m.pdf
        ? '<button class="bouton bouton--petit bouton--secondaire" type="button" data-pdf="adhesion|' +
          esc(m.commande || "") +
          "|" +
          esc(m.item || "") +
          '">Ma carte HelloAsso (PDF)</button>'
        : "") +
      "</section>" +
      '<section class="espace-billets"><h2>Mes billets</h2>' +
      carnetBillets(d.billets || []) +
      "</section></div>" +
      '<div class="tableau-bord">' +
      '<section class="bloc bloc--large"><h2>Mes commandes</h2>' +
      listeCommandes(d.commandes || []) +
      "</section>" +
      '<section class="bloc" id="clubs"><h2>Mes clubs</h2>' +
      ((d.clubs || []).length
        ? "<ul>" +
          d.clubs
            .map(function (c) {
              return (
                '<li><a href="' +
                lien("/clubs/" + c.slug) +
                '">' +
                esc(c.nom) +
                "</a>" +
                (c.whatsapp
                  ? ' · <a href="' + esc(lien(c.whatsapp)) + '" target="_blank" rel="noopener">groupe WhatsApp</a>'
                  : "") +
                "</li>"
              );
            })
            .join("") +
          "</ul>"
        : '<p class="note">Tu n\'as rejoint aucun club.</p>') +
      '<form data-rejoindre style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><select aria-label="Choisir un club" style="flex:1;min-width:180px;padding:9px;border:1px solid var(--ardoise);border-radius:6px;font:inherit;font-size:15px"><option value="">Rejoindre un club…</option>' +
      clubsActifs
        .filter(function (c) {
          return mes.indexOf(c.slug) < 0;
        })
        .map(function (c) {
          return '<option value="' + esc(c.slug) + '">' + esc(c.nom) + "</option>";
        })
        .join("") +
      '</select><button class="bouton bouton--petit" type="submit">Rejoindre</button></form></section>' +
      '<section class="bloc"><h2>Communautés WhatsApp</h2>' +
      (liensWa.length
        ? '<ul class="liens-wa">' +
          liensWa
            .map(function (w) {
              return '<li><a href="' + esc(lien(w[1])) + '" target="_blank" rel="noopener">' + esc(w[0]) + "</a></li>";
            })
            .join("") +
          "</ul>"
        : '<p class="note">Les liens arrivent bientôt.</p>') +
      '<p class="note">' +
      (wa.niveau
        ? "Groupes de ton niveau : " + esc(wa.niveau) + ". "
        : oui(m.classe_verifiee)
          ? "Ton niveau n'est pas encore connu : écris à la MDL. "
          : "Les groupes de ton niveau arrivent dès que ta classe est vérifiée (en général dans l'heure). ") +
      "Ces liens ne sont visibles que des adhérents connectés.</p></section>" +
      ((d.votes || []).length
        ? '<section class="bloc" id="votes"><h2>Votes</h2>' +
          d.votes
            .map(function (v) {
              if (v.deja) return "<p><strong>" + esc(v.titre) + "</strong> : ton vote est enregistré.</p>";
              return (
                '<form data-vote="' +
                esc(v.id) +
                '"><p><strong>' +
                esc(v.titre) +
                "</strong> — " +
                esc(v.max) +
                " choix au plus</p>" +
                v.choix
                  .map(function (c) {
                    return (
                      '<label class="case"><input type="checkbox" value="' +
                      esc(c) +
                      '"> <span>' +
                      esc(c) +
                      "</span></label>"
                    );
                  })
                  .join("") +
                '<button class="bouton bouton--petit" type="submit" style="margin-top:10px">Voter</button><div class="retour"></div></form>'
              );
            })
            .join("") +
          "</section>"
        : "") +
      '<section class="bloc" id="photos"><h2>Photos et documents réservés</h2>' +
      (acces.length
        ? '<ul class="liste-acces">' +
          acces
            .map(function (x) {
              return (
                '<li><span class="liste-acces__type">' +
                (x.type === "photos" ? "Photos" : "Document") +
                "</span>" +
                (etatLien(x.lien) === "lien"
                  ? '<a href="' + esc(lien(x.lien)) + '" target="_blank" rel="noopener">' + esc(x.titre) + "</a>"
                  : "<span>" +
                    esc(x.titre) +
                    ' <span class="note">(' +
                    (etatLien(x.lien) === "bientot" ? "bientôt" : "non disponible") +
                    ")</span></span>") +
                '<span class="liste-acces__date">' +
                esc(dateArchive(x.date)) +
                "</span></li>"
              );
            })
            .join("") +
          "</ul>"
        : '<p class="note">Les albums des soirées et les documents réservés apparaîtront ici.</p>') +
      '<p class="note">Tu les retrouves aussi sur les pages du site, tant que tu es connecté·e.</p></section>' +
      '<section class="bloc"><h2>Mes informations</h2><form data-infos><div class="champ"><label for="ma-classe">Classe</label><input id="ma-classe" type="text" value="' +
      esc(m.classe) +
      '"></div><label class="case" style="margin-top:10px"><input type="checkbox" name="newsletter"' +
      (oui(m.newsletter) ? " checked" : "") +
      "> <span>Recevoir la newsletter de la MDL</span></label>" +
      '<label class="case"><input type="checkbox" name="image"' +
      (oui(m.image) ? " checked" : "") +
      '> <span>J\'accepte d\'apparaître sur des photos publiées sur le site de la MDL. Je peux changer d\'avis à tout moment.</span></label><p class="note">Moins de 18 ans : il faut aussi l\'accord écrit d\'un parent. Sans lui, aucune photo où l\'on te reconnaît n\'est publiée.</p><button class="bouton bouton--petit" type="submit" style="margin-top:10px">Enregistrer</button><div class="retour"></div></form></section>' +
      ((d.responsable || []).length
        ? '<section class="bloc"><h2>Espace responsable de club</h2><p>Tu es responsable de : ' +
          d.responsable
            .map(function (c) {
              return '<a href="' + lien("/clubs/" + c) + '">' + esc(c) + "</a>";
            })
            .join(", ") +
          '.</p><p>Dans l’<a href="/bureau/">Espace élus</a>, tu modifies la page de ton club, tu publies des actualités et tu vois tes inscrits. Tu n’as pas encore d’accès ? Demande-le via le <a href="' +
          lien("/aide/contacts") +
          '">formulaire de contact</a>.</p></section>'
        : "") +
      relierAchats() +
      '</div><p style="margin-top:32px"><button class="bouton bouton--secondaire" type="button" data-deconnexion>Se déconnecter</button> ' +
      BOUTON_PARTOUT +
      "</p>"
    );
  }
  function dateArchive(v) {
    var m = String(v || "").match(/^(\d{4})-(\d{2})/);
    return m ? MOIS_ABR[Number(m[2]) - 1] + " " + m[1] : String(v || "");
  }
  function brancherTableauDeBord(tb, d) {
    var versVotes = tb.querySelector("[data-vers-votes]");
    if (versVotes)
      versVotes.addEventListener("click", function (e) {
        e.preventDefault();
        tb.querySelector("#votes").scrollIntoView({ behavior: "smooth" });
      });
    tb.querySelector("[data-deconnexion]").addEventListener("click", deconnexion);
    tb.querySelector("[data-deconnexion-partout]").addEventListener("click", function () {
      var b = this;
      b.disabled = true;
      api("logout-all", { token: session().token })
        .then(function () {
          oublierSession();
        })
        .catch(function (err) {
          b.disabled = false;
          alertDouce(b.parentNode, err.message);
        });
    });
    tb.querySelectorAll("[data-qr]").forEach(dessinerQr);
    brancherCarnet(tb);
    var s0 = session();
    tb.querySelectorAll("[data-pdf]").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = b.getAttribute("data-pdf").split("|"),
          texte = b.textContent;
        b.disabled = true;
        b.textContent = "Téléchargement…";
        api("pdf", { token: s0.token, type: t[0], commande: t[1], item: t[2] })
          .then(function (r) {
            var octets = atob(r.pdf),
              tab = new Uint8Array(octets.length);
            for (var i = 0; i < octets.length; i++) tab[i] = octets.charCodeAt(i);
            var url = URL.createObjectURL(new Blob([tab], { type: "application/pdf" }));
            var a = document.createElement("a");
            a.href = url;
            a.download = r.nom || "billet.pdf";
            document.body.appendChild(a);
            a.click();
            a.remove();
            b.textContent = texte;
            b.disabled = false;
          })
          .catch(function (err) {
            b.textContent = texte;
            b.disabled = false;
            alertDouce(b.parentNode, err.message);
          });
      });
    });
    var s = session();
    brancherRelier(tb, s);
    var rej = tb.querySelector("[data-rejoindre]");
    if (!rej) return; // espace limité : ni clubs, ni votes, ni réglages
    rej.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = rej.querySelector("select").value;
      if (!v) return;
      api("join-club", { token: s.token, club: v })
        .then(function () {
          naviguer("/mon-espace", true);
        })
        .catch(function (err) {
          alertDouce(rej, err.message);
        });
    });
    var inf = tb.querySelector("[data-infos]");
    inf.addEventListener("submit", function (e) {
      e.preventDefault();
      var r = inf.querySelector(".retour");
      api("update-infos", {
        token: s.token,
        classe: inf.querySelector("#ma-classe").value,
        newsletter: inf.querySelector("[name=newsletter]").checked,
        image: inf.querySelector("[name=image]").checked
      })
        .then(function () {
          r.innerHTML = '<p class="note">Enregistré. Une classe modifiée sera revérifiée.</p>';
        })
        .catch(function (err) {
          r.innerHTML = '<p class="message message--erreur">' + esc(err.message) + "</p>";
        });
    });
    tb.querySelectorAll("[data-vote]").forEach(function (f) {
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var choix = Array.prototype.map.call(f.querySelectorAll("input:checked"), function (i) {
          return i.value;
        });
        var v = (d.votes || []).filter(function (x) {
          return x.id === f.getAttribute("data-vote");
        })[0];
        if (!choix.length || choix.length > Number(v.max)) {
          f.querySelector(".retour").innerHTML =
            '<p class="message message--erreur">Choisis entre 1 et ' + esc(v.max) + " options.</p>";
          return;
        }
        api("vote", { token: s.token, scrutin: v.id, choix: choix })
          .then(function () {
            naviguer("/mon-espace", true);
          })
          .catch(function (err) {
            var r = f.querySelector(".retour");
            if (err.code === "reconnexion") {
              r.innerHTML =
                '<p class="message message--erreur">' +
                esc(err.message) +
                '</p><p><button class="bouton bouton--petit" type="button">Recevoir un code</button></p>';
              r.querySelector("button").addEventListener("click", function () {
                deconnexion("/mon-espace#votes");
              });
              return;
            }
            r.innerHTML = '<p class="message message--erreur">' + esc(err.message) + "</p>";
          });
      });
    });
  }
  function brancherCarnet(racine) {
    var c = racine.querySelector("[data-carnet]");
    if (!c) return;
    var piste = c.querySelector(".carnet__piste"),
      cartes = piste.children,
      points = c.querySelectorAll("[data-carnet-point]");
    function pas() {
      return cartes[1] ? cartes[1].offsetLeft - cartes[0].offsetLeft : piste.clientWidth || 1;
    }
    function actuel() {
      return Math.round(piste.scrollLeft / pas());
    }
    function aller(i) {
      i = Math.max(0, Math.min(cartes.length - 1, i));
      piste.scrollTo({ left: i * pas(), behavior: "smooth" });
    }
    piste.addEventListener(
      "scroll",
      function () {
        var i = actuel();
        points.forEach(function (p, k) {
          if (k === i) p.setAttribute("aria-current", "true");
          else p.removeAttribute("aria-current");
        });
      },
      { passive: true }
    );
    points.forEach(function (p) {
      p.addEventListener("click", function () {
        aller(Number(p.getAttribute("data-carnet-point")));
      });
    });
    var pr = c.querySelector("[data-carnet-prec]"),
      su = c.querySelector("[data-carnet-suiv]");
    if (pr)
      pr.addEventListener("click", function () {
        aller(actuel() - 1);
      });
    if (su)
      su.addEventListener("click", function () {
        aller(actuel() + 1);
      });
    piste.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        aller(actuel() + 1);
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        aller(actuel() - 1);
      }
    });
  }
  function alertDouce(noeud, texte) {
    var p = document.createElement("p");
    p.className = "note";
    p.textContent = texte;
    noeud.appendChild(p);
  }
  /* Déconnexion : la session est supprimée côté serveur, puis oubliée par le navigateur.
     retour : page où revenir après la prochaine connexion. */
  function deconnexion(retour) {
    var s = session();
    if (s) api("logout", { token: s.token }).catch(function () {});
    oublierSession(retour);
  }
  function oublierSession(retour) {
    garderSession(null);
    ACCES = null;
    naviguer(typeof retour === "string" ? "/mon-espace?retour=" + encodeURIComponent(retour) : "/mon-espace", true);
  }
  function dessinerQr(n) {
    var texte = n.getAttribute("data-qr");
    try {
      n.innerHTML = window.MDL_QR.svg(texte);
    } catch (e) {
      n.classList.add("qr--texte");
      n.textContent = texte;
    }
  }

  /* ================================================================ Routeur */
  function cheminCourant() {
    var p;
    try {
      p = decodeURIComponent(location.pathname);
    } catch (e) {
      p = "/adresse-invalide"; // « % » mal formé dans un lien abîmé : page introuvable, pas une page blanche
    }
    if (p.indexOf(BASE) === 0) p = "/" + p.slice(BASE.length);
    p = p.replace(/\/index\.html$/, "/").replace(/\/+$/, "");
    return p || "/";
  }
  function route(chemin) {
    var s = chemin.split("/").filter(Boolean);
    var a = s[0] || "",
      b = s[1],
      c = s[2];
    switch (a) {
      case "":
        return pageAccueil();
      case "la-mdl":
        if (b === "qui-fait-quoi") {
          history.replaceState(null, "", lien("/la-mdl#s-la-mdl-et-le-cvl"));
          return pageRubrique("la-mdl", "la-mdl");
        }
        return pageRubrique("la-mdl", b || "la-mdl");
      case "actualites":
        if (!b) return pageActualites();
        if (b === "agenda") return pageAgenda();
        if (b === "lettre") {
          history.replaceState(null, "", lien("/actualites/newsletter"));
          b = "newsletter";
        }
        if (b === "newsletter")
          return pageTexte(pageNewsletter(), [
            ["/actualites", "Actualités"],
            ["", nomNewsletter()]
          ]);
        return pageArticle(b);
      case "evenements":
        return b ? pageEvenement(b) : pageEvenements();
      case "clubs":
        if (!b) return pageClubs();
        if (b === "emploi-du-temps") return pageEmploiDuTemps();
        if (b === "en-sommeil") return pageSommeil();
        return pageClub(b, c);
      case "sengager":
        return pageRubrique("sengager", b || "sengager");
      case "archives":
        if (b && /^annee-/.test(b)) return pageAnnee(b.slice(6));
        return pageRubrique("archives", b || "archives") || pageArchives(b);
      case "aide":
        if (!b) return pageFaq();
        if (b === "contacts") return pageContacts();
        return pageRubrique("aide", b);
      case "mon-espace":
        return pageEspace();
      case "suivi":
        return pageSuivi();
      case "plan-du-site":
        return pagePlanDuSite();
      case "adherer":
      case "presse":
      case "mentions-legales":
      case "confidentialite":
      case "accessibilite":
        if (s.length > 1) return null;
        var p = pageDe(a);
        return p ? pageTexte(p, [["", p.titre]]) : null;
    }
    return null;
  }
  /** surPlace : la même page redessinée avec un contenu plus récent (ni animation, ni retour en haut). */
  function afficher(surPlace) {
    surPlace = surPlace === true;
    var chemin = cheminCourant();
    var main = document.getElementById("contenu");
    var hauteur = window.scrollY;
    var html;
    try {
      html = route(chemin);
    } catch (e) {
      console.error(e);
      html = "<div class=\"conteneur section\"><h1>Oups</h1><p>Cette page n'a pas pu s'afficher.</p></div>";
    }
    main.innerHTML = html || page404();
    remplirWidgets(main);
    brancherActualites(main);
    brancherAgenda(main);
    brancherClubs(main);
    brancherFaq(main);
    brancherEspace(main);
    brancherReserve(main);
    brancherSuivi(main);
    if (!surPlace) animer(main);
    var cp = main.querySelector("[data-copier]");
    if (cp)
      cp.addEventListener("click", function () {
        try {
          navigator.clipboard.writeText(location.href);
          cp.textContent = "Lien copié";
        } catch (e) {}
      });
    var vid = main.querySelector("[data-video]");
    if (vid) vid.addEventListener("click", ouvrirVideo);
    marquerActif(chemin);
    if (window.fermerMenus) window.fermerMenus();
    if (surPlace) {
      window.scrollTo(0, hauteur);
      return;
    }
    fermerTiroir();
    compter();
    main.focus({ preventScroll: true });
    if (!location.hash || !allerA(location.hash.slice(1))) window.scrollTo(0, 0);
  }
  /** Fait défiler jusqu'à une partie de la page et y place le clavier. */
  function allerA(id, doux) {
    try {
      id = decodeURIComponent(id);
    } catch (e) {
      /* ancre abîmée : utilisée telle quelle */
    }
    var n = document.getElementById(id);
    if (!n) return false;
    n.scrollIntoView({ behavior: doux && !REDUIT ? "smooth" : "auto" });
    if (!n.hasAttribute("tabindex")) n.setAttribute("tabindex", "-1");
    n.focus({ preventScroll: true });
    return true;
  }
  function naviguer(url, remplacer) {
    if (remplacer) history.replaceState(null, "", lien(url));
    else history.pushState(null, "", lien(url));
    afficher();
  }
  function ouvrirVideo() {
    var m = document.createElement("div");
    m.className = "modale";
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-modal", "true");
    m.setAttribute("aria-label", "La MDL en 3 minutes");
    m.innerHTML =
      '<div class="modale__boite"><button class="modale__fermer" type="button">Fermer ×</button>' +
      WIDGETS.video().replace('loading="lazy"', "") +
      "</div>";
    var avant = document.activeElement;
    var fermer = function () {
      m.remove();
      isoler(false);
      if (avant && avant.focus) avant.focus();
      document.removeEventListener("keydown", esc_);
    };
    var esc_ = function (e) {
      if (e.key === "Escape") fermer();
    };
    m.addEventListener("click", function (e) {
      if (e.target === m) fermer();
    });
    m.querySelector("button").addEventListener("click", fermer);
    document.addEventListener("keydown", esc_);
    document.body.appendChild(m);
    isoler(true);
    m.querySelector("button").focus();
  }
  function compter() {
    if (!CONFIG.GOATCOUNTER || APERCU) return;
    try {
      navigator.sendBeacon(
        CONFIG.GOATCOUNTER + "?p=" + encodeURIComponent(cheminCourant()) + "&r=" + encodeURIComponent(document.referrer)
      );
    } catch (e) {}
  }
  document.addEventListener("click", function (e) {
    var ics = e.target.closest("[data-ics]");
    if (ics) return telechargerIcs(ics.getAttribute("data-ics"));
    var a = e.target.closest("a");
    if (
      e.defaultPrevented ||
      !a ||
      a.target === "_blank" ||
      a.hasAttribute("download") ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.button !== 0
    )
      return;
    var href = a.getAttribute("href");
    if (!href || (/^(mailto:|tel:|https?:)/.test(href) && a.origin !== location.origin)) return;
    if (a.origin !== location.origin) return;
    if (/\.(pdf|png|jpe?g|svg|json|zip)$/i.test(a.pathname)) return;
    e.preventDefault();
    /* « #partie » : à cause de <base href="/">, le navigateur partirait vers l'accueil. On reste sur la page. */
    if (href.charAt(0) === "#") {
      if (allerA(href.slice(1), true)) history.replaceState(null, "", location.pathname + location.search + href);
      return;
    }
    if (a.pathname === location.pathname && a.search === location.search && a.hash) {
      allerA(a.hash.slice(1), true);
      history.replaceState(null, "", a.href);
      return;
    }
    history.pushState(null, "", a.href);
    afficher();
  });
  window.addEventListener("popstate", afficher);

  /* ================================================================ Démarrage */
  /* Message de l'écran de chargement : celui du Google Sheet s'il est déjà connu (visite précédente) */
  (function () {
    var t = document.querySelector(".chargement__texte"),
      c = stockage(CLE_CACHE);
    var r =
      c &&
      c.d &&
      (c.d.reglages || []).filter(function (x) {
        return x.cle === "chargement_texte";
      })[0];
    if (t && r && r.valeur) t.textContent = r.valeur;
  })();
  chargerContenu()
    .then(function (d) {
      DATA = avecApercu(d);
      rendreEntete();
      afficher();
      bandeauApercu();
    })
    .catch(function () {
      document.getElementById("contenu").innerHTML =
        '<div class="conteneur section"><h1>Maison des Lycéens</h1><p>Le site n\'a pas pu se charger. ' +
        'Vérifie ta connexion internet, puis <a href="">recharge la page</a>. Si le problème continue, écris à mdl.llg.contact@gmail.com.</p></div>';
    });
})();
