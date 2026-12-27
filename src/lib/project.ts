import { openDB } from 'idb';
import type { Library } from '../types';
import { localRoot, scanDirectory } from './local';
import { INDEX, type Plan, serialize, stale } from './manifest';
import { parentPath } from './tree';

export interface Project {
  parent: FileSystemDirectoryHandle;
  content: FileSystemDirectoryHandle;
}

type SavedDirectory = FileSystemDirectoryHandle & {
  queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
};

// Separate from the private browser copy. Remember only explicitly selected projects.
export async function rememberedProject(parent?: FileSystemDirectoryHandle | null): Promise<SavedDirectory | undefined> {
  const db = await openDB('biblioteca-proyectos', 1, {
    upgrade(database) { database.createObjectStore('carpetas'); },
  });
  const key = new URL('.', location.href).pathname;
  try {
    if (parent === undefined) return await db.get('carpetas', key);
    if (parent === null) await db.delete('carpetas', key);
    else await db.put('carpetas', parent, key);
  } finally { db.close(); }
}

export async function projectFrom(parent: FileSystemDirectoryHandle, requested: string): Promise<Project> {
  try {
    await parent.getFileHandle('index.html');
    const content = await localRoot(parent, requested);
    if (parent === content) throw new Error();
    return { parent, content };
  } catch {
    throw new Error(`Selecciona la carpeta del proyecto que contiene index.html y ${requested || '2Biblioteca'}, no la carpeta de contenido por separado.`);
  }
}

export async function pickProject(requested: string): Promise<Project> {
  if (!window.showDirectoryPicker || window.self !== window.top) {
    throw new Error('Abre index.html en una pestaña propia de Chrome o Edge para dar permiso de escritura en tu equipo.');
  }
  const parent = await window.showDirectoryPicker({ mode: 'readwrite' });
  return projectFrom(parent, requested);
}

async function directory(root: FileSystemDirectoryHandle, path: string) {
  let dir = root;
  if (path) for (const part of path.split('/')) dir = await dir.getDirectoryHandle(part);
  return dir;
}

async function writeFile(handle: FileSystemFileHandle, data: Blob | string) {
  const stream = await handle.createWritable();
  try {
    await stream.write(data);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

function missing(error: unknown) {
  return error instanceof DOMException && error.name === 'NotFoundError';
}

async function assertNew(parent: FileSystemDirectoryHandle, name: string, folder: boolean) {
  try {
    if (folder) await parent.getDirectoryHandle(name);
    else await parent.getFileHandle(name);
    throw new Error(stale);
  } catch (error) { if (!missing(error)) throw error; }
}

function checkUnchanged(current: Library, previous: Library) {
  if (current.indexError) throw new Error(current.indexError);
  if (current.items.size !== previous.items.size || JSON.stringify(current.manifest) !== JSON.stringify(previous.manifest)) {
    throw new Error(stale);
  }
  for (const item of current.items.values()) {
    const old = previous.items.get(item.path);
    if (old?.kind !== item.kind || old.size !== item.size || old.modified !== item.modified) throw new Error(stale);
  }
}

export async function saveProject(project: Project, previous: Library, plan: Plan, progress: (s: string) => void) {
  const { parent, content } = project;
  if (previous.source !== 'local' || previous.root.name !== content.name) throw new Error(stale);
  const read = () => scanDirectory(content, new AbortController().signal, () => {}, parent);
  // Detect changes since the last scan before touching a user-selected directory.
  progress('Comprobando el proyecto...');
  checkUnchanged(await read(), previous);
  const created: { dir: FileSystemDirectoryHandle; name: string }[] = [];
  let indexWritten = false;
  try {
    for (const entry of plan.additions) {
      const dir = await directory(content, parentPath(entry.path));
      const name = entry.path.split('/').pop()!;
      await assertNew(dir, name, !!entry.folder);
      if (entry.folder) {
        await dir.getDirectoryHandle(name, { create: true });
        created.push({ dir, name });
      } else if (entry.file) {
        progress(`Guardando ${name}...`);
        const handle = await dir.getFileHandle(name, { create: true });
        created.push({ dir, name });
        await writeFile(handle, entry.file);
      }
    }
    if (plan.keep) {
      const dir = await directory(content, parentPath(plan.keep));
      try { await dir.getFileHandle('.gitkeep'); }
      catch (error) {
        if (!missing(error)) throw error;
        await dir.getFileHandle('.gitkeep', { create: true });
        created.push({ dir, name: '.gitkeep' });
      }
    }
    progress('Actualizando biblioteca.json...');
    const index = await parent.getFileHandle(INDEX, { create: true });
    if (!previous.manifest) created.push({ dir: parent, name: INDEX });
    await writeFile(index, serialize(plan.index));
    indexWritten = true;
    // Only the exact, confirmed child is removable, and only after the index write succeeds.
    if (plan.removed) {
      const dir = await directory(content, parentPath(plan.removed.path));
      await dir.removeEntry(plan.removed.name, { recursive: plan.removed.kind === 'folder' });
    }
  } catch (error) {
    let incomplete = false;
    for (const child of created.reverse()) {
      try { await child.dir.removeEntry(child.name); }
      catch { incomplete = true; }
    }
    if (indexWritten && previous.manifest) {
      try { await writeFile(await parent.getFileHandle(INDEX), serialize(previous.manifest)); }
      catch { incomplete = true; }
    }
    if (incomplete) throw new Error('El disco no permitió revertir todo el cambio. Sincroniza y comprueba el contenido antes de continuar.');
    throw error;
  }
  try { return await read(); }
  catch { throw new Error('Los cambios se guardaron, pero no se pudo volver a leer el proyecto. Pulsa Sincronizar.'); }
}