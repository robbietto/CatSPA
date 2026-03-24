/**
 * Note sulle modifiche effettuate:
 * - Ho aggiunto un campo sort_order alla tabella images per poter gestire l'ordinamento personalizzato. 
 * Questo campo è opzionale (può essere NULL) e viene usato solo quando l'utente salva un ordine personalizzato. 
 * Se sort_order è NULL, l'immagine viene ordinata in base all'id (ordine di inserimento).
 * 
 * - La funzione getImmagini ora restituisce le immagini ordinandole prima per sort_order (le immagini con sort_order NULL vengono mostrate alla fine) 
 * e poi per id. In questo modo, se l'utente ha salvato un ordine personalizzato, viene rispettato, altrimenti le immagini vengono mostrate 
 * nell'ordine di inserimento.
 * 
 * - La funzione salvaOrdine riceve un array di id nell'ordine desiderato e aggiorna il campo sort_order di ciascuna immagine di conseguenza. 
 * Prima di aggiornare, azzera tutti i sort_order esistenti (li imposta a NULL) per evitare conflitti.
 * 
 * -Ho aggiunto la funzione urlEsisteGia per verificare se un'immagine con lo stesso URL è già presente nel database, in modo da evitare duplicati. 
 * Questa funzione viene usata nella route POST /api/immagini per restituire un errore 409 (Conflict) se l'URL è già presente.
 */
const mysql = require('mysql2/promise');

async function creaConnessione() {
    return await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: 'root',
        password: 'root',
        database: 'spa_images',
    });
}

async function getImmagini() {
    const conn = await creaConnessione();
    // restituisce le immagini ordinando per sort_order, se presente. Le immagini senza sort_order (NULL) vengono mostrate alla fine, ordinate per id
    const [ results ] = await conn.query("SELECT * FROM images ORDER BY (sort_order IS NULL), sort_order ASC, id ASC;");
    conn.close();
    return results;
}

/**
 * 
 * @param {*} url url da controllare se esiste già nel db.
 * @returns true se l' url è già presente, false altrimenti.
 */
async function urlEsisteGia(url) {
    let conn = null;
    try {
        conn = await creaConnessione();
        const [ results ] = await conn.query(
            "SELECT id FROM images WHERE image_url = ? LIMIT 1;", // usiamo LIMIT 1 perché ci interessa solo sapere se esiste almeno una riga
            [ url ]
        );
        return results.length > 0;
    } catch (e) {
        return false;
    } finally {
        if (conn !== null) conn.close();
    }
}

async function salvaImmagine(immagine) { 
    let conn = null;
    let affectedRows = 0;

    try {
        conn = await creaConnessione();
        const [ results ] = await conn.query(
            "INSERT INTO images (image_url, description, rating) VALUES (?, ?, ?);",
            [ immagine.image_url, immagine.description, immagine.rating ]
        );
        affectedRows = results.affectedRows;
    } catch (e) {
        return false;
    } finally {
        if (conn !== null) conn.close();
    }

    return affectedRows > 0;
}

// salva l'ordine personalizzato: riceve un array di id nell'ordine desiderato
async function salvaOrdine(orderArray) {
    if (!Array.isArray(orderArray)) return false;
    let conn = null;
    try {
        conn = await creaConnessione();
        await conn.beginTransaction();
        // azzeriamo prima eventuali sort_order
        await conn.query("UPDATE images SET sort_order = NULL;");
        for (let i = 0; i < orderArray.length; i++) {
            const id = parseInt(orderArray[i]);
            if (Number.isNaN(id)) continue;
            await conn.query("UPDATE images SET sort_order = ? WHERE id = ?;", [i, id]); // aggiorniamo solo le immagini presenti nell'array, le altre rimangono con sort_order NULL
        }
        await conn.commit();
        return true;
    } catch (e) { // se qualcosa va storto, rollback e ritorniamo false
        try { if (conn) await conn.rollback(); } catch(_){}
        return false;
    } finally {
        if (conn !== null) conn.close();
    }
}


async function trovaImmagine(id) {
    let conn = null;

    try {
        conn = await creaConnessione();
        const [ results ] = await conn.query( 
            "SELECT * FROM images WHERE id = ?;", [ id ] 
        );
        if (results.length > 0) return results[0];
        else return null;
    } catch (e) {
        return null;
    } finally {
        if (conn !== null) conn.close();
    }
}

async function modificaImmagine(id, immagine) {
    let conn = null;
    let affectedRows = 0;

    try {
        conn = await creaConnessione();
        const [ result ] = await conn.query(
            "UPDATE images SET image_url = ?, description = ?, rating = ? WHERE id = ?;",
            [ immagine.image_url, immagine.description, immagine.rating, id ]
        );
        affectedRows = result.affectedRows;
    } catch (e) {
        return false;
    } finally {
        if (conn !== null) conn.close();
    }

    return affectedRows > 0;
}

async function eliminaImmagine(id) {
    let conn = null;
    let affectedRows = 0;

    try {
        conn = await creaConnessione();
        const [ result ] = await conn.execute(
            "DELETE FROM images WHERE id = ?;", [ id ]
        );
        affectedRows = result.affectedRows;
    } catch (e) {
        return false;
    } finally {
        if (conn !== null) conn.close();
    }

    return affectedRows > 0;
}

// per ora non serve a nulla ma la teniamo per compatibilita' con in-memory-db.js
function inizializza(callback) {
    // assicuriamoci che la colonna sort_order esista (se il DB lo supporta)
    (async () => {
        let conn = null;
        try {
            conn = await creaConnessione();
            // MySQL 8+ supporta ADD COLUMN IF NOT EXISTS
            await conn.query("ALTER TABLE images ADD COLUMN IF NOT EXISTS sort_order INT NULL;");
        } catch (e) {
            // se fallisce non blocchiamo l'inizializzazione
        } finally {
            if (conn) conn && conn.close();
            callback();
        }
    })();
}

module.exports = {
    inizializza,
    getImmagini,
    salvaImmagine,
    urlEsisteGia,
    trovaImmagine,
    modificaImmagine,
    eliminaImmagine,
    salvaOrdine
}
