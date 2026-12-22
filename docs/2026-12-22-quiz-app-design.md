# App quiz AZ-104 (versione PC) — design

## Perché
L'utente ha finito i video di John Savill e vuole prepararsi all'esame AZ-104 (prima volta AZ-900 non superato,
anche per la traduzione). Vuole un'app per **imparare i concetti**, non per memorizzare le domande:
dopo ogni risposta deve poter leggere la teoria come dai PDF. Poi la stessa app diventerà un APK (fase successiva).

## Obiettivi
- **Studia:** gli appunti (`~/studio/AZ-104/appunti/base/NN-*.md`) dentro l'app, per Part e sezione;
  in fondo a ogni sezione "Fai le domande di questa sezione".
- **Esercitazione:** N domande (10/20/30/50/tutte), mischiate o per Part (scelta multipla), filtro formato
  (tutti / solo formati nuovi). Soluzione subito dopo ogni risposta: giusta, perché di ogni opzione,
  spiegazione, link Microsoft Learn, **"Rivedi il concetto"** (pannello con la sezione degli appunti, senza perdere il quiz).
- **Esame:** stile esame reale, senza soluzioni fino alla consegna: 50 domande (45 sparse pesate per area + 1 case study da 5),
  timer 100 minuti, segna per revisione, griglia di navigazione, schermata di riepilogo prima di consegnare.
  Punteggio = round(1000 × giuste/totale), si passa a 700. Poi revisione completa con soluzioni e link agli appunti.
- **Sbagliate:** solo le domande sbagliate (in qualsiasi modalità); escono dopo 2 risposte giuste di fila.
- **Statistiche:** % per Part e per area (sull'ultima risposta di ogni domanda), copertura, storico esami, segnalazioni.
- **Esporta / Importa** i progressi (file JSON) per passare tra PC e telefono. Niente server, niente Supabase.
- **Segnala domanda:** nota libera salvata nei progressi ed esportata.
- **Font:** Selawik (versione libera di Microsoft compatibile con Segoe UI, il font dell'esame), incluso, offline.
- **Formati nuovi** (circa 10 per Part, 4 completa + 3 collega + 3 diagramma), oltre a s/m/yn/o:
  - `c` **completa**: frase/comando/JSON con menu a tendina (come le "hot area" dell'esame);
  - `k` **collega**: abbinare voci a risposte (trascinamento o clic), con risposte in più come distrattori;
  - `d` **diagramma**: disegno SVG (reti, gerarchie); o etichette da scegliere nei riquadri, o riquadri da cliccare.

## Non obiettivi
- Niente APK in questa fase. Niente account, server, analytics.
- Niente nuove domande s/m/yn/o; niente modifiche agli appunti.

## Anti-obiettivi
- Domande senza spiegazione o slegate dagli appunti; app che richiede installazioni (node, npm) o internet.

## Vincoli
- Apertura con doppio clic su `index.html` (file://): niente fetch, dati in `js/dati.js` generato.
- Testi delle domande in inglese, interfaccia e spiegazioni in italiano.
- Regole della banca invariate per i formati nuovi: fonte Microsoft Learn, `fatto` unico, niente DA VERIFICARE,
  niente sezioni ○, nessuna spiegazione che cita lettere, perché ≥ 8 caratteri.

## Approcci considerati
1. **HTML + JS puro, dati generati da Python** (scelto): zero dipendenze, gira da file://, riusabile nel WebView dell'APK.
2. React/Vite come AWS Dojo: richiede node (non installato) e un build; scartato.
3. App Python (Streamlit/Flask): serve un server acceso e non va nel telefono; scartato.

## Come
- **Banca** (`~/studio/AZ-104/strumenti/banca`): `genera_banca.py` accetta i tipi `c`, `k`, `d` da file `fNN.py`
  (helper `c()`, `k()`, `d()` in `aiuti.py`), con controlli e test. `c` e `d` contano come lettura.
  Schema JSON:
  - `c`: `modello` (testo con `{1}`, `{2}`…), `campi: [{scelte, giusta, perche}]`;
  - `k`: `coppie: [{voce, giusta, perche}]`, `extra: [risposte distrattore]`;
  - `d`: `diagramma: {nodi: [{id, testo, x, y, w, h, box}], archi: [{da, a, testo, tratto}]}` in unità di griglia;
    più `campi` (segnaposto `{n}` nei testi dei nodi) **oppure** `opzioni` (t = id del nodo cliccabile).
- **App** (`~/Progetti/az104-quiz`): `index.html`, `css/stile.css`, `js/md.js` (markdown minimo: titoli, liste annidate,
  tabelle, codice, citazioni, grassetto/corsivo/codice, link), `js/motore.js` (logica pura: selezione, correzione,
  punteggio, sbagliate, statistiche, unione import), `js/app.js` (viste), `js/dati.js` generato da
  `costruisci.py` (banca + appunti divisi per sezione, con il segno ★/◐/○ preso da `appunti/NN-*.md`).
  Progressi in `localStorage` (chiave `az104quiz.v1`). Opzioni s/m rimescolate a video (non numeriche, non yn).
- **Test:** Python per la banca; `test.html` per `motore.js` e `md.js`, eseguito con Chrome headless (`--dump-dom`).

## Lasciato al costruttore
Aspetto grafico (sobrio, chiaro, ispirato all'interfaccia d'esame), testi dei pulsanti, layout del diagramma.
