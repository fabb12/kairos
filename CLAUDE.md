# Istruzioni per Claude

## Riassunti e resoconti → file esportabile

Quando l'utente chiede un **riassunto**, un **resoconto della conversazione** o la **spiegazione di un concetto**:

1. Scrivi il riassunto **e** salvalo come file esportabile, non solo come testo in chat.
   - Formato predefinito: **Markdown (`.md`)**.
   - Se l'utente chiede un altro formato (PDF, DOCX, TXT, HTML, ecc.), genera quel formato
     (eventualmente partendo dall'MD e convertendolo).
2. Salva il file in `docs/briefing/` con un nome descrittivo e datato,
   es. `docs/briefing/2026-12-06-ruolo-sviluppatore-kairos.md`, e invialo all'utente.
3. **Scopo del file:** servire da *linee guida da caricare in una nuova sessione*, così che
   il nuovo assistente parta già istruito sul contesto e sul ruolo richiesto. Quindi il file
   deve essere autosufficiente (comprensibile senza la conversazione originale) e strutturato così:
   - **Ruolo**: chi deve essere l'assistente (competenze, tono, lingua, livello di dettaglio).
   - **Contesto**: progetto, obiettivi, vincoli, stato attuale del lavoro.
   - **Decisioni prese**: scelte già fatte e motivazioni (da non rimettere in discussione).
   - **Concetti chiave / glossario**: termini e spiegazioni emersi.
   - **Regole e preferenze dell'utente**: cosa fare e cosa evitare.
   - **Prossimi passi / questioni aperte**.
   - **Prompt di avvio**: un breve blocco pronto da incollare all'inizio della nuova sessione.
4. Scrivi in italiano, salvo diversa richiesta.
