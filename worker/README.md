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
| `DEFAULT_ENGINE` | Text | `cartesia` — chi apre l'app la prima volta sente subito la voce Cartesia (oppure `gemini` per la voce Google Gemini gratuita, con `GEMINI_API_KEY`; voce scelta con `DEFAULT_GEMINI_VOICE`, es. `Puck`) |

Facoltativi:
- altre chiavi: `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `ELEVENLABS_API_KEY`;
- `DEFAULT_PRESET` / `DEFAULT_MODEL` (es. `openai` / `gpt-4o-mini`), `DEFAULT_CARTESIA_VOICE` (ID della voce), `DEFAULT_PERSONALITY`;
- `ACCESS_PASSWORD` (Secret): se la imposti, l'app funziona solo per chi la scrive in Impostazioni → App;
- `RATE_PER_MINUTE` (Text, predefinito 120): richieste al minuto per persona e per servizio;
- limite giornaliero: crea un namespace KV (**Storage & Databases → KV**), collegalo al Worker con il nome `USAGE` (**Settings → Bindings**) e aggiungi `DAILY_LIMIT` (es. `2000` richieste al giorno per servizio) o `DAILY_LIMIT_OPENAI`, `DAILY_LIMIT_CARTESIA`…

Agente di ricerca online (facoltativo): il server sa già cercare sul web gratis con DuckDuckGo e, per notizie e fatti recenti o quando DuckDuckGo blocca le richieste, con Google News. Per risultati più affidabili
aggiungi una di queste chiavi (Secret): `BRAVE_API_KEY` (<https://brave.com/search/api/>, piano gratuito) oppure `TAVILY_API_KEY`
(<https://tavily.com>, piano gratuito). Le ricerche contano nel limite al minuto e, se lo imposti, nel limite giornaliero (`DAILY_LIMIT_AGENT`).

Dopo ogni modifica premi **Deploy** se il pannello lo chiede.

**Aggiornare il server**: quando `kairos-keys.js` cambia (per esempio per l'agente di ricerca), ripeti il passo 1.3: **Edit code**,
incolla il nuovo contenuto e **Deploy**. Le chiavi salvate restano.

## 3. Collega l'app
In Kairos apri **Impostazioni → App → Server delle chiavi** e incolla l'indirizzo del Worker. Sotto deve comparire
"Chiavi dal server: openai, cartesia, audd". Per renderlo automatico per tutti, scrivi l'indirizzo anche in `KEY_SERVER`
all'inizio di `js/core.js`.

## Sicurezza: cosa sapere
- Il server accetta solo le richieste che servono a Kairos (chat, elenco modelli, sintesi vocale, voci, riconoscimento
  musicale): con le tue chiavi non si possono gestire account, file o fatture.
- Il controllo del sito (`ALLOWED_ORIGINS`) ferma gli altri siti, ma chi sa programmare può comunque usare il server
  dall'esterno. **Imposta sempre un tetto di spesa nei pannelli dei fornitori** (OpenAI: Settings → Limits; Cartesia e
  AudD: il piano scelto) e, se vuoi più protezione, il limite giornaliero o la password.
- Una chiave scritta a mano nelle impostazioni dell'app ha la precedenza su quella del server.

## Con la riga di comando (alternativa)
```bash
cd worker
npx wrangler deploy
npx wrangler secret put OPENAI_API_KEY
```
La configurazione è in [`wrangler.toml`](wrangler.toml).
