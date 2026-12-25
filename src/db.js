// src/db.js
const DB_NAME = "wardrobe_db";
const STORE_NAME = "images";

// 開啟或建立 IndexedDB 資料庫
export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// 儲存大圖 (原圖)
export async function saveFullImage(id, base64, original = null) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(base64, id);
    if (original) store.put(original, `${id}:original`);
    else store.delete(`${id}:original`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// 讀取大圖 (原圖)
export async function loadFullImage(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(tx.error);
  });
}

// 刪除大圖 (刪除衣物時呼叫)
export async function deleteFullImage(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    store.delete(`${id}:original`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCutouts(items, original){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE_NAME,"readwrite");
    const store=tx.objectStore(STORE_NAME);
    for(const item of items){
      store.put(item.image,item.id);
      store.put(original,item.id+":original");
    }
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
  });
}
