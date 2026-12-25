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
export async function readVault<T>(
  key = "current",
): Promise<Snapshot<T> | undefined> {
  if (!db)
    try {
      db = await open();
    } catch {
      return JSON.parse(localStorage.getItem(fallback + key) || "null");
    }
  const saved = await new Promise<Snapshot<T> | undefined>(
    (resolve, reject) => {
      const req = db!.transaction("versions").objectStore("versions").get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    },
  );
  if (saved) return saved;
  let raw: string | null = null;
  try {
    raw = globalThis.localStorage?.getItem(fallback + key);
  } catch {
    return undefined;
  }
  if (raw) {
    const record = JSON.parse(raw);
    await writeVault(record.data, 0, key);
    return { ...record, rev: 1 };
  }
}
export function writeVault<T>(
  data: T,
  expected: number,
  key = "current",
  writer = "",
): Promise<number> {
  return new Promise((resolve, reject) => {
    const rev = expected + 1,
      record = { rev, data, writer };
    const conflict = Error(
      "Дневник изменён в другой вкладке. Экспортируйте текущие изменения и обновите страницу.",
    );
    if (!db) {
      const before = localStorage.getItem(fallback + key);
      if (
        key === "current" &&
        (JSON.parse(before || "null")?.rev || 0) !== expected
      )
        return reject(conflict);
      localStorage.setItem(fallback + key, JSON.stringify(record));
      resolve(rev);
      return;
    }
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
      if (previous && key === "current") store.put(previous, "previous");
      store.put(record, key);
    };
  });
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
