/* Fichier généré par scripts/build_apps_script.py depuis apps-script/src/commun/lettre_html.gs : ne pas modifier. */
(function () {
"use strict";
/**
 * Mise en page de la newsletter, aux couleurs de la MDL. Ce fichier sert à la fois aux programmes (envoi, page
 * en ligne) et à l'Espace élus (aperçu, copie pour l'ENT) : il n'utilise que du JavaScript simple.
 *
 * Les messageries ignorent les polices du site et les mises en page modernes : tout est en tableaux, avec les
 * couleurs écrites sur chaque élément. Une police proche de LLG Type est demandée, sinon une police courante.
 */

const LETTRE_POLICE = "Optima,Candara,'Gill Sans','Trebuchet MS',Arial,sans-serif";
const LETTRE_COULEURS = { nuit: '#02205f', ciel: '#d6e7fb', ardoise: '#6884b4', rose: '#ffddf2', pale: '#eef5fd' };

function lettreEsc_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lettreLien_(u) {
  const x = String(u || '').trim();
  return /^https:\/\/[^\s"<>]+$/i.test(x) || /^mailto:[^\s"<>]+$/i.test(x) ? x : '';
}

/** Texte saisi → HTML : retours à la ligne, **gras**, [lien](https://…), espaces insécables françaises. */
function lettreTexte_(s, couleur) {
  return lettreEsc_(s)
    .replace(/ ([!?:;€»])/g, '&nbsp;$1')
    .replace(/« /g, '«&nbsp;')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)<>]+|mailto:[^\s)<>]+)\)/g, (m, t, u) => {
      return '<a href="' + u + '" style="color:' + couleur + ';font-weight:bold">' + t + '</a>';
    })
    .replace(/\r?\n/g, '<br>');
}

/** Titre entre crochets, le motif du logo. */
function lettreTitre_(t, couleur, taille) {
  const b = '3px solid ' + couleur;
  const coin = 'width:14px;height:12px;font-size:1px;line-height:1px;';
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr>' +
    '<td style="' +
    coin +
    'border-top:' +
    b +
    ';border-left:' +
    b +
    '">&nbsp;</td><td></td><td style="' +
    coin +
    '"></td></tr>' +
    '<tr><td></td><td style="font-family:' +
    LETTRE_POLICE +
    ';font-size:' +
    taille +
    'px;line-height:1.2;font-weight:bold;color:' +
    couleur +
    '">' +
    lettreTexte_(t, couleur) +
    '</td><td></td></tr>' +
    '<tr><td style="' +
    coin +
    '"></td><td></td><td style="' +
    coin +
    'border-bottom:' +
    b +
    ';border-right:' +
    b +
    '">&nbsp;</td></tr></table>'
  );
}

function lettreBouton_(texte, lien, fond, encre) {
  const u = lettreLien_(lien);
  if (!texte) return '';
  const style =
    'display:inline-block;padding:10px 20px;border-radius:6px;background:' +
    fond +
    ';color:' +
    encre +
    ';font-family:' +
    LETTRE_POLICE +
    ';font-size:15px;font-weight:bold;text-decoration:none';
  return u
    ? '<a href="' + lettreEsc_(u) + '" style="' + style + '">' + lettreEsc_(texte) + '</a>'
    : '<span style="' + style + '">' + lettreEsc_(texte) + '</span>';
}

function lettreP_(html, couleur, taille, marge) {
  return (
    '<p style="margin:' +
    (marge || '0 0 10px') +
    ';font-family:' +
    LETTRE_POLICE +
    ';font-size:' +
    (taille || 16) +
    'px;line-height:1.55;color:' +
    couleur +
    '">' +
    html +
    '</p>'
  );
}

function lettreCarte_(contenu, fond) {
  return (
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px"><tr>' +
    '<td bgcolor="' +
    fond +
    '" style="background:' +
    fond +
    ';padding:18px 20px;border-radius:8px">' +
    contenu +
    '</td></tr></table>'
  );
}

function lettreEvenement_(e, une) {
  const C = LETTRE_COULEURS;
  const encre = une ? '#ffffff' : C.nuit;
  const image = lettreLien_(e.image);
  const infos = [e.lieu, e.prix].filter(Boolean).map(lettreEsc_).join(' &nbsp;·&nbsp; ');
  return lettreCarte_(
    (image
      ? '<img src="' +
        lettreEsc_(image) +
        '" alt="" width="520" style="display:block;width:100%;max-width:520px;height:auto;border-radius:6px;margin:0 0 14px">'
      : '') +
      (e.date ? lettreP_('<strong>' + lettreEsc_(e.date) + '</strong>', une ? C.rose : C.ardoise, 14, '0 0 4px') : '') +
      '<p style="margin:0 0 8px;font-family:' +
      LETTRE_POLICE +
      ';font-size:' +
      (une ? 26 : 20) +
      'px;line-height:1.2;font-weight:bold;color:' +
      encre +
      '">' +
      lettreEsc_(e.titre) +
      '</p>' +
      (e.texte ? lettreP_(lettreTexte_(e.texte, encre), encre, 15) : '') +
      (infos ? lettreP_(infos, une ? C.ciel : C.ardoise, 14) : '') +
      (e.bouton ? lettreBouton_(e.bouton, e.lien, une ? C.rose : C.nuit, une ? C.nuit : '#ffffff') : ''),
    une ? C.nuit : C.pale
  );
}

/** Toutes les dates de la newsletter, dans l'ordre : le calendrier ne peut pas contredire les annonces. */
function lettreDates_(c) {
  const vues = {};
  const res = [];
  (c.blocs || []).forEach((b) => {
    if (b.type !== 'evenements') return;
    (b.elements || []).forEach((e) => {
      const k = e.jour + '|' + e.titre;
      if (!e.jour || vues[k]) return;
      vues[k] = 1;
      res.push(e);
    });
  });
  return res.sort((a, b) => String(a.jour).localeCompare(String(b.jour)));
}

function lettreBloc_(b, c) {
  const C = LETTRE_COULEURS;
  const titre = b.titre ? '<div style="margin:0 0 14px">' + lettreTitre_(b.titre, C.nuit, 22) + '</div>' : '';
  if (b.type === 'evenements') {
    const l = (b.elements || []).filter((e) => e.titre);
    return l.length ? titre + l.map((e) => lettreEvenement_(e, !!e.une)).join('') : '';
  }
  if (b.type === 'actus') {
    const l = (b.elements || []).filter((e) => e.titre);
    return l.length
      ? titre +
          l
            .map((e) => {
              const u = lettreLien_(e.lien);
              return (
                '<div style="border-left:4px solid ' +
                C.rose +
                ';padding:2px 0 2px 16px;margin:0 0 16px">' +
                '<p style="margin:0 0 4px;font-family:' +
                LETTRE_POLICE +
                ';font-size:18px;font-weight:bold;color:' +
                C.nuit +
                '">' +
                lettreEsc_(e.titre) +
                '</p>' +
                (e.texte ? lettreP_(lettreTexte_(e.texte, C.nuit), C.nuit, 15, '0 0 6px') : '') +
                (u
                  ? '<a href="' +
                    lettreEsc_(u) +
                    '" style="font-family:' +
                    LETTRE_POLICE +
                    ';font-size:15px;font-weight:bold;color:' +
                    C.nuit +
                    '">Lire la suite</a>'
                  : '') +
                '</div>'
              );
            })
            .join('')
      : '';
  }
  if (b.type === 'calendrier') {
    const l = lettreDates_(c);
    return l.length
      ? titre +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 14px">' +
          l
            .map((e, i) => {
              const fond = i % 2 ? '#ffffff' : C.pale;
              const s =
                'padding:10px 12px;font-family:' +
                LETTRE_POLICE +
                ';font-size:15px;line-height:1.35;color:' +
                C.nuit +
                ';vertical-align:top';
              return (
                '<tr><td bgcolor="' +
                fond +
                '" width="38%" style="background:' +
                fond +
                ';' +
                s +
                '"><strong>' +
                lettreEsc_(e.date) +
                '</strong></td><td bgcolor="' +
                fond +
                '" style="background:' +
                fond +
                ';' +
                s +
                '">' +
                lettreEsc_(e.titre) +
                '</td></tr>'
              );
            })
            .join('') +
          '</table>'
      : '';
  }
  if (b.type === 'bouton')
    return (
      '<div style="text-align:center;margin:0 0 14px">' + lettreBouton_(b.texte, b.lien, C.nuit, '#ffffff') + '</div>'
    );
  if (b.type === 'image') {
    const u = lettreLien_(b.image);
    return u
      ? titre +
          '<img src="' +
          lettreEsc_(u) +
          '" alt="' +
          lettreEsc_(b.texte) +
          '" width="560" style="display:block;width:100%;max-width:560px;height:auto;border-radius:8px;margin:0 0 14px">'
      : '';
  }
  return b.texte || b.titre
    ? titre + (b.texte ? lettreP_(lettreTexte_(b.texte, C.nuit), C.nuit, 16, '0 0 14px') : '')
    : '';
}

/**
 * Newsletter complète. c : { numero, date, intro, signature, blocs: [...] }.
 * o : { site, desinscription, lienEnLigne, enLigne }.
 */
function lettreHtml_(c, o) {
  const C = LETTRE_COULEURS;
  const options = o || {};
  const site = String(options.site || 'https://mdl-llg.github.io').replace(/\/+$/, '');
  const rang = (html, fond, marge) =>
    '<tr><td bgcolor="' + fond + '" style="background:' + fond + ';padding:' + marge + '">' + html + '</td></tr>';
  const pied = [
    '<a href="' + lettreEsc_(site) + '" style="color:#ffffff">Le site de la MDL</a>',
    options.lienEnLigne
      ? '<a href="' + lettreEsc_(options.lienEnLigne) + '" style="color:#ffffff">Voir en ligne</a>'
      : '',
    options.desinscription
      ? '<a href="' + lettreEsc_(options.desinscription) + '" style="color:#ffffff">Se désinscrire</a>'
      : ''
  ].filter(Boolean);
  return (
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' +
    C.ciel +
    '" style="background:' +
    C.ciel +
    '">' +
    '<tr><td align="center" style="padding:16px 8px">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;text-align:left">' +
    rang(
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="vertical-align:middle">' +
        lettreP_('Maison des Lycéens · Louis-le-Grand', C.ciel, 14, '0 0 12px') +
        lettreTitre_(c.titre || 'Newsletter n° ' + (c.numero || ''), '#ffffff', 32) +
        (c.date
          ? '<div style="margin:14px 0 0"><span style="display:inline-block;background:' +
            C.rose +
            ';color:' +
            C.nuit +
            ';padding:5px 14px;border-radius:4px;font-family:' +
            LETTRE_POLICE +
            ';font-size:14px;font-weight:bold">' +
            lettreEsc_(c.date) +
            '</span></div>'
          : '') +
        '</td><td width="120" align="right" style="vertical-align:middle"><img src="' +
        lettreEsc_(site) +
        '/assets/img/logo-blanc.png" alt="MDL" width="110" style="display:block;width:110px;height:auto"></td></tr></table>',
      C.nuit,
      '28px 28px 30px'
    ) +
    (c.intro ? rang(lettreP_(lettreTexte_(c.intro, C.nuit), C.nuit, 17, '0'), '#ffffff', '28px 28px 6px') : '') +
    (c.blocs || [])
      .map((b) => lettreBloc_(b, c))
      .filter(Boolean)
      .map((html) => rang(html, '#ffffff', '22px 28px 4px'))
      .join('') +
    (c.signature
      ? rang(lettreP_(lettreTexte_(c.signature, C.nuit), C.nuit, 16, '0'), '#ffffff', '10px 28px 28px')
      : '') +
    rang(
      lettreP_(
        'Une question ? Réponds à ce mail ou écris à <a href="mailto:mdl.llg.contact@gmail.com" style="color:#ffffff">mdl.llg.contact@gmail.com</a>',
        '#ffffff',
        14
      ) + lettreP_(pied.join(' &nbsp;·&nbsp; '), '#ffffff', 14, '0'),
      C.nuit,
      '22px 28px'
    ) +
    '</table></td></tr></table>'
  );
}

/** Version texte, pour les messageries qui n'affichent pas la mise en page. */
function lettreBrut_(c, o) {
  const l = [c.titre || 'Newsletter n° ' + (c.numero || '') + ' de la MDL Louis-le-Grand', c.date, '', c.intro, ''];
  (c.blocs || []).forEach((b) => {
    if (b.type === 'calendrier') return;
    if (b.titre) l.push(String(b.titre).toUpperCase());
    if (b.texte) l.push(b.texte + (b.type === 'bouton' && b.lien ? ' : ' + b.lien : ''));
    (b.elements || []).forEach((e) =>
      l.push('- ' + [e.date, e.titre, e.lieu, e.prix].filter(Boolean).join(' · '), e.texte || '', e.lien || '')
    );
    l.push('');
  });
  if (c.signature) l.push(c.signature, '');
  if (o && o.desinscription) l.push('Se désinscrire : ' + o.desinscription);
  return l
    .filter((x, i) => x || l[i - 1])
    .join('\n')
    .replace(/\*\*/g, '');
}
window.MDL_LETTRE = { html: lettreHtml_, dates: lettreDates_ };
})();
