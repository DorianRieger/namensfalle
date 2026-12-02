/* Namensfalle – Oberfläche. Keine Speicherung, keine Cookies, keine Netzwerkanfragen außer den eigenen Datendateien. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var daten = null, index = null, letzte = null;

  // ---------- Hash: #Vorname-Nachname (innere Bindestriche als %2D) ----------
  function enc(s) { return encodeURIComponent(s).replace(/-/g, '%2D'); }
  function dec(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function hashSetzen(v, n) {
    var h = enc(v) + (n ? '-' + enc(n) : '');
    history.replaceState(null, '', '#' + h);
  }
  function hashLesen() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return null;
    var teile = h.split('-');
    return { v: dec(teile[0] || ''), n: dec(teile[1] || '') };
  }

  // ---------- DOM-Helfer (nur textContent, nie innerHTML) ----------
  function el(tag, klasse, text) {
    var e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text != null) e.textContent = text;
    return e;
  }
  function punkte(stufe) {
    return new Array(stufe + 1).join('●') + new Array(4 - stufe).join('○');
  }
  var STUFEN = { 1: 'ärgerlich', 2: 'fies', 3: 'richtig fies' };

  // Aufdecken: Klartext lebt nur in der Closure, nicht im DOM, bis jemand klickt.
  function aufdeckbar(wortEl, klartext, kommentarEl, kommentar) {
    var offen = false;
    var zensiert = Reim.zensiere(klartext);
    wortEl.textContent = zensiert;
    var b = el('button', 'aufdecken', 'Aufdecken');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      offen = !offen;
      wortEl.textContent = offen ? klartext : zensiert;
      b.textContent = offen ? 'Zudecken' : 'Aufdecken';
      b.setAttribute('aria-pressed', offen ? 'true' : 'false');
      if (kommentarEl) kommentarEl.hidden = !offen;
    });
    if (kommentarEl) { kommentarEl.textContent = kommentar || ''; kommentarEl.hidden = true; }
    return b;
  }

  function hinweisKarte(meta, stufe) {
    var li = el('li', 'treffer treffer-hinweis');
    var kopf = el('div', 'treffer-kopf');
    var links = el('div');
    links.appendChild(el('div', 'wort', 'Eine diskriminierende Beleidigung. Aus Rücksicht nennen wir sie nicht.'));
    links.appendChild(el('div', 'meta', meta));
    var st = el('div', 'stufe');
    st.appendChild(el('span', 'punkte', punkte(stufe)));
    st.appendChild(document.createTextNode(' ' + STUFEN[stufe]));
    kopf.appendChild(links);
    kopf.appendChild(st);
    li.appendChild(kopf);
    return li;
  }

  function karte(klartext, meta, stufe, kommentar) {
    var li = el('li', 'treffer');
    var kopf = el('div', 'treffer-kopf');
    var links = el('div');
    var wort = el('div', 'wort');
    links.appendChild(wort);
    links.appendChild(el('div', 'meta', meta));
    var k = kommentar ? el('p', 'kommentar') : null;
    var rechts = el('div');
    var st = el('div', 'stufe');
    st.appendChild(el('span', 'punkte', punkte(stufe)));
    st.appendChild(document.createTextNode(' ' + STUFEN[stufe]));
    rechts.appendChild(st);
    rechts.appendChild(aufdeckbar(wort, klartext, k, kommentar));
    kopf.appendChild(links);
    kopf.appendChild(rechts);
    li.appendChild(kopf);
    if (k) li.appendChild(k);
    return li;
  }

  function gruppe(titel, text, items) {
    if (!items.length) return null;
    var g = el('div', 'gruppe');
    g.appendChild(el('h3', null, titel));
    g.appendChild(el('p', null, text));
    var ul = el('ul', 'liste');
    items.forEach(function (i) { ul.appendChild(i); });
    g.appendChild(ul);
    return g;
  }

  var AMPEL = {
    rot: ['ampel-rot', 'Autsch – hier lohnt sich ein zweiter Blick.', 'Da reimt sich etwas, das auf dem Schulhof gern gerufen wird.'],
    gelb: ['ampel-gelb', 'Nicht ganz ohne, aber kein Drama.', 'Ein paar Anklänge gibt es. Schau dir an, wie sehr dich das stört.'],
    gruen: ['ampel-gruen', 'Sieht gut aus.', 'Uns fällt nichts Gemeines ein. Ganz ausschließen können wir es nie.']
  };

  function zeige(v, n, ohneScroll) {
    var r = Reim.pruefe(v, n, daten, index);
    var top = r.kombis[0] ? r.kombis[0].text : (r.voll[0] ? r.voll[0].anzeige : (r.halb[0] ? r.halb[0].anzeige : ''));
    letzte = { v: v, n: n, top: top ? Reim.zensiere(top) : '' };
    var box = $('ergebnis');
    box.textContent = '';

    var a = AMPEL[r.ampel];
    var banner = el('div', 'ampel ' + a[0]);
    banner.appendChild(el('h2', null, a[1]));
    banner.appendChild(el('p', null, a[2]));
    box.appendChild(banner);

    var kombis = r.kombis.slice(0, 5).map(function (k) {
      return karte(k.text, '„' + (v + ' ' + n).trim() + '“ klingt wie …', k.stufe, k.nachname.kommentar || k.vorname.kommentar);
    });
    var voll = r.voll.slice(0, 8).map(function (h) {
      if (h.nur_hinweis) return hinweisKarte((h.teil === 'vorname' ? v : n) + ' reimt sich auf …', h.stufe);
      return karte(h.anzeige, (h.teil === 'vorname' ? v : n) + ' reimt sich auf …', h.stufe, h.kommentar);
    });
    var halb = r.halb.slice(0, 6).map(function (h) {
      if (h.nur_hinweis) return hinweisKarte((h.teil === 'vorname' ? v : n) + ' klingt ähnlich wie …', h.stufe);
      return karte(h.anzeige, (h.teil === 'vorname' ? v : n) + ' klingt ähnlich wie …', h.stufe, h.kommentar);
    });
    var hin = r.hinweise.map(function (h) {
      var li = el('li', 'hinweis');
      li.appendChild(el('strong', null, h.name + ': '));
      li.appendChild(document.createTextNode(h.hinweis));
      return li;
    });

    [
      gruppe('Die Kombination', 'Vor- und Nachname zusammen. Das ist die Variante, die Kinder am liebsten finden.', kombis),
      gruppe('Reimt sich', 'Einzelne Namen, die sich fast eins zu eins reimen.', voll),
      gruppe('Klingt ähnlich', 'Weniger sicher, aber manche Kinder sind da sehr einfallsreich.', halb),
      gruppe('Zum Wissen', 'Kein Reim, aber gut zu wissen.', hin)
    ].forEach(function (g) { if (g) box.appendChild(g); });

    box.hidden = false;
    $('wege').hidden = false;
    $('teilen-info').hidden = true;
    if (!ohneScroll) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function pruefen() {
    var v = $('vorname').value.trim();
    var n = $('nachname').value.trim();
    var f = $('fehler');
    if (!v && !n) {
      f.textContent = 'Bitte gib einen Namen ein.';
      f.hidden = false;
      $('vorname').focus();
      return;
    }
    f.hidden = true;
    hashSetzen(v, n);
    zeige(v, n);
  }

  function teilen() {
    var url = location.href;
    var titel = 'Namensfalle';
    var text = 'Ich habe ' + ((letzte && (letzte.v + ' ' + letzte.n).trim()) || 'einen Namen') + ' bei der Namensfalle geprüft.' + (letzte && letzte.top ? ' Der Schulhof würde vielleicht sagen: ' + letzte.top : '');
    var info = $('teilen-info');
    function meld(t) { info.textContent = t; info.hidden = false; }
    if (navigator.share) {
      navigator.share({ title: titel, text: text, url: url }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { meld('Link kopiert.'); }, function () { meld(url); });
    } else {
      meld(url);
    }
  }

  function zurueck(fokus) {
    $('ergebnis').hidden = true;
    $('wege').hidden = true;
    history.replaceState(null, '', location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    $(fokus).focus();
  }

  function start() {
    $('formular').addEventListener('submit', function (e) { e.preventDefault(); pruefen(); });
    $('weg-neu').addEventListener('click', function () {
      $('vorname').value = ''; $('nachname').value = ''; zurueck('vorname');
    });
    $('weg-eigen').addEventListener('click', function () {
      $('vorname').value = ''; $('nachname').value = ''; zurueck('vorname');
      $('fehler').textContent = 'Gib jetzt deinen eigenen Namen ein.';
      $('fehler').hidden = false;
    });
    $('teilen').addEventListener('click', teilen);

    var h = hashLesen();
    if (h && (h.v || h.n)) {
      $('vorname').value = h.v;
      $('nachname').value = h.n;
      zeige(h.v, h.n);
    } else if (document.body.dataset.auto) {
      // Namensseite: vorgerendertes Ergebnis durch die interaktive Version ersetzen
      zeige($('vorname').value.trim(), $('nachname').value.trim(), true);
    }
  }

  function laden(datei) {
    return fetch('/data/' + datei).then(function (r) {
      if (!r.ok) throw new Error(datei);
      return r.json();
    });
  }

  Promise.all([laden('schimpfwoerter.json'), laden('namen_als_spott.json'), laden('hinweise.json')]).then(function (res) {
    daten = { woerter: res[0], spott: res[1] };
    index = Reim.baueIndex(daten.woerter.concat(res[2]));
    start();
  }).catch(function () {
    var f = $('fehler');
    f.textContent = 'Die Daten konnten nicht geladen werden. Bitte lade die Seite neu.';
    f.hidden = false;
  });
})();
