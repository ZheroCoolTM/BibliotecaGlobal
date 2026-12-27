import { useEffect, useMemo, useState } from 'react';
import { readSetting, writeSetting } from '../config';
import { normalize, parentPath, sortItems } from '../lib/tree';
import type { Item, LibDir, LibFile, Library, LocationState, ThemePrefs } from '../types';

const home: LocationState = { section: 'library', path: '' };
type History = { back: LocationState[]; current: LocationState; forward: LocationState[] };
export const titleFor = { library: 'Mi biblioteca', recent: 'Recientes', favorites: 'Favoritos', updates: 'Actualizaciones' };
export type Filter = 'all' | 'image' | 'video' | 'audio' | 'document' | 'other';
export const filters: Record<Filter, string> = { all: 'Todos los tipos', image: 'Imágenes', video: 'Videos', audio: 'Audio', document: 'Documentos', other: 'Otros archivos' };

function loadPaths(lib: Library, name: string) {
  if (lib.source === 'local') return [];
  const stored = readSetting<string[]>(`${lib.key}:${name}`, []);
  return Array.isArray(stored) ? stored.filter(path => path && typeof path === 'string') : [];
}

function resolve(lib: Library, next: LocationState) {
  if (next.section !== 'library') return next;
  let path = next.path;
  while (path && lib.items.get(path)?.kind !== 'folder') path = parentPath(path);
  return path === next.path ? next : { ...next, path };
}

function groupFor(item: LibFile) {
  if (['text', 'office', 'pdf'].includes(item.kind)) return 'document';
  if (['audio', 'image', 'video'].includes(item.kind)) return item.kind;
  return 'other';
}

export function useExplorer(lib: Library, prefs: ThemePrefs) {
  const [history, setHistory] = useState<History>(() => {
    const lastPath = loadPaths(lib, 'folder')[0] || '';
    return { back: [], forward: [], current: resolve(lib, { ...home, path: lastPath }) };
  });
  const [query, setQuery] = useState('');
  const [inside, setInside] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [favorites, setFavorites] = useState(() => loadPaths(lib, 'favorites'));
  const [recent, setRecent] = useState(() => loadPaths(lib, 'recent'));
  const current = resolve(lib, history.current);
  const dir = lib.items.get(current.path) as LibDir;
  const needle = normalize(query.trim());

  useEffect(() => {
    if (lib.source === 'local') return;
    writeSetting(`${lib.key}:favorites`, favorites);
    writeSetting(`${lib.key}:recent`, recent);
    if (current.section === 'library') writeSetting(`${lib.key}:folder`, [current.path]);
  }, [favorites, recent, current.path, current.section, lib]);

  function toggleFavorite(item: Item) {
    setFavorites(list => list.includes(item.path) ? list.filter(s => s !== item.path) : [...list, item.path]);
  }

  function remember(item: Item) {
    if (item.path) setRecent(list => [item.path, ...list.filter(p => p !== item.path)].slice(0, 100));
  }

  function clearSearch() { setQuery(''); setFilter('all'); setInside(false); }

  function go(path = '', section: LocationState['section'] = 'library') {
    clearSearch();
    if (section === current.section && path === current.path) return;
    setHistory(prev => ({ back: [...prev.back, current], current: { path, section }, forward: [] }));
    const next = lib.items.get(path);
    if (next && path) remember(next);
  }

  function move(direction: 'back' | 'forward') {
    clearSearch();
    const other = direction === 'back' ? 'forward' : 'back';
    setHistory(prev => {
      const stack = prev[direction];
      if (!stack.length) return prev;
      return { ...prev, [direction]: stack.slice(0, -1), [other]: [...prev[other], current], current: resolve(lib, stack[stack.length - 1]) };
    });
  }

  const results = useMemo(() => {
    const folders: LibDir[] = [], files: LibFile[] = [];
    function include(item: Item) {
      if (!item.path) return;
      if (item.kind === 'folder') {
        if (filter === 'all') folders.push(item);
      } else if (filter === 'all' || groupFor(item) === filter) files.push(item);
    }
    if (needle) {
      for (const item of lib.items.values()) {
        if (inside && dir.path && !item.path.startsWith(dir.path + '/')) continue;
        if (normalize(needle.includes('/') ? item.path : item.name).includes(needle)) include(item);
      }
    } else if (current.section === 'library') {
      dir.folders.forEach(include);
      dir.files.forEach(include);
    } else if (current.section !== 'updates') {
      for (const path of current.section === 'favorites' ? favorites : recent) {
        const item = lib.items.get(path);
        if (item) include(item);
      }
      if (current.section === 'recent') return { folders, files };
    }
    const sort = prefs.sort === 'modified' && !lib.root.modified ? 'name' : prefs.sort;
    return { folders: sortItems(folders, sort, prefs.desc), files: sortItems(files, sort, prefs.desc) };
  }, [current.section, dir, lib, favorites, recent, needle, inside, filter, prefs.sort, prefs.desc]);

  return { ...results, query, setQuery, inside, setInside, filter, setFilter, clearSearch, current, dir, go, move,
    canBack: !!history.back.length, canForward: !!history.forward.length, remember, favorites, toggleFavorite, searching: !!needle };
}

export type Explorer = ReturnType<typeof useExplorer>;