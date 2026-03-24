const http = require('http'); // modulo per creare il server HTTP
const db = require('./db'); // modulo per la gestione del database

const PORT = 1337;
/*
 * NOTE sulle modifiche effettuate
 *
 * 1) Aggiunta funzione `validaPayloadImmagine(obj)`
 *    - Dove: definita all'interno del request handler, prima del matching delle
 *      route.
 *    - Perché: il backend ora esegue controlli server-side per garantire che
 *      i dati salvati siano corretti anche se il client dovesse inviare dati
 *      non validi (principio "never trust the client").
 *    - Cosa controlla: presenza e formato di `image_url` (URL valida http/https),
 *      `rating` intero tra 1 e 5, `description` non più lunga di 200 caratteri.
 *
 * 2) POST /images
 *    - Dove: blocco che gestisce `POST /images`.
 *    - Cosa è stato cambiato (solo a livello di validazione): prima il server
 *      si limitava a parsare il body e chiamare `db.salvaImmagine`. Ora si
 *      chiama `validaPayloadImmagine` e, se il payload non è valido, si risponde
 *      con `400` e un JSON `{ errors: [...] }`. Se è valido, il flusso è lo
 *      stesso di prima (salvataggio e 201/400 a seconda del risultato).
 *
 * 3) PUT /images/:id
 *    - Dove: blocco che gestisce `PUT /images/:id`.
 *    - Cosa è stato cambiato: applicata la stessa validazione del POST prima di
 *      chiamare `db.modificaImmagine`. In caso di errori di validazione viene
 *      restituito `400` con dettagli.
 *
 * 4) POST /images/order
 *      - Cosa è stato cambiato ora: aggiunta una validazione basilare che verifica
 *      che `order` sia un array di id interi positivi; in caso negativo ritorna
 *      `400` con dettagli.
 *
 * 5) Comportamento e compatibilità
 *    - Gli handler mantengono lo stesso comportamento principale (stessi
 *      codici di stato per successi/fallimenti DB) tranne che ora ritorniamo
 *      anche dettagli di errori (`{ errors: [...] }`) quando la validazione
 *      fallisce.
 *    - Non è stata modificata la logica di accesso al DB né la forma delle
 *      risposte di successo; sono stati solamente aggiunti controlli e messaggi
 *      di errore più espliciti per input non validi.
 */


const server = http.createServer(async (req, res) => {
    // tutte le risposte sono in JSON
    res.setHeader('Content-Type', 'application/json');
    // --- CORS (Cross-Origin Resource Sharing) --- Ho dovuto aggiungere questo altrimenti non riuscivo a fare le richieste dal frontend
    // I browser applicano la policy "same-origin" che blocca le richieste
    // fetch provenienti da un'origine diversa (es. frontend servito su
    // Per permettere al frontend di comunicare con questo server aggiungiamo gli header CORS.
    // Permettiamo tutte le origini (più permissivo, utile per sviluppo).
    res.setHeader('Access-Control-Allow-Origin', '*'); // permette tutte le origini
    // Indica i metodi HTTP consentiti nelle richieste cross-origin.
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    // Indica gli header che il client può inviare (es. Content-Type: application/json).
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // --- Preflight (OPTIONS) ---
    // Per richieste non "semplici" (es. quando si invia Content-Type: application/json
    // o si usano metodi diversi da GET/POST), il browser invia una richiesta OPTIONS
    // preliminare (preflight) per verificare i permessi. Rispondiamo con 204 e
    // gli header CORS sopra impostati in modo che il browser possa procedere.
    if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
    }

    /**
     * Estrae il body della richiesta HTTP e lo parsa come JSON.
     * Raccoglie i dati in chunks mentre vengono ricevuti, poi li unisce
     * e converte in oggetto JavaScript.
     * 
     * @returns {Promise<Object>} Promise che risolvere con l'oggetto parsato dal JSON
     * @throws {SyntaxError} Se il JSON non è valido
     */
    const getBody = () => {
        return new Promise((resolve, reject) => {
            let chunks = [];
            req.on('data', chunk => chunks.push(chunk));
            req.on('end', () => {
                let body = chunks.join();
                resolve(JSON.parse(body));
            });
        })
    }
    /**
     * Valida il payload di un'immagine secondo regole di business definite.
     * Esegue controlli server-side per garantire integrità dei dati salvati
     * nel database, indipendentemente dalle validazioni client.
     * 
     * Regole di validazione:
     *  - `image_url` (obbligatorio): deve essere una URL valida con protocollo http/https
     *  - `rating` (obbligatorio): deve essere un intero compreso tra 1 e 5 (inclusi)
     *  - `description` (opzionale): se presente, non può superare 200 caratteri
     * 
     * @param {Object} obj - Oggetto da validare, deve avere almeno image_url e rating
     * @returns {Object} Oggetto con struttura { ok: boolean, errors: string[] }
     *   - ok: true se la validazione passa, false altrimenti
     *   - errors: array di messaggi di errore descrittivi per ogni verificA fallita
     * 
     * @example
     * // Validazione con successo
     * const result = validaPayloadImmagine({
     *   image_url: 'https://example.com/cat.jpg',
     *   rating: 4,
     *   description: 'Un bellissimo gatto'
     * });
     * // result = { ok: true, errors: [] }
     * 
     * @example
     * // Validazione con errori
     * const result = validaPayloadImmagine({
     *   image_url: 'not-a-url',
     *   rating: 10,
     *   description: 'Descrizione molto lunga...' // oltre 200 caratteri
     * });
     * // result = { ok: false, errors: ['image_url non è una URL valida', 'rating deve essere compreso tra 1 e 5', ...] }
     */
    function validaPayloadImmagine(obj) {
        const errors = [];
        if (!obj || typeof obj !== 'object') {
            errors.push('Payload non valido');
            return { ok: false, errors };
        }

        // URL presente e formattato correttamente
        if (!obj.image_url) {
            errors.push('image_url mancante');
        } else {
            try {
                const u = new URL(obj.image_url);
                if (u.protocol !== 'http:' && u.protocol !== 'https:') {
                    errors.push('image_url deve usare http o https');
                }
            } catch (e) {
                errors.push('image_url non è una URL valida');
            }
        }

        // rating obbligatorio e tra 1 e 5
        const r = Number(obj.rating);
        if (!Number.isFinite(r) || !Number.isInteger(r)) {
            errors.push('rating deve essere un intero');
        } else if (r < 1 || r > 5) {
            errors.push('rating deve essere compreso tra 1 e 5');
        }

        // description max 200
        if (obj.description && String(obj.description).length > 200) {
            errors.push('description non può superare 200 caratteri');
        }

        return { ok: errors.length === 0, errors };
    }

    // controlla se metodo HTTP e URL della richiesta coincidono con quelli specificati
    // inoltre estrae eventuali parametri dall'URL e li mette nella variabile params
    let params;
    const reqMatch = (method, path) => {
        params = {};

        if (req.method !== method) return false;

        const urlSplit = req.url.split('/');
        const pathSplit = path.split('/');
        if (urlSplit.length !== pathSplit.length) return false;

        let result = true;
        for (let i = 0; i < urlSplit.length; i++) {
            if (pathSplit[i].startsWith(':')) {
                const paramName = pathSplit[i].substr(1);
                params[paramName] = urlSplit[i];
            }
            else if (pathSplit[i] !== urlSplit[i]) {
                result = false;
                break;
            }
        }
        return result;
    }

    if (reqMatch('GET', '/images')) {
        const immagini = await db.getImmagini();
        res.end(JSON.stringify(immagini));
    }
    else if (reqMatch('POST', '/images')) {
        /*
         * Modifica: validazione server-side per POST /images
         * Spiegazione: prima il server si limitava a salvare il body ricevuto.
         * Ora verifichiamo i campi richiesti tramite `validaPayloadImmagine` e
         * ritorniamo un 400 con lista di errori se il payload non è valido.
         * Inoltre, verifichiamo se l'URL è già presente nel database per evitare
         * duplicati. Se l'URL esiste, rispondiamo con 409 (Conflict).
         */
        try {
            const immagine = await getBody();
            const validation = validaPayloadImmagine(immagine);
            if (!validation.ok) {
                res.statusCode = 400;
                res.end(JSON.stringify({ errors: validation.errors }));
            } else {
                // Verifica se l'URL è già presente nel database
                const urlEsiste = await db.urlEsisteGia(immagine.image_url);
                if (urlEsiste) {
                    res.statusCode = 409; // Conflict
                    res.end(JSON.stringify({ errors: ['Questa immagine è già presente nella collezione'] }));
                } else {
                    const ok = await db.salvaImmagine(immagine);
                    res.statusCode = ok ? 201 : 400;
                    res.end();
                }
            }
        } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ errors: ['JSON non valido'] }));
        }
    }
    else if (reqMatch('GET', '/images/:id')) {
        const id = parseInt(params.id);
        const trovata = await db.trovaImmagine(id);
        if (trovata) res.end(JSON.stringify(trovata));
        else {
            res.statusCode = 404;
            res.end();
        }
    }
    else if (reqMatch('PUT', '/images/:id')) {
        /*
         * Modifica: validazione server-side per PUT /images/:id
         * quando si aggiornano i dati di un'immagine applichiamo
         * gli stessi controlli del POST per garantire che non vengano scritti
         * valori non validi direttamente nel DB.
         */
        try {
            const id = parseInt(params.id);
            const immagine = await getBody();
            const validation = validaPayloadImmagine(immagine);
            if (!validation.ok) {
                res.statusCode = 400;
                res.end(JSON.stringify({ errors: validation.errors }));
            } else {
                const ok = await db.modificaImmagine(id, immagine);
                res.statusCode = ok ? 204 : 404;
                res.end();
            }
        } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ errors: ['JSON non valido'] }));
        }
    }
    else if (reqMatch('POST', '/images/order')) {
        // salva ordine personalizzato (body: { order: [id,...] } oppure body: [id,...])
        try {
            const payload = await getBody();
            const order = Array.isArray(payload) ? payload : payload.order;
            // validazione basilare: deve essere un array di id interi positivi
            if (!Array.isArray(order) || order.some(x => !Number.isInteger(Number(x)) || Number(x) <= 0)) {
                res.statusCode = 400;
                res.end(JSON.stringify({ errors: ['order deve essere un array di id interi positivi'] }));
            } else {
                const ok = await db.salvaOrdine(order);
                res.statusCode = ok ? 204 : 400;
                res.end();
            }
        } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ errors: ['JSON non valido'] }));
        }
    }
    else if (reqMatch('DELETE', '/images/:id')) {
        const id = parseInt(params.id);
        const ok = await db.eliminaImmagine(id);
        res.statusCode = ok ? 204 : 404;
        res.end();
    }
    else {
        res.statusCode = 404;
        res.end();
    }
});

db.inizializza(() => {
    server.listen(PORT, () => {
        console.log('Server in ascolto su http://localhost:' + PORT);
    });
});
