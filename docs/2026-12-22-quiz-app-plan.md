# App quiz AZ-104 (PC) — piano

> Esecuzione inline (superpowers:executing-plans), tutta di fila come chiesto dall'utente ("one shot").

**Goal:** app offline per PC con Studia / Esercitazione / Esame / Sbagliate / Statistiche e ~100 domande nei formati nuovi.
**Spec:** `docs/2026-12-22-quiz-app-design.md`

## Global Constraints
- Nessuna dipendenza da installare; apertura da file://.
- Commit con `git -c user.name=lore -c user.email=lore@localhost`, mai l'email reale.
- Banca: branch `formati-nuovi` in `~/studio/AZ-104`; app: repo `~/Progetti/az104-quiz` (main, solo locale).

## Review Focus
1. Domanda di gruppo (yn con Scenario) spezzata in esercitazione/esame → deve restare unita e in ordine.
2. Import di un file non valido o di un'altra app → messaggio, progressi intatti.
3. Timer d'esame a zero → consegna automatica.
4. Diagramma con testo lungo nei nodi → non deve uscire dal riquadro (a capo).
5. localStorage vuoto o versione vecchia → l'app parte pulita.

## Task 1: formati c/k/d nella banca
`genera_banca.py`: TIPI += c,k,d; `da_dati` copia modello/campi/coppie/extra/diagramma; carica anche `f[0-9][0-9].py`;
`controlla` (c: segnaposto {1..n} = campi, ≥3 scelte uniche, giusta tra le scelte, perche ≥8; k: ≥3 coppie, voci uniche,
perche ≥8, extra non tra le giuste; d: id unici, archi su nodi esistenti, esattamente uno tra campi e opzioni,
segnaposto nei nodi = campi, opzioni su nodi esistenti con ≥1 giusta); `lettura` vera per c e d; RE_LETTERA anche sui
perche di campi/coppie; statistiche con c/k/d. Helper `c()`, `k()`, `d()` in `aiuti.py`.
Test (RED prima): test_completa_segnaposto_sbagliati_rifiutata, test_completa_giusta_fuori_scelte_rifiutata,
test_collega_poche_coppie_rifiutata, test_collega_extra_tra_giuste_rifiutata, test_diagramma_arco_su_nodo_inesistente_rifiutato,
test_diagramma_senza_campi_ne_opzioni_rifiutato, test_formati_nuovi_validi_accettati, test_completa_conta_come_lettura.

## Task 2: domande nei formati nuovi (f01…f11)
10 per Part (4 c, 3 k, 3 d), dagli appunti base, sezioni ★/◐, niente DA VERIFICARE. `python3 genera_banca.py` senza errori,
URL 200. Commit per blocchi di Part. Poi merge in main della banca.

## Task 3: scheletro app + costruisci.py
`costruisci.py` → `js/dati.js` (`window.DATI = {banca, aree, casi, appunti: {part: {titolo, sezioni: [{n, titolo, segno, md}]}}}`).
`index.html`, `css/stile.css` (Selawik), navigazione tra viste.

## Task 4: motore.js + test.html
Funzioni pure: `unita(banca)` (gruppi uniti), `scegli(banca, {n, parti, formato, seme})`, `scegliEsame(banca, seme)`,
`corretta(q, risposta)`, `punteggio(esiti)`, `aggiorna(stato, id, ok)` (sbagliate: esce dopo 2 giuste di fila),
`statistiche(stato, banca)`, `unisci(stato, importato)`, `valida(importato)`.

## Task 5: md.js + test
`md(testo)` → HTML: titoli, paragrafi, liste annidate e numerate, tabelle, blocchi di codice, citazioni, inline.
Escape dell'HTML.

## Task 6: viste
Esercitazione (setup + domanda di ogni tipo + soluzione + Rivedi il concetto + Segnala), Esame (timer, segna, griglia,
riepilogo, consegna, revisione), Studia, Sbagliate, Statistiche, Esporta/Importa.

## Task 7: verifica nel browser
Screenshot headless delle viste principali; test.html verde; review finale.
