# Server delle chiavi di Kairos (Cloudflare Worker)

Con questo piccolo server, chiunque apra Kairos usa le **tue** chiavi API senza doverle inserire.
Le chiavi restano salvate su Cloudflare: non finiscono mai nel browser né nel codice pubblico su GitHub.
Il piano gratuito di Cloudflare Workers basta (100.000 richieste al giorno).

## 1. Crea il Worker (dal pannello, senza installare niente)
1. Crea un account gratuito su <https://dash.cloudflare.com>.
2. **Workers & Pages → Create → Create Worker** (o "Start with Hello World"), dagli il nome `kairos-keys` e premi **Deploy**.
3. Premi **Edit code**, cancella tutto il codice di esempio, incolla il contenuto di [`kairos-keys.js`](kairos-keys.js) e premi **Deploy**.
4. Annota l'indirizzo del Worker, tipo `https://kairos-keys.TUONOME.workers.dev`.

## 2. Salva le chiavi
In **Settings → Variables and Secrets → Add**, scegli il tipo **Secret** per le chiavi e **Text** per le altre impostazioni.

| Nome | Tipo | Cosa contiene |
|---|---|---|
| `OPENAI_API_KEY` | Secret | chiave OpenAI (il "cervello") |
| `CARTESIA_API_KEY` | Secret | chiave Cartesia (la voce) |
| `AUDD_API_TOKEN` | Secret | chiave AudD (riconoscimento della musica) |
| `TOMTOM_API_KEY` | Secret | chiave TomTom (traffico in tempo reale, percorsi e viabilità; gratuita su developer.tomtom.com) |
| `ALLOWED_ORIGINS` | Text | `https://fabb12.github.io` — solo questo sito può usare il server |
| `DEFAULT_ENGINE` | — | Non più usato: l'app parte sempre con la voce del dispositivo (gratis); le voci cloud (Cartesia, ElevenLabs, Gemini) si scelgono in Impostazioni → Voce |

Facoltativi:
- altre chiavi: `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `ELEVENLABS_API_KEY`;
- `DEFAULT_PRESET` / `DEFAULT_MODEL` (es. `openai` / `gpt-4o-mini`), `DEFAULT_CARTESIA_VOICE` (ID della voce), `DEFAULT_PERSONALITY`;
- `ACCESS_PASSWORD` (Secret): se la imposti, l'app funziona solo per chi la scrive in Impostazioni → App;
- `RATE_PER_MINUTE` (Text, predefinito 120): richieste al minuto per persona e per servizio;
- limite giornaliero: crea un namespace KV (**Storage & Databases → KV**), collegalo al Worker con il nome `USAGE` (**Settings → Bindings**) e aggiungi `DAILY_LIMIT` (es. `2000` richieste al giorno per servizio) o `DAILY_LIMIT_OPENAI`, `DAILY_LIMIT_CARTESIA`…

Modello predefinito per fornitore (facoltativo, Text): `DEFAULT_MODEL_OPENAI` (es. `gpt-6.2-sol`, l'equivalente di Sonnet), `DEFAULT_MODEL_ANTHROPIC` (es. `claude-sonnet-5-5`)… L'app lo usa per la chat con quel fornitore finché l'utente non ne sceglie uno in Impostazioni → Cervello. Il simposio ha i suoi: `DEFAULT_SYMPOSIUM_MODEL_ANTHROPIC` (es. `claude-sonnet-5-5`), `DEFAULT_SYMPOSIUM_MODEL_OPENAI` (es. `gpt-6.2-sol`); senza, l'app usa Sonnet e GPT-6.2 Sol.

Archivio dei simposi su GitHub (facoltativo): con `GITHUB_TOKEN` (Secret) l'app salva il rapporto PDF e il resoconto in Markdown
di ogni simposio concluso su GitHub, e da qualsiasi dispositivo li elenca e li apre in «📚 Simposi salvati».
- `GITHUB_TOKEN` (Secret): un *fine-grained token* (GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens)
  con accesso **solo** al repository scelto e il permesso **Contents: Read and write**;
- `GITHUB_REPO` (Text, predefinito `fabb12/kairos`): il repository, nella forma `proprietario/nome`. **Attenzione:** se è pubblico,
  i simposi li può leggere chiunque; meglio un repository privato creato apposta (es. `fabb12/kairos-simposi`);
- `GITHUB_BRANCH` (Text, predefinito `simposi`): il ramo dove finiscono i file (cartella `simposi`); se non c'è, il Worker lo crea vuoto,
  senza il codice dell'app, così non parte nessuna pubblicazione su GitHub Pages.

Agente di ricerca online (facoltativo): il server sa già cercare sul web gratis: interroga insieme Bing, Bing News, DuckDuckGo, Google News e Wikipedia (ognuno con un tempo massimo) e unisce i risultati, perché dai server di Cloudflare DuckDuckGo spesso blocca e Google News a volte risponde "troppe richieste". Per risultati ancora più affidabili
aggiungi una di queste chiavi (Secret): `BRAVE_API_KEY` (<https://brave.com/search/api/>, piano gratuito) oppure `TAVILY_API_KEY`
(<https://tavily.com>, piano gratuito). Le ricerche contano nel limite al minuto e, se lo imposti, nel limite giornaliero (`DAILY_LIMIT_AGENT`).

Dopo ogni modifica premi **Deploy** se il pannello lo chiede.

**Aggiornare il server**: quando `kairos-keys.js` cambia (per esempio per l'agente di ricerca), ripeti il passo 1.3: **Edit code**,
incolla il nuovo contenuto e **Deploy**. Le chiavi salvate restano.

## 3. Collega l'app
In Kairos apri **Impostazioni → App → Server delle chiavi** e incolla l'indirizzo del Worker. Sotto deve comparire
"Chiavi dal server: openai, cartesia, audd". Per renderlo automatico per tutti, scrivi l'indirizzo anche in `KEY_SERVER`
all'inizio di `js/core.js`.

## 4. Canale tra Kairos (dialogo e riunione in rete) — facoltativo
Con il canale, i Kairos che dialogano si passano via internet le **parole esatte** di ogni battuta e i **turni**:
niente più trascrizioni sbagliate dal microfono, e chi ascolta risponde appena l'altro ha finito. **La voce resta**:
parlano ad alta voce come prima.

Il canale usa i **Durable Objects** di Cloudflare (gratis anche sul piano Free). La prima volta va pubblicato con
la riga di comando, perché la "stanza" (la classe `KairosRoom`) si crea solo così. Si fa **una volta sola**:

1. Installa **Node.js** (versione LTS) da <https://nodejs.org>.
2. Scarica il progetto (su GitHub: **Code → Download ZIP**, poi estrai) oppure `git clone https://github.com/fabb12/kairos`.
3. Apri il terminale nella cartella `worker` del progetto:
   ```bash
   cd kairos/worker
   ```
4. Collega il terminale al tuo account Cloudflare (si apre il browser: premi **Allow**):
   ```bash
   npx wrangler login
   ```
5. **Solo se** nel pannello hai collegato il KV `USAGE` (limite giornaliero): apri `wrangler.toml`, togli il commento
   al blocco `[[kv_namespaces]]` e scrivi l'id del namespace (pannello → **Storage & Databases → KV**).
   Altrimenti la pubblicazione toglie quel collegamento.
6. Pubblica:
   ```bash
   npx wrangler deploy
   ```
   Il nome `kairos-keys` in `wrangler.toml` deve essere quello del tuo Worker. Le chiavi (Secret) e le variabili
   scritte nel pannello **restano** (`keep_vars = true`).
7. Controlla in Kairos: **Impostazioni → App → Server delle chiavi** deve dire «Canale tra Kairos (dialogo in rete): attivo».

Dopo, per aggiornare il codice del server puoi tornare a usare il pannello (**Edit code** → incolla → **Deploy**)
oppure ripetere `npx wrangler deploy`.

**Come si stanza:** i Kairos sulla **stessa rete** (stesso Wi-Fi) si trovano da soli. Se sono su reti diverse (uno in Wi-Fi
e uno con i dati) o lontani, scrivi lo **stesso codice stanza** su tutti (Impostazioni → Carattere → Dialogo e riunione
tra Kairos). La stanza non salva niente: inoltra i messaggi a chi è collegato in quel momento.

## 5. Diretta del simposio (link da condividere) — facoltativo
Con «📡 Diretta» nel simposio Kairos crea un **link** da mandare a chi vuoi: chi lo apre (da qualsiasi telefono o
computer, senza installare niente) vede il simposio **mentre accade**: titolo, tesi, esperti, ogni intervento appena
viene detto con la frase in corso evidenziata e, alla fine, il resoconto se l'hai chiesto. Chi entra a metà vede tutto
dall'inizio. Chi guarda **non può scrivere** e non ha bisogno della password del server.

Anche la diretta usa un **Durable Object** (la classe `KairosLive`, collegata come `LIVE`): si crea pubblicando con la
riga di comando, come al punto 4 (`npx wrangler deploy` dalla cartella `worker`; il blocco `[[migrations]]` con
`tag = "v2"` in `wrangler.toml` la crea la prima volta, non va tolto). Se hai già fatto il punto 4 basta ripetere
`npx wrangler deploy` con il `wrangler.toml` aggiornato.

Come funziona: l'app che fa il simposio è il «regista» e ha una chiave segreta che solo lei conosce; il link contiene
solo l'id della diretta (12 caratteri a caso). Il server conserva il verbale della diretta e **lo cancella da solo 7
giorni** dopo l'ultimo collegamento del regista; «🔄 Nuovo link» ne crea uno nuovo e quello vecchio smette di
ricevere il simposio. Al massimo 300 spettatori per diretta.

## Sicurezza: cosa sapere
- Il server accetta solo le richieste che servono a Kairos (chat, elenco modelli, sintesi vocale, voci, riconoscimento
  musicale): con le tue chiavi non si possono gestire account, file o fatture.
- Il controllo del sito (`ALLOWED_ORIGINS`) ferma gli altri siti, ma chi sa programmare può comunque usare il server
  dall'esterno. **Imposta sempre un tetto di spesa nei pannelli dei fornitori** (OpenAI: Settings → Limits; Cartesia e
  AudD: il piano scelto) e, se vuoi più protezione, il limite giornaliero o la password.
- Una chiave scritta a mano nelle impostazioni dell'app ha la precedenza su quella del server.
- Chiunque abbia il link di una diretta può guardarla (non scriverci): mandalo solo a chi vuoi tu.
- Il canale tra Kairos accetta solo il sito in `ALLOWED_ORIGINS` (e la password, se impostata), al massimo 12 Kairos
  per stanza e messaggi piccoli. Chi conosce il codice stanza può entrare nella stanza: scegline uno non banale.

## Con la riga di comando (alternativa)
```bash
cd worker
npx wrangler deploy
npx wrangler secret put OPENAI_API_KEY
```
La configurazione è in [`wrangler.toml`](wrangler.toml).
