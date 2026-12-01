# BAUPLAN – Namensfalle (Arbeitstitel)

> **An den ausführenden Agenten (Haiku):** Dieses Dokument ist deine Spezifikation. Halte dich wörtlich daran.
> Arbeite **Phase für Phase**. Am Ende jeder Phase: Stopp, kurze Zusammenfassung an Dorian (3–5 Sätze), auf sein OK warten.
> Lege zu Beginn jeder Phase eine Task-Liste an (TaskCreate) und hake ab. Keine Extras, die hier nicht stehen.
> Wenn etwas unklar ist oder dieser Plan einer Anweisung von Dorian widerspricht: **fragen, nicht raten.**

---

## 1. Die Idee in drei Sätzen

Eine deutschsprachige Website, die Vor- und Nachnamen auf **Schimpfwort-Reime** prüft – einzeln und kombiniert (Beispiel: *Jette Rau → „Fette Sau“*).
Hauptzielgruppe: werdende Eltern („Prüf den Namen, bevor's der Schulhof tut“). Zweitzielgruppe: alle, die ihren eigenen Namen oder den von Freunden testen wollen (Spaß, Teilen).
Kein Server, keine KI, **keine Datenspeicherung** – alles läuft im Browser, Ergebnisse werden nur über die Teilen-Funktion des Geräts oder per Download weitergegeben.

## 2. Name & Domain

| Rang | Domain | Website-Name | Claim |
|---|---|---|---|
| **1 (Empfehlung)** | **namensfalle.de** | **Namensfalle** | Prüf den Namen, bevor's der Schulhof tut. |
| 2 | namensretter.de | Namensretter | Wir finden die fiesen Reime – bevor es andere tun. |
| 3 | namensreim.de | Namensreim | Was reimt sich auf deinen Namen? Die ehrliche Antwort. |

- Verfügbarkeit ist **ungeprüft** → Dorian prüft in Phase 0.
- **.de kann man (Stand Recherche) nicht über Cloudflare Registrar kaufen.** Kaufen bei INWX oder Namecheap (oder dort, wo amatacapracashmere.de liegt), danach Nameserver auf Cloudflare zeigen lassen.
- Bis zur Entscheidung heißt alles im Code „Namensfalle“. Name ist zentral in `site.config.json` → später an einer Stelle änderbar.

## 3. Accounts – keine neuen nötig

| Dienst | Nutzen | Begründung |
|---|---|---|
| **Cloudflare** | Account von dorian@swiftpandasupply.com (dort läuft schon das M.A.P.) | Mehrere Sites pro Account sind normal; Tracking ins M.A.P. ist dann trivial. |
| **GitHub** | DorianRieger, neues Repo `namensfalle` | Push → Cloudflare Pages baut automatisch. |
| **Google Search Console** | bestehender Google-Account, neue Property | Beliebig viele Properties pro Account. |
| **AdSense (später)** | **kein neuer Account!** Seite zum bestehenden AdSense-Konto hinzufügen | Google erlaubt nur ein AdSense-Konto pro Zahlungsempfänger. Ein zweites gefährdet beide. |
| **E-Mail** | Cloudflare Email Routing: `hallo@<domain>` → bestehendes Gmail | Kostenlos, kein neues Postfach. |

Ausnahme: Falls Dorian die Seite später verkaufen will, kann man sie dann in einen eigenen Cloudflare-Account umziehen. Jetzt nicht nötig.

## 4. Technik – feste Regeln

- **Reines HTML/CSS/Vanilla-JS.** Kein Framework, kein npm-Paket. Ein Node-Skript `build.js` (nur Node-Bordmittel: `fs`, `path`) erzeugt die statischen Seiten.
- **Keine externen Ressourcen**: keine CDNs, **keine Google Fonts** (in Deutschland ein bekannter Abmahngrund), keine externen Skripte. Systemschriften verwenden.
- **Keine Cookies, kein localStorage, keine Formular-Übermittlung an Server.** Eingaben verlassen den Browser nie.
- Eingegebene Namen stehen nur im **URL-Hash** (`/#jette-rau`) – der Hash wird nie an einen Server gesendet.
- Mobile first, ab 360 px Breite sauber, keine horizontale Scrollbar.
- Gesamtgröße der Startseite inkl. JS und Daten: Ziel < 300 KB.

**Cloudflare Pages Einstellungen:** Framework: None · Build command: `node build.js` · Output: `dist` · Umgebungsvariable `NODE_VERSION=20`.

### Ordnerstruktur
```
/src
  index.html          Startseite (Template)
  name.html           Template für Namensseiten
  page.html           Template für Impressum/Datenschutz/Über
  style.css
  app.js              UI-Logik (Eingabe, Ergebnis, Reveal, Teilen)
  reim.js             Reim-Engine (reine Funktionen, keine DOM-Zugriffe)
/data
  schimpfwoerter.json
  vornamen.json
  nachnamen.json
  namen_als_spott.json
/tests
  reim.test.js        node tests/reim.test.js → muss grün sein
site.config.json      { "name": "Namensfalle", "domain": "namensfalle.de", "claim": "..." }
build.js
```

## 5. Die Reim-Engine (Herzstück)

### 5.1 Normalisierung `normalize(wort)` – Reihenfolge ist wichtig!
1. Kleinschreiben, trimmen, alles außer Buchstaben und ä ö ü ß entfernen.
2. Ersetzungen **in genau dieser Reihenfolge**:
   `sch→S` · `ch→X` · `ck→k` · `ph→f` · `th→t` · `qu→kw` · `tz→z` · `dt→t` · `x→ks` · `ß→s` · `ie→i` · `äu→Y` · `eu→Y` · `ei→A` · `ey→A` · `ai→A` · `ay→A` · `au→W` · `ä→e` · `y→i` · `v→f`
   (Großbuchstaben S, X, Y, A, W sind interne Einzelzeichen: S=sch-Laut, X=ch-Laut, Y=oi-Laut, A=ai-Laut, W=au-Laut.)
3. Doppelte Buchstaben zusammenziehen (`tt→t`, `nn→n`, `ee→e` …).
4. Dehnungs-h entfernen: `h` nach Vokal, wenn danach Konsonant oder Wortende folgt.
5. Auslautverhärtung am Wortende: `b→p`, `d→t`, `g→k`.
6. Wortende `er` → `a` (Peter → peta).

**Vokal-Kerne** = `a e i o u ö ü A W Y`.

### 5.2 Schlüssel
- `k1` = ab dem **letzten** Vokalkern bis zum Ende.
- `k2` = ab dem **vorletzten** Vokalkern bis zum Ende (nur wenn ≥ 2 Kerne).
- `einsilbig` = genau 1 Kern.

Beispiele: Jette → `jete` → k2 `ete` · Fette → `fete` → k2 `ete` · Rau → `rW` → k1 `W` · Sau → `sW` → k1 `W` · Paul → `pWl` → k1 `Wl` · faul → k1 `Wl`.

### 5.3 Treffer-Regeln
- **Volltreffer:** beide mehrsilbig und `k2` gleich **ODER** beide einsilbig und `k1` gleich.
- **Halbreim:** `k1` gleich, aber kein Volltreffer – **nur wenn** `k1` mindestens 2 Zeichen hat **und** nicht in der Stoppliste ist: `["e","a","i","o","u","en","el","an","in","on"]`.
- Jedes Schimpfwort kann im JSON ein Feld `keys_override` haben – dann gelten diese Schlüssel statt der berechneten.

### 5.4 Kombination Vor- + Nachname
Für jeden Treffer A beim Vornamen und B beim Nachnamen:
- A ist `adjektiv` und B ist `nomen` → Kombi „**A_e-Form B**“ (z. B. „Fette Sau“). Adjektive werden in der e-Form angezeigt (`form_e`).
- Beide Volltreffer → Kombi kommt **ganz nach oben**.
- Schweregrad der Kombi = Maximum von A und B, +1 wenn beide Volltreffer (max. 3).

### 5.5 Sortierung des Ergebnisses
1. Kombis (Schwere absteigend) → 2. Volltreffer (Schwere absteigend) → 3. Halbreime → 4. Hinweis aus `namen_als_spott.json`.
**Schlimmstes immer zuerst.**

### 5.6 Pflicht-Tests (`tests/reim.test.js`, alle müssen bestehen)
- Jette → enthält Volltreffer „fett“ (Anzeige „Fette“)
- Rau → enthält Volltreffer „Sau“
- Jette + Rau → erste Kombi ist „Fette Sau“
- Paul → enthält Volltreffer „faul“
- Horst → Hinweis aus `namen_als_spott.json` vorhanden
- Anna → **kein** Treffer über Halbreim-Stoppliste („a“ darf nichts matchen)
- normalize("Hyäne") === "hiene" → nach Regeln: prüfen, dass `ie`-Regel **vor** `ä→e` und `y→i` läuft und daher hier nicht greift
- Kein Wort aus der Liste matcht sich nicht selbst (jedes Schimpfwort als Name eingegeben → mindestens 1 Volltreffer)

## 6. Daten

### 6.1 `schimpfwoerter.json` – Ziel ca. 250 Einträge
```json
{ "wort": "fett", "form_e": "fette", "art": "adjektiv", "stufe": 2,
  "kommentar": "Der Klassiker auf jedem Schulhof – leider.", "keys_override": null }
```
- `art`: `adjektiv` | `nomen`
- `stufe`: 1 = neckisch (faul, lahm, Pups) · 2 = fies (fett, dumm, Sau, Zicke) · 3 = heftig (vulgäre Ausdrücke)
- **Hart ausgeschlossen:** rassistische, homofeindliche, behindertenfeindliche, religionsfeindliche Begriffe und alles, was sich gegen Gruppen richtet. Keine sexuellen Ausdrücke über Stufe-3-Alltagsvulgär hinaus. (Grund: Ethik **und** Werbetauglichkeit.)
- Schwerpunkt: Wörter, die Kinder und Jugendliche **tatsächlich** benutzen (Tiere, Körper, Dummheit, Gestank, Faulheit, Aussehen).
- `kommentar`: max. 1 Satz, Hebammen-Ton (siehe Abschnitt 8). Nur für ca. die 60 häufigsten Treffer nötig, sonst `null`.

### 6.2 `vornamen.json` / `nachnamen.json`
- ca. 300 häufige Vornamen in DACH (aktuelle Baby-Hits + Klassiker der Eltern-Generation), Feld `geschlecht`: `w` | `m` | `u`.
- ca. 200 häufige Nachnamen (Müller, Schmidt, Schneider … plus typische Kurznamen wie Rau, Kraus, Lang).
- Format: `{ "name": "Jette", "slug": "jette", "geschlecht": "w" }`

### 6.3 `namen_als_spott.json`
Namen, die selbst als Spott benutzt werden: Horst, Otto, Uschi, Heini, Kevin, Chantal, Willi, Käthe, Lieschen …
Format: `{ "name": "Horst", "hinweis": "„Horst“ wird oft als Spottwort für einen Trottel benutzt." }`

## 7. Seiten & Ablauf

### 7.1 Startseite `/`
1. **Hero:** Website-Name, Claim, ein Satz: „Gib Vor- und Nachnamen ein. Wir zeigen dir, was der Schulhof daraus machen könnte – das Schlimmste zuerst.“
2. **Drei Einstiege als Tabs** (ändern nur Überschrift & Platzhalter, Logik gleich): *Für dein Baby* (Standard) · *Für dich selbst* · *Für Freunde & Familie*.
3. **Eingabe:** Vorname (Pflicht), Nachname (optional), Button „Namen prüfen“.
4. **Ergebnis** (gleiche Seite, darunter):
   - Kopfzeile mit Ampel: 🔴 „Achtung, da gibt's was“ / 🟡 „Ein paar Kleinigkeiten“ / 🟢 „Sauber! Kaum Angriffsfläche“.
   - Trefferkarten: Wort **zensiert** (`F***e S*u` = erster und letzter Buchstabe sichtbar), Schwere-Badge (neckisch / fies / heftig), Tipp/Klick → aufdecken, darunter Kommentar.
   - Hinweis zur Einordnung (immer sichtbar, klein): „Nur weil sich etwas reimt, wird ein Kind nicht gehänselt. Aber gut, es vorher zu wissen.“
5. **Ende-Block – drei Wege:** „Noch einen Namen prüfen“ · „Deinen eigenen Namen prüfen“ · „Namensideen finden“ (→ Seite „Kommt bald“, Phase 7).
6. **Teilen:** Button „Ergebnis teilen“ → `navigator.share` mit Text + Link (Hash-URL). Fallback: Link kopieren. Geteilter Text zeigt **zensierte** Wörter.

### 7.2 Namensseiten `/name/<slug>/` und `/nachname/<slug>/` (vom Build erzeugt)
- Title: „Was reimt sich auf Jette? Fiese Reime & Spitzname-Check | Namensfalle“
- H1 „Was reimt sich auf Jette?“, Ergebnis wie oben (vorgerendert, zensiert, Reveal per JS), kurzer Absatz aus Bausteinen (Silbenzahl, Anzahl Treffer, Schwere), Prüf-Widget „Teste Jette mit deinem Nachnamen“, Links zu 6 Namen mit gleichem Schlüssel.
- **Seiten mit 0 Treffern bekommen `<meta name="robots" content="noindex">`** (sonst dünner Inhalt).
- Übersichtsseiten `/namen/` und `/nachnamen/` mit A–Z-Liste.

### 7.3 Pflichtseiten
`/impressum/`, `/datenschutz/`, `/ueber/` – Inhalte siehe Phase 5. Footer-Links auf jeder Seite.

### 7.4 SEO-Grundlagen (Build)
`sitemap.xml` (nur indexierbare Seiten), `robots.txt`, Canonical-Tags, Meta-Description pro Seite, `lang="de"`, saubere H1/H2.

## 8. Ton & Design

**Stimme:** wie eine erfahrene, herzliche Hebamme. Duzen, kurze Sätze, ehrlich, nie zynisch, nie über Familien lustig machen.
- Gut: „Ehrlich gesagt: Den würde ich mir zweimal überlegen.“ · „Keine Sorge – das kriegt ihr hin.“ · „Sauber! Da haben die Kids auf dem Schulhof wenig in der Hand.“
- Schlecht: „Dieser Name ist ein Desaster.“ · Behördendeutsch · Emojis-Flut.

**Design:** warm, weich, freundlich – nicht „Generator-Tool“.
- Farben (als CSS-Variablen): Hintergrund `#FFF8F1` (Creme), Text `#2B2A33`, Akzent `#E8685A` (Koralle), Sekundär `#7FB7A8` (Salbei), Warnung `#F2B84B`.
- Große abgerundete Karten (16 px Radius), viel Weißraum, Systemschrift, Buttons groß und daumenfreundlich.
- Logo: reine Wortmarke „Namensfalle“ in Akzentfarbe.
- Dark Mode: nicht nötig in v1.

## 9. Phasen

### Phase 0 – Dorian (ca. 20 Min.)
- [ ] Domains prüfen (INWX/Namecheap): namensfalle.de → namensretter.de → namensreim.de. **Noch nicht kaufen.**
- [ ] Leeres GitHub-Repo `DorianRieger/namensfalle` anlegen.
- [ ] Haiku Bescheid geben → Phase 1 startet.

### Phase 1 – Reim-Engine & Daten (Haiku)
- [ ] Ordnerstruktur + `site.config.json` anlegen.
- [ ] `reim.js` exakt nach Abschnitt 5.
- [ ] Alle vier JSON-Dateien nach Abschnitt 6.
- [ ] `tests/reim.test.js` mit allen Pflicht-Tests → **muss grün sein**.
- [ ] Ausgabe an Dorian: Testergebnis + 10 Beispiel-Prüfungen (Name → Top-3-Treffer) zur Kontrolle.
- **Stopp.**

### Phase 2 – Startseite & Ergebnis (Haiku)
- [ ] `index.html`, `style.css`, `app.js` nach 7.1 und 8.
- [ ] Reveal, Teilen, Hash-URL, drei Wege am Ende.
- [ ] Lokal testen; Screenshot der Seite (mobil 390 px + Desktop) an Dorian senden.
- **Stopp.**

### Phase 3 – Namensseiten & Build (Haiku)
- [ ] `build.js` erzeugt `dist/` inkl. aller Namensseiten, Übersichten, Sitemap, robots.txt.
- [ ] `noindex`-Regel für 0-Treffer-Seiten.
- [ ] Ausgabe: Anzahl erzeugter Seiten, Anzahl indexierbar, 3 Beispiel-URLs.
- **Stopp.**

### Phase 4 – Live auf pages.dev (Haiku + Dorian)
- [ ] Haiku: Repo per GitHub-Tool hinzufügen (Push-Zugriff) und Code pushen.
- [ ] **Dorian:** Cloudflare (SPS-Account) → Workers & Pages → Create → Pages → mit GitHub-Repo verbinden → Einstellungen aus Abschnitt 4.
- [ ] Dorian testet `namensfalle.pages.dev` auf dem Handy.
- **Stopp.**

### Phase 5 – Rechtstexte (Haiku, Dorian füllt Lücken)
- [ ] **Impressum** mit Platzhaltern, die Dorian ausfüllt: Firmenname, Anschrift (China), vertretungsberechtigte Person, E-Mail `hallo@<domain>`, ggf. Handelsregister. Haiku erfindet **keine** Daten.
- [ ] **Datenschutzerklärung**, kurz und ehrlich: keine Speicherung von Eingaben, keine Cookies, Hosting über Cloudflare (Server-Logs durch Cloudflare, Datenübermittlung USA, EU-US Data Privacy Framework), Teilen nur über Gerätefunktion, Kontakt. Abschnitt zur Besucherzählung erst einfügen, wenn Phase 6 das M.A.P.-Skript einbaut.
- [ ] **Über uns / Hinweis:** Zweck der Seite (Eltern helfen, Hänseleien vorbeugen), augenzwinkernder Disclaimer: Reime sind automatisch erzeugt, nicht immer perfekt, kein Grund zur Panik.
- [ ] Hinweis an Dorian: Texte sind sorgfältig erstellte Entwürfe, keine Rechtsberatung.
- **Stopp.**

### Phase 6 – Domain & Google (Dorian, Haiku begleitet)
- [ ] Domain kaufen, Nameserver auf Cloudflare setzen, in Pages als Custom Domain hinzufügen (www → Weiterleitung auf Hauptdomain).
- [ ] Cloudflare Email Routing: `hallo@` → Dorians Gmail.
- [ ] Search Console: Property anlegen, per DNS verifizieren, `sitemap.xml` einreichen.
- [ ] M.A.P.-Zählskript: **erst nach Dorians ausdrücklichem OK** einbauen; dann Datenschutz ergänzen.
- [ ] `site.config.json` auf finale Domain umstellen, neu deployen.

### Phase 7 – Später (nicht jetzt bauen)
- Reels (Küchentisch-Szene, Eltern prüfen den Namen, 15–25 s, Schimpfwörter unkenntlich).
- Teilbare Ergebnis-Karte als Bild (Canvas, lokal erzeugt).
- Initialen-Check (z. B. Initialen, die ein Wort ergeben).
- Namensgenerator mit Familienwurzeln (Großeltern, Herkunft) – zweites Produkt auf derselben Seite.
- Monetarisierung: Affiliate (Babyprodukte) zuerst, AdSense über **bestehendes** Konto, sobald Traffic da ist.

## 10. Erfolgskriterien & Abbruch
- Nach 3 Monaten: mindestens einige Namensseiten ranken (Search Console zeigt Impressionen) und ~1.000 Besucher/Monat.
- Sonst: stoppen oder Konzept anpassen. Kosten bis dahin: nur die Domain.
