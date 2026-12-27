import type { Entry, Item, Library, Manifest, Note, NoteStatus } from '../types';
import { ROOT_NAMES } from '../config';
import { makeLibrary, parentPath } from './tree';

export const INDEX = 'biblioteca.json';
export const noteLabels: Record<NoteStatus, string> = {
  pendiente: 'Pendiente', 'en-curso': 'En curso', completada: 'Completada',
};
export const indexProblem = 'No se pudo leer biblioteca.json. Comprueba el archivo y sincroniza antes de editar para no perder anotaciones.';
export const stale = 'La biblioteca cambió desde la última lectura. Sincroniza y vuelve a intentarlo.';
export const pathIn = (folder: string, name: string) => folder ? `${folder}/${name}` : name;
export const below = (path: string, target: string) => path === target || path.startsWith(target + '/');

function safePath(value: unknown): value is string {
  return typeof value === 'string' && value.split('/').every(part => !!part && part !== '.' && part !== '..' && !/[\\\0]/.test(part));
}

export function parseManifest(input: unknown, root: string): Manifest {
  const data = input as Manifest;
  if (!data || data.version !== 1 || (data.raiz !== root && !(ROOT_NAMES.includes(root) && ROOT_NAMES.includes(data.raiz)))
    || !Number.isFinite(Date.parse(data.actualizado)) || !Array.isArray(data.carpetas) || !data.carpetas.every(safePath)
    || !Array.isArray(data.archivos) || !data.archivos.every(f => f && safePath(f.ruta) && Number.isSafeInteger(f.tamano) && f.tamano >= 0)
    || !Array.isArray(data.anotaciones) || !data.anotaciones.every(note => note && typeof note.id === 'string' && !!note.id
      && typeof note.titulo === 'string' && typeof note.texto === 'string' && Number.isFinite(Date.parse(note.fecha))
      && Object.prototype.hasOwnProperty.call(noteLabels, note.estado))
    || new Set(data.anotaciones.map(note => note.id)).size !== data.anotaciones.length) {
    throw new Error(indexProblem);
  }
  return data;
}

export function serialize(manifest: Manifest) {
  return JSON.stringify(manifest, null, 2) + '\n';
}

export function entryFor(item: Item): Entry {
  if (item.kind === 'folder') return { path: item.path, folder: true };
  const { path, size, modified, file, sha, url, fallback, embedded } = item;
  return { path, size, modified, file, sha, url, fallback, embedded };
}

export function makeIndex(lib: Library, notes: Note[]): Manifest {
  const index: Manifest = {
    version: 1, raiz: lib.root.name, actualizado: new Date().toISOString(), carpetas: [], archivos: [], anotaciones: notes,
  };
  for (const item of lib.items.values()) {
    if (!item.path) continue;
    if (item.kind === 'folder') index.carpetas.push(item.path);
    else index.archivos.push({
      ruta: item.path, tamano: item.size,
      incluido: lib.source === 'browser' && !item.file ? true : undefined,
    });
  }
  index.carpetas.sort((a, b) => a.localeCompare(b, 'es'));
  index.archivos.sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'));
  return index;
}

export type Edit =
  | { kind: 'folder'; parent: string; name: string }
  | { kind: 'upload'; parent: string; files: File[] }
  | { kind: 'remove'; path: string }
  | { kind: 'note'; id?: string; titulo: string; texto: string; estado: NoteStatus }
  | { kind: 'remove-note'; id: string }
  | { kind: 'reindex' };

export interface Plan {
  next: Library;
  index: Manifest;
  additions: Entry[];
  removed?: Item;
  keep?: string;
  label: string;
}

const comparable = (s: string) => s.normalize('NFC').toLowerCase();

function validateName(name: string) {
  if (!name || name.trim() !== name || /[<>:"/\\|?*\u0000-\u001f]/.test(name) || name.endsWith('.') || name.startsWith('.')
    || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) || new TextEncoder().encode(name).length > 255) {
    throw new Error('Usa un nombre válido, sin puntos al inicio, barras ni caracteres reservados.');
  }
}

// One plan drives all three destinations. It is not displayed until storage confirms the write.
export function planEdit(lib: Library, edit: Edit): Plan {
  if (lib.indexError) throw new Error(lib.indexError);
  if (!safePath(lib.root.name) || lib.root.name.includes('/') || lib.root.name.startsWith('.')) throw new Error('El directorio raíz no es válido.');
  let notes = lib.manifest?.anotaciones ?? [];
  let label = 'Índice actualizado';
  const additions: Entry[] = [];
  let removed: Item | undefined;
  let keep: string | undefined;
  if (edit.kind === 'folder' || edit.kind === 'upload') {
    if (lib.items.get(edit.parent)?.kind !== 'folder' || (edit.parent && !safePath(edit.parent))) throw new Error(stale);
    const used = new Set(Array.from(lib.items.keys(), comparable));
    const add = (path: string, file?: File) => {
      const key = comparable(path);
      if (used.has(key)) throw new Error(`Ya existe «${path}». Elige otro nombre para no sobrescribirlo.`);
      used.add(key);
      additions.push(file ? { path, file, size: file.size } : { path, folder: true });
    };
    if (edit.kind === 'folder') {
      const parts = edit.name.trim().split('/');
      let path = edit.parent;
      parts.forEach((part, i) => {
        const name = part.trim().normalize('NFC');
        validateName(name);
        path = pathIn(path, name);
        if (i + 1 !== parts.length && lib.items.get(path)?.kind === 'folder') return;
        add(path);
      });
      keep = pathIn(path, '.gitkeep');
      label = additions.length === 1 ? 'Carpeta creada' : 'Carpetas creadas';
    } else {
      if (!edit.files.length) throw new Error('Elige al menos un archivo.');
      for (const file of edit.files) {
        validateName(file.name);
        if (/\.(?:html?|xhtml|js|mjs|cjs|php|exe|cmd|bat|ps1|sh|msi|scr|com|lnk)$/i.test(file.name)) {
          throw new Error(`No se admite subir contenido ejecutable: ${file.name}.`);
        }
        if (lib.source === 'github' && file.size > 100 * 1024 ** 2) throw new Error(`«${file.name}» supera el límite de 100 MiB de GitHub.`);
        add(pathIn(edit.parent, file.name.normalize('NFC')), file);
      }
      label = additions.length === 1 ? 'Archivo subido' : `${additions.length} archivos subidos`;
    }
  } else if (edit.kind === 'remove') {
    removed = lib.items.get(edit.path);
    if (!removed || !safePath(edit.path)) throw new Error('No se puede eliminar la raíz ni una ruta inexistente.');
    const parent = lib.items.get(parentPath(removed.path));
    if (parent?.kind === 'folder' && parent.files.length + parent.folders.length === 1) keep = pathIn(parent.path, '.gitkeep');
    label = removed.kind === 'folder' ? 'Carpeta eliminada' : 'Archivo eliminado';
  } else if (edit.kind === 'note') {
    const titulo = edit.titulo.trim();
    const texto = edit.texto.trim();
    if (!titulo || titulo.length > 120 || texto.length > 5000) throw new Error('Escribe un título de hasta 120 caracteres y un texto de hasta 5000.');
    if (edit.id && !notes.some(n => n.id === edit.id)) throw new Error(stale);
    const note = { id: edit.id || crypto.randomUUID(), titulo, texto, estado: edit.estado, fecha: new Date().toISOString() };
    notes = [note, ...notes.filter(n => n.id !== note.id)];
    label = 'Anotación guardada';
  } else if (edit.kind === 'remove-note') {
    if (!notes.some(note => note.id === edit.id)) throw new Error(stale);
    notes = notes.filter(note => note.id !== edit.id);
    label = 'Anotación eliminada';
  }
  const entries: Entry[] = [];
  for (const item of lib.items.values()) {
    if (item.path && !(removed && below(item.path, removed.path))) entries.push(entryFor(item));
  }
  const next = makeLibrary(entries.concat(additions), {
    rootName: lib.root.name, title: lib.title, key: lib.key,
    source: lib.source === 'package' ? 'browser' : lib.source, synced: Date.now(),
  });
  const index = makeIndex(next, notes);
  next.manifest = index;
  return { next, index, additions, removed, keep, label };
}