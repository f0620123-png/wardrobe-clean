let volatile;
export function useVolatileImages(){volatile=new Map()}
const DB_NAME = "wardrobe_db";
const STORE_NAME = "images";
const INDEX = "catalog:v1";
const rowKey = id => "item:" + id;

export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Resolve only after commit. Safari can abort a transaction after put succeeds.
async function transaction(mode, run) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      let failure;
      const fail = error => {
        failure = error;
        tx.abort();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = e => { failure ||= e.target.error; };
      tx.onabort = () => reject(failure || tx.error || new DOMException("Aborted", "AbortError"));
      try { run(tx.objectStore(STORE_NAME), fail); }
      catch (error) { fail(error); }
    });
  } finally { db.close(); }
}

function writeImage(store, {id, image, original}) {
  if (image) store.put(image, id);
  else store.delete(id);
  if (original) store.put(original, id + ":original");
  else store.delete(id + ":original");
}

export function saveFullImage(id, image, original = null) {
  if(volatile){volatile.set(id,image);return;}
  return transaction("readwrite", store => writeImage(store, {id, image, original}));
}

export async function loadFullImage(id) {
  if(volatile)return volatile.get(id);
  let request;
  await transaction("readonly", store => { request = store.get(id); });
  return request.result;
}

export function deleteFullImage(id) {
  if(volatile){volatile.delete(id);return;}
  return transaction("readwrite", store => writeImage(store, {id}));
}

export async function readCatalog(legacyKey) {
  let index;
  const requests = [];
  await transaction("readonly", (store, fail) => {
    const req = store.get(INDEX);
    req.onsuccess = () => {
      index = req.result;
      if (index === undefined) return;
      try {
        for (const id of index.ids) requests.push(store.get(rowKey(id)));
      } catch (error) { fail(error); }
    };
  });
  if (index === undefined) {
    const raw = localStorage.getItem(legacyKey);
    const rows = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows)) throw Error("衣櫥清單格式錯誤");
    return {rows, revision:0, raw};
  }
  const rows = requests.map(req => req.result);
  if (rows.some((row,i) => row?.id !== index.ids[i])) throw Error("衣櫥紀錄不完整");
  return {rows, revision:index.revision};
}

// Keep the legacy list until the first successful write. The index, changed
// thumbnails, full images and originals all commit or roll back together.
export async function commitCatalog(previous, rows, photos, legacyKey) {
  const {revision, raw} = previous;
  const old = new Map(previous.rows.map(row => [row.id, row]));
  const ids = rows.map(row => row.id);
  if (new Set(ids).size !== ids.length) throw Error("單品編號重複");
  await transaction("readwrite", (store, fail) => {
    const check = store.get(INDEX);
    check.onsuccess = () => {
      try {
        if ((check.result?.revision ?? 0) !== revision ||
            (!revision && localStorage.getItem(legacyKey) !== raw)) {
          throw new DOMException("衣櫥已在其他分頁變更", "VersionError");
        }
        for (const row of rows) {
          if (!revision || old.get(row.id) !== row) store.put(row, rowKey(row.id));
          old.delete(row.id);
        }
        for (const id of old.keys()) {
          store.delete(rowKey(id));
          writeImage(store, {id});
        }
        for (const photo of photos) writeImage(store, photo);
        store.put({revision:revision+1, ids}, INDEX);
      } catch (error) { fail(error); }
    };
  });
  if (!revision && raw !== null) {
    try {
      if (localStorage.getItem(legacyKey) === raw) localStorage.removeItem(legacyKey);
    } catch { /* The committed database is authoritative. */ }
  }
  return {rows, revision:revision+1};
}

export function storageError(err) {
  if (err?.name === "QuotaExceededError" || err?.code === 22)
    return "裝置可用儲存空間不足。請釋放裝置空間後重試，請勿清除網站資料。";
  if (err?.name === "VersionError")
    return "另一個分頁已更新衣櫥，請重新整理後再操作。";
  if (err?.name === "SecurityError" || err?.name === "NotAllowedError")
    return "瀏覽器阻擋了網站儲存，請允許此網站儲存資料。";
  if (err?.name === "Error" || err?.name === "SyntaxError") return err.message;
  return "本機資料庫操作失敗（" + (err?.name || "未知錯誤") + "），請重試。";
}

// Read only the images referenced by the current catalog and saved outfits.
export async function readBackupImages(catalog, keys) {
  const reads = [];
  await transaction("readonly", (store, fail) => {
    const check = store.get(INDEX);
    check.onsuccess = () => {
      if ((check.result?.revision ?? 0) !== catalog.revision ||
          (!catalog.revision && localStorage.getItem("wg_closet") !== catalog.raw))
        fail(new DOMException("資料已變更", "VersionError"));
    };
    for (const key of keys) reads.push([key, store.get(key)]);
  });
  return reads.filter(([, req]) => req.result !== undefined).map(([key, req]) => [key, req.result]);
}

// Write the small settings last. A quota failure aborts the entire IndexedDB
// transaction, and an aborted transaction restores the previous settings.
export async function replaceBackup(catalog, rows, images, settings) {
  let before;
  function apply(values) {
    for (const [key] of values) localStorage.removeItem(key);
    for (const [key,value] of values) if (value !== null) localStorage.setItem(key,value);
  }
  try {
    await transaction("readwrite", (store, fail) => {
      const check = store.get(INDEX);
      check.onsuccess = () => {
        try {
          if ((check.result?.revision ?? 0) !== catalog.revision ||
              (!catalog.revision && localStorage.getItem("wg_closet") !== catalog.raw))
            throw new DOMException("資料已變更", "VersionError");
          // Keep personal frames when the backup has no avatar.
          const keys = store.getAllKeys();
          keys.onsuccess = () => {
            try {
              for (const key of keys.result) {
                if (key !== "turntable-v1") store.delete(key);
              }
              for (const row of rows) store.put(row, rowKey(row.id));
              for (const [key,image] of images) store.put(image,key);
              const finished = store.put({revision:catalog.revision+1, ids:rows.map(r=>r.id)},INDEX);
              finished.onsuccess = () => {
                try {
                  before = settings.map(([key]) => [key,localStorage.getItem(key)]);
                  apply(settings);
                } catch(error) { fail(error); }
              };
            } catch(error) { fail(error); }
          };
        } catch(error) { fail(error); }
      };
    });
  } catch(error) {
    if (before) apply(before);
    throw error;
  }
}
