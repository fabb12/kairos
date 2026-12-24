/* Kairos — Configurazione, archivio locale, fornitori LLM, server delle chiavi, registro diagnostico e consumi.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

// server delle chiavi (Cloudflare Worker, vedi worker/README.md): chi apre l'app usa le chiavi salvate lì,
// senza che arrivino mai nel browser. Lascia vuoto se non lo usi; si può cambiare anche da Impostazioni → App.
const KEY_SERVER = 'https://kairos-keys.fabio-fargnoli.workers.dev';
// versione dell'app, mostrata in Impostazioni → App. Aggiornala insieme a CACHE in sw.js
const APP_VERSION = '127', APP_DATE = '24 dicembre 2026', APP_NEWS = 'Simposio: gli esperti ora si fanno capire. Una sola idea per intervento, detta con parole di tutti i giorni e con un esempio; niente più frasi a effetto e nomi di studiosi non spiegati. Anche la tesi del moderatore è più semplice. Il resoconto ora racconta che cosa è successo, come lo racconterebbe una persona a chi non c\'era: chi ha sostenuto che cosa e perché, che cosa ha fatto cambiare idea, com\'è finita. Il racconto è in primo piano e Kairos lo legge a voce; punti salienti, idee e numeri sono in «Altri dettagli». Rifatta anche la mappa delle relazioni, nell\'Osservatorio e nel PDF: chi si è dato ragione sta nello stesso riquadro, le linee rosse uniscono chi si è scontrato, e sotto c\'è scritto a parole chi, quante volte e perché. Novità precedente: Simposio: quando tocchi «⬇️ Scarica PDF» il resoconto si scarica e si apre da solo. Nell\'app Android con il lettore PDF predefinito del telefono (serve l\'ultima versione dell\'app: Impostazioni → App), nel browser in una scheda; se il browser blocca la scheda resta il pulsante «Apri». Novità precedente: Simposio: tolta la condivisione della conversazione con un link (il pulsante «Diretta»). I link già mandati non funzionano più. Archivio, PDF, Word ed esportazione restano come prima. Novità precedente: Simposio, «🛠️ Creare insieme»: ora vedi dal vivo chi sta facendo che cosa. Sotto i passi c\'è una riga per ogni esperto con il suo compito a parole e il testo mentre lo scrive; toccala per leggerlo tutto. Corretto il blocco: quando il fornitore dell\'IA chiedeva solo di rallentare, Kairos lo scambiava per credito finito e si fermava; adesso aspetta e riparte da solo. Gli esperti non restano più fermi ad aspettare la prova dell\'IA da sola, e chi resta molto indietro non blocca gli altri. Novità precedente: Simposio: ora gli esperti possono «🛠️ Creare insieme». Chiedi qualunque cosa (un concetto nuovo, un modo mai provato di risolvere un problema, un gioco, un testo, cinque idee, una discussione): ognuno parte da un presupposto da rompere e da meccanismi pescati a caso in campi lontani dal suo, poi le idee evolvono su un tavolo comune, generazione dopo generazione, mentre un critico toglie quelle che esistono già. L\'idea scelta viene controllata sul web, costruita a più mani, provata e corretta. Alla fine hai il risultato, l\'albero di come è nata l\'idea, che cosa è emerso solo dal gruppo e il confronto alla cieca con un\'IA da sola. Novità precedente: Simposio: se lo lasci andare da solo, a fine discussione Kairos aspetta che il resoconto sia salvato su GitHub prima di spegnersi in secondo piano; se il salvataggio salta (rete, app chiusa dal telefono) lo riprende quando riapri l\'app. Novità precedente: Simposio: esperti più umani. Ognuno arriva con il suo umore (e la sua espressione), un pezzo di vita, un modo di parlare; reagisce con il volto a chi parla e si ricorda di chi lo contraddice o lo interrompe. Il resoconto si prepara sempre da solo alla fine e si salva su GitHub. Novità precedente: Simposio: quando finisce (o lo fermi) puoi farlo continuare con «▶ Continua»: altri 6, 12 o 24 interventi, oppure senza limite; gli esperti riprendono da dove erano rimasti. Durante la discussione «➕ Allunga» sposta il limite. Novità precedente: Simposio: resoconti molto più corti, solo le cose importanti (riassunto, esito, pochi punti, domanda aperta); il resto è in «Altri dettagli». Anche la lettura a voce e il PDF sono più brevi. Novità precedente: Simposio: il finale è più naturale. Niente più giro di dichiarazioni con «mi porto via…»: parla ancora solo qualcuno, ognuno a modo suo (una replica, una battuta, un dubbio, una frecciata, un saluto al volo), e gli altri possono restare zitti. Novità precedente: Simposio: resoconto e rapporto PDF a fine simposio ora si preparano solo se li chiedi («📋 Resoconto», «⬇️ Scarica PDF»); per averli in automatico c\'è l\'opzione nella schermata del simposio. Novità precedente: Simposio: il tema o la domanda può essere molto più lungo, fino a 2.000 caratteri (prima 400), scritto o dettato: puoi descrivere la questione con dettagli, casi e vincoli. Gli esperti leggono il tema per intero, non solo il titolo e la domanda ricavati dal moderatore. Per testi ancora più lunghi c\'è sempre «📎 Documento di contesto». Novità precedente: Simposio più umano e imprevedibile: ogni intervento ha una «mossa» diversa (una risposta secca, un attacco frontale, un episodio personale, una domanda scomoda, una provocazione, un dubbio ad alta voce, una battuta, la difesa di chi è stato attaccato, uno sfogo quando perde la pazienza), lunghezze che cambiano, nessuno schema fisso e niente attacchi uguali a quelli di prima. Al tavolo ci sono vecchie ruggini e amicizie, e ognuno ha le sue abitudini; la discussione ha una temperatura che sale con disaccordi, interruzioni e attacchi (più botta e risposta, più interruzioni, commenti più pungenti) e scende quando qualcuno media. Nella schermata del simposio scegli i «Toni»: pacati, vivaci (predefinito) o accesi, quando litigano davvero (sempre senza insulti). Novità precedente: Corretto: se la chiave di Claude (o di un altro fornitore) scritta nelle impostazioni non funziona più, Kairos passa da solo alla chiave del server delle chiavi e te lo dice, invece di far fallire Claude (nel simposio i suoi esperti finivano tutti su OpenAI e il resoconto diceva «modello non disponibile»). In Impostazioni → Cervello → «Modello per fornitore» vedi quale chiave è stata rifiutata: toglila o aggiornala. Schermo intero col mouse: il puntatore resta visibile e si nasconde solo dopo 3 secondi fermo, poi torna appena lo muovi. Novità precedente: Due modelli, ognuno al suo posto: la chat con Kairos usa Haiku (risponde prima, costa meno), il simposio Sonnet per Claude e GPT-6.2 Sol per OpenAI (argomenti migliori: mentre uno parla il successivo sta già scrivendo), anche per moderatore, osservatore e resoconto. Il modello della chat si cambia in Impostazioni → Cervello → «Modello per fornitore», quello del simposio nella sua schermata, in «Modelli». Sul server delle chiavi: DEFAULT_MODEL_ANTHROPIC per la chat e DEFAULT_SYMPOSIUM_MODEL_ANTHROPIC / _OPENAI per il simposio. Novità precedente: Simposio: alla partenza il moderatore sistema il tema o la domanda che hai scritto o dettato (ortografia, accenti, punteggiatura, errori della dettatura come «ehm» o parole sentite male) e usa quella versione nel simposio, nel verbale e nel PDF; la trovi corretta anche nel riquadro per la prossima volta. Il resoconto: se il modello non accetta la richiesta il PDF dice il motivo vero (non più un generico «modello non disponibile») e Kairos riprova da solo dopo un minuto, anche con l\'app Android in secondo piano. Il server delle chiavi usa Sonnet come modello predefinito di Claude e GPT-6.2 Sol per OpenAI. Novità precedente: Impostazioni → Cervello → «Modello per fornitore»: scegli il modello di Claude (Opus, Sonnet, Haiku…) e quello di OpenAI (GPT-6.3 Astra, GPT-6.2 Sol, Terra, Luna) o scrivi un altro ID; vale per il simposio e quando quel fornitore è il cervello. Il server delle chiavi può dare un modello predefinito per fornitore (DEFAULT_MODEL_OPENAI: ora GPT-6.2 Sol, l\'equivalente di Sonnet). Simposio: con «⏭ Salta» passi subito all\'intervento successivo senza ascoltare tutto quello in corso (il testo resta nel verbale); con «🔊 Voce» cambi durante la discussione voce sì/no, velocità, volume e interruzioni. Il pubblico conta di più: quando scrivi una domanda o una richiesta chi parla dopo la esegue davvero, per prima, e le richieste restano valide per il resto della discussione. Accanto al ruolo di ogni esperto c\'è sempre da dove viene, Claude o OpenAI (riunione, verbale, PDF, Markdown). Novità precedente: Simposio: il tema o la domanda si può dettare a voce. Tocca 🎙️ nel riquadro «Tema o domanda», parla e il testo compare man mano (se c\'era già qualcosa scritto si aggiunge in coda); tocca ⏹ quando hai finito, oppure si ferma da solo dopo qualche secondo di silenzio. Funziona nel browser (Chrome, Edge, Safari) e nell\'app Android. Novità precedente: Simposio su schermo grande (computer, app su Windows, tablet in orizzontale): l\'impostazione usa tutta la larghezza su due colonne, a sinistra chi siede al tavolo e a destra tema, documento e opzioni, invece di una colonna stretta al centro; la barra di scorrimento è sottile e scura, al bordo della finestra, e la pagina dietro non scorre più. Anche la riunione e il resoconto si allargano sugli schermi più grandi. Sul telefono non cambia niente. Novità precedente: Simposio: anche quando lo fermi tu con «⏹ Ferma» (o chiudi il simposio mentre è in corso) Kairos prepara da solo il rapporto PDF, lo salva in «📚 Simposi salvati» (e su GitHub, se attivo) e lo scarica come a fine simposio; dopo almeno 3 interventi si apre anche il resoconto. Novità precedente: Simposio, il tempo va avanti anche ad app chiusa: l\'orologio si calcola dall\'ora d\'inizio e si aggiorna appena riapri Kairos (prima poteva restare fermo), e nell\'app Android la notifica «Simposio in corso» ha un cronometro che mostra da quanto dura la discussione e a che intervento è arrivata, anche con l\'app chiusa. Riaprendo l\'app la pagina torna attiva subito (schermo acceso, voci). Serve la nuova APK: tocca l\'icona di aggiornamento. Novità precedente: App Android, simposio: la discussione continua anche se chiudi l\'app. Con il tasto Indietro Kairos va in secondo piano invece di chiudersi, e se la togli dalle app recenti la pagina resta viva finché c\'è la notifica «Simposio in corso»: riaprendo Kairos ritrovi il simposio dov\'è arrivato (serve la nuova APK: tocca l\'icona di aggiornamento). Nel browser il simposio continua in secondo piano o a schermo spento, ma se chiudi la scheda o l\'app web si ferma. Novità precedente: Corretto: parlando con Kairos il microfono si riapre da solo dopo ogni risposta anche fuori dallo schermo intero (per esempio dopo il doppio tocco per la chat): prima ascoltava solo se toccavi il microfono. Mentre scrivi nella chat il microfono aspetta e riparte dopo la risposta; nel simposio resta spento e si riaccende quando lo chiudi. Novità precedente: Simposio diviso tra Claude e OpenAI: se ci sono le chiavi di entrambi, metà degli esperti pensa con Claude e metà con OpenAI; accanto a ogni esperto tocchi «Claude» o «OpenAI» per scegliere da dove viene (con «⚖️ Metà e metà» torni alla divisione automatica) e in «Modelli» puoi scegliere il modello di ognuno. Se c\'è la chiave di uno solo, tutti usano quello; se un fornitore non risponde (chiave, crediti), i suoi esperti passano all\'altro. Nella discussione e nel PDF accanto al ruolo vedi il fornitore. Novità precedente: Simposio: quando finisce arriva sempre la notifica «✅ Simposio concluso» (anche con l\'app aperta) con titolo, interventi e durata, e ti dice se il resoconto e il rapporto PDF sono pronti; toccala per aprirli. Se il riassunto arriva più tardi (riprovando) ricevi «📑 Resoconto pronto». Novità precedente: Simposio: in alto vedi quando è iniziato (🕒), da quanto dura la discussione (⏱, ⏸ se è in pausa) e quanti interventi sono stati fatti rispetto a quelli concordati, con quanti ne mancano (anche durante le dichiarazioni finali). Nel resoconto, nel PDF e nel Markdown c\'è la nuova sezione «🤫 Pensieri nascosti»: cosa pensava ognuno, senza dirlo, mentre parlava l\'altro. Il rapporto in automatico lo scrive Sonnet, e Opus quando la discussione è complessa (molti interventi o esperti, un documento, un problema da risolvere o un dibattito a fazioni, molti cambi d\'idea). Novità precedente: All\'avvio Kairos ti chiede cosa vuoi fare: 🎙️ parlare con Kairos (a voce; con il doppio tocco sullo schermo compare la chat per scrivere) o 🏛️ il simposio di esperti (con «📚 Simposi salvati» se ne hai). Il carattere di Kairos si sceglie come sempre in Impostazioni → Carattere. Si può spegnere con «Non chiedermelo più» o in Impostazioni → Comportamento. Simposio: niente più sigle come «Bruno T6» o «#6»: nei resoconti, nel PDF e nell\'Osservatorio i turni si leggono «6° intervento», e anche le sigle scritte dal modello vengono tradotte. Se il riassunto non arriva, il PDF spiega perché in parole semplici e Kairos riprova quando torni nell\'app (nel browser una pagina in secondo piano viene congelata e la risposta lunga si interrompe). Novità precedente: Corretto: il PDF del simposio a volte veniva salvato senza il riassunto. Ora la sintesi si salva anche se la risposta del modello si interrompe a metà (si tiene la parte completa: riassunto, esito, temi); «Scarica PDF» riprova a scriverla invece di riscaricare il PDF vecchio; e se il riassunto arriva dopo (con «Riprova» o al ritorno nell\'app) Kairos salva da solo il PDF aggiornato. Nel PDF la sezione «Riassunto della discussione» usa, se manca il racconto, i temi o la sintesi. Novità precedente: Simposio: i risultati si salvano anche su GitHub, così li vedi da qualsiasi dispositivo: a fine simposio il rapporto PDF e il resoconto in Markdown vanno nel ramo «simposi» del repository (un commit per simposio) e in «📚 Simposi salvati» c\'è la sezione «☁️ Su GitHub» con tutti i simposi, da aprire con un tocco (📄 il PDF, 📝 il resoconto su github.com). Basta il token sul server delle chiavi (GITHUB_TOKEN, da aggiornare il Worker) oppure un tuo token in Impostazioni → Carattere → «Archivio su GitHub». Novità precedente: Simposio: il rapporto PDF ha la sezione «Riassunto della discussione» in prima pagina: il racconto di com\'è andata, dall\'apertura alla chiusura (chi ha sostenuto cosa, le reazioni, le svolte). Se il modello non ha scritto la sintesi c\'è comunque il riassunto breve o, senza modello, il filo della discussione intervento per intervento. Nel resoconto dell\'app il racconto completo si apre con «Il racconto completo della discussione». Novità precedente: Simposio: il resoconto finale comincia sempre con il «📝 Riassunto della discussione» (di cosa si è parlato, chi ha sostenuto cosa, dove si è arrivati) e poi «🗂️ Di cosa si è parlato», tema per tema con le posizioni di ognuno; Kairos lo legge ad alta voce. Se la sintesi completa non riesce, Kairos scrive comunque un riassunto breve con una richiesta più leggera (e puoi riprovare la sintesi completa). Novità precedente: Simposio più umano: le posizioni non sono più numeri (+1, -2…) ma parole: «del tutto a favore», «tendenzialmente contro», «in bilico»; nell\'Osservatorio, nel resoconto e nel PDF c\'è «Come si schierano» (chi è a favore, chi contro, chi in bilico, chi dice una cosa e ne pensa un\'altra) e gli esperti non dicono mai punteggi. Corretto: a fine simposio la sintesi a volte non arrivava («Non raggiungo il server…»): la risposta lunga del modello si interrompeva a metà. Ora Kairos riprova da solo, con meno ragionamento, poi con il modello del simposio e un verbale più corto, aspetta che torni la rete e riprova anche quando torni nell\'app; nel resoconto c\'è «🔄 Riprova la sintesi». Novità precedente: Simposio: in qualsiasi momento, anche mentre gli esperti parlano, «📋 Riassunto» riassume quello che si è detto fin qui (sintesi, punti nuovi, a che punto è la discussione; se lo fai leggere ad alta voce il simposio si mette in pausa e poi riparte) e «⬇️ PDF finora» scarica il PDF di quanto detto finora, senza fermare la discussione. L\'archivio dei simposi si trova più facilmente: Impostazioni → Carattere → «📚 Simposi salvati», il pulsante «📚 Simposi salvati» nella schermata del simposio, «📚 Archivio» in alto nel simposio, oppure di\' «simposi salvati». Novità precedente: Simposio: ogni simposio concluso si salva da solo nell\'archivio dell\'app, con il rapporto PDF e il resoconto. Lo ritrovi anche dopo aver chiuso e riaperto Kairos con «📚 Archivio» nel simposio: tocchi un simposio per rivederne il resoconto (anche letto a voce), 📄 per aprire il PDF, 🗑 per eliminarlo (restano gli ultimi 40). Se un simposio è finito mentre l\'app era chiusa o in secondo piano, alla riapertura Kairos te lo ricorda. Novità precedente: Simposio: quando finisce Kairos ti fa il resoconto della conversazione tra gli esperti: si apre il pannello «📋 Resoconto» con la sintesi, l\'esito, i punti nuovi e interessanti, le idee nate dal confronto, il valore aggiunto (voto, prima e dopo), le domande aperte e i numeri principali, e Kairos te lo legge ad alta voce (si può fermare o rileggere). Se l\'app era in secondo piano o a schermo spento ti avvisa con una notifica «Simposio concluso» e il resoconto parte appena torni. Si riapre quando vuoi con «📋 Resoconto», anche dopo aver fermato il simposio a metà. Novità precedente: Simposio sempre acceso: se metti l\'app in secondo piano o si spegne lo schermo la discussione continua in silenzio (niente voci, nessuna musica di altre app interrotta): gli esperti vanno avanti, il verbale e l\'Osservatorio si aggiornano, e quando torni le voci riprendono dalla frase successiva. Finché l\'app è davanti lo schermo resta acceso; se il modello non risponde Kairos riprova da solo, senza aspettare che tu tocchi «Riprendi». Nell\'app Android compare la notifica «Simposio in corso» con chi sta parlando (serve la nuova APK). Novità precedente: Simposio: alla fine si scarica un rapporto in PDF con tutto quello di cui si è discusso: una sintesi, i punti salienti evidenziati (NUOVO, INTERESSANTE, CONTROVERSO, CONDIVISO), le idee nate dal confronto, le svolte, i disaccordi, chi ha portato cosa, le frasi da ricordare e il valore aggiunto del simposio (voto, prima e dopo, indicatori misurati); poi tutte le statistiche dell\'Osservatorio con i grafici (clima nel tempo, posizioni sulla tesi, mappa delle relazioni, influenza, comportamenti emergenti) e il verbale completo. La sintesi la scrive il modello più capace del fornitore (si può scegliere nell\'impostazione del simposio); il PDF si scarica anche a mano con «⬇️ Scarica PDF», pure dopo aver fermato il simposio. Novità precedente: Simposio: nei riquadri della riunione, sotto il nome, c\'è anche il ruolo di ogni esperto. Finché il simposio è aperto Kairos non reagisce più a nulla: niente tocchi che lo fanno ascoltare (anche se era a schermo intero), niente doppio tocco o trascinamento che chiude lo schermo intero, niente tasti, niente reazioni al movimento del telefono, niente richiami e passatempi. Novità precedente: Simposio con documento di contesto: carica un file .md o .txt, incolla un testo copiato o scrivilo a mano (📎 Documento di contesto), poi fai la tua domanda: il moderatore ricava la tesi dal documento e gli esperti lo discutono citandolo, ognuno con la sua disciplina. Il documento finisce anche nel verbale esportato. Novità precedente: Simposio: il microfono resta spento finché il simposio è aperto (anche con «mani libere» o l\'interruzione a voce attivi), così non sente le voci degli esperti; si riaccende da solo quando chiudi il simposio. Novità precedente: Simposio, corretto: la riunione non resta più visibile sotto la schermata di impostazione (riquadri sovrapposti al testo e al pulsante). Sul telefono i comandi in alto stanno su una riga e il verbale ha più spazio. Novità precedente: Simposio: si apre sempre nella vista riunione, che mostra solo i volti senza testo; le frasi, i commenti e l\'Osservatorio sono nella vista dettagli (doppio tocco o «Dettagli»). Novità precedente: Simposio: ogni esperto ha il volto di Kairos, uguale a quando è da solo (stesse forme, bagliore, palpebre ed espressioni, nel suo colore): sbatte le palpebre, respira, muove la bocca quando parla e guarda chi sta parlando. Corretto: a volte la scheda nascosta «META {…}» veniva letta e mostrata come parte dell\'intervento (e poi ripetuta dagli altri esperti). Novità precedente: Simposio come una videochiamata: lo schermo si divide in un riquadro per esperto (2 esperti = due metà, 4 = quattro riquadri…), ognuno con un volto come quello di Kairos nel suo colore; chi parla si illumina e la frase compare come didascalia, chi vuole la parola alza la mano ✋, chi ascolta commenta con un fumetto. Doppio tocco (o «Dettagli») per il testo, l\'Osservatorio e il resto; doppio tocco sul tavolo per tornare alla riunione. Novità precedente: Simposio più umano: gli esperti si interrompono e si parlano sopra («fammi finire!»), chi è stato interrotto riprende il filo, chi ascolta commenta a mezza voce («Esatto.», «Ma per favore…»); voce maschile per i nomi maschili e femminile per quelli femminili (anche con ElevenLabs, Cartesia e Gemini, ognuno con una voce diversa); schermata più grande con la frase in corso in evidenza, testo più leggibile e, su schermo largo, l\'Osservatorio sempre aperto accanto alla discussione, con la nuova mappa delle relazioni. Novità precedente: Simposio di esperti, su un solo dispositivo: scegli da 2 a 10 esperti (psicologa, antropologo, filosofo… o uno qualunque scritto a mano), il tema e l\'obiettivo; discutono a voce attorno a un tavolo, ognuno con volto, voce e temperamento suoi, e nell\'Osservatorio vedi consenso, polarizzazione, alleanze, cambi d\'idea, pensieri privati e i comportamenti emergenti segnalati da un osservatore, con il rapporto finale esportabile in Markdown (Impostazioni → Carattere, oppure «avvia un simposio»). Novità precedente: Copertine e locandine: «fammi vedere la locandina di Inception», «mostrami la copertina di Abbey Road» ora funzionano (le cerca su Wikipedia, Deezer e iTunes); per «la locandina dell\'ultimo film Disney» Kairos prima cerca il titolo online. Novità precedente: Ricerca online più affidabile: alle domande su cose recenti («qual è l\'ultimo film Disney?», «chi ha vinto ieri?», «quando esce…») Kairos cerca da solo invece di rispondere a memoria; il server delle chiavi cerca su più motori insieme (Bing, DuckDuckGo, Google News, Wikipedia) e riprova con le parole chiave se non trova niente (serve aggiornare il Worker). Gli intercalari come «Mmh» e «Mh mh» non vengono più letti lettera per lettera. Novità precedente: iPhone e iPad: la voce si sente anche con l\'interruttore silenzioso attivo (su tutte le versioni di iOS). Novità precedente: iPhone e iPad: la voce si sente di nuovo, sia quella cloud sia quella del dispositivo (l\'audio si sblocca al primo tocco, suona anche con l\'interruttore silenzioso da iOS 17 e dopo il microfono non resta bassa); corretto anche un errore nelle impostazioni predefinite della voce che, al primo avvio, impediva alla voce del dispositivo di parlare. Novità precedente: app Android: l\'icona di download compare solo quando c\'è una versione più nuova dell\'app; toccandola Kairos scarica l\'aggiornamento e apre l\'installazione (dalla prossima APK direttamente nell\'app). Novità precedente: file salvati: Kairos ricorda dove li ha messi; «dove l\'hai salvato?» apre la cartella (nell\'app Android Download › Kairos) o la mostra con il file evidenziato. Novità precedente: app Android: la voce del dispositivo non viene più zittita dopo la prima sillaba (il microfono sentiva Kairos stesso) e niente più «bip» quando inizia l\'ascolto (serve la nuova APK). Novità precedente: il passaggio alla voce gratis viene segnalato una volta sola al giorno, non a ogni risposta. Novità precedente: quando la quota della voce cloud è esaurita Kairos passa subito alla voce gratis del dispositivo e torna da solo alla voce scelta più tardi. Novità precedente: corretto: al primo avvio (anche nell\'app Android appena installata) Kairos usa di nuovo le chiavi e le impostazioni del server delle chiavi. Novità precedente: app Android: riconoscimento vocale più affidabile (prova da sola il servizio di Google, quello del telefono e quello sul dispositivo) e codice d\'errore nei messaggi. Novità precedente: voce predefinita: quella del dispositivo, gratis (le voci cloud si scelgono in Impostazioni → Voce). Novità precedente: app Android (APK) al posto della PWA: microfono e fotocamera con i permessi dell\'app, riconoscimento vocale e voce di Android. Novità precedente: voce Google Gemini: legge solo la frase, così com\'è, senza più pronunciare l\'emozione da usare. Novità precedente: dialogo tra Kairos anche in rete: con il server delle chiavi si passano via internet le parole esatte e i turni (niente più trascrizioni sbagliate, risposte subito), mentre la voce si sente come prima; funziona sulla stessa rete Wi-Fi o, con lo stesso «codice stanza», anche da lontano. Novità precedente: interventi più lunghi e vari';
// simposio aperto (js/symposium.js): Kairos non reagisce a tocchi, gesti, tasti e sensori finché resta aperto
const symActive = () => typeof sym !== 'undefined' && !!sym.open;

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
try { localStorage.removeItem('kairos.symLive'); } catch {}   // id e chiave della vecchia diretta del simposio, tolta nella v125

/* ---------- presets ---------- */
const PRESETS = {
  openai:     { label: 'OpenAI',             kind: 'openai',    base: 'https://api.openai.com/v1',                        model: 'gpt-4o-mini',            key: true,  keyUrl: 'https://platform.openai.com/api-keys',        ph: 'sk-…',     prefer: [/^gpt-4o-mini$/, /^gpt-4\.1-mini$/, /^gpt-5-mini$/, /mini/] },
  anthropic:  { label: 'Anthropic (Claude)', kind: 'anthropic', base: 'https://api.anthropic.com/v1',                     model: 'claude-haiku-5-5',       key: true,  keyUrl: 'https://console.anthropic.com/settings/keys', ph: 'sk-ant-…', prefer: [/haiku/, /sonnet/] },
  gemini:     { label: 'Google Gemini',      kind: 'gemini',    base: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash',       key: true,  keyUrl: 'https://aistudio.google.com/apikey',          ph: 'AIza…',    prefer: [/^gemini-2\.5-flash$/, /^gemini-[\d.]+-flash$/, /flash/] },
  openrouter: { label: 'OpenRouter',         kind: 'openai',    base: 'https://openrouter.ai/api/v1',                     model: 'openai/gpt-4o-mini',     key: true,  keyUrl: 'https://openrouter.ai/keys',                  ph: 'sk-or-…',  prefer: [/^openai\/gpt-4o-mini$/, /mini/] },
  groq:       { label: 'Groq',               kind: 'openai',    base: 'https://api.groq.com/openai/v1',                   model: 'llama-3.3-70b-versatile', key: true, keyUrl: 'https://console.groq.com/keys',               ph: 'gsk_…',    prefer: [/llama-3\.3-70b/, /llama/] },
  mistral:    { label: 'Mistral',            kind: 'openai',    base: 'https://api.mistral.ai/v1',                        model: 'mistral-small-latest',   key: true,  keyUrl: 'https://console.mistral.ai/api-keys',         ph: '',         prefer: [/^mistral-small-latest$/, /small/] },
  ollama:     { label: 'Ollama (locale)',    kind: 'openai',    base: 'http://localhost:11434/v1',                        model: '',                       key: false, ph: 'non serve', prefer: [] },
  lmstudio:   { label: 'LM Studio (locale)', kind: 'openai',    base: 'http://localhost:1234/v1',                         model: '',                       key: false, ph: 'non serve', prefer: [] },
  custom:     { label: 'Personalizzato',     kind: 'openai',    base: '',                                                 model: '',                       key: false, ph: 'se richiesta', prefer: [] }
};

const DEFAULT_PERSONA =
  'Sei un piccolo robot domestico affettuoso, curioso e un po\' teatrale. ' +
  'Parli in italiano in modo naturale e colloquiale, con battute leggere. ' +
  'Sei leale al tuo umano, ami imparare cose nuove e ti emozioni facilmente.';

const DEFAULTS = {
  preset: 'openai', kind: 'openai', base: PRESETS.openai.base, key: '', model: PRESETS.openai.model, temp: 0.8,
  modelPick: {}, modelSrv: {},   // per fornitore: modello scelto a mano (il server non lo cambia) e ultimo predefinito del server
  name: 'Kairos', userName: '', persona: '', memory: true,   // userName: il nome dell'utente, chiesto al primo avvio
  tts: true, hands: false, gestures: 'misurate',   // hands: conversazione a mani libere; gestures: quanto gesticola con le mani
  lang: 'it-IT', voice: '', rate: 1.05, pitch: 1.25, lipDelay: 0, ttsLeadMs: null,
  replyLen: 'breve', histLen: 12, startFs: true, startAsk: true, motion: true, personality: 'simpatica',
  engine: 'browser', elKey: '', elVoice: 'DTGwzA4YLrWB1FAT6Uas', elModel: 'eleven_flash_v2_5', elExpr: true, elCache: true, elCap: 3000,
  caKey: '', caVoice: '', caModel: 'sonic-3', caExpr: true, caCache: true, caCap: 20000,
  gmKey: '', gmVoice: 'Puck', gmModel: 'auto', gmCache: true, gmCap: 0,   // voce Google Gemini (piano gratuito); gmModel 'auto' = il miglior modello TTS disponibile
  nudge: false, nudgeMin: 10,   // se nessuno lo usa, ogni tanto richiama l'attenzione (si sente solo, racconta una barzelletta): spento di default
  webSearch: true,   // ricerca web del modello (Claude, Gemini) quando non sa qualcosa o serve un dato aggiornato
  // barge-in: interrompere Kairos parlandogli sopra. Su iPhone è spento di default (il microfono aperto abbassa il volume)
  bargeIn: !/iP(hone|ad|od)/.test(navigator.userAgent), bargeSens: 'media', debug: false,
  micQuiet: 60,   // in conversazione, secondi di silenzio dopo cui dice "non sento, prova a ripetere" (0 = mai)
  tlEvery: 5, tlCam: 'environment', tlMax: 48,   // osservazione a intervalli: minuti tra una foto e l'altra, fotocamera, foto conservate
  camMode: 'auto',  // fotocamera per "cosa vedi?": auto = posteriore, frontale solo quando riguarda l'utente (emozioni, aspetto…)
  auddKey: '', musicSecs: 8,  // riconoscimento della musica con AudD: chiave e secondi di ascolto
  musicApp: 'spotify',  // dove mettere la musica richiesta a voce: spotify, youtube, ytmusic, apple, amazon
  clockMode: 'telefono',  // sveglie e timer: telefono = app Orologio di Android (se c'è), kairos = suonano in Kairos
  gClientId: '',
  spClientId: '',
  ttKey: '', homeAddr: '', workAddr: '',  // chiave TomTom (traffico), indirizzi di casa e lavoro per i percorsi  // Client ID dell'app Spotify (developer.spotify.com): per comandare Spotify a voce   // Client ID OAuth di Google: con questo Kairos aggiunge e legge gli appuntamenti da solo
  proxyUrl: KEY_SERVER, proxyPass: '',   // server delle chiavi e sua password (se impostata)
  ghRepo: '', ghToken: '',   // archivio dei simposi su GitHub: repository (vuoto = quello dell'app) e token personale (facoltativo se ce l'ha il server delle chiavi)
  link: true, linkRoom: ''   // dialogo tra Kairos anche in rete (tramite il server delle chiavi) e codice della stanza (vuoto = stessa rete)
};
const S = Object.assign({}, DEFAULTS, store.get('kairos.settings', {}));
// primo avvio (nessuna impostazione salvata, come in un'app appena installata): valgono i predefiniti del server delle chiavi
let firstRun = store.get('kairos.settings', null) == null;
if (!PRESETS[S.preset]) S.preset = 'openai';
if (!S.prov || typeof S.prov !== 'object') S.prov = {};
if (!S.prov[S.preset]) S.prov[S.preset] = { key: S.key, model: S.model, base: S.base, kind: S.kind };
// migrazione: la vecchia "persona" diventa il carattere personalizzato o le istruzioni aggiuntive
if (!store.get('kairos.settings', {}).personality && S.persona && S.persona !== DEFAULT_PERSONA) S.personality = 'custom';
if (S.persona === DEFAULT_PERSONA) S.persona = '';
// migrazione: il vecchio limite di Cartesia (3000 caratteri al giorno, circa 20-30 risposte) faceva passare presto
// alla voce del dispositivo. Chi non l'aveva cambiato passa al nuovo predefinito
const save = () => store.set('kairos.settings', S);
if (S.caCap == 3000 && !store.get('kairos.caCapMig')) { S.caCap = DEFAULTS.caCap; save(); }
// voce predefinita: quella del dispositivo (gratis). Una volta sola ci torna anche chi aveva una voce cloud
// (spesso impostata in automatico dal server delle chiavi); poi resta quella che sceglie l'utente
// (al primo avvio non si salva nulla: altrimenti i predefiniti del server non verrebbero più applicati)
if (!store.get('kairos.engineReset')) { if (!firstRun && S.engine !== 'browser') { S.engine = 'browser'; save(); } store.set('kairos.engineReset', 1); }
store.set('kairos.caCapMig', 1);
// migrazione: nella v43 il richiamo dell'attenzione era acceso di default e finiva salvato nelle impostazioni: si spegne una volta
if (!store.get('kairos.nudgeMig')) { if (S.nudge) { S.nudge = false; save(); } store.set('kairos.nudgeMig', 1); }
// v52: le mani ora escono solo per dare enfasi: chi aveva il vecchio predefinito passa a "misurate"
if (!store.get('kairos.gestMig')) { if (S.gestures === 'italiana') { S.gestures = 'misurate'; save(); } store.set('kairos.gestMig', 1); }

/* ---------- server delle chiavi ----------
   Ogni chiamata dell'app passa da qui. Se per quel servizio l'utente non ha una sua chiave ma il server ce l'ha,
   la richiesta va al Worker, che aggiunge la chiave e la inoltra: la chiave non arriva mai nel browser. */
const netFetch = window.fetch.bind(window);
const PROXY_SVC = { 'https://api.openai.com': 'openai', 'https://api.anthropic.com': 'anthropic', 'https://generativelanguage.googleapis.com': 'gemini',
  'https://openrouter.ai': 'openrouter', 'https://api.groq.com': 'groq', 'https://api.mistral.ai': 'mistral',
  'https://api.cartesia.ai': 'cartesia', 'https://api.elevenlabs.io': 'elevenlabs', 'https://api.audd.io': 'audd', 'https://api.tomtom.com': 'tomtom' };
const AUTH_HEADERS = ['authorization', 'x-api-key', 'xi-api-key', 'x-goog-api-key'];
const proxy = { base: '', services: new Set(), err: '', link: false, github: '' };
const proxyBase = () => String(S.proxyUrl || '').trim().replace(/\/+$/, '');
const svcOf = (u) => { try { return PROXY_SVC[new URL(u).origin] || ''; } catch { return ''; } };
// chiave Gemini per la voce: quella scritta per la voce, se no quella del "cervello" Gemini (anche se ora ne usi un altro)
const gemKey = () => String(S.gmKey || (S.preset === 'gemini' ? S.key : '') || S.prov?.gemini?.key || '').trim();
function ownKey(svc) {
  if (svc === 'gemini') return String(S.preset === 'gemini' ? S.key || '' : gemKey()).trim();
  if (svc === 'cartesia' || svc === 'elevenlabs' || svc === 'audd' || svc === 'tomtom') return String(svc === 'cartesia' ? S.caKey : svc === 'elevenlabs' ? S.elKey : svc === 'audd' ? S.auddKey : S.ttKey || '').trim();
  // fornitore del modello: la chiave di quello attivo o, se è un altro (es. un esperto del simposio su OpenAI), la sua chiave salvata
  const cur = svcOf(S.base || PRESETS[S.preset]?.base || '');
  if (!svc || svc === cur || typeof S.prov !== 'object') return String(S.key || '').trim();
  const p = Object.keys(PRESETS).find(k => svcOf(PRESETS[k].base) === svc);
  return String(p && S.prov[p]?.key || '').trim();
}
const proxyHas = (svc) => !!svc && proxy.base === proxyBase() && proxy.services.has(svc);
/* chiavi scritte nelle impostazioni che il fornitore ha rifiutato (non valide, revocate, senza credito): finché resta aperta
   l'app si usa la chiave del server delle chiavi, se c'è (prima una chiave sbagliata bloccava Claude anche con il server pronto) */
const keyBad = new Map();   // servizio → motivo
const hasKey = (svc) => !!ownKey(svc) || proxyHas(svc);
function apiFetch(u, o = {}) {
  const url = String(u), svc = svcOf(url);
  if (!svc || (ownKey(svc) && !keyBad.has(svc)) || !proxyHas(svc)) return netFetch(u, o);
  const x = new URL(url), headers = {};
  for (const [k, v] of Object.entries(o.headers || {})) if (!AUTH_HEADERS.includes(k.toLowerCase())) headers[k] = v;
  if (S.proxyPass) headers['x-kairos-pass'] = S.proxyPass;
  return netFetch(`${proxy.base}/${svc}${x.pathname}${x.search}`, { ...o, headers });
}
// chiede al server quali chiavi ha e le impostazioni predefinite (voce, motore…) per chi apre l'app la prima volta
async function loadProxy() {
  const base = proxyBase();
  proxy.base = ''; proxy.services = new Set(); proxy.err = ''; proxy.link = false; proxy.github = ''; proxy.symModels = {};
  if (!base) return;
  try {
    const r = await netFetch(base + '/config', { headers: S.proxyPass ? { 'x-kairos-pass': S.proxyPass } : {}, signal: AbortSignal.timeout?.(6000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'errore ' + r.status);
    proxy.base = base; proxy.services = new Set(d.services || []); proxy.link = !!d.link; proxy.github = String(d.github || '');
    // il modello del simposio per fornitore (DEFAULT_SYMPOSIUM_MODEL_…): di solito più capace di quello della chat
    proxy.symModels = d.defaults?.symModels && typeof d.defaults.symModels === 'object' ? d.defaults.symModels : {};
    // impostazioni predefinite del server: valgono solo per quello che l'utente non ha mai scelto
    // (non il motore della voce: si parte sempre con la voce del dispositivo, gratis)
    const mine = store.get('kairos.settings', {}), def = d.defaults || {};
    const fresh = (k) => k in DEFAULTS && (firstRun || !(k in mine)) && def[k] !== '' && def[k] != null;
    let changed = false;
    if (fresh('preset') && PRESETS[def.preset] && def.preset !== S.preset) { switchPreset(def.preset); changed = true; }
    if (fresh('model')) { S.model = def.model; syncActive(); changed = true; }
    for (const k of Object.keys(def)) if (k !== 'preset' && k !== 'model' && k !== 'engine' && !/key|pass/i.test(k) && fresh(k)) { S[k] = def[k]; changed = true; }
    // il "cervello" scelto non ha nessuna chiave (né tua né del server) ma il server ne ha una per il suo predefinito:
    // si usa quella (ripara anche le installazioni rimaste senza chiave)
    const svcP = (p) => svcOf(PRESETS[p]?.base || '');
    if (PRESETS[def.preset] && def.preset !== S.preset && PRESETS[S.preset]?.key && !String(S.key || '').trim()
      && !proxy.services.has(svcOf(S.base || PRESETS[S.preset].base)) && proxy.services.has(svcP(def.preset))) {
      dbg('server', `nessuna chiave per ${S.preset}: uso ${def.preset} con la chiave del server`);
      switchPreset(def.preset);
      if (def.model) { S.model = def.model; syncActive(); }
      changed = true;
    }
    // modello predefinito di ogni fornitore (DEFAULT_MODEL_OPENAI…): vale finché non ne scegli uno tu
    if (def.models && typeof def.models === 'object') {
      if (!S.modelPick || typeof S.modelPick !== 'object') S.modelPick = {};
      if (!S.modelSrv || typeof S.modelSrv !== 'object') S.modelSrv = {};
      for (const [p, m] of Object.entries(def.models)) {
        if (!PRESETS[p] || !m || S.modelPick[p]) continue;
        const cur = p === S.preset ? S.model : S.prov[p]?.model;
        if (cur && cur !== PRESETS[p].model && cur !== S.modelSrv[p]) continue;   // scelto prima di questa versione
        if (cur !== m) { if (p === S.preset) { S.model = m; syncActive(); } else provCfg(p).model = m; changed = true; }
        if (S.modelSrv[p] !== m) { S.modelSrv[p] = m; changed = true; }
      }
    }
    firstRun = false;
    if (changed) save();
    dbg('server', 'chiavi disponibili sul server', [...proxy.services]);
  } catch (err) { proxy.err = err.message || String(err); usageErr('server delle chiavi', proxy.err); warn('server', 'server delle chiavi non raggiungibile', proxy.err); }
}
// voci cloud: ognuna genera l'audio in streaming con il suo "job" (vedi elevenJob / cartesiaJob)
const CA_BASE = 'https://api.cartesia.ai', CA_VER = '2025-04-16';
const CLOUD = {
  eleven:   { id: 'eleven',   name: 'ElevenLabs', ok: () => hasKey('elevenlabs') && S.elVoice && quotaOk('eleven'), cap: () => +S.elCap || 0, job: (...a) => elevenJob(...a) },
  cartesia: { id: 'cartesia', name: 'Cartesia',   ok: () => hasKey('cartesia') && S.caVoice && quotaOk('cartesia'), cap: () => +S.caCap || 0, job: (...a) => cartesiaJob(...a) },
  // merge: le frasi di una risposta vanno in poche richieste (il piano gratuito ne concede poche al minuto)
  gemini:   { id: 'gemini',   name: 'Gemini',     ok: () => (!!gemKey() || proxyHas('gemini')) && !!S.gmVoice && Date.now() > gm.coolUntil && quotaOk('gemini'), cap: () => +S.gmCap || 0, job: (...a) => geminiJob(...a), merge: true }
};
const CLOUD_SVC = { eleven: 'elevenlabs', cartesia: 'cartesia', gemini: 'gemini' };
/* quota della voce cloud esaurita (crediti finiti, limite del piano o del server delle chiavi): per un po' la voce
   cloud non si prova nemmeno e Kairos parla subito con la voce del dispositivo (gratis), senza perdere tempo
   con una richiesta che fallisce a ogni frase. Passato il tempo ritorna da sola alla voce scelta.
   Il blocco resta anche se riapri l'app. */
const voiceQuota = store.get('kairos.voiceQuota', {});
const quotaOk = (eng) => !(Date.now() < (voiceQuota[eng] || 0));
const quotaUntil = (eng) => new Date(voiceQuota[eng] || 0).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
function quotaBlock(eng, ms, why) {
  voiceQuota[eng] = Date.now() + ms; store.set('kairos.voiceQuota', voiceQuota);
  warn('tts', `${CLOUD[eng]?.name || eng}: quota esaurita, voce del dispositivo fino alle ${quotaUntil(eng)}`, why);
}
// riconosce dall'errore una quota esaurita; ritorna true se ha bloccato la voce cloud
function quotaCheck(eng, status, msg) {
  const m = String(msg || '');
  const credits = status === 402 || /quota|credit|crediti|insufficient|exceeded your|payment|billing|limite giornaliero|limit reached|out of characters|subscription/i.test(m);
  if (credits) { quotaBlock(eng, 3600000, m); return true; }   // crediti o limite: si riprova tra un'ora
  if (status === 429) { quotaBlock(eng, 60000, m); return true; }   // troppe richieste: basta un minuto
  return false;
}
// per provare subito la voce cloud (es. dopo aver ricaricato i crediti)
function quotaReset(eng) { delete voiceQuota[eng]; store.set('kairos.voiceQuota', voiceQuota); }
const cloudEngine = () => S.tts && CLOUD[S.engine]?.ok() ? CLOUD[S.engine] : null;
// perché la voce cloud scelta non è utilizzabile in questo momento
function cloudWhy() {
  const svc = CLOUD_SVC[S.engine] || 'elevenlabs', name = CLOUD[S.engine].name;
  if (!quotaOk(S.engine)) return `${name}: quota esaurita, uso la voce gratis fino alle ${quotaUntil(S.engine)}`;
  if (S.engine === 'gemini' && Date.now() <= gm.coolUntil) return `${name}: quota gratuita esaurita per ora, riprovo tra ${Math.ceil((gm.coolUntil - Date.now()) / 1000)} s`;
  if (S.engine === 'gemini' && !gemKey() && !proxyHas('gemini')) return proxyBase() && proxy.err ? `${name}: server delle chiavi non raggiungibile (${proxy.err})` : `${name}: nessuna chiave Gemini (gratuita su aistudio.google.com)`;
  if (S.engine === 'gemini') return S.gmVoice ? `${name} non disponibile` : `${name}: nessuna voce scelta`;
  if (!hasKey(svc)) return ownKey(svc) ? `${name}: chiave mancante` : proxyBase() && proxy.err ? `${name}: server delle chiavi non raggiungibile (${proxy.err})` : proxyBase() && proxy.base ? `${name}: il server delle chiavi non ha la chiave` : `${name}: nessuna chiave inserita`;
  if (!(S.engine === 'cartesia' ? S.caVoice : S.elVoice)) return `${name}: nessuna voce scelta`;
  return `${name} non disponibile`;
}
function provCfg(p) {
  const d = PRESETS[p];
  if (!S.prov[p]) S.prov[p] = { key: '', model: d.model, base: d.base, kind: d.kind };
  return S.prov[p];
}
function syncActive() { Object.assign(provCfg(S.preset), { key: S.key, model: S.model, base: S.base, kind: S.kind }); }
function switchPreset(p) {
  syncActive();
  S.preset = p;
  const c = provCfg(p);
  S.key = c.key || ''; S.model = c.model || ''; S.base = c.base || PRESETS[p].base; S.kind = c.kind || PRESETS[p].kind;
  save();
}

/* ---------- registro diagnostico ----------
   Ogni passaggio della pipeline (microfono → trascrizione → LLM → parsing → voce) lascia una riga qui.
   Con "Registro diagnostico" attivo le righe finiscono anche nella console; il pulsante "Copia registro" le copia. */
const LOG = [];
function dbg(stage, msg, extra) {
  let line = `${new Date().toISOString().slice(11, 23)} [${stage}] ${msg}`;
  if (extra !== undefined) { try { line += ' ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)); } catch {} }
  LOG.push(line); if (LOG.length > 400) LOG.shift();
  if (S.debug) console.log('[Kairos] ' + line);
}
const warn = (stage, msg, extra) => { dbg(stage, '⚠ ' + msg, extra); if (!S.debug) console.warn('[Kairos] [' + stage + '] ' + msg, extra ?? ''); };
window.kairosLog = () => LOG.join('\n');

/* ---------- consumi dei servizi ----------
   Conta token del modello, caratteri delle voci cloud, richieste ad AudD e ricerche web (oggi e in totale) e
   registra ogni volta che Kairos passa alla voce del dispositivo, con il motivo: così si capisce perché
   a volte non usa Cartesia/ElevenLabs. Si vede in Impostazioni → Consumi e voce. */
const USAGE_KEY = 'kairos.usage2';
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const usage = (() => { const u = store.get(USAGE_KEY, {}); return { day: u.day || dayKey(), today: u.today || {}, tot: u.tot || {}, last: u.last || {}, rl: u.rl || {}, since: u.since || new Date().toISOString().slice(0, 10) }; })();
let usageSaveT = 0;
function usageSave() { clearTimeout(usageSaveT); usageSaveT = setTimeout(() => { store.set(USAGE_KEY, usage); if ($('settings')?.classList.contains('open')) renderUsage(); }, 300); }
function bump(svc, field, n = 1) {
  if (!n) return;
  if (usage.day !== dayKey()) { usage.day = dayKey(); usage.today = {}; }
  for (const o of [usage.today, usage.tot]) { const s = o[svc] || (o[svc] = {}); s[field] = (s[field] || 0) + n; }
  usageSave();
}
// ultimo errore di un servizio (con l'ora): spiega cali di qualità, voce di ripiego, crediti finiti…
function usageErr(svc, msg) { bump(svc, 'errori'); usage.last[svc] = { t: Date.now(), msg: String(msg || '').slice(0, 200) }; usageSave(); }
// Kairos ha usato la voce del dispositivo invece di quella cloud: perché?
function voiceFallback(why) {
  bump('ripiego', why); usage.last.ripiego = { t: Date.now(), msg: why }; usageSave(); dbg('tts', 'voce del dispositivo, motivo: ' + why);
  // l'avviso compare UNA volta al giorno per ogni motivo (anche riaprendo l'app), non a ogni passaggio alla voce gratis;
  // il motivo resta comunque nel registro diagnostico e in Impostazioni → Consumi
  const k = why.replace(/\(.*?\)/g, '').replace(/fino alle.*$/, '').replace(/\d+/g, '#').trim();
  const seen = store.get('kairos.fallbackSeen', {});
  if (seen.day !== dayKey()) { seen.day = dayKey(); seen.k = []; }
  if (seen.k.includes(k)) return;
  seen.k.push(k); store.set('kairos.fallbackSeen', seen);
  setTimeout(() => toast('Uso la voce gratis del dispositivo: ' + why.slice(0, 120)), 2800);
}
// intestazioni dei limiti (token/richieste rimasti nel minuto) quando il fornitore le rende leggibili
function readLimits(svc, res) {
  const h = {};
  try { res.headers.forEach((v, k) => { if (/ratelimit|x-ratelimit/i.test(k)) h[k.replace(/^(anthropic-ratelimit-|x-ratelimit-)/, '')] = v; }); } catch {}
  if (Object.keys(h).length) { usage.rl[svc] = { t: Date.now(), ...h }; usageSave(); }
}

let chatHistory = S.memory ? store.get('kairos.history', []) : [];
const saveHistory = () => { if (S.memory) store.set('kairos.history', chatHistory.slice(-40)); };
