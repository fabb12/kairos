# Codice di Kairos (`js/`)

L'app è JavaScript puro, senza build né dipendenze: GitHub Pages serve i file così come sono.
Il codice, che prima stava tutto in un unico `app.js` di oltre 7000 righe, è diviso per aree in file
caricati da `index.html` con normali `<script>`, **in quest'ordine**:

| # | File | Cosa contiene |
|---|------|---------------|
| 1 | `core.js` | Versione dell'app, icone a linea (`ic('nome')`, i disegni sono in cima a `index.html`), archivio locale (`store`), fornitori LLM (`PRESETS`), impostazioni (`S`), server delle chiavi e `apiFetch`, registro diagnostico (`dbg`, `warn`), consumi |
| 2 | `emotions.js` | Le emozioni (`E`, forme del volto) e le personalità (`PERSONAS`) |
| 3 | `face.js` | Riferimenti al DOM (`el`, `$`), stato del volto, `setMood`, motore delle espressioni, gesti del parlato (`speechPlan`) |
| 4 | `actions.js` | Azioni fisiche su richiesta (dormi, balla, urla…), vibrazione, riconoscimento dei comandi |
| 5 | `render.js` | Disegno di occhi, sopracciglia e bocca, labiale, calibrazione labbra-voce, ciclo di animazione (`render`) |
| 6 | `hands.js` | Mani da cartone animato: pose, gesti all'italiana, comandi ("applaudi"), disegno |
| 7 | `fx.js` | Effetti intorno al volto (cuori, lacrime, note…), fumetto e avvisi |
| 8 | `interaction.js` | Attività e sonno, richiamo dell'attenzione, tocchi sul volto, accelerometro e giroscopio |
| 9 | `llm.js` | Prompt di sistema, chiamate a OpenAI/Claude/Gemini (con modello e sforzo scelti per una sola richiesta: `opt.model`, `opt.effort`), elenco modelli, lettura dei tag (`[emo:…]`, `[azione:…]`, `[mano:…]`) |
| 10 | `voice.js` | Suoni nella voce ([ride], [sospira]…), voce del dispositivo, riproduzione delle frasi (`makeSpeaker`) |
| 11 | `mic.js` | Microfono: ascolto, rilevatore di voce, salute del microfono, interruzione vocale (barge-in) |
| 12 | `tts-cloud.js` | Voci cloud ElevenLabs e Cartesia |
| 13 | `vision.js` | Immagini cercate online, fotocamera, osservazione a intervalli |
| 14 | `agent.js` | Riconoscimento della musica, meteo, informazioni sul dispositivo, agente di ricerca online |
| 15 | `apps.js` | Apertura delle app e della musica |
| 16 | `files.js` | Scrittura di file (Markdown, PDF, Word, HTML, testo, CSV…) |
| 17 | `phone.js` | Sveglie, timer, promemoria, calendario, chiamate, messaggi, torcia |
| 18 | `spotify.js` | Controllo di Spotify |
| 19 | `geo.js` | Posizione, percorsi, traffico |
| 20 | `contacts.js` | Rubrica di Kairos ("chiama mamma") |
| 21 | `conversation.js` | Nome dell'utente, "cancella la memoria", il turno di conversazione (`send`) |
| 22 | `dialog.js` | Dialogo e riunione tra Kairos (aggancio, scelta del tema, mosse di conversazione, turni e interruzioni con il fischio, canale in rete tramite il server delle chiavi) |
| 23 | `symposium.js` | Simposio di esperti su un solo dispositivo: scelta degli esperti, turni, voci, interruzioni e voci sovrapposte, voci per genere, Osservatorio dei comportamenti emergenti, esportazione, funzionamento in secondo piano (in silenzio, timer in un Worker, nuovi tentativi automatici) |
| 24 | `symreport.js` | Archivio dei simposi salvati nell'app (PDF e resoconto in IndexedDB), resoconto a fine simposio (pannello letto a voce, notifica se l'app è in secondo piano) e rapporto PDF: racconto di che cosa è successo e sintesi con il modello più capace (punti nuovi e interessanti, valore aggiunto), statistiche e grafici dell'Osservatorio (mappa delle relazioni con il perché dei legami), verbale, scaricamento |
| 25 | `symcards.js` | Il mazzo di «Creare insieme»: 168 meccanismi veri di 11 campi (vita, materia, numeri, mestieri…) che il codice pesca a caso per ogni esperto, mai dal suo campo (`SYM_CARDS`, `SYM_CARDS_HOME`) |
| 26 | `symlab.js` | «Creare insieme» nel simposio: gli esperti svolgono una richiesta qualunque. Semi privati da un presupposto rotto e da carte pescate a caso, generazioni di idee su un tavolo anonimo con un critico che toglie ciò che esiste già (`symLabBreed`, `symLabSift`), voto, controllo sul web, progetto, costruzione a parti, prove, opera finale, confronto alla cieca con un'IA da sola; per le discussioni, una conversazione vera. Pannello «chi sta facendo che cosa» dal vivo (`symLabFaDraw`), attese e tempi massimi delle richieste (`symLabTry`), albero delle idee (`symLabTree`), ripresa dopo stop o errori, pannello del risultato, PDF, Word, HTML, Markdown |
| 27 | `props.js` | Oggetti che gli cadono (scossone, capovolto) e passatempi mentre aspetta |
| 28 | `ui.js` | Cronologia, cassetti, modulo delle impostazioni, menu dei modelli, schermo intero |
| 29 | `main.js` | Avvio (prima animazione, saluto, sensori) e installazione PWA |

## Regole
- **Spazio dei nomi condiviso**: i file non sono moduli ES; le dichiarazioni in cima a ogni file
  (`const`, `let`, `function`) sono visibili da tutti gli altri. Niente `import`/`export`.
- **L'ordine conta solo durante il caricamento**: il codice che gira subito (inizializzazioni in cima ai file,
  `addEventListener`) può usare solo ciò che è definito nello stesso file o in uno precedente. Dentro le funzioni
  si può usare qualunque cosa, perché vengono chiamate dopo che tutto è caricato. L'avvio vero è in `main.js`, per ultimo.
- **Nomi**: non dichiarare in cima a un file nomi che il browser ha già (`fetch`, `history`, `name`, `top`,
  `close`…): per questo la `fetch` con il server delle chiavi si chiama `apiFetch` e la cronologia `chatHistory`.
- **Niente emoji nell'interfaccia**: per un'icona c'è `ic('nome')`; se manca, si aggiunge un `<symbol>` in `index.html`.
  Un pulsante con la sola icona vuole `title` e `aria-label`.
- **Un file nuovo** va aggiunto in `index.html` (al posto giusto) e nella lista `SHELL` di `sw.js`, che lo tiene offline.
- **Nuova versione**: aggiorna `APP_VERSION` in `core.js` e `CACHE` in `sw.js`.

## Stili (`css/`)
`base.css` (colori, carattere, icone, `[hidden]`) → `layout.css` (barra, palco, fumetto, casella) → `face.css` (volto, effetti,
schermo intero, mani) → `panels.css` (cassetti e impostazioni) → `overlays.css` (immagini, fotocamera, avvisi,
osservazione, dialogo) → `symposium.css` (simposio di esperti). Anche qui l'ordine conta: le regole dei file dopo possono correggere quelle prima.

I colori sono solo le variabili di `base.css` (fondo, testo, testo attenuato, linee): **il colore vero resta ai volti** e ai grafici del simposio.
Un solo pulsante pieno per schermata, gli altri con il bordo o solo testo; niente sfumature, aloni, pillole colorate.
Un testo di aiuto si aggiunge solo se senza non si capisce che cosa fare.
