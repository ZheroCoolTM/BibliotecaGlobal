import { detectRoot, ROOT_NAMES } from '../config';
import type { Entry, Library, Manifest } from '../types';
import { INDEX, indexProblem, parseManifest } from './manifest';
import { makeLibrary } from './tree';

export function packagedLibrary(requested: string) {
  const inventory = JSON.parse(document.getElementById('indice-local')?.textContent || '{}') as {
    rootName: string; entries: Entry[]; manifest?: Manifest;
  };
  let { rootName, entries } = inventory;
  // Vite can also supply the physical files of a development checkout, including new paths.
  const assets = Object.entries(window.bibliotecaVite ?? {});
  if (assets.length) {
    rootName = detectRoot(assets.map(([name]) => name.split('/')[1]), requested);
    const known = new Map(entries?.map(entry => [entry.path, entry]));
    const prefix = `./${rootName}/`;
    entries = assets.filter(([name]) => name.startsWith(prefix)).map(([name, url]) => {
      const path = name.slice(prefix.length);
      const saved = known.get(path);
      return { path, url, size: saved?.size, embedded: saved?.embedded };
    });
  }
  rootName = rootName || requested || ROOT_NAMES[0];
  return makeLibrary(entries || [], { rootName, source: 'package', title: rootName, key: 'package:' + rootName, manifest: inventory.manifest });
}

function allowed(names: string[], requested: string) {
  try { return detectRoot(names, requested); }
  catch { throw new Error(`Selecciona la carpeta ${requested || ROOT_NAMES.join(' o ')} o la carpeta del proyecto que la contiene.`); }
}

async function withIndex(lib: Library, file?: File) {
  if (!file) return lib;
  try {
    lib.manifest = parseManifest(JSON.parse(await file.text()), lib.root.name);
  } catch { lib.indexError = indexProblem; }
  return lib;
}

export async function libraryFromInput(files: File[], requested: string) {
  const paths = files.map(f => f.webkitRelativePath.split('/'));
  if (!paths.length) throw new Error('La carpeta seleccionada no contiene archivos legibles.');
  const selected = paths[0][0];
  const names = requested ? [requested] : ROOT_NAMES;
  const isRoot = names.some(name => name.toLowerCase() === selected.toLowerCase());
  const rootName = isRoot ? selected : allowed(paths.filter(p => p.length > 2).map(p => p[1]), requested);
  const offset = isRoot ? 1 : 2;
  const entries: Entry[] = [];
  paths.forEach((parts, index) => {
    if (parts[offset - 1] !== rootName || parts.length <= offset) return;
    entries.push({ path: parts.slice(offset).join('/'), file: files[index], size: files[index].size });
  });
  const index = !isRoot ? files.find(f => f.webkitRelativePath === `${selected}/${INDEX}`) : undefined;
  return withIndex(makeLibrary(entries, { rootName, source: 'local', title: rootName, key: `local:${rootName}`, synced: Date.now() }), index);
}

type Directory = FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> };

export async function localRoot(selected: FileSystemDirectoryHandle, requested: string) {
  const names = requested ? [requested] : ROOT_NAMES;
  if (names.some(name => name.toLowerCase() === selected.name.toLowerCase())) return selected;
  const dirs: string[] = [];
  for await (const child of (selected as Directory).values()) if (child.kind === 'directory') dirs.push(child.name);
  return selected.getDirectoryHandle(allowed(dirs, requested));
}

export async function scanDirectory(handle: FileSystemDirectoryHandle, signal: AbortSignal, progress: (n: number) => void, project?: FileSystemDirectoryHandle) {
  const entries: Entry[] = [];
  async function walk(dir: FileSystemDirectoryHandle, prefix: string) {
    for await (const child of (dir as Directory).values()) {
      if (signal.aborted) return;
      const path = prefix + child.name;
      if (child.kind === 'directory') {
        entries.push({ path, folder: true });
        await walk(child, path + '/');
      } else {
        const file = await child.getFile();
        entries.push({ path, file, size: file.size });
      }
      if (entries.length % 50 === 0) progress(entries.length);
    }
  }
  await walk(handle, '');
  const lib = makeLibrary(entries, { rootName: handle.name, title: handle.name, key: `local:${handle.name}`, source: 'local', synced: Date.now() });
  if (!project) return lib;
  try {
    const file = await (await project.getFileHandle(INDEX)).getFile();
    return withIndex(lib, file);
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError')) lib.indexError = indexProblem;
    return lib;
  }
}