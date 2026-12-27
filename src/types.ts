export type FileKind = 'image' | 'audio' | 'video' | 'pdf' | 'office' | 'text' | 'archive' | 'executable' | 'other';

// All explorer paths are relative to the content directory, never to the repository.
export interface Entry {
  path: string;
  folder?: boolean;
  size?: number;
  modified?: number;
  sha?: string;
  file?: File;
  url?: string;
  fallback?: string;
  embedded?: string;
}

interface NodeBase {
  path: string;
  name: string;
  size: number;
  modified?: number;
}

export interface LibFile extends NodeBase {
  kind: FileKind;
  extension: string;
  mime: string;
  url: string;
  sha?: string;
  fallback?: string;
  file?: File;
  embedded?: string;
}

export interface LibDir extends NodeBase {
  kind: 'folder';
  folders: LibDir[];
  files: LibFile[];
  color: number;
  cover?: LibFile;
  fileCount: number;
}

export type Item = LibDir | LibFile;
export type Source = 'package' | 'browser' | 'local' | 'github';

export type NoteStatus = 'pendiente' | 'en-curso' | 'completada';
export interface Note {
  id: string;
  titulo: string;
  texto: string;
  estado: NoteStatus;
  fecha: string;
}

export interface Manifest {
  version: 1;
  raiz: string;
  actualizado: string;
  carpetas: string[];
  archivos: { ruta: string; tamano: number; incluido?: boolean }[];
  anotaciones: Note[];
}

export interface Library {
  root: LibDir;
  items: Map<string, Item>;
  source: Source;
  title: string;
  key: string;
  synced?: number;
  remaining?: string;
  manifest?: Manifest;
  indexError?: string;
  warning?: string;
  revision?: string;
}

export interface RepoConfig {
  owner: string;
  repo: string;
  branch: string;
  libraryRoot: string;
  siteBase: string;
  cacheMinutes: number;
  refreshOnStart: boolean;
}

export type SortKey = 'name' | 'type' | 'size' | 'modified';
export type LocationState = { section: 'library' | 'recent' | 'favorites' | 'updates'; path: string };
export interface ThemePrefs {
  mode: 'light' | 'dark';
  accent: string;
  cardSize: 'compact' | 'medium' | 'large';
  view: 'grid' | 'list';
  sort: SortKey;
  desc: boolean;
  collapsed: boolean;
}

declare global {
  interface Window {
    bibliotecaVite?: Record<string, string>;
    showDirectoryPicker?: (options?: { mode: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }
}