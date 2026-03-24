// @ts-nocheck : Impone al TypeScript di non segnalare errori di tipo in questo file, utile per codice JS puro o con tipi dinamici

//===============================================
//-- CONFIGURAZIONE E SETUP INIZIALE
//-- Elementi DOM, stati globali, costanti
//===============================================

// SPA per gestione immagini: caricamento, salvataggio, ordinamento e modifica
// Struttura principale:
// - `immaginePrincipale`: anteprima corrente
// - `tutteImmagini`: stato locale delle immagini salvate
// - Funzioni: caricamento dal backend, rendering, salvataggio, modifica, eliminazione
// I nomi sono stati tradotti in italiano per chiarezza, la logica non è stata cambiata.

const bottoneNuova = document.getElementById("nuova-img");
const bottoneSalva = document.getElementById("salva-img");
const immaginePrincipale = document.getElementById("immagine");
const contenitoreImmaginiSalvate = document.getElementById("immagini-salvate");
const inputDescrizione = document.getElementById('descrizione');
const inputValutazione = document.getElementById('rating');

// Modal di conferma salvataggio
// Mostra una preview dell'immagine e permette di confermare/modificare
// descrizione e valutazione prima di inviare i dati al backend.
const modalSalvataggio = document.getElementById('save-modal');
const modalImmagine = document.getElementById('modal-img');
const modalDescrizione = document.getElementById('modal-desc');
const modalValutazione = document.getElementById('modal-rating');
const modalConferma = document.getElementById('modal-confirm');
const modalAnnulla = document.getElementById('modal-cancel');

// Sezione ordinamento
// I pulsanti cambiano l'ordine di visualizzazione localmente (desc/asc/custom).
// In modalità "custom" l'utente può riordinare le card via drag&drop.
const btnOrdinaDecrescente = document.getElementById('sort-desc');
const btnOrdinaCrescente = document.getElementById('sort-asc');
const btnOrdinePersonalizzato = document.getElementById('custom-sort-btn');
const btnSalvaOrdine = document.getElementById('save-order-btn');
const btnAnnullaOrdine = document.getElementById('cancel-order-btn');
const inputRicerca = document.getElementById('search');
const contaRisultati = document.getElementById('result-count');

const URL_BACKEND = 'http://localhost:1337'; // indirizzo del server backend

// Stati globali
let ordinamentoCorrente = 'desc';
let idDragSorgente = null; // Stato drag & drop: `idDragSorgente` contiene l'id dell'elemento che l'utente sta trascinando
let modalitaPersonalizzata = false; // modalità ordine personalizzato
let ordinamentoPreModalita = 'desc'; // salva l'ordinamento prima di entrare in modalità personalizza
let tutteImmagini = []; // Stato e helper per la ricerca e il rendering lato client: `tutteImmagini` mantiene la copia completa restituita dal backend

//===============================================
//-- FUNZIONI UTILITY E HELPER
//-- Funzioni di supporto per sicurezza e performance
//===============================================

/**
 * Sanifica una stringa per prevenire l'iniezione di markup HTML.
 * Sostituisce &, <, >, ", ' con le relative entità HTML.
 * @param {string} s - Stringa da sanificare
 * @returns {string} Stringa con caratteri speciali mascherati come entità HTML
 */
function sfuggiHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/**
 * Implementa il debounce di una funzione, ritardando l'esecuzione.
 * Cancella i timeout precedenti se richiamata prima della scadenza.
 * @param {Function} fn - Funzione da controllare in debounce
 * @param {number} wait - Ritardo in millisecondi prima dell'esecuzione
 * @returns {Function} Funzione wrapper che implementa il debounce
 */
function antiRimbalzo(fn, wait) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}

/**
 * Genera una stringa HTML rappresentante stelle per la valutazione.
 * @param {number|string} r - Valutazione da 1 a 5
 * @returns {string} HTML con stelle piene (★) e vuote (☆)
 */
function renderStars(r) {
    const rating = parseInt(r) || 0;
    let s = '';
    for (let k=0;k<5;k++) s += (k<rating ? '★' : '☆');
    return '<span style="color:var(--accent)">' + s + '</span>';
}

//===============================================
//-- CARICAMENTO IMMAGINI ESTERNE
//-- Funzioni per recuperare immagini da servizi esterni
//===============================================

/**
 * Carica una nuova immagine casuale dal servizio Cataas e la imposta come preview.
 * @returns {Promise<void>} Promise che si risolve quando l'immagine è caricata
 */
const nuovaImmagineCasuale = async () => {
    try {
        const res = await fetch("https://cataas.com/cat?json=true");
        if (!res.ok) throw new Error('Errore nel caricamento immagine');
        const body = await res.json();
        if (!body || !body.url) throw new Error('Risposta non valida');
        // assicuriamoci di avere un URL assoluto
        immaginePrincipale.src = body.url.startsWith('http') ? body.url : ('https://cataas.com' + body.url);
    } catch (e) {
        console.error('Errore durante caricamento immagine:', e); 
        alert('Impossibile caricare una nuova immagine. Verifica la connessione.');
    }
}

//===============================================
//-- CARICAMENTO E FILTRAGGIO DATI
//-- Funzioni per recuperare e processare immagini dal backend
//===============================================

/**
 * Carica la lista di immagini salvate dal backend.
 * Se il DB contiene sort_order, imposta l'ordinamento a 'custom'.
 * @returns {Promise<void>} Promise che si risolve quando la lista è caricata e renderizzata
 */
const caricaImmaginiSalvate = async () => { 
    try {
        const res = await fetch(URL_BACKEND + '/images');
        if (!res.ok) throw new Error('Errore nel caricamento');
        let immagini = await res.json();
        // se il DB contiene sort_order, usiamo l'ordine personalizzato restituito dal server
        const hasSortOrder = immagini.some(i => i.sort_order !== undefined && i.sort_order !== null);
        if (hasSortOrder) ordinamentoCorrente = 'custom';
        // salva copia completa e applica filtro/ordinamento lato client
        tutteImmagini = immagini.slice();
        applicaFiltroERendi();
    } catch (e) {
        console.error(e);
        contenitoreImmaginiSalvate.innerHTML = '<p>Impossibile caricare le immagini salvate.</p>';
    }
}

/**
 * Ordina un array di immagini in base alla modalità corrente (desc, asc, o custom).
 * Non muta l'array passato, lavora su una copia.
 * @param {Array} immagini - Array di immagini da ordinare
 * @returns {Array} Array ordinato secondo ordinamentoCorrente
 */
function applicaOrdinamento(immagini) {
    if (!immagini || immagini.length === 0) return immagini;
    const copy = immagini.slice();
    if (ordinamentoCorrente === 'desc') return copy.sort((a,b) => (b.rating || 0) - (a.rating || 0));
    if (ordinamentoCorrente === 'asc') return copy.sort((a,b) => (a.rating || 0) - (b.rating || 0));
    return copy;
}

/**
 * Filtra le immagini in base al termine di ricerca e applica l'ordinamento corrente.
 * Aggiorna il rendering della lista e il contatore dei risultati.
 * @returns {void} Modifica il DOM aggiornando la lista renderizzata
 */
function applicaFiltroERendi() {
    const q = (inputRicerca?.value || '').trim().toLowerCase();
    let filtered = tutteImmagini.filter(i => !q || (i.description || '').toLowerCase().includes(q));
    filtered = applicaOrdinamento(filtered);
    renderImmagini(filtered);
    if (contaRisultati) contaRisultati.textContent = filtered.length + ' risultati';
}



//===============================================
//-- RENDERING DELL'INTERFACCIA
//-- Funzioni per costruire e aggiornare il DOM
//===============================================

/**
 * Renderizza le immagini nel contenitore creando le card DOM.
 * Gestisce creazione elementi, evidenziazione ricerca, eventi di edit/delete, e drag&drop.
 * @param {Array} immagini - Array di immagini da renderizzare
 * @returns {void} Popola il DOM con le card immagini
 */
function renderImmagini(immagini) { 
    contenitoreImmaginiSalvate.innerHTML = '';
    if (!immagini || immagini.length === 0) {
        if (!tutteImmagini || tutteImmagini.length === 0) {
            contenitoreImmaginiSalvate.innerHTML = '<p>Nessuna immagine salvata.</p>';
        } else {
            contenitoreImmaginiSalvate.innerHTML = '<p>Nessuna immagine trovata.</p>';
        }
        return;
    }

    immagini.forEach(i => {
        const card = document.createElement('div');
        card.className = 'card';
        card.dataset.id = i.id;

        // maniglia per il trascinamento: presa visibile, trascinabile (la maniglia è l'elemento trascinabile)
        const handle = document.createElement('div');
        handle.className = 'drag-handle';
        handle.setAttribute('title', 'Trascina per riordinare');
        handle.setAttribute('aria-label', 'Trascina per riordinare');
        handle.textContent = '≡';
        // la maniglia è trascinabile solo in modalità personalizzata
        handle.draggable = !!modalitaPersonalizzata;
        if (modalitaPersonalizzata) {
            handle.addEventListener('dragstart', (e) => {
                idDragSorgente = i.id;
                card.classList.add('dragging');
                try { e.dataTransfer.effectAllowed = 'move'; } catch(e){}
                try { e.dataTransfer.setData('text/plain', String(i.id)); } catch(e){}
            });
            handle.addEventListener('dragend', () => {
                idDragSorgente = null;
                card.classList.remove('dragging');
                contenitoreImmaginiSalvate.querySelectorAll('.card.drag-over').forEach(c => c.classList.remove('drag-over'));
            });
        }

        // la card funge da destinazione per il drop
        card.addEventListener('dragover', (e) => { e.preventDefault(); });
        card.addEventListener('dragenter', () => { if (idDragSorgente && String(idDragSorgente) !== String(i.id)) card.classList.add('drag-over'); });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
        card.addEventListener('drop', (e) => {
            e.preventDefault();
            card.classList.remove('drag-over');
            if (!idDragSorgente || String(idDragSorgente) === String(i.id)) return;
            // imposta ordinamento manuale e aggiorna l'ordine globale
            ordinamentoCorrente = 'custom';
            const src = Number(idDragSorgente);
            const tgt = Number(i.id);
            const srcIdx = tutteImmagini.findIndex(x => x.id === src);
            const tgtIdx = tutteImmagini.findIndex(x => x.id === tgt);
            if (srcIdx !== -1 && tgtIdx !== -1 && srcIdx !== tgtIdx) {
                const [item] = tutteImmagini.splice(srcIdx, 1);
                const insertIdx = tutteImmagini.findIndex(x => x.id === tgt);
                tutteImmagini.splice(insertIdx, 0, item);
                applicaFiltroERendi();
            }
        });

        // animazione wiggle in modalità personalizzata
        if (modalitaPersonalizzata) card.classList.add('wiggle');

        const image = document.createElement('img');
        image.src = i.image_url;
        image.alt = i.description || '';
        image.draggable = false;

        // aggiungi prima la maniglia poi l'immagine (la maniglia è visibile in alto a destra)
        card.appendChild(handle);

        const desc = document.createElement('div');
        desc.className = 'desc';
        const q = (inputRicerca?.value || '').trim().toLowerCase();
        if (q && i.description) {
            const lower = (i.description || '').toLowerCase();
            const idx = lower.indexOf(q);
            if (idx !== -1) {
                const before = sfuggiHtml(i.description.slice(0, idx));
                const match = sfuggiHtml(i.description.slice(idx, idx + q.length));
                const after = sfuggiHtml(i.description.slice(idx + q.length));
                desc.innerHTML = before + '<mark>' + match + '</mark>' + after;
            } else {
                desc.textContent = i.description || '';
            }
        } else {
            desc.textContent = i.description || '';
        }

        const rating = document.createElement('div');
        rating.className = 'rating';
        rating.innerHTML = renderStars(i.rating) + ' <span class="small">(' + (i.rating ?? 'N/A') + ')</span>';

        const btnGroup = document.createElement('div');
        btnGroup.className = 'btn-row';

        const btnDelete = document.createElement('button');
        btnDelete.textContent = 'Elimina';
        btnDelete.className = 'btn delete';
        btnDelete.addEventListener('click', () => eliminaImmagine(i.id));

        const btnEdit = document.createElement('button');
        btnEdit.textContent = 'Modifica';
        btnEdit.className = 'btn edit';
        btnEdit.addEventListener('click', () => apriEditor(i, card));

        btnGroup.appendChild(btnEdit);
        btnGroup.appendChild(btnDelete);

        card.appendChild(image);
        card.appendChild(desc);
        card.appendChild(rating);
        card.appendChild(btnGroup);

        contenitoreImmaginiSalvate.appendChild(card);
    });
}

//===============================================
//-- OPERAZIONI DI SALVATAGGIO
//-- Funzioni per salvare nuove immagini e mostrare il modal
//===============================================

/**
 * Mostra il modal di conferma salvataggio con l'immagine corrente.
 * Non effettua la POST: delega a doSave() quando confermato.
 * @returns {void} Modifica il DOM mostrando il modal
 */
const salvaImmagine = () => {
    modalImmagine.src = immaginePrincipale.src;
    modalDescrizione.value = inputDescrizione.value.trim();
    modalValutazione.value = inputValutazione.value;
    modalSalvataggio.style.display = 'flex';
}

/**
 * Invia l'immagine e i dati al backend tramite POST.
 * Aggiorna la lista locale, resetta i campi, e chiude il modal.
 * Gestisce l'errore di URL duplicato mostrando un avviso intuitivo.
 * @returns {Promise<void>} Promise che si risolve quando l'operazione è completata
 */
async function doSave() {
    const payload = {
        image_url: modalImmagine.src,
        description: modalDescrizione.value.trim(),
        rating: parseInt(modalValutazione.value)
    };

    try {
        const res = await fetch(URL_BACKEND + '/images', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        if (res.status === 201) {
            inputDescrizione.value = '';
            inputValutazione.value = '1';
            await caricaImmaginiSalvate();
            alert('Immagine salvata con successo!');
        } else if (res.status === 409) {
            // URL duplicato
            alert('Errore! Questa immagine è già presente nella tua collezione!\n\nNon puoi salvare la stessa immagine due volte.');
        } else {
            alert('Salvataggio fallito');
        }
    } catch (e) {
        console.error(e);
        alert('Errore di rete durante il salvataggio');
    } finally {
        modalSalvataggio.style.display = 'none';
    }
}

//===============================================
//-- OPERAZIONI DI MODIFICA E ELIMINAZIONE
//-- Funzioni per editare e rimuovere immagini
//===============================================

/**
 * Elimina un'immagine dopo richiesta di conferma all'utente.
 * Invia DELETE al backend e ricarica la lista se riuscito.
 * @param {number|string} id - Identificativo dell'immagine da eliminare
 * @returns {Promise<void>} Promise che si risolve dopo la cancellazione
 */
const eliminaImmagine = async (id) => {
    if (!confirm('Confermi eliminazione?')) return;
    try {
        const res = await fetch(URL_BACKEND + '/images/' + id, { method: 'DELETE' });
        if (res.status === 204) {
            await caricaImmaginiSalvate();
        } else {
            alert('Eliminazione fallita');
        }
    } catch (e) {
        console.error(e);
        alert('Errore di rete durante eliminazione');
    }
}

/**
 * Apre un editor inline nella card per modificare descrizione e valutazione dell'immagine.
 * Invia PUT al backend al salvataggio; ricarica da server se annullato.
 * @param {Object} imgObj - Oggetto immagine con id, image_url, description, rating
 * @param {HTMLElement} container - Elemento DOM da riempire con l'editor
 * @returns {void} Modifica il DOM e gestisce le richieste di rete
 */
function apriEditor(imgObj, container) {
    container.innerHTML = '';

    const image = document.createElement('img');
    image.src = imgObj.image_url;
    image.classList.add('editor-image');

    const descInputEdit = document.createElement('textarea');
    descInputEdit.setAttribute('maxlength','200');
    descInputEdit.value = imgObj.description || '';
    descInputEdit.classList.add('editor-desc');

    const ratingSelect = document.createElement('select');
    for (let r = 1; r <= 5; r++) {
        const o = document.createElement('option');
        o.value = r;
        o.textContent = r;
        if (imgObj.rating == r) o.selected = true;
        ratingSelect.appendChild(o);
    }
    ratingSelect.classList.add('editor-rating-select');

    const btnSave = document.createElement('button');
    btnSave.textContent = 'Salva';
    btnSave.classList.add('editor-btn-save');
    btnSave.addEventListener('click', async () => {
        const payload = { image_url: imgObj.image_url, description: descInputEdit.value.trim(), rating: parseInt(ratingSelect.value) };
        try {
            const res = await fetch(URL_BACKEND + '/images/' + imgObj.id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (res.status === 204) await caricaImmaginiSalvate();
            else alert('Modifica fallita');
        } catch (e) {
            console.error(e);
            alert('Errore di rete durante modifica');
        }
    });

    const btnCancel = document.createElement('button');
    btnCancel.textContent = 'Annulla';
    btnCancel.classList.add('editor-btn-cancel');
    btnCancel.addEventListener('click', () => caricaImmaginiSalvate());

    container.appendChild(image);
    container.appendChild(descInputEdit);
    container.appendChild(ratingSelect);

    const btnRow = document.createElement('div');
    btnRow.classList.add('editor-btn-row');
    btnRow.appendChild(btnSave);
    btnRow.appendChild(btnCancel);

    container.appendChild(btnRow);
}

//===============================================
//-- MODALITÀ ORDINAMENTO PERSONALIZZATO
//-- Funzioni per attivare/disattivare ordine manuale via drag&drop
//===============================================

/**
 * Attiva la modalità di ordinamento personalizzato.
 * Abilita il drag&drop e mostra i pulsanti di salva/annulla.
 * @returns {void} Modifica lo stato e l'interfaccia
 */
const entraModalitaPersonalizzata = () => {
    if (modalitaPersonalizzata) return;
    modalitaPersonalizzata = true;
    ordinamentoPreModalita = ordinamentoCorrente;
    ordinamentoCorrente = 'custom';
    document.getElementById('immagini-salvate').parentElement.classList.add('custom-mode');
    btnOrdinePersonalizzato.style.display = 'none';
    btnSalvaOrdine.style.display = 'inline';
    btnAnnullaOrdine.style.display = 'inline';
    applicaFiltroERendi();
}

/**
 * Disattiva la modalità di ordinamento personalizzato.
 * Nasconde il drag&drop e ripristina i pulsanti di ordinamento standard.
 * @returns {void} Modifica lo stato e l'interfaccia
 */
const esciModalitaPersonalizzata = () => {
    if (!modalitaPersonalizzata) return;
    modalitaPersonalizzata = false;
    ordinamentoCorrente = ordinamentoPreModalita;
    document.getElementById('immagini-salvate').parentElement.classList.remove('custom-mode');
    btnOrdinePersonalizzato.style.display = 'inline';
    btnSalvaOrdine.style.display = 'none';
    btnAnnullaOrdine.style.display = 'none';
    applicaFiltroERendi();
}

//===============================================
//-- EVENT LISTENERS E INIZIALIZZAZIONE
//-- Registrazione degli event listener e avvio dell'applicazione
//===============================================

// bottoni ordinamento
btnOrdinaDecrescente.addEventListener('click', () => { ordinamentoCorrente = 'desc'; applicaFiltroERendi(); });
btnOrdinaCrescente.addEventListener('click', () => { ordinamentoCorrente = 'asc'; applicaFiltroERendi(); });

// bottoni modalità ordinamento personalizzato
btnOrdinePersonalizzato.addEventListener('click', entraModalitaPersonalizzata);
btnSalvaOrdine.addEventListener('click', async () => {
    // trasforma tutteImmagini in array di ID nell'ordine corrente
    const orderIds = tutteImmagini.map(i => i.id);
    try {
        const res = await fetch(URL_BACKEND + '/images/order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: orderIds })
        });
        if (res.status === 204) {
            alert('Ordine salvato con successo!');
            esciModalitaPersonalizzata();
        } else {
            alert('Errore nel salvataggio dell\'ordine');
        }
    } catch (e) {
        console.error(e);
        alert('Errore di rete durante il salvataggio dell\'ordine');
    }
});
btnAnnullaOrdine.addEventListener('click', () => {
    esciModalitaPersonalizzata();
    caricaImmaginiSalvate();
});

// search con debounce
inputRicerca.addEventListener('input', antiRimbalzo(applicaFiltroERendi, 300));

// modal salvataggio
modalAnnulla.addEventListener('click', () => { modalSalvataggio.style.display = 'none' });
modalConferma.addEventListener('click', doSave);

// bottoni immagini
bottoneNuova.addEventListener("click", nuovaImmagineCasuale);
bottoneSalva.addEventListener('click', salvaImmagine);

// Inizializzazione dell'app:
// - carica immagine casuale per anteprima
// - carica immagini salvate dal backend
nuovaImmagineCasuale();
caricaImmaginiSalvate();