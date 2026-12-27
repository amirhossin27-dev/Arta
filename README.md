# Arta 💞 – Liebe, Sport & Genuss

Arta ist eine App für Paare: Ihr plant zusammen Sport, Essen und Einkäufe, motiviert euch gegenseitig und schickt euch zwischendurch kleine Liebesbotschaften.

Sie läuft als **Web-App im Browser** und lässt sich wie eine normale App auf den Home-Bildschirm legen (PWA). Sie braucht **kein Konto**: Alle Daten liegen auf euren Handys. Für den Echtzeit-Sync wandert zusätzlich eine **Ende-zu-Ende-verschlüsselte** Kopie durch eine kleine Firebase-Datenbank.

## Was Arta kann

Unten liegen fünf Bereiche (Heute, Sport, Essen, Wir, Spiele) und der rote **Plus-Knopf** zum Eintragen: Essen, Essensfoto, Sport, Einkauf, Termin, Notiz, Tagebuch, Botschaft oder ein Herz. Farben stehen für Personen: Gelb bist du, Rosa ist dein Schatz, Rot seid ihr zusammen.

**🏠 Heute**
- Drei Zahlen auf einen Blick: übrige Kalorien, Schritte und offene Einkäufe. Antippen öffnet den passenden Bereich
- Die neueste Botschaft vom Schatz, sonst die „Frage des Tages“, mit Herz zum Zurückschicken
- „Heute noch“: Sport, Routinen und Termine nach Uhrzeit zum Abhaken, darunter die nächsten Termine
- Die zwei Symbole oben rechts öffnen den Tag von dir (Stimmung, Einheiten, Schritte, Routinen, Herzpunkte mit Paar-Level, Paar-Sync und Einstellungen) und den von deinem Schatz (mit Anfeuern-Knopf)
- **🌿 Gesundheit:** ein Tipp des Tages (rund 50 Tipps zu Vitaminen, Hausmitteln wie Schwarzkümmelöl, Schlaf, Trinken, Darm und Kopf – passend zur Jahreszeit) und tägliche Routinen zum Abhaken, z. B. Vitamin D am Morgen oder Schwarzkümmelöl am Abend. Jede Person pflegt ihre eigenen; der Schatz sieht, was geschafft ist, und kann mit einem Tipp liebevoll erinnern. Arta erinnert zur Uhrzeit (Einblendung bzw. Mitteilung), und „In den Kalender“ legt einen täglichen Termin mit Hinweis an, der sich auch bei geschlossener App meldet. Alle Routinen geschafft = 3 Herzpunkte.

**💪 Sport**
- Ganz oben die nächste Einheit zum Starten, darunter dein Plan und der von deinem Schatz
- Gemeinsames Wochenziel als Balken in euren Farben und die Paar-Serie
- Jeden Tag ein neues Angebot an Grundeinheiten: 5 für zuhause, 3 für draußen und 2 Partner-Übungen
- 50 Übungen mit Anleitung, Dauer, Schwierigkeit und kcal (berechnet aus eurem Gewicht)
- Einplanen für dich, deinen Schatz (als kleine Challenge 😜) oder euch beide, mit Uhrzeit, bis zu 2 Wochen im Voraus
- Eingebauter Timer, Wochenansicht und Bonuspunkte, wenn ihr eine gemeinsame Einheit beide schafft
- **Schritte** von euch beiden als zwei Balken. Dahinter stecken Tagesziel, kleines Schritte-Duell und eure Woche. Mitzählen über den Bewegungssensor, solange Arta offen ist (das Display bleibt dafür an), oder die Zahl aus der Health-App / Google Fit eintragen. Web-Apps dürfen nicht auf Apple Health oder Google Fit zugreifen und im Hintergrund keine Sensoren lesen – deshalb dieser Weg.
- **Automatisch aus Apple Health (iPhone):** Ein Kurzbefehl liest die Schritte von heute und schickt sie an euren Live-Raum, auch wenn Arta zu ist. Mit einer Automation („App wird geschlossen“ / Tageszeit) läuft das von allein. Die Anleitung mit Kopier-Knöpfen steht in Arta unter Sport → Schritte → „Eintragen und Woche“ → „Apple Health verbinden“.

**🥗 Essen**
- Eine große Zahl zeigt, wie viele Kalorien heute noch gehen (Tagesziel + Sport − Essen). Eiweiß, Kohlenhydrate und Fett stehen hinter „Nährwerte“
- Die vier Mahlzeiten als Liste, dazu eine Idee für die nächste offene
- „Gerichte des Tages“ und ein Rezeptbuch mit 135 einfachen, gesunden Rezepten, mit Suche und Filtern nach Ernährung, Art und Küche
- **Eigene Rezepte:** im Rezeptbuch anlegen, bearbeiten und löschen. Beide sehen und ändern sie, die Kalorien rechnet Arta aus den Zutaten aus (oder ihr tragt sie selbst ein). Mitgelieferte Rezepte bleiben unverändert, lassen sich über „Anpassen“ aber als eigene Kopie ändern
- Nährwerte werden aus den Zutaten berechnet; Portionen sind umrechenbar
- Schnell-Eintrag für Alltagsessen (Döner, Cappuccino, Pizza …) oder eigene Einträge
- Zutaten mit einem Tipp auf die Einkaufsliste, Favoriten, kcal-Rechner

**📅 Gemeinsame Termine & iPhone-Kalender**
- Dates, Arzttermine, Geburtstage, Urlaub … eintragen – mit Uhrzeit oder ganztägig (auch über mehrere Tage), Ort, Notiz, für wen, Wiederholung (wöchentlich, monatlich, jährlich) und Erinnerung. Beide dürfen eintragen, ändern und löschen; alles ist sofort auf beiden Handys
- Auf „Heute“ stehen die nächsten Termine, unter „Wir“ die ganze Liste nach Monaten. Der Jahrestag aus den Einstellungen steht automatisch mit drin
- Trägt dein Schatz einen Termin ein, meldet sich dein Handy mit einer Mitteilung
- **Kalender-Abo fürs iPhone:** einmal „Kalender abonnieren“ tippen – danach landen alle Termine von euch beiden von allein im iPhone-Kalender, Änderungen und Löschungen auch. Das iPhone holt das Abo selbst ab (meist alle 15 Minuten bis paar Stunden); Arta zeigt, wann zuletzt. Geht auch mit Google Kalender („Per URL“)
- Oder einzelne Termine direkt übernehmen („In meinen iPhone-Kalender“ → Safari zeigt „Zum Kalender hinzufügen“)
- Braucht den Live-Sync und den Push-Relay (siehe unten)

**🛒 Einkauf (Reiter unter „Essen“)**
- Gemeinsame Liste mit automatischen Kategorien („500 g Quark“ und „2 Avocados“ werden erkannt)
- Der Punkt an jedem Artikel zeigt in eurer Farbe, wer ihn aufgeschrieben hat
- Abhaken, bearbeiten, aufräumen und die Liste per WhatsApp verschicken

**💞 Wir**
- Zähler „Tage zusammen“ mit dem, was als Nächstes kommt: Jahrestag oder ein runder Tag
- Eure neuesten Fotos und eine Liste mit allem, was euch zwei angeht: Tagebuch, Termine, Notizen, Botschaften, Gutscheine, Date-Idee, Zyklus. Unter jedem Namen steht das Neueste, ein rosa Punkt heißt: neu von deinem Schatz
- Herzen senden, Liebesbotschaften (auch als versteckte Überraschung, die beim anderen zufällig auftaucht)
- Liebes-Gutscheine verschenken und einlösen, Date-Ideen-Generator

**📖 Beziehungstagebuch (unter „Wir“)**
- Schöne und schwierige Momente festhalten: was passiert ist, wie es sich angefühlt hat, für welchen Tag (auch nachträglich) und auf Wunsch mit Foto. Bei Schwierigem gibt es zusätzlich „Was würde dir helfen?“
- Alle Einträge seht ihr beide. Ändern und löschen kann sie nur, wer sie geschrieben hat; der andere kann antworten und ein Herz dalassen
- Schwieriges bleibt „noch offen“, bis einer von euch „Das haben wir geklärt“ antippt
- Woche und Monat zeigen auf einen Blick, welche Tage schön, schwierig oder beides waren
- Neue Einträge und Antworten melden sich als Mitteilung. Bei Schwierigem steht dort nicht, worum es geht
- Schließt sich das Fenster beim Schreiben, bleibt der angefangene Text als Entwurf erhalten

**🌸 Zyklus (unter „Wir“)**
- Periodenkalender: Beginn und Ende der Periode eintragen, Blutungsstärke, Symptome und Notizen als Tagebuch
- Eine eingetragene Blutung beginnt oder verlängert die Periode im Kalender von selbst (Schmier- und Zwischenblutungen nicht)
- Vorhersage der nächsten Perioden, des Eisprungs und der fruchtbaren Tage – je mehr Einträge, desto genauer (Durchschnitt der letzten Zyklen). Eine vergessene Periode verfälscht den Durchschnitt nicht
- Nach einem positiven Schwangerschaftstest zeigt Arta statt des Zyklus die Schwangerschaftswoche und den errechneten Termin
- Aktueller Zyklustag und Phase (Menstruation, Follikelphase, Eisprung, Lutealphase) mit Erklärung, Sport- und Ernährungstipps
- Tipps für beide: was ihr selbst guttut und wie der Partner unterstützen kann – passend zu Phase und eingetragenen Symptomen
- Wissen: Fruchtbarkeit & Kinderwunsch, Schwangerschaftstest, Schwangerschaft mit Geburtstermin-Rechner, Geburt, Wochenbett & Baby, wann zur Frauenärztin
- Kurzer Hinweis unter „Dein Tag“ und beim Tag deines Schatzes
- Die Vorhersagen sind Schätzungen – kein Verhütungsmittel und kein Ersatz für ärztliche Beratung

**🎮 Spiele (Arta Arcade)**
- Kurze Klassiker für zwischendurch: an einem Handy zu zweit, **online jeder am eigenen Handy**, gegen die KI 🤖 oder allein – die Auswahl oben zeigt nur, was gerade passt
- Karten & Würfel: Uno, Mau-Mau (7 = zwei ziehen, 8 = aussetzen, Bube wünscht), Rommé, Kniffel (auch allein), Mensch ärgere dich nicht, **Fitness-Würfel** – der Würfel bestimmt Übung und Wiederholungen, jede Runde wird es mehr, wer zuerst aufgibt, verliert
- Brett & Strategie: Schach (mit Rochade, en passant, Umwandlung, Patt und Remis), Dame (deutsche Regeln: Schlagpflicht, Mehrfachsprung, fliegende Dame), Mühle (mit Springen ab drei Steinen), Schiffe versenken, Vier gewinnt, Tic-Tac-Toe
- Rätseln & Raten: Stadt Land Fluss (mit Wortliste und Veto für Quatsch-Antworten), Wer ist wer? (24 Gesichter, 18 Fragen) und Pärchen-Memory
- Herz-Kart: Kart-Rennen in 3D auf dem Herz-Ring – drei Runden mit Drift-Turbo, Turbo-Pilz, Banane und Herzpfeil; gegen die KI, zu zweit an einem Handy (geteilter Bildschirm, gegenübersitzen), online gegeneinander oder allein im Zeitfahren. Für Anfänger gibt es die **Lenkhilfe** (Standard: an, oben im Bild umschaltbar): Das Kart fährt von selbst der Strecke nach, ◀ ▶ wechselt nur die Spur, vor zu engen Kurven nimmt sie Gas weg. Dazu Startampel, Tipps beim Countdown, Drift-Funken, Turbo-Flammen, Bremsspuren, die auf dem Asphalt bleiben, Tribüne, Banden, Herz-Ballons und jedes zweite Rennen Abendrot. Beim Lenken lässt sich nichts markieren oder kopieren
- Arcade: Pong-Duell (gegenübersitzen!), Blitz-Duell, dazu solo mit Highscore-Duell Herz-Tetris, Herz-Invaders, Flappy Herz, 2048, Minesweeper, Herz-Schlange, Herz-Breakout und Herz-Simon
- Bei Spielen mit verdeckten Karten oder Flotten kommt an einem Handy zwischen den Zügen ein Sichtschutz – „Gib das Handy weiter, nicht spicken!“
- **Online gegeneinander:** Wer verbunden ist (Live-Sync, siehe unten), wählt im Spiel „🌐 Online“ – der Schatz bekommt sofort eine Einladung und tippt „Mitspielen“. Züge gehen verschlüsselt über denselben Live-Raum, „Nochmal“ startet die Revanche, und eine laufende Partie lässt sich nach dem Schließen der App fortsetzen
- Einsatz wählen: Wer verliert, schenkt dem anderen automatisch einen Liebes-Gutschein (Kuss, Massage, Abwasch …)
- Gesamtwertung aller Duelle als Balken in euren Farben, Siege und Rekorde werden beim Sync geteilt; 8-Bit-Sounds lassen sich abschalten

**✨ Liebes-Einblendungen**
Kleine Pop-ups, Herzchen und Konfetti: beim Öffnen, nach jedem Workout, wenn der Tagesplan geschafft ist und zwischendurch. Wie oft das passiert, stellt ihr in den Einstellungen ein.

**🔔 Mitteilungen aufs Handy**
- Schickt dir dein Schatz eine Botschaft, eine Anfeuerung, Herzen, einen Gutschein oder eine Spiel-Einladung, meldet sich dein Handy mit einer Mitteilung – Antippen öffnet gleich den passenden Bereich
- Überraschungs-Botschaften werden nicht verraten, die tauchen weiter zufällig in der App auf
- Arta fragt einmal unter „Wir“, ob sie Bescheid geben darf; ein- und ausschalten in den Einstellungen unter „Mitteilungen“ (pro Handy), dort gibt es auch eine Probe-Mitteilung
- Ohne weitere Einrichtung kommen Mitteilungen, solange Arta läuft – auch im Hintergrund, bis das Handy die App schlafen legt. Damit sie auch bei **ganz geschlossener App** ankommen, braucht es einmalig den kostenlosen Push-Relay (siehe unten)
- iPhone: Mitteilungen gehen nur, wenn Arta auf dem Home-Bildschirm liegt (ab iOS 16.4)

## So verbindet ihr eure zwei Handys

Einmal per Link verbinden, danach synchronisiert Arta **automatisch in Echtzeit** (Live-Sync ⚡):

1. Person A richtet Arta ein und tippt oben auf das eigene Symbol, dann auf **„Paar-Sync“** und **„Link senden“** (z. B. per WhatsApp).
2. Person B öffnet den Link. Arta erkennt die Einladung, richtet sich als „die andere Person“ ein und verbindet sich live.
3. Fertig! Pläne, Essen, Einkaufsliste, Botschaften, Gutscheine, Herzen und Spielstände kommen ab dann innerhalb von etwa einer Sekunde auf dem anderen Handy an. Herzen und Botschaften poppen sofort auf.

Ein grüner Punkt am Knopf „Paar-Sync“ zeigt, dass die Live-Verbindung steht. Wer offline ist, bekommt alles nach, sobald das Handy wieder Internet hat.

**Datenschutz:** Der Schlüssel steckt nur im Einladungslink (im Teil hinter dem `#`, der nie an einen Server geht). Jedes Handy verschlüsselt seinen Stand mit AES-256-GCM, bevor er in die Datenbank geht – Firebase bzw. Google sehen nur Zeichensalat. Behandelt den Link deshalb wie einen Hausschlüssel und schickt ihn nur eurem Schatz.

**Notlösung ohne Live-Sync:** Unter „Paar-Sync“ könnt ihr euch weiterhin jederzeit einen Link mit dem kompletten Stand schicken. Das klappt auch, wenn die Datenbank mal nicht erreichbar ist.

> 📱 **iPhone-Tipp:** Ist Arta auf dem Home-Bildschirm installiert, öffnet iOS Links in Safari statt in der App. Dann einfach die ganze Nachricht kopieren und in Arta unter „Paar-Sync“ bei „Stand übernehmen“ einfügen.

**Jeder steuert nur sich selbst:** Jedes Handy gehört fest einer Person – wer man ist, legt Arta beim Einrichten bzw. beim Öffnen des Einladungslinks fest. Einen Wechsel zwischen euch gibt es nicht, und das Profil des anderen (Name, Symbol, Gewicht, kcal-Ziel) könnt ihr nur ansehen. Oben rechts steht zuerst dein eigenes Symbol, daneben das von deinem Schatz.

### Live-Datenbank einrichten (einmalig, schon erledigt)

Arta nutzt die kostenlose [Firebase Realtime Database](https://firebase.google.com/docs/database) ohne Firebase-SDK, nur über deren REST-Schnittstelle:

1. In der [Firebase-Konsole](https://console.firebase.google.com) ein Projekt anlegen, dann **Realtime Database → Datenbank erstellen** (Standort z. B. Belgien, „gesperrter Modus“).
2. Im Reiter **Regeln** den Inhalt von [`database.rules.json`](database.rules.json) einfügen und veröffentlichen. Die Regeln erlauben nur das Lesen und Schreiben einzelner Räume mit gültiger Raum-ID, keine Übersicht über alle Räume.
3. Die Adresse der Datenbank in `src/lib/liveConfig.ts` eintragen (oder beim Bauen per `VITE_ARTA_DB_URL` setzen). Ohne Adresse fällt Arta automatisch auf den Link-Sync zurück.

### Mitteilungen bei geschlossener App (Push-Relay)

Google, Apple & Co. nehmen Push-Nachrichten nicht direkt aus dem Browser an. Deshalb gibt es in [`push-relay/`](push-relay/) einen winzigen **Cloudflare Worker** (kostenlos, keine Kreditkarte), der die Mitteilungen nur weiterreicht. Die Nachricht ist dabei schon auf dem sendenden Handy für das Empfänger-Handy verschlüsselt – der Worker speichert nichts und kann nichts lesen. Die Anleitung (ca. 5 Minuten) steht in [`push-relay/README.md`](push-relay/README.md); danach die Adresse des Workers in `src/lib/liveConfig.ts` bei `DEFAULT_PUSH_URL` eintragen (oder beim Bauen per `VITE_ARTA_PUSH_URL` setzen).

Derselbe Worker liefert auch das **Kalender-Abo** für den iPhone-Kalender aus. Wer ihn schon vor den Terminen eingerichtet hat, fügt den neuen Code aus `push-relay/worker.js` einmal bei Cloudflare ein (Abschnitt „Update“ in [`push-relay/README.md`](push-relay/README.md)).

## Starten

### Variante 1: Online über GitHub Pages (empfohlen fürs Handy)

1. Auf GitHub im Repository: **Settings → Pages → Build and deployment → Source: „GitHub Actions“** wählen.
2. Sobald der Code auf `main` liegt, baut und veröffentlicht GitHub die App automatisch.
3. Danach ist sie erreichbar unter **https://amirhossin27-dev.github.io/Arta/**
4. Auf dem Handy öffnen und zum Home-Bildschirm hinzufügen:
   - **iPhone (Safari):** Teilen-Symbol → „Zum Home-Bildschirm“
   - **Android (Chrome):** Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“

### Variante 2: Lokal auf dem Computer

Voraussetzung: [Node.js](https://nodejs.org) ab Version 20.

```bash
npm install
npm run dev
```

Dann im Browser `http://localhost:5173` öffnen. Vite zeigt auch eine Netzwerk-Adresse (z. B. `http://192.168.0.10:5173`), die ihr im gleichen WLAN auf dem Handy öffnen könnt.

Weitere Befehle:

| Befehl | Zweck |
| --- | --- |
| `npm test` | Tests ausführen |
| `npm run build` | Fertige App nach `dist/` bauen |
| `npm run preview` | Gebaute App lokal ansehen (inkl. Offline-Modus) |

## Technik

- React 19 + TypeScript, gebaut mit Vite
- Speicherung im Browser (`localStorage`), Offline-Unterstützung über einen Service Worker
- Sync: Datenstand wird komprimiert (`deflate`) und per „last-writer-wins“ zusammengeführt – live über Firebase (REST + Server-Sent Events, AES-GCM-verschlüsselt, `src/lib/live.ts`) oder als Link
- Online-Spiele: Jedes Handy schreibt einen eigenen verschlüsselten Kanal (`arcade-a` / `arcade-b`) in denselben Live-Raum, der Gastgeber führt den Spielstand (`src/games/online.ts`, Zug-Engine in `src/games/turn.ts`) – dafür sind keine neuen Datenbank-Regeln nötig. Herz-Kart läuft in Echtzeit: Jedes Handy rechnet nur das eigene Kart und schickt es etwa neunmal pro Sekunde mit, das andere wird dazwischen weitergerechnet (`src/games/kart.ts`). Die Grafik (`src/games/kartGfx.ts`) rechnet den Boden im Mode-7-Verfahren auf der Grafikkarte (WebGL, mit Software-Ersatz) mit feinen Detail-Mustern für Asphalt und Gras in der Nähe, Sonnenglanz und Dunst, und malt Karts, Bäume und Item-Boxen als übereinandergelegte Schichten; ruckelt ein Handy, wird das Bild automatisch etwas gröber gerechnet
- Mitteilungen (`src/lib/notify.ts`): Jedes Handy legt sein Push-Abo verschlüsselt als `push-<Geräte-ID>` in den Live-Raum. Das sendende Handy verschlüsselt die Mitteilung selbst nach RFC 8291 und unterschreibt per VAPID (`src/lib/webpush.ts`, nur WebCrypto), der Service Worker zeigt sie an. Ohne Push-Relay zeigt die laufende App die Mitteilung selbst, die Live-Verbindung bleibt dafür im Hintergrund offen
- Termine & Kalender-Abo (`src/lib/events.ts`, `src/lib/ics.ts`, `src/lib/calendar.ts`): Termine sind eine eigene Sync-Sammlung `events`. Jedes Handy schreibt zusätzlich seine Sicht als `cal-feed-a` / `cal-feed-b` in den Live-Raum – als fertige VEVENTs (Ortszeit mit TZID und VTIMEZONE, damit Wiederholungen die Zeitumstellung überstehen), AES-GCM-verschlüsselt mit einem eigenen, aus dem Raum-Geheimnis abgeleiteten Kalender-Schlüssel. Die Abo-Adresse `…/kalender/<datenbank>/<raum>/<schlüssel>/<a|b>.ics` zeigt auf den Push-Relay; der entschlüsselt beide Einträge, nimmt je Termin den neuesten Stand und liefert eine .ics aus. Beim Abholen hinterlässt er `cal-seen-a|b`, daran sieht Arta, dass das Abo läuft
- Beziehungstagebuch (`src/lib/diary.ts`): Einträge (`diary`) schreibt nur das Handy der Autorin oder des Autors, Antworten (`diaryReplies`) sowie Herz und „Geklärt“ (`diaryMarks`) sind eigene Datensätze. So überschreibt beim Sync keiner den anderen. Fotos nutzen denselben Weg wie das Album, tauchen dort und bei Amor aber nicht auf. Im Live-Raum liegt das ganze Tagebuch, im verschickten Link stecken nur die Änderungen der letzten 120 Tage
- Schriften (`src/fonts/`): Gabarito und Figtree liegen in der App, beide unter der SIL Open Font License. `index.html` lädt sie vor, damit der Service Worker sie für unterwegs behält
- Keine Tracker, kein Firebase-SDK; außer der verschlüsselten Live-Datenbank und dem optionalen Push-Relay keine externen Dienste

```
src/
  data/        Übungen, Rezepte, Zutaten-Nährwerte, Liebestexte, Zyklus-Wissen
  lib/         Speicher, Sync, Statistik, kcal-Berechnung, Tagesangebot, Zyklus-Rechnung
  components/  Wiederverwendbare Bausteine, Detailansichten, Einblendungen
  games/       Spiele (Regeln, KI, Online-Abgleich, Arcade-Bildschirm, Canvas-Spielschleife, 8-Bit-Sounds)
  screens/     Heute, Sport, Essen mit Einkauf, Wir, Spiele, Einrichtung
```

**Hinweis:** kcal- und Nährwerte sind Richtwerte und ersetzen keine Ernährungs- oder Trainingsberatung. Die Gesundheitstipps sind allgemeine Hinweise – Nahrungsergänzung und Hausmittel bitte mit Arzt oder Apotheke absprechen. Die Zyklus-Vorhersagen sind Schätzungen nach der Kalendermethode, kein Verhütungsmittel und kein Ersatz für ärztliche Beratung.
