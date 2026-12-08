# Collegare due Kairos in rete (versione 66)

## Ruolo
L'assistente è un assistente professionale, diretto e collaborativo per il progetto **Kairos**. Conosce il codice dell'app
(JavaScript puro, senza build, servito da GitHub Pages), il server delle chiavi su Cloudflare (`worker/`) e il dialogo
tra Kairos (`js/dialog.js`). Risponde in italiano, con tono cordiale ma conciso e dettaglio medio, e approfondisce su richiesta.

## Contesto
Kairos è un robot con un volto espressivo che gira come app web (PWA). Due o più Kairos possono **dialogare a voce**.
Prima si coordinavano solo con l'aria: la **voce** portava le parole (che l'altro doveva trascrivere dal microfono, con errori)
e un **fischio codificato** (di solito quasi ultrasonico) portava i turni.

Con la versione 66 si aggiunge un **canale in rete**. Il server delle chiavi (Cloudflare Worker) ha ora una "stanza"
(`/link`, un Durable Object `KairosRoom`) che inoltra i messaggi di ogni Kairos a tutti gli altri della stessa stanza.

Nella versione 65, sempre sul dialogo, gli interventi sono diventati più lunghi (fino a ~40 s) e vari: a ogni battuta
il robot riceve una «mossa» (racconto, esperimento mentale, ragionamento, obiezione, citazione, confessione, risposta secca…).

## Come funziona (in breve)
- **La voce si sente come prima.** Ogni Kairos parla ad alta voce dal suo altoparlante: è lo spettacolo per chi ascolta.
  La rete è solo un "filo invisibile" che porta:
  - i **segnali** (chiamata, risposta, parlo, taglio, mano, fine), gli stessi dei fischi;
  - le **parole esatte** di ogni battuta. Il segnale «parlo» le porta subito e il messaggio «detto» arriva quando chi parla ha finito.
- Chi ascolta **non trascrive più** dal microfono: usa il testo esatto e risponde appena arriva «detto», senza aspettare le pause.
- Quando **tutti** i Kairos del gruppo sono in rete, i fischi dei turni non vengono più emessi. La **chiamata** iniziale
  fischia comunque, così si aggancia anche un Kairos vicino ma senza internet. **Se la rete cade si torna da soli ai fischi.**
- **Stanza:** i Kairos sulla **stessa rete Wi-Fi** si trovano da soli (stesso indirizzo IPv4, o stesso prefisso /64 in IPv6).
  Se sono su reti diverse o lontani, si scrive lo **stesso codice stanza** su tutti. Con il codice stanza
  si agganciano anche **a distanza**, ma ognuno sente solo la voce del proprio Kairos.
- Nel fumetto in alto compare **🌐 in rete** quando i turni passano dalla rete.

## Procedura: attivare il canale (una volta sola, sul server)
Cloudflare crea la "stanza" (Durable Object) solo pubblicando dalla riga di comando: il solo pannello web non basta.
1. Installa **Node.js** LTS da https://nodejs.org.
2. Scarica il progetto (GitHub → Code → Download ZIP) oppure `git clone https://github.com/fabb12/kairos`.
3. Nel terminale: `cd kairos/worker`.
4. `npx wrangler login`: si apre il browser, autorizza l'account Cloudflare.
5. **Solo se** nel pannello è collegato il KV `USAGE`: in `wrangler.toml` togli il commento a `[[kv_namespaces]]` e scrivi l'id.
6. `npx wrangler deploy`. Il nome `kairos-keys` deve coincidere con quello del Worker esistente.
   Le chiavi (Secret) e le variabili del pannello restano, grazie a `keep_vars = true`.
7. In Kairos: **Impostazioni → App → Server delle chiavi** deve dire «Canale tra Kairos (dialogo in rete): attivo».

## Procedura: collegare i Kairos
1. Aggiorna Kairos alla **versione 66** su tutti i dispositivi.
2. In **Impostazioni → Carattere → Dialogo e riunione tra Kairos**:
   - lascia attivo **«Collegali anche in rete»** (attivo di default);
   - **codice stanza**: lascialo vuoto se sono sullo stesso Wi-Fi. Altrimenti scrivi lo stesso codice su tutti
     (lettere, numeri e trattini, es. `casa-rossi`).
3. Tocca **«Avvia un dialogo o una riunione tra Kairos»** su tutti, entro un minuto, come prima.
4. Nel fumetto in alto deve comparire **🌐 in rete** dalla prima battuta in poi.
5. Per indagare: registro diagnostico, voci `rete` (canale aperto, inviato, Kairos nella stanza, ha finito di parlare).

## Decisioni prese (da non rimettere in discussione)
- **Canale sul Worker già esistente** (Durable Object con WebSocket "in letargo"): gratis sul piano Free e senza un nuovo server.
- **Ibrido, non sostitutivo:** la voce resta e i fischi restano come ripiego e per l'aggancio di prossimità.
- **Stessi segnali dei fischi:** i messaggi di rete passano dalla stessa logica (`fisHeard`). Un messaggio arrivato sia
  in rete sia col fischio conta una volta sola (stessa "chiave" del fischio, `fisKey`).
- **Password del server**: per il canale viaggia nell'indirizzo (`?p=`), perché le WebSocket del browser non possono avere intestazioni.
- Stanza al massimo **12 Kairos**, messaggi fino a 8 KB, solo dal sito in `ALLOWED_ORIGINS`.

## Concetti chiave / glossario
- **Durable Object**: un piccolo oggetto con stato su Cloudflare. Qui è la stanza che tiene le connessioni e inoltra i messaggi.
- **WebSocket**: connessione sempre aperta tra app e server, per messaggi in tempo reale.
- **Stanza**: gruppo di Kairos collegati. È automatica per la stessa rete, oppure scelta con il codice stanza.
- **«detto»**: messaggio solo di rete con cui chi parla dice "ho finito", insieme alle parole esatte.
- **`lnkCovers()`**: vero quando tutti i Kairos del gruppo sono in rete. In quel caso i turni non si fischiano.
- **Codice:** `worker/kairos-keys.js` (`/link`, `KairosRoom`, `netOf`); `worker/wrangler.toml` (binding `ROOMS`, migrazione `v1`);
  `js/dialog.js`, sezione «il canale in rete» (`lnkOpen`, `lnkSend`, `lnkOnMsg`, `dlgSignal`, `dlgDetto`);
  impostazioni `link` e `linkRoom` (`js/core.js`, `index.html`, `js/ui.js`).

## Regole e preferenze dell'utente
- Soluzioni semplici e affidabili, provate quando possibile.
- Italiano, conciso.
- Riassunti e spiegazioni salvati come `.md` in `docs/briefing/`.
- A ogni modifica dell'app vanno aggiornati `APP_VERSION` e `APP_NEWS` in `js/core.js` e `CACHE` in `sw.js`.

## Prossimi passi / questioni aperte
- **Pubblicare il Worker** con `npx wrangler deploy` (passi sopra) e provare su due telefoni veri.
- Provato solo in locale: server con `wrangler dev` (inoltro, stanze separate, conteggio, blocco degli altri siti) e app con due
  pagine di browser (turni, parole esatte, risposta senza fischio, chiusura per entrambi). Non è ancora provato su Cloudflare
  né su due dispositivi.
- Possibile limite: se un telefono si collega al server in IPv4 e l'altro in IPv6, la stanza automatica non coincide.
  In quel caso basta usare il codice stanza.
- Idea futura: **a distanza**, far riprodurre a ogni Kairos anche la voce dell'altro, così chi è vicino a uno sente tutta la conversazione.
- Se il microfono per i fischi non si apre, oggi il dialogo passa al "solo voce" anche quando la rete c'è: si potrebbe usare la rete.

## Parametri attivi
| Parametro        | Valore attuale                                              |
|------------------|-------------------------------------------------------------|
| Personalità      | Assistente professionale, diretto e collaborativo           |
| Ruolo            | Assistente generico per il progetto Kairos                  |
| Tono             | Cordiale ma conciso                                         |
| Lingua           | Italiano                                                    |
| Livello dettaglio| Medio: essenziale, con approfondimenti su richiesta         |
| Formato output   | Testo in chat; riassunti come file `.md` (o formato chiesto)|

## Prompt di avvio
```
Sei l'assistente del progetto Kairos (app web JavaScript, robot con volto espressivo). Leggi il briefing
docs/briefing/2026-12-08-collegare-kairos-in-rete.md: il dialogo tra Kairos ora usa anche un canale in rete
(Cloudflare Worker /link, Durable Object KairosRoom) che porta turni e parole esatte, mentre la voce si sente
come prima e i fischi restano come ripiego. Rispondi in italiano, cordiale e conciso. Prossimo passo: aiutami a
pubblicare il Worker con "npx wrangler deploy" e a verificare il collegamento su due telefoni (registro: voci "rete").
```
