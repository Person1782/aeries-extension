// A non-exportable key lives in the extension's own database, separate from grade records.
let keyPromise;
async function openKey() {
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('gradebook', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys').put(fresh, 'local');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const read = db.transaction('keys').objectStore('keys').get('local');
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
      db.close();
    };
  });
}

async function protect({ read, write }) {
  const key = await (keyPromise ??= openKey());
  const encoder = new TextEncoder();
  const records = {};
  for (const [id, value] of Object.entries(read || write)) {
    const iv = read ? new Uint8Array(value.iv) : crypto.getRandomValues(new Uint8Array(12));
    const algorithm = { name: 'AES-GCM', iv, additionalData: encoder.encode(id) };
    if (read) {
      const data = await crypto.subtle.decrypt(algorithm, key, new Uint8Array(value.sealed));
      records[id] = JSON.parse(new TextDecoder().decode(data));
    } else {
      const data = await crypto.subtle.encrypt(algorithm, key, encoder.encode(JSON.stringify(value)));
      records[id] = { iv: [...iv], sealed: [...new Uint8Array(data)] };
    }
  }
  return records;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !message?.gradeStorage) return;
  protect(message.gradeStorage).then(respond, () => respond(null));
  return true;
});
