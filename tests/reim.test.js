'use strict';
// Aufruf: node tests/reim.test.js  -> muss grün sein
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Reim = require('../src/reim.js');

const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8'));
const daten = { woerter: read('schimpfwoerter.json'), spott: read('namen_als_spott.json') };
const hinweise = read('hinweise.json');
const index = Reim.baueIndex(daten.woerter);
const indexH = Reim.baueIndex(daten.woerter.concat(hinweise));

let ok = 0, fail = 0;
function test(name, fn) {
  try { fn(); ok++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

console.log('Namensfalle – Reim-Engine Tests');

// Pflicht-Tests nach BAUPLAN 5.6
test('Jette -> Volltreffer "fett" (Anzeige "Fette")', () => {
  const r = Reim.pruefe('Jette', '', daten, index);
  const h = r.voll.find(x => x.wort === 'fett');
  assert.ok(h, 'kein Volltreffer fett');
  assert.strictEqual(h.anzeige, 'Fette');
});

test('Rau -> Volltreffer "Sau"', () => {
  const r = Reim.pruefe('Rau', '', daten, index);
  assert.ok(r.voll.some(x => x.wort === 'Sau'), 'kein Volltreffer Sau');
});

test('Jette + Rau -> erste Kombi ist "Fette Sau"', () => {
  const r = Reim.pruefe('Jette', 'Rau', daten, index);
  assert.ok(r.kombis.length > 0, 'keine Kombi');
  assert.strictEqual(r.kombis[0].text, 'Fette Sau');
});

test('Paul -> Volltreffer "faul"', () => {
  const r = Reim.pruefe('Paul', '', daten, index);
  assert.ok(r.voll.some(x => x.wort === 'faul'), 'kein Volltreffer faul');
});

test('Horst -> Hinweis aus namen_als_spott.json', () => {
  const r = Reim.pruefe('Horst', '', daten, index);
  assert.ok(r.hinweise.length > 0, 'kein Hinweis');
});

test('Anna -> kein Halbreim (Stoppliste: "a" darf nichts matchen)', () => {
  const r = Reim.pruefe('Anna', '', daten, index);
  assert.strictEqual(r.halb.length, 0, 'Halbreime gefunden: ' + r.halb.map(h => h.wort).join(', '));
});

test('normalize("Hyäne") === "hiene" (ie-Regel läuft vor ä->e und y->i)', () => {
  assert.strictEqual(Reim.normalize('Hyäne'), 'hiene');
});

test('Jedes Schimpfwort als Name eingegeben -> mindestens 1 Volltreffer (auch es selbst)', () => {
  const schlecht = [];
  daten.woerter.forEach(e => {
    const r = Reim.pruefe(e.wort, '', daten, index);
    if (!r.voll.some(h => h.eintrag === e)) schlecht.push(e.wort);
    if (e.form_e) {
      const r2 = Reim.pruefe(e.form_e, '', daten, index);
      if (!r2.voll.some(h => h.eintrag === e)) schlecht.push(e.form_e);
    }
  });
  assert.deepStrictEqual(schlecht, [], 'ohne Selbsttreffer: ' + schlecht.join(', '));
});

// Zusatz-Tests (Hilfsfunktionen und Beispiele aus dem Plan)
test('normalize/keys-Beispiele aus 5.2', () => {
  assert.strictEqual(Reim.keys(Reim.normalize('Jette')).k2, 'ete');
  assert.strictEqual(Reim.keys(Reim.normalize('Fette')).k2, 'ete');
  assert.strictEqual(Reim.keys(Reim.normalize('Rau')).k1, 'W');
  assert.strictEqual(Reim.keys(Reim.normalize('Sau')).k1, 'W');
  assert.strictEqual(Reim.keys(Reim.normalize('Paul')).k1, 'Wl');
  assert.strictEqual(Reim.keys(Reim.normalize('faul')).k1, 'Wl');
  assert.strictEqual(Reim.normalize('Peter'), 'peta');
});

test('Kombi passt grammatisch zum Genus (n: "Fettes Schwein", m: "Fetter Furz")', () => {
  const n = Reim.pruefe('Jette', 'Stein', daten, index);
  assert.ok(n.kombis.some(k => k.text === 'Fettes Schwein'), 'kein "Fettes Schwein": ' + n.kombis.map(k => k.text).join(', '));
  const m = Reim.pruefe('Jette', 'Kurz', daten, index);
  assert.ok(m.kombis.some(k => k.text === 'Fetter Furz'), 'kein "Fetter Furz": ' + m.kombis.map(k => k.text).join(', '));
});

test('Jedes Nomen hat ein gültiges Genus (f/m/n)', () => {
  const schlecht = daten.woerter.filter(e => e.art === 'nomen' && ['f', 'm', 'n'].indexOf(e.genus) === -1);
  assert.deepStrictEqual(schlecht.map(e => e.wort), []);
});

test('zensiere("Fette Sau") === "F***e S*u"', () => {
  assert.strictEqual(Reim.zensiere('Fette Sau'), 'F***e S*u');
});

test('Sortierung: Schlimmstes zuerst (Stufe absteigend)', () => {
  const r = Reim.pruefe('Hans', '', daten, index);
  for (let i = 1; i < r.voll.length; i++) {
    assert.ok(r.voll[i - 1].stufe >= r.voll[i].stufe, 'Volltreffer nicht sortiert');
  }
});

test('Hinweis-Einträge: keine lesbaren Wörter, nie in Kombis, nie mit Klartext', () => {
  hinweise.forEach(h => { assert.ok(!h.wort && !h.form_e, 'lesbares Wort in hinweise.json'); });
  const treffer = [];
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'vornamen.json'), 'utf8')).forEach(n => {
    const r = Reim.pruefe(n.name, '', daten, indexH);
    r.voll.concat(r.halb).filter(x => x.nur_hinweis).forEach(x => { assert.strictEqual(x.anzeige, ''); treffer.push(n.name); });
    assert.ok(r.kombis.every(k => !k.vorname.nur_hinweis && !k.nachname.nur_hinweis));
  });
  console.log('       Vornamen mit Hinweis: ' + treffer.length + ' (' + treffer.slice(0, 12).join(', ') + ')');
});

console.log('\n' + ok + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
