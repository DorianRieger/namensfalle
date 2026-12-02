/*
 * Namensfalle – Reim-Engine
 * Reine Funktionen, keine DOM-Zugriffe, keine Abhängigkeiten.
 * Läuft im Browser (window.Reim) und in Node (require).
 *
 * Aufbau nach BAUPLAN.md, Abschnitt 5:
 *   normalize(wort)        -> vereinfachte Lautschrift
 *   keys(norm)             -> { k1, k2, einsilbig, kerne }
 *   vergleiche(a, b)       -> 'voll' | 'halb' | null
 *   baueIndex(woerter)     -> vorberechnete Schlüssel der Schimpfwörter
 *   pruefe(vor, nach, daten, optionen) -> sortiertes Ergebnis
 *   zensiere(text)         -> "F***e S*u"
 *
 * keys_override (optional pro Schimpfwort): Array von Objekten
 *   { "k1": "...", "k2": "..." | null, "einsilbig": true | false }
 * Wenn gesetzt, gelten diese Schlüssel statt der berechneten.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Reim = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KERNE = 'aeiouöüAWY';
  var STOPP_HALBREIM = ['e', 'a', 'i', 'o', 'u', 'en', 'el', 'an', 'in', 'on'];

  // Reihenfolge ist wichtig (BAUPLAN 5.1)
  var ERSETZUNGEN = [
    ['sch', 'S'], ['ch', 'X'], ['ck', 'k'], ['ph', 'f'], ['th', 't'],
    ['qu', 'kw'], ['tz', 'z'], ['dt', 't'], ['x', 'ks'], ['ß', 's'],
    ['ei', 'A'], ['ey', 'A'], ['ai', 'A'], ['ay', 'A'],
    ['ie', 'i'], ['äu', 'Y'], ['eu', 'Y'], ['au', 'W'], ['ä', 'e'], ['y', 'i'], ['v', 'f']
  ];

  function normalize(wort) {
    var w = String(wort == null ? '' : wort).toLowerCase().trim();
    w = w.replace(/[^a-zäöüß]/g, '');
    for (var i = 0; i < ERSETZUNGEN.length; i++) {
      w = w.split(ERSETZUNGEN[i][0]).join(ERSETZUNGEN[i][1]);
    }
    // doppelte Buchstaben zusammenziehen
    w = w.replace(/(.)\1+/g, '$1');
    // Dehnungs-h: h nach Vokal, wenn danach Konsonant oder Wortende folgt
    w = w.replace(/([aeiouöüAWY])h(?=[^aeiouöüAWY]|$)/g, '$1');
    // Auslautverhärtung
    w = w.replace(/b$/, 'p').replace(/d$/, 't').replace(/g$/, 'k');
    // Wortende -er -> a
    w = w.replace(/er$/, 'a');
    return w;
  }

  // Unreiner Reim: Endkonsonanten, die sich ähnlich anhören, gelten als gleich
  // (p/t/k/b/d/g -> T, s/z -> S, m/n -> N). Beispiele: Kipp ~ Shit, Gans ~ Schwanz.
  function unrein(k1) {
    var m = /^([^aeiouöüAWY]*[aeiouöüAWY]+)(.*)$/.exec(k1 || '');
    if (!m) return k1;
    var rest = m[2].replace(/[ptkbdg]/g, 'T').replace(/[sz]/g, 'S').replace(/[mn]/g, 'N');
    return m[1] + rest;
  }

  function keys(norm) {
    var idx = [];
    for (var i = 0; i < norm.length; i++) {
      if (KERNE.indexOf(norm.charAt(i)) !== -1) idx.push(i);
    }
    if (idx.length === 0) {
      return { k1: norm, k1u: norm, k2: null, einsilbig: false, kerne: 0 };
    }
    return {
      k1: norm.slice(idx[idx.length - 1]),
      k1u: unrein(norm.slice(idx[idx.length - 1])),
      k2: idx.length >= 2 ? norm.slice(idx[idx.length - 2]) : null,
      einsilbig: idx.length === 1,
      kerne: idx.length
    };
  }

  function vergleiche(a, b) {
    if (!a.kerne || !b.kerne) return null;
    if (a.einsilbig && b.einsilbig && a.k1 === b.k1) return 'voll';
    if (!a.einsilbig && !b.einsilbig && a.k2 === b.k2) return 'voll';
    // Halbreim nur bei gleicher Silbenzahl (sonst: "Thomas" ~ "Blass" – klingt nicht wie ein Reim)
    if (a.kerne !== b.kerne) return null;
    if (a.k1 === b.k1 && a.k1.length >= 2 && STOPP_HALBREIM.indexOf(a.k1) === -1) return 'halb';
    if (a.k1u === b.k1u && a.k1u && a.k1u.length >= 2 && STOPP_HALBREIM.indexOf(a.k1) === -1) return 'halb';
    return null;
  }

  function kapital(s) {
    s = String(s || '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function baueIndex(woerter) {
    return woerter.map(function (e) {
      var cands = [];
      if (e.keys_override && e.keys_override.length) {
        e.keys_override.forEach(function (k) {
          cands.push({
            via: 'wort',
            keys: {
              k1: k.k1, k1u: unrein(k.k1), k2: k.k2 == null ? null : k.k2,
              einsilbig: !!k.einsilbig, kerne: k.einsilbig ? 1 : 2
            }
          });
        });
      } else {
        var nw = normalize(e.wort);
        cands.push({ via: 'wort', keys: keys(nw) });
        if (e.form_e) {
          var nf = normalize(e.form_e);
          if (nf !== nw) cands.push({ via: 'form_e', keys: keys(nf) });
        }
      }
      return { eintrag: e, cands: cands };
    });
  }

  function sortiereTreffer(liste) {
    return liste.sort(function (x, y) {
      if (y.stufe !== x.stufe) return y.stufe - x.stufe;
      return String(x.anzeige).localeCompare(String(y.anzeige), 'de');
    });
  }

  // Prüft einen einzelnen Namensteil gegen den Index.
  function pruefeTeil(name, index, teil) {
    var nk = keys(normalize(name));
    var res = { name: name, teil: teil, keys: nk, voll: [], halb: [] };
    if (!nk.kerne) return res;
    for (var i = 0; i < index.length; i++) {
      var bester = null, via = null;
      var cands = index[i].cands;
      for (var j = 0; j < cands.length; j++) {
        var t = vergleiche(nk, cands[j].keys);
        if (t === 'voll') { bester = 'voll'; via = cands[j].via; break; }
        if (t === 'halb' && bester !== 'halb') { bester = 'halb'; via = cands[j].via; }
      }
      if (!bester) continue;
      var e = index[i].eintrag;
      // Hinweis-Einträge nur bei echtem Reim (sonst zu viele Fehlalarme)
      if (e.nur_hinweis && bester !== 'voll') continue;
      var hit = {
        wort: e.nur_hinweis ? '' : e.wort,
        nur_hinweis: !!e.nur_hinweis,
        form_e: e.form_e || null,
        art: e.art,
        stufe: e.stufe,
        kommentar: e.kommentar || null,
        typ: bester,
        via: via,
        teil: teil,
        anzeige: e.nur_hinweis ? '' : kapital(via === 'form_e' ? e.form_e : e.wort),
        eintrag: e
      };
      (bester === 'voll' ? res.voll : res.halb).push(hit);
    }
    sortiereTreffer(res.voll);
    sortiereTreffer(res.halb);
    return res;
  }

  // Adjektiv passend zum Genus des Nomens: f = -e, m = -er, n = -es
  // (Basis ist form_e, z. B. "fette" -> "fetter" / "fettes")
  function adjektivForm(a, genus) {
    var basis = a.form_e || a.wort;
    if (genus === 'm') return basis + 'r';
    if (genus === 'n') return basis.slice(0, -1) + 'es';
    return basis;
  }

  function baueKombis(vorHits, nachHits) {
    var kombis = [];
    vorHits.forEach(function (a) {
      if (a.art !== 'adjektiv' || a.nur_hinweis) return;
      nachHits.forEach(function (b) {
        if (b.art !== 'nomen' || b.nur_hinweis) return;
        var beideVoll = a.typ === 'voll' && b.typ === 'voll';
        var stufe = Math.min(3, Math.max(a.stufe, b.stufe) + (beideVoll ? 1 : 0));
        kombis.push({
          text: kapital(adjektivForm(a, b.eintrag.genus)) + ' ' + kapital(b.wort),
          stufe: stufe,
          beideVoll: beideVoll,
          vorname: a,
          nachname: b
        });
      });
    });
    // Doppelbeleidigung: zwei Nomen, die sich beide echt reimen (z. B. "Larper Schaumschläger")
    vorHits.forEach(function (a) {
      if (a.art !== 'nomen' || a.nur_hinweis || a.typ !== 'voll') return;
      nachHits.forEach(function (b) {
        if (b.art !== 'nomen' || b.nur_hinweis || b.typ !== 'voll') return;
        if (a.wort === b.wort) return;
        kombis.push({
          text: kapital(a.wort) + ' ' + kapital(b.wort),
          stufe: Math.max(a.stufe, b.stufe),
          beideVoll: true, paar: true,
          vorname: a, nachname: b
        });
      });
    });
    kombis.sort(function (x, y) {
      if (!!x.paar !== !!y.paar) return x.paar ? 1 : -1;
      if (x.beideVoll !== y.beideVoll) return x.beideVoll ? -1 : 1;
      if (y.stufe !== x.stufe) return y.stufe - x.stufe;
      // Gleichstand: Summe der Einzel-Schweregrade, dann alphabetisch
      var sx = x.vorname.stufe + x.nachname.stufe;
      var sy = y.vorname.stufe + y.nachname.stufe;
      if (sy !== sx) return sy - sx;
      return x.text.localeCompare(y.text, 'de');
    });
    return kombis;
  }

  function findeHinweise(spott, vorname, nachname) {
    var out = [];
    var namen = [vorname, nachname].filter(Boolean).map(function (n) {
      return String(n).trim().toLowerCase();
    });
    (spott || []).forEach(function (s) {
      if (namen.indexOf(String(s.name).toLowerCase()) !== -1) {
        out.push({ name: s.name, hinweis: s.hinweis });
      }
    });
    return out;
  }

  function bestimmeAmpel(r) {
    var schwer = false;
    r.voll.concat(r.halb).forEach(function (h) { if (h.stufe >= 3) schwer = true; });
    if (r.kombis.length || schwer || r.voll.some(function (h) { return h.stufe >= 2; })) return 'rot';
    if (r.voll.length || r.halb.length || r.hinweise.length) return 'gelb';
    return 'gruen';
  }

  /*
   * pruefe(vorname, nachname, daten, index?)
   *  daten = { woerter: [...], spott: [...] }
   *  index = optional vorberechnet mit baueIndex(daten.woerter)
   * Ergebnis: Kombis -> Volltreffer -> Halbreime -> Hinweise (Schlimmstes zuerst)
   */
  function pruefe(vorname, nachname, daten, index) {
    index = index || baueIndex(daten.woerter);
    var vor = pruefeTeil(vorname || '', index, 'vorname');
    var nach = nachname && String(nachname).trim() ? pruefeTeil(nachname, index, 'nachname') : null;

    var vorHits = vor.voll.concat(vor.halb);
    var nachHits = nach ? nach.voll.concat(nach.halb) : [];

    var voll = vor.voll.concat(nach ? nach.voll : []);
    var halb = vor.halb.concat(nach ? nach.halb : []);
    sortiereTreffer(voll);
    sortiereTreffer(halb);

    var r = {
      vorname: vor,
      nachname: nach,
      kombis: nach ? baueKombis(vorHits, nachHits) : [],
      voll: voll,
      halb: halb,
      hinweise: findeHinweise(daten.spott, vorname, nachname)
    };
    r.ampel = bestimmeAmpel(r);
    return r;
  }

  // "Fette Sau" -> "F***e S*u" (erster und letzter Buchstabe sichtbar)
  function zensiere(text) {
    return String(text || '').split(' ').map(function (w) {
      var ch = Array.from(w);
      if (ch.length <= 1) return w;
      if (ch.length === 2) return ch[0] + '*';
      return ch[0] + '*'.repeat(ch.length - 2) + ch[ch.length - 1];
    }).join(' ');
  }

  return {
    normalize: normalize,
    keys: keys,
    vergleiche: vergleiche,
    baueIndex: baueIndex,
    pruefe: pruefe,
    zensiere: zensiere,
    STOPP_HALBREIM: STOPP_HALBREIM
  };
});
