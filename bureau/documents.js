/* =====================================================================
   Documents de l'Espace élus : une liste ou un tableau devient une image (pour WhatsApp) ou un PDF (à imprimer).
   Tout est fabriqué dans le navigateur : aucun nom d'élève ne part vers un service extérieur.
   ===================================================================== */
(function () {
  "use strict";

  var NUIT = "#02205f";
  var CIEL = "#d6e7fb";
  var PALE = "#eef5fd";
  var ARDOISE = "#6884b4";
  var L = 1240; // largeur d'une page A4 à 150 points par pouce
  var H = 1754;
  var MARGE = 70;
  var UTILE = L - 2 * MARGE;

  function police(taille, gras) {
    return (gras ? "900 " : "400 ") + taille + 'px "LLG Type", "Helvetica Neue", Arial, sans-serif';
  }

  function couper(ctx, texte, largeur) {
    var lignes = [];
    String(texte == null ? "" : texte)
      .split("\n")
      .forEach(function (paragraphe) {
        var ligne = "";
        paragraphe.split(" ").forEach(function (mot) {
          var essai = ligne ? ligne + " " + mot : mot;
          if (ctx.measureText(essai).width <= largeur || !ligne) ligne = essai;
          else {
            lignes.push(ligne);
            ligne = mot;
          }
        });
        lignes.push(ligne);
      });
    return lignes;
  }

  function image(adresse) {
    return new Promise(function (ok) {
      if (!adresse) return ok(null);
      var i = new Image();
      i.onload = function () {
        ok(i);
      };
      i.onerror = function () {
        ok(null);
      };
      i.src = adresse;
    });
  }

  /* Chaque morceau : { h: hauteur, dessiner(ctx, y), entete: répété en haut de page, solidaire: garde le suivant } */

  function blocTexte(ctx, texte, taille, gras, couleur, apres) {
    ctx.font = police(taille, gras);
    var lignes = couper(ctx, texte, UTILE);
    var pas = Math.round(taille * 1.4);
    return {
      h: lignes.length * pas + (apres || 0),
      dessiner: function (c, y) {
        c.font = police(taille, gras);
        c.fillStyle = couleur || NUIT;
        c.textAlign = "left";
        lignes.forEach(function (l, i) {
          c.fillText(l, MARGE, y + i * pas + taille);
        });
      }
    };
  }

  function blocsTable(ctx, t) {
    var total = t.colonnes.reduce(function (s, c) {
      return s + (c.large || 1);
    }, 0);
    var x = MARGE;
    var cols = t.colonnes.map(function (c) {
      var l = (UTILE * (c.large || 1)) / total;
      var r = { x: x, l: l, centre: !!c.centre, titre: c.titre };
      x += l;
      return r;
    });
    var taille = t.taille || 25;
    var pas = Math.round(taille * 1.3);
    function rangee(valeurs, i, entete) {
      ctx.font = police(taille, entete);
      var textes = valeurs.map(function (v, k) {
        return couper(ctx, v, cols[k].l - 20);
      });
      var n = Math.max.apply(
        null,
        textes.map(function (l) {
          return l.length;
        })
      );
      var h = Math.max(n * pas + 22, t.hauteur && !entete ? t.hauteur : 0);
      return {
        h: h,
        solidaire: entete,
        dessiner: function (c, y) {
          c.fillStyle = entete ? NUIT : i % 2 ? "#ffffff" : PALE;
          c.fillRect(MARGE, y, UTILE, h);
          c.strokeStyle = t.grille ? ARDOISE : CIEL;
          c.lineWidth = 2;
          if (t.grille)
            cols.forEach(function (k) {
              c.strokeRect(k.x, y, k.l, h);
            });
          else {
            c.beginPath();
            c.moveTo(MARGE, y + h);
            c.lineTo(MARGE + UTILE, y + h);
            c.stroke();
          }
          textes.forEach(function (lignes, k) {
            c.font = police(taille, entete || (t.gras && t.gras(i, k)));
            c.fillStyle = entete ? "#ffffff" : NUIT;
            c.textAlign = cols[k].centre ? "center" : "left";
            var haut = y + (h - lignes.length * pas) / 2 + taille;
            lignes.forEach(function (l, j) {
              c.fillText(l, cols[k].centre ? cols[k].x + cols[k].l / 2 : cols[k].x + 10, haut + j * pas);
            });
          });
        }
      };
    }
    var tete = rangee(
      t.colonnes.map(function (c) {
        return c.titre;
      }),
      0,
      true
    );
    var res = [tete].concat(
      t.lignes.map(function (l, i) {
        var r = rangee(l, i, false);
        r.entete = tete;
        return r;
      })
    );
    res.push({ h: 26, dessiner: function () {} });
    return res;
  }

  function blocImage(i, hMax) {
    var echelle = Math.min(UTILE / i.naturalWidth, (hMax || 620) / i.naturalHeight, 2);
    var l = i.naturalWidth * echelle;
    var h = i.naturalHeight * echelle;
    return {
      h: h + 24,
      dessiner: function (c, y) {
        c.drawImage(i, MARGE + (UTILE - l) / 2, y, l, h);
      }
    };
  }

  function entete(doc, logo) {
    return {
      h: 190,
      dessiner: function (c, y) {
        c.fillStyle = NUIT;
        c.fillRect(0, y, L, 160);
        if (logo) {
          var h = 92;
          var l = (logo.naturalWidth * h) / logo.naturalHeight;
          c.drawImage(logo, L - MARGE - l, y + 34, l, h);
        }
        // Les crochets du logo autour du titre
        c.textAlign = "left";
        c.fillStyle = "#ffffff";
        var taille = 46;
        do {
          taille -= 2;
          c.font = police(taille, true);
        } while (c.measureText(doc.titre).width > 830 && taille > 22);
        c.fillText(doc.titre, MARGE + 22, y + 78);
        var fin = MARGE + 44 + c.measureText(doc.titre).width;
        c.strokeStyle = "#ffffff";
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(MARGE, y + 52);
        c.lineTo(MARGE, y + 28);
        c.lineTo(MARGE + 24, y + 28);
        c.moveTo(fin, y + 74);
        c.lineTo(fin, y + 98);
        c.lineTo(fin - 24, y + 98);
        c.stroke();
        c.font = police(23, false);
        c.fillStyle = CIEL;
        c.fillText(doc.sousTitre || "Maison des Lycéens · Louis-le-Grand", MARGE + 22, y + 134);
      }
    };
  }

  function page(hauteur) {
    var c = document.createElement("canvas");
    c.width = L;
    c.height = Math.ceil(hauteur);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    return { canvas: c, ctx: ctx };
  }

  function versBlob(canvas, type, qualite) {
    return new Promise(function (ok, non) {
      canvas.toBlob(
        function (b) {
          if (b) ok(b);
          else non(new Error("Le document n'a pas pu être créé."));
        },
        type,
        qualite
      );
    });
  }

  /** PDF simple : une image par page A4. */
  function pdf(pages) {
    return Promise.all(
      pages.map(function (c) {
        return versBlob(c, "image/jpeg", 0.92).then(function (b) {
          return b.arrayBuffer();
        });
      })
    ).then(function (images) {
      var morceaux = [];
      var taille = 0;
      var positions = [];
      var enc = new TextEncoder();
      function ajouter(x) {
        var o = typeof x === "string" ? enc.encode(x) : new Uint8Array(x);
        morceaux.push(o);
        taille += o.length;
      }
      function objet(n, contenu, flux) {
        positions[n] = taille;
        ajouter(n + " 0 obj\n" + contenu);
        if (flux) {
          ajouter("\nstream\n");
          ajouter(flux);
          ajouter("\nendstream");
        }
        ajouter("\nendobj\n");
      }
      ajouter("%PDF-1.4\n");
      objet(1, "<< /Type /Catalog /Pages 2 0 R >>");
      objet(
        2,
        "<< /Type /Pages /Count " +
          images.length +
          " /Kids [" +
          images
            .map(function (x, i) {
              return 3 + i * 3 + " 0 R";
            })
            .join(" ") +
          "] >>"
      );
      images.forEach(function (im, i) {
        var n = 3 + i * 3;
        var dessin = "q 595.28 0 0 841.89 0 0 cm /I Do Q";
        objet(
          n,
          "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I " +
            (n + 2) +
            " 0 R >> >> /Contents " +
            (n + 1) +
            " 0 R >>"
        );
        objet(n + 1, "<< /Length " + dessin.length + " >>", dessin);
        objet(
          n + 2,
          "<< /Type /XObject /Subtype /Image /Width " +
            L +
            " /Height " +
            H +
            " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
            im.byteLength +
            " >>",
          im
        );
      });
      var debut = taille;
      var total = positions.length;
      ajouter("xref\n0 " + total + "\n0000000000 65535 f \n");
      for (var k = 1; k < total; k++) ajouter(("0000000000" + positions[k]).slice(-10) + " 00000 n \n");
      ajouter("trailer\n<< /Size " + total + " /Root 1 0 R >>\nstartxref\n" + debut + "\n%%EOF");
      return new Blob(morceaux, { type: "application/pdf" });
    });
  }

  /**
   * doc : { titre, sousTitre, blocs: [ {texte, taille, gras}, {table: {colonnes, lignes}}, {image: adresse},
   * {signature: texte} ], pied }. Renvoie { canvas, png, pdf }.
   */
  function creer(doc) {
    var polices = document.fonts
      ? Promise.all([document.fonts.load(police(20, false)), document.fonts.load(police(20, true))]).catch(
          function () {}
        )
      : Promise.resolve();
    return polices
      .then(function () {
        return Promise.all([
          image("/assets/img/logo-blanc.png"),
          Promise.all(
            doc.blocs.map(function (b) {
              return b.image ? image(b.image) : null;
            })
          )
        ]);
      })
      .then(function (r) {
        var mesure = document.createElement("canvas").getContext("2d");
        var tete = entete(doc, r[0]);
        var blocs = [];
        doc.blocs.forEach(function (b, i) {
          if (b.table) blocs = blocs.concat(blocsTable(mesure, b.table));
          else if (b.image) {
            if (r[1][i]) blocs.push(blocImage(r[1][i], b.hauteur));
          } else if (b.signature)
            blocs.push({
              h: 150,
              dessiner: function (c, y) {
                c.font = police(26, true);
                c.fillStyle = NUIT;
                c.textAlign = "left";
                c.fillText(b.signature, MARGE, y + 34);
                c.strokeStyle = ARDOISE;
                c.lineWidth = 2;
                c.beginPath();
                c.moveTo(MARGE, y + 120);
                c.lineTo(MARGE + 500, y + 120);
                c.stroke();
              }
            });
          else
            blocs.push(
              blocTexte(mesure, b.texte, b.taille || 27, b.gras, b.couleur, b.apres === undefined ? 18 : b.apres)
            );
        });
        var pied = doc.pied ? blocTexte(mesure, doc.pied, 21, false, ARDOISE, 0) : null;

        // Image : une seule page, aussi longue que nécessaire.
        var haut =
          tete.h +
          blocs.reduce(function (s, b) {
            return s + b.h;
          }, 0) +
          (pied ? pied.h : 0) +
          50;
        var longue = page(Math.min(haut, 16000));
        var y = 0;
        [tete].concat(blocs, pied ? [pied] : []).forEach(function (b) {
          b.dessiner(longue.ctx, y);
          y += b.h;
        });

        // PDF : pages A4, titres de colonnes répétés.
        var pages = [];
        var p = page(H);
        tete.dessiner(p.ctx, 0);
        pages.push(p.canvas);
        var yp = tete.h;
        blocs.concat(pied ? [pied] : []).forEach(function (b, i) {
          var besoin = b.h + (b.solidaire && blocs[i + 1] ? blocs[i + 1].h : 0);
          if (yp + besoin > H - 60 && yp > 100) {
            p = page(H);
            pages.push(p.canvas);
            yp = 60;
            if (b.entete) {
              b.entete.dessiner(p.ctx, yp);
              yp += b.entete.h;
            }
          }
          b.dessiner(p.ctx, yp);
          yp += b.h;
        });
        return Promise.all([versBlob(longue.canvas, "image/png"), pdf(pages)]).then(function (x) {
          return { canvas: longue.canvas, png: x[0], pdf: x[1], pages: pages.length };
        });
      });
  }

  window.MDL_DOCUMENTS = { creer: creer };
})();
