import { COVER_NAME } from '../config';
import type { Entry, Item, LibDir, Library, SortKey } from '../types';
import { classifyFile, encodeRepoPath, getExtension, mimeFor } from './fileTypes';

const alphabet = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
export const byName = (a: Item, b: Item) => alphabet.compare(a.name, b.name);
export const parentPath = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
export const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function sortItems<T extends Item>(items: T[], key: SortKey, desc: boolean) {
  return [...items].sort((a, b) => {
    let value = 0;
    if (key === 'size') value = a.size - b.size;
    if (key === 'modified') value = (a.modified ?? 0) - (b.modified ?? 0);
    if (key === 'type' && a.kind !== 'folder' && b.kind !== 'folder') value = alphabet.compare(a.extension, b.extension);
    return (value || byName(a, b)) * (desc ? -1 : 1);
  });
}

function directory(name: string, path: string): LibDir {
  return { kind: 'folder', name, path, size: 0, folders: [], files: [], color: 0, fileCount: 0 };
}

type TreeOptions = Omit<Library, 'items' | 'root'> & { rootName: string; base?: string; fallback?: string };

// The same indexer handles Git trees, the browser's File objects, and the offline inventory.
export function makeLibrary(entries: Entry[], options: TreeOptions): Library {
  const { rootName, base, fallback, ...library } = options;
  const root = directory(rootName, '');
  const items = new Map<string, Item>([['', root]]);

  function ensureFolder(path: string): LibDir {
    const found = items.get(path);
    if (found?.kind === 'folder') return found;
    const parent = ensureFolder(parentPath(path));
    const dir = directory(path.slice(path.lastIndexOf('/') + 1), path);
    items.set(path, dir);
    parent.folders.push(dir);
    return dir;
  }

  for (const entry of entries) {
    const { path, file, sha } = entry;
    if (!path || path.split('/').some(part => !part || part === '.' || part === '..') || items.has(path)) continue;
    if (entry.folder) { ensureFolder(path); continue; }
    const parent = ensureFolder(parentPath(path));
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (name === '.gitkeep' && !entry.size) continue;
    const kind = classifyFile(name, file?.type);
    const extension = getExtension(name);
    const resource = encodeRepoPath(`${rootName}/${path}`) + (sha ? `?v=${encodeURIComponent(sha)}` : '');
    const node = {
      name, kind, extension, mime: file?.type || mimeFor(extension, kind), path, file, sha,
      size: file?.size ?? entry.size ?? 0, modified: file?.lastModified || entry.modified,
      url: entry.url ?? (file ? '' : `${base ?? './'}${resource}`),
      fallback: entry.fallback ?? (fallback ? `${fallback}${resource}` : undefined), embedded: entry.embedded,
    };
    parent.files.push(node);
    items.set(path, node);
  }
  function finalize(dir: LibDir) {
    dir.files.sort(byName);
    dir.folders.sort(byName);
    dir.cover = dir.files.find(f => COVER_NAME.test(f.name));
    dir.folders.forEach((child, index) => {
      child.color = index % 8;
      finalize(child);
    });
    dir.fileCount = dir.files.length;
    for (const child of [...dir.folders, ...dir.files]) {
      if (child.kind === 'folder') dir.fileCount += child.fileCount;
      dir.size += child.size;
      if (child.modified && child.modified > (dir.modified ?? 0)) dir.modified = child.modified;
    }
  }
  finalize(root);
  return { ...library, root, items };
}