// Optimistic concurrency protects a newer diary from a stale tab.
export type Snapshot<T> = { rev: number; writer?: string; data: T };
const fallback = "athletica:backup:v4";
let db: IDBDatabase | undefined;
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("athletica-diary", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("versions");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error("Закройте другие вкладки дневника"));
  });
}
function localCopy(key: string) {
  try {
    return globalThis.localStorage?.getItem(fallback + key);
  } catch {
    return null;
  }
}

// Older versions could leave a different diary in localStorage. Its revision
// numbers have no relation to IndexedDB revisions. Never pick a winner by rev.
export function alternateDiary(current?: unknown) {
  const raw = localCopy("current");
  if (!raw) return null;
  try {
    if (
      current &&
      JSON.stringify(JSON.parse(raw)?.data) === JSON.stringify(current)
    )
      return null;
  } catch {
    // Preserve even an unreadable copy for manual recovery.
  }
  return raw;
}

export async function readVault<T>(
  key = "current",
): Promise<Snapshot<T> | undefined> {
  try {
    db ??= await open();
    const saved = await new Promise<Snapshot<T> | undefined>(
      (resolve, reject) => {
        const req = db!
          .transaction("versions")
          .objectStore("versions")
          .get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      },
    );
    if (saved) return saved;
  } catch (error) {
    // A failed read is not an empty diary. Allow only isolated downloads.
    if (!key.startsWith(draftPrefix)) throw error;
  }
  // The caller can migrate an old diary only after validating its contents.
  // Malformed legacy JSON must not make an empty primary store inaccessible.
  if (key === "current") return;
  const raw = localCopy(key);
  if (raw) return JSON.parse(raw);
}
export function writeVault<T>(
  data: T,
  expected: number,
  key = "current",
  writer = "",
  backupCurrent = false,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const rev = expected + 1,
      record = { rev, data, writer };
    const conflict = Error(
      "Дневник изменён в другой вкладке. Её версия сохранена.",
    );
    // localStorage has no atomic compare-and-write between tabs.
    if (!db) return reject(Error("Основное хранилище недоступно."));
    const tx = db.transaction("versions", "readwrite");
    tx.oncomplete = () => resolve(rev);
    tx.onabort = () => reject(tx.error || conflict);
    const store = tx.objectStore("versions"),
      read = store.get(key);
    read.onsuccess = () => {
      const previous = read.result;
      if (key === "current" && (previous?.rev || 0) !== expected) {
        tx.abort();
        return;
      }
      // An import must never replace the recovery point if another tab
      // has advanced the diary. Both copies commit in this transaction.
      if (previous && key === "current") {
        store.put(previous, "previous");
        if (backupCurrent) store.put(previous, "restore");
      }
      store.put(record, key);
    };
  });
}
// Conflict copies use a different slot for every writer. Look up only the
// keys, never all of the user's diaries, when displaying the settings list.
const draftPrefix = "conflict:";
export function draftKey(writer: string) {
  return draftPrefix + Date.now() + ":" + writer;
}

export async function saveDraft<T>(key: string, data: T) {
  if (!key.startsWith(draftPrefix)) throw Error("Неверный ключ черновика.");
  try {
    await writeVault(data, 0, key);
  } catch {
    // This key belongs to just this draft. Never store a shared diary here.
    localStorage.setItem(fallback + key, JSON.stringify({ rev: 1, data }));
  }
}

export async function draftKeys(): Promise<string[]> {
  const keys = new Set<string>();
  let listingError;
  if (db)
    try {
      const ids = await new Promise<IDBValidKey[]>((resolve, reject) => {
        const req = db!
          .transaction("versions")
          .objectStore("versions")
          .getAllKeys(IDBKeyRange.bound(draftPrefix, draftPrefix + "\uffff"));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      for (const id of ids) if (typeof id === "string") keys.add(id);
    } catch (error) {
      listingError = error;
    }
  try {
    // Include copies saved while IndexedDB was unavailable.
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(fallback + draftPrefix))
        keys.add(k.slice(fallback.length));
    }
  } catch {
    // IndexedDB can still be available when local storage is blocked.
  }
  if (!keys.size && listingError) throw listingError;
  return [...keys].sort().reverse();
}

export function download(
  name: string,
  value: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
