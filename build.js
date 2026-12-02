'use strict';
/*
 * Namensfalle – Build. Nur Node-Bordmittel (fs, path).
 * Aufruf: node build.js   -> erzeugt dist/
 *
 * Indexierung: Standardmäßig ist ALLES noindex (Vorschau auf pages.dev soll nicht in Google landen).
 * Erst mit Umgebungsvariable INDEX=1 (Cloudflare Pages -> Environment variables) werden Seiten
 * indexierbar, robots.txt erlaubt Crawler und sitemap.xml wird erzeugt.
 */
const fs = require('fs');
const path = require('path');
const Reim = require('./src/reim.js');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DATA = path.join(ROOT, 'data');
const DIST = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const read = f => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const tpl = f => fs.readFileSync(path.join(SRC, f), 'utf8');

const INDEX_AN = process.env.INDEX === '1';
const BASE = 'https://' + cfg.domain;

const daten = { woerter: read('schimpfwoerter.json'), spott: read('namen_als_spott.json') };
const hinweise = read('hinweise.json'); // nur Lautschlüssel, keine lesbaren Wörter
const index = Reim.baueIndex(daten.woerter.concat(hinweise));
const vornamen = read('vornamen.json');
const nachnamen = read('nachnamen.json');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STUFEN = { 1: 'ärgerlich', 2: 'fies', 3: 'richtig fies' };
const punkte = n => '<span class="pegel pegel-' + n + '" aria-hidden="true"><i></i><i></i><i></i></span>';

function fill(t, vars) {
  return t.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}
function write(rel, content) {
  const p = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}
function headExtra(urlPath, indexierbar) {
  const robots = INDEX_AN && indexierbar ? 'index,follow' : 'noindex,nofollow';
  return '<meta name="robots" content="' + robots + '">\n<link rel="canonical" href="' + BASE + urlPath + '">';
}

// ---------- Vorgerenderte (zensierte) Ergebnisliste ----------
const HINWEIS_TEXT = 'Eine diskriminierende Beleidigung. Aus Rücksicht nennen wir sie nicht.';
function staticKarte(h) {
  if (h.nur_hinweis) {
    return '<li class="treffer treffer-hinweis"><div class="treffer-kopf"><div><div class="wort">' + esc(HINWEIS_TEXT) + '</div>' +
      '<div class="meta">' + (h.typ === 'voll' ? 'reimt sich' : 'klingt ähnlich') + '</div></div>' +
      '<div class="stufe">' + punkte(3) + STUFEN[3] + '</div></div></li>';
  }
  return '<li class="treffer"><div class="treffer-kopf"><div><div class="wort">' + esc(Reim.zensiere(h.anzeige)) + '</div>' +
    '<div class="meta">' + (h.typ === 'voll' ? 'reimt sich' : 'klingt ähnlich') + '</div></div>' +
    '<div class="stufe">' + punkte(h.stufe) + STUFEN[h.stufe] + '</div></div></li>';
}
function staticListe(r) {
  const out = [];
  if (r.voll.length) out.push('<div class="gruppe"><h3>Reimt sich</h3><ul class="liste">' + r.voll.slice(0, 8).map(staticKarte).join('') + '</ul></div>');
  if (r.halb.length) out.push('<div class="gruppe"><h3>Klingt ähnlich</h3><ul class="liste">' + r.halb.slice(0, 6).map(staticKarte).join('') + '</ul></div>');
  if (r.hinweise.length) out.push('<div class="gruppe"><h3>Zum Wissen</h3><ul class="liste">' + r.hinweise.map(h => '<li class="hinweis"><strong>' + esc(h.name) + ':</strong> ' + esc(h.hinweis) + '</li>').join('') + '</ul></div>');
  if (!out.length) out.push('<div class="ampel ampel-gruen"><h2>Sauber!</h2><p>Da haben andere wenig in der Hand. Ganz ausschließen können wir es nie.</p></div>');
  return out.join('\n');
}

function intro(name, r, kerne) {
  const n = r.voll.length + r.halb.length;
  const silben = kerne + (kerne === 1 ? ' Silbe' : ' Silben');
  if (!n && !r.hinweise.length) return esc(name) + ' hat ' + silben + ' und wir finden keinen Reim, der dir gefährlich werden könnte. Das ist eine gute Nachricht. Prüf trotzdem die Kombination mit dem Nachnamen.';
  const maxS = Math.max.apply(null, r.voll.concat(r.halb).map(h => h.stufe).concat([0]));
  const wie = maxS >= 3 ? 'Der schlimmste ist richtig fies.' : maxS === 2 ? 'Der schlimmste ist fies, aber nicht das Ende der Welt.' : maxS === 1 ? 'Alles eher ärgerlich als schlimm.' : '';
  return esc(name) + ' hat ' + silben + '. Wir haben ' + (n === 1 ? 'einen Treffer' : n + ' Treffer') + ' gefunden. ' + wie +
    ' Tippe auf „Aufdecken“, wenn du es wissen willst, oder teste den Namen gleich mit dem Nachnamen.';
}

// ---------- Namensseiten ----------
const alle = []; // { url, indexierbar }
function nameSeiten(liste, typ) {
  const t = tpl('name.html');
  const ist = typ === 'name';
  const keyOf = e => {
    const k = Reim.keys(Reim.normalize(e.name));
    return k.einsilbig ? 'm:' + k.k1 : 'k:' + k.k2;
  };
  const gruppen = {};
  liste.forEach(e => { (gruppen[keyOf(e)] = gruppen[keyOf(e)] || []).push(e); });
  let nIdx = 0;

  liste.forEach(e => {
    const r = ist ? Reim.pruefe(e.name, '', daten, index) : Reim.pruefe('', e.name, daten, index);
    const teil = ist ? r.vorname : r.nachname;
    const treffer = r.voll.length + r.halb.length + r.hinweise.length;
    const indexierbar = treffer > 0;
    if (indexierbar) nIdx++;
    const url = '/' + typ + '/' + e.slug + '/';
    alle.push({ url, indexierbar });

    const sib = (gruppen[keyOf(e)] || []).filter(x => x.slug !== e.slug).slice(0, 6);
    const sibHtml = sib.length
      ? '<section class="gruppe"><h2>' + (ist ? 'Vornamen' : 'Nachnamen') + ' mit ähnlichem Klang</h2><p class="chips">' +
        sib.map(x => '<a class="chip" href="/' + typ + '/' + x.slug + '/">' + esc(x.name) + '</a>').join('') + '</p></section>'
      : '';

    const titel = ist
      ? 'Was reimt sich auf ' + e.name + '? Fiese Reime & Spitzname-Check | ' + cfg.name
      : 'Was reimt sich auf den Nachnamen ' + e.name + '? Reim-Check | ' + cfg.name;
    const beschr = ist
      ? 'Was reimt sich auf ' + e.name + '? Prüf, welche Reime daraus werden könnten – kostenlos, ohne Anmeldung, ohne Datenspeicherung.'
      : 'Reimt sich ' + e.name + ' auf etwas Gemeines? Prüf den Nachnamen allein oder mit dem Vornamen – kostenlos und ohne Datenspeicherung.';

    write(typ + '/' + e.slug + '/index.html', fill(t, {
      NAME: esc(cfg.name), CLAIM: esc(cfg.claim),
      TITLE: esc(titel),
      DESC: esc(beschr),
      HEAD_EXTRA: headExtra(url, indexierbar),
      AUTO: ist ? 'vorname' : 'nachname',
      NAME_RAW: esc(e.name),
      H1: 'Was reimt sich auf ' + esc(e.name) + '?',
      INTRO: intro(e.name, r, teil.keys.kerne),
      WIDGET_TITLE: ist ? 'Teste ' + esc(e.name) + ' mit deinem Nachnamen' : 'Teste ' + esc(e.name) + ' mit einem Vornamen',
      VORNAME_VALUE: ist ? esc(e.name) : '',
      NACHNAME_VALUE: ist ? '' : esc(e.name),
      STATIC: staticListe(r),
      SIBLINGS: sibHtml
    }));
  });
  return nIdx;
}

function uebersicht(liste, typ, titel, h1) {
  const t = tpl('page.html');
  const sortiert = liste.slice().sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const buchst = {};
  sortiert.forEach(e => { const b = e.name.charAt(0).toUpperCase(); (buchst[b] = buchst[b] || []).push(e); });
  const html = Object.keys(buchst).sort((a, b) => a.localeCompare(b, 'de')).map(b =>
    '<h2>' + esc(b) + '</h2><p class="chips">' + buchst[b].map(e => '<a class="chip" href="/' + typ + '/' + e.slug + '/">' + esc(e.name) + '</a>').join('') + '</p>'
  ).join('\n');
  const url = '/' + (typ === 'name' ? 'namen' : 'nachnamen') + '/';
  alle.push({ url, indexierbar: true });
  write(url.slice(1) + 'index.html', fill(t, {
    NAME: esc(cfg.name), TITLE: esc(titel + ' | ' + cfg.name),
    DESC: esc('Alle Namen von A bis Z: Tippe einen Namen an und sieh, worauf er sich reimen könnte.'),
    HEAD_EXTRA: headExtra(url, true), H1: esc(h1), CONTENT: html
  }));
}


// ---------- Erklärseiten für Slang-Wörter ----------
function wortSeiten() {
  const t = tpl('page.html');
  const mitSeite = daten.woerter.filter(e => e.slug && e.erklaerung);
  const alleNamen = vornamen.map(n => ({ n, typ: 'name' })).concat(nachnamen.map(n => ({ n, typ: 'nachname' })));
  mitSeite.forEach(e => {
    const reimen = alleNamen.filter(x => {
      const r = x.typ === 'name' ? Reim.pruefe(x.n.name, '', daten, index) : Reim.pruefe('', x.n.name, daten, index);
      return r.voll.some(h => h.eintrag === e);
    }).slice(0, 12);
    const chips = reimen.length
      ? '<h2>Namen, die sich darauf reimen</h2><p class="chips">' + reimen.map(x => '<a class="chip" href="/' + x.typ + '/' + x.n.slug + '/">' + esc(x.n.name) + '</a>').join('') + '</p>'
      : '';
    const content = '<p>' + esc(e.erklaerung) + '</p>' +
      '<p>Du willst wissen, ob sich ein Name darauf reimt? <a href="/">Namen prüfen</a>.</p>' + chips +
      '<p class="klein">Wörter wie dieses ändern sich schnell. Die Bedeutung hier ist eine Orientierung, kein Wörterbuch.</p>';
    const url = '/wort/' + e.slug + '/';
    alle.push({ url, indexierbar: true });
    write('wort/' + e.slug + '/index.html', fill(t, {
      NAME: esc(cfg.name),
      TITLE: esc('Was bedeutet „' + e.wort + '“? Bedeutung einfach erklärt | ' + cfg.name),
      DESC: esc('Was bedeutet „' + e.wort + '“? ' + e.erklaerung.slice(0, 120).replace(/\s+\S*$/, '') + ' …'),
      HEAD_EXTRA: headExtra(url, true),
      H1: 'Was bedeutet „' + esc(e.wort) + '“?', CONTENT: content
    }));
  });
  const url = '/woerter/';
  alle.push({ url, indexierbar: true });
  write('woerter/index.html', fill(t, {
    NAME: esc(cfg.name), TITLE: esc('Spott- und Slangwörter erklärt | ' + cfg.name),
    DESC: esc('Was bedeuten Larper, Opfer, Cringe und Co.? Kurz erklärt für Eltern.'),
    HEAD_EXTRA: headExtra(url, true), H1: 'Wörter, die du kennen solltest',
    CONTENT: '<p>Was Kinder und Jugendliche heute sagen, ist nicht immer leicht zu verstehen. Hier steht, was die Wörter bedeuten.</p><p class="chips">' +
      mitSeite.slice().sort((a, b) => a.wort.localeCompare(b.wort, 'de')).map(e => '<a class="chip" href="/wort/' + e.slug + '/">' + esc(e.wort) + '</a>').join('') + '</p>'
  }));
  return mitSeite.length;
}

// ---------- Pflichtseiten (Platzhalter bis Phase 5) ----------
function pflichtseiten() {
  const t = tpl('page.html');
  [
    ['impressum', 'Impressum'],
    ['datenschutz', 'Datenschutz'],
    ['ueber', 'Über ' + cfg.name]
  ].forEach(p => {
    write(p[0] + '/index.html', fill(t, {
      NAME: esc(cfg.name), TITLE: esc(p[1] + ' | ' + cfg.name), DESC: esc(p[1] + ' von ' + cfg.name),
      HEAD_EXTRA: '<meta name="robots" content="noindex,nofollow">\n<link rel="canonical" href="' + BASE + '/' + p[0] + '/">',
      H1: esc(p[1]), CONTENT: '<p>Dieser Text wird noch ergänzt.</p>'
    }));
  });
}

// ---------- Start ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Statische Dateien
['style.css', 'app.js', 'reim.js'].forEach(f => fs.copyFileSync(path.join(SRC, f), path.join(DIST, f)));
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });
['schimpfwoerter.json', 'namen_als_spott.json', 'hinweise.json'].forEach(f => {
  // minifiziert ausliefern
  write('data/' + f, JSON.stringify(read(f)));
});

// Startseite
write('index.html', fill(tpl('index.html'), {
  NAME: esc(cfg.name), CLAIM: esc(cfg.claim), HEAD_EXTRA: headExtra('/', true)
}));
alle.push({ url: '/', indexierbar: true });

const nV = nameSeiten(vornamen, 'name');
const nN = nameSeiten(nachnamen, 'nachname');
uebersicht(vornamen, 'name', 'Alle Vornamen von A bis Z', 'Alle Vornamen');
uebersicht(nachnamen, 'nachname', 'Alle Nachnamen von A bis Z', 'Alle Nachnamen');
const nW = wortSeiten();
pflichtseiten();

// 404
write('404.html', fill(tpl('page.html'), {
  NAME: esc(cfg.name), TITLE: 'Nicht gefunden | ' + esc(cfg.name), DESC: 'Diese Seite gibt es nicht.',
  HEAD_EXTRA: '<meta name="robots" content="noindex,nofollow">',
  H1: 'Hier ist nichts', CONTENT: '<p>Diese Seite gibt es nicht. <a href="/">Zurück zur Startseite</a></p>'
}));

// robots.txt, sitemap.xml, _headers
if (INDEX_AN) {
  write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + BASE + '/sitemap.xml\n');
  const urls = alle.filter(a => a.indexierbar).map(a => '  <url><loc>' + BASE + a.url + '</loc></url>').join('\n');
  write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '\n</urlset>\n');
} else {
  write('robots.txt', 'User-agent: *\nDisallow: /\n');
}
write('_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Frame-Options: DENY\n/*.css\n  Cache-Control: public, max-age=3600\n/*.js\n  Cache-Control: public, max-age=3600\n');

const seiten = alle.length + 4; // + 3 Pflichtseiten + 404
const indexierbar = alle.filter(a => a.indexierbar).length;
console.log('Namensfalle Build (' + (INDEX_AN ? 'INDEX=1, indexierbar' : 'Vorschau, alles noindex') + ')');
console.log('  Seiten gesamt:        ' + seiten);
console.log('  Namensseiten:         ' + (vornamen.length + nachnamen.length) + ' (' + vornamen.length + ' Vor-, ' + nachnamen.length + ' Nachnamen)');
console.log('  Worterklärungen:      ' + nW);
console.log('  Davon mit Treffern:   ' + (nV + nN) + ' (nur diese kommen in die Sitemap, sobald INDEX=1)');
console.log('  Indexierbar gesamt:   ' + indexierbar);
const bsp = alle.filter(a => /^\/(name|nachname)\//.test(a.url));
console.log('  Beispiele:            ' + [bsp[0], bsp[Math.floor(bsp.length / 2)], bsp[bsp.length - 1]].map(b => b.url).join('  '));
