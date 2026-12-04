# Kairos – robot con emozioni (PWA)

*Kairos*, per gli antichi greci, è il momento giusto: il tempo vissuto, non quello misurato.

Un assistente robot espressivo, ispirato all'atmosfera neon dei film d'animazione: volto animato con 12 emozioni, voce, e il "cervello" che vuoi tu (qualsiasi LLM via API).

## Funzioni
- **28 emozioni con intensità regolabile**: dal sereno al furioso, passando per divertito, commosso, malizioso, scettico, deluso, preoccupato, disgustato. Il modello le sceglie con un tag `[emo:nome:intensità]` (es. `[emo:curioso:0.6]`), anche a metà frase. Palpebre superiori e inferiori inclinabili, sopracciglia ad arco, bocca asimmetrica con denti e lingua, guance, lacrime, cuori, stelle.
- **Volto vivo**: movimenti a molla, micro-espressioni, doppi battiti di ciglia, sopracciglia che seguono l'enfasi del parlato, risate, sbadigli, sguardo che vaga quando pensa.
- **Sente i movimenti del telefono** (giroscopio e accelerometro): il volto ha inerzia e oscilla come su una molla quando muovi il telefono, resta dritto se lo ruoti, si schiaccia e si allunga sui sobbalzi; inclinandolo i tratti si spostano a profondità diverse (effetto 3D) e gli occhi continuano a cercarti. Un colpetto lo sorprende, uno scossone lo spaventa, le giravolte lo stordiscono (occhi che girano), se cade si spaventa, a faccia in giù chiude gli occhi, a testa in giù si diverte; prenderlo in mano lo sveglia. Su iPhone il permesso ai sensori viene chiesto al primo tocco. Disattivabile in Impostazioni → Personalità.
- **Interazione naturale**: gli occhi seguono il dito/mouse, sbatte le palpebre, tocca il volto per stuzzicarlo, tienilo premuto per coccolarlo, toccalo troppe volte e si arrabbia; se lo ignori si addormenta.
- **Voce**: riconoscimento vocale e sintesi vocale del browser, con modalità a mani libere.
- **Voce realistica ElevenLabs** (opzionale), con risparmio crediti: modello Flash v2.5 (½ credito per carattere), cache degli audio già generati, limite giornaliero con ripiego sulla voce del dispositivo, risposte brevi, labbra sincronizzate sull'audio reale.
- **Impostazioni API**: scegli il fornitore e l'app scarica l'elenco reale dei modelli (con ricerca per elenchi lunghi come OpenRouter); ogni fornitore ricorda la sua chiave e il suo modello; i parametri si adattano ai modelli "reasoning" (GPT-5, o-series, Gemini 2.5).
  Fornitori: OpenAI, OpenRouter, Groq, Mistral, Anthropic (Claude), Google Gemini, Ollama / LM Studio locali o qualsiasi endpoint compatibile OpenAI. Modello, creatività, personalità, nome, voce, velocità e tono.
- **Schermo intero di default**: all'avvio si vedono solo occhi e bocca. Tocco singolo per parlare, **doppio tocco per mostrare i comandi**, tieni premuto per le coccole; il pulsante in alto lo riattiva. Lo schermo resta acceso. Si può disattivare in Impostazioni → Personalità.
- **PWA**: installabile su telefono e desktop con il pulsante ⤓ in alto o da Impostazioni → App (su iPhone: Condividi → Aggiungi alla schermata Home), funziona offline (l'interfaccia; per parlare serve la rete).

## Pubblicazione su GitHub Pages
Settings → Pages → Source: *Deploy from a branch* → `main` / `root`. L'app sarà su `https://<utente>.github.io/<repo>/`.

## Privacy
La chiave API è salvata solo nel `localStorage` del tuo browser e viene inviata direttamente al fornitore scelto. Non usare chiavi condivise su dispositivi pubblici.

## Server locali
Per Ollama da GitHub Pages abilita il CORS: `OLLAMA_ORIGINS=* ollama serve`.
