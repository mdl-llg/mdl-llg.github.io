/* =====================================================================
   Lecture d'un fichier Excel (.xlsx) ou CSV dans le navigateur, sans bibliothèque externe.
   Le fichier ne quitte pas l'ordinateur : seules les lignes lues partent vers le programme.
   window.MDL_TABLEUR.lire(fichier) → Promise<[[cellule, …], …]> (première feuille qui contient des données)
   ===================================================================== */
(function () {
  "use strict";

  function erreur(t) {
    return new Error(t);
  }

  function octetsDe(fichier) {
    return new Promise(function (ok, non) {
      var l = new FileReader();
      l.onload = function () {
        ok(new Uint8Array(l.result));
      };
      l.onerror = function () {
        non(erreur("Fichier illisible."));
      };
      l.readAsArrayBuffer(fichier);
    });
  }

  /* ---------------------------------------------------------------- CSV */

  /** UTF-8, sinon l'ancien format d'Excel en France (Windows-1252). */
  function texteDe(octets) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(octets).replace(/^﻿/, "");
    } catch (e) {
      return new TextDecoder("windows-1252").decode(octets);
    }
  }

  function lireCsv(texte) {
    var debut = texte.slice(0, 5000);
    var separateur = [";", "\t", ","].sort(function (a, b) {
      return debut.split(b).length - debut.split(a).length;
    })[0];
    var lignes = [];
    var ligne = [];
    var cellule = "";
    var dedans = false;
    for (var i = 0; i < texte.length; i++) {
      var c = texte[i];
      if (dedans) {
        if (c !== '"') cellule += c;
        else if (texte[i + 1] === '"') {
          cellule += '"';
          i++;
        } else dedans = false;
      } else if (c === '"' && !cellule) dedans = true;
      else if (c === separateur) {
        ligne.push(cellule);
        cellule = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && texte[i + 1] === "\n") i++;
        ligne.push(cellule);
        lignes.push(ligne);
        ligne = [];
        cellule = "";
      } else cellule += c;
    }
    if (cellule || ligne.length) {
      ligne.push(cellule);
      lignes.push(ligne);
    }
    return lignes;
  }

  /* ---------------------------------------------------------------- XLSX (une archive zip de fichiers XML) */

  function deplier(octets) {
    if (typeof window.DecompressionStream === "undefined")
      return Promise.reject(erreur("Ton navigateur est trop ancien pour lire Excel : enregistre la liste en CSV."));
    var flux = new Blob([octets]).stream().pipeThrough(new window.DecompressionStream("deflate-raw"));
    return new Response(flux).arrayBuffer().then(function (b) {
      return new Uint8Array(b);
    });
  }

  /** Fichiers de l'archive : { nom: fonction qui renvoie une Promise du texte }. */
  function ouvrirZip(o) {
    var v = new DataView(o.buffer, o.byteOffset, o.byteLength);
    var fin = -1;
    for (var i = o.length - 22; i >= 0 && i > o.length - 66000; i--)
      if (v.getUint32(i, true) === 0x06054b50) {
        fin = i;
        break;
      }
    if (fin < 0) throw erreur("Ce fichier Excel est abîmé.");
    var n = v.getUint16(fin + 10, true);
    var p = v.getUint32(fin + 16, true);
    var res = {};
    var entree = function (methode, taille, place) {
      return function () {
        var debut = place + 30 + v.getUint16(place + 26, true) + v.getUint16(place + 28, true);
        var brut = o.subarray(debut, debut + taille);
        return (methode === 0 ? Promise.resolve(brut) : deplier(brut)).then(function (x) {
          return new TextDecoder("utf-8").decode(x);
        });
      };
    };
    for (var k = 0; k < n && v.getUint32(p, true) === 0x02014b50; k++) {
      var nom = v.getUint16(p + 28, true);
      var titre = new TextDecoder("utf-8").decode(o.subarray(p + 46, p + 46 + nom));
      res[titre] = entree(v.getUint16(p + 10, true), v.getUint32(p + 20, true), v.getUint32(p + 42, true));
      p += 46 + nom + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return res;
  }

  function xml(texte) {
    return new DOMParser().parseFromString(texte, "application/xml");
  }
  function tous(noeud, nom) {
    return Array.prototype.slice.call(noeud.getElementsByTagNameNS("*", nom));
  }
  /** Texte d'une cellule riche, sans la prononciation japonaise (rPh). */
  function texteRiche(noeud) {
    return tous(noeud, "t")
      .filter(function (t) {
        return t.parentNode.localName !== "rPh";
      })
      .map(function (t) {
        return t.textContent;
      })
      .join("");
  }
  function colonne(ref) {
    var n = 0;
    for (var i = 0; i < ref.length; i++) {
      var c = ref.charCodeAt(i) - 64;
      if (c < 1 || c > 26) break;
      n = n * 26 + c;
    }
    return n - 1;
  }

  function lireFeuille(texte, partages) {
    var lignes = [];
    tous(xml(texte), "row").forEach(function (r) {
      var ligne = [];
      tous(r, "c").forEach(function (c, i) {
        var ref = c.getAttribute("r");
        var j = ref ? colonne(ref) : i;
        if (j > 60) return;
        var type = c.getAttribute("t");
        var val = tous(c, "v")[0];
        var t =
          type === "s"
            ? partages[Number(val && val.textContent)] || ""
            : type === "inlineStr"
              ? texteRiche(c)
              : val
                ? val.textContent
                : "";
        while (ligne.length < j) ligne.push("");
        ligne[j] = t;
      });
      lignes.push(ligne);
    });
    return lignes;
  }

  function lireXlsx(octets) {
    var z = ouvrirZip(octets);
    var feuilles = Object.keys(z)
      .filter(function (n) {
        return /^xl\/worksheets\/[^/]+\.xml$/.test(n);
      })
      .sort(function (a, b) {
        return a.localeCompare(b, "en", { numeric: true });
      });
    if (!feuilles.length) throw erreur("Aucune feuille dans ce fichier Excel.");
    var chaines = z["xl/sharedStrings.xml"] ? z["xl/sharedStrings.xml"]() : Promise.resolve("");
    return chaines.then(function (s) {
      var partages = s ? tous(xml(s), "si").map(texteRiche) : [];
      // La première feuille qui ressemble à une liste ; un fichier du lycée a parfois une page de garde.
      return feuilles.slice(0, 10).reduce(function (p, nom) {
        return p.then(function (trouve) {
          if (trouve && trouve.length > 5) return trouve;
          return z[nom]().then(function (t) {
            var l = lireFeuille(t, partages);
            return !trouve || l.length > trouve.length ? l : trouve;
          });
        });
      }, Promise.resolve(null));
    });
  }

  function lire(fichier) {
    if (fichier.size > 8 * 1024 * 1024) return Promise.reject(erreur("Fichier trop lourd (8 Mo au plus)."));
    return octetsDe(fichier)
      .then(function (o) {
        if (o[0] === 0x50 && o[1] === 0x4b) return lireXlsx(o);
        if (o[0] === 0xd0 && o[1] === 0xcf)
          throw erreur("C’est un ancien fichier Excel (.xls) : ouvre-le et enregistre-le en .xlsx.");
        return lireCsv(texteDe(o));
      })
      .then(function (lignes) {
        var pleines = (lignes || []).filter(function (l) {
          return l.some(function (x) {
            return String(x || "").trim();
          });
        });
        if (!pleines.length) throw erreur("Ce fichier est vide.");
        return pleines;
      });
  }

  window.MDL_TABLEUR = { lire: lire, csv: lireCsv };
})();
