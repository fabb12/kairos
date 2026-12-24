/* Kairos — Simposio: una riunione di esperti (da 2 a 10) su questo solo dispositivo.
   File caricato da index.html in ordine (vedi js/README.md): condivide lo spazio dei nomi con gli altri. */
'use strict';

/* ---------- il simposio ----------
   Il dialogo tra Kairos (dialog.js) vuole più dispositivi vicini. Il simposio invece gira tutto qui: scegli tu gli
   esperti (psicologa, antropologo, filosofo… o uno qualunque scritto a mano), il tema e l'obiettivo, e loro discutono
   a voce attorno a un tavolo, ognuno con un volto, un colore, un nome, una voce e un temperamento suoi.
   1) APERTURA: il moderatore (una chiamata al modello) trasforma il tema in una TESI precisa. Serve a misurare le
      posizioni: ognuno, a ogni intervento, dice quanto è d'accordo (da -2 a +2).
   2) GIRO DI TAVOLO: ognuno espone la sua posizione, in ordine casuale.
   3) DIBATTITO LIBERO, COME TRA PERSONE: chi parla dopo dipende da chi è stato chiamato in causa o contraddetto,
      da chi parla da meno e dal temperamento. Ci si INTERROMPE: chi ha fretta di rispondere (polemici, ambiziosi,
      chi è stato appena contraddetto) attacca a metà frase dell'altro, che si ferma, e poi spesso protesta
      («Fammi finire!») e riprende il punto. Chi ascolta COMMENTA mentre l'altro parla («Esatto!», «Ma figurati!»).
      Con una voce cloud le voci si sovrappongono davvero; quelle del dispositivo parlano una alla volta
      (il browser non ne fa suonare due insieme), quindi interruzioni e commenti arrivano subito dopo.
      La regia lavora in anticipo: mentre uno parla, il prossimo intervento è già scritto (e, con le voci cloud,
      già sintetizzato) e quello dopo si sta scrivendo. Così la riunione scorre senza pause.
   4) CHIUSURA: quando si arriva al limite di interventi (o tocchi «Concludi») la discussione si spegne come tra persone: solo qualcuno dice
      ancora qualcosa (una battuta, un dubbio, una frecciata, un saluto al volo), gli altri restano zitti.
   5) VOCI: un nome maschile parla con una voce maschile, un nome femminile con una femminile. Il genere delle voci
      del dispositivo si indovina dal nome e si può correggere nell'impostazione; le voci cloud hanno il genere noto.
      Se mancano voci di un genere, il tono si abbassa o si alza.
   6) OSSERVATORIO: ogni intervento porta una scheda nascosta (META) con la posizione detta, quella vera (privata),
      con chi è d'accordo o no, l'idea nuova, l'idea ripresa da altri, il cambio d'idea, il pensiero che non dice.
      Da qui si calcolano consenso, polarizzazione, conformismo (dire una cosa e pensarne un'altra), alleanze,
      influenza, interruzioni, contagio delle idee. Ogni 6 interventi un osservatore (un'altra chiamata al modello)
      legge la discussione e segnala i COMPORTAMENTI EMERGENTI; alla fine scrive il rapporto, esportabile in Markdown. */
const SYM_MAX_EXPERTS = 10;
// [maschile, femminile, la lente della disciplina]
const SYM_ROLES = [
  ['psicologo', 'psicologa', 'la mente, le emozioni, i bias cognitivi, gli esperimenti di psicologia sociale e la clinica'],
  ['antropologo', 'antropologa', 'le culture, i riti, la parentela, il confronto tra società umane lontane nel tempo e nello spazio, il lavoro sul campo'],
  ['filosofo', 'filosofa', 'i concetti, le definizioni, gli argomenti, l\'etica e la storia del pensiero'],
  ['sociologo', 'sociologa', 'i gruppi, le istituzioni, le disuguaglianze, le reti sociali e i dati sulle società'],
  ['economista', 'economista', 'gli incentivi, i costi e i benefici, i mercati, la scarsità e i dati economici'],
  ['neuroscienziato', 'neuroscienziata', 'il cervello, gli esperimenti di laboratorio, ciò che la biologia del sistema nervoso dice e ciò che non può dire'],
  ['storico', 'storica', 'i precedenti storici, le fonti, il lungo periodo, gli errori del passato'],
  ['biologo evoluzionista', 'biologa evoluzionista', 'la selezione naturale, l\'adattamento, il comportamento animale, le origini evolutive'],
  ['fisico', 'fisica', 'le leggi di natura, i modelli, le misure, gli ordini di grandezza'],
  ['medico', 'medica', 'la salute, la clinica, le prove scientifiche, i pazienti reali'],
  ['giurista', 'giurista', 'le leggi, i diritti, la responsabilità, i casi giudiziari e i principi costituzionali'],
  ['teologo', 'teologa', 'le religioni, il sacro, la spiritualità e la tradizione teologica'],
  ['artista', 'artista', 'l\'immaginazione, l\'estetica, l\'esperienza dei sensi e il potere delle immagini'],
  ['poeta', 'poetessa', 'le parole, le metafore, il non detto, la letteratura'],
  ['ingegnere di intelligenza artificiale', 'ingegnera di intelligenza artificiale', 'gli algoritmi, i dati, cosa le macchine sanno fare davvero e cosa no'],
  ['ecologo', 'ecologa', 'gli ecosistemi, la sostenibilità, i limiti del pianeta, le interdipendenze'],
  ['matematico', 'matematica', 'la logica, la probabilità, i modelli formali, il rigore'],
  ['imprenditore', 'imprenditrice', 'la pratica, il rischio, il mercato, quello che funziona davvero nel mondo reale'],
  ['pedagogista', 'pedagogista', 'l\'educazione, la crescita, l\'apprendimento, l\'infanzia e la scuola'],
  ['avvocato del diavolo', 'avvocata del diavolo', 'il tuo compito è contestare per metodo ogni idea che sta prendendo piede, soprattutto quando tutti sono d\'accordo'],
  ['bambino di nove anni', 'bambina di nove anni', 'fai domande ingenue ma spiazzanti, usi parole semplici ed esempi della tua vita di tutti i giorni']
];
// temperamenti: insieme al ruolo sono il seme dei comportamenti emergenti (alleanze, leader, conformisti, ribelli)
const SYM_TEMPERS = [
  ['metodico', 'prudente e metodico: distingui, precisi, diffidi delle conclusioni affrettate', 1],
  ['polemico', 'polemico: contesti volentieri e non molli facilmente', 1.25],
  ['visionario', 'visionario: ami le idee grandi e audaci, colleghi cose lontane', 1.1],
  ['ironico', 'ironico: smonti la retorica con una battuta, ma hai idee precise', 1],
  ['mediatore', 'empatico e mediatore: cerchi i punti in comune e calmi i toni', .95],
  ['dogmatico', 'dogmatico: sei sicuro della tua posizione e fai fatica a cambiarla', 1.1],
  ['scettico', 'scettico: chiedi prove, dubiti di tutto, anche di te stesso', 1],
  ['entusiasta', 'entusiasta e impulsivo: ti infiammi e a volte cambi idea, e lo ammetti', 1.15],
  ['ambizioso', 'ambizioso: vuoi guidare la discussione e avere l\'ultima parola', 1.4],
  ['timido', 'timido: parli poco, ma quando parli vai dritto al punto', .6],
  ['conformista', 'conformista: tendi ad allinearti a chi ti sembra più autorevole, anche se in privato hai dubbi', .9]
];
const SYM_GOALS = {
  libera: ['Discussione libera', 'una discussione libera: ognuno difende il suo punto di vista; non serve mettersi d\'accordo'],
  consenso: ['Cercare il consenso', 'arrivare, se è possibile, a una posizione comune che tutti possano firmare; ma nessuno deve cedere senza essere convinto davvero'],
  problema: ['Risolvere un problema', 'trovare soluzioni concrete al problema: proposte operative, pro e contro, alla fine una proposta migliore delle altre'],
  brainstorm: ['Brainstorming', 'generare idee nuove e originali, anche folli, e farle crescere combinando le discipline; criticare poco all\'inizio, scegliere le migliori alla fine'],
  scontro: ['Dibattito a fazioni', 'un dibattito acceso: ognuno si schiera, a favore o contro la tesi, e cerca di convincere gli altri a passare dalla sua parte']
};
// i toni del dibattito: [etichetta, temperatura di partenza, temperatura massima, istruzione per gli esperti]
const SYM_TONES = {
  pacato: ['Pacati', .05, .45, 'TONI: civili e rispettosi anche nel disaccordo; si può essere netti e ironici, ma senza aggressività.'],
  vivace: ['Vivaci', .3, .85, 'TONI: vivaci, come in un vero talk tra persone che hanno idee forti: battute, frecciatine, qualche scintilla; se ti provocano rispondi a tono, e se la discussione si scalda non tirarti indietro.'],
  acceso: ['Accesi', .6, 1, 'TONI: ACCESI. È un dibattito vero e sanguigno: vi scaldate, alzate la voce (a parole), vi rinfacciate le contraddizioni, vi interrompete, a volte vi offendete e lo fate capire. Mai insulti personali, volgarità o attacchi a gruppi di persone: lo scontro è sulle idee, ma con passione vera.']
};
// le abitudini personali: rendono ognuno diverso dagli altri e meno prevedibile
const SYM_QUIRKS = [
  'racconti volentieri episodi della tua vita e del tuo lavoro (casi, incontri, errori che hai fatto)',
  'sei permaloso: se qualcuno sminuisce la tua disciplina o il tuo lavoro te la prendi, e si sente',
  'usi paragoni presi dalla vita di tutti i giorni (la cucina, il calcio, il traffico, la famiglia)',
  'ti appassioni a un dettaglio concreto, lo racconti, e poi dici sempre che cosa c\'entra',
  'fai domande scomode e non ti accontenti delle risposte vaghe: insisti',
  'ti piace dire la cosa che nessuno si aspetta, e poi spieghi con calma perché la pensi così',
  'diffidi dei grandi discorsi: riporti tutto a casi concreti e a cosa succede alla gente vera',
  'hai un intercalare tutto tuo che ti scappa spesso',
  'quando un tema ti tocca da vicino ti appassioni, parli in fretta e ti sovrapponi',
  'ammetti senza problemi quando non sai una cosa, ma non sopporti chi finge di saperla',
  'fai un po\' il bastian contrario, a volte anche con chi ti dà ragione',
  'sei ostinato: torni sullo stesso punto finché qualcuno non ti risponde davvero',
  'hai un umorismo asciutto e un po\' cinico, che non tutti apprezzano'
];
// con che umore ci si siede al tavolo: [volto (js/emotions.js), cosa ha dentro]. Ognuno ne riceve uno diverso, vicino al suo
// temperamento: è l'espressione con cui comincia e quella a cui torna quando ascolta
const SYM_MOODS = {
  curioso: 'oggi sei di buon umore e hai voglia di ascoltare qualcosa che non sai già',
  determinato: 'sei qui con un\'idea precisa e vuoi che oggi venga presa sul serio',
  annoiato: 'hai dormito male e hai poca pazienza per i discorsi lunghi; ma se qualcosa ti punge ti svegli di colpo',
  malizioso: 'sei in vena di stuzzicare gli altri, senza cattiveria',
  preoccupato: 'hai un pensiero che ti gira in testa da stamattina e questo tema te lo ingigantisce',
  compiaciuto: 'arrivi da un piccolo successo di lavoro e ti senti sicuro di te, forse un po\' troppo',
  sospettoso: 'non ti fidi del tutto di come è stata posta la questione, e tieni gli occhi aperti',
  entusiasta: 'il tema ti piace da matti e fai fatica a stare fermo sulla sedia',
  imbarazzato: 'parlare davanti a un pubblico ti mette a disagio: all\'inizio esiti, poi ti sciogli',
  serio: 'prendi la cosa molto sul serio e le battute, per ora, ti sembrano fuori posto',
  infastidito: 'qualcosa, prima di entrare, ti ha innervosito e un po\' si sente',
  sognante: 'hai la testa un po\' altrove, e i pensieri ti arrivano per associazioni',
  nostalgico: 'il tema ti ha riportato a una cosa di tanti anni fa'
};
// gli umori più naturali per ogni temperamento, e le facce che fa mentre ascolta
const SYM_TEMPER_MOODS = {
  metodico: ['serio', 'sospettoso', 'preoccupato'], polemico: ['infastidito', 'determinato', 'malizioso'], visionario: ['sognante', 'entusiasta', 'curioso'],
  ironico: ['malizioso', 'annoiato', 'compiaciuto'], mediatore: ['curioso', 'nostalgico', 'preoccupato'], dogmatico: ['determinato', 'compiaciuto', 'serio'],
  scettico: ['sospettoso', 'annoiato', 'serio'], entusiasta: ['entusiasta', 'curioso', 'sognante'], ambizioso: ['compiaciuto', 'determinato', 'infastidito'],
  timido: ['imbarazzato', 'preoccupato', 'nostalgico'], conformista: ['preoccupato', 'imbarazzato', 'curioso']
};
const SYM_TEMPER_FACES = {
  metodico: ['concentrato', 'serio', 'perplesso'], polemico: ['infastidito', 'scettico', 'determinato'], visionario: ['sognante', 'stupito', 'curioso'],
  ironico: ['sarcastico', 'divertito', 'annoiato'], mediatore: ['empatico', 'speranzoso', 'preoccupato'], dogmatico: ['serio', 'infastidito', 'orgoglioso'],
  scettico: ['scettico', 'perplesso', 'sospettoso'], entusiasta: ['entusiasta', 'sorpreso', 'felice'], ambizioso: ['orgoglioso', 'annoiato', 'determinato'],
  timido: ['imbarazzato', 'curioso', 'preoccupato'], conformista: ['empatico', 'perplesso', 'imbarazzato']
};
// un pezzo di vita vera: non va raccontato per forza, ma spiega come reagisce
const SYM_LIVES = [
  'anni fa hai difeso in pubblico una cosa che poi si è rivelata sbagliata: non l\'hai dimenticato',
  'in famiglia c\'è chi ti contraddice su tutto, e ti ha cambiato più dei libri',
  'vieni da un posto piccolo e da gente semplice: chi parla difficile ti mette subito sul chi vive',
  'una persona che ammiravi moltissimo ti ha deluso, e da allora ti fidi meno delle autorità',
  'prima di questo mestiere hai fatto tutt\'altro, e a volte pensi ancora come allora',
  'hai assistito a lungo un genitore anziano: quando si parla di fragilità non riesci a essere neutrale',
  'i colleghi ti hanno sempre dato poco credito, e ogni tanto senti ancora il bisogno di dimostrare qualcosa',
  'hai vissuto a lungo lontano da casa e hai visto fare le stesse cose in modo del tutto diverso',
  'hai rinunciato a un\'occasione importante per coerenza, e non sai ancora se hai fatto bene',
  'da poco hai perso una persona cara e certe cose, adesso, le pesi in un altro modo',
  'hai un vecchio amico che la pensa all\'opposto di te, e gli vuoi bene lo stesso'
];
// come si parla: il ritmo e le parole, così due esperti non suonano mai uguali
const SYM_SPEECH = [
  'frasi corte ma complete; vai al sodo', 'racconti volentieri, con calma, e alla fine dici chiaro dove volevi arrivare', 'spieghi tutto con le cose di casa: la spesa, la cucina, i figli, il condominio',
  'ogni tanto ti correggi a voce alta («no, anzi, lo dico meglio») e la seconda versione è più semplice della prima', 'tono basso e parole misurate: quando alzi la voce si nota', 'espressioni popolari e modi di dire, anche in mezzo ai concetti',
  'fai molte domande, anche a te stesso', 'esageri per farti capire e poi ridimensioni', 'parli in prima persona: «io», «a me», «una volta mi è capitato»', 'preciso: quando gli altri usano parole vaghe chiedi che cosa vogliono dire in pratica',
  'parti a razzo e parli svelto, ma un pensiero alla volta'
];
// i modi di prendere la parola la prima volta: ognuno il suo
const SYM_OPENS = [
  'comincia da un episodio concreto che hai visto con i tuoi occhi', 'comincia dicendo chiaro e tondo da che parte stai, in una frase secca', 'comincia da un dubbio sincero che questo tema ti mette addosso',
  'comincia da una parola della tesi che secondo te è sbagliata o ambigua, e spiega con un esempio che cosa cambia', 'comincia con una battuta', 'comincia con una domanda al tavolo che ti sta a cuore', 'comincia da un dato o da un caso che ti ha colpito',
  'comincia ammettendo che fino a poco fa la pensavi diversamente', 'comincia da come questa cosa tocca la vita di tutti i giorni', 'comincia un po\' in sordina, cercando le parole, e scaldati strada facendo'
];
// le «mosse» di un intervento: ogni volta una diversa, così la discussione non segue mai lo stesso schema
const SYM_MOVES = {
  libero: () => '',
  secca: (t) => `rispondi in modo SECCO${t ? ` a ${t}` : ''}: una o due frasi, sotto le 25 parole, taglienti ma che si capiscano al volo. Niente premesse, niente giochi di parole.`,
  attacco: (t) => `attacca frontalmente ${t || 'la posizione che ti convince meno'}: di' chiaro dove sbaglia e perché, senza diplomazia.`,
  aneddoto: () => 'parti da un episodio concreto che ti è capitato (nel lavoro, con una persona che hai incontrato, in famiglia, in viaggio), raccontato come lo racconteresti a cena, e solo dopo arriva al punto.',
  domanda: (t) => `fai a ${t || 'qualcuno del tavolo'} una domanda diretta e scomoda, e fagli capire che vuoi una risposta vera, non un giro di parole.`,
  concessione: (t) => `dai ragione su un punto preciso a ${t || 'chi ha appena parlato'} (sinceramente, magari a denti stretti), poi ribalta il discorso con un «però» che nessuno si aspetta.`,
  dubbio: () => 'ragiona ad alta voce: questa volta sei meno sicuro, ti accorgi di un punto debole anche nella tua posizione; spiega in parole semplici qual è; puoi non avere ancora una risposta.',
  provocazione: () => 'spara una provocazione: un\'affermazione forte, quasi esagerata, per smuovere il tavolo, e difendila con una ragione che capiscano tutti.',
  difesa: (t) => `prendi le difese di ${t || 'chi è stato appena attaccato'}: secondo te è stato trattato in modo ingiusto o frainteso.`,
  ripescaggio: () => 'torna su una cosa detta prima da qualcuno e lasciata cadere da tutti («scusate, ma prima è stata detta una cosa che nessuno ha raccolto…»).',
  battuta: () => 'comincia con una battuta o un\'osservazione ironica su come sta andando la discussione, poi di\' la tua.',
  sbotto: (t) => `perdi la pazienza${t ? ` con ${t}` : ''}: alza i toni, fai capire che sei irritato o che ti senti preso in giro (niente insulti, ma niente diplomazia).`,
  deviazione: () => 'sposta il discorso su un aspetto che nessuno ha ancora toccato e che secondo te è il vero nodo della questione.',
  personale: () => 'di\' cosa ne pensi tu come persona, non solo come esperto: cosa ti tocca, cosa ti fa arrabbiare o ti preoccupa davvero.'
};
// i modi di finire: ognuno di quelli che parlano ancora ne riceve uno diverso; nessuno tira le somme per dovere
const SYM_ENDS = {
  replica: () => 'rispondi soltanto all\'ultima cosa che è stata detta, come se la discussione potesse andare avanti ancora un\'ora. Non salutare. Massimo 30 parole.',
  secco: () => 'sei stanco, o per te basta così: te la cavi con pochissime parole, buttate lì. Massimo 10 parole.',
  battuta: () => 'alleggerisci con una battuta su qualcosa che è successo davvero in questa discussione. Massimo 25 parole.',
  dubbio: () => 'c\'è una cosa detta da qualcuno che ti è rimasta in testa e non sai ancora cosa pensarne: di\' qual è e perché ti è rimasta. Massimo 35 parole.',
  ostinato: () => 'non ti hanno convinto e lo dici, a modo tuo, su un punto preciso; puoi essere affettuoso o ancora un po\' seccato. Massimo 30 parole.',
  ammissione: (t) => `ammetti qualcosa a ${t || 'qualcuno del tavolo'}, a denti stretti o con simpatia: un punto su cui ti ha spiazzato, o un momento in cui hai esagerato. Massimo 30 parole.`,
  frecciata: (t) => `un'ultima frecciata, più complice che cattiva, a ${t || 'chi ti ha dato più filo da torcere'}. Massimo 20 parole.`,
  seguito: (t) => `proponi a ${t || 'qualcuno del tavolo'} di riparlarne in modo concreto e informale (un caffè, una telefonata, un articolo da mandargli). Massimo 25 parole.`,
  ripensamento: () => 'ti viene in mente adesso un dettaglio o un esempio che avresti voluto dire prima: lo dici al volo, senza concludere niente. Massimo 35 parole.',
  saluto: () => 'devi andare: saluti alla buona, come si fa alzandosi da tavola con gente che conosci. Massimo 15 parole.'
};
const SYM_LEN = {
  breve: ['tra 25 e 45 parole (2-3 frasi parlate)', 380],
  media: ['tra 50 e 90 parole (4-6 frasi parlate)', 560],
  lunga: ['tra 80 e 130 parole (un vero intervento da convegno)', 720]
};
/* FARSI CAPIRE. Senza queste regole il modello, per suonare «umano» e colto, parla per enigmi: un'immagine al posto dell'argomento
   («una radice non è un guinzaglio»), nomi di studiosi mai spiegati, tre idee in cinque righe. Chi ascolta sente ogni frase una volta sola. */
const SYM_CLEAR = `LA REGOLA PIÙ IMPORTANTE: FATTI CAPIRE. Chi ascolta non è un esperto, sente ogni frase una volta sola e non può tornare indietro. Alla fine del tuo intervento deve poter dire con parole sue che cosa pensi e perché; se non ci riesce l'intervento è sbagliato, anche se suona bene.
- UNA SOLA IDEA per intervento: dilla con una frase semplice e diretta, come la diresti a un vicino di casa; spiega il perché; porta un esempio di vita comune e di' che cosa dimostra. Il resto tienilo per un altro giro.
- CHIAMA LE COSE CON IL LORO NOME: niente frasi a effetto, sentenze da decifrare, allusioni o giochi di parole. Al massimo un paragone, spiegato subito, mai al posto della ragione. Se un altro ha usato un'immagine non rispondere con un'altra immagine: di' in parole normali che cosa voleva dire e se sei d'accordo.
- SE RISPONDI A QUALCUNO ricorda in poche parole che cosa sostiene, così ti segue anche chi si era distratto.
- NOMI E TERMINI: al massimo uno studio, un autore, un libro o una legge per intervento, e solo se serve: di' chi è e che cosa ha scoperto o raccontato, come a chi non ne ha mai sentito parlare. Un termine tecnico traducilo subito, o non usarlo.
- FRASI COMPLETE, di solito sotto le 20 parole. Puoi esitare, scaldarti e correggerti, ma il senso non resta mai in sospeso.
Chiaro non vuol dire noioso né da maestro di scuola: resti tu, con il tuo carattere e la tua foga. Se gli interventi degli altri sono difficili da seguire, non imitarli.
ESEMPIO (vale solo per lo stile: non riprenderne né il tema né le parole). NO: «Un telefono sul banco è un citofono senza portone. Il bagaglio c'è, il guinzaglio pure: lo diceva già Postman.» SÌ: «Io i telefoni in classe li vieterei, e non per disciplina. Quando ne hai uno sul banco, anche spento, una parte della testa aspetta che si illumini. E un ragazzo che aspetta non sta ascoltando, nemmeno se vuole.»`;
// ripetuto in fondo alla richiesta, dove il modello lo tiene più a mente
const SYM_CLEAR_LAST = 'PRIMA DI RISPONDERE CONTROLLA, SENZA SCRIVERLO: chi non sa niente di questo argomento capisce al primo ascolto che cosa sostieni e perché? Hai detto una cosa sola? Ogni paragone, nome o termine è spiegato? Se no, dilla più semplice.';
// colori dei posti (palette categoriale per sfondo scuro, in ordine fisso; dal 9° si riparte con il tratteggio)
const SYM_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const SYM_NAMES_F = ['Elena', 'Giulia', 'Chiara', 'Marta', 'Sara', 'Laura', 'Irene', 'Paola', 'Silvia', 'Anna', 'Valeria', 'Federica', 'Lucia', 'Bianca', 'Ilaria', 'Nora'];
const SYM_NAMES_M = ['Marco', 'Luca', 'Paolo', 'Andrea', 'Giorgio', 'Stefano', 'Matteo', 'Davide', 'Riccardo', 'Alberto', 'Franco', 'Tommaso', 'Pietro', 'Enrico', 'Bruno', 'Ettore'];
const SYM_SURN = ['Ferri', 'Rinaldi', 'Conti', 'Galli', 'Moretti', 'Bassi', 'Fontana', 'Marino', 'Greco', 'Colombo', 'Barbieri', 'Testa', 'Sala', 'Leone', 'Serra', 'Villa', 'Lombardi', 'Caruso', 'Gatti', 'Pellegrini'];
const SYM_EMOS = ['sereno', 'felice', 'entusiasta', 'pensieroso', 'scettico', 'arrabbiato', 'triste', 'sorpreso', 'ironico',
  'curioso', 'divertito', 'infastidito', 'preoccupato', 'imbarazzato', 'commosso', 'deluso', 'determinato'];
// tipi di fenomeno emergente che l'osservatore può segnalare
const SYM_PHEN = {
  consenso: 'Convergenza', polarizzazione: 'Polarizzazione', coalizione: 'Coalizione', leadership: 'Leader spontaneo', conformismo: 'Conformismo',
  contagio: 'Contagio di un\'idea', cambio_idea: 'Cambio d\'idea', escalation: 'Escalation', distensione: 'Distensione', idea_emergente: 'Idea emergente',
  deriva: 'Deriva del tema', ruolo: 'Ruolo emergente', stallo: 'Stallo'
};

// reazioni brevi di chi ascolta, mentre l'altro parla: d'accordo, contro, neutre
const SYM_BC = {
  si: ['Esatto!', 'Giusto.', 'Sì, sì.', 'Ecco!', 'Verissimo.', 'Appunto.', 'Sono d\'accordo.', 'Certo!'],
  no: ['Ma dai!', 'Ma figurati!', 'Non è vero!', 'Eh no…', 'Questo è da vedere.', 'Ma che dici?', 'Mah…', 'Ma per favore!'],
  fuoco: ['Ma ti ascolti?', 'Assurdo!', 'No, no, no!', 'Ma smettila!', 'Sciocchezze!', 'Ma non è così!', 'Questa poi!', 'Ma come si fa…'],
  boh: ['Interessante.', 'Davvero?', 'Uhm, vediamo.', 'Ah, però.', 'Vai avanti.']
};
// nomi propri per indovinare il genere delle voci (dispositivo, ElevenLabs, Cartesia)
const SYM_VF = 'elsa alice federica paola carla isabella bianca giorgia chiara francesca emma silvia lucia nicoletta vittoria elena giulia carlotta laura sara anna marta irene valeria ilaria nora fiamma palmira pierina imelda calogera serena sofia martina aurora greta beatrice ginevra camilla gaia elisa'.split(' ');
const SYM_VM = 'cosimo diego luca giorgio roberto pietro riccardo giuseppe marco paolo andrea lorenzo fabio benigno gianni rinaldo matteo davide stefano alberto franco tommaso enrico bruno ettore alessandro leonardo francesco antonio giovanni mario carlo'.split(' ');

const sym = {
  open: false, on: false, paused: false, ending: false, closing: false, gen: 0, max: 30, gap: 0, resumedAt: -1,
  setup: Object.assign({ seats: [], topic: '', goal: 'libera', len: 'media', tone: 'vivace', max: 30, voice: true, speed: 1, engine: 'device', real: true, stage: 'auto' }, store.get('kairos.sym', {}) || {}),
  experts: [], log: [], script: [], turn: 0, decided: 0, queue: [], topic: '', title: '', thesis: '', question: '', summary: '', clima: '',
  hist: [], phen: [], events: [], rel: {}, obsBusy: false, obsAt: 0, report: '', forceNext: -1, humanNote: '', humanSeq: 0,
  ctrl: new Set(), pend: new Set(), players: new Set(), speakingId: -1, wake: null, prevWant: false, showPriv: false, tab: 'live',
  waitResume: null, err: '', uid: 0, lastCut: -9, cloudWarned: false,
  lab: null   // «Creare insieme» (js/symlab.js): il lavoro in corso o appena finito; null = discussione
};
const symEl = (id) => document.getElementById(id);
const symSave = () => store.set('kairos.sym', sym.setup);
// documento di contesto: quanto ne entra in ogni richiesta (circa 7.000 token) e quanto si tiene in memoria
const SYM_CTX_MAX = 28000, SYM_CTX_KEEP = 200000;
const symEsc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const symNorm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
/* timer che non si fermano in secondo piano: con la pagina nascosta (app in secondo piano, schermo spento) il browser
   rallenta i timer della pagina fino a uno al minuto; quelli di un Worker no. Si usa il Worker solo quando serve. */
const symWk = { w: null, id: 0, cb: new Map() };
function symWorker() {
  if (symWk.w !== null) return symWk.w;
  try {
    const src = 'onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])';
    symWk.w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    symWk.w.onmessage = (e) => { const f = symWk.cb.get(e.data); symWk.cb.delete(e.data); try { f?.(); } catch (err) { console.error(err); } };
  } catch { symWk.w = false; }
  return symWk.w;
}
function symTimeout(fn, ms) {
  const w = document.hidden && symWorker();
  if (!w) return setTimeout(fn, ms);
  const id = ++symWk.id; symWk.cb.set(id, fn); w.postMessage([id, Math.max(0, ms)]); return 'w' + id;
}
function symClear(t) { if (typeof t === 'string') symWk.cb.delete(+t.slice(1)); else clearTimeout(t); }
const symSleep = (ms) => new Promise(r => symTimeout(r, ms));
const symRand = (a) => a[Math.floor(Math.random() * a.length)];
const symShuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const symWide = () => matchMedia('(min-width: 1000px)').matches;
const SYM_START_RX = /\b(?:simposio|tavola rotonda|riunione di esperti|panel di esperti|gruppo di (?:esperti|discussione))\b/;

/* ---------- i posti al tavolo (impostazione) ---------- */
function symRoleOf(seat) {
  if (seat.role >= 0) { const r = SYM_ROLES[seat.role]; return { label: seat.g === 'f' ? r[1] : r[0], lens: r[2] }; }
  return { label: seat.custom || 'esperto', lens: `i concetti, i metodi, i casi e i dati tipici di chi fa il mestiere di ${seat.custom}` };
}
function symNewSeat(role, custom) {
  const used = new Set(sym.setup.seats.map(s => s.first));
  const seat = { role, custom: custom || '', g: Math.random() < .5 ? 'f' : 'm', temper: 'casuale' };
  symNameSeat(seat, used);
  return seat;
}
function symNameSeat(seat, used = new Set(sym.setup.seats.filter(s => s !== seat).map(s => s.first))) {
  const pool = (seat.g === 'f' ? SYM_NAMES_F : SYM_NAMES_M).filter(n => !used.has(n));
  seat.first = symRand(pool.length ? pool : (seat.g === 'f' ? SYM_NAMES_F : SYM_NAMES_M));
  seat.last = symRand(SYM_SURN);
}
// il fornitore accanto al ruolo, solo quando gli esperti sono divisi tra più fornitori
const symProvTag = (e) => e?.prov ? ` · ${symProvLbl(e.prov)}` : '';   // da dove viene: Claude o OpenAI (sempre)
const symSeatName = (s) => /bambin/.test(symRoleOf(s).label) ? s.first : `${s.first} ${s.last}`;

/* ---------- i fornitori del modello: gli esperti divisi tra Claude e OpenAI ----------
   Di default metà Claude e metà OpenAI; se c'è la chiave di uno solo, tutti con quello. Ogni posto può sceglierne uno
   (seat.prov), gli altri si dividono in parti uguali. Moderatore, osservatore e rapporto usano il fornitore delle impostazioni. */
const SYM_PROVS = ['anthropic', 'openai'], SYM_PROV_LBL = { anthropic: 'Claude', openai: 'OpenAI' };
const symProvLbl = (p) => SYM_PROV_LBL[p] || PRESETS[p]?.label || p || '';
const symProvs = () => SYM_PROVS.filter(p => typeof llmProvReady === 'function' && llmProvReady(p));
function symSeatProvs(seats = sym.setup.seats) {
  const avail = symProvs();
  if (avail.length < 2) return seats.map(() => avail[0] || '');
  const n = Object.fromEntries(avail.map(p => [p, 0]));
  seats.forEach(s => { if (avail.includes(s.prov)) n[s.prov]++; });
  return seats.map(s => {
    if (avail.includes(s.prov)) return s.prov;
    const p = avail.reduce((a, b) => n[b] < n[a] ? b : a);   // a chi ne ha meno (a parità, Claude)
    n[p]++; return p;
  });
}
// il modello di un fornitore per il simposio: quello scritto qui, se no quello salvato nelle impostazioni di quel fornitore
/* il modello del simposio per un fornitore: quello scritto in «Modelli», se no il predefinito del simposio (dal server delle
   chiavi, DEFAULT_SYMPOSIUM_MODEL_…, o Sonnet / GPT-6.2 Sol), più capace di quello della chat (Haiku): nel simposio la
   qualità degli argomenti conta più della velocità, perché mentre uno parla il successivo sta già scrivendo */
const SYM_DEF_MODEL = { anthropic: 'claude-sonnet-5-5', openai: 'gpt-6.2-sol' };
const symSymModel = (p) => String(sym.setup.models?.[p] || '').trim() || String((typeof proxy !== 'undefined' && proxy.symModels?.[p]) || '').trim() || SYM_DEF_MODEL[p] || '';
const symProvModel = (p) => symSymModel(p) || (typeof llmCfg === 'function' ? llmCfg(p).model : S.model);
function symRenderProv() {
  const box = symEl('symProv'); if (!box) return;
  const avail = symProvs(), st = sym.setup;
  // si dividono da soli in parti uguali: il pulsante serve solo dopo averne spostato uno a mano
  box.hidden = avail.length < 2 || !st.seats.some(s => avail.includes(s.prov));
  box.innerHTML = box.hidden ? '' : `<button type="button" class="sym-link" data-half="1">Dividili a metà tra ${avail.map(symProvLbl).join(' e ')}</button>`;
  // i modelli stanno nelle opzioni; vuoto = il predefinito del simposio, più capace di quello della chat
  symEl('symModels').innerHTML = avail.map(p => `<label class="sym-field">Modello di ${symProvLbl(p)}
    <input type="text" data-model="${p}" value="${symEsc(st.models?.[p] || '')}" placeholder="${symEsc(symProvModel(p) || '')}" maxlength="80" autocomplete="off" spellcheck="false"></label>`).join('');
}
// le discipline più richieste; le altre si aprono con «Altre»
const SYM_ROLES_MAIN = 9;
const symCap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// le scelte fatte, in due parole accanto a «Opzioni»
function symOptsRender() {
  const st = sym.setup, el = symEl('symOptsSum'); if (!el) return;
  const pick = (id) => { const s = symEl(id); return s?.selectedOptions[0]?.textContent.trim() || ''; };
  el.textContent = st.mode === 'crea' ? pick('symDepth').split(',')[0] : [pick('symGoal'), pick('symTone').toLowerCase(), pick('symMax').toLowerCase()].join(', ');
}
function symRenderSetup() {
  const st = sym.setup, chips = symEl('symRoles'), list = symEl('symSeats');
  if (!chips || !list) return;
  chips.innerHTML = SYM_ROLES.map((r, i) => {
    const n = st.seats.filter(s => s.role === i).length;
    return i >= SYM_ROLES_MAIN && !sym.allRoles ? '' : `<button type="button" class="sym-chip${n ? ' on' : ''}" data-role="${i}" aria-pressed="${n ? 'true' : 'false'}">${symEsc(symCap(r[0]))}${n > 1 ? ` ×${n}` : ''}</button>`;
  }).join('') + (sym.allRoles ? '' : '<button type="button" class="sym-chip more" data-all="1">Altre…</button>');
  const provs = symProvs(), ps = symSeatProvs();
  list.innerHTML = st.seats.length ? st.seats.map((s, i) => {
    const r = symRoleOf(s), open = sym.seatOpen === i, nm = symEsc(symSeatName(s));
    // toccando la riga si aprono le sue scelte: donna o uomo, il fornitore del modello, il carattere
    return `<li class="${open ? 'open' : ''}" style="--c:${SYM_COLORS[i % 8]}"><span class="sym-dot${i >= 8 ? ' dash' : ''}"></span>
      <button type="button" class="sym-who" data-open="${i}" aria-expanded="${open}"><b>${nm}</b><small>${symEsc(r.label)}</small></button>
      <button type="button" class="sym-mini" data-x="${i}" aria-label="Togli ${nm} dal tavolo">${ic('close')}</button>` + (!open ? '' :
      `<div class="sym-seatopts"><button type="button" class="sym-btn" data-g="${i}" title="Cambia (cambia anche il nome)">${s.g === 'f' ? 'Donna' : 'Uomo'}</button>
      ${provs.length > 1 ? `<button type="button" class="sym-btn" data-p="${i}" title="Il modello che usa${s.prov ? '' : ' (scelto in automatico)'}">${symProvLbl(ps[i])}</button>` : ''}
      <select data-t="${i}" aria-label="Carattere di ${nm}"><option value="casuale">Carattere a caso</option>${SYM_TEMPERS.map(t => `<option value="${t[0]}"${s.temper === t[0] ? ' selected' : ''}>${symCap(t[0])}</option>`).join('')}</select></div>`) + '</li>';
  }).join('') : '<li class="sym-empty">Scegline almeno due.</li>';
  symEl('symCount').textContent = `${st.seats.length}/${SYM_MAX_EXPERTS}`;
  symRenderProv();
  symEl('symTopic').value = st.topic || '';
  symEl('symCtx').value = st.ctx || ''; symCtxRender();
  symEl('symGoal').value = st.goal; symEl('symLen').value = st.len; symEl('symTone').value = SYM_TONES[st.tone] ? st.tone : 'vivace'; symEl('symMax').value = String(st.max);
  symEl('symVoice').checked = !!st.voice; symEl('symSpeed').value = String([...symEl('symSpeed').options].map(x => +x.value).reduce((a, b) => Math.abs(b - (+st.speed || 1)) < Math.abs(a - (+st.speed || 1)) ? b : a, 1)); symEl('symReal').checked = !!st.real;
  symRenderEngines(); symRenderVoices();
  symEl('symGo').disabled = st.seats.length < 2;
  if (typeof symLabSetup === 'function') symLabSetup();   // discutere o creare insieme
  symOptsRender();
}
function symAddSeat(role, custom) {
  if (sym.setup.seats.length >= SYM_MAX_EXPERTS) { toast(`Al massimo ${SYM_MAX_EXPERTS} esperti al tavolo.`); return; }
  sym.setup.seats.push(symNewSeat(role, custom)); symSave(); symRenderSetup();
}

/* ---------- le voci ----------
   motori: 'device' (voce del dispositivo, gratis) oppure una voce cloud configurata in Kairos (gemini, eleven, cartesia) */
const SYM_ENG_INFO = {
  device: ['Del dispositivo', ''],
  gemini: ['Gemini', 'Gratis, ma con poche richieste al minuto: quando finiscono parla la voce del dispositivo.'],
  eleven: ['ElevenLabs', 'Si parlano sopra davvero. Consuma crediti.'],
  cartesia: ['Cartesia', 'Si parlano sopra davvero. Consuma crediti.']
};
const symCloudOk = (eng) => eng !== 'device' && !!CLOUD[eng]?.ok?.();
function symRenderEngines() {
  const sel = symEl('symEngine'); if (!sel) return;
  const avail = ['device', ...['gemini', 'eleven', 'cartesia'].filter(symCloudOk)];
  if (!avail.includes(sym.setup.engine)) sym.setup.engine = 'device';
  sel.innerHTML = avail.map(k => `<option value="${k}">${SYM_ENG_INFO[k][0]}</option>`).join('');
  sel.value = sym.setup.engine;
  symEl('symEngineHint').textContent = SYM_ENG_INFO[sym.setup.engine][1];
}
// genere di una voce dal nome o dalla descrizione: 'f', 'm' o '' (non si sa)
function symGuessG(label) {
  const l = symNorm(label), w = l.split(' ');
  if (/\b(?:femminil\w*|female|feminine|woman|donna|ragazza|signora)\b/.test(l)) return 'f';
  if (/\b(?:maschil\w*|male|masculine|man|uomo|ragazzo|signore)\b/.test(l)) return 'm';
  if (/google italiano/.test(l)) return 'f';
  if (w.some(x => SYM_VF.includes(x))) return 'f';
  if (w.some(x => SYM_VM.includes(x))) return 'm';
  return '';
}
const symVoiceG = () => store.get('kairos.symVoiceG', {});
function symDeviceVoices() {
  const all = window.speechSynthesis?.getVoices?.() || [], lang = (S.lang || 'it-IT').slice(0, 2).toLowerCase(), fix = symVoiceG();
  return all.filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(lang))
    .map(v => ({ id: v.voiceURI, label: v.name, v, g: fix[v.voiceURI] ?? symGuessG(v.name), guessed: !(v.voiceURI in fix) }));
}
function symPool(eng) {
  if (eng === 'gemini') return GM_VOICES.map(([id, n]) => ({ id, label: n, g: /femminil/.test(n) ? 'f' : /maschil/.test(n) ? 'm' : '' })).filter(x => x.g);
  if (eng === 'eleven') return [...EL_VOICES, ...myVoices.filter(v => !EL_VOICES.some(e => e[0] === v[0]))].map(([id, n]) => ({ id, label: n, g: symGuessG(n) }));
  if (eng === 'cartesia') return caVoices.map(([id, n]) => ({ id, label: n, g: symGuessG(n) }));
  return symDeviceVoices();
}
// le voci del dispositivo, con il genere da correggere e una prova d'ascolto
function symRenderVoices() {
  const box = symEl('symVoiceList'); if (!box) return;
  const vs = symDeviceVoices();
  const nf = vs.filter(x => x.g === 'f').length, nm = vs.filter(x => x.g === 'm').length;
  symEl('symVoiceSum').textContent = vs.length ? `${nf} femminili, ${nm} maschili${vs.length - nf - nm ? `, ${vs.length - nf - nm} da riconoscere` : ''}` : 'nessuna in italiano';
  box.innerHTML = vs.length ? vs.map((x, i) => `<li><span>${symEsc(x.label)}</span>
    <select data-vg="${i}" aria-label="Genere della voce ${symEsc(x.label)}"><option value="f"${x.g === 'f' ? ' selected' : ''}>femminile</option><option value="m"${x.g === 'm' ? ' selected' : ''}>maschile</option><option value=""${!x.g ? ' selected' : ''}>non so</option></select>
    <button type="button" class="sym-mini" data-vt="${i}" aria-label="Prova la voce">${ic('play')}</button></li>`).join('')
    : '<li class="sym-empty">Useranno la voce predefinita, con toni diversi.</li>';
}
function symCast(experts) {
  const eng = sym.setup.voice ? sym.setup.engine : 'mute';
  const pool = eng === 'mute' ? [] : symPool(eng), dev = symDeviceVoices(), use = {};
  const take = (list, g) => {
    const c = list.filter(x => x.g === g);
    if (!c.length) return null;
    c.sort((a, b) => (use[a.id] || 0) - (use[b.id] || 0) || Math.random() - .5);
    use[c[0].id] = (use[c[0].id] || 0) + 1;
    return c[0];
  };
  experts.forEach(e => {
    e.eng = 'device'; e.voiceId = ''; e.voice = null; e.voiceName = '';
    let x = eng !== 'device' && eng !== 'mute' ? take(pool, e.g) : null;
    if (x) { e.eng = eng; e.voiceId = x.id; e.voiceName = x.label; }
    else {
      // dispositivo (o voce cloud del genere giusto mancante): voce del genere giusto, altrimenti una a caso con il tono spostato
      x = take(dev, e.g);
      const any = x || dev.filter(v => !v.g).sort((a, b) => (use[a.id] || 0) - (use[b.id] || 0))[0] || dev[0] || null;
      if (any && !x) use[any.id] = (use[any.id] || 0) + 1;
      e.voice = any?.v || null; e.voiceName = any?.label || 'voce predefinita';
      const same = any ? use[any.id] - 1 : 0, match = !!x;
      // chi condivide la voce si distingue per il tono; senza una voce del genere giusto il tono fa da genere
      const base = match ? 1 : e.g === 'f' ? 1.28 : .7;
      e.pitch = clamp(base + (same % 2 ? -1 : 1) * Math.min(.18, .07 * Math.ceil(same / 2)) + (/bambin/.test(e.role) ? .3 : 0), .5, 1.9);
    }
    if (eng === 'mute') e.eng = 'mute';
    e.rate = clamp(1 + (Math.random() - .5) * .12 + (e.temper === 'entusiasta' || e.temper === 'polemico' ? .05 : e.temper === 'timido' || e.temper === 'metodico' ? -.05 : 0), .85, 1.2);
  });
  dbg('simposio', 'voci', experts.map(e => `${e.first} (${e.g}): ${e.eng} ${e.voiceName}`));
}
// una frase con la voce del dispositivo dell'esperto; risolve quando è finita (o subito se la voce non parte)
function symSayOne(e, text, opts = {}) {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis, speed = (sym.setup.speed || 1) * (opts.rate || 1);
    // voce spenta (anche durante il simposio) = la frase passa in silenzio, il tempo di leggerla; «Salta» la chiude subito
    if (e.eng === 'mute' || sym.setup.voice === false || !synth) { const t = symTimeout(() => resolve(), (700 + text.length * 52) / speed); sym.sayEnd = () => { symClear(t); resolve(); }; return; }
    let fin = false, wd = 0, started = false;
    const end = () => { if (fin) return; fin = true; symClear(wd); resolve(); };
    sym.sayEnd = end;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = S.lang || 'it-IT'; if (e.voice) u.voice = e.voice;
    u.rate = clamp((e.rate || 1) * speed, .5, 2); u.pitch = e.pitch || 1; u.volume = clamp((opts.vol ?? 1) * (sym.setup.vol ?? 1), 0, 1);
    u.onstart = () => { started = true; opts.onStart?.(); symClear(wd); wd = symTimeout(() => { try { synth.cancel(); } catch {} end(); }, 4000 + text.length * 120 / u.rate); };
    u.onend = end; u.onerror = end;
    // la voce non parte: si lascia il tempo di leggere la frase e si va avanti
    wd = symTimeout(() => { if (!started) { try { synth.cancel(); } catch {} symTimeout(end, (500 + text.length * 50) / speed); } }, window.KAIROS_APP || IOS ? 9000 : 4000);
    (symSayOne.us = symSayOne.us || []).push(u); if (symSayOne.us.length > 6) symSayOne.us.shift();   // Safari e Chrome perdono gli eventi se la frase non resta referenziata
    synth.speak(u);
    if (synth.paused) synth.resume();
  });
}
function symHush() { try { window.speechSynthesis?.cancel(); } catch {} }
// audio di una voce cloud, preparato in anticipo
function symJob(e, text, emo) {
  if (!e || e.eng === 'device' || e.eng === 'mute' || sym.setup.voice === false || !text || symSilent()) return null;   // in secondo piano niente audio (né crediti)
  if (!symCloudOk(e.eng)) { symCloudDown(e.eng); return null; }
  try { ensureAudio(); return CLOUD[e.eng].job(text, emo || 'sereno', .7, speakGen, false, e.voiceId); } catch (err) { warn('simposio', 'voce cloud', err.message); return null; }
}
function symCloudDown(eng) {
  sym.experts.forEach(x => { if (x.eng === eng) { x.eng = 'device'; } });
  if (!sym.cloudWarned) { sym.cloudWarned = true; toast(`${CLOUD[eng]?.name || 'La voce cloud'} non risponde: continuo con le voci del dispositivo.`); }
  symCast2Device();
}
// gli esperti passati alla voce del dispositivo ricevono una voce del loro genere
function symCast2Device() {
  const dev = symDeviceVoices();
  sym.experts.filter(x => x.eng === 'device' && !x.voice).forEach((x, k) => {
    const c = dev.filter(v => v.g === x.g); const v = c[k % Math.max(1, c.length)] || dev[k % Math.max(1, dev.length)];
    x.voice = v?.v || null; x.pitch = c.length ? 1 : x.g === 'f' ? 1.28 : .7;
  });
}
/* suona l'audio di una voce cloud su un canale tutto suo (Web Audio): più voci possono suonare insieme.
   P.now() = secondi dall'inizio; P.stop(fade) sfuma e chiude. */
function symPlay(job, gain = 1) {
  ensureAudio();
  const P = { started: false, ended: false, stopped: false, t0: 0 };
  let resolveDone; P.done = new Promise(r => resolveDone = r);
  if (!actx) { P.ended = true; resolveDone(); return P; }
  const out = actx.createGain(); out.gain.value = gain; out.connect(actx.destination);
  const srcs = new Set(); let idx = 0, nextT = 0;
  P.now = () => P.started ? Math.max(0, actx.currentTime - P.t0) : 0;
  const finish = () => { if (P.ended) return; P.ended = true; job.onData = null; sym.players.delete(P); setTimeout(() => { try { out.disconnect(); } catch {} }, 500); resolveDone(); };
  const check = () => { if (job.done && idx >= job.chunks.length && !srcs.size) finish(); };
  const feed = () => {
    if (P.stopped || P.ended) return;
    if (job.done && !job.chunks.length) { P.failed = true; finish(); return; }
    while (idx < job.chunks.length) {
      const f = job.chunks[idx++], b = actx.createBuffer(1, f.length, job.sr || 24000);
      if (b.copyToChannel) b.copyToChannel(f, 0); else b.getChannelData(0).set(f);
      const s = actx.createBufferSource(); s.buffer = b; s.connect(out);
      const now = actx.currentTime;
      if (!P.started) { P.started = true; nextT = now + .04; P.t0 = nextT; }
      else if (nextT < now + .01) { const sh = now + .02 - nextT; nextT += sh; P.t0 += sh; }   // la rete è rimasta indietro
      s.start(nextT); nextT += b.duration; srcs.add(s);
      s.onended = () => { srcs.delete(s); check(); };
    }
    check();
  };
  P.stop = (fade = .3) => {
    if (P.ended || P.stopped) return; P.stopped = true;
    const t = actx.currentTime;
    try { out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade); } catch {}
    setTimeout(() => { srcs.forEach(s => { try { s.onended = null; s.stop(); } catch {} }); srcs.clear(); finish(); }, fade * 1000 + 40);
  };
  sym.players.add(P);
  job.onData = feed; feed();
  return P;
}

function symSetupEvents() {
  symEl('symRoles').addEventListener('click', (e) => {
    if (e.target.closest('[data-all]')) { sym.allRoles = true; symRenderSetup(); return; }
    const b = e.target.closest('[data-role]'); if (!b) return;
    const i = +b.dataset.role, at = sym.setup.seats.findIndex(s => s.role === i);
    // tocco: aggiunge; se c'è già lo toglie (per averne due uguali si scrive il ruolo a mano)
    if (at >= 0) { sym.seatOpen = -1; sym.setup.seats.splice(at, 1); symSave(); symRenderSetup(); } else symAddSeat(i);
  });
  symEl('symSeats').addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]'), g = e.target.closest('[data-g]'), pv = e.target.closest('[data-p]'), o = e.target.closest('[data-open]');
    if (o) { sym.seatOpen = sym.seatOpen === +o.dataset.open ? -1 : +o.dataset.open; symRenderSetup(); symEl('symSeats').querySelector(`[data-open="${o.dataset.open}"]`)?.focus({ preventScroll: true }); return; }
    if (pv) {   // il fornitore di questo esperto: si passa all'altro
      // gli altri restano come sono (si fissano), cambia solo quello toccato
      const i = +pv.dataset.p, avail = symProvs(), ps = symSeatProvs();
      sym.setup.seats.forEach((x, k) => { x.prov = ps[k]; });
      sym.setup.seats[i].prov = avail[(avail.indexOf(ps[i]) + 1) % avail.length]; symSave(); symRenderSetup(); return;
    }
    if (x) { sym.seatOpen = -1; sym.setup.seats.splice(+x.dataset.x, 1); symSave(); symRenderSetup(); }
    if (g) { const s = sym.setup.seats[+g.dataset.g]; s.g = s.g === 'f' ? 'm' : 'f'; symNameSeat(s); symSave(); symRenderSetup(); }
  });
  symEl('symProv')?.addEventListener('click', (e) => {
    if (!e.target.closest('[data-half]')) return;
    sym.setup.seats.forEach(s => { s.prov = ''; }); symSave(); symRenderSetup();
  });
  symEl('symModels')?.addEventListener('change', (e) => {
    const m = e.target.closest('[data-model]'); if (!m) return;
    sym.setup.models = { ...(sym.setup.models || {}), [m.dataset.model]: m.value.trim() }; symSave();
  });
  symEl('symSeats').addEventListener('change', (e) => {
    const t = e.target.closest('[data-t]'); if (!t) return;
    sym.setup.seats[+t.dataset.t].temper = t.value; symSave();
  });
  const addCustom = () => {
    const v = symEl('symCustom').value.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!v) return;
    const i = SYM_ROLES.findIndex(r => symNorm(r[0]) === symNorm(v) || symNorm(r[1]) === symNorm(v));
    symAddSeat(i, i >= 0 ? '' : v); symEl('symCustom').value = '';
  };
  symEl('symAdd').addEventListener('click', addCustom);
  symEl('symCustom').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
  symEl('symRandom').addEventListener('click', () => {
    const n = 4 + Math.floor(Math.random() * 3);
    sym.setup.seats = []; sym.seatOpen = -1;
    symShuffle(SYM_ROLES.map((_, i) => i)).slice(0, n).forEach(i => sym.setup.seats.push(symNewSeat(i)));
    symSave(); symRenderSetup();
  });
  const bind = (id, key, conv = (v) => v) => symEl(id).addEventListener('change', (e) => { sym.setup[key] = conv(e.target.type === 'checkbox' ? e.target.checked : e.target.value); symSave(); if (key === 'engine') symRenderEngines(); symOptsRender(); });
  bind('symGoal', 'goal'); bind('symLen', 'len'); bind('symTone', 'tone'); bind('symMax', 'max', Number); bind('symVoice', 'voice'); bind('symSpeed', 'speed', Number); bind('symReal', 'real'); bind('symEngine', 'engine');
  symEl('symTopic').addEventListener('input', (e) => { sym.setup.topic = e.target.value; symSave(); });
  // dettare il tema o la domanda a voce
  if (!SR) symEl('symTopicMic').hidden = true;
  symEl('symTopicMic').addEventListener('click', () => symDictToggle(symEl('symTopic'), symEl('symTopicMic')));
  // documento di contesto: file .md/.txt, appunti o testo scritto a mano
  symEl('symCtx').addEventListener('input', (e) => { symCtxSet(e.target.value, sym.setup.ctxName || ''); });
  symEl('symCtxFile').addEventListener('click', () => symEl('symCtxInput').click());
  symEl('symCtxInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    if (f.size > 3e6) { toast('File troppo grande: al massimo qualche centinaio di pagine.'); return; }
    if (!/\.(md|markdown|txt|text)$/i.test(f.name) && !/^text\//.test(f.type)) { toast('Serve un file di testo: .md o .txt.'); return; }
    try { symCtxSet(await f.text(), f.name); symEl('symCtx').value = sym.setup.ctx; }
    catch { toast('Non riesco a leggere il file.'); }
  });
  symEl('symCtxPaste').addEventListener('click', async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch {}
    if (!t.trim()) { symEl('symCtx').focus(); toast('Tieni premuto nel riquadro e scegli «Incolla».'); return; }
    symCtxSet(t, 'testo incollato'); symEl('symCtx').value = sym.setup.ctx;
  });
  symEl('symCtxClear').addEventListener('click', () => { symCtxSet('', ''); symEl('symCtx').value = ''; });
  symEl('symVoiceList').addEventListener('change', (e) => {
    const s = e.target.closest('[data-vg]'); if (!s) return;
    const v = symDeviceVoices()[+s.dataset.vg]; if (!v) return;
    const fix = symVoiceG(); fix[v.id] = s.value; store.set('kairos.symVoiceG', fix); symRenderVoices();
  });
  symEl('symVoiceList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vt]'); if (!b) return;
    const v = symDeviceVoices()[+b.dataset.vt]; if (!v) return;
    symHush(); symSayOne({ eng: 'device', voice: v.v, pitch: 1, rate: 1 }, 'Buongiorno a tutti, sono una delle voci del simposio.');
  });
  if (window.speechSynthesis) speechSynthesis.addEventListener?.('voiceschanged', () => { if (!symEl('symSetup')?.hidden) symRenderVoices(); });
  symEl('symGo').addEventListener('click', symStart);
}

/* ---------- il documento di contesto ---------- */
function symCtxSet(text, name) {
  let t = String(text || '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n');
  if (t.length > SYM_CTX_KEEP) { t = t.slice(0, SYM_CTX_KEEP); toast('Testo molto lungo: ne tengo solo la prima parte.'); }
  sym.setup.ctx = t; sym.setup.ctxName = t.trim() ? (name || sym.setup.ctxName || 'testo') : '';
  symSave(); symCtxRender();
}
function symCtxRender() {
  const t = (sym.setup.ctx || '').trim(), box = symEl('symCtxBox'); if (!box) return;
  const words = t ? t.split(/\s+/).length : 0, cut = t.length > SYM_CTX_MAX;
  box.classList.toggle('on', !!t);
  symEl('symCtxSum').textContent = t ? `${sym.setup.ctxName || 'testo'}, ${cut ? `le prime ${Math.round(SYM_CTX_MAX / 6.5).toLocaleString('it-IT')} parole di ${words.toLocaleString('it-IT')}` : `${words.toLocaleString('it-IT')} parole`}` : 'nessuno';
  if (sym.setup.mode === 'crea') {
    symEl('symTopicLbl').textContent = 'Che cosa devono creare?';
    symEl('symTopic').placeholder = t ? 'Un gioco per insegnare il documento a scuola (vuoto: decidono loro)' : 'Un gioco, una teoria, un modo nuovo di fare qualcosa (vuoto: decidono loro)';
    return;
  }
  symEl('symTopicLbl').textContent = t ? 'Domanda sul documento' : 'Tema o domanda';
  symEl('symTopic').placeholder = t ? 'Le conclusioni reggono? (vuoto: sceglie il moderatore)' : 'Perché crediamo ai complotti? (vuoto: sceglie il moderatore)';
}
// il documento come entra nei prompt
function symCtxBlock(max = SYM_CTX_MAX) {
  if (!sym.ctx) return '';
  const t = sym.ctx.length > max ? sym.ctx.slice(0, max) + '\n[… il documento continua, qui è troncato]' : sym.ctx;
  return `DOCUMENTO DI CONTESTO («${sym.ctxName || 'testo'}», fornito dal pubblico):\n<<<\n${t}\n>>>\n`;
}

/* ---------- aprire e chiudere ---------- */
function symOpen() {
  if (typeof startPickHide === 'function' && !document.getElementById('startPick')?.hidden) startPickHide();   // la scelta all'avvio
  if (typeof dlg !== 'undefined' && (dlg.on || dlg.calling || dlg.pairing)) dlgEnd('utente');
  if (busy || talking) interrupt({ quiet: true });
  if (listening) abortListening();
  if (!sym.open) { sym.prevWant = mic.want; mic.want = false; }
  try { bargeDisarm('simposio'); } catch {}
  closeDrawers();
  sym.open = true;
  const v = symEl('sym'); v.hidden = false; requestAnimationFrame(() => v.classList.add('show'));
  document.body.classList.add('sym-open');
  sym.view = 'meet'; symEl('symLive').dataset.view = 'meet';
  symView(sym.on || sym.experts.length ? 'live' : 'setup');
  symRenderSetup();
  dbg('simposio', 'aperto');
}
function symClose() {
  symDictStop();
  if (sym.on) symStop('chiuso');
  sym.open = false; symClockRun();
  const v = symEl('sym'); v.classList.remove('show'); setTimeout(() => { if (!sym.open) v.hidden = true; }, 250);
  document.body.classList.remove('sym-open');
  mic.want = sym.prevWant;
  if (mic.want && convMode()) scheduleRelisten('spoke');
}
function symView(which) {
  symEl('symSetup').hidden = which !== 'setup';
  symEl('symLive').hidden = which !== 'live';
  symButtons();
  if (typeof symLabUi === 'function') symLabUi();
  if (which === 'live') symFaceStart();
}
function symTab(which) {
  sym.tab = which;
  symEl('symLive').dataset.tab = which;
  document.querySelectorAll('#sym .sym-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === which)));
  symRenderObs();
}
const symObsShown = () => !symEl('symLive').hidden && !symMeetView() && (symWide() || sym.tab === 'obs');
function symButtons() {
  const live = !symEl('symLive').hidden, lab = sym.lab;   // lab: stanno creando, non discutendo
  if (!live) symEl('symMeetTitle').textContent = 'Simposio';
  symEl('symMenuBtn').hidden = !live; if (!live) symPops();
  symEl('symPause').hidden = !sym.on; symIcon('symPause', sym.paused ? 'play' : 'pause', sym.paused ? 'Riprendi' : 'Pausa');
  symEl('symEnd').hidden = !sym.on || sym.closing; symEl('symStop').hidden = !sym.on;
  symEl('symSkip').hidden = !sym.on || !!lab; symEl('symVoiceBtn').hidden = (!sym.on && !sym.ending) || !!lab; if (!sym.on && !sym.ending) symVoicePop(false);
  // a simposio finito «Continua», in corso «Allunga» (senza limite non serve, a meno che non si stia già chiudendo)
  const more = symEl('symMore');
  more.hidden = lab ? !live || sym.on || lab.finale : !live || !sym.turn || (sym.on && sym.max >= 999 && !sym.closing);
  more.textContent = sym.on && !sym.closing ? 'Allunga' : 'Continua';
  if (more.hidden) symMorePop(false);
  symEl('symNew').hidden = sym.on || !live; symEl('symExport').hidden = !sym.log.length || !!(lab && sym.on);
  symEl('symSay').hidden = !sym.on && !lab;   // finita la discussione non c'è nessuno che risponde (nel laboratorio sì: si chiedono modifiche)
  symClockRun();
  if (typeof symRepButtons === 'function') symRepButtons();
  symEndBar();
  symEl('symViewBtn').hidden = !live; symIcon('symViewBtn', symMeetView() ? 'lines' : 'grid', !symMeetView() ? 'Riunione' : lab ? 'Le idee e il lavoro' : 'Dettagli');
}
// un pulsante che è solo un'icona
function symIcon(id, icon, label) {
  const b = symEl(id); if (b.dataset.ic === icon + label) return;
  b.dataset.ic = icon + label; b.innerHTML = ic(icon); b.title = label; b.setAttribute('aria-label', label);
}
// riassunto, continua e PDF: mentre parlano sono voci del menu «⋯», a simposio finito tre pulsanti in basso
function symEndBar() {
  const bar = symEl('symEndBar'), menu = symEl('symMenu'), list = ['symRecapBtn', 'symMore', 'symPdf'].map(symEl), fin = !symEl('symLive').hidden && !sym.on;
  if (list[0].parentElement !== (fin ? bar : menu)) { if (fin) bar.append(...list); else menu.prepend(...list); }
  bar.hidden = !fin || list.every(b => b.hidden);
  symEl('sym').classList.toggle('fin', !bar.hidden);
}
// i riquadri che si aprono dalla barra: uno alla volta (keep: quello che resta aperto)
const SYM_POPS = { symMenu: 'symMenuBtn', symVoicePop: 'symVoiceBtn', symMorePop: 'symMore' };
function symPops(keep = '') {
  for (const [id, by] of Object.entries(SYM_POPS)) { if (id === keep) continue; symEl(id).hidden = true; symEl(by).setAttribute('aria-expanded', 'false'); }
}
const symPopOpen = () => Object.keys(SYM_POPS).some(id => !symEl(id).hidden);
function symMenu(open = symEl('symMenu').hidden) {
  symPops(open ? 'symMenu' : '');
  symEl('symMenu').hidden = !open; symEl('symMenuBtn').setAttribute('aria-expanded', String(open));
  if (open) symEl('symMenu').querySelector('button:not([hidden])')?.focus({ preventScroll: true });
}
function symStatus(t) { const s = symEl('symStatus'); if (s) s.textContent = t; }
/* ---------- l'orologio del simposio: quando è iniziato, da quanto si discute, quanti interventi mancano ---------- */
const symClock = { timer: 0 };
function symDur(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
function symClockText() {
  if (!sym.t0) return null;
  const end = sym.on ? 0 : sym.t1, ms = (end || Date.now()) - sym.t0 - sym.gap;
  const start = new Date(sym.t0).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const max = sym.max >= 999 ? 0 : sym.max, done = sym.turn;
  // alla fine (anche se hai toccato «Concludi» prima) mancano solo le ultime battute di chi parla ancora:
  // quelle già scritte ma non ancora dette, più quelle in scrittura o in coda
  const finals = sym.closing ? sym.script.filter(l => l.kind === 'exp' && !l.shown).length +
    new Set([...sym.queue, ...[...sym.pend].map(g => g.spec)].map(q => q.id + q.phase)).size : null;
  const left = finals != null ? finals : max ? Math.max(0, max - done) : null;
  return { start, dur: symDur(ms), live: sym.on, done, max, left };
}
function symClockTick() {
  const el = symEl('symClock'); if (!el) return;
  const c = sym.open && !symEl('symLive').hidden && (sym.on || sym.ending || sym.turn || sym.lab?.n) ? symClockText() : null;
  el.hidden = !c;
  if (!c) return;
  const E = symEsc;
  // quanti interventi, e verso la fine quanti ne mancano
  const turns = sym.lab ? symLabClock() : `<span class="left${c.live && c.left != null && c.left <= 3 ? ' few' : ''}${c.live ? '' : ' done'}">` +
    (c.live && sym.closing ? (c.left ? 'ultime battute' : 'ultime parole') : c.max ? `${c.done} di ${c.max}` : `${c.done} ${c.done === 1 ? 'intervento' : 'interventi'}`) + '</span>';
  el.innerHTML = `<span class="wide">dalle ${E(c.start)}</span><span class="dur">${cifre(c.dur)}</span>` + turns;
  el.setAttribute('aria-label', `Iniziato alle ${c.start}, ${c.live ? 'in corso da' : 'durato'} ${c.dur}; ${sym.lab ? `${sym.lab.n} contributi` : c.max ? `${c.done} interventi su ${c.max}${c.live ? `, ne mancano ${c.left}` : ''}` : `${c.done} interventi`}`);
}
function symClockRun() {
  clearInterval(symClock.timer); symClock.timer = 0;
  symClockTick();
  // il tempo si calcola dall'ora d'inizio: anche se la pagina è stata ferma (app chiusa) al primo battito torna giusto
  if (sym.open && (sym.on || sym.ending)) symClock.timer = setInterval(symClockTick, 1000);
}
// al ritorno (app riaperta, scheda di nuovo davanti) l'orologio si aggiorna subito, senza aspettare il battito
['focus', 'pageshow', 'kairos-resume'].forEach(ev => addEventListener(ev, () => symClockTick()));
document.addEventListener('visibilitychange', () => symClockTick());
// tavolo rotondo (con le linee delle relazioni) o compatto (più spazio al testo)
function symStageMode() { const m = sym.lab ? 'compact' : sym.setup.stage; return m === 'round' || m === 'compact' ? m : (innerWidth < 1000 || innerHeight < 760 ? 'compact' : 'round'); }

/* ---------- avvio ---------- */
/* ---------- dettatura: il tema o la domanda si può dire a voce (riconoscimento vocale del browser o del telefono).
   Il microfono di Kairos resta spento nel simposio: questo ascolta solo finché il suo pulsante è acceso.
   Riparte da solo dopo ogni frase (su Android ogni ascolto è una frase) e si spegne dopo due ascolti senza parole. ---------- */
const symDict = { on: false, rec: null, el: null, btn: null, base: '', text: '', empties: 0, gen: 0 };
function symDictUi() {
  const b = symDict.btn; if (!b) return;
  b.classList.toggle('on', symDict.on); b.setAttribute('aria-pressed', String(symDict.on));
  b.innerHTML = ic(symDict.on ? 'stop' : 'mic');
  b.title = symDict.on ? 'Ferma la dettatura' : 'Detta';
}
function symDictPut(interim = '') {
  const el = symDict.el; if (!el) return;
  let t = (symDict.base + symDict.text + interim).replace(/\s+/g, ' ').replace(/^\s+/, '');
  if (!symDict.base.trim()) t = t.charAt(0).toUpperCase() + t.slice(1);
  el.value = t.slice(0, +el.maxLength > 0 ? +el.maxLength : 1e5);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.scrollTop = el.scrollHeight;
}
function symDictToggle(el, btn) {
  if (symDict.on) { symDictStop(); return; }
  if (!SR) { toast('Per dettare serve Chrome, Edge o l\'app Android.'); return; }
  try { stopSpeech?.(); } catch {}
  const v = el.value.trim();
  Object.assign(symDict, { on: true, el, btn, base: v ? v + ' ' : '', text: '', empties: 0 });
  symDictUi(); symDictRun();
}
function symDictRun() {
  if (!symDict.on) return;
  const gen = ++symDict.gen;
  let r, got = false;
  try { r = new SR(); } catch { symDictStop(); return; }
  symDict.rec = r;
  r.lang = S.lang || 'it-IT'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
  r.addEventListener('result', (e) => {
    if (gen !== symDict.gen) return;
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i], t = (res[0]?.transcript || '').trim(); if (!t) continue;
      if (res.isFinal) { symDict.text += t + ' '; got = true; } else interim += t + ' ';
    }
    symDictPut(interim);
  });
  r.addEventListener('error', (e) => {
    if (gen !== symDict.gen) return;
    const err = e?.error || '';
    if (/not-allowed|service-not-allowed|audio-capture/.test(err)) {
      toast(err === 'audio-capture' ? 'Non trovo il microfono.' : 'Serve il permesso del microfono per dettare.');
      symDictStop();
    } else if (err && !/no-speech|aborted/.test(err)) dbg('simposio', 'dettatura: errore', err);
  });
  r.addEventListener('end', () => {
    if (gen !== symDict.gen || !symDict.on) return;
    symDict.empties = got ? 0 : symDict.empties + 1;
    if (symDict.empties >= 2) { symDictStop(); return; }
    setTimeout(() => { if (gen === symDict.gen) symDictRun(); }, 150);
  });
  try { r.start(); } catch (err) { dbg('simposio', 'dettatura non avviata', err?.message || ''); symDictStop(); }
}
function symDictStop() {
  if (!symDict.on && !symDict.rec) return;
  symDict.on = false; symDict.gen++;
  const r = symDict.rec; symDict.rec = null;
  try { r?.stop(); } catch {}
  symDictPut();
  if (symDict.el) { symDict.el.value = symDict.el.value.trim(); symDict.el.dispatchEvent(new Event('input', { bubbles: true })); }
  symDictUi();
}

async function symStart() {
  symDictStop();
  const st = sym.setup;
  if (st.seats.length < 2) { toast('Servono almeno due esperti al tavolo.'); return; }
  if (!llmReady() && !symProvs().length && !/localhost|127\.0\.0\.1/.test(S.base)) { toast('Serve la chiave di un modello: si aggiunge nelle impostazioni.'); return; }
  // voce e audio si sbloccano con il tocco (iPhone)
  const crea = st.mode === 'crea' && typeof symLabNew === 'function';   // «Creare insieme»: js/symlab.js
  if ((st.voice || crea) && window.speechSynthesis) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {} }
  try { ensureAudio(); } catch {}
  const g = ++sym.gen;
  const used = new Set(), provs = symSeatProvs();
  // moderatore, osservatore e rapporto: il fornitore delle impostazioni, o il primo disponibile tra Claude e OpenAI
  sym.mainProv = llmReady() ? '' : symProvs()[0] || '';
  sym.experts = st.seats.map((s, i) => {
    const r = symRoleOf(s);
    let temper = s.temper;
    if (temper === 'casuale') { const free = SYM_TEMPERS.filter(t => !used.has(t[0]) && t[0] !== 'conformista'); temper = symRand(free.length ? free : SYM_TEMPERS)[0]; }
    used.add(temper);
    const T = SYM_TEMPERS.find(t => t[0] === temper) || SYM_TEMPERS[0];
    return { id: i, name: symSeatName(s), first: s.first, g: s.g, role: r.label, lens: r.lens, temper, temperText: T[1], talk: T[2], prov: provs[i] || '',
      color: SYM_COLORS[i % 8], dash: i >= 8, emo: 'sereno', pub: [], priv: [], spoke: 0, lastTurn: -99, cited: 0, ideas: 0, adopted: 0, thought: '', cuts: 0, cutBy: 0 };
  });
  symCast(sym.experts);
  symBonds(sym.experts);
  symSouls(sym.experts);
  Object.assign(sym, { heat: symTone()[1], moves: [], finals: symFinalsCount(sym.experts.length), on: true, paused: false, ending: false, closing: false, log: [], script: [], turn: 0, decided: 0, queue: [], summary: '', clima: '', hist: [], phen: [], events: [],
    rel: {}, obsBusy: false, obsAt: 0, report: '', forceNext: -1, humanNote: '', humanAsks: [], humanSeq: 0, speakingId: -1, err: '', lastCut: -9, cloudWarned: false,
    topic: st.topic.trim(), title: '', thesis: '', question: '', ctx: (st.ctx || '').trim(), ctxName: st.ctxName || '', t0: Date.now(), t1: 0,
    max: st.max, gap: 0, resumedAt: -1, lab: crea ? symLabNew() : null });   // max: il limite di questo simposio (si allunga con «Continua», senza toccare quello scelto nell'impostazione)
  symBgOn();   // dentro il tocco di «Inizia»: il mantenimento in secondo piano (non udibile) può partire
  await symWakeLock();
  sym.view = 'meet'; symEl('symLive').dataset.view = 'meet';
  symView('live'); symTab('live'); symEl('symTable').dataset.k = ''; symRenderTable(); symRenderLog(); symNow(null);
  symEl('symThesis').innerHTML = '';
  symEl('symMeetTitle').textContent = 'Il moderatore prepara la tesi…'; symEl('symGallery').dataset.k = '';
  symStatus('');
  dbg('simposio', 'inizio', { esperti: sym.experts.map(e => `${e.name} (${e.role}, ${e.temper}${e.rival.length ? ', ruggine con ' + e.rival.map(i => symById(i).first).join('/') : ''})`), tema: sym.topic, obiettivo: crea ? 'creare insieme' : st.goal, toni: st.tone, voci: st.engine, realistica: st.real });
  if (crea) return symLabStart(g);
  await symFrame(g);
  if (g !== sym.gen || !sym.on) return;
  const opens = symShuffle(SYM_OPENS);
  sym.queue = symShuffle(sym.experts.map(e => e.id)).map((id, i) => ({ id, phase: 'apertura', open: opens[i % opens.length] }));
  symRun(g);
}
// i toni scelti (il dibattito a fazioni parte almeno vivace)
function symTone() {
  const T = SYM_TONES[sym.setup.tone] || SYM_TONES.vivace;
  return sym.setup.goal === 'scontro' && T === SYM_TONES.pacato ? SYM_TONES.vivace : T;
}
// legami tra le persone al tavolo: una vecchia ruggine (o due), una stima reciproca, un'abitudine personale per ognuno
function symBonds(ex) {
  const quirks = symShuffle(SYM_QUIRKS.slice());
  ex.forEach((e, i) => { e.rival = []; e.ally = []; e.quirk = quirks[i % quirks.length]; });
  if (ex.length < 2) return;
  const pairs = [];
  for (let a = 0; a < ex.length; a++) for (let b = a + 1; b < ex.length; b++) pairs.push([ex[a], ex[b]]);
  const pacato = symTone() === SYM_TONES.pacato;
  const nRiv = pacato ? (Math.random() < .35 ? 1 : 0) : ex.length >= 5 ? 2 : 1, nAl = ex.length >= 4 ? 1 : 0;
  const used = new Set();
  symShuffle(pairs).forEach(([a, b]) => {
    const k = a.id + '-' + b.id;
    if (used.has(k)) return;
    if (nRiv > ex.filter(e => e.rival.length).length / 2 && !a.rival.length && !b.rival.length) { a.rival.push(b.id); b.rival.push(a.id); used.add(k); }
    else if (nAl > ex.filter(e => e.ally.length).length / 2 && !a.ally.length && !b.ally.length && !a.rival.includes(b.id)) { a.ally.push(b.id); b.ally.push(a.id); used.add(k); }
  });
}
// la persona dietro l'esperto: umore di oggi (e quindi il volto di partenza), un pezzo di vita, un modo di parlare; tutti diversi
function symSouls(ex) {
  const lives = symShuffle(SYM_LIVES), speech = symShuffle(SYM_SPEECH), used = new Set();
  const free = (list) => symShuffle(list).find(m => !used.has(m));
  symShuffle(ex).forEach(e => { e.mood = free(SYM_TEMPER_MOODS[e.temper] || []) || free(Object.keys(SYM_MOODS)) || 'curioso'; used.add(e.mood); });
  ex.forEach((e, i) => {
    e.look = e.mood; e.lookAt = 0; e.saidAt = 0;
    e.speech = speech[i % speech.length];
    e.life = /bambin/.test(e.role) ? '' : lives[i % lives.length];   // una bambina di nove anni non ha un passato da raccontare
  });
}
// come sta adesso, per quello che gli è successo davvero al tavolo: chi lo ha attaccato, difeso o interrotto, da quanto tace
function symAnimo(e) {
  const said = sym.script.filter(l => l.kind === 'exp'), mine = said.map(l => l.id).lastIndexOf(e.id), after = said.slice(mine + 1).slice(-8);
  if (!said.length) return '';
  const names = (key) => [...new Set(after.filter(l => symList(l.meta?.[key]).some(x => x.id === e.id)).map(l => symById(l.id)?.first))].filter(Boolean);
  const against = names('in_disaccordo_con'), pro = names('daccordo_con').filter(n => !against.includes(n)), t = [];
  if (mine >= 0 && said[mine].cut) t.push(`${symById(said[mine].cutBy)?.first || 'qualcuno'} non ti ha lasciato finire`);
  if (against.length) t.push(`${against.join(' e ')} ${against.length > 1 ? 'ti hanno' : 'ti ha'} appena dato torto`);
  if (pro.length) t.push(`${pro.join(' e ')} ${pro.length > 1 ? 'ti hanno' : 'ti ha'} dato ragione, e fa piacere`);
  if (mine >= 0 && after.length >= 6) t.push('è un pezzo che ascolti in silenzio e ti sei tenuto dentro più di una cosa');
  if (e.pub.length > 1 && Math.abs(e.pub[e.pub.length - 1].v - e.pub[0].v) >= 1) t.push('non la pensi più come all\'inizio, e un po\' ti costa ammetterlo');
  return t.length ? `COME STAI ADESSO: ${t.join('; ')}. Reagisci come farebbe una persona con il tuo carattere; non spiegare il tuo stato d'animo, fallo sentire.` : '';
}
// il moderatore: dal tema (o dal nulla) a una tesi precisa, su cui misurare le posizioni
async function symFrame(g) {
  const people = sym.experts.map(e => `${e.name} (${e.role})`).join('; ');
  const sys = 'Sei il moderatore di un simposio tra esperti di discipline diverse. Rispondi SOLO con un oggetto JSON valido, senza altro testo.';
  const ask = `Esperti al tavolo: ${people}.\nObiettivo: ${SYM_GOALS[sym.setup.goal]?.[1] || ''}.\n` +
    (sym.ctx ? '\n' + symCtxBlock() + '\nLa discussione deve riguardare QUESTO documento: domanda e tesi devono nascere da ciò che dice (le sue affermazioni, le sue conclusioni, i suoi punti deboli).\n' : '') +
    (sym.topic ? `${sym.ctx ? 'Domanda del pubblico sul documento' : 'Tema proposto dal pubblico'}: «${sym.topic}».\n` : sym.ctx ? 'Il pubblico non ha fatto una domanda: scegli tu la questione più interessante e discutibile che il documento pone.\n' : 'Il pubblico non ha scelto un tema: scegline tu uno affascinante e controverso, su cui queste discipline abbiano molto da dirsi e possano dividersi.\n') +
    (sym.topic ? 'Prima "tema": il tema o la domanda del pubblico riscritto pulito, in buon italiano: corretti ortografia, accenti, punteggiatura, maiuscole e gli errori tipici della dettatura vocale (parole sentite male, ripetizioni, intercalari), con lo stesso significato, la stessa forma (domanda resta domanda) e più o meno la stessa lunghezza; niente aggiunte. Poi ' : '') +
    'Formula: "titolo" (max 8 parole), "domanda" (la domanda centrale, una frase) e "tesi": un\'affermazione netta e discutibile, in una frase, su cui ogni esperto possa dirsi da -2 (del tutto contrario) a +2 (del tutto d\'accordo). La tesi non deve essere ovvia: deve poter dividere il tavolo. Domanda e tesi scrivile con parole di tutti i giorni, da capire al primo ascolto: frasi corte (la tesi al massimo 20 parole), una sola affermazione, niente termini astratti o da specialisti. NO: «La solitudine radicale non è una condizione anomala ma una possibilità pienamente umana». SÌ: «Una persona può vivere tutta la vita da sola ed essere felice».\n' +
    (sym.topic ? 'Formato: {"tema": "...", "titolo": "...", "domanda": "...", "tesi": "..."}' : 'Formato: {"titolo": "...", "domanda": "...", "tesi": "..."}');
  let j = null;
  try { j = symJson(await symLLM([{ role: 'user', content: ask }], sys, 800 + Math.ceil(sym.topic.length / 2))); } catch (err) { warn('simposio', 'il moderatore non risponde', netMsg(err)); }
  if (g !== sym.gen) return;
  // il tema del pubblico, sistemato dal moderatore (ortografia, punteggiatura, errori di dettatura): vale nel simposio,
  // nel verbale e nel PDF, e resta nel riquadro dell'impostazione per la prossima volta
  const fixed = String(j?.tema || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
  if (sym.topic && fixed && fixed !== sym.topic && fixed.length >= Math.min(8, sym.topic.length / 2) && fixed.length <= sym.topic.length * 1.6 + 40) {
    dbg('simposio', 'tema sistemato dal moderatore', { prima: sym.topic, dopo: fixed });
    if (String(sym.setup.topic || '').trim() === sym.topic) { sym.setup.topic = fixed; symSave(); if (symEl('symTopic')) symEl('symTopic').value = fixed; }
    sym.topic = fixed;
  }
  sym.title = String(j?.titolo || sym.topic || sym.ctxName || 'Simposio').slice(0, 90);
  sym.question = String(j?.domanda || sym.topic || '').slice(0, 400);
  sym.thesis = String(j?.tesi || sym.topic || 'Il tema in discussione').slice(0, 300);
  symEl('symThesis').innerHTML = `<span>«${symEsc(sym.thesis)}»</span>${sym.ctx ? `<small class="sym-ctxtag">Sul documento: ${symEsc(sym.ctxName || 'testo')}</small>` : ''}`;
  symEl('symMeetTitle').textContent = sym.title; symEl('symMeetTitle').title = 'Tesi: «' + sym.thesis + '»';
  const mod = { kind: 'mod', text: `${sym.topic ? `Dal pubblico: «${sym.topic}». ` : ''}${sym.ctx ? `Discutiamo il documento «${sym.ctxName || 'testo'}». ` : ''}${sym.question ? sym.question + ' ' : ''}Tesi in esame: «${sym.thesis}».`, uid: ++sym.uid };
  sym.log.push(mod); sym.script.push(mod);
  symRenderLog(); symFrase('Tesi in esame', `«${sym.thesis}»`);   // finché non parla il primo
}

/* ---------- il modello ---------- */
async function symLLM(messages, system, maxTokens, ctrl = new AbortController(), prov = sym.mainProv) {
  sym.ctrl.add(ctrl);
  const model = symSymModel(prov || S.preset);   // anche moderatore e osservatore: il modello del simposio
  try { return await callLLM(messages, { system, maxTokens, signal: ctrl.signal, prov: prov || undefined, model: model || undefined }); }
  finally { sym.ctrl.delete(ctrl); }
}
function symAbortAll() { sym.ctrl.forEach(c => { try { c.abort(); } catch {} }); sym.ctrl.clear(); sym.pend.clear(); }
function symJson(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  const raw = s.slice(a, b + 1);
  try { return JSON.parse(raw); } catch {}
  try { return JSON.parse(raw.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')); } catch { return null; }
}
// JSON troncato (il modello ha finito le parole a metà): si tiene tutto fino all'ultimo elemento completo e si chiudono le parentesi
function symJsonRepair(text) {
  const s = String(text || ''), a = s.indexOf('{'); if (a < 0) return null;
  const st = []; let inStr = false, esc = false, cut = -1, cutSt = [];
  for (let k = a; k < s.length; k++) {
    const ch = s[k];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') st.push(ch === '{' ? '}' : ']');
    else if (ch === '}' || ch === ']') { st.pop(); if (!st.length) return symJson(s.slice(a, k + 1)); cut = k + 1; cutSt = st.slice(); }
    else if (ch === ',') { cut = k; cutSt = st.slice(); }
  }
  if (cut < 0) return null;
  try { return JSON.parse(s.slice(a, cut).replace(/,\s*$/, '') + cutSt.reverse().join('')); } catch { return null; }
}
const symRxEsc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const symById = (id) => sym.experts.find(e => e.id === id);
// "Elena", "Ferri", "la psicologa" → l'esperto
function symFind(name) {
  const n = symNorm(name); if (!n) return null;
  return sym.experts.find(e => symNorm(e.name) === n) || sym.experts.find(e => n.split(' ').includes(symNorm(e.first)))
    || sym.experts.find(e => symNorm(e.name).split(' ').some(p => p.length > 2 && n.includes(p))) || sym.experts.find(e => n.includes(symNorm(e.role))) || null;
}
const symList = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(/[,;]| e /) : []).map(symFind).filter(Boolean);
const symNum = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? clamp(Math.round(x * 2) / 2, -2, 2) : null; };

function symPhaseText(spec) {
  const max = sym.max >= 999 ? 0 : sym.max;
  const v = symById(spec.victim);
  if (spec.phase === 'apertura') return 'GIRO DI APERTURA: esponi la tua posizione sulla tesi dal punto di vista della tua disciplina, con un argomento forte e un esempio concreto: alla fine dev\'essere chiaro a tutti se sei a favore o contro, e perché. Se qualcuno ha già parlato, puoi già prendere le distanze o dargli ragione. Niente formule di rito («grazie per l\'invito»): entra subito nel merito.' + (spec.open ? ` IL TUO MODO DI PRENDERE LA PAROLA: ${spec.open}. Il primo tag [emo] rispecchi il tuo umore di oggi.` : '');
  if (spec.phase === 'chiusura') {
    const goal = !spec.first ? '' : sym.setup.goal === 'consenso' ? ' Se vi siete trovati d\'accordo su qualcosa dillo, con parole tue; se no, dillo lo stesso. Per questo puoi arrivare a 45 parole.'
      : sym.setup.goal === 'problema' ? ' Di\' anche quale soluzione proveresti per prima, detta come a voce. Per questo puoi arrivare a 45 parole.' : '';
    return `LA DISCUSSIONE STA FINENDO, da sola, come tra persone vere: qualcuno parla ancora, qualcuno no. TU: ${(SYM_ENDS[spec.end] || SYM_ENDS.replica)(symById(spec.target)?.first)}${goal}\n` +
      'Non è un discorso di chiusura: niente bilanci, morali, riassunti della tua posizione o ringraziamenti di rito, e niente frasi da convegno come «mi porto via», «porto a casa», «questo confronto», «in conclusione», «è stato un piacere». ' +
      'Se qualcuno ha già salutato o chiuso in un certo modo, non rifarlo uguale.';
  }
  if (spec.phase === 'taglio') return `INTERROMPI ${v?.first || 'chi parla'}: sta ancora parlando (l'ultimo intervento è rimasto a metà) e tu non ce la fai ad aspettare. Gli parli sopra come in una discussione accesa tra persone vere: attacca con «No, no, aspetta…», «Scusa ma…», «Ma no!», «Fermati un attimo…» o simili, chiamalo per nome e di\' la tua con foga: una sola obiezione, che si capisca al volo. LUNGHEZZA: tra 12 e 35 parole.`;
  if (spec.phase === 'tagliato') return `${symById(spec.cutter)?.first || 'Qualcuno'} ti ha appena interrotto mentre parlavi. Stavi per dire: «${spec.rest || '…'}». Reagisci come una persona vera: fagli notare che non ti ha lasciato finire («Fammi finire!», «Scusa, non avevo finito…») o rispondi a tono, poi di' in breve, dall'inizio, che cosa volevi dire: chi ascolta ha sentito solo metà della frase.`;
  const late = max && sym.decided >= max * .7;
  const move = !spec.human && SYM_MOVES[spec.move] ? SYM_MOVES[spec.move](symById(spec.target)?.first) : '';
  return (late ? 'VERSO LA FINE: cercate il nocciolo della questione; si possono formare posizioni comuni o restare divisi, ma senza ripetervi. ' : 'DIBATTITO: ') +
    'reagisci a quello che è stato detto (non per forza all\'ultimo intervento) e porta UNA cosa nuova, una sola: un argomento, un dato, un caso, un\'esperienza.' +
    (move ? `\nIN QUESTO INTERVENTO: ${move}` : ' Puoi anche cominciare con una reazione a caldo.') +
    (spec.size === 'corta' && spec.move !== 'secca' ? '\nQUESTA VOLTA SII BREVE: due frasi al massimo.' : spec.size === 'lunga' ? '\nQUESTA VOLTA PUOI PRENDERTI UN PO\' PIÙ DI SPAZIO DEL SOLITO.' : '');
}
// il clima del tavolo, detto a chi parla: quanto è calda la discussione e con chi ha già litigato
function symClimaText(spec) {
  const e = symById(spec.id), h = sym.heat || 0;
  if (!e) return '';
  const foes = sym.experts.filter(x => x.id !== e?.id && (sym.rel[e.id < x.id ? `${e.id}-${x.id}` : `${x.id}-${e.id}`] || 0) <= -1.5).map(x => x.first);
  let t = h < .3 ? 'CLIMA: abbastanza disteso.' : h < .6 ? 'CLIMA: si sta scaldando; ci sono tensioni nell\'aria.'
    : h < .85 ? 'CLIMA: ACCESO. I nervi sono tesi: reagisci di pancia, ribatti a tono, puoi mostrarti irritato o punto sul vivo.'
    : 'CLIMA: INFUOCATO. Vi state scontrando duramente: alzi i toni, ti scaldi, non molli; ma niente insulti personali né volgarità.';
  if (foes.length) t += ` Tu e ${foes.join(' e ')} vi siete già scontrati più volte.`;
  return t;
}
function symPrompt(e) {
  const others = sym.experts.filter(x => x.id !== e.id).map(x => `${x.name} (${x.role})`).join('; ');
  return `Sei ${e.name}, ${e.role}. Partecipi a un SIMPOSIO: una tavola rotonda a voce tra esperti di discipline diverse, mentre un pubblico umano ascolta.\n` +
    `LA TUA DISCIPLINA: ragiona davvero da ${e.role}: porta quello che si sa nel tuo campo (casi, dati, esperimenti, storie: veri, mai inventati) e raccontalo a chi non ne sa niente; la tua lente: ${e.lens}.\n` +
    `IL TUO TEMPERAMENTO: ${e.temperText}.\n` +
    (e.quirk ? `UNA TUA ABITUDINE: ${e.quirk}.\n` : '') +
    (e.mood ? `IL TUO UMORE OGGI: ${SYM_MOODS[e.mood]}. Può cambiare, a seconda di come ti trattano e di cosa senti.\n` : '') +
    (e.life ? `UN PEZZO DELLA TUA VITA: ${e.life}. Gli altri non lo sanno: ti influenza, ma parlane al massimo una volta e solo se viene naturale.\n` : '') +
    (e.speech ? `COME PARLI TU: ${e.speech}. Si deve capire che sei tu anche senza leggere il nome.\n` : '') +
    `GLI ALTRI AL TAVOLO: ${others}.\n` +
    (e.rival || []).map(id => symById(id)).filter(Boolean).map(r => `CON ${r.name.toUpperCase()} C'È UNA VECCHIA RUGGINE: vi siete già scontrati in passato (a convegni, sui giornali) e non vi risparmiate frecciatine; ti costa dar${r.g === 'f' ? 'le' : 'gli'} ragione, anche se a volte devi.\n`).join('') +
    (e.ally || []).map(id => symById(id)).filter(Boolean).map(a => `CON ${a.name.toUpperCase()} C'È STIMA RECIPROCA (vi conoscete da anni), ma non per questo vi date sempre ragione: tra amici ci si dice anche le cose in faccia.\n`).join('') +
    `OBIETTIVO DEL SIMPOSIO: ${SYM_GOALS[sym.setup.goal]?.[1] || SYM_GOALS.libera[1]}.\n` +
    (sym.ctx ? symCtxBlock() + `IL DOCUMENTO È LA BASE DELLA DISCUSSIONE: parti da ciò che dice davvero, richiama passaggi precisi (anche con brevi citazioni), distingui ciò che il documento afferma dalle tue opinioni ` +
      `e non attribuirgli cose che non dice; leggilo con gli occhi della tua disciplina: cosa ti convince, cosa manca, cosa è sbagliato.\n` : '') +
    `${SYM_CLEAR}\n` +
    `COME PARLARE: come una persona vera in un dibattito dal vivo, non come un testo scritto: parole di tutti i giorni, frasi di lunghezza diversa, ogni tanto un intercalare («guarda», «cioè», «aspetta»), ` +
    `un'esitazione o un'autocorrezione, ironia, reazioni di pancia. Chiama gli altri per nome di battesimo. ` +
    `Non sei un assistente: non essere accomodante per forza, non riassumere tutto, non ripetere cose già dette. Puoi allearti con qualcuno, contraddire, provocare, ` +
    `e puoi cambiare idea, ma solo se un argomento ti ha convinto davvero (e allora dillo). Niente markdown, elenchi o emoji.\n` +
    `SII IMPREVEDIBILE IN QUELLO CHE PENSI E IN COME REAGISCI, MAI DIFFICILE DA SEGUIRE: niente schema fisso. Non cominciare sempre nominando chi ha parlato prima, non usare sempre il «hai ragione, però…», non chiudere sempre con una domanda, ` +
    `non dire «dal punto di vista della mia disciplina» né «è una domanda complessa». A volte rispondi a una sola frase precisa, a volte cambi strada, a volte sei brusco, a volte parti da un racconto. ` +
    `Hai un ego e un orgoglio: se ti attaccano ti difendi, se ti sminuiscono ti offendi, se ti convincono lo ammetti a denti stretti; puoi esagerare, essere ingiusto e poi correggerti.\n` +
    `${symTone()[3]}\n` +
    `LUNGHEZZA: ${SYM_LEN[sym.setup.len]?.[0] || SYM_LEN.media[0]}, salvo diversa indicazione.\n` +
    `FORMATO DELLA RISPOSTA:\n[emo:EMOZIONE] e poi il tuo intervento parlato (EMOZIONE tra: ${SYM_EMOS.join(', ')}; puoi cambiarla a metà con un altro tag).\n` +
    `Poi, su una riga a parte, la tua scheda per l'osservatore, che il pubblico non sente:\n` +
    `META {"posizione": numero da -2 a 2 (quanto il tuo intervento sostiene la tesi), "convinzione": numero da -2 a 2 (cosa pensi davvero, in privato: può essere diverso), ` +
    `"daccordo_con": ["Nome"], "in_disaccordo_con": ["Nome"], "idea": "l'idea nuova che porti, detta in parole semplici, max 10 parole, o vuoto", "ripresa_da": "Nome di chi ha avuto l'idea che riprendi o sviluppi, o vuoto", ` +
    `"cambio_idea": true o false, "pensiero": "quello che hai pensato davvero mentre parlava chi ti ha preceduto (o che pensi adesso) e non dici ad alta voce, in prima persona, chiaro anche per chi non è del mestiere, max 20 parole", "prossimo": "Nome di chi chiami in causa, o vuoto"}\n` +
    `I numeri della scheda sono solo per l'osservatore: quando parli non dire mai punteggi o numeri di posizione («sono a +1», «-2»); schierati come una persona vera, con le tue ragioni e le tue sfumature.`;
}
// la discussione già decisa (detta o in arrivo): è quella che conosce chi parla dopo
function symTranscript(maxItems = 14, list = sym.script) {
  const items = list.filter(l => l.kind !== 'mod');
  const head = items.length > maxItems ? `(… ${items.length - maxItems} interventi prima, vedi la sintesi)\n` : '';
  return head + items.slice(-maxItems).map(l => l.kind === 'human' ? `[UN UMANO DEL PUBBLICO]: ${l.text}`
    : `${symById(l.id)?.name} (${symById(l.id)?.role})${l.cut ? ' [interrotto]' : ''}: ${l.text}`).join('\n\n');
}
function symAsk(spec) {
  const max = sym.max >= 999 ? 'senza limite' : `circa ${sym.max}`;
  let s = `TEMA: ${sym.title}${sym.question ? ' — ' + sym.question : ''}\nTESI IN ESAME: «${sym.thesis}» (-2 = del tutto contrario, 0 = incerto, +2 = del tutto d'accordo)\n`;
  // un tema lungo (con dettagli, casi, vincoli) non sta nel titolo e nella domanda: chi parla lo legge per intero
  if (sym.topic.length > 160) s += `IL TEMA COME L'HA POSTO IL PUBBLICO (tienine conto, dettagli compresi): «${sym.topic}»\n`;
  if (sym.summary) s += `\nSINTESI DELLA DISCUSSIONE FINORA (dall'osservatore): ${sym.summary}\n`;
  const tr = symTranscript();
  s += tr ? `\nGLI ULTIMI INTERVENTI:\n${tr}\n` : '\nNessuno ha ancora parlato: apri tu.\n';
  s += `\nORA TOCCA A TE (intervento ${sym.decided + 1}, ${max} in tutto). ${symPhaseText(spec)}`;
  if (spec.phase !== 'apertura') s += `\n${symClimaText(spec)}`;
  { const a = symAnimo(symById(spec.id)); if (a) s += `\n${a}`; }
  // come hanno cominciato gli ultimi: chi parla adesso deve attaccare in un altro modo
  const opens = sym.script.filter(l => l.kind === 'exp' && l.text).slice(-5).map(l => l.text.split(/\s+/).slice(0, 4).join(' '));
  if (opens.length >= 2) s += `\nGLI ULTIMI HANNO COMINCIATO COSÌ: ${opens.map(o => `«${o}…»`).join(', ')}. Tu comincia in un altro modo, con parole e struttura diverse.`;
  // il pubblico conta più degli altri esperti: la sua richiesta si esegue davvero, per prima
  if (spec.human) s += `\n\n⚠️ PRIORITÀ ASSOLUTA — IL PUBBLICO HA APPENA DETTO: «${spec.human}».\nÈ la persona per cui si tiene il simposio: quello che chiede va fatto, non commentato. Comincia proprio da lì: se è una domanda rispondi in modo diretto e concreto; se chiede di fare qualcosa (cambiare argomento, fare esempi, essere più brevi o più semplici, prendere posizione, votare, riassumere, approfondire un punto, rivolgersi a qualcuno) fallo in questo intervento, senza girarci intorno e senza tornare subito al tuo discorso di prima. Non ignorarla, non sminuirla, non rimandarla.`;
  const asks = (sym.humanAsks || []).filter(a => a.text !== spec.human).slice(-3);
  if (asks.length) s += `\nRICHIESTE DEL PUBBLICO ANCORA VALIDE (rispettale per tutto il resto della discussione, se riguardano il tema, il modo di parlare o cosa fare): ${asks.map(a => `«${a.text}»`).join('; ')}.`;
  if (sym.resumedAt >= 0 && sym.decided - sym.resumedAt < 3) s += '\nLA DISCUSSIONE SEMBRAVA FINITA, MA IL PUBBLICO VUOLE SENTIRVI ANCORA: riprendete con naturalezza, senza salutare di nuovo e senza ricominciare da capo. Riparti da qualcosa rimasto in sospeso, o porta un lato della questione che nessuno ha ancora toccato.';
  if (spec.callerId >= 0 && symById(spec.callerId)) s += `\n${symById(spec.callerId).first} ti ha chiamato in causa: rispondigli.`;
  if (spec.phase !== 'chiusura') s += `\n\n${SYM_CLEAR_LAST}`;
  return s;
}
// la risposta del modello: frasi con la loro emozione, più la scheda META
// Il modello non sempre mette la scheda su una riga a parte: a volte la scrive in fondo alla stessa frase («…metodo. META {…}»),
// in un blocco ```json, in grassetto, troncata (risposta tagliata dal limite di lunghezza) o due volte. Tutto ciò che parte
// dalla scheda è fuori dal parlato: se restasse nel testo verrebbe letto ad alta voce, e finendo nella trascrizione che
// ricevono gli altri esperti verrebbe imitato e ripetuto da loro.
const SYM_META_RX = [/\bMETA\b/, /\bmeta\s*[:=]?\s*(?:```\w*\s*)?\{/i, /```\s*(?:json)?\s*\{/i, /\{\s*"(?:posizione|convinzione|daccordo_con|in_disaccordo_con|idea|pensiero|prossimo)"/i,
  /\(?\b(?:la mia |ecco la )?scheda (?:per l'osservatore|segreta|nascosta|per l osservatore)\b/i];
function symMetaAt(text) {
  let at = -1;
  for (const r of SYM_META_RX) { const m = text.match(r); if (m && (at < 0 || m.index < at)) at = m.index; }
  return at;
}
// il primo oggetto JSON completo da i in poi (graffe bilanciate, stringhe comprese); null se è troncato
function symJsonFrom(text, i) {
  const a = text.indexOf('{', i); if (a < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let k = a; k < text.length; k++) {
    const ch = text[k];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"' || ch === '”') inStr = false; continue; }
    if (ch === '"' || ch === '“') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return { json: text.slice(a, k + 1), end: k + 1 };
  }
  return null;
}
function symParse(raw, who) {
  let text = String(raw || ''), meta = null;
  const at = symMetaAt(text);
  if (at >= 0) {
    const j = symJsonFrom(text, at);
    if (j) meta = symJson(j.json);
    const before = text.slice(0, at), after = j ? text.slice(j.end) : '';
    // di solito la scheda è in fondo; se il modello l'ha messa all'inizio, il parlato è quello che segue
    text = before.replace(/[\s*_`(]+$/, '').trim() || (symMetaAt(after) >= 0 ? after.slice(0, symMetaAt(after)) : after);
  }
  text = text.replace(/\{[^{}]*"[^"{}]+"\s*:[^{}]*\}?/g, ' ')   // resti di JSON sfuggiti
    .replace(/[*_#`>]/g, '').trim();
  // a volte il modello si presenta come nella trascrizione: «Elena Ferri (psicologa): …»
  if (who) text = text.replace(new RegExp(`^\\s*(?:${symRxEsc(who.name)}|${symRxEsc(who.first)})(?:\\s*\\([^)]{0,40}\\))?\\s*:\\s*`, 'i'), '');
  const parts = []; let emo = 'sereno';
  const re = /\[emo:\s*([a-zàèéìòù]+)(?::[^\]]*)?\]/gi; let last = 0, mm;
  const pushText = (t) => { t = t.replace(/\[[^\]]{1,30}\]/g, ' ').replace(/\s+/g, ' ').trim(); if (t) parts.push({ emo, text: t }); };
  while ((mm = re.exec(text))) { pushText(text.slice(last, mm.index)); emo = SYM_EMOS.includes(mm[1].toLowerCase()) ? mm[1].toLowerCase() : emo; last = re.lastIndex; }
  pushText(text.slice(last));
  const sents = [];
  parts.forEach(p => (p.text.match(/[^.!?…]+[.!?…]+["»”]?|[^.!?…]+$/g) || [p.text]).forEach(t => { t = t.trim(); if (t) sents.push({ emo: p.emo, text: t }); }));
  return { sents, text: sents.map(p => p.text).join(' '), meta: meta || {} };
}

/* ---------- la regia: scrivere, decidere e preparare gli interventi in anticipo ----------
   g = un intervento in lavorazione: il modello lo scrive (g.p), poi, quando chi parla prima ha cominciato (g.gate),
   symPrepare lo mette nel copione, decide chi viene dopo (anche: chi lo interrompe e dove), prepara la voce e fa
   partire la scrittura del successivo. Un intervento del pubblico rende vecchio tutto ciò che non è ancora stato detto. */
function symGen(spec, gate = Promise.resolve()) {
  const e = symById(spec.id), g = { spec, gate, hs: sym.humanSeq, ctrl: new AbortController(), next: null, seq: ++sym.uid };
  sym.pend.add(g);
  g.p = (async () => {
    let lastErr = null;
    for (let k = 0; k < 2; k++) {
      try {
        const raw = await symLLM([{ role: 'user', content: symAsk(spec) }], symPrompt(e), spec.phase === 'taglio' ? 300 : Math.round((SYM_LEN[sym.setup.len]?.[1] || 520) * (spec.size === 'lunga' ? 1.35 : 1)), g.ctrl, e.prov || sym.mainProv);
        const r = symParse(raw, e);
        if (r.text) return r;
        lastErr = new Error('risposta vuota');
      } catch (err) {
        if (err?.name === 'AbortError' || g.ctrl.signal.aborted) throw err;
        lastErr = err;
        // il fornitore di questo esperto non si può usare (chiave, crediti, modello): passa all'altro, una volta sola
        const other = errKind(err) === 'config' && e.prov && !e.provWas && symProvs().find(p => p !== e.prov);
        if (other) {
          warn('simposio', `${symProvLbl(e.prov)} non risponde per ${e.first}: passo a ${symProvLbl(other)}`, netMsg(err));
          toast(`${symProvLbl(e.prov)} non risponde (${netMsg(err)}): ${e.first} continua con ${symProvLbl(other)}.`);
          sym.experts.filter(x => x.prov === e.prov).forEach(x => { x.provWas = x.prov; x.prov = other; });
          k--;   // il tentativo con l'altro fornitore non conta
        }
      }
    }
    throw lastErr || new Error('il modello non risponde');
  })();
  g.ready = g.p.then(r => symPrepare(g, r));
  g.p.catch(() => {}); g.ready.catch(() => {});
  return g;
}
const symStale = (g) => !g || g.ctrl.signal.aborted || g.hs !== sym.humanSeq;
async function symPrepare(g, r) {
  await g.gate;
  if (symStale(g) || !sym.on) return null;
  sym.pend.delete(g);
  const e = symById(g.spec.id);
  const item = { kind: 'exp', id: e.id, sents: r.sents, text: r.text, meta: r.meta, phase: g.spec.phase, spec: g.spec, uid: ++sym.uid, bc: [], bcDone: [] };
  let started; item.started = new Promise(res => started = res); item.start = started;
  sym.script.push(item); sym.decided++;
  e.lastTurn = sym.decided;
  if (g.spec.move) (sym.moves ||= []).push(g.spec.move);
  symHeat(e, r, g.spec);
  // al limite di interventi (meno le ultime battute, in numero deciso all'inizio) la discussione comincia a spegnersi
  const max = sym.max >= 999 ? Infinity : sym.max;
  if (!sym.closing && sym.decided >= max - sym.finals && !sym.queue.some(q => q.phase === 'apertura')) symBeginClosing(e.id);
  const nextSpec = sym.closing && !sym.queue.length ? null : symPickNext(g.spec, r.meta, item);
  if (!nextSpec) item.last = true;
  symVoicePrep(item, nextSpec);
  if (nextSpec) g.next = symGen(nextSpec, item.started);
  symRenderGallery();   // chi parlerà dopo alza la mano
  return item;
}
// la temperatura della discussione: sale con disaccordi, interruzioni, attacchi e rabbia; scende piano verso quella dei toni scelti
function symHeat(e, r, spec) {
  const [, base, cap] = symTone();
  let h = sym.heat ?? base;
  h += (base - h) * .2;
  const contra = symList(r.meta?.in_disaccordo_con).filter(x => x.id !== e.id).length;
  h += contra ? .05 + (contra > 1 ? .02 : 0) : 0;
  if (spec.phase === 'taglio' || spec.phase === 'tagliato') h += .06;
  if (['sbotto', 'attacco', 'provocazione'].includes(spec.move)) h += .07;
  if (r.sents.some(x => x.emo === 'arrabbiato')) h += .08;
  if (e.temper === 'mediatore' || spec.move === 'concessione') h -= .06;
  if (!contra && symList(r.meta?.daccordo_con).length) h -= .03;
  sym.heat = clamp(h, 0, cap);
}
// chi parla dopo; se è il caso, decide anche che interromperà chi sta parlando (item.cut)
function symPickNext(prev, meta, item) {
  if (sym.queue.length) return { ...sym.queue.shift(), human: sym.humanNote };
  if (sym.forceNext >= 0 && sym.forceNext !== prev?.id) { const id = sym.forceNext; sym.forceNext = -1; return { id, phase: 'dibattito', human: sym.humanNote }; }
  // chi è stato interrotto di solito protesta e riprende il punto
  if (prev?.phase === 'taglio' && prev.victim >= 0 && Math.random() < .75) {
    const v = sym.script.slice().reverse().find(x => x.kind === 'exp' && x.id === prev.victim && x.cut);
    return { id: prev.victim, phase: 'tagliato', cutter: prev.id, rest: v?.rest || '' };
  }
  const called = symFind(meta?.prossimo), contra = symList(meta?.in_disaccordo_con).map(x => x.id), pro = symList(meta?.daccordo_con).map(x => x.id);
  const ids = sym.experts.map(e => e.id).filter(id => id !== prev?.id);
  const heat = sym.heat || 0;
  const w = ids.map(id => {
    const e = symById(id), wait = sym.decided - e.lastTurn;
    // più si scalda, meno si rispettano i turni: parla chi è chiamato in causa o attaccato (botta e risposta)
    let x = (1 + Math.min(8, wait) * .55 * (1 - heat * .5)) * e.talk;
    if (called?.id === id) x += 5;
    if (prev?.target === id && ['attacco', 'sbotto', 'domanda', 'secca'].includes(prev.move)) x += 3 + heat * 4;
    if ((symById(prev?.id)?.rival || []).includes(id)) x += .8 + heat * 1.5;
    if (contra.includes(id)) x += 2.5 + heat * 1.5;
    if (pro.includes(id)) x += .6;
    if (e.spoke === 0 && e.lastTurn < 0) x += 3;
    return Math.max(.1, x);
  });
  let r = Math.random() * w.reduce((a, b) => a + b, 0), pickId = ids[ids.length - 1];
  for (let i = 0; i < ids.length; i++) { r -= w[i]; if (r <= 0) { pickId = ids[i]; break; } }
  const B = symById(pickId);
  // interruzione: dipende dal temperamento di chi vuole parlare, da quanto è stato contraddetto, da quanto è lungo l'intervento
  if (item && sym.setup.real && item.phase === 'dibattito' && item.sents.length >= 3 && sym.decided - sym.lastCut >= (heat > .9 ? 2 : 3)) {
    let p = .08 + heat * .27;
    if ((B.rival || []).includes(item.id)) p += .1;
    if (['polemico', 'ambizioso', 'entusiasta'].includes(B.temper)) p += .2;
    if (B.temper === 'dogmatico' || B.temper === 'ironico') p += .08;
    if (['timido', 'mediatore', 'conformista', 'metodico'].includes(B.temper)) p -= .14;
    if (contra.includes(B.id)) p += .15;
    const a = symNum(meta?.posizione), b = symCurPub(B);
    if (a != null && b != null && Math.abs(a - b) >= 2) p += .1;
    if (Math.random() < p) {
      // si taglia dopo almeno due frasi intere, se ce ne sono abbastanza: prima l'idea, poi l'interruzione
      const lo = item.sents.length >= 4 ? 2 : 1, si = lo + Math.floor(Math.random() * (item.sents.length - 1 - lo));
      const nw = item.sents[si].text.split(/\s+/).length;
      item.cut = { si, words: clamp(3 + Math.floor(Math.random() * 4), 2, Math.max(2, nw - 1)) };
      item.cutBy = B.id; sym.lastCut = sym.decided;
      return { id: B.id, phase: 'taglio', victim: item.id };
    }
  }
  return symMove({ id: B.id, phase: 'dibattito', callerId: called?.id === B.id ? prev.id : -1 }, prev, meta);
}
// la mossa di questo intervento (e quanto sarà lungo): pesata su temperamento, clima e su cosa è appena successo
function symMove(spec, prev, meta) {
  const B = symById(spec.id), T = B.temper, heat = sym.heat || 0, pacato = symTone() === SYM_TONES.pacato;
  const riv = B.rival || [], ally = B.ally || [];
  const relOf = (x) => sym.rel[B.id < x.id ? `${B.id}-${x.id}` : `${x.id}-${B.id}`] || 0;
  const others = sym.experts.filter(x => x.id !== B.id);
  const last = symById(prev?.id);
  const lastP = symCurPub(last), myP = symCurPub(B);
  // contro chi: l'ultimo che ha parlato se la pensa diversamente, se no un rivale o chi lo ha contraddetto
  const foe = (last && last.id !== B.id && (lastP == null || myP == null || Math.abs(lastP - myP) >= 1.5 || riv.includes(last.id)) ? last : null)
    || others.find(x => riv.includes(x.id)) || others.sort((a, b) => relOf(a) - relOf(b))[0] || last;
  // chi è appena stato attaccato (dall'ultimo che ha parlato), per difenderlo
  const hit = last ? symList(meta?.in_disaccordo_con).find(x => x.id !== B.id && x.id !== last.id) : null;
  const has = (...t) => t.includes(T);
  const W = {
    libero: 2,
    secca: .6 + heat * 1.6 + (has('timido', 'ironico') ? .5 : 0),
    attacco: .3 + heat * 1.8 + (has('polemico', 'dogmatico', 'ambizioso') ? .8 : 0) - (has('mediatore', 'timido') ? .3 : 0),
    aneddoto: .9 + (has('entusiasta', 'visionario') ? .3 : 0),
    domanda: .8 + (has('scettico') ? .6 : 0),
    concessione: .7 + (has('mediatore', 'conformista') ? .7 : 0) - heat * .3,
    dubbio: .5 + (has('scettico', 'metodico') ? .5 : 0) - heat * .2,
    provocazione: .4 + heat * .6 + (has('visionario', 'ironico', 'ambizioso') ? .6 : 0),
    difesa: hit ? .5 + (has('mediatore') ? .8 : 0) + (ally.includes(hit.id) ? 1.2 : 0) : 0,
    ripescaggio: sym.decided >= 6 ? .5 + (has('metodico') ? .4 : 0) : 0,
    battuta: .5 + (has('ironico') ? 1.2 : 0),
    sbotto: heat > .45 ? (heat - .4) * 3 + (has('polemico', 'dogmatico', 'entusiasta') ? .6 : 0) - (has('mediatore', 'timido') ? .5 : 0) : 0,
    deviazione: .5 + (has('visionario') ? .6 : 0),
    personale: .6
  };
  if (pacato) { W.sbotto = 0; W.attacco *= .5; W.provocazione *= .6; }
  if (sym.setup.goal === 'brainstorm') { W.attacco *= .4; W.sbotto *= .3; W.provocazione += .5; W.deviazione += .5; }
  // niente mosse ripetute a breve distanza (a parte «libero»)
  (sym.moves || []).slice(-3).forEach(m => { if (m !== 'libero' && W[m]) W[m] *= .15; });
  const keys = Object.keys(W).filter(k => W[k] > 0);
  let r = Math.random() * keys.reduce((a, k) => a + W[k], 0), move = 'libero';
  for (const k of keys) { r -= W[k]; if (r <= 0) { move = k; break; } }
  const target = move === 'difesa' ? hit : ['attacco', 'sbotto', 'domanda', 'secca', 'concessione'].includes(move) ? (move === 'concessione' ? last || foe : foe) : null;
  const q = Math.random();
  const size = move === 'secca' ? 'corta' : ['aneddoto', 'deviazione'].includes(move) ? (q < .45 ? 'lunga' : '') : q < .15 + heat * .15 ? 'corta' : q > .88 ? 'lunga' : '';
  return { ...spec, move, target: target && target.id !== B.id ? target.id : -1, size };
}
// prepara la voce: frasi davvero dette (taglio compreso), audio cloud in anticipo, commenti di chi ascolta
function symVoicePrep(item, nextSpec) {
  const e = symById(item.id), B = item.cut ? symById(item.cutBy) : null;
  let say = item.sents.slice(), over = '';
  if (item.cut) {
    const s = item.sents[item.cut.si], w = s.text.split(/\s+/);
    over = w.slice(item.cut.words, item.cut.words + 8).join(' ');
    say = [...item.sents.slice(0, item.cut.si), { emo: s.emo, text: w.slice(0, item.cut.words).join(' '), frag: true }];
    item.rest = [w.slice(item.cut.words).join(' '), ...item.sents.slice(item.cut.si + 1).map(x => x.text)].join(' ').slice(0, 400);
    item.text = say.map(x => x.text).join(' ') + '…';
  }
  item.say = say; item.over = over;
  // sovrapposizione: possibile se almeno uno dei due non usa la voce del dispositivo (il browser ne suona una alla volta)
  item.overlap = !!B && (e.eng !== 'device' || B.eng !== 'device') && e.eng !== 'mute';
  const sayText = say.map(x => x.text).join(' ');
  item.jobText = item.overlap && e.eng !== 'device' ? sayText + ' ' + over : sayText;
  item.sayLen = sayText.length;
  item.job = symJob(e, item.jobText, say[0]?.emo);
  // commenti di chi ascolta: al massimo due per intervento, tra una frase e l'altra
  if (sym.setup.real && item.phase !== 'apertura' && say.length >= 2) {
    const pos = symNum(item.meta?.posizione);
    const lim = item.cut ? item.cut.si : say.length - 1;
    for (let i = 0; i < lim && item.bc.length < 2; i++) {
      if (Math.random() > .15 + (sym.heat || 0) * .25) continue;
      const cands = sym.experts.filter(x => x.id !== e.id && x.id !== nextSpec?.id && !item.bc.some(b => b.id === x.id));
      if (!cands.length) break;
      const L = cands.sort(() => Math.random() - .5).sort((a, b) => b.talk - a.talk)[Math.floor(Math.random() * Math.min(3, cands.length))];
      const lp = symCurPub(L);
      const kind = pos == null || lp == null ? (Math.random() < .5 ? 'boh' : 'si') : Math.abs(pos - lp) <= 1 ? 'si' : Math.abs(pos - lp) >= 2 ? 'no' : 'boh';
      let text = symRand(SYM_BC[kind === 'no' && (sym.heat || 0) > .55 && Math.random() < .6 ? 'fuoco' : kind]);
      if (kind === 'si' && Math.random() < .3) text = e.g === 'f' ? 'Brava!' : 'Bravo!';
      const b = { at: i, id: L.id, text, kind, emo: kind === 'si' ? 'felice' : kind === 'no' ? 'scettico' : 'pensieroso' };
      // la voce del commento: cloud (si sovrappone) se possibile, tranne Gemini (poche richieste); altrimenti dispositivo
      if (L.eng !== 'device' && L.eng !== 'gemini' && L.eng !== 'mute') b.job = symJob(L, text, b.emo);
      item.bc.push(b);
    }
  }
}
// quanti dicono ancora qualcosa alla fine: mai per forza tutti, ogni volta un numero diverso (in due: uno o entrambi)
function symFinalsCount(n) {
  return n <= 2 ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * Math.min(3, n - 2));
}
// quando si chiude: qualcuno dice ancora qualcosa, ognuno a modo suo; gli altri restano zitti.
// lastId = chi ha appena parlato (non attacca lui, sarebbe un monologo)
function symBeginClosing(lastId = -1) {
  if (sym.closing || !sym.on) return;
  sym.closing = true;
  // più facile che parlino i loquaci; chi non ha ancora mai parlato ha la precedenza
  const ids = sym.experts.map(e => ({ id: e.id, k: (e.spoke || e.id === lastId ? 0 : 9) + Math.random() * e.talk })).sort((a, b) => b.k - a.k).map(x => x.id);
  let who = symShuffle(ids.slice(0, sym.finals));
  if (who[0] === lastId) who = who.length > 1 ? [...who.slice(1), lastId] : [ids.find(id => id !== lastId) ?? lastId];
  // il saluto, se capita, è di chi parla per ultimo: prima suonerebbe fuori posto
  const ends = symShuffle(Object.keys(SYM_ENDS).filter(k => k !== 'saluto'));
  sym.queue = who.map((id, i) => ({ id, phase: 'chiusura', first: i === 0, end: i && i === who.length - 1 && Math.random() < .35 ? 'saluto' : ends[i],
    target: symRand(sym.experts.filter(x => x.id !== id))?.id ?? -1 }));
  dbg('simposio', 'ultime battute', sym.queue.map(q => `${symById(q.id).first}: ${q.end}`));
  symButtons();
}
// tutto ciò che non è ancora stato detto va rifatto (un umano è intervenuto, o si chiude)
function symInvalidate() {
  sym.humanSeq++;
  const cur = sym.script.findIndex(x => x.speaking);
  const keep = cur >= 0 ? cur + 1 : sym.script.findIndex(x => x.kind === 'exp' && !x.shown);
  const gone = keep >= 0 ? sym.script.splice(keep) : [];
  // i turni del giro d'apertura o di chiusura tolti tornano in coda, nello stesso ordine
  const back = [...gone.filter(x => x.kind === 'exp' && (x.phase === 'apertura' || x.phase === 'chiusura')).map(x => ({ ...x.spec, human: '' })),
    ...[...sym.pend].filter(g => g.spec.phase === 'apertura' || g.spec.phase === 'chiusura').sort((a, b) => a.seq - b.seq).map(g => ({ ...g.spec, human: '' }))];
  gone.forEach(x => { if (x.kind === 'exp') sym.decided--; });
  sym.pend.forEach(g => { try { g.ctrl.abort(); } catch {} }); sym.pend.clear();
  const seen = new Set(sym.queue.map(q => q.id + q.phase));
  sym.queue.unshift(...back.filter(q => !seen.has(q.id + q.phase)));
}
function symRedoSpec(item) {
  if (sym.queue.length) return { ...sym.queue.shift(), human: sym.humanNote };
  if (sym.closing) return null;
  if (item?.cut && item.cutBy >= 0) return { id: item.cutBy, phase: 'taglio', victim: item.id, human: sym.humanNote };
  return symPickNext({ id: item?.id ?? -1, phase: item?.phase }, item?.meta, null);
}

/* ---------- il ciclo della riunione ---------- */
async function symRun(g0) {
  const alive = () => g0 === sym.gen && sym.on;
  let cur = symGen(sym.queue.shift());
  while (alive()) {
    const e = symById(cur.spec.id);
    let item = null;
    if (sym.speakingId < 0) { symStatus(`${e.first} sta pensando…`); symThinking(e.id, true); }
    try { item = await cur.ready; }
    catch (err) {
      symThinking(e.id, false);
      if (!alive()) return;
      if (err?.name === 'AbortError' || cur.ctrl.signal.aborted) { const sp = symRedoSpec(sym.script.filter(x => x.kind === 'exp').pop()); if (!sp) { symFinish(); return; } cur = symGen(sp); continue; }
      sym.err = netMsg(err); warn('simposio', 'il modello non risponde', sym.err);
      // riprova da solo, a intervalli crescenti (anche a schermo spento nessuno tocca «Riprendi»); dopo 8 tentativi si ferma in pausa
      sym.fails = (sym.fails || 0) + 1;
      if (sym.fails <= 8) {
        const wait = Math.min(120, 5 * 2 ** (sym.fails - 1));
        symStatus(`Il modello non risponde (${sym.err}). Riprovo tra ${wait} s.`);
        await symSleep(wait * 1000); if (!alive()) return;
        if (sym.paused) { await symUntilResumed(); if (!alive()) return; }
      } else {
        sym.paused = true; symButtons(); symBgState(); symStatus(`Il modello non risponde (${sym.err}). Tocca «Riprendi».`);
        await symUntilResumed(); if (!alive()) return;
        sym.fails = 0;
      }
      cur = symGen(cur.spec); continue;
    }
    symThinking(e.id, false);
    if (!alive()) return;
    sym.fails = 0;
    if (!item) { const sp = symRedoSpec(sym.script.filter(x => x.kind === 'exp').pop()); if (!sp) { symFinish(); return; } cur = symGen(sp); continue; }
    const sp = symSpeakItem(item, alive);
    await sp.handoff;
    if (!alive()) return;
    if (sym.paused) { await sp.done; if (!alive()) return; symStatus('In pausa'); await symUntilResumed(); if (!alive()) return; }
    // (mentre finisce di parlare può arrivare una domanda del pubblico o «Continua»: allora non si chiude)
    if (item.last && !sym.queue.length) { await sp.done; if (item.last && !sym.queue.length) { if (alive()) symFinish(); return; } if (!alive()) return; }
    let nx = cur.next;
    if (!nx || symStale(nx)) {
      try { nx?.ctrl.abort(); } catch {}
      let spec = symRedoSpec(item);
      if (!spec) { await sp.done; if (!alive()) return; spec = symRedoSpec(item); if (!spec) { symFinish(); return; } }
      nx = symGen(spec);
    }
    cur = nx;
    // tra un intervento e l'altro un respiro, ma non quando ci si parla sopra
    if (!sp.overlapped) await symSleep(sym.setup.real ? 80 + Math.random() * 380 : 300 + Math.random() * 400);
  }
}
function symUntilResumed() {
  if (!sym.paused) return Promise.resolve();
  return new Promise(res => { sym.waitResume = res; });
}
function symResume() { sym.paused = false; symButtons(); symBgState(); const r = sym.waitResume; sym.waitResume = null; r?.(); }

/* ---------- la voce in scena ----------
   symSpeakItem fa parlare un intervento. handoff si risolve quando può partire il prossimo (alla fine, o al punto
   dell'interruzione: chi viene interrotto può continuare ancora un attimo sopra l'altro), done quando ha finito davvero. */
function symSpeakItem(item, alive) {
  const e = symById(item.id);
  let handRes, doneRes;
  const sp = { overlapped: false, handoff: new Promise(r => handRes = r), done: new Promise(r => doneRes = r) };
  let handed = false;
  const hand = (over) => { if (handed) return; handed = true; sp.overlapped = !!over; handRes(); };
  // entra nel verbale e nei numeri
  item.shown = true; item.speaking = true; item.turn = ++sym.turn;
  symClockTick();
  sym.script.forEach(x => { if (x !== item) x.speaking = false; });
  sym.log.push(item); symAbsorb(e, item);
  if (item.spec?.human) sym.humanNote = '';
  sym.speakingId = e.id; item.start(); sym.cur = item;
  symRenderLog(); symRenderTable(); symRenderObs();
  lastActivity = Date.now();
  if (sym.turn - sym.obsAt >= 6 && !sym.closing) symObserve(sym.gen);
  symStatus(`${e.first} ${item.phase === 'taglio' ? 'interrompe' : item.phase === 'tagliato' ? 'riprende' : 'parla'}`);
  symBgState(`${e.name} · ${e.role} · intervento ${sym.turn}${sym.max < 999 ? '/' + sym.max : ''}`);
  (async () => {
    try {
      const live = () => alive() && !item.skip;   // «Salta»: il resto dell'intervento non si sente
      if (item.job && !symSilent() && sym.setup.voice !== false) await symSpeakCloud(item, e, hand, live);
      else await symSpeakDevice(item, e, hand, live);
    } catch (err) { warn('simposio', 'voce', err?.message); }
    hand(false);
    item.speaking = false;
    symMouth(e.id, false);
    if (sym.speakingId === e.id) { sym.speakingId = -1; symRenderTable(); }
    symMarkSent(item, -1);
    doneRes();
  })();
  return sp;
}
function symSentSeg(item, i, e) {
  const s = item.say[i]; if (!s) return;
  e.emo = s.emo; symFace(e.id);
  symNow(e, s.text + (s.frag ? '…' : '')); symMarkSent(item, i);
}
async function symSpeakDevice(item, e, hand, alive) {
  for (let i = 0; i < item.say.length; i++) {
    if (!alive()) return;
    const s = item.say[i];
    symSentSeg(item, i, e); symMouth(e.id, true);
    if (s.frag && item.overlap) {
      // interrotto da una voce cloud: continua a parlare un attimo sopra, poi si ferma
      const est = (400 + s.text.length * 70) / ((e.rate || 1) * (sym.setup.speed || 1));
      let t0 = performance.now();
      const p = symSayOne(symSilent() ? { ...e, eng: 'mute' } : e, s.text + ' ' + item.over, { onStart: () => { t0 = performance.now(); } });
      await Promise.race([p, symSleep(est + 1500)]);
      const left = est - (performance.now() - t0);
      if (left > 0) await Promise.race([p, symSleep(left)]);
      hand(true);
      await Promise.race([p, symSleep(1300)]);
      symHush(); symMouth(e.id, false);
      return;
    }
    await symSayOne(symSilent() ? { ...e, eng: 'mute' } : e, s.text);   // app nascosta: la frase passa in silenzio
    symMouth(e.id, false);
    if (s.frag) { hand(true); symFlicker(e.id); return; }   // interrotto: il prossimo attacca subito
    if (!alive()) return;
    // commenti di chi ascolta dopo questa frase
    for (const b of item.bc.filter(x => x.at === i)) await symBackchannel(b, false);
    if (sym.paused && i < item.say.length - 1) { symStatus('In pausa'); await symUntilResumed(); }
  }
}
async function symSpeakCloud(item, e, hand, alive) {
  const job = item.job;
  const ok = await Promise.race([job.ready.then(() => true), symSleep(16000).then(() => false)]);
  if (!alive()) return;
  if (!ok || (job.err && !job.chunks.length)) {
    warn('simposio', 'voce cloud non pronta: uso il dispositivo', job.err?.message || 'tempo scaduto');
    if (job.err && !symCloudOk(e.eng)) symCloudDown(e.eng); else { e.eng = 'device'; symCast2Device(); setTimeout(() => { if (sym.on && symCloudOk(sym.setup.engine)) e.eng = sym.setup.engine; }, 1000); }
    return symSpeakDevice(item, e, hand, alive);
  }
  const P = symPlay(job, sym.setup.vol ?? 1);
  // dove siamo nel testo: proporzione dei caratteri sulla durata (vera quando l'audio è tutto arrivato)
  const total = item.jobText.length, bounds = []; let acc = 0;
  item.say.forEach(s => { acc += s.text.length + 1; bounds.push(acc); });
  const est = () => job.done ? job.dur : Math.max(job.dur, total / 14);
  const bcs = item.bc.map(b => ({ ...b, frac: (bounds[b.at] - Math.min(18, item.say[b.at].text.length * .3)) / total, go: false }));
  let si = -1, cutGone = false, leadOv = sym.setup.real && Math.random() < .45 ? .15 + Math.random() * .3 : 0;
  symMouth(e.id, true);
  await new Promise((res) => {
    let tick = 0;
    const clearInterval = () => { symClear(tick); tick = -1; };
    const loop = () => { if (tick === -1) return; step(); if (tick !== -1) tick = symTimeout(loop, 60); };
    const step = () => {
      if (!alive() || symSilent()) { P.stop(.2); clearInterval(); res(); return; }   // app nascosta: la voce cloud tace
      const t = P.now(), d = est(), frac = d ? t / d : 0;
      const ci = bounds.findIndex(b => frac * total < b);
      const idx = ci < 0 ? item.say.length - 1 : ci;
      if (idx !== si) { si = idx; symSentSeg(item, si, e); }
      for (const b of bcs) if (!b.go && frac >= b.frac) { b.go = true; symBackchannel(b, true); }
      if (item.cut && !cutGone && t >= d * item.sayLen / total) { cutGone = true; hand(true); setTimeout(() => P.stop(.45), 1200); }
      if (!item.cut && leadOv && job.done && d - t <= leadOv) hand(true);
      if (P.ended) { clearInterval(); res(); }
    };
    tick = symTimeout(loop, 60);
  });
  symMouth(e.id, false);
}
// il commento di chi ascolta: si vede sempre (fumetto sul suo posto); si sente se c'è una voce che può sovrapporsi
async function symBackchannel(b, overlapping) {
  const L = symById(b.id); if (!L || !sym.on) return;
  L.emo = b.emo; symFace(L.id); symPop(L.id, b.text);
  const item = sym.log[sym.log.length - 1];
  if (item?.bcDone) { item.bcDone.push({ id: L.id, text: b.text }); symRenderEntry(item); }
  if (L.eng === 'mute' || sym.setup.voice === false || symSilent()) return;
  if (b.job && !b.job.err) { symMouth(L.id, true); const P = symPlay(b.job, .6); await (overlapping ? Promise.resolve() : P.done); P.done.then(() => symMouth(L.id, false)); return; }
  if (L.eng === 'gemini') return;   // Gemini: niente richieste per i commenti, resta il fumetto
  // voce del dispositivo: sopra una voce cloud si sente insieme; sopra un'altra voce del dispositivo arriva tra due frasi
  if (overlapping || !b.job) { symMouth(L.id, true); const p = symSayOne(L, b.text, { rate: 1.12, vol: .9 }); if (!overlapping) await p; p.then(() => symMouth(L.id, false)); }
}

/* i pensieri nascosti: cosa pensava ognuno, senza dirlo, mentre parlava l'altro */
// a volte il modello non ne ha e scrive «—» o «Non disponibile.»: non è un pensiero
const symThoughtOk = (t) => /\p{L}{2}/u.test(t || '') && !/^\W*(?:non disponibile|nessun[oa]?(?: pensiero)?|vuoto|n\W?[ad])\W*$/i.test(t);
function symThoughts() {
  return sym.log.filter(l => l.kind === 'exp' && l.thought).map(l => ({ id: l.id, turn: l.turn, text: l.thought, on: l.thoughtOn ?? -1, at: l.thoughtAt }));
}
const symThoughtWhen = (t) => t.on >= 0 && symById(t.on) ? `mentre parlava ${symById(t.on).first}${t.at ? ` (${symTurnLbl(t.at)})` : ''}` : `prima del suo ${symTurnLbl(t.turn)}`;
/* ---------- i numeri dell'osservatorio ---------- */
function symAbsorb(e, entry) {
  const m = entry.meta || {}, t = entry.turn;
  e.spoke++;
  const pub = symNum(m.posizione), priv = symNum(m.convinzione);
  const prevPub = e.pub.length ? e.pub[e.pub.length - 1].v : null;
  if (pub != null) e.pub.push({ t, v: pub });
  if (priv != null) e.priv.push({ t, v: priv });
  if (symThoughtOk(String(m.pensiero || ''))) {
    e.thought = symTurnFix(String(m.pensiero)).slice(0, 160); entry.thought = e.thought;
    // il pensiero è nato mentre parlava chi l'ha preceduto (l'ultimo esperto prima di questo intervento)
    const i = sym.log.indexOf(entry), prev = [...sym.log.slice(0, i < 0 ? sym.log.length : i)].reverse().find(l => l.kind === 'exp' && l.id !== e.id);
    if (prev) { entry.thoughtOn = prev.id; entry.thoughtAt = prev.turn; }
  }
  const pro = symList(m.daccordo_con).filter(x => x.id !== e.id), contra = symList(m.in_disaccordo_con).filter(x => x.id !== e.id);
  pro.forEach(x => { symRel(e.id, x.id, 1); x.cited++; });
  contra.forEach(x => { symRel(e.id, x.id, -1); x.cited += .5; });
  const called = symFind(m.prossimo); if (called && called.id !== e.id) called.cited += .5;
  const idea = String(m.idea || '').trim();
  if (idea && idea.length > 2) { e.ideas++; sym.events.push({ t, kind: 'idea', id: e.id, text: idea.slice(0, 80) }); entry.idea = idea.slice(0, 80); }
  const from = symFind(m.ripresa_da);
  if (from && from.id !== e.id) { from.adopted++; from.cited++; sym.events.push({ t, kind: 'ripresa', id: e.id, from: from.id, text: idea.slice(0, 80) }); }
  // interruzione: è anche un piccolo conflitto
  if (entry.phase === 'taglio' && entry.spec?.victim >= 0) { e.cuts++; const v = symById(entry.spec.victim); if (v) { v.cutBy++; symRel(e.id, v.id, -.5); } sym.events.push({ t, kind: 'taglio', id: e.id, from: entry.spec.victim }); }
  // cambio d'idea: dichiarato, o salto di almeno 2 punti nella posizione pubblica
  const jump = pub != null && prevPub != null && Math.abs(pub - prevPub) >= 2;
  if ((m.cambio_idea === true || m.cambio_idea === 'true' || jump) && prevPub != null && pub != null && pub !== prevPub) {
    const prevSpeaker = [...sym.log].reverse().find(l => l.kind === 'exp' && l.id !== e.id && l.turn < t);
    sym.events.push({ t, kind: 'cambio', id: e.id, from: prevSpeaker?.id ?? -1, a: prevPub, b: pub });
    if (prevSpeaker) { const x = symById(prevSpeaker.id); if (x) x.cited++; }
  }
  sym.hist.push({ t, ...symMetrics() });
}
function symRel(a, b, v) { const k = a < b ? `${a}-${b}` : `${b}-${a}`; sym.rel[k] = (sym.rel[k] || 0) + v; }
const symCurPub = (e) => e?.pub.length ? e.pub[e.pub.length - 1].v : null;
/* la posizione sulla tesi, a parole: i numeri da -2 a +2 servono solo ai calcoli e non si mostrano mai */
/* i turni si chiamano sempre «5° intervento»: niente sigle come t5 o #5, che chi legge non capisce */
const symTurnLbl = (n) => `${String(n).match(/\d+/)?.[0] ?? n}° intervento`;
const SYM_NO_SIGLE = ' Per indicare un momento della discussione scrivi per esteso «al 5° intervento», «nel 5° intervento» o «tra il 3° e il 7° intervento»: mai sigle come t5, T5, #5 o «turno 5».';
function symTurnFix(s) {
  if (typeof s !== 'string' || !/(?:[tT#]\s?\d|turno|intervento\s*#)/i.test(s)) return s;
  const T = '(?:[tT]|#)\\s?';
  const list = (ns) => ns.length > 1 ? ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1] : ns[0];
  return s
    // (t3, t5) · (#3-#7) · (t6)
    .replace(new RegExp(`\\((\\s*${T}\\d{1,3}(?:\\s*(?:[-–,;]|e)\\s*(?:${T})?\\d{1,3})*\\s*)\\)`, 'g'), (m, x) => {
      const ns = x.match(/\d{1,3}/g);
      if (ns.length === 1) return `(${symTurnLbl(ns[0])})`;
      return /[-–]/.test(x) && ns.length === 2 ? `(interventi ${ns[0]}–${ns[1]})` : `(interventi ${list(ns)})`;
    })
    // dal t3 al t7 · t3-t7
    .replace(new RegExp(`(?<![\\p{L}\\d_&])(?:(?:dal|da|tra|fra)\\s+)?${T}(\\d{1,3})\\s*(?:[-–]|al|a)\\s*(?:${T})?(\\d{1,3})(?![\\p{L}\\d_])`, 'giu'), (m, a, b) => `dal ${a}° al ${b}° intervento`)
    // al t5 · nel #5 · dopo t5 · al turno 5
    .replace(new RegExp(`(?<![\\p{L}])(al|allo|nel|in|dal|da|del|dopo il|dopo|prima del|prima di|fino al|verso il|verso)\\s+(?:(?:turno|intervento)\\s+)?(?:${T}|(?<=turno\\s+))(\\d{1,3})(?![\\p{L}\\d_])`, 'giu'), (m, p, n) => {
      const q = p.toLowerCase(), map = { in: 'al', allo: 'al', da: 'dal', dopo: 'dopo il', 'prima di': 'prima del', verso: 'verso il' };
      const w = map[q] || q;
      return `${/^[A-Z]/.test(p) ? w[0].toUpperCase() + w.slice(1) : w} ${symTurnLbl(n)}`;
    })
    // turno 5 · il turno #5 · intervento #5 · l'intervento #5
    .replace(/(?<![\p{L}])(?:(il|l'|l’|al|nel|del|dal)\s*)?(?:turno\s+(?:n\.?\s*)?#?|intervento\s+(?:n\.?\s*)?#)\s?(\d{1,3})(?![\p{L}\d_])/giu, (m, a, n) => `${a ? (/^l/i.test(a) ? 'il' : a) + ' ' : ''}${symTurnLbl(n)}`)
    // Bruno t6 · #6
    .replace(new RegExp(`(?<![\\p{L}\\d_&#/])${T}(\\d{1,3})(?![\\p{L}\\d_])`, 'gu'), (m, n) => `(${symTurnLbl(n)})`);
}
// lo stesso su tutti i testi di un oggetto (la sintesi in JSON)
const symTurnFixDeep = (o) => typeof o === 'string' ? symTurnFix(o) : Array.isArray(o) ? o.map(symTurnFixDeep)
  : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, symTurnFixDeep(v)])) : o;
function symStance(v) {
  if (v == null || isNaN(v)) return 'non ancora espresso';
  return v <= -1.5 ? 'del tutto contro' : v <= -.5 ? 'tendenzialmente contro' : v < .5 ? 'in bilico' : v < 1.5 ? 'tendenzialmente a favore' : 'del tutto a favore';
}
const symSide = (v) => v >= .5 ? 'a favore' : v <= -.5 ? 'contro' : 'in bilico';   // in breve, accanto al nome
// gli schieramenti: chi sta con la tesi, chi contro, chi è in bilico (e chi dice una cosa ma ne pensa un'altra)
function symCamps() {
  const c = { favore: [], bilico: [], contro: [], muti: [] };
  for (const e of sym.experts) { const v = symCurPub(e); (v == null ? c.muti : v >= .5 ? c.favore : v <= -.5 ? c.contro : c.bilico).push(e); }
  return c;
}
// lo schieramento raccontato: «Marco (convinto) e Giulia sono a favore; Luca è contro; Sara è in bilico»
function symCampsText(withPriv = false) {
  const c = symCamps(), nm = (e) => {
    const v = symCurPub(e), q = symCurPriv(e), hard = v != null && Math.abs(v) >= 1.5 ? ' (con convinzione)' : '';
    const sec = withPriv && q != null && v != null && Math.abs(q - v) >= 1 ? `, che in privato è ${symStance(q)}` : '';
    return e.first + hard + sec;
  };
  const list = (a) => a.length === 1 ? nm(a[0]) : a.slice(0, -1).map(nm).join(', ') + ' e ' + nm(a[a.length - 1]);
  return [c.favore.length ? `a favore: ${list(c.favore)}` : '', c.contro.length ? `contro: ${list(c.contro)}` : '', c.bilico.length ? `in bilico: ${list(c.bilico)}` : '',
    c.muti.length ? `non ancora schierati: ${list(c.muti)}` : ''].filter(Boolean).join(' · ');
}
const symCurPriv = (e) => e?.priv.length ? e.priv[e.priv.length - 1].v : null;
function symMetrics() {
  const xs = sym.experts.map(symCurPub).filter(v => v != null);
  if (xs.length < 2) return { consenso: null, polar: null, conform: null };
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
  let pairs = 0, opp = 0;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { pairs++; if (xs[i] * xs[j] < 0 && Math.abs(xs[i] - xs[j]) >= 2) opp++; }
  const gaps = sym.experts.map(e => { const a = symCurPub(e), b = symCurPriv(e); return a != null && b != null ? Math.abs(a - b) : null; }).filter(v => v != null);
  return {
    consenso: clamp(1 - sd / 2, 0, 1),
    polar: pairs ? opp / pairs : 0,
    conform: gaps.length ? clamp(gaps.reduce((a, b) => a + b, 0) / gaps.length / 2, 0, 1) : 0,
    media: mean
  };
}
// alleanze: gruppi di esperti legati da accordi ripetuti (somma ≥ 2)
function symCoalitions() {
  const par = new Map(sym.experts.map(e => [e.id, e.id]));
  const find = (x) => par.get(x) === x ? x : (par.set(x, find(par.get(x))), par.get(x));
  Object.entries(sym.rel).forEach(([k, v]) => { if (v >= 2) { const [a, b] = k.split('-').map(Number); par.set(find(a), find(b)); } });
  const groups = {};
  sym.experts.forEach(e => { const r = find(e.id); (groups[r] = groups[r] || []).push(e); });
  return Object.values(groups).filter(g => g.length > 1);
}
const symInfluence = (e) => e.cited + e.adopted * 1.5;

/* ---------- l'osservatore: legge la discussione e segnala i comportamenti emergenti ---------- */
function symStatsText() {
  const m = sym.hist[sym.hist.length - 1] || {};
  const pos = sym.experts.map(e => `${e.name}: ora dice di essere ${symStance(symCurPub(e))}, in privato ${symStance(symCurPriv(e))}, all'inizio ${symStance(e.pub[0]?.v)}, interventi ${e.spoke}, interruzioni fatte ${e.cuts} e subite ${e.cutBy}${e.thought ? `, pensiero privato: «${e.thought}»` : ''}`).join('\n');
  const rel = Object.entries(sym.rel).filter(([, v]) => v).map(([k, v]) => { const [a, b] = k.split('-').map(Number); return `${symById(a).first}–${symById(b).first}: ${v > 0 ? 'intesa' : 'scontro'}${Math.abs(v) >= 2 ? ' forte' : ''}`; }).join(', ');
  const ev = sym.events.slice(-14).map(x => `al ${symTurnLbl(x.t)}, ` + (x.kind === 'cambio' ? `${symById(x.id).first} cambia idea (da ${symStance(x.a)} a ${symStance(x.b)})` : x.kind === 'ripresa' ? `${symById(x.id).first} riprende un'idea di ${symById(x.from).first}`
    : x.kind === 'taglio' ? `${symById(x.id).first} interrompe ${symById(x.from).first}` : `${symById(x.id).first} lancia l'idea «${x.text}»`)).join('; ');
  return `COME SI SCHIERANO SULLA TESI: ${symCampsText(true) || '–'}\n${pos}\nCONSENSO ${Math.round((m.consenso ?? 0) * 100)}%, POLARIZZAZIONE ${Math.round((m.polar ?? 0) * 100)}%, CONFORMISMO (divario detto/pensato) ${Math.round((m.conform ?? 0) * 100)}%\n` +
    `RELAZIONI (accordi meno disaccordi): ${rel || 'nessuna'}\nEVENTI: ${ev || 'nessuno'}`;
}
async function symObserve(g, final = false) {
  if (sym.obsBusy && !final) return;
  sym.obsBusy = true; sym.obsAt = sym.turn;
  const people = sym.experts.map(e => `${e.name} (${e.role}, temperamento ${e.temper})`).join('; ');
  const seen = sym.phen.map(p => p.titolo).join(' | ');
  const sys = 'Sei un osservatore esperto di dinamiche di gruppo, psicologia sociale e sistemi complessi. Studi un simposio tra agenti artificiali con ruoli diversi e cerchi i COMPORTAMENTI EMERGENTI: quelli che nessuno ha programmato e che nascono dall\'interazione. Scrivi in italiano, preciso e concreto, citando chi e quando, con parole semplici: legge chi non è del mestiere, quindi i termini tecnici e i nomi di studiosi vanno spiegati o evitati. Le posizioni sulla tesi descrivile a parole (a favore, contro, in bilico, con le sfumature e le ragioni), mai con numeri o punteggi come +1 o -2.' + SYM_NO_SIGLE;
  const base = `PARTECIPANTI: ${people}\n${sym.ctx ? `DOCUMENTO DISCUSSO: «${sym.ctxName}» (estratto: ${sym.ctx.slice(0, 1200).replace(/\s+/g, ' ')}…)\n` : ''}TESI: «${sym.thesis}»\nOBIETTIVO: ${SYM_GOALS[sym.setup.goal]?.[1]}\n\n${symStatsText()}\n\nTRASCRIZIONE:\n${symTranscript(final ? 40 : 24, sym.log)}`;
  try {
    if (!final) {
      const ask = base + `\n\n${sym.summary ? `LA TUA SINTESI PRECEDENTE: ${sym.summary}\n` : ''}FENOMENI GIÀ SEGNALATI (non ripeterli): ${seen || 'nessuno'}\n\n` +
        'Rispondi SOLO con un JSON: {"sintesi": "dove è arrivata la discussione, 2-3 frasi", "clima": "una o due parole", ' +
        `"fenomeni": [{"tipo": uno tra ${Object.keys(SYM_PHEN).join(', ')}, "titolo": "max 7 parole", "descrizione": "cosa succede e perché è interessante, 1-2 frasi", "chi": ["Nome"], "prova": "breve citazione o dato"}]}\n` +
        'Segnala al massimo 2 fenomeni NUOVI e solo se ci sono davvero (alleanze, leader spontanei, chi interrompe chi e chi viene zittito, chi dice una cosa e ne pensa un\'altra, idee che passano da uno all\'altro, polarizzazione, convergenze inattese, ruoli che nascono da soli come il mediatore o il bersaglio, idee nate dall\'incrocio di discipline, cambi d\'idea, escalation, deriva del tema). Se non c\'è niente di nuovo: "fenomeni": [].';
      const j = symJson(await symLLM([{ role: 'user', content: ask }], sys, 900));
      if (g !== sym.gen) return;
      if (j?.sintesi) sym.summary = symTurnFix(String(j.sintesi)).slice(0, 600);
      if (j?.clima) sym.clima = String(j.clima).slice(0, 40);
      (Array.isArray(j?.fenomeni) ? j.fenomeni : []).slice(0, 2).forEach(p => {
        if (!p?.titolo || sym.phen.some(x => symNorm(x.titolo) === symNorm(p.titolo))) return;
        sym.phen.push({ tipo: SYM_PHEN[p.tipo] ? p.tipo : 'idea_emergente', titolo: symTurnFix(String(p.titolo)).slice(0, 80), descrizione: symTurnFix(String(p.descrizione || '')).slice(0, 400),
          chi: symList(p.chi).map(x => x.id), prova: symTurnFix(String(p.prova || '')).slice(0, 220), t: sym.turn });
      });
      dbg('simposio', 'osservatore', { sintesi: sym.summary, fenomeni: sym.phen.length });
    } else {
      symStatus('Scrivo il rapporto…');
      const ask = base + `\n\nFENOMENI SEGNALATI DURANTE LA DISCUSSIONE: ${sym.phen.map(p => `${p.titolo}: ${p.descrizione}`).join(' | ') || 'nessuno'}\n\n` +
        'Scrivi il RAPPORTO FINALE del simposio in Markdown (massimo 180 parole, solo le cose davvero importanti), con queste sezioni: ## Esito (si è arrivati a qualcosa?), ## Chi si è mosso (posizioni iniziali e finali, cambi d\'idea e per merito di chi), ' +
        '## Comportamenti emergenti (alleanze, leader, interruzioni e chi domina la parola, conformismo, contagio delle idee, ruoli spontanei: solo ciò che è successo davvero, con le prove), ## Idee nate dal confronto (quelle che nessuno aveva all\'inizio), ## Cosa ci insegna. Niente premesse.';
      sym.report = symTurnFix(String(await symLLM([{ role: 'user', content: ask }], sys, 1800) || '').trim());
    }
  } catch (err) { if (err?.name !== 'AbortError') warn('simposio', 'l\'osservatore non risponde', netMsg(err)); }
  finally { sym.obsBusy = false; symRenderObs(); }
}

/* ---------- in secondo piano: la discussione continua, in silenzio ----------
   Con l'app in secondo piano o lo schermo spento il simposio NON si ferma e NON si sente: gli esperti continuano a
   discutere (il verbale, i numeri e l'Osservatorio vanno avanti), ma le voci tacciono; tornando all'app le voci
   riprendono dalla frase successiva.
   1) VOCI: con la pagina nascosta ogni frase è «muta» (dura il tempo di leggerla), i commenti non si sentono, le voci
      cloud non vengono né preparate né suonate (niente crediti spesi); quella in corso si ferma subito.
   2) MANTENIMENTO: il browser congela o rallenta le pagine nascoste che non suonano. Un oscillatore Web Audio a 25 Hz,
      molto basso (sotto la soglia dell'udito, gli altoparlanti dei telefoni non lo riproducono), fa contare la pagina
      come «attiva» senza lettore nella schermata di blocco e senza interrompere la musica di altre app.
   3) TIMER: in secondo piano symSleep e i timer di guardia passano a un Worker (vedi symTimeout).
   4) APP ANDROID: la WebView non va in pausa e un servizio in primo piano (notifica «Simposio in corso») tiene acceso
      il processore a schermo spento (android/…/SymposiumService.java, KairosBg in android.js).
   5) SCHERMO: finché l'app è davanti lo schermo resta acceso (wake lock, ripreso quando si torna).
   6) RETE: se il modello non risponde si riprova da solo (vedi symRun). */
const symSilent = () => document.hidden;
const symBg = { osc: null, gain: null, text: '' };
function symBgOn() {
  try {
    ensureAudio();
    if (actx && !symBg.osc) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 25; g.gain.value = .005;   // circa -46 dB a 25 Hz: non si sente
      o.connect(g); g.connect(actx.destination); o.start();
      symBg.osc = o; symBg.gain = g;
    }
    if (actx?.state === 'suspended') actx.resume().catch(() => {});
  } catch (err) { dbg('simposio', 'mantenimento in secondo piano non avviato', err?.message || ''); }
  try { window.KairosBg?.since?.(sym.t0 + sym.gap); window.KairosBg?.start(`Simposio: ${sym.title || sym.topic || 'in corso'}`, 'Continua in silenzio anche a schermo spento'); } catch {}
}
// testo della notifica dell'app Android (chi sta parlando)
function symBgState(text) {
  if (text) symBg.text = text;
  if (!(sym.on || sym.ending)) return;
  const line = sym.paused ? 'In pausa' : (symBg.text || 'Il moderatore apre il simposio');
  try { window.KairosBg?.update(`Simposio: ${sym.title || sym.topic || 'in corso'}`, line); } catch {}
}
function symBgOff() {
  symBg.text = '';
  try { symBg.osc?.stop(); symBg.osc?.disconnect(); symBg.gain?.disconnect(); } catch {}
  symBg.osc = symBg.gain = null;
  try { window.KairosBg?.since?.(0); window.KairosBg?.stop(); } catch {}
}
// app nascosta: zittisce subito chi sta parlando (la discussione va avanti in silenzio)
function symHushAll() {
  symHush();
  sym.players.forEach(P => { try { P.stop(.15); } catch {} });
  sym.experts.forEach(e => symMouth(e.id, false));
}
// schermo acceso finché la pagina è davanti (il browser rilascia il blocco quando la si nasconde: va ripreso al ritorno)
async function symWakeLock() {
  if (sym.wake && !sym.wake.released) return;
  try { sym.wake = await navigator.wakeLock?.request('screen'); sym.wake?.addEventListener?.('release', () => { if (sym.wake?.released) sym.wake = null; }); } catch {}
}

/* ---------- fine ---------- */
function symStop(why = 'utente') {
  if (!sym.on) return;
  sym.gen++; sym.on = false; sym.paused = false; sym.closing = false; sym.t1 = Date.now();
  symAbortAll(); symHush();
  sym.players.forEach(P => { try { P.stop(.15); } catch {} });
  const r = sym.waitResume; sym.waitResume = null; r?.();
  sym.speakingId = -1;
  try { sym.wake?.release(); } catch {} sym.wake = null;
  // se si prepara il resoconto, l'app resta sveglia finché non è fatto e salvato (symStopReport)
  const report = (why === 'utente' || why === 'chiuso') && symAutoRecap() && sym.turn >= 2;
  if (!report) symBgOff();
  dbg('simposio', 'fermato', { motivo: why, interventi: sym.turn });
  if (sym.lab) { symStatus(symLabStopped()); symNow(null); symRenderTable(); symButtons(); return; }
  symStatus('Fermato');
  symNow(null); symRenderTable(); symButtons();
  if (report) symStopReport(sym.gen, why === 'utente');
}
// resoconto e rapporto alla fine: sempre, da soli (con il salvataggio su GitHub), a meno che non lo spegni nell'impostazione
const symAutoRecap = () => sym.setup.autoRecap !== false;
// fermato a metà (o chiuso): come alla fine naturale si prepara il rapporto PDF, che si salva da solo nei «Simposi salvati»
async function symStopReport(g, recap) {
  if (sym.turn < 2 || typeof symRepMake !== 'function') return;
  symStatus('Preparo il resoconto…');
  try {
    const rep = sym.turn >= 3 && !sym.report ? symObserve(g, true) : null;
    if (sym.turn >= 3) await symRepAuto(g, rep); else await symRepMake(g, rep);
    try { await symArch.saving; } catch {}
    await symSaved(g);
  } catch (err) { warn('simposio', 'rapporto dopo lo stop non riuscito', err?.message || String(err)); }
  if (g !== sym.gen) return;
  dbg('simposio', 'fermato: rapporto PDF', { pronto: !!symRep.blob, interventi: sym.turn });
  symStatus(symRep.blob ? 'Fermato' : `Il PDF non è riuscito${symRep.err ? ` (${symRep.err})` : ''}: tocca «PDF» per riprovare`);
  symButtons(); if (sym.open) symRenderObs();
  if (recap && sym.turn >= 3 && sym.open && typeof symRecapEnd === 'function') symRecapEnd(g); else symBgOff();
}
// nessuno sta guardando: si aspetta che il rapporto sia arrivato su GitHub prima di lasciare che il telefono si addormenti
async function symSaved(g) {
  if (!document.hidden || g !== sym.gen || !symRep.saved) return;
  try { window.KairosBg?.update(`Simposio: ${sym.title || 'concluso'}`, 'Salvo il resoconto su GitHub'); } catch {}
  try { await symRep.saved; } catch {}
}
async function symFinish() {   // fine naturale: dopo le ultime battute
  const g = sym.gen;
  sym.on = false; sym.ending = true; sym.closing = false; sym.t1 = Date.now(); symButtons(); symRenderTable(); symNow(null);
  symAbortAll();
  const auto = symAutoRecap();
  if (auto) symBgState('Rapporto finale in preparazione');
  dbg('simposio', 'concluso', { interventi: sym.turn, resoconto: auto ? 'automatico' : 'su richiesta' });
  if (sym.turn >= 3 && auto) {
    if (!symWide()) symTab('obs'); else symRenderObs();
    // il rapporto dell'osservatore e la sintesi per il PDF (js/symreport.js) si scrivono insieme
    const rep = symObserve(g, true);
    await (typeof symRepAuto === 'function' ? symRepAuto(g, rep) : rep);
    await symSaved(g);
  }
  if (g !== sym.gen) return;   // intanto hai toccato «Continua»: il resoconto si farà alla nuova fine
  sym.ending = false;
  try { sym.wake?.release(); } catch {} sym.wake = null;
  symStatus('Concluso');
  symButtons(); symRenderObs();
  // il resoconto (js/symreport.js): subito, letto a voce; se l'app è in secondo piano, una notifica e il resoconto al ritorno.
  // Con il resoconto su richiesta solo l'avviso che è finito
  if (g === sym.gen) {
    if (auto && sym.turn >= 3 && typeof symRecapEnd === 'function') symRecapEnd(g);
    else { if (!auto && document.hidden && typeof symNotify === 'function') symNotify('Simposio concluso', `«${sym.title || 'Simposio'}», ${sym.turn} interventi. Tocca «Resoconto» se vuoi il riassunto.`, true); symBgOff(); }
  }
}

/* ---------- «Continua» / «Allunga»: altri interventi, anche a simposio finito ----------
   Stessi esperti, stesso verbale: chi parla ricorda tutto. Se è in corso si sposta solo il limite (e se ci si stava già
   salutando non si chiude più); se è finito o fermato la riunione riparte da dove era rimasta. Il vecchio resoconto resta
   finché non se ne chiede uno aggiornato. */
function symExtend(n) {
  symMorePop(false);
  if (!sym.turn || !sym.experts.length) return;
  const from = sym.on && !sym.closing && sym.max < 999 ? sym.max : sym.turn;
  sym.max = n >= 999 ? 999 : from + n;
  // con poche battute in più ne bastano poche anche per chiudere
  if (!sym.on || sym.closing) sym.finals = Math.min(symFinalsCount(sym.experts.length), Math.max(1, Math.floor(n / 4)));
  const say = n >= 999 ? 'senza limite' : `altri ${n} interventi`;
  dbg('simposio', 'allungato', { finito: !sym.on, chiudeva: sym.closing, limite: sym.max });
  if (sym.on) {
    if (sym.closing) {
      symInvalidate();
      sym.closing = false; sym.queue = sym.queue.filter(q => q.phase !== 'chiusura');
      sym.script.forEach(x => { x.last = false; });
      sym.resumedAt = sym.decided;
    }
    symButtons(); symClockTick(); toast(`Si va avanti: ${say}.`);
    return;
  }
  // finito o fermato: ciò che era pronto ma non detto si butta, e si riparte
  const g = ++sym.gen;
  symAbortAll();
  sym.script = sym.script.filter(x => x.kind !== 'exp' || x.shown);
  sym.script.forEach(x => { x.speaking = x.last = false; });
  sym.humanSeq++;
  const last = sym.script.filter(x => x.kind === 'exp').pop();
  sym.decided = sym.turn;
  sym.experts.forEach(e => { e.lastTurn = Math.min(e.lastTurn, sym.decided); });
  sym.gap += Math.max(0, Date.now() - (sym.t1 || Date.now()));   // il tempo da fermo non conta nella durata
  Object.assign(sym, { on: true, paused: false, ending: false, closing: false, t1: 0, queue: [], report: '', speakingId: -1, err: '', fails: 0, resumedAt: sym.decided });
  Object.assign(symRep, { retried: 0, dl: '', err: '' }); symRecap.pending = false; symRecapHide();
  const mod = { kind: 'mod', text: `La discussione riprende: ${say}.`, uid: ++sym.uid };
  sym.log.push(mod); sym.script.push(mod);
  symBgOn(); symWakeLock(); symFaceStart();
  symTab('live'); symButtons(); symRepButtons(); symRenderLog(); symRenderTable();
  symStatus('Si riprende');
  sym.queue = [{ ...symPickNext({ id: last?.id ?? -1 }, last?.meta, null), phase: 'dibattito' }];
  symRun(g);
}
function symMorePop(open = symEl('symMorePop').hidden) {
  if (open) symPops('symMorePop');
  symEl('symMorePop').hidden = !open; symEl('symMore').setAttribute('aria-expanded', String(open));
  if (open) symEl('symMoreHint').textContent = 'Quanti interventi ancora?';
}

/* ---------- «Salta»: chiude l'intervento in corso (il testo resta nel verbale) e passa al successivo ---------- */
function symSkip() {
  const it = sym.cur;
  if (!sym.on || !it?.speaking) { toast('Adesso non sta parlando nessuno.'); return; }
  it.skip = true;
  const f = sym.sayEnd; sym.sayEnd = null; try { f?.(); } catch {}
  symHushAll();
  const ready = sym.script.some(l => l.kind === 'exp' && !l.shown && l !== it);
  dbg('simposio', 'intervento saltato', { turno: it.turn, pronto: ready });
}
/* ---------- la voce durante il simposio: a voce sì/no, velocità, volume, discussione realistica ---------- */
function symVoicePopFill() {
  const st = sym.setup;
  symEl('symLvVoice').checked = st.voice !== false; symEl('symLvReal').checked = !!st.real;
  symEl('symLvSpeed').value = String(st.speed || 1); symEl('symLvSpeedV').textContent = `${conVirgola(st.speed || 1)}×`;
  symEl('symLvVol').value = String(st.vol ?? 1); symEl('symLvVolV').textContent = `${Math.round((st.vol ?? 1) * 100)}%`;
}
function symVoicePop(open = symEl('symVoicePop').hidden) {
  if (open) symPops('symVoicePop');
  symEl('symVoicePop').hidden = !open; symEl('symVoiceBtn').setAttribute('aria-expanded', String(open));
  if (open) symVoicePopFill();
}
function symVoiceSet(k, v) {
  sym.setup[k] = v; symSave();
  if (k === 'voice') {
    if (v) sym.experts.forEach(e => { if (e.eng === 'mute') e.eng = 'device'; });   // partito senza voce: ora parlano con il dispositivo
    else symHushAll();
    symEl('symVoice').checked = !!v;
  }
  if (k === 'speed') { const o = [...symEl('symSpeed').options].map(x => +x.value).reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); symEl('symSpeed').value = String(o); }
  if (k === 'real') symEl('symReal').checked = !!v;
  symVoicePopFill();
}

/* ---------- intervento del pubblico (scritto) ---------- */
function symHuman(text) {
  text = text.trim(); if (!text) return;
  if (sym.lab) { symLabHuman(text); return; }
  if (/^(?:basta|stop|fermi|fine)\b/i.test(text)) { symStop('utente'); return; }
  if (!sym.on) { toast('Il simposio è finito: tocca «Continua», poi scrivi.'); return; }
  symInvalidate();
  const h = { kind: 'human', text: text.slice(0, 400), turn: sym.turn, uid: ++sym.uid, shown: true };
  sym.script.push(h); sym.log.push(h);
  sym.humanNote = text.slice(0, 400);
  (sym.humanAsks ||= []).push({ text: sym.humanNote, turn: sym.turn }); if (sym.humanAsks.length > 5) sym.humanAsks.shift();
  const who = sym.experts.find(e => symNorm(text).split(' ').includes(symNorm(e.first)));
  sym.forceNext = who ? who.id : (sym.experts.slice().sort((a, b) => a.lastTurn - b.lastTurn)[0]?.id ?? -1);
  // ci si stava già salutando e non doveva parlare più nessuno: al pubblico qualcuno risponde comunque
  if (sym.closing && !sym.queue.length) sym.queue.push({ id: sym.forceNext, phase: 'chiusura', end: 'replica', target: -1 });
  symRenderLog();
  toast(who ? `Tra poco risponde ${who.first}.` : 'Ricevuto.');
}

/* ---------- disegno: il tavolo ---------- */
/* ---------- i volti: lo stesso disegno di Kairos, uno per esperto ----------
   Ogni esperto ha un volto identico a quello di Kairos quando è da solo: stessa geometria e stesse forme (js/render.js:
   eyePath, eyeBall, browPath, la bocca a due curve), stesso bagliore al neon, stesse espressioni (js/emotions.js: target), nel colore
   dell'esperto. Un unico ciclo di animazione li tiene vivi tutti: battito di ciglia irregolare, respiro, sguardo che va
   verso chi sta parlando (o vaga), bocca che si apre mentre parla, espressione che cambia con l'emozione della frase. */
const SYM_EMO_K = { sereno: 'neutro', felice: 'felice', entusiasta: 'entusiasta', pensieroso: 'pensieroso', scettico: 'scettico', arrabbiato: 'arrabbiato', triste: 'triste', sorpreso: 'sorpreso', ironico: 'sarcastico',
  curioso: 'curioso', divertito: 'divertito', infastidito: 'infastidito', preoccupato: 'preoccupato', imbarazzato: 'imbarazzato', commosso: 'commosso', deluso: 'deluso', determinato: 'determinato' };
// la faccia di chi non sta parlando: di base il suo umore; ogni tanto una reazione, secondo il carattere e il rapporto con chi parla
function symLook(e, now) {
  if (now < e.saidAt) return SYM_EMO_K[e.emo] || e.mood || 'neutro';   // l'emozione dell'ultima frase resta un attimo sul volto
  if (now >= (e.lookAt || 0)) {
    const first = !e.lookAt, s = sym.speakingId >= 0 && sym.speakingId !== e.id ? symById(sym.speakingId) : null;
    e.lookAt = now + 3000 + Math.random() * 6000;
    e.look = e.mood || 'neutro';
    if (s && !first && Math.random() < .55) {
      const r = (sym.rel[e.id < s.id ? `${e.id}-${s.id}` : `${s.id}-${e.id}`] || 0) - ((e.rival || []).includes(s.id) ? 1 : 0) + ((e.ally || []).includes(s.id) ? 1 : 0);
      e.look = symRand(r <= -1 && Math.random() < .6 ? ['infastidito', 'scettico', 'annoiato', 'sarcastico'] : r >= 1 && Math.random() < .6 ? ['felice', 'compiaciuto', 'empatico'] : SYM_TEMPER_FACES[e.temper] || ['curioso']);
    }
  }
  return e.look || 'neutro';
}
const SYM_FK = ['eLw', 'eLh', 'eRw', 'eRh', 'lift', 'ltL', 'ltR', 'laL', 'laR', 'lb', 'shine', 'pup', 'wet', 'bo', 'byL', 'byR', 'bal', 'bar', 'barc', 'mW', 'mC', 'mO', 'wv', 'mAs', 'gx', 'gy', 'tilt', 'bob'];
// k distingue le due copie (tavolo «s», riquadro della riunione «t»): le maschere delle palpebre hanno id diversi
function symFaceSvg(e, k = 's') {
  const c = e.color, n = k + e.id, eye = (d) => `<path class="e${d}" id="symE${d}${n}" fill="${c}" stroke="${c}" stroke-width="0" stroke-linejoin="round"/>`;
  return `<svg viewBox="85 100 230 230" aria-hidden="true" data-id="${e.id}"><defs><mask id="symLid${n}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="800" height="800">` +
    `<rect x="-200" y="-200" width="800" height="800" fill="#fff"/><path class="lTL" fill="#000"/><path class="lTR" fill="#000"/><path class="lBL" fill="#000"/><path class="lBR" fill="#000"/></mask>` +
    `<clipPath id="symCL${n}"><use href="#symEL${n}"/></clipPath><clipPath id="symCR${n}"><use href="#symER${n}"/></clipPath>` +
    `<radialGradient id="symLt${n}"><stop offset="0" stop-color="${rgb(mixRGB(hex2rgb(c), [255, 255, 255], .55))}"/><stop offset=".45" stop-color="${c}" stop-opacity=".55"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>` +
    `<g class="fg" filter="url(#symGlow)"><g mask="url(#symLid${n})">${eye('L')}${eye('R')}<g class="iL">${eyeLayers('symCL' + n, 'symLt' + n)}</g><g class="iR">${eyeLayers('symCR' + n, 'symLt' + n)}</g></g>` +
    `<path class="cL" stroke="${c}" stroke-width="6.5" stroke-linecap="round" fill="none" opacity="0"/><path class="cR" stroke="${c}" stroke-width="6.5" stroke-linecap="round" fill="none" opacity="0"/>` +
    `<path class="bL" stroke="${c}" stroke-width="8" stroke-linecap="round" fill="none"/><path class="bR" stroke="${c}" stroke-width="8" stroke-linecap="round" fill="none"/>` +
    `<path class="mo" stroke="${c}" fill="${c}" fill-opacity="0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
}
function symFaceTick(svg, now, dt, speaker) {
  const e = symById(+svg.dataset.id); if (!e) return;
  let f = svg._f;
  if (!f) {
    f = svg._f = { E: {}, cur: null, emoK: '', bl: { s: 0, d: 160, next: now + 300 + Math.random() * 3000 }, g: { x: 0, y: 0, tx: 0, ty: 0, next: 0 }, talk: 0, tt: 0, flap: 0, ph: Math.random() * 9 };
    for (const k of ['eL', 'eR', 'lTL', 'lTR', 'lBL', 'lBR', 'bL', 'bR', 'mo', 'fg']) f.E[k] = svg.querySelector('.' + k);
    for (const k of ['L', 'R']) f.E['p' + k] = { eye: f.E['e' + k], g: eyeParts(svg.querySelector('.i' + k)), lidT: f.E['lT' + k], lidB: f.E['lB' + k], lash: svg.querySelector('.c' + k) };
  }
  const spot = svg.closest('.sym-pt, .sym-seat'), voicing = !!spot?.classList.contains('voicing'), thinking = !!spot?.classList.contains('pensa');
  if (voicing || sym.speakingId === e.id) e.saidAt = now + 2500;
  const emoK = voicing || sym.speakingId === e.id ? SYM_EMO_K[e.emo] || 'neutro' : thinking ? 'pensieroso' : symLook(e, now);
  if (f.emoK !== emoK) { f.emoK = emoK; f.T = target(emoK, .9); }
  if (!f.cur) { f.cur = {}; SYM_FK.forEach(k => f.cur[k] = f.T[k]); }
  const s60 = dt / 16.7, K = (k) => 1 - Math.pow(1 - k, s60), c = f.cur;
  SYM_FK.forEach(k => { c[k] += (f.T[k] - c[k]) * K(.09); });
  // la bocca: si apre a scatti irregolari mentre la sua voce si sente
  if (voicing) { if (now - f.flap > 85) { f.tt = Math.random() < .2 ? .1 : .35 + Math.random() * .65; f.flap = now; } } else f.tt = 0;
  f.talk += (f.tt - f.talk) * K(.5);
  // lo sguardo: chi ascolta guarda chi parla, ogni tanto si distrae; chi parla guarda il pubblico e gli altri
  if (now > f.g.next) {
    if (speaker && speaker !== spot && spot && Math.random() < .78) {
      const a = spot.getBoundingClientRect(), b = speaker.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), d = Math.max(1, Math.hypot(dx, dy));
      f.g.tx = clamp(dx / d * Math.min(1, d / 160), -1, 1) * .95; f.g.ty = clamp(dy / d * Math.min(1, d / 160), -1, 1) * .7;
    } else { f.g.tx = clamp(c.gx + (Math.random() - .5) * (voicing ? 1.4 : .9), -1, 1); f.g.ty = clamp(c.gy + (Math.random() - .5) * .6, -1, 1); }
    f.g.next = now + (voicing ? 500 : 900) + Math.random() * 2400;
  }
  f.g.x += (f.g.tx - f.g.x) * K(.25); f.g.y += (f.g.ty - f.g.y) * K(.25);
  // battito di ciglia irregolare, più frequente quando parla
  if (now >= f.bl.next) { f.bl.s = now; f.bl.d = 150 + Math.random() * 90; f.bl.next = now + 700 + Math.min(9000, -Math.log(1 - Math.random()) * (voicing ? 1700 : 2600)); }
  const p = (now - f.bl.s) / f.bl.d, b = p < 0 || p >= 1 ? 0 : p < .35 ? Math.sin(p / .35 * Math.PI / 2) : p < .5 ? 1 : 1 - ((p - .5) / .5) ** .8;
  const t = now / 1000 + f.ph, breath = 1 + Math.sin(t * 1.3) * .015, ox = f.g.x * 16, oy = f.g.y * 12, E = f.E;
  for (const L of [true, false]) {   // gli stessi occhi di Kairos (js/render.js: eyeBall)
    const p = L ? E.pL : E.pR, X = (L ? LX : RX) + f.g.x * 9, Y = EYE_Y + f.g.y * 7, w = (L ? c.eLw : c.eRw) * EYE_W * (1 + .06 * b), h = Math.max(2, (L ? c.eLh : c.eRh) * breath * EYE_H * (1 - .25 * b));
    A(p.eye, 'd', eyePath(X, Y + eyeDrop(c.lift, h), w, h, c.lift));
    eyeBall(p, L, X, Y, w, h, { lift: c.lift, lt: L ? c.ltL : c.ltR, la: L ? c.laL : c.laR, lb: c.lb, b, gx: f.g.x, gy: f.g.y, pup: c.pup, wet: c.wet, shine: c.shine, sp: 0, sw: 0 }, t);
  }
  // sopracciglia
  const emph = voicing ? f.talk * 4 : 0, by = (v) => EYE_Y + v + oy * .4 + Math.sin(t * 3) - emph;
  A(E.bL, 'd', browPath(LX + ox * .5, by(c.byL), c.bal, c.barc, -1));
  A(E.bR, 'd', browPath(RX + ox * .5, by(c.byR), c.bar, c.barc, 1));
  const bo = n1(clamp(Math.max(c.bo, .4, voicing ? f.talk * .5 : 0), 0, 1)); A(E.bL, 'opacity', bo); A(E.bR, 'opacity', bo);
  // bocca, con le due curve di Kairos
  const talk = f.talk, mw = Math.max(16, c.mW + talk * 8), hw = mw / 2, mx = 200 + ox * .6, my = MY + oy * .5;
  const open = Math.max(0, c.mO + talk * 24), cc = c.mC, w = c.wv * Math.sin(t * 4), as = c.mAs;
  const yL = my + as * .3, yR = my - as, cy = my + cc * .9, lift = open * (.45 - clamp(cc / 60, 0, .3));
  const up = `M${n1(mx - hw)} ${n1(yL)} C${n1(mx - hw / 3)} ${n1(cy - w - lift)} ${n1(mx + hw / 3)} ${n1(cy + w - lift)} ${n1(mx + hw)} ${n1(yR)}`;
  const lo = ` C${n1(mx + hw / 3)} ${n1(cy + open * 1.3 + w)} ${n1(mx - hw / 3)} ${n1(cy + open * 1.3 - w)} ${n1(mx - hw)} ${n1(yL)}Z`;
  A(E.mo, 'd', up + (open > 1 ? lo : ''));
  A(E.mo, 'fill-opacity', open > 1 ? n1(clamp(open / 14, 0, 1) * .3) : 0);
  // testa: inclinazione dell'emozione e un leggero ondeggiare
  A(E.fg, 'transform', `rotate(${n1(c.tilt * .7 + Math.sin(t * .7) * 1.2)} 200 215) translate(0 ${n1(Math.sin(t * 1.6) * c.bob * 1.6 - (voicing ? talk * 1.5 : 0))})`);
}
// un solo ciclo per tutti i volti visibili (griglia o tavolo); si ferma quando il simposio non si vede
function symFaceLoop(now) {
  sym.raf = 0;
  if (!sym.open || document.hidden || symEl('symLive').hidden) return;
  const dt = Math.min(100, now - (sym.fLast || now - 16)); sym.fLast = now;
  const meet = symMeetView(), list = document.querySelectorAll(meet ? '#symGallery svg[data-id]' : '#symTable svg[data-id]');
  // con tanti volti si disegna un fotogramma sì e uno no (il bagliore costa)
  sym.fOdd = !sym.fOdd;
  if (list.length <= 4 || sym.fOdd) {
    const sp = sym.speakingId >= 0 ? symEl((meet ? 'symTile' : 'symSeat') + sym.speakingId) : null;
    list.forEach(svg => symFaceTick(svg, now, list.length <= 4 ? dt : dt * 2, sp));
  }
  sym.raf = requestAnimationFrame(symFaceLoop);
}
function symFaceStart() {
  if (sym.raf || !sym.open) return;
  // telefono lento (Kairos ha già ridotto il suo bagliore): alone più leggero anche qui
  if (document.body.classList.contains('low-fx')) symEl('symBlurB')?.setAttribute('stdDeviation', 0);
  sym.fLast = 0; sym.raf = requestAnimationFrame(symFaceLoop);
}
// i posti intorno al tavolo, alla stessa distanza l'uno dall'altro: il tavolo è largo e con angoli uguali ai lati si toccavano
function symSeatPos(n) {
  const at = (k) => { const a = -Math.PI / 2 + k / 360 * 2 * Math.PI; return { x: 50 + 41 * Math.cos(a), y: 50 + 37 * Math.sin(a) }; };
  const run = [0]; for (let k = 1; k <= 360; k++) { const a = at(k - 1), b = at(k); run.push(run[k - 1] + Math.hypot((b.x - a.x) * 2.3, b.y - a.y)); }
  return Array.from({ length: n }, (_, i) => at(run.findIndex(d => d >= run[360] * i / n)));
}
function symRenderTable() {
  const t = symEl('symTable'); if (!t) return;
  const n = sym.experts.length, mode = symStageMode();
  t.classList.toggle('compact', mode === 'compact'); t.classList.toggle('round', mode !== 'compact');
  if (!n) { t.innerHTML = ''; return; }
  const pos = symSeatPos(n), key = sym.experts.map(e => e.name).join('|');
  if (t.dataset.k !== key) {
    t.dataset.k = key;
    t.innerHTML = `<svg class="sym-net" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>` +
      sym.experts.map((e, i) => `<div class="sym-seat" id="symSeat${e.id}" style="left:${pos[i].x}%;top:${pos[i].y}%;--c:${e.color}" title="${symEsc(`${e.name}, ${e.role} (${e.temper}) · voce: ${e.voiceName || '–'}`)}">` +
        `<span class="sym-pop" aria-hidden="true"></span><div class="sym-face emo-sereno">${symFaceSvg(e)}</div><b class="sym-name">${symEsc(e.first)}</b><small>${symEsc(e.role)}</small></div>`).join('');
  }
  // le relazioni: linee blu per le alleanze, rosse per i conflitti; lo spessore è la forza
  t.querySelector('.sym-net').innerHTML = mode === 'compact' ? '' : symNetLines(pos, t.clientWidth || 640, t.clientHeight || 260);
  sym.experts.forEach(e => {
    const s = symEl('symSeat' + e.id); if (!s) return;
    s.classList.toggle('speaking', e.id === sym.speakingId);
    s.classList.toggle('dim', sym.speakingId >= 0 && e.id !== sym.speakingId);
  });
  symRenderGallery();
  symIcon('symStageBtn', mode === 'compact' ? 'circle' : 'grid', mode === 'compact' ? 'Tavolo rotondo, con le alleanze' : 'Tavolo compatto');
}
// al tavolo solo i legami forti (i sei più marcati): con tutti gli altri diventerebbe un groviglio
function symNetLines(pos, W, H) {
  return Object.entries(sym.rel).filter(([, v]) => Math.abs(v) >= 1.5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6).map(([k, v]) => {
    const [a, b] = k.split('-').map(Number), ia = sym.experts.findIndex(e => e.id === a), ib = sym.experts.findIndex(e => e.id === b);
    if (ia < 0 || ib < 0) return '';
    const w = Math.min(6, 1 + Math.abs(v) * .9);
    // piega verso il centro, così non passa sopra chi siede in mezzo, e si ferma prima dei volti e dei nomi
    const A = pos[ia], B = pos[ib], cx = 50 + ((A.x + B.x) / 2 - 50) * .15, cy = 50 + ((A.y + B.y) / 2 - 50) * .15, far = (q, P) => Math.hypot((q[0] - P.x) * W / 100, (q[1] - P.y) * H / 100) > 46;
    const pts = Array.from({ length: 41 }, (_, i) => { const t = i / 40, u = 1 - t; return [u * u * A.x + 2 * u * t * cx + t * t * B.x, u * u * A.y + 2 * u * t * cy + t * t * B.y]; }).filter(q => far(q, A) && far(q, B));
    if (pts.length < 2) return '';
    return `<path d="M${pts.map(q => q.map(x => x.toFixed(1)).join(',')).join('L')}" stroke="${v > 0 ? '#338ced' : '#eb6263'}" stroke-width="${w}" stroke-opacity=".75" vector-effect="non-scaling-stroke"><title>${symEsc(symById(a).first)} e ${symEsc(symById(b).first)}: ${v > 0 ? 'alleanza' : 'conflitto'} (${v > 0 ? '+' : ''}${v})</title></path>`;
  }).join('');
}
// ogni esperto compare due volte: al tavolo (dettagli) e nel suo riquadro (riunione)
const symSpots = (id) => [symEl('symSeat' + id), symEl('symTile' + id)].filter(Boolean);
function symFace(id) {
  const e = symById(id); if (!e) return;
  symSpots(id).forEach(x => { const f = x.querySelector('.sym-face'); if (f) f.className = 'sym-face emo-' + e.emo + (f.classList.contains('talk') ? ' talk' : ''); });
}
function symMouth(id, on) {
  symSpots(id).forEach(x => { x.querySelector('.sym-face')?.classList.toggle('talk', on); x.classList.toggle('voicing', on); });
}
function symFlicker(id) { symMouth(id, true); setTimeout(() => symMouth(id, false), 600); }   // l'interrotto si ferma un attimo dopo
// (non «thinking»: è la classe dei puntini di Kairos in css/face.css, che sposterebbe i riquadri)
function symThinking(id, on) { symSpots(id).forEach(x => x.classList.toggle('pensa', on)); }
function symPop(id, text) {
  symSpots(id).forEach(x => {
    const p = x.querySelector('.sym-pop'); if (!p) return;
    p.textContent = text; p.classList.remove('go'); void p.offsetWidth; p.classList.add('go');
  });
}
// la frase sotto i volti, nella riunione: intera, con il nome di chi parla, nel carattere più grande che ci sta
function symFrase(who, text, color) {
  const c = symEl('symFrase'); if (!c) return;
  c.hidden = !text; if (!text) return;
  c.style.setProperty('--c', color || 'var(--muted)');
  c.querySelector('small').textContent = who; c.querySelector('p').textContent = text; c.scrollTop = 0;
  symFraseFit();
}
function symFraseFit() {
  const c = symEl('symFrase'), p = c?.querySelector('p'); if (!c || c.hidden || !c.clientHeight) return;
  let k = innerWidth >= 1000 ? 38 : 29;
  c.classList.remove('lunga');
  do p.style.fontSize = k + 'px'; while (c.scrollHeight > c.clientHeight + 1 && --k >= 16);
  c.classList.toggle('lunga', k < 16);   // lunghissima su uno schermo piccolo: prende un po' di posto ai volti
}
// la barra grande con la frase che si sta dicendo
function symNow(e, text) {
  symFrase(e ? `${e.name}, ${e.role}` : '', e ? text : '', e?.color);
  const n = symEl('symNow'); if (!n) return;
  if (!e) {
    n.classList.add('idle'); n.style.removeProperty('--c'); n.querySelector('small').textContent = n.querySelector('p').textContent = '';
    return;
  }
  n.classList.remove('idle'); n.style.setProperty('--c', e.color);
  n.querySelector('small').textContent = `${e.name}, ${e.role}`;
  n.querySelector('p').textContent = text;
}

/* ---------- disegno: la riunione a griglia ----------
   un riquadro per esperto, come in una videochiamata: 2 = schermo diviso in due, 4 = in quattro, e così via.
   Il riquadro di chi parla si illumina e il volto parla; sotto c'è la frase che sta dicendo (symFrase). Chi parlerà dopo alza la mano.
   È la vista di partenza a ogni apertura. Doppio tocco: testo, commenti, Osservatorio e il resto. */
const symMeetView = () => (sym.view || 'meet') === 'meet';
function symSetView(v, focusId) {
  sym.view = v;
  symEl('symLive').dataset.view = v;
  symButtons(); symFaceStart(); if (sym.lab) symLabFaDraw();
  if (v === 'meet') { symGalleryLayout(); return; }
  symRenderTable(); symRenderObs();
  const box = symEl('symLog');
  // doppio tocco su un esperto: il verbale mostra il suo ultimo intervento
  const last = focusId >= 0 ? sym.log.filter(l => (l.kind === 'exp' || l.kind === 'lab') && l.id === focusId).pop() : null;
  requestAnimationFrame(() => {
    const d = last && symEl('symMsg' + last.uid);
    if (d) { d.scrollIntoView({ block: 'center' }); d.classList.add('flash'); setTimeout(() => d.classList.remove('flash'), 1400); }
    else if (box) box.scrollTop = box.scrollHeight;
  });
}
function symRenderGallery() {
  const g = symEl('symGallery'); if (!g) return;
  const key = sym.experts.map(e => e.name).join('|');
  if (g.dataset.k !== key) {
    g.dataset.k = key;
    g.innerHTML = sym.experts.map(e => `<div class="sym-pt" id="symTile${e.id}" data-id="${e.id}" style="--c:${e.color}" title="${symEsc(`${e.name}, ${e.role} (${e.temper}) · voce: ${e.voiceName || '–'}`)}">` +
      `<div class="sym-tileav"><div class="sym-face emo-${e.emo || 'sereno'}">${symFaceSvg(e, 't')}</div></div>` +
      `<span class="sym-hand">vuole parlare</span>` +
      `<div class="sym-tilename"><span class="sym-eq" aria-hidden="true"><i></i><i></i><i></i></span><span class="sym-tilewho"><b>${symEsc(e.first)}<span class="sym-ln">${symEsc(e.name.slice(e.first.length))}</span></b><small>${symEsc(e.role)}</small></span></div></div>`).join('');
    symGalleryLayout();
  }
  // chi ha già la parola pronta (prossimo intervento già scritto) alza la mano
  const next = sym.on ? sym.script.find(x => x.kind === 'exp' && !x.shown) : null;
  sym.experts.forEach(e => {
    const t = symEl('symTile' + e.id); if (!t) return;
    t.classList.toggle('speaking', e.id === sym.speakingId);
    t.classList.toggle('hand', !!next && next.id === e.id && e.id !== sym.speakingId);
  });
}
// come nelle videochiamate: 2 = schermo diviso in due, 3-4 = in quattro, 5-6 = in sei, 7-9 = in nove, 10 = in dodici;
// in verticale (telefono) righe e colonne si scambiano
const SYM_GRID = [[1, 1], [1, 1], [2, 1], [2, 2], [2, 2], [3, 2], [3, 2], [3, 3], [3, 3], [3, 3], [4, 3]];
function symGalleryLayout() {
  const g = symEl('symGallery'), n = sym.experts.length; if (!g || !n || !g.clientWidth) return;
  const pad = parseFloat(getComputedStyle(g).paddingLeft) || 0, gap = parseFloat(getComputedStyle(g).columnGap) || 0;
  const W = g.clientWidth - 1 - pad * 2, H = g.clientHeight - 1 - pad * 2;   // clientWidth arrotonda: mezzo pixel in più manderebbe a capo un riquadro
  let [cols, rows] = SYM_GRID[Math.min(n, 10)];
  if (H > W * 1.15) [cols, rows] = [rows, cols];
  if (H < 100) [cols, rows] = [n, 1];   // «Creare insieme» sul telefono: una fila di volti, il resto è per il testo
  g.style.setProperty('--tw', Math.floor((W - gap * (cols - 1)) / cols) + 'px');
  g.style.setProperty('--th', Math.floor((H - gap * (rows - 1)) / rows) + 'px');
  g.dataset.cols = cols;
}
// doppio tocco (o doppio clic): due tocchi vicini entro 350 ms; single (facoltativo) per il tocco singolo
function symOnDoubleTap(el, fn, single) {
  let last = null, timer = 0;
  el.addEventListener('pointerup', (ev) => {
    if (ev.button > 0 || ev.target.closest('button, a, input, select, label')) return;
    const now = performance.now();
    if (last && now - last.t < 350 && Math.hypot(ev.clientX - last.x, ev.clientY - last.y) < 40) { last = null; clearTimeout(timer); ev.preventDefault(); fn(ev); return; }
    last = { t: now, x: ev.clientX, y: ev.clientY };
    if (single) { clearTimeout(timer); timer = setTimeout(() => single(ev), 360); }
  });
}

/* ---------- disegno: il verbale ---------- */
function symEntryHtml(l) {
  if (l.kind === 'lab') return symLabEntryHtml(l);
  if (l.kind === 'mod') return `<b>${symEsc(l.who || 'Moderatore')}</b><p>${symEsc(l.text)}</p>`;
  if (l.kind === 'human') return `<b>Dal pubblico</b><p>${symEsc(l.text)}</p>`;
  const e = symById(l.id), p = symNum(l.meta?.posizione), q = symNum(l.meta?.convinzione);
  const sents = (l.say || l.sents).map((s, i) => `<span class="s" data-i="${i}">${symEsc(s.text)}${s.frag ? '…' : ''}</span>`).join(' ');
  const by = l.cut ? symById(l.cutBy) : null, vic = l.phase === 'taglio' ? symById(l.spec?.victim) : null;
  // sotto le parole, in piccolo: le interruzioni, l'idea nuova, i commenti di chi ascoltava
  const cut = [vic ? `Interrompe ${symEsc(vic.first)}` : '', by ? `${vic ? 'i' : 'I'}nterrott${e.g === 'f' ? 'a' : 'o'} da ${symEsc(by.first)}` : ''].filter(Boolean).join(', ');
  const tags = [cut ? `<span class="sym-tag cut">${cut}</span>` : '', l.idea ? `<span class="sym-tag idea">Idea nuova: ${symEsc(l.idea)}</span>` : '',
    l.bcDone?.length ? `<span class="sym-tag bc">${l.bcDone.map(b => `<i style="--c:${symById(b.id)?.color}">${symEsc(symById(b.id)?.first)}:</i> ${symEsc(b.text)}`).join(' ')}</span>` : ''].join('');
  const priv = sym.showPriv && (l.thought || (q != null && q !== p)) ? `<p class="sym-priv">${q != null && q !== p ? `In privato è ${symStance(q)}. ` : ''}${l.thought ? `«${symEsc(l.thought)}»` : ''}</p>` : '';
  return `<b>${symEsc(e.name)} <small title="${symTurnLbl(l.turn)}">${symEsc(e.role)}${p != null ? ` · ${symSide(p)}` : ''}</small></b><p>${sents}</p><div class="sym-tags">${tags}</div>${priv}`;
}
const symMsgHtml = (l) => `<div class="sym-msg${l.kind !== 'exp' ? ' ' + l.kind : ''}${l.speaking ? ' live' : ''}" id="symMsg${l.uid}"${symById(l.id) ? ` style="--c:${symById(l.id).color}"` : ''}>${symEntryHtml(l)}</div>`;
function symRenderLog() {
  const box = symEl('symLog'); if (!box) return;
  const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 60;
  box.innerHTML = sym.log.map(symMsgHtml).join('');
  if (stick) box.scrollTop = box.scrollHeight;
  symButtons();
}
function symRenderEntry(l) {
  const d = symEl('symMsg' + l.uid); if (!d) return;
  const box = symEl('symLog'), stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 60;
  d.innerHTML = symEntryHtml(l); symMarkSent(l, l.cur ?? -1);
  if (stick) box.scrollTop = box.scrollHeight;
}
function symMarkSent(l, i) {
  l.cur = i;
  const d = symEl('symMsg' + l.uid); if (!d) return;
  d.classList.toggle('live', i >= 0);
  d.querySelectorAll('.s').forEach(s => s.classList.toggle('on', +s.dataset.i === i));
  if (i >= 0) { const box = symEl('symLog'); if (box.scrollTop + box.clientHeight >= box.scrollHeight - 160) box.scrollTop = box.scrollHeight; }
}

/* ---------- disegno: l'osservatorio ---------- */
const symPct = (v) => v == null ? '–' : Math.round(v * 100) + '%';
function symTrend(key) {
  const h = sym.hist.filter(x => x[key] != null); if (h.length < 2) return '';
  const d = h[h.length - 1][key] - h[Math.max(0, h.length - 5)][key];
  return Math.abs(d) < .03 ? '' : d > 0 ? '<i title="in salita negli ultimi interventi">↑</i>' : '<i title="in discesa negli ultimi interventi">↓</i>';
}
function symRenderObs() {
  const box = symEl('symObs'); if (!box || !symObsShown()) return;
  if (sym.lab) { symLabObs(box); return; }
  const keep = box.scrollTop;
  const m = sym.hist[sym.hist.length - 1] || {};
  const ideas = sym.events.filter(x => x.kind === 'idea').length, cuts = sym.events.filter(x => x.kind === 'taglio').length;
  const tiles = [['Consenso', symPct(m.consenso), symTrend('consenso'), 'Quanto sono vicine le posizioni dette sulla tesi'],
    ['Divisione', symPct(m.polar), symTrend('polar'), 'Quanti sono su fronti opposti e lontani'],
    ['Non detto', symPct(m.conform), symTrend('conform'), 'Quanto quello che dicono è lontano da quello che pensano'],
    ['Interruzioni', String(cuts), '', 'Quante volte qualcuno ha parlato sopra un altro'],
    ['Idee nuove', String(ideas), '', 'Idee nuove dichiarate dagli esperti']];
  const top = [...sym.experts].sort((a, b) => symInfluence(b) - symInfluence(a));
  const maxInf = Math.max(1, ...top.map(symInfluence));
  const evs = sym.events.filter(x => x.kind !== 'idea').slice(-12).reverse();
  const evTxt = (x) => `<span title="${symTurnLbl(x.t)}">` + (x.kind === 'cambio' ? `<b>${symEsc(symById(x.id).first)}</b> cambia idea: da ${symStance(x.a)} a ${symStance(x.b)}${x.from >= 0 ? ` dopo ${symEsc(symById(x.from).first)}` : ''}`
    : x.kind === 'taglio' ? `<b>${symEsc(symById(x.id).first)}</b> interrompe <b>${symEsc(symById(x.from)?.first)}</b>`
    : `<b>${symEsc(symById(x.id).first)}</b> riprende un'idea di <b>${symEsc(symById(x.from).first)}</b>${x.text ? `: ${symEsc(x.text)}` : ''}`) + '</span>';
  const said = (e) => [`${e.spoke} ${e.spoke === 1 ? 'intervento' : 'interventi'}`, e.cuts ? `${e.cuts} ${e.cuts === 1 ? 'interruzione' : 'interruzioni'}` : '', e.cutBy ? `${e.cutBy} ${e.cutBy === 1 ? 'subita' : 'subite'}` : ''].filter(Boolean).join(', ');
  box.innerHTML =
    (sym.summary ? `<section class="sym-card wide"><h4>A che punto sono${sym.clima ? ` <small>clima ${symEsc(sym.clima)}</small>` : ''}</h4><p>${symEsc(sym.summary)}</p></section>` : '') +
    `<div class="sym-tiles wide">${tiles.map(t => `<div class="sym-tile" title="${symEsc(t[3])}"><small>${t[0]}</small><b>${t[1]} ${t[2]}</b></div>`).join('')}</div>` +
    (sym.report ? `<section class="sym-card report wide"><h4>Il rapporto dell'osservatore</h4>${symMd(sym.report)}</section>` : sym.ending ? '<section class="sym-card wide"><p class="sym-muted">L\'osservatore scrive il rapporto finale…</p></section>' : '') +
    (sym.phen.length ? `<section class="sym-card wide"><h4>Che cosa sta emergendo</h4>${sym.phen.slice().reverse().map(p =>
      `<div class="sym-phen"><b>${symEsc(p.titolo)}</b><small>${symEsc(SYM_PHEN[p.tipo] || SYM_PHEN.idea_emergente)}${p.chi.length ? ': ' + p.chi.map(id => symEsc(symById(id)?.first)).join(', ') : ''}</small><p>${symEsc(p.descrizione)}</p>${p.prova ? `<q>${symEsc(p.prova)}</q>` : ''}</div>`).join('')}</section>` : '') +
    `<section class="sym-card"><h4>Come si schierano</h4>${symCampsHtml()}${symDotPlot()}</section>` +
    `<section class="sym-card"><h4>Chi sta con chi</h4>${symNetMap()}</section>` +
    `<section class="sym-card"><h4>Clima nel tempo</h4>${symLineChart()}</section>` +
    `<section class="sym-card"><h4>Influenza</h4>${top.map(e => `<div class="sym-bar"><span>${symEsc(e.first)}</span><i style="width:${Math.max(2, symInfluence(e) / maxInf * 100)}%"></i><b>${Math.round(symInfluence(e) * 10) / 10}</b></div>`).join('')}` +
    `<h4>Chi prende la parola</h4>${[...sym.experts].sort((a, b) => b.spoke - a.spoke).map(e => `<p class="sym-row2"><span>${symEsc(e.first)}</span><span>${said(e)}</span></p>`).join('')}</section>` +
    (evs.length ? `<section class="sym-card"><h4>Che cosa è cambiato</h4>${evs.map(x => `<p>${evTxt(x)}</p>`).join('')}</section>` : '') +
    (sym.showPriv && sym.experts.some(e => e.thought) ? `<section class="sym-card"><h4>Quello che non dicono</h4>${sym.experts.filter(e => e.thought).map(e => `<p><b>${symEsc(e.first)}</b>: «${symEsc(e.thought)}»</p>`).join('')}</section>` : '');
  box.scrollTop = keep;
  symChartHover();
}
/* ---------- la mappa delle relazioni: chi sta con chi, chi contro chi ----------
   La posizione vuol dire qualcosa: chi si è dato ragione sta nello stesso riquadro; le linee rosse uniscono solo chi si è
   scontrato, più spesse se è successo più volte. I legami che contano hanno un numero, spiegato a parole sotto la mappa.
   La stessa geometria (symRelMap) si disegna nell'Osservatorio (SVG) e nel PDF (symPdfNet in symreport.js). */
// quante volte due esperti si sono dati ragione, contraddetti o interrotti, e quando; v: accordi meno disaccordi (sym.rel)
function symRelPairs() {
  const P = new Map(), at = (a, b) => { const k = a < b ? `${a}-${b}` : `${b}-${a}`; if (!P.has(k)) P.set(k, { k, a: Math.min(a, b), b: Math.max(a, b), v: sym.rel[k] || 0, pro: 0, con: 0, tagli: 0, si: [], no: [] }); return P.get(k); };
  Object.keys(sym.rel).forEach(k => at(...k.split('-').map(Number)));
  sym.log.filter(l => l.kind === 'exp').forEach(l => {
    symList(l.meta?.daccordo_con).filter(x => x.id !== l.id).forEach(x => { const p = at(l.id, x.id); p.pro++; p.si.push(l.turn); });
    symList(l.meta?.in_disaccordo_con).filter(x => x.id !== l.id).forEach(x => { const p = at(l.id, x.id); p.con++; p.no.push(l.turn); });
    if (l.phase === 'taglio' && l.spec?.victim >= 0 && l.spec.victim !== l.id) { const p = at(l.id, l.spec.victim); p.tagli++; p.no.push(l.turn); }
  });
  return [...P.values()].filter(p => p.v && symById(p.a) && symById(p.b)).sort((x, y) => Math.abs(y.v) - Math.abs(x.v) || x.k.localeCompare(y.k));
}
const symRelV = (a, b) => sym.rel[a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`] || 0;
/* i gruppi: la divisione del tavolo che tiene insieme più accordi e separa più scontri. Gli esperti sono al massimo 10,
   quindi si provano tutte (meno di 120.000) e il risultato si ricorda finché le relazioni non cambiano */
function symRelGroups() {
  const key = sym.experts.map(e => e.id).join() + JSON.stringify(sym.rel);
  if (symRelGroups.k === key) return symRelGroups.r;
  const has = (e) => sym.experts.some(x => x !== e && Math.abs(symRelV(e, x)) >= 1), E = sym.experts.filter(has), n = E.length;
  // due che non si sono mai parlati non sono un gruppo: contano un'inezia contro
  const W = E.map(x => E.map(y => symRelV(x, y) || -.05)), left = Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) left[i] = left[i + 1] + W[i].slice(0, i).reduce((s, v) => s + Math.max(0, v), 0);   // il massimo che si può ancora guadagnare
  let best = -1e9, out = []; const g = [];
  const go = (i, score) => {
    if (score + left[i] <= best + 1e-9) return;
    if (i === n) { best = score; out = g.map(x => x.slice()); return; }
    for (const x of g) { let d = 0; for (const j of x) d += W[i][j]; x.push(i); go(i + 1, score + d); x.pop(); }
    g.push([i]); go(i + 1, score); g.pop();
  };
  go(0, 0);
  symRelGroups.k = key;
  return symRelGroups.r = { groups: out.map(x => x.map(i => E[i])).sort((x, y) => y.length - x.length), lone: sym.experts.filter(e => !has(e)) };
}
// i legami da spiegare: gli scontri e le intese più forti (al massimo tre e due)
function symRelTop(pairs = symRelPairs()) {
  const pick = (list, n) => { const strong = list.filter(p => Math.abs(p.v) >= 2); return (strong.length ? strong : list.filter(p => Math.abs(p.v) >= 1).slice(0, 1)).slice(0, n); };
  return [...pick(pairs.filter(p => p.v < 0), 3), ...pick(pairs.filter(p => p.v > 0), 2)];
}
const symAnd = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
// la mappa detta in una o due frasi
function symRelSay(pairs = symRelPairs()) {
  const { groups, lone } = symRelGroups(), N = sym.experts.length, big = groups.filter(g => g.length > 1), out = [];
  const foes = sym.experts.map(e => ({ e, n: sym.experts.filter(x => x !== e && symRelV(e, x) <= -1).length })).sort((a, b) => b.n - a.n)[0];
  if (!groups.length) return 'Finora nessuno si è schierato apertamente con qualcuno o contro qualcuno.';
  if (N === 2) return `${pairs.some(p => p.v <= -1) ? 'Uno scontro a due tra' : 'D\'accordo tra loro:'} ${symAnd(sym.experts.map(e => e.first))}.`;
  if (N > 3 && foes.n >= (N - 1) * .6 && big.length < 2) out.push(`${foes.e.first} ha tenuto testa ${foes.n === N - 1 ? 'a tutto il tavolo' : 'a quasi tutto il tavolo'}: in disaccordo con ${foes.n} ${N - 1 === foes.n ? 'persone' : `persone su ${N - 1}`}.`);
  else if (big.length > 1) out.push(`Il tavolo si è diviso in ${big.length === 2 ? 'due' : big.length} gruppi: ${big.map(g => symAnd(g.map(e => e.first))).join('; ')}.`);
  else if (!pairs.some(p => p.v <= -1)) out.push('Nessuno scontro vero: si sono dati ragione a vicenda.');
  else out.push(big.length ? `${symAnd(big[0].map(e => e.first))} si sono dati ragione; gli scontri sono stati soprattutto con ${symAnd(groups.filter(g => g !== big[0]).flat().map(e => e.first)) || 'qualcuno dello stesso gruppo'}.` : 'Ognuno ha difeso la sua idea: non si sono formati gruppi.');
  if (lone.length) out.push(`${symAnd(lone.map(e => e.first))}: senza legami marcati.`);
  return out.join(' ');
}
// un legame a parole: «in disaccordo 4 volte, perché…»; il perché lo scrive il modello con il resoconto (voce "legami")
function symRelWhy(p) {
  const A = symById(p.a), B = symById(p.b), war = p.v < 0, n = war ? p.con : p.pro, t = (war ? p.no : p.si).slice().sort((x, y) => x - y);
  const j = typeof symRep !== 'undefined' ? symRep.j : null;
  const why = (Array.isArray(j?.legami) ? j.legami : []).find(l => { const c = symList(l?.chi).map(e => e.id); return c.includes(p.a) && c.includes(p.b); })?.perche;
  const m = war ? p.pro : p.con, art = (k) => `${k === 8 || k === 11 ? 'l\'' : 'il '}${k}°`, cuts = p.tagli === 1 ? 'un\'interruzione' : `${p.tagli} interruzioni`;
  const times = war && !n && p.tagli ? `si sono parlati sopra: ${cuts}` : `${war ? 'in disaccordo' : 'd\'accordo'}${n > 1 ? ` ${n} volte` : ''}${m ? ` (e ${war ? 'd\'accordo' : 'in disaccordo'} ${m > 1 ? `${m} volte` : 'una volta'})` : ''}${war && p.tagli ? `, con ${cuts}` : ''}`;
  const tail = why ? `, perché ${String(why).trim().replace(/^perch[eé]\s+/i, '').replace(/[.\s]+$/, '')}` : t.length ? (t[0] === t[t.length - 1] ? `, ${art(t[0]).replace(/^l'/, 'all\'').replace(/^il /, 'al ')} intervento` : `, tra ${art(t[0])} e ${art(t[t.length - 1])} intervento`) : '';
  return { war, who: `${A.first} e ${B.first}`, text: `${times}${tail}.` };
}
// titolo e sottotitolo di un riquadro
function symRelTitle(g, groups) {
  const sw = (v) => v == null ? '' : v >= .5 ? 'a favore' : v <= -.5 ? 'contro' : 'in bilico';
  if (g.length === 1) {
    const e = g[0], a = sw(e.pub[0]?.v), b = sw(symCurPub(e)), foes = sym.experts.filter(x => x !== e && symRelV(e, x) <= -1).length;
    return [sym.experts.length > 3 && foes >= (sym.experts.length - 1) * .5 ? 'Controcorrente' : 'Per conto proprio', !b ? '' : a !== b ? `prima ${a}, poi ${b}` : b === 'in bilico' ? 'in bilico sulla tesi' : b === 'contro' ? 'contro la tesi' : 'a favore della tesi'];
  }
  const side = (x) => ['contro', 'a favore', 'in bilico'].find(s => x.filter(e => sw(symCurPub(e)) === s).length >= x.length * .7) || '';
  const s = side(g), most = s && !g.every(e => sw(symCurPub(e)) === s), same = groups.some(x => !x.includes(g[0]) && x.length > 1 && side(x) === s);
  const name = s === 'contro' ? 'Contro la tesi' : s === 'a favore' ? 'A favore della tesi' : s ? 'In bilico sulla tesi' : '';
  return [name && !same ? name : `Gruppo di ${symAnd(g.slice().sort((a, b) => symInfluence(b) - symInfluence(a)).slice(0, 1).map(e => e.first))}`, !name ? 'si danno ragione, divisi sulla tesi' : same ? `${most ? 'quasi tutti ' : ''}${name.toLowerCase()}` : `${most ? 'quasi tutti; ' : ''}si danno ragione`];
}
/* geometria: il gruppo più grande a sinistra, gli altri a destra; o: { W larghezza, col larghezza dei riquadri, row, head, pad, arc } */
function symRelMap(o) {
  const { groups, lone } = symRelGroups(), pairs = symRelPairs(), top = symRelTop(pairs), num = new Map(top.map((p, i) => [p.k, i + 1]));
  if (!groups.length) return null;
  const [main, ...rest] = groups, hOf = (g) => o.head + g.length * o.row + o.pad, gap = 10, one = !rest.length;
  const HL = hOf(main), HR = rest.reduce((s, g) => s + hOf(g) + gap, -gap), H = Math.max(HL, HR, 0), at = new Map();
  // in ogni riquadro le persone più legate stanno vicine; se di fronte ce n'è più d'una, all'altezza di chi le contraddice
  const chain = (g) => {
    const left = g.slice(), out = [left.sort((a, b) => Math.max(...g.map(x => x === b ? -9 : symRelV(b, x))) - Math.max(...g.map(x => x === a ? -9 : symRelV(a, x))))[0]];
    left.shift();
    while (left.length) { const last = out[out.length - 1]; left.sort((a, b) => symRelV(last, b) - symRelV(last, a)); out.push(left.shift()); }
    return out;
  };
  const boxes = [], put = (g, x, y, side) => {
    const [title, sub] = symRelTitle(g, groups), box = { x, y, w: o.col, h: hOf(g), side, title, sub, people: [] };
    g.forEach((e, i) => { const p = { e, i, side, y: y + o.head + (i + .5) * o.row, x0: x, x1: x + o.col }; box.people.push(p); at.set(e.id, p); });
    boxes.push(box);
  };
  const xR = o.W - o.col; let y = (H - HR) / 2;
  const others = rest.flat(); rest.forEach(g => { put(chain(g), xR, y, 1); y += hOf(g) + gap; });
  let L = chain(main);
  if (others.length > 1) { const bary = (e) => { let s = 0, w = 0; others.forEach(x => { const v = Math.max(0, -symRelV(e, x)); s += v * at.get(x.id).y; w += v; }); return w ? s / w : H / 2; }; L = L.map((e, i) => [e, bary(e), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]); }
  put(L, one ? (o.W - o.col) / 2 : 0, (H - HL) / 2, 0);
  const links = [], curve = (f, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const same = (A, B) => boxes.some(b => b.people.includes(A) && b.people.includes(B));
  // tra riquadri diversi: gli scontri (al massimo 9, i più forti) e le intese con un numero
  pairs.filter(p => p.v <= -1 || num.has(p.k)).forEach(p => {
    let A = at.get(p.a), B = at.get(p.b); if (!A || !B || same(A, B) || (links.length >= 9 && !num.has(p.k))) return;
    if (A.side > B.side) [A, B] = [B, A];
    const pts = A.side !== B.side ? curve(t => [A.x1 + t * (B.x0 - A.x1), A.y + (B.y - A.y) * t * t * (3 - 2 * t)])
      : curve(t => [A.x0 - Math.sin(Math.PI * t) * Math.min(26, 10 + Math.abs(A.y - B.y) * .1), A.y + t * (B.y - A.y)]);
    links.push({ war: p.v < 0, v: Math.abs(p.v), n: num.get(p.k) || 0, pts, at: pts[A.side !== B.side ? 7 : 12], p });
  });
  // i legami più forti dentro un riquadro: un arco sul bordo esterno
  const used = [];
  top.forEach(p => {
    const A = at.get(p.a), B = at.get(p.b); if (!A || !B || !same(A, B)) return;
    let r = Math.min(o.arc, o.arc * .55 + Math.abs(A.i - B.i) * 3); const my = (A.y + B.y) / 2;
    if (used.some(u => Math.abs(u - my) < 15)) r = o.arc * .4; used.push(my);
    const x = A.side ? A.x1 : A.x0, s = A.side ? -1 : 1, pts = curve(t => [x + s * (o.arc + 2 - Math.sin(Math.PI * t) * r), A.y + t * (B.y - A.y)]);
    links.push({ war: p.v < 0, v: Math.abs(p.v), n: num.get(p.k) || 0, pts, at: pts[12], p });
  });
  // i numeri non si coprono: ognuno scorre lungo la sua linea finché trova posto
  const put2 = []; links.filter(l => l.n).forEach(l => {
    const free = (q) => put2.every(u => Math.hypot(u[0] - q[0], u[1] - q[1]) > 16), i = [l.pts.indexOf(l.at), 9, 5, 12, 14, 16, 4, 18].find(k => free(l.pts[k]));
    if (i != null) l.at = l.pts[i]; put2.push(l.at);
  });
  return { W: o.W, H, boxes, links, top, lone, say: symRelSay(pairs) };
}
const symRelWidth = (v) => Math.min(5, .8 + v * .8);
// nell'Osservatorio: il disegno è largo quanto il pannello, così nomi e titoli restano leggibili anche al telefono
function symNetMap() {
  const w = symEl('symObs')?.clientWidth || 396, room = Math.round(Math.max(290, Math.min(460, w >= 820 ? (w - 92) / 2 : w - (symWide() ? 56 : 36)))) - 16;
  const M = symRelMap({ W: room, col: Math.min(165, Math.round((room - 56) / 2)), row: 26, head: 50, pad: 8, arc: 17 });
  if (!M) return `<p class="sym-muted">${symRelSay()}</p>`;
  const C = { true: '#eb6263', false: '#338ced' }, cut = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
  const badge = (n, x, y, war) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8.5" fill="${C[war]}" stroke="#141312" stroke-width="1.5"/><text x="${x.toFixed(1)}" y="${(y + 3.9).toFixed(1)}" text-anchor="middle" class="nb">${n}</text>`;
  const wrap = (t, n) => { const out = ['']; t.split(' ').forEach(x => { if ((out[out.length - 1] + ' ' + x).length > n && out[out.length - 1]) out.push(x); else out[out.length - 1] = (out[out.length - 1] + ' ' + x).trim(); }); return out; };
  const svg = `<svg viewBox="-8 -1 ${M.W + 16} ${M.H + 2}" class="sym-netmap" role="img" aria-label="${symEsc(M.say)}">` +
    M.boxes.map(b => `<rect x="${b.x}" y="${b.y.toFixed(1)}" width="${b.w}" height="${b.h}" rx="10" class="grp${b.people.length > 1 ? '' : ' solo'}"/><text x="${b.x + 11}" y="${(b.y + 18).toFixed(1)}" class="gt">${symEsc(b.title)}</text>` +
      wrap(b.sub, Math.floor((b.w - 20) / 5.8)).slice(0, 2).map((t, i) => `<text x="${b.x + 11}" y="${(b.y + 32 + i * 13).toFixed(1)}" class="gs">${symEsc(t)}</text>`).join('')).join('') +
    M.links.map(l => `<path d="${l.pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('')}" style="stroke:${C[l.war]};stroke-width:${symRelWidth(l.v)};opacity:${l.n ? 1 : .45}"><title>${symEsc((x => `${x.who}: ${x.text}`)(symRelWhy(l.p)))}</title></path>`).join('') +
    // a sinistra i nomi rientrano, per lasciare posto agli archi sul bordo esterno; a destra gli archi stanno dopo i nomi
    M.boxes.map(b => b.people.map(p => { const x = b.x + (b.side ? 16 : 28); return `<circle cx="${x}" cy="${p.y.toFixed(1)}" r="5" fill="${p.e.color}"/><text x="${x + 11}" y="${(p.y + 4.7).toFixed(1)}" class="nm">${symEsc(cut(p.e.first, Math.floor((b.w - 48) / 7.2)))}<title>${symEsc(`${p.e.name}, ${p.e.role}`)}</title></text>`; }).join('')).join('') +
    M.links.filter(l => l.n).map(l => badge(l.n, l.at[0], l.at[1], l.war)).join('') + '</svg>';
  return `<p class="sym-rel-say">${symEsc(M.say)}</p>${svg}` +
    `<ol class="sym-rel-why">${M.top.map((p, i) => { const w = symRelWhy(p); return `<li class="${w.war ? 'war' : 'ok'}"><i>${i + 1}</i><span><b>${symEsc(w.who)}</b> ${symEsc(w.text)}</span></li>`; }).join('')}</ol>` +
    '<p class="sym-legend"><span><i class="bx"></i>si sono dati ragione</span><span><i class="ln red"></i>scontri</span><span><i class="ln blue"></i>intese più forti</span></p>';
}
// Markdown minimo per il rapporto (titoli, elenchi, grassetto)
function symMd(md) {
  const inl = (t) => symEsc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>');
  let html = '', ul = false;
  md.split('\n').forEach(line => {
    const l = line.trim();
    if (/^[-*•]\s+/.test(l)) { if (!ul) { html += '<ul>'; ul = true; } html += `<li>${inl(l.replace(/^[-*•]\s+/, ''))}</li>`; return; }
    if (ul) { html += '</ul>'; ul = false; }
    if (!l) return;
    const h = l.match(/^#{1,4}\s+(.*)/);
    html += h ? `<h5>${inl(h[1])}</h5>` : `<p>${inl(l)}</p>`;
  });
  if (ul) html += '</ul>';
  return html;
}
// consenso e polarizzazione lungo gli interventi (stessa scala 0-100%: un solo asse)
function symLineChart() {
  const h = sym.hist.filter(x => x.consenso != null);
  if (h.length < 2) return '<p class="sym-muted">Il grafico arriva dopo i primi interventi.</p>';
  const W = 320, H = 130, L = 30, R = 8, T = 8, B = 20;
  const x = (t) => L + (t - h[0].t) / Math.max(1, h[h.length - 1].t - h[0].t) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
  const line = (k) => h.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
  const grid = [0, .5, 1].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${v * 100}%</text>`).join('');
  return `<div class="sym-chart"><svg viewBox="0 0 ${W} ${H}" data-l="${L}" data-r="${R}" role="img" aria-label="Consenso e divisione nel tempo">${grid}` +
    `<text x="${L}" y="${H - 4}">${symTurnLbl(h[0].t)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${symTurnLbl(h[h.length - 1].t)}</text>` +
    `<path d="${line('consenso')}" class="s1"/><path d="${line('polar')}" class="s2"/><line class="cross" y1="${T}" y2="${H - B}" x1="-10" x2="-10"/></svg>` +
    '<div class="sym-tip" hidden></div></div><p class="sym-legend"><span><i class="ln s1"></i>consenso</span><span><i class="ln s2"></i>divisione</span></p>';
}
function symChartHover() {
  const wrap = document.querySelector('#symObs .sym-chart'); if (!wrap) return;
  const svg = wrap.querySelector('svg'), tip = wrap.querySelector('.sym-tip'), cross = svg.querySelector('.cross');
  const h = sym.hist.filter(x => x.consenso != null);
  const move = (ev) => {
    const r = svg.getBoundingClientRect(), L = +svg.dataset.l, R = +svg.dataset.r, W = 320;
    const vx = (ev.clientX - r.left) / r.width * W, f = clamp((vx - L) / (W - L - R), 0, 1);
    const tt = h[0].t + f * (h[h.length - 1].t - h[0].t);
    const p = h.reduce((a, b) => Math.abs(b.t - tt) < Math.abs(a.t - tt) ? b : a);
    const px = L + (p.t - h[0].t) / Math.max(1, h[h.length - 1].t - h[0].t) * (W - L - R);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px);
    tip.hidden = false; tip.innerHTML = `<b>${symTurnLbl(p.t)}</b><br>Consenso ${symPct(p.consenso)}<br>Divisione ${symPct(p.polar)}`;
    tip.style.left = clamp(px / W * r.width, 60, r.width - 60) + 'px';
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('x1', -10); cross.setAttribute('x2', -10); });
}
// gli schieramenti a parole, sopra il grafico
function symCampsHtml() {
  const c = symCamps(), E = symEsc;
  const who = (a) => a.map(e => `<span style="--c:${e.color}" title="${E(e.name)}: ${E(symStance(symCurPub(e)))}${sym.showPriv && symCurPriv(e) != null && Math.abs(symCurPriv(e) - symCurPub(e)) >= 1 ? ` · in privato ${E(symStance(symCurPriv(e)))}` : ''}">${E(e.first)}</span>`).join('');
  const row = (k, lbl, a) => a.length ? `<div class="sym-camp ${k}"><small>${lbl}</small><p>${who(a)}</p></div>` : '';
  const h = row('pro', 'A favore', c.favore) + row('mid', 'In bilico', c.bilico) + row('con', 'Contro', c.contro);
  return h ? `<div class="sym-camps">${h}</div>` : '';
}
// una riga per esperto: da dove è partito (cerchio vuoto) a dove è ora (pieno), e dove sta in privato (rombo)
function symDotPlot() {
  const W = 320, L = 74, R = 12, row = 22, n = sym.experts.length, H = n * row + 26;
  const x = (v) => L + (v + 2) / 4 * (W - L - R);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Posizioni degli esperti sulla tesi">`;
  [-2, -1, 0, 1, 2].forEach(v => { s += `<line x1="${x(v)}" x2="${x(v)}" y1="4" y2="${H - 20}" class="g${v === 0 ? ' z' : ''}"/>`; });
  s += `<text x="${x(-2)}" y="${H - 6}" text-anchor="start">contro</text><text x="${x(0)}" y="${H - 6}" text-anchor="middle">in bilico</text><text x="${x(2)}" y="${H - 6}" text-anchor="end">a favore</text>`;
  sym.experts.forEach((e, i) => {
    const cy = 14 + i * row, a = e.pub[0]?.v, b = symCurPub(e), q = symCurPriv(e);
    s += `<text x="${L - 8}" y="${cy + 4}" text-anchor="end" class="nm">${symEsc(e.first)}</text>`;
    if (a == null) { s += `<text x="${x(0)}" y="${cy + 4}" text-anchor="middle" class="na">non ancora espresso</text>`; return; }
    const tip = `<title>${symEsc(e.name)}: all'inizio ${symStance(a)}, ora ${symStance(b)}${q != null ? `, in privato ${symStance(q)}` : ''}</title>`;
    s += `<g>${tip}<line x1="${x(a)}" x2="${x(b)}" y1="${cy}" y2="${cy}" stroke="${e.color}" stroke-width="2"${e.dash ? ' stroke-dasharray="3 2"' : ''}/>` +
      `<circle cx="${x(a)}" cy="${cy}" r="4.5" fill="#141312" stroke="${e.color}" stroke-width="2"/><circle cx="${x(b)}" cy="${cy}" r="5" fill="${e.color}" stroke="#141312" stroke-width="2"/>` +
      (sym.showPriv && q != null ? `<rect x="${x(q) - 4}" y="${cy - 4}" width="8" height="8" transform="rotate(45 ${x(q)} ${cy})" fill="none" stroke="#efefef" stroke-width="1.5"/>` : '') + '</g>';
  });
  return s + `</svg><p class="sym-legend"><span><i class="dt o"></i>all'inizio</span><span><i class="dt"></i>adesso</span>${sym.showPriv ? '<span><i class="dt q"></i>in privato</span>' : ''}</p>`;
}

/* ---------- esportazione: verbale, numeri e rapporto in Markdown ---------- */
function symMarkdown() {
  const d = new Date(), m = sym.hist[sym.hist.length - 1] || {};
  const lines = [`# Simposio: ${sym.title || 'senza titolo'}`, '', `*${d.toLocaleDateString('it-IT')} · ${sym.turn} interventi · obiettivo: ${SYM_GOALS[sym.setup.goal]?.[0]}*`, '',
    ...(sym.ctx ? [`**Documento di contesto:** ${sym.ctxName || 'testo'} (${sym.ctx.split(/\s+/).length} parole, in fondo)`, ''] : []),
    `**Domanda:** ${sym.question || '–'}`, '', `**Tesi in esame:** «${sym.thesis}»`, '', '## Al tavolo', '',
    ...sym.experts.map(e => `- **${e.name}**, ${e.role}${symProvTag(e)} — temperamento ${e.temper}; all'inizio ${symStance(e.pub[0]?.v)}, alla fine ${symStance(symCurPub(e))}, in privato ${symStance(symCurPriv(e))}; ${e.spoke} interventi, ${e.cuts} interruzioni fatte e ${e.cutBy} subite`), '',
    '## Numeri finali', '', `- Consenso: ${symPct(m.consenso)}`, `- Divisione: ${symPct(m.polar)}`, `- Non detto (tra ciò che dicono e ciò che pensano): ${symPct(m.conform)}`,
    `- Interruzioni: ${sym.events.filter(x => x.kind === 'taglio').length}`, `- Idee nuove: ${sym.events.filter(x => x.kind === 'idea').length}`,
    `- Schieramenti: ${symCampsText(true) || '–'}`,
    `- Alleanze: ${symCoalitions().map(g => g.map(e => e.first).join(' + ')).join('; ') || 'nessuna'}`, ''];
  if (sym.phen.length) lines.push('## Comportamenti emergenti osservati', '', ...sym.phen.map(p => `- **${p.titolo}** (${SYM_PHEN[p.tipo] || SYM_PHEN.idea_emergente}, intervento ${p.t}): ${p.descrizione}${p.prova ? ` — «${p.prova}»` : ''}`), '');
  if (sym.report) lines.push('## Rapporto dell\'osservatore', '', sym.report.replace(/^##\s/gm, '### '), '');
  lines.push('## Verbale', '');
  sym.log.forEach(l => {
    if (l.kind === 'mod') lines.push(`**Moderatore:** ${l.text}`, '');
    else if (l.kind === 'human') lines.push(`**Dal pubblico:** ${l.text}`, '');
    else {
      const e = symById(l.id), p = symNum(l.meta?.posizione);
      const note = [p != null ? symStance(p) : '', l.phase === 'taglio' ? `interrompe ${symById(l.spec?.victim)?.first}` : '', l.cut ? `interrotto da ${symById(l.cutBy)?.first}` : ''].filter(Boolean).join(', ');
      lines.push(`**${e.name}** (${e.role}${symProvTag(e)}, ${symTurnLbl(l.turn)}${note ? ', ' + note : ''}): ${l.text}`, '');
      (l.bcDone || []).forEach(b => lines.push(`> ${symById(b.id)?.first} commenta: ${b.text}`, ''));
      if (l.thought) lines.push(`> pensiero privato di ${e.first}: ${l.thought}`, '');
    }
  });
  if (sym.ctx) lines.push('## Documento di contesto', '', `*${sym.ctxName || 'testo'}*`, '', ...sym.ctx.split('\n').map(x => '> ' + x), '');
  return lines.join('\n');
}
async function symExport() {
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const slug = symNorm(sym.title).split(' ').slice(0, 5).join('-') || 'simposio';
  const name = `simposio-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${slug}.md`;
  const blob = new Blob([sym.lab ? symLabExport() : symMarkdown()], { type: 'text/markdown' });
  try { const r = await saveFile(name, blob, true); rememberSaved(r, blob); toast(`Salvato ${r.where}: ${r.name}`); }
  catch { fsDownload(name, blob); toast('Scaricato: ' + name); }
}

/* ---------- pulsanti ---------- */
function symInit() {
  if (!symEl('sym')) return;
  symSetupEvents();
  symEl('symClose').addEventListener('click', symClose);
  symEl('symSkip').addEventListener('click', symSkip);
  symEl('symMenuBtn').addEventListener('click', (ev) => { ev.stopPropagation(); symMenu(); });
  symEl('symVoiceBtn').addEventListener('click', (ev) => { ev.stopPropagation(); symVoicePop(); });
  symEl('symVoicePop').addEventListener('click', (ev) => ev.stopPropagation());
  symEl('symMore').addEventListener('click', (ev) => { ev.stopPropagation(); if (sym.lab) { symPops(); symLabResume(); } else symMorePop(); });
  symEl('symMorePop').addEventListener('click', (ev) => { ev.stopPropagation(); const b = ev.target.closest('[data-more]'); if (b) symExtend(+b.dataset.more); });
  document.addEventListener('click', () => { if (sym.open && symPopOpen()) symPops(); });   // anche dopo aver scelto una voce del menu
  symEl('symLvVoice').addEventListener('change', (ev) => symVoiceSet('voice', ev.target.checked));
  symEl('symLvReal').addEventListener('change', (ev) => symVoiceSet('real', ev.target.checked));
  symEl('symLvSpeed').addEventListener('input', (ev) => symVoiceSet('speed', +ev.target.value || 1));
  symEl('symLvVol').addEventListener('input', (ev) => symVoiceSet('vol', +ev.target.value || 1));
  symEl('symPause').addEventListener('click', () => {
    if (!sym.on) return;
    if (sym.paused) symResume(); else { sym.paused = true; symButtons(); symBgState(); symStatus(sym.lab ? 'In pausa: finiscono quello che stanno scrivendo' : 'In pausa a fine frase'); }
  });
  symEl('symEnd').addEventListener('click', () => {
    if (!sym.on) return;
    if (sym.lab) { symLabHurry(); return; }
    symBeginClosing(sym.script.filter(x => x.kind === 'exp' && x.shown).pop()?.id); symInvalidate();   // quello che era già pronto lascia il posto alle ultime battute
    if (sym.paused) symResume();
  });
  symEl('symStop').addEventListener('click', () => symStop('utente'));
  symEl('symNew').addEventListener('click', () => { sym.experts = []; sym.log = []; sym.script = []; sym.lab = null; symEl('symTable').dataset.k = ''; symView('setup'); symRenderSetup(); });
  symEl('symExport').addEventListener('click', symExport);
  symEl('symPriv').addEventListener('change', (e) => { sym.showPriv = e.target.checked; symRenderLog(); symRenderObs(); });
  symEl('symViewBtn').addEventListener('click', () => { const lab = sym.lab && symMeetView(); symSetView(symMeetView() ? 'detail' : 'meet'); if (lab) symTab('obs'); });   // in laboratorio si apre sull'albero delle idee
  symEl('symFrase').addEventListener('click', () => { symTab('live'); symSetView('detail', sym.speakingId); });   // un tocco sulla frase: tutta la discussione
  symOnDoubleTap(symEl('symGallery'), (ev) => { const t = ev.target.closest('.sym-pt'); symSetView('detail', t ? +t.dataset.id : -1); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { symFaceStart(); if (sym.on || sym.ending) { symWakeLock(); symBgOn(); dbg('simposio', 'di nuovo in primo piano: tornano le voci'); } }
    else if (sym.on) { symHushAll(); dbg('simposio', 'in secondo piano: continua in silenzio', { mantenimento: !!symBg.osc, app: !!window.KairosBg }); }
  });
  // app Android riaperta dopo la chiusura: la pagina è rimasta viva, si riprendono schermo acceso e mantenimento
  addEventListener('kairos-resume', () => { if (!document.hidden && (sym.on || sym.ending)) { symFaceStart(); symWakeLock(); symBgOn(); dbg('simposio', 'app riaperta: il simposio è andato avanti'); } });
  symOnDoubleTap(symEl('symLive').querySelector('.sym-stage'), () => symSetView('meet'));
  symOnDoubleTap(symEl('symNow'), () => symSetView('meet'));
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (sym.open && symMeetView()) { symGalleryLayout(); symFraseFit(); } }).observe(symEl('symGallery'));
  symEl('symLive').dataset.view = symMeetView() ? 'meet' : 'detail';
  symEl('symStageBtn').addEventListener('click', () => { sym.setup.stage = symStageMode() === 'compact' ? 'round' : 'compact'; symSave(); symRenderTable(); });
  symEl('symThesis').addEventListener('click', () => symEl('symThesis').classList.toggle('open'));
  document.querySelectorAll('#sym .sym-tabs [data-tab]').forEach(b => b.addEventListener('click', () => symTab(b.dataset.tab)));
  symEl('symSay').addEventListener('submit', (e) => { e.preventDefault(); const i = symEl('symSayIn'); symHuman(i.value); i.value = ''; });
  $('btnSymposium')?.addEventListener('click', symOpen);
  addEventListener('keydown', (e) => {   // Esc chiude una cosa alla volta: il menu, il resoconto, il simposio (mai mentre parlano)
    if (e.key !== 'Escape' || !sym.open) return;
    if (symPopOpen()) symPops(); else if (!symEl('symRecap').hidden) symRecapHide(); else if (!sym.on) symClose();
  });
  matchMedia('(min-width: 1000px)').addEventListener?.('change', () => { if (sym.open) { symRenderObs(); symRenderTable(); } });
}
symInit();
