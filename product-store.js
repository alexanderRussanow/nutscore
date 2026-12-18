const DATABASE_NAME = "nutscore-local";
const DATABASE_VERSION = 1;
const STORE_NAME = "products";

let databasePromise;

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.reject(new Error("Local product storage is not available in this browser."));
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("savedAt", "savedAt");
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open local product storage."));
    request.onblocked = () => reject(new Error("Local product storage is blocked by another open app tab."));
  }).catch(error => {
    databasePromise = undefined;
    throw error;
  });
  return databasePromise;
}

async function transact(mode, action) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    let result;
    let request;
    try {
      request = action(transaction.objectStore(STORE_NAME));
    } catch (error) {
      reject(error);
      return;
    }
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error ?? new Error("Local product storage request failed."));
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error ?? new Error("Local product storage transaction failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local product storage transaction was cancelled."));
  });
}

export async function saveProduct(product) {
  const record = {
    id: crypto.randomUUID(),
    name: product.name.trim() || "Unnamed product",
    category: product.category,
    nutrients: structuredClone(product.nutrients),
    result: structuredClone(product.result),
    source: product.source ?? "manual_entry",
    extraction: product.extraction ? structuredClone(product.extraction) : null,
    confirmedByUser: true,
    savedAt: new Date().toISOString()
  };
  await transact("readwrite", store => store.put(record));
  return record;
}

export async function listProducts() {
  const records = await transact("readonly", store => store.getAll());
  return records.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function deleteProduct(id) {
  await transact("readwrite", store => store.delete(id));
}

export async function clearProducts() {
  await transact("readwrite", store => store.clear());
}
