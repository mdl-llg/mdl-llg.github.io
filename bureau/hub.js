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
  var fenetre = document.getElementById("fenetre");

  var etat = { moi: null, schema: null, annee: "", statuts: [], site: "" };

  var MODULES = [
    ["accueil", "Accueil", "⌂"],
    ["merch", "Pulls et T-shirts", "◈"],
    ["tresorerie", "Trésorerie", "€"],
    ["helloasso", "HelloAsso", "♥"],
    ["adherents", "Adhérents", "◉"],
    ["evenements", "Événements", "★"],
    ["clubs", "Clubs et pôles", "♣"],
    ["actualites", "Actualités et agenda", "✎"],
    ["bureau", "Bureau", "▤"],
    ["guide", "Guide", "?"],
    ["site", "Édition du site", "◧"],
    ["acces", "Accès", "⚿"],
    ["reglages", "Réglages", "⚙"]
  ];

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

  function message(texte, type) {
    var zone = document.getElementById("messages");
    var p = document.createElement("p");
    p.className = "message message--" + (type || "info");
    p.textContent = texte;
    zone.appendChild(p);
    setTimeout(
      function () {
        p.remove();
      },
      type === "erreur" ? 7000 : 3500
    );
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

  function api(action, donnees) {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(URL_HUB)) {
      return Promise.reject(new Error("Le hub n'est pas encore relié à son programme (bureau/config.js)."));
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
      '<img src="/assets/img/logo-bleu.png" alt="MDL Louis-le-Grand" class="connexion__logo">' +
      '<h1 class="crochets">Hub des élus</h1>' +
      (info ? '<p class="note">' + esc(info) + "</p>" : "") +
      '<form id="f-mail" class="pile"><label>Ton adresse mail<input type="email" name="email" autocomplete="email" required></label>' +
      '<button class="bouton">Recevoir un code</button></form>' +
      '<form id="f-code" class="pile" hidden><p>Si cette adresse a accès au hub, un code vient d’y être envoyé.</p>' +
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
      api("code-verif", { email: email, code: ev.target.code.value })
        .then(function (r) {
          garderJeton(r.token);
          demarrer();
        })
        .catch(echec);
    });
    $("#autre-mail").addEventListener("click", function () {
      $("#f-mail").hidden = false;
      $("#f-code").hidden = true;
    });
  }

  function deconnecter() {
    api("deconnexion", {}).catch(function () {});
    garderJeton("");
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
    api("moi")
      .then(function (r) {
        etat.moi = r.moi;
        etat.annee = r.annee;
        etat.statuts = r.statuts;
        etat.site = r.site;
        etat.schema = null;
        cadre();
        route();
      })
      .catch(function (e) {
        if (e.code !== "session") ecranConnexion(e.message);
      });
  }

  /* ------------------------------------------------------------------ cadre et navigation */

  function cadre() {
    var m = etat.moi;
    var liens = MODULES.filter(function (x) {
      return peut(x[0], "voir");
    })
      .map(function (x) {
        return (
          '<a href="#/' +
          x[0] +
          '" data-module="' +
          x[0] +
          '"><span aria-hidden="true">' +
          x[2] +
          "</span> " +
          esc(x[1]) +
          "</a>"
        );
      })
      .join("");
    if (m.role === "admin")
      liens += '<a href="#/etat" data-module="etat"><span aria-hidden="true">♺</span> État du hub</a>';
    app.innerHTML =
      (m.comme
        ? '<div class="bandeau-comme">Tu vois le hub comme <strong>' +
          esc(m.email) +
          "</strong> (" +
          esc(m.role) +
          '), en lecture seule. <button class="lien" id="quitter-comme">Revenir à moi</button></div>'
        : "") +
      '<header class="entete"><button class="entete__menu" id="ouvrir-menu" aria-label="Menu" aria-expanded="false">☰</button>' +
      '<a href="#/accueil" class="entete__marque"><img src="/assets/img/logo-blanc.png" alt=""><span>Hub des élus</span></a>' +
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

  function vue(html) {
    var v = $("#vue");
    v.innerHTML = html;
    v.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return v;
  }
  function attente() {
    vue('<p class="chargement">Chargement…</p>');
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

  function route() {
    if (!etat.moi) return;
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
    fermerFenetre();
    attente();
    try {
      f(parts.slice(1));
    } catch (e) {
      echec(e);
    }
  }

  /* ------------------------------------------------------------------ fenêtre (formulaires) */

  function ouvrirFenetre(html) {
    fenetre.innerHTML =
      '<div class="fenetre__fond" data-fermer></div><div class="fenetre__boite" role="dialog" aria-modal="true">' +
      '<button class="fenetre__fermer" data-fermer aria-label="Fermer">×</button>' +
      html +
      "</div>";
    fenetre.hidden = false;
    document.body.classList.add("sans-defilement");
    $$("[data-fermer]", fenetre).forEach(function (b) {
      b.addEventListener("click", fermerFenetre);
    });
    var champ = $("input, select, textarea", fenetre);
    if (champ) champ.focus();
    return $(".fenetre__boite", fenetre);
  }
  function fermerFenetre() {
    fenetre.hidden = true;
    fenetre.innerHTML = "";
    document.body.classList.remove("sans-defilement");
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !fenetre.hidden) fermerFenetre();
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

  function barres(points, options) {
    options = options || {};
    if (!points || !points.length) return '<p class="note">Pas encore de données.</p>';
    var max = Math.max.apply(
      null,
      points
        .map(function (p) {
          return Number(p.y) || 0;
        })
        .concat([1])
    );
    var l = 36;
    var largeur = Math.max(320, points.length * l);
    var h = 150;
    var s =
      '<svg class="graphique" viewBox="0 0 ' +
      largeur +
      " " +
      (h + 34) +
      '" role="img" aria-label="' +
      esc(options.titre || "") +
      '">';
    points.forEach(function (p, i) {
      var v = Number(p.y) || 0;
      var hh = Math.round((v / max) * h);
      var x = i * l + 6;
      s += '<rect x="' + x + '" y="' + (h - hh + 14) + '" width="' + (l - 12) + '" height="' + hh + '" rx="3"></rect>';
      s +=
        '<text x="' +
        (x + (l - 12) / 2) +
        '" y="' +
        (h - hh + 10) +
        '" class="graphique__valeur">' +
        esc(v) +
        "</text>";
      s +=
        '<text x="' +
        (x + (l - 12) / 2) +
        '" y="' +
        (h + 30) +
        '" class="graphique__legende">' +
        esc(String(p.x).slice(-5)) +
        "</text>";
    });
    return s + "</svg>";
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
    if (etat.schema) return Promise.resolve(etat.schema);
    return api("schema").then(function (r) {
      etat.schema = {};
      r.onglets.forEach(function (o) {
        etat.schema[o.cle] = o;
      });
      return etat.schema;
    });
  }

  function champ(c, v) {
    var id = "c-" + c.cle;
    var lab =
      '<label for="' + id + '">' + esc(c.titre) + (c.requis ? ' <span class="requis">*</span>' : "") + "</label>";
    var aide = c.aide ? "<small>" + esc(c.aide) + "</small>" : "";
    var val = v == null ? "" : String(v);
    var attr = ' id="' + id + '" name="' + esc(c.cle) + '"' + (c.requis ? " required" : "");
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
    if (c.type === "long" || c.grand) entree = "<textarea" + attr + ' rows="5">' + esc(val) + "</textarea>";
    else if (c.choix && c.choix.length)
      entree =
        "<select" +
        attr +
        '><option value=""></option>' +
        c.choix
          .map(function (x) {
            return "<option" + (x === val ? " selected" : "") + ">" + esc(x) + "</option>";
          })
          .join("") +
        (val && c.choix.indexOf(val) < 0 ? "<option selected>" + esc(val) + "</option>" : "") +
        "</select>";
    else {
      var type =
        {
          date: "date",
          heure: "time",
          dateheure: "datetime-local",
          nombre: "number",
          euros: "number",
          ordre: "number",
          email: "email",
          lien: "url",
          photo: "url",
          image: "url"
        }[c.type] || "text";
      if (type === "date") val = val.slice(0, 10);
      if (type === "datetime-local") val = val.slice(0, 16);
      entree =
        '<input type="' +
        type +
        '"' +
        attr +
        ' value="' +
        esc(val) +
        '"' +
        (type === "number" ? ' step="any"' : "") +
        ">";
      if ((c.type === "photo" || c.type === "image") && peut("site", "creer"))
        entree +=
          '<input type="file" accept="image/jpeg,image/png,image/webp" class="televerser" data-pour="' + id + '">';
    }
    return '<div class="champ">' + lab + entree + aide + "</div>";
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
        if (fichier.size > 4 * 1024 * 1024) return message("Photo trop lourde (4 Mo au plus).", "erreur");
        var lecteur = new FileReader();
        lecteur.onload = function () {
          message("Envoi de la photo…");
          api("photo", { type: fichier.type, nom: fichier.name, donnees: lecteur.result })
            .then(function (r) {
              document.getElementById(f.getAttribute("data-pour")).value = r.url;
              message("Photo envoyée.", "ok");
            })
            .catch(echec);
        };
        lecteur.readAsDataURL(fichier);
      });
    });
  }

  /** Formulaire d'une ligne (nouvelle si ligne vide). apres() est appelé une fois enregistré. */
  function formulaireLigne(def, ligne, apres, valeursInitiales) {
    var nouvelle = !ligne;
    var cols = def.cols.filter(function (c) {
      return !(def.reglages && c.cle === "cle") && c.type !== "auto";
    });
    var html =
      "<h2>" +
      esc(nouvelle ? "Ajouter" : "Modifier") +
      " · " +
      esc(def.nom) +
      "</h2>" +
      (def.reglages && ligne ? '<p class="note">' + esc(ligne.aide || "") + "</p>" : "") +
      '<form class="pile formulaire">' +
      cols
        .map(function (c) {
          if (def.reglages && c.cle === "aide") return "";
          var v = ligne ? ligne[c.cle] : valeursInitiales ? valeursInitiales[c.cle] : "";
          return champ(def.reglages && c.cle === "valeur" ? Object.assign({}, c, { titre: ligne.cle }) : c, v);
        })
        .join("") +
      '<div class="actions"><button class="bouton">Enregistrer</button>' +
      (!nouvelle && def.actions.indexOf("supprimer") >= 0 && !def.reglages
        ? '<button type="button" class="bouton bouton--danger" data-suppr>Supprimer</button>'
        : "") +
      (!nouvelle ? '<button type="button" class="lien" data-histo>Versions précédentes</button>' : "") +
      '</div></form><div class="historique"></div>';
    var boite = ouvrirFenetre(html);
    brancherPhotos(boite);
    var form = $("form", boite);
    if (def.public && !peut(def.module, "valider") && form.elements.publie) {
      var aide = document.createElement("small");
      aide.textContent = "Ta proposition sera mise en ligne après validation par le bureau.";
      form.elements.publie.closest(".champ").appendChild(aide);
    }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var b = $("button", form);
      b.disabled = true;
      api("enregistrer", {
        onglet: def.cle,
        ligne: ligne ? ligne._ligne : "",
        v: ligne ? ligne._v : "",
        valeurs: lireFormulaire(form, def)
      })
        .then(function (r) {
          fermerFenetre();
          message(r.enAttente ? "Enregistré : en attente de validation." : "Enregistré.", "ok");
          if (apres) apres(r);
        })
        .catch(function (e) {
          b.disabled = false;
          echec(e);
        });
    });
    var suppr = $("[data-suppr]", boite);
    if (suppr)
      suppr.addEventListener("click", function () {
        if (!window.confirm("Supprimer cette ligne ? Elle restera dans l’historique.")) return;
        api("supprimer", { onglet: def.cle, ligne: ligne._ligne, v: ligne._v })
          .then(function () {
            fermerFenetre();
            message("Supprimé.", "ok");
            if (apres) apres();
          })
          .catch(echec);
      });
    var histo = $("[data-histo]", boite);
    if (histo)
      histo.addEventListener("click", function () {
        api("historique", { onglet: def.cle, ref: ligne[def.principal] })
          .then(function (r) {
            $(".historique", boite).innerHTML = r.versions.length
              ? '<h3>Versions précédentes</h3><ul class="liste">' +
                r.versions
                  .map(function (x) {
                    return (
                      "<li><span>" +
                      date(x.date) +
                      " · " +
                      esc(x.par) +
                      "</span>" +
                      (x.avant
                        ? ' <button class="lien" data-restaurer="' + x.id + '">Revenir à l’état d’avant</button>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul>"
              : '<p class="note">Aucune modification faite depuis le hub.</p>';
            $$("[data-restaurer]", boite).forEach(function (b) {
              b.addEventListener("click", function () {
                api("restaurer", { id: b.getAttribute("data-restaurer") })
                  .then(function () {
                    fermerFenetre();
                    message("Version restaurée.", "ok");
                    if (apres) apres();
                  })
                  .catch(echec);
              });
            });
          })
          .catch(echec);
      });
  }

  function resume(def, o) {
    var cols = def.cols
      .filter(function (c) {
        return !c.avance && c.type !== "long" && c.cle !== def.principal && c.type !== "photo" && c.type !== "image";
      })
      .slice(0, 3);
    return cols
      .map(function (c) {
        var v = o[c.cle];
        if (v === "" || v == null) return "";
        if (c.type === "case" || c.cle === "publie") v = vrai(v) ? "✓ " + c.titre : "";
        else if (c.type === "euros") v = euros(v);
        else if (c.type === "date" || c.type === "dateheure") v = date(v);
        return v ? "<span>" + esc(v) + "</span>" : "";
      })
      .join("");
  }

  /**
   * Tableau générique d'un onglet : recherche, ajout, modification, export, ordre par glisser-déposer.
   * options : { titre, filtre(o), apres(), initiales, contexte }
   */
  function tableau(cle, cible, options) {
    options = options || {};
    return chargerSchema().then(function (schema) {
      var def = schema[cle];
      if (!def) {
        cible.innerHTML = '<p class="note">Cet onglet ne fait pas partie de ton accès.</p>';
        return;
      }
      return api("lister", { onglet: cle }).then(function (r) {
        var lignes = options.filtre ? r.lignes.filter(options.filtre) : r.lignes;
        var ordre = def.cols.filter(function (c) {
          return c.type === "ordre";
        })[0];
        if (ordre)
          lignes.sort(function (a, b) {
            return (Number(a[ordre.cle]) || 0) - (Number(b[ordre.cle]) || 0);
          });
        var peutCreer = def.actions.indexOf("creer") >= 0 && !def.reglages;
        var peutModifier = def.actions.indexOf("modifier") >= 0;
        cible.innerHTML =
          '<div class="tableau">' +
          '<div class="tableau__barre"><input type="search" placeholder="Rechercher" aria-label="Rechercher dans ' +
          esc(def.nom) +
          '">' +
          (peutCreer ? '<button class="bouton" data-ajouter>+ Ajouter</button>' : "") +
          (def.actions.indexOf("exporter") >= 0
            ? '<button class="bouton bouton--clair" data-exporter>Exporter</button>'
            : "") +
          "</div>" +
          (def.aide ? '<p class="note">' + esc(def.aide) + "</p>" : "") +
          '<ul class="lignes"' +
          (ordre && peutModifier ? " data-ordre" : "") +
          ">" +
          (lignes.length
            ? lignes
                .map(function (o) {
                  var nom = def.reglages ? o.cle : o[def.principal] || o.titre || o.nom || "(sans titre)";
                  var enAttente =
                    def.public &&
                    def.cols.some(function (c) {
                      return c.cle === "publie";
                    }) &&
                    !vrai(o.publie);
                  return (
                    '<li class="ligne' +
                    (enAttente ? " ligne--attente" : "") +
                    '" data-ligne="' +
                    o._ligne +
                    '"' +
                    (ordre && peutModifier ? ' draggable="true"' : "") +
                    '><button class="ligne__bouton"' +
                    (peutModifier ? "" : " disabled") +
                    "><strong>" +
                    esc(def.reglages ? o.aide || o.cle : nom) +
                    "</strong>" +
                    (def.reglages ? "<span>" + esc(o.valeur) + "</span>" : resume(def, o)) +
                    (enAttente ? '<em class="pastille">hors ligne</em>' : "") +
                    "</button></li>"
                  );
                })
                .join("")
            : '<li class="vide">Rien pour l’instant.</li>') +
          "</ul></div>";
        var recharger = function () {
          tableau(cle, cible, options);
          if (options.apres) options.apres();
        };
        $$(".ligne__bouton", cible).forEach(function (b) {
          b.addEventListener("click", function () {
            var n = Number(b.parentNode.getAttribute("data-ligne"));
            var o = r.lignes.filter(function (x) {
              return x._ligne === n;
            })[0];
            formulaireLigne(def, o, recharger);
          });
        });
        var ajouter = $("[data-ajouter]", cible);
        if (ajouter)
          ajouter.addEventListener("click", function () {
            formulaireLigne(def, null, recharger, options.initiales);
          });
        var exp = $("[data-exporter]", cible);
        if (exp)
          exp.addEventListener("click", function () {
            exporter(cle);
          });
        $("input[type=search]", cible).addEventListener("input", function () {
          var q = this.value.toLowerCase();
          $$(".ligne", cible).forEach(function (li) {
            li.hidden = q && li.textContent.toLowerCase().indexOf(q) < 0;
          });
        });
        if (ordre && peutModifier) glisser($(".lignes", cible), cle);
      });
    });
  }

  function glisser(liste, cle) {
    var tenu = null;
    liste.addEventListener("dragstart", function (e) {
      tenu = e.target.closest(".ligne");
      if (tenu) tenu.classList.add("ligne--tenue");
    });
    liste.addEventListener("dragover", function (e) {
      e.preventDefault();
      var sur = e.target.closest(".ligne");
      if (!tenu || !sur || sur === tenu) return;
      var r = sur.getBoundingClientRect();
      liste.insertBefore(tenu, e.clientY > r.top + r.height / 2 ? sur.nextSibling : sur);
    });
    liste.addEventListener("dragend", function () {
      if (!tenu) return;
      tenu.classList.remove("ligne--tenue");
      tenu = null;
      api("reordonner", {
        onglet: cle,
        lignes: $$(".ligne", liste).map(function (li) {
          return Number(li.getAttribute("data-ligne"));
        })
      })
        .then(function () {
          message("Ordre enregistré.", "ok");
        })
        .catch(echec);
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
            (r.graphique
              ? '<section class="bloc"><h2>' +
                esc(r.graphique.titre) +
                "</h2>" +
                barres(r.graphique.points, { titre: r.graphique.titre }) +
                "</section>"
              : "") +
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

  /* ================================================================== Merch */

  var anneePulls = "";

  ROUTES.merch = function (p) {
    if (p[0] === "encaissements") return pageEncaissements();
    if (p[0] === "rattacher") return pageRattacher();
    if (p[0] === "stats") return pageStatsMerch();
    if (p[0] === "produits" || p[0] === "codes")
      return pageOnglets(
        "Pulls et T-shirts",
        "merch",
        [
          [
            "produits",
            "Produits",
            null,
            function (z) {
              tableau("_produits", z).catch(echec);
            }
          ],
          [
            "codes",
            "Codes promo",
            function () {
              return voit("boursier");
            },
            function (z) {
              tableau("_codes_promo", z).catch(echec);
            }
          ]
        ],
        p[0],
        '<p><a href="#/merch">← Pulls et T-shirts</a></p>'
      );
    if (p[0]) return pageGroupe(p[0]);
    var demande = {};
    if (anneePulls) demande.annee = anneePulls;
    api("merch", demande)
      .then(function (r) {
        var four = r.fournisseur;
        var filtre =
          '<select id="filtre-statut" aria-label="Filtrer par étape"><option value="">Toutes les étapes</option>' +
          r.statuts
            .map(function (s) {
              return "<option>" + esc(s) + "</option>";
            })
            .join("") +
          '<option value="retard">En retard</option></select>';
        var actions =
          (peut("merch", "modifier") && voit("nominatif") && !four
            ? '<button class="bouton bouton--clair" id="regrouper">Regrouper maintenant</button> '
            : "") +
          (peut("merch", "creer") ? '<button class="bouton" id="nouveau-groupe">+ Commande groupée</button>' : "");
        var liens = four
          ? ""
          : '<nav class="onglets"><a href="#/merch" aria-current="page">Commandes groupées</a>' +
            (r.aRattacher !== undefined ? '<a href="#/merch/rattacher">À rattacher (' + r.aRattacher + ")</a>" : "") +
            (voit("nominatif") ? '<a href="#/merch/encaissements">Encaissements</a>' : "") +
            '<a href="#/merch/stats">Statistiques</a><a href="#/merch/produits">Produits et codes</a></nav>';
        var v = vue(
          titre(four ? "Vos commandes" : "Pulls et T-shirts", actions) +
            liens +
            (four
              ? ""
              : '<p class="note">Chaque heure, les achats HelloAsso sont réunis tout seuls par classe ou par club, d’après le nom du produit et de la boutique.</p>') +
            '<div class="barre">' +
            choixAnnee("annee-pulls", r.annees, r.annee) +
            " " +
            filtre +
            ' <input type="search" id="q-groupe" placeholder="Classe ou club" aria-label="Rechercher une commande groupée"></div>' +
            '<ul class="cartes">' +
            (r.groupes.length
              ? r.groupes
                  .map(function (g) {
                    var n = r.statuts.indexOf(g.statut) + 1;
                    return (
                      '<li class="carte' +
                      (g.retarde ? " carte--retard" : "") +
                      '" data-statut="' +
                      esc(g.statut) +
                      '" data-retard="' +
                      (g.retarde ? 1 : 0) +
                      '"><a href="#/merch/' +
                      encodeURIComponent(g.id) +
                      '">' +
                      "<strong>" +
                      esc(g.nom) +
                      "</strong>" +
                      etapesSvg(n, r.statuts.length, g.retarde) +
                      "<span>" +
                      esc(g.statut) +
                      (g.retarde ? " · en retard" : "") +
                      " · depuis " +
                      esc(g.jours) +
                      " j</span>" +
                      '<span class="petit">' +
                      esc(g.articles) +
                      " article(s)" +
                      (g.articles < g.minimum && g.statut === "Collecte" ? " · minimum " + g.minimum : "") +
                      (g.montant !== null ? " · " + euros(g.montant) : "") +
                      "</span>" +
                      "</a></li>"
                    );
                  })
                  .join("")
              : '<li class="vide">Aucune commande groupée cette année.</li>') +
            "</ul>"
        );
        var filtrer = function () {
          var s = $("#filtre-statut").value;
          var q = $("#q-groupe").value.toLowerCase();
          $$(".carte", v).forEach(function (c) {
            var ok =
              (!s || (s === "retard" ? c.getAttribute("data-retard") === "1" : c.getAttribute("data-statut") === s)) &&
              (!q || c.textContent.toLowerCase().indexOf(q) >= 0);
            c.hidden = !ok;
          });
        };
        $("#filtre-statut").addEventListener("change", filtrer);
        $("#q-groupe").addEventListener("input", filtrer);
        $("#annee-pulls").addEventListener("change", function () {
          anneePulls = this.value;
          ROUTES.merch([]);
        });
        var re = $("#regrouper");
        if (re)
          re.addEventListener("click", function () {
            re.disabled = true;
            api("merch-regrouper")
              .then(function (x) {
                message(
                  x.rattaches +
                    " article(s) rangé(s), " +
                    x.crees +
                    " commande(s) groupée(s) créée(s)" +
                    (x.restants ? ", " + x.restants + " à rattacher à la main." : "."),
                  "ok"
                );
                ROUTES.merch([]);
              })
              .catch(function (e) {
                re.disabled = false;
                echec(e);
              });
          });
        var b = $("#nouveau-groupe");
        if (b) b.addEventListener("click", formulaireGroupe);
      })
      .catch(echec);
  };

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
        '<div class="champ"><label>Fin de la collecte<input type="date" name="fin_collecte"></label></div>' +
        '<div class="champ"><label>Référent (mail)<input type="email" name="referent" value="' +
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
        var g = r.groupe;
        var four = etat.moi.role === "fournisseur";
        var statuts = etat.statuts;
        var n = statuts.indexOf(g.statut || "Demande");
        var suivant = statuts[n + 1];
        var peutAvancer =
          peut("merch", "modifier") &&
          suivant &&
          (!four || ["BAT", "Production", "Expédiée"].indexOf(suivant) >= 0) &&
          suivant !== "Récupérée";
        var nominatif = !!r.articles;
        var docs =
          '<div class="boutons">' +
          '<button class="bouton bouton--clair" data-doc="fournisseur">Liste pour le fournisseur</button>' +
          (four
            ? ""
            : '<button class="bouton bouton--clair" data-doc="bat">Fiche BAT</button><button class="bouton bouton--clair" data-doc="reception">Bon de réception</button>') +
          (nominatif
            ? '<button class="bouton bouton--clair" data-doc="distribution">Liste de distribution</button>'
            : "") +
          (four
            ? ""
            : '<a class="bouton bouton--clair" target="_blank" rel="noopener" href="https://wa.me/?text=' +
              encodeURIComponent(g.nom + " : " + r.texteEleve + " Suivi : " + etat.site + "/suivi") +
              '">Partager sur WhatsApp</a>') +
          "</div>";
        var v = vue(
          '<p><a href="#/merch">← Toutes les commandes</a></p>' +
            titre(
              g.nom,
              '<span class="pastille' +
                (vrai(g.retarde) ? " pastille--alerte" : "") +
                '">' +
                esc(g.statut || "Demande") +
                (vrai(g.retarde) ? " · en retard" : "") +
                "</span>"
            ) +
            '<section class="bloc"><ol class="frise">' +
            statuts
              .map(function (s, i) {
                var e = r.etapes
                  .filter(function (x) {
                    return x.statut === s;
                  })
                  .pop();
                return (
                  '<li class="' +
                  (i < n ? "faite" : i === n ? "courante" : "") +
                  '"><strong>' +
                  esc(s) +
                  "</strong>" +
                  (e
                    ? '<span class="petit">' + date(e.date) + (e.auteur ? " · " + esc(e.auteur) : "") + "</span>"
                    : "") +
                  "</li>"
                );
              })
              .join("") +
            "</ol>" +
            (four ? "" : '<p class="note">Ce que voient les élèves : « ' + esc(r.texteEleve) + " »</p>") +
            (peutAvancer ? '<button class="bouton" id="avancer">Passer à « ' + esc(suivant) + " »</button>" : "") +
            (peut("merch", "modifier") && !four && g.statut === "Expédiée"
              ? ' <button class="bouton bouton--clair" id="recevoir">Réceptionner le carton</button>'
              : "") +
            "</section>" +
            '<div class="grille"><section class="bloc"><h2>Informations</h2><dl class="infos">' +
            [
              ["Classe ou club", g.cible],
              ["Fournisseur", g.fournisseur],
              ["Couleur", g.couleur],
              ["Broderie", g.broderie],
              ["Fin de collecte", date(g.fin_collecte)],
              ["Arrivée estimée", date(g.arrivee)],
              ["BAT validé", g.bat_valide],
              ["Référent", g.referent],
              ["Remarques", g.notes]
            ]
              .filter(function (x) {
                return x[1];
              })
              .map(function (x) {
                return (
                  "<dt>" +
                  esc(x[0]) +
                  "</dt><dd>" +
                  (x[0].indexOf("Fin") === 0 || x[0].indexOf("Arrivée") === 0 ? x[1] : esc(x[1])) +
                  "</dd>"
                );
              })
              .join("") +
            (g.visuel
              ? '<dt>Visuel</dt><dd><a href="' +
                esc(g.visuel) +
                '" target="_blank" rel="noopener">Ouvrir le BAT</a></dd>'
              : "") +
            "</dl>" +
            (peut("merch", "modifier") && !four
              ? '<button class="lien" id="modifier-groupe">Modifier les informations</button>'
              : "") +
            "</section>" +
            '<section class="bloc"><h2>Production (' +
            r.total +
            " article" +
            (r.total > 1 ? "s" : "") +
            ")</h2>" +
            (r.total < r.minimum
              ? '<p class="alerte alerte--moyenne">Minimum de ' + r.minimum + " articles pas encore atteint.</p>"
              : "") +
            tableProduction(r.production) +
            "</section></div>" +
            '<section class="bloc"><h2>Documents</h2>' +
            docs +
            "</section>" +
            (nominatif
              ? '<section class="bloc"><h2>Distribution</h2><input type="search" id="q-article" placeholder="Nom de l’élève" aria-label="Rechercher un élève"><ul class="liste distribution">' +
                r.articles
                  .map(function (a) {
                    return (
                      '<li><label><input type="checkbox" data-recup="' +
                      a._ligne +
                      '"' +
                      (a.recupere ? " checked" : "") +
                      (peut("merch", "modifier") ? "" : " disabled") +
                      "> <strong>" +
                      esc(a.eleve || a.email) +
                      "</strong> · " +
                      esc([a.produit, a.modele, a.coupe, a.taille].filter(Boolean).join(" · ")) +
                      "</label>" +
                      (a.famille
                        ? ' <span class="pastille">' + esc(a.famille) + "</span>"
                        : a.code_promo
                          ? ' <span class="pastille">code promo</span>'
                          : "") +
                      (a.statut === "Remboursé" ? ' <span class="pastille pastille--alerte">remboursé</span>' : "") +
                      (peut("merch", "modifier")
                        ? ' <button class="lien petit" data-deplacer="' + a._ligne + '">déplacer</button>'
                        : "") +
                      "</li>"
                    );
                  })
                  .join("") +
                "</ul></section>"
              : "") +
            '<div id="guide-merch"></div>'
        );
        fichesGuide("merch:" + (g.statut || "Demande"), $("#guide-merch", v));
        var av = $("#avancer", v);
        if (av)
          av.addEventListener("click", function () {
            formulaireEtape(g, suivant);
          });
        var rec = $("#recevoir", v);
        if (rec)
          rec.addEventListener("click", function () {
            formulaireReception(g, r.production);
          });
        var mod = $("#modifier-groupe", v);
        if (mod)
          mod.addEventListener("click", function () {
            chargerSchema().then(function (s) {
              formulaireLigne(s._groupes, g, function () {
                pageGroupe(id);
              });
            });
          });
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
        $$("[data-deplacer]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            deplacerArticle(b.getAttribute("data-deplacer"), g);
          });
        });
        var q = $("#q-article", v);
        if (q)
          q.addEventListener("input", function () {
            var t = q.value.toLowerCase();
            $$(".distribution li", v).forEach(function (li) {
              li.hidden = t && li.textContent.toLowerCase().indexOf(t) < 0;
            });
          });
        $$("[data-doc]", v).forEach(function (b) {
          b.addEventListener("click", function () {
            documentMerch(b.getAttribute("data-doc"), r);
          });
        });
      })
      .catch(echec);
  }

  /** Corrige un rangement : envoie un article dans une autre commande groupée de la même année. */
  function deplacerArticle(ligne, g) {
    api("merch", { annee: g.annee })
      .then(function (r) {
        var autres = r.groupes.filter(function (x) {
          return x.id !== g.id;
        });
        if (!autres.length) return message("Il n’y a pas d’autre commande groupée cette année.", "erreur");
        var boite = ouvrirFenetre(
          '<h2>Déplacer l’article</h2><form class="pile"><div class="champ"><label>Nouvelle commande groupée<select name="groupe">' +
            autres
              .map(function (x) {
                return '<option value="' + esc(x.id) + '">' + esc(x.nom) + "</option>";
              })
              .join("") +
            '</select></label></div><div class="actions"><button class="bouton">Déplacer</button></div></form>'
        );
        $("form", boite).addEventListener("submit", function (ev) {
          ev.preventDefault();
          api("merch-rattacher", { groupe: ev.target.groupe.value, lignes: [Number(ligne)] })
            .then(function () {
              fermerFenetre();
              message("Article déplacé.", "ok");
              pageGroupe(g.id);
            })
            .catch(echec);
        });
      })
      .catch(echec);
  }

  function tableProduction(prod) {
    if (!prod.length) return '<p class="note">Aucun article rattaché.</p>';
    return (
      '<table class="table"><thead><tr><th>Produit</th><th>Modèle</th><th>Coupe</th><th>Taille</th><th>Qté</th></tr></thead><tbody>' +
      prod
        .map(function (l) {
          return (
            "<tr><td>" +
            esc(l.produit) +
            "</td><td>" +
            esc(l.modele) +
            "</td><td>" +
            esc(l.coupe) +
            "</td><td>" +
            esc(l.taille) +
            "</td><td>" +
            esc(l.quantite) +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>"
    );
  }

  function documentMerch(type, r) {
    var g = r.groupe;
    if (type === "fournisseur")
      return imprimer(
        "Commande « " + g.nom + " » · liste pour le fournisseur",
        "<p>Fournisseur : " +
          esc(g.fournisseur) +
          " · Couleur : " +
          esc(g.couleur) +
          " · Broderie : " +
          esc(g.broderie) +
          "</p>" +
          tableProduction(r.production) +
          "<p><strong>Total : " +
          r.total +
          " article(s)</strong></p>"
      );
    if (type === "bat")
      return imprimer(
        "Bon à tirer · " + g.nom,
        "<p>Classe ou club : " +
          esc(g.cible) +
          "</p><p>Couleur : " +
          esc(g.couleur) +
          "</p><p>Broderie : " +
          esc(g.broderie) +
          "</p><p>Visuel : " +
          esc(g.visuel) +
          "</p>" +
          tableProduction(r.production) +
          '<p class="signature">Bon pour accord, le ……/……/…… · Signature du représentant de la classe :</p><p class="signature">Signature de la MDL :</p>'
      );
    if (type === "reception")
      return imprimer(
        "Bon de réception · " + g.nom,
        '<table class="table"><thead><tr><th>Produit</th><th>Modèle</th><th>Coupe</th><th>Taille</th><th>Attendu</th><th>Reçu</th></tr></thead><tbody>' +
          r.production
            .map(function (l) {
              return (
                "<tr><td>" +
                esc(l.produit) +
                "</td><td>" +
                esc(l.modele) +
                "</td><td>" +
                esc(l.coupe) +
                "</td><td>" +
                esc(l.taille) +
                "</td><td>" +
                esc(l.quantite) +
                '</td><td class="case-vide"></td></tr>'
              );
            })
            .join("") +
          '</tbody></table><p class="signature">Réceptionné le ……/……/…… par :</p>'
      );
    if (type === "distribution")
      return imprimer(
        "Liste de distribution · " + g.nom,
        '<table class="table"><thead><tr><th>Élève</th><th>Article</th><th>Taille</th><th>Récupéré</th><th>Signature</th></tr></thead><tbody>' +
          r.articles
            .filter(function (a) {
              return a.statut !== "Remboursé";
            })
            .sort(function (a, b) {
              return String(a.eleve).localeCompare(String(b.eleve));
            })
            .map(function (a) {
              return (
                "<tr><td>" +
                esc(a.eleve) +
                "</td><td>" +
                esc([a.produit, a.modele, a.coupe].filter(Boolean).join(" · ")) +
                "</td><td>" +
                esc(a.taille) +
                '</td><td class="case-vide">' +
                (a.recupere ? "✓" : "") +
                '</td><td class="case-vide"></td></tr>'
              );
            })
            .join("") +
          '</tbody></table><p class="petit">Document nominatif : à détruire après la distribution.</p>'
      );
  }

  function formulaireEtape(g, suivant) {
    var extra = "";
    if (suivant === "Collecte")
      extra =
        '<div class="champ"><label>Fin de la collecte<input type="date" name="fin_collecte" value="' +
        esc(String(g.fin_collecte || "").slice(0, 10)) +
        '"></label></div>';
    if (suivant === "Production" && !g.bat_valide)
      extra =
        '<div class="champ champ--case"><label><input type="checkbox" name="batValide" required> Le BAT a été validé par la classe et le fournisseur</label></div>';
    if (suivant === "Expédiée")
      extra = '<div class="champ"><label>Arrivée estimée<input type="date" name="arrivee" required></label></div>';
    var boite = ouvrirFenetre(
      "<h2>Passer à « " +
        esc(suivant) +
        ' »</h2><form class="pile">' +
        extra +
        '<div class="champ"><label>Commentaire (facultatif)<textarea name="commentaire" rows="3"></textarea></label></div><div class="actions"><button class="bouton">Confirmer</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target;
      api("merch-statut", {
        id: g.id,
        statut: suivant,
        commentaire: f.commentaire.value,
        fin_collecte: f.fin_collecte ? f.fin_collecte.value : "",
        arrivee: f.arrivee ? f.arrivee.value : "",
        batValide: f.batValide ? f.batValide.checked : false
      })
        .then(function () {
          fermerFenetre();
          message("Étape enregistrée.", "ok");
          pageGroupe(g.id);
        })
        .catch(echec);
    });
  }

  function formulaireReception(g, prod) {
    var boite = ouvrirFenetre(
      '<h2>Réception du carton</h2><form class="pile"><p class="note">Compte les articles reçus. Les écarts seront notés dans l’historique.</p>' +
        prod
          .map(function (l, i) {
            return (
              '<div class="champ champ--ligne"><label for="r' +
              i +
              '">' +
              esc([l.produit, l.modele, l.coupe, l.taille].filter(Boolean).join(" · ")) +
              " (attendu " +
              l.quantite +
              ')</label><input id="r' +
              i +
              '" type="number" min="0" value="' +
              l.quantite +
              '" data-cle="' +
              esc([l.produit, l.modele, l.coupe, l.taille].join(" | ")) +
              '"></div>'
            );
          })
          .join("") +
        '<div class="actions"><button class="bouton">Valider la réception</button></div></form>'
    );
    $("form", boite).addEventListener("submit", function (ev) {
      ev.preventDefault();
      var recu = {};
      $$("[data-cle]", boite).forEach(function (i) {
        recu[i.getAttribute("data-cle")] = i.value;
      });
      api("merch-reception", { id: g.id, recu: recu })
        .then(function (r) {
          fermerFenetre();
          message(
            r.ecarts.length ? "Réception notée avec " + r.ecarts.length + " écart(s)." : "Réception complète.",
            r.ecarts.length ? "erreur" : "ok"
          );
          pageGroupe(g.id);
        })
        .catch(echec);
    });
  }

  function pageRattacher() {
    api("merch-suggestions")
      .then(function (r) {
        var options = function (choisi) {
          return (
            '<option value="">—</option>' +
            r.groupes
              .map(function (g) {
                return (
                  '<option value="' +
                  esc(g.id) +
                  '"' +
                  (g.id === choisi ? " selected" : "") +
                  ">" +
                  esc(g.nom) +
                  "</option>"
                );
              })
              .join("")
          );
        };
        // Une ligne par produit : on choisit une fois pour tous les élèves, et le hub retient le choix.
        var produits = [];
        var connus = {};
        r.articles.forEach(function (a) {
          var k = a.boutique + "|" + a.produit;
          if (!connus[k]) {
            connus[k] = { boutique: a.boutique, produit: a.produit, lignes: [], suggestion: a.suggestion };
            produits.push(connus[k]);
          }
          connus[k].lignes.push(a._ligne);
        });
        var v = vue(
          '<p><a href="#/merch">← Pulls et T-shirts</a></p>' +
            titre("Articles à rattacher") +
            '<p class="note">Ici, seulement les produits dont le nom ne dit ni la classe ni le club. Choisis une fois la commande groupée : les achats suivants du même produit suivront tout seuls.</p>' +
            (produits.length
              ? '<table class="table"><thead><tr><th>Produit</th><th>Articles</th><th>Commande groupée</th></tr></thead><tbody>' +
                produits
                  .map(function (a, i) {
                    return (
                      "<tr><td>" +
                      esc(a.produit) +
                      '<br><span class="petit">' +
                      esc(a.boutique) +
                      "</span></td><td>" +
                      a.lignes.length +
                      '</td><td><select data-produit="' +
                      i +
                      '" aria-label="Commande groupée">' +
                      options(a.suggestion) +
                      "</select></td></tr>"
                    );
                  })
                  .join("") +
                '</tbody></table><button class="bouton" id="rattacher">Enregistrer les rattachements</button>'
              : "<p>Tout est rattaché. 👌</p>")
        );
        var b = $("#rattacher", v);
        if (b)
          b.addEventListener("click", function () {
            b.disabled = true;
            $$("select[data-produit]", v)
              .filter(function (s) {
                return s.value;
              })
              .reduce(function (p, s) {
                return p.then(function () {
                  var lignes = produits[Number(s.getAttribute("data-produit"))].lignes;
                  return api("merch-rattacher", { groupe: s.value, lignes: lignes, retenir: true });
                });
              }, Promise.resolve())
              .then(function () {
                message("Rattachements enregistrés.", "ok");
                pageRattacher();
              })
              .catch(function (e) {
                b.disabled = false;
                echec(e);
              });
          });
      })
      .catch(echec);
  }

  function pageStatsMerch() {
    api("merch-stats")
      .then(function (r) {
        vue(
          '<p><a href="#/merch">← Pulls et T-shirts</a></p>' +
            titre("Statistiques des pulls et T-shirts " + r.annee) +
            '<section class="chiffres"><div class="chiffre"><span class="chiffre__valeur">' +
            r.articles +
            '</span><span>articles</span></div><div class="chiffre"><span class="chiffre__valeur">' +
            euros(r.montant) +
            "</span><span>encaissés</span></div></section>" +
            '<section class="bloc">' +
            barres(
              r.produits.map(function (p) {
                return { x: p.produit.slice(0, 12), y: p.quantite };
              }),
              { titre: "Articles par produit" }
            ) +
            '<table class="table"><thead><tr><th>Produit</th><th>Quantité</th><th>Montant</th><th>Marge</th></tr></thead><tbody>' +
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
                  (p.marge !== undefined ? euros(p.marge) : "–") +
                  "</td></tr>"
                );
              })
              .join("") +
            "</tbody></table></section>"
        );
      })
      .catch(echec);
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
          '<p><a href="#/merch">← Pulls et T-shirts</a></p>' +
            titre(
              "Encaissements",
              peut("merch", "exporter")
                ? '<button class="bouton bouton--clair" id="bordereau">Bordereau de remise de chèques</button>'
                : ""
            ) +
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
            var boite = ouvrirFenetre(
              "<h2>Encaisser</h2><p>" +
                esc(e.objet) +
                '</p><form class="pile"><div class="champ"><label>Mode<select name="mode"><option' +
                (e.mode === "espèces" ? " selected" : "") +
                ">espèces</option><option" +
                (e.mode === "chèque" ? " selected" : "") +
                ">chèque</option></select></label></div>" +
                '<div class="champ"><label>Montant reçu (€)<input name="recu" type="number" step="0.01" min="0" required value="' +
                esc(e.du) +
                '"></label></div>' +
                '<div class="champ"><label>N° du chèque<input name="cheque_numero"></label></div><div class="champ"><label>Banque<input name="cheque_banque"></label></div>' +
                '<div class="actions"><button class="bouton">Valider</button></div></form>'
            );
            $("form", boite).addEventListener("submit", function (ev) {
              ev.preventDefault();
              var f = ev.target;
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
                  pageEncaissements();
                })
                .catch(echec);
            });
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

  ROUTES.tresorerie = function (p) {
    if (p[0] === "budget")
      return pageOnglets(
        "Trésorerie",
        "tresorerie",
        [
          [
            "budget",
            "Budget prévisionnel",
            null,
            function (z) {
              tableau("_budget_prev", z, { initiales: { annee: etat.annee } }).catch(echec);
            }
          ],
          [
            "compta",
            "Comptes Paheko",
            null,
            function (z) {
              tableau("_compta", z).catch(echec);
            }
          ]
        ],
        p[1] || "budget"
      );
    api("tresorerie")
      .then(function (r) {
        var v = vue(
          titre(
            "Trésorerie",
            peut("tresorerie", "modifier") && voit("compta")
              ? '<button class="bouton bouton--clair" id="synchro">Synchroniser Paheko</button>'
              : ""
          ) +
            '<nav class="onglets"><a href="#/tresorerie" aria-current="page">Vue d’ensemble</a>' +
            (voit("compta") ? '<a href="#/tresorerie/budget">Budget et comptes</a>' : "") +
            "</nav>" +
            (r.compta
              ? '<p class="note">Compta Paheko ' +
                esc(r.exercice) +
                ", synchronisée le " +
                date(r.synchro) +
                ' (lecture seule).</p><section class="chiffres">' +
                [
                  ["Banque", r.banque],
                  ["Caisse", r.caisse],
                  ["Produits", r.produits],
                  ["Charges", r.charges],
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
                "</section>"
              : '<p class="note">' +
                (voit("compta")
                  ? "La compta Paheko n’est pas encore synchronisée."
                  : "Les montants sont réservés aux personnes qui ont le droit « compta ».") +
                "</p>") +
            (r.budget.length
              ? '<section class="bloc"><h2>Budget ' +
                esc(etat.annee) +
                ' : prévu et réel</h2><table class="table"><thead><tr><th>Poste</th><th>Recettes prévues</th><th>Réel</th><th>Dépenses prévues</th><th>Réel</th></tr></thead><tbody>' +
                r.budget
                  .map(function (b) {
                    return (
                      "<tr><td>" +
                      esc(b.poste) +
                      "</td><td>" +
                      euros(b.recettesPrevues) +
                      "</td><td>" +
                      (b.recettes === null ? "–" : euros(b.recettes)) +
                      "</td><td>" +
                      euros(b.depensesPrevues) +
                      "</td><td" +
                      (b.depenses > b.depensesPrevues && b.depensesPrevues ? ' class="en-retard"' : "") +
                      ">" +
                      (b.depenses === null ? "–" : euros(b.depenses)) +
                      "</td></tr>"
                    );
                  })
                  .join("") +
                "</tbody></table></section>"
              : "") +
            (voit("compta")
              ? '<section class="bloc"><h2>Demandes de dépense et notes de frais</h2><div id="depenses"></div></section>'
              : "") +
            '<div id="guide-treso"></div>'
        );
        fichesGuide("tresorerie", $("#guide-treso", v));
        var s = $("#synchro", v);
        if (s)
          s.addEventListener("click", function () {
            s.disabled = true;
            api("paheko-synchro")
              .then(function (x) {
                message(x.ok ? x.comptes + " comptes synchronisés." : x.raison, x.ok ? "ok" : "erreur");
                ROUTES.tresorerie([]);
              })
              .catch(function (e) {
                s.disabled = false;
                echec(e);
              });
          });
        if (voit("compta"))
          tableau("_depenses", $("#depenses", v), {
            initiales: { date: new Date().toISOString().slice(0, 10), demandeur: etat.moi.email, statut: "demandée" }
          }).catch(echec);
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
            '<p class="note">Chaque formulaire HelloAsso est classé (adhésion, billetterie, pulls et T-shirts…). Le hub propose un classement d’après le type ; confirme-le. <strong>L’année compte pour les adhésions :</strong> elle vient du titre du formulaire, pas de la date du paiement. Si tu la changes, les adhérents et commandes déjà enregistrés passent dans la bonne année.</p>' +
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

  ROUTES.adherents = function (p) {
    if (p[0] === "liste")
      return pageOnglets(
        "Adhérents",
        "adherents",
        [
          [
            "liste",
            "Liste des élèves (administration)",
            null,
            function (z) {
              tableau("_liste_admin", z).catch(echec);
            }
          ]
        ],
        "liste"
      );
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
              (voit("nominatif")
                ? '<nav class="onglets"><a href="#/adherents" aria-current="page">Adhérents</a><a href="#/adherents/liste">Liste de l’administration</a></nav>'
                : "") +
              '<div class="barre">' +
              choixAnnee("annee-adherents", r.annees, r.annee) +
              "</div>" +
              '<section class="chiffres"><div class="chiffre"><span class="chiffre__valeur">' +
              r.total +
              "</span><span>adhérents</span></div>" +
              (r.taux !== null
                ? '<div class="chiffre"><span class="chiffre__valeur">' +
                  r.taux +
                  " %</span><span>des élèves</span></div>"
                : "") +
              '<div class="chiffre"><span class="chiffre__valeur">' +
              r.aVerifier +
              "</span><span>à vérifier</span></div></section>" +
              '<section class="bloc"><h2>Par niveau</h2>' +
              barres(
                Object.keys(r.parNiveau).map(function (k) {
                  return { x: k, y: r.parNiveau[k] };
                }),
                { titre: "Adhérents par niveau" }
              ) +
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
    if (p[0] && ["orga", "site", "billets"].indexOf(p[0]) < 0) return pageEvenement(p[0]);
    pageOnglets(
      "Événements",
      "evenements",
      [
        [
          "orga",
          "Organisation",
          null,
          function (z) {
            z.innerHTML =
              (peut("evenements", "creer")
                ? '<p><button class="bouton" id="nouvel-evt">+ Nouvel événement (avec rétroplanning)</button></p>'
                : "") + '<div id="liste-evt"></div>';
            var b = $("#nouvel-evt", z);
            if (b) b.addEventListener("click", formulaireEvenement);
            api("lister", { onglet: "_evenements_orga" })
              .then(function (r) {
                $("#liste-evt", z).innerHTML =
                  '<ul class="cartes">' +
                  (r.lignes
                    .sort(function (a, b) {
                      return String(b.date).localeCompare(String(a.date));
                    })
                    .map(function (e) {
                      return (
                        '<li class="carte"><a href="#/evenements/' +
                        encodeURIComponent(e.id) +
                        '"><strong>' +
                        esc(e.nom) +
                        "</strong><span>" +
                        jour(e.date) +
                        " · " +
                        esc(e.lieu) +
                        '</span><span class="petit">Autorisation : ' +
                        esc(e.autorisation) +
                        "</span></a></li>"
                      );
                    })
                    .join("") || '<li class="vide">Aucun événement.</li>') +
                  "</ul>";
              })
              .catch(echec);
          }
        ],
        [
          "site",
          "Pages du site",
          null,
          function (z) {
            tableau("evenements", z).catch(echec);
          }
        ],
        [
          "billets",
          "Billets vendus",
          function () {
            return voit("nominatif");
          },
          function (z) {
            tableau("_billets", z).catch(echec);
          }
        ]
      ],
      p[0] || "orga"
    );
  };

  function formulaireEvenement() {
    var boite = ouvrirFenetre(
      '<h2>Nouvel événement</h2><form class="pile"><div class="champ"><label>Nom<input name="nom" required></label></div><div class="champ"><label>Date<input type="date" name="date" required></label></div>' +
        '<div class="champ"><label>Lieu<input name="lieu"></label></div><div class="champ"><label>Budget (€)<input type="number" step="any" name="budget"></label></div><div class="champ"><label>Responsable (mail)<input type="email" name="responsable" value="' +
        esc(etat.moi.email) +
        '"></label></div>' +
        '<div class="champ champ--case"><label><input type="checkbox" name="retro" checked> Créer les tâches du rétroplanning</label></div><div class="champ champ--case"><label><input type="checkbox" name="direction" checked> Préparer la demande d’autorisation à la direction</label></div>' +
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
        direction: f.direction.checked
      })
        .then(function (r) {
          fermerFenetre();
          message(r.taches + " tâche(s) créée(s).", "ok");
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
        var v = vue(
          '<p><a href="#/evenements">← Événements</a></p>' +
            titre(e.nom, '<span class="pastille">' + jour(e.date) + "</span>") +
            '<div class="grille"><section class="bloc"><h2>Fiche</h2><dl class="infos">' +
            [
              ["Lieu", e.lieu],
              ["Responsable", e.responsable],
              ["Autorisation", e.autorisation],
              ["Budget", e.budget ? euros(e.budget) : ""],
              ["Billetterie", e.billetterie]
            ]
              .filter(function (y) {
                return y[1];
              })
              .map(function (y) {
                return "<dt>" + esc(y[0]) + "</dt><dd>" + esc(y[1]) + "</dd>";
              })
              .join("") +
            "</dl>" +
            (peut("evenements", "modifier")
              ? '<button class="lien" id="modif-evt">Modifier la fiche et le bilan</button>'
              : "") +
            "</section>" +
            '<section class="bloc"><h2>Billets</h2><p class="chiffre__valeur">' +
            r.billets.vendus +
            (r.billets.objectif ? " / " + r.billets.objectif : "") +
            "</p><p>" +
            euros(r.billets.montant) +
            "</p>" +
            (r.billets.objectif
              ? '<progress max="' +
                r.billets.objectif +
                '" value="' +
                Math.min(r.billets.vendus, r.billets.objectif) +
                '"></progress>'
              : "") +
            "</section></div>" +
            '<section class="bloc"><h2>Rétroplanning</h2><ul class="liste">' +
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
                  esc(t.titre) +
                  '</label> <span class="petit">' +
                  jour(t.echeance) +
                  " · " +
                  esc(t.assignee) +
                  "</span></li>"
                );
              })
              .join("") || '<li class="vide">Aucune tâche.</li>') +
            "</ul></section>" +
            (r.direction.length
              ? '<section class="bloc"><h2>Direction</h2><ul class="liste">' +
                r.direction
                  .map(function (d) {
                    return "<li>" + esc(d.objet) + " · <strong>" + esc(d.statut) + "</strong></li>";
                  })
                  .join("") +
                '</ul><a href="#/bureau/direction">Gérer les demandes</a></section>'
              : "") +
            '<section class="bloc"><h2>Jour J</h2><button class="bouton bouton--clair" id="checklist">Imprimer la checklist</button>' +
            (r.contacts ? '<p class="petit">Contacts d’urgence : ' + esc(r.contacts) + "</p>" : "") +
            "</section>" +
            '<div id="guide-evt"></div>'
        );
        fichesGuide("evenements", $("#guide-evt", v));
        var m = $("#modif-evt", v);
        if (m)
          m.addEventListener("click", function () {
            formulaireLigne(etat.schema._evenements_orga, e, function () {
              pageEvenement(id);
            });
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
            api("tache-etat", { ligne: c.getAttribute("data-tache"), statut: c.checked ? "fait" : "à faire" }).catch(
              echec
            );
          });
        });
      })
      .catch(echec);
  }

  /* ================================================================== Clubs, actualités, bureau, site, réglages */

  ROUTES.clubs = function (p) {
    pageOnglets(
      "Clubs et pôles",
      "clubs",
      [
        ["clubs", "Clubs"],
        ["sections", "Pages des grands clubs"],
        ["_clubs_prive", "Groupes et responsables"],
        [
          "_inscriptions_clubs",
          "Inscrits",
          function () {
            return voit("nominatif");
          }
        ]
      ],
      p[0]
    );
  };

  ROUTES.actualites = function (p) {
    var attente = function (o) {
      return !vrai(o.publie);
    };
    pageOnglets(
      "Actualités et agenda",
      "actualites",
      [
        ["actualites", "Actualités"],
        ["agenda", "Agenda"],
        [
          "attente",
          "En attente de validation",
          function () {
            return peut("actualites", "valider");
          },
          function (z) {
            z.innerHTML = '<h2>Actualités</h2><div id="a1"></div><h2>Agenda</h2><div id="a2"></div>';
            tableau("actualites", $("#a1", z), { filtre: attente }).catch(echec);
            tableau("agenda", $("#a2", z), { filtre: attente }).catch(echec);
          }
        ]
      ],
      p[0]
    );
  };

  ROUTES.bureau = function (p) {
    pageOnglets(
      "Bureau",
      "bureau",
      [
        ["taches", "Tâches", null, { initiales: { statut: "à faire", assignee: etat.moi.email } }],
        [
          "messages",
          "Messages du site",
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
        ["votes", "Votes"]
      ].map(function (x) {
        var cles = {
          taches: "_taches",
          decisions: "_decisions",
          direction: "_demandes_direction",
          contacts: "_contacts_pro",
          votes: "_votes"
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

  function pageMessages(z) {
    api("lister", { onglet: "_formulaires" })
      .then(function (r) {
        var lignes = r.lignes.slice().reverse();
        z.innerHTML =
          '<ul class="liste messages-site">' +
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

  ROUTES.site = function (p) {
    chargerSchema()
      .then(function (s) {
        var publics = Object.keys(s).filter(function (k) {
          return s[k].public && s[k].module === "site";
        });
        if (p[0] && s[p[0]]) {
          var v = vue(
            '<p><a href="#/site">← Édition du site</a></p>' +
              titre(
                s[p[0]].nom,
                '<a class="bouton bouton--clair" href="' +
                  esc(etat.site) +
                  '" target="_blank" rel="noopener">Voir le site</a>'
              ) +
              '<div id="zone"></div>'
          );
          return tableau(p[0], $("#zone", v));
        }
        vue(
          titre(
            "Édition du site",
            '<a class="bouton bouton--clair" href="' +
              esc(etat.site) +
              '" target="_blank" rel="noopener">Voir le site</a>'
          ) +
            '<p class="note">Les changements apparaissent sur le site en quelques minutes. Les actualités, l’agenda, les événements et les clubs se gèrent dans leurs modules.</p>' +
            '<ul class="cartes">' +
            publics
              .map(function (k) {
                return (
                  '<li class="carte"><a href="#/site/' +
                  k +
                  '"><strong>' +
                  esc(s[k].nom) +
                  '</strong><span class="petit">' +
                  esc(s[k].aide || "").slice(0, 120) +
                  "</span></a></li>"
                );
              })
              .join("") +
            "</ul>"
        );
      })
      .catch(echec);
  };

  ROUTES.reglages = function () {
    var v = vue(
      titre(
        "Réglages du hub",
        etat.moi.role === "admin"
          ? '<a class="bouton bouton--clair" href="#/annee">Assistant « Nouvelle année »</a>'
          : ""
      ) + '<div id="zone"></div>'
    );
    tableau("_hub_reglages", $("#zone", v)).catch(echec);
  };

  /* ================================================================== Accès et journal */

  ROUTES.acces = function () {
    api("acces")
      .then(function (r) {
        var admin = peut("acces", "modifier");
        var v = vue(
          titre("Accès au hub", admin ? '<button class="bouton" id="ajouter">+ Donner un accès</button>' : "") +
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
                  esc(a.role) +
                  (a.perimetre ? " · " + esc(a.perimetre) : "") +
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
                  esc(role) +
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
              '<div class="champ"><label>Rôle<select name="role">' +
              r.roles
                .map(function (x) {
                  return "<option" + (x === a.role ? " selected" : "") + ">" + x + "</option>";
                })
                .join("") +
              "</select></label></div>" +
              '<div class="champ"><label>Périmètre<input name="perimetre" value="' +
              esc(a.perimetre) +
              '" placeholder="club:echecs ; groupe:g-26-mp2"></label><small>Obligatoire pour un club ou un fournisseur. Vide = tout.</small></div>' +
              '<div class="champ"><label>Actif jusqu’au<input type="date" name="jusqu_au" value="' +
              esc(a.jusqu_au) +
              '"></label><small>Obligatoire pour un fournisseur.</small></div>' +
              '<div class="champ champ--case"><label><input type="checkbox" name="actif"' +
              (a.actif === false ? "" : " checked") +
              "> Actif</label></div>" +
              '<div class="actions"><button class="bouton">Enregistrer</button></div></form>'
          );
          $("form", boite).addEventListener("submit", function (ev) {
            ev.preventDefault();
            var f = ev.target;
            api("acces-enregistrer", {
              email: f.email.value,
              nom: f.nom.value,
              role: f.role.value,
              perimetre: f.perimetre.value,
              jusqu_au: f.jusqu_au.value,
              actif: f.actif.checked
            })
              .then(function () {
                fermerFenetre();
                message("Accès enregistré. Ses sessions ouvertes sont fermées.", "ok");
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
        var ligne = function (t, ok, detail) {
          return (
            '<li class="' +
            (ok ? "ok" : "en-retard") +
            '"><strong>' +
            (ok ? "✓" : "!") +
            " " +
            esc(t) +
            "</strong> " +
            detail +
            "</li>"
          );
        };
        vue(
          titre("État du hub") +
            '<ul class="liste etat">' +
            ligne(
              "Tâche de chaque heure",
              !!r.tacheHoraire,
              r.tacheHoraire ? "dernière : " + date(r.tacheHoraire) : "jamais lancée"
            ) +
            ligne(
              "Tâche de chaque nuit",
              !!r.tacheQuotidienne,
              r.tacheQuotidienne ? "dernière : " + date(r.tacheQuotidienne) : "jamais lancée"
            ) +
            ligne(
              "Compta Paheko",
              r.paheko.configure && !r.paheko.erreur,
              !r.paheko.configure
                ? "identifiants absents des propriétés du script"
                : r.paheko.erreur
                  ? esc(r.paheko.erreur)
                  : "synchronisée le " + date(r.paheko.synchro)
            ) +
            ligne(
              "Lien avec l’API (HelloAsso)",
              r.helloasso.relie && !r.helloasso.erreur,
              !r.helloasso.relie ? "API_URL ou HUB_CLE manquant" : esc(r.helloasso.erreur || "OK")
            ) +
            ligne(
              "Sauvegarde du Sheet privé",
              !!r.sauvegarde,
              r.sauvegarde ? "dernière : " + date(r.sauvegarde) : "aucune"
            ) +
            ligne("File des mails", !r.fileMails, r.fileMails + " en attente") +
            "<li>Sessions ouvertes : " +
            r.sessions +
            "</li></ul>" +
            (r.erreurs.length
              ? '<section class="bloc"><h2>Dernières erreurs</h2><ul class="liste petit">' +
                r.erreurs
                  .map(function (e) {
                    return "<li>" + date(e.date) + " · " + esc(e.detail) + "</li>";
                  })
                  .join("") +
                "</ul></section>"
              : "")
        );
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

  window.addEventListener("hashchange", route);
  demarrer();
})();
