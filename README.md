# AZ-104 Quiz

App offline per prepararsi all'esame AZ-104: studio degli appunti, esercitazioni con soluzione, simulazione d'esame.

## Come si apre
Online su GitHub Pages, oppure in locale con doppio clic su `index.html` (Chrome o Firefox): non serve internet né installare niente.

Quando la banca o gli appunti cambiano, rigenera i dati:

```
python3 costruisci.py            # legge ~/studio/AZ-104 (banca.json + appunti/base)
```

## Cosa c'è
- **Studia:** gli appunti per Part e sezione (★ da sapere bene, ◐ a grandi linee, ○ fuori programma), "Segna come letta",
  "Fai le domande di questa sezione".
- **Esercitazione:** 10/20/30/50/tutte le domande, mischiate o per Part, filtro per formato. Dopo ogni risposta:
  soluzione, perché di ogni opzione, link a Microsoft Learn e **Rivedi il concetto** (la sezione degli appunti a lato).
- **Esame:** 50 domande (45 pesate per area + 1 case study su 8), 100 minuti; al massimo 30 a risposta singola,
  almeno 15 con materiale da leggere, almeno una serie Yes/No, al massimo 3 domande di una riga; segna per revisione, riepilogo, consegna,
  risultato in percentuale (obiettivo 80%), revisione con soluzioni. Il tempo continua anche se chiudi la pagina.
- **Sbagliate:** le domande sbagliate; escono dopo 2 risposte giuste di fila.
- **Statistiche:** per area e per Part, storico esami, segnalazioni (⚑ Segnala su ogni domanda).
- **Esporta / Importa:** salva i progressi in un file e caricali su un altro dispositivo (vengono uniti, vince la risposta più recente).

Formati: risposta singola, multipla, Yes/No, ordinamento, **completa** (menu a tendina), **collega** (trascina o clicca),
**diagramma** (riquadri da completare o da cliccare).

## Progressi
Stanno nel `localStorage` del browser (chiave `az104quiz.v1`). Cancellare i dati del browser li cancella: esporta ogni tanto.

## Test
```
./test/esegui.sh                 # motore e markdown, in Chrome headless
```

Font: Selawik (Microsoft, SIL Open Font License, vedi `font/OFL.txt`).
