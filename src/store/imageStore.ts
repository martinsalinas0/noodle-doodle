/** Keeps pictures in IndexedDB, which has far more room than the storage boards are saved in. */
const DATABASE = "noodle-doodle";
const STORE = "images";

type StoredImage = { id: string; data: string; savedAt: number };

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => {
      // Lets another tab upgrade or delete the database.
      request.result.onversionchange = () => {
        request.result.close();
        database = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("Storage is unavailable"));
  }).catch((error: unknown) => {
    // Try again next time.
    database = null;
    throw error;
  });
  return database;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const transaction = (await open()).transaction(STORE, mode);
  const request = action(transaction.objectStore(STORE));
  return new Promise((resolve, reject) => {
    // Only then is it really saved.
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error ?? new Error("Storage failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("Storage failed"));
  });
}

/** Pictures as data URLs. */
export async function saveImage(id: string, data: string): Promise<void> {
  const image: StoredImage = { id, data, savedAt: Date.now() };
  await run("readwrite", (store) => store.put(image));
}

export async function loadImage(id: string): Promise<string | undefined> {
  const image = await run<StoredImage | undefined>("readonly", (store) => store.get(id));
  return image?.data;
}

/** Deletes pictures saved before `before` that `isUsed` says no to. */
export async function deleteUnusedImages(
  isUsed: (id: string) => boolean,
  before: number,
): Promise<void> {
  const ids = (await run("readonly", (store) => store.getAllKeys())) as string[];
  for (const id of ids) {
    if (isUsed(id)) continue;
    const image = await run<StoredImage | undefined>("readonly", (store) => store.get(id));
    if (image && image.savedAt < before && !isUsed(id)) {
      await run("readwrite", (store) => store.delete(id) as IDBRequest<unknown>);
    }
  }
}
