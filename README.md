# Kairos – robot con emozioni (PWA)

*Kairos*, per gli antichi greci, è il momento giusto: il tempo vissuto, non quello misurato.

Un assistente robot espressivo, ispirato all'atmosfera neon dei film d'animazione: volto animato con 12 emozioni, voce, e il "cervello" che vuoi tu (qualsiasi LLM via API).

## Funzioni
- **29 emozioni con intensità regolabile**: dal sereno al furioso, passando per divertito, commosso, malizioso, scettico, deluso, preoccupato, disgustato, stordito. Il modello le sceglie con un tag `[emo:nome:intensità]` (es. `[emo:curioso:0.6]`), anche a metà frase. Palpebre superiori e inferiori inclinabili, sopracciglia ad arco, bocca asimmetrica con denti e lingua, guance, lacrime, cuori, stelle.
- **Volto vivo a 60 fps** (anche sugli schermi a 90/120 Hz, con bagliore alleggerito in automatico sui telefoni lenti): movimenti a molla, micro-espressioni, battiti di ciglia irregolari (a volte doppi o a metà), saccadi e micro-movimenti degli occhi, guance sfumate senza bordi, sopracciglia che seguono l'enfasi del parlato, risate, sbadigli, sguardo che vaga quando pensa.
- **Sente i movimenti del telefono** (giroscopio e accelerometro): il volto ha inerzia e oscilla come su una molla quando muovi il telefono, resta dritto se lo ruoti, si schiaccia e si allunga sui sobbalzi; inclinandolo i tratti si spostano a profondità diverse (effetto 3D) e gli occhi continuano a cercarti. Un colpetto lo sorprende; se lo scuoti o lo fai girare si stordisce (occhi a spirale) e si lamenta ("Piano, mi fai venire il mal di mare!"); se lo inclini troppo o lo capovolgi piega la testa, fa una faccia perplessa e te lo dice ("Ehi, così non riesco più a vederti!"); se cade si spaventa, a faccia in giù chiude gli occhi, a testa in giù si diverte; prenderlo in mano lo sveglia. Su iPhone il permesso ai sensori viene chiesto al primo tocco; nelle impostazioni vedi se accelerometro e giroscopio sono davvero attivi. Disattivabile in Impostazioni → Personalità.
- **Interazione naturale**: gli occhi seguono il dito/mouse, sbatte le palpebre, tocca il volto per stuzzicarlo, tienilo premuto per coccolarlo, toccalo troppe volte e si arrabbia; se lo ignori si addormenta.
- **7 personalità selezionabili** (Impostazioni → Personalità): simpatica e scherzosa, istruttiva (mentore), sarcastica in stile roast, empatica e rassicurante, drammatica e teatrale, pigra e assonnata, professionale e formale, oppure personalizzata. Ognuna cambia il tono delle risposte, l'espressione a riposo, quanto esagera le emozioni, la voce e le frasi delle reazioni (la sarcastica sbuffa se la interrompi, la pigra sbadiglia, la professionale niente effetti).
- **Risposte quasi istantanee**: la risposta arriva in streaming e Kairos inizia a parlare appena il modello ha scritto la prima frase; il microfono chiude da solo appena smetti di parlare; connessione al fornitore aperta in anticipo; i modelli "reasoning" di OpenAI usano il ragionamento minimo.
- **Microfono affidabile**: in conversazione (mani libere o schermo intero) riprende ad ascoltare da solo dopo ogni risposta, dopo un silenzio o un errore (con attese crescenti se manca la rete); una sorveglianza chiude e riavvia il riconoscimento se si blocca. Tocca mentre parla per interromperlo. Dopo 5 minuti senza sentire nessuno si appisola: un tocco o un movimento lo risvegliano e torna ad ascoltare.
- **Si capisce cosa sta facendo**: quando ascolta compaiono "orecchie a onde" che pulsano con la tua voce, si sporge in avanti e alza le sopracciglia; quando elabora gli orbitano dei puntini sulla testa; quando parla l'alone pulsa con la voce.
- **Voce**: riconoscimento vocale e sintesi vocale del browser, con modalità a mani libere. Labbra sincronizzate con le forme delle vocali e delle consonanti (a, o, u, m/b/p…), allineate parola per parola.
- **Voce realistica ElevenLabs** (opzionale), con risparmio crediti: modello Flash v2.5 (½ credito per carattere), cache degli audio già generati, limite giornaliero con ripiego sulla voce del dispositivo, risposte brevi, labbra sincronizzate sui tempi esatti di ogni carattere restituiti da ElevenLabs e sul volume reale.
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
