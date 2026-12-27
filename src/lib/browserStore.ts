import { openDB, type DBSchema } from 'idb';
import type { Entry, Library, Manifest } from '../types';
import { entryFor, INDEX, parseManifest, type Plan, serialize, stale } from './manifest';
import { makeLibrary } from './tree';

interface BrowserStore extends DBSchema {
  files: { key: string; value: File };
  metadata: { key: string; value: string };
}

function database(rootName: string) {
  const scope = new URL('.', location.href).pathname;
  return openDB<BrowserStore>(`biblioteca:${scope}:${rootName}`, 1, {
    upgrade(db) { db.createObjectStore('files'); db.createObjectStore('metadata'); },
  });
}

async function publicIndex(base: Library, signal: AbortSignal) {
  if (location.protocol === 'file:' || window.bibliotecaVite) return base;
  // Static HTTP hosts other than GitHub can serve the same generated catalog.
  try {
    const response = await fetch('./' + INDEX, { cache: 'no-store', signal, credentials: 'omit' });
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return base;
    const manifest = parseManifest(await response.json(), base.root.name);
    const entries = manifest.carpetas.map<Entry>(path => ({ path, folder: true }));
    for (const f of manifest.archivos) entries.push({ path: f.ruta, size: f.tamano });
    return makeLibrary(entries, { source: 'package', rootName: manifest.raiz, key: base.key, title: manifest.raiz, manifest });
  } catch { return base; }
}

export async function readBrowser(base: Library, signal: AbortSignal) {
  const db = await database(base.root.name).catch(() => null);
  if (!db) return publicIndex(base, signal);
  try {
    const index = await db.get('files', INDEX);
    if (!index) return publicIndex(base, signal);
    const manifest: Manifest = parseManifest(JSON.parse(await index.text()), base.root.name);
    const tx = db.transaction('files');
    const files = await Promise.all(manifest.archivos.map(async (row): Promise<Entry> => {
      const original = base.items.get(row.ruta);
      if (row.incluido) return original ? entryFor(original) : { path: row.ruta, size: row.tamano };
      const file = await tx.store.get(`${manifest.raiz}/${row.ruta}`);
      if (!file) throw new Error(`No se pudo recuperar «${row.ruta}» de la copia del navegador.`);
      return { path: row.ruta, file, size: row.tamano };
    }));
    const folders = manifest.carpetas.map(path => ({ path, folder: true }));
    return makeLibrary([...folders, ...files], {
      source: 'browser', title: base.title, key: base.key, rootName: base.root.name, manifest, synced: Date.parse(manifest.actualizado),
    });
  } finally { db.close(); }
}

// A private copy is useful without disk permission. Use exactly the same relative paths,
// but never imply that this transaction modifies a root folder or a GitHub repository.
export async function saveBrowser(previous: Library, plan: Plan) {
  const db = await database(previous.root.name);
  const prefix = previous.root.name + '/';
  const tx = db.transaction(['files', 'metadata'], 'readwrite');
  try {
    const metadata = tx.objectStore('metadata');
    const stamp = await metadata.get('stamp');
    if (stamp !== (previous.source === 'browser' ? previous.manifest?.actualizado : undefined)) throw new Error(stale);
    const files = tx.objectStore('files');
    const changes: Promise<unknown>[] = [];
    for (const addition of plan.additions) {
      if (addition.file) changes.push(files.add(addition.file, prefix + addition.path));
    }
    if (plan.removed) {
      const key = prefix + plan.removed.path;
      changes.push(files.delete(key));
      if (plan.removed.kind === 'folder') changes.push(files.delete(IDBKeyRange.bound(key + '/', key + '0', false, true)));
    }
    changes.push(files.put(new File([serialize(plan.index)], INDEX, { type: 'application/json' }), INDEX));
    changes.push(metadata.put(plan.index.actualizado, 'stamp'));
    await Promise.all([...changes, tx.done]);
    return plan.next;
  } catch (error) {
    try { tx.abort(); } catch { /* A failed request may already have aborted the transaction. */ }
    await tx.done.catch(() => {});
    throw error;
  } finally { db.close(); }
}