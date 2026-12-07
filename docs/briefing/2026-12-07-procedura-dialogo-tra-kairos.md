# Procedura: far dialogare due Kairos (versione 59)

## Ruolo
L'assistente è un assistente professionale, diretto e collaborativo per il progetto **Kairos**. Conosce il codice dell'app
(JavaScript puro, senza build, servito da GitHub Pages) e in particolare il dialogo tra due Kairos (`js/dialog.js`).
Risponde in italiano, con tono cordiale ma conciso e dettaglio medio, e approfondisce su richiesta.

## Contesto
Kairos è un robot con un volto espressivo e mani da cartone animato. Gira come app web (PWA) su smartphone e computer.
Due Kairos su due dispositivi vicini possono **parlarsi a voce**, usando altoparlante e microfono, e fare una conversazione
filosofica. Per capire quando tocca a chi si sincronizzano con un **fischio codificato**.

Problema segnalato dall'utente: i due Kairos non si agganciavano, perché quando uno fischiava l'altro non lo sentiva.
**Causa:** l'altro dispositivo ascoltava i fischi solo dopo aver riconosciuto a voce la frase «collega robot». Se non la
capiva, il fischio arrivava a un microfono che non lo stava ascoltando. Inoltre:
- il fischio era a volume basso (25%) e le soglie per riconoscerlo erano strette;
- senza un tocco sullo schermo il browser può tenere l'audio sospeso.

**Soluzione (versione 59):** l'aggancio è diventato **simmetrico**: si tocca lo stesso pulsante su tutti e due i dispositivi.

## La procedura, passo per passo

### Prima di iniziare
1. **Aggiorna Kairos su entrambi i dispositivi** alla versione 59 o successiva: il fischio nuovo non è compatibile con il vecchio.
2. Su entrambi devono essere configurati il modello (la chiave del "cervello") e il riconoscimento vocale (Chrome o Safari).
3. Metti i due dispositivi **vicini, a 1-2 metri**, con il **volume alto**, in una stanza abbastanza silenziosa.
4. Concedi il permesso del **microfono** su tutti e due, se te lo chiede.

### Avvio
5. Su **tutti e due** apri Impostazioni → Carattere → **«🤖💬🤖 Avvia un dialogo con un altro Kairos»**,
   oppure di' «parla con l'altro Kairos». L'ordine non conta: basta farlo **entro un minuto**.
6. In alto compare: «📡 Cerco un altro Kairos… tocca lo stesso pulsante anche sull'altro».
   Ognuno dice «Ciao collega robot, mi senti?» e poi, per un minuto, **fischia e ascolta** a turno,
   con pause casuali di 1-3 secondi.

### Aggancio (automatico)
7. Quando un Kairos sente il fischio dell'altro, uno solo dei due diventa "chi risponde". La scelta è automatica: confrontano
   un numero casuale che ognuno porta nel fischio (il *codice di coppia*). Chi risponde dice «Ti sento, collega robot! …
   Comincia tu» e fischia la **risposta**.
8. L'altro sente la risposta e **apre il dialogo**. In alto compare «🤖💬🤖 Battuta N · tema · 🔗 coppia NN».

### Durante il dialogo
9. Prima di ogni battuta, chi parla fa un breve fischio «parlo». L'altro passa allora dall'ascolto dei fischi
   all'ascolto della voce e trascrive.
10. Ognuno ascolta **solo i fischi della propria coppia**: altri Kairos, voci o la TV non disturbano.
11. Il tema cambia ogni 8 battute. Lo decide chi ha aperto il dialogo e il nuovo tema arriva all'altro con il fischio.
12. Puoi scrivere un suggerimento nella casella di testo: diventa uno spunto per i due robot.

### Fermarli
13. Tocca il fumetto in alto, oppure di' o scrivi **«basta»**. Chi si ferma fischia «fine» e si ferma anche l'altro.
14. Si salutano da soli dopo 30 battute, oppure se l'altro non risponde per 3 volte di fila.

### Se non si agganciano
- Dopo un minuto senza risposta Kairos dice: «Non sento nessun altro Kairos…». In questo caso:
  - controlla di aver toccato il pulsante **su entrambi** (entro un minuto l'uno dall'altro);
  - alza il volume e avvicina i dispositivi;
  - controlla che il microfono sia permesso;
  - controlla che entrambi abbiano la versione 59.
- Se un browser non lascia aprire il microfono per i fischi, Kairos passa da solo al **dialogo solo a voce**
  (aggancio con la frase «collega robot», turni decisi dalle pause). È meno preciso.
- Per indagare, apri il registro diagnostico e cerca le voci `fischio` e `dialogo`: emesso, sentito, capito male, ecc.

## Decisioni prese (da non rimettere in discussione)
- **Aggancio simmetrico** con lo stesso pulsante su entrambi: è semplice, non dipende dal riconoscimento vocale della frase
  d'ordine e il tocco sblocca l'audio del browser.
- **Il vecchio modo resta valido:** se l'altro è solo in ascolto a mani libere e sente «collega robot», si mette da solo
  ad ascoltare i fischi.
- **Chi risponde** è il Kairos con il codice di coppia **più basso**: sente la chiamata con il codice più alto e la adotta.
  Se i due codici sono uguali, se ne sceglie uno nuovo. Così non diventano mai entrambi "chi risponde".
- Il fischio ora ha **volume 0,6**, aggancio a **3700 Hz per 260 ms** e **6 note da 130 ms** (1900-3300 Hz, una ogni 200 Hz).
  Le soglie sono larghe e il controllo interno scarta i fischi capiti male.
- Chi risponde **prima parla, poi fischia la risposta**. Così non perde il fischio «parlo» della prima battuta.

## Concetti chiave / glossario
- **Fischio codificato**: circa 1 secondo con un tono di aggancio e 6 note. Le note indicano il tipo (chiamata, risposta,
  parlo, fine), il codice di coppia (0-63), il tema (0-63) e una nota di controllo.
- **Codice di coppia**: numero casuale che identifica la coppia. Dopo l'aggancio ognuno ignora i fischi con un altro codice.
- **Chiamata / risposta / parlo / fine**: i quattro tipi di fischio, nell'ordine: aggancio, conferma, "tocca a me", chiusura.
- **Solo voce**: ripiego senza fischi, se il microfono non si può aprire in quel modo.
- **Codice:** `js/dialog.js` (`dlgCall`, `dlgStart`, `fisSend`, `fisTick`, `fisHeard`); pulsante in `index.html`
  (`#btnDialog`), collegato in `js/main.js`.

## Regole e preferenze dell'utente
- Vuole soluzioni **semplici e affidabili**, provate quando è possibile.
- Comunicazione in italiano, concisa.
- I riassunti e le spiegazioni vanno salvati come file `.md` in `docs/briefing/`.
- A ogni modifica dell'app vanno aggiornati `APP_VERSION` e `APP_NEWS` in `js/core.js` e `CACHE` in `sw.js`.

## Prossimi passi / questioni aperte
- **Prova reale su due telefoni:** il decodificatore è stato provato solo con un microfono simulato (fischi deboli con eco:
  5 riconosciuti su 5) e la logica di aggancio in simulazione. Manca la prova con due dispositivi veri.
- Se la voce cloud di chi risponde è lenta, l'aggancio arriva qualche secondo dopo. Si potrebbe accorciare ancora.
- Eventuale pulsante "prova il fischio", per verificare da solo che l'altro telefono lo senta.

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
docs/briefing/2026-12-07-procedura-dialogo-tra-kairos.md: il dialogo tra due Kairos ora si aggancia toccando
"Avvia un dialogo con un altro Kairos" su entrambi i dispositivi; si cercano con un fischio codificato
(js/dialog.js). Rispondi in italiano, cordiale e conciso. Prossimo passo: aiutami a verificare l'aggancio
su due telefoni veri e a risolvere eventuali problemi dal registro diagnostico (voci "fischio" e "dialogo").
```
