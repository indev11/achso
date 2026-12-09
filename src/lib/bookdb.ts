import type { Book } from './reader';

// Your own books live in IndexedDB (localStorage is far too small for a book) and never leave this device.
const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('lrq', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((res, rej) => { const r = f(db.transaction('books', mode).objectStore('books')); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
};
export const listBooks = () => run<Book[]>('readonly', s => s.getAll()).then(b => b.sort((x, y) => (y.added ?? 0) - (x.added ?? 0))).catch(() => [] as Book[]);
export const saveBook = (b: Book) => run('readwrite', s => s.put(b));
export const removeBook = (id: string) => run('readwrite', s => s.delete(id));
