import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_CONFIG, pageConfig, readSetting, writeSetting } from '../config';
import { cachedLibrary, cacheKey, githubLibrary, openPublished } from '../lib/github';
import { libraryFromInput, localRoot, packagedLibrary, scanDirectory } from '../lib/local';
import { readBrowser, saveBrowser } from '../lib/browserStore';
import { type Edit, planEdit } from '../lib/manifest';
import { pickProject, projectFrom, rememberedProject, saveProject, type Project } from '../lib/project';
import type { GitWriter } from '../lib/publish';
import type { Library, RepoConfig } from '../types';

interface Catalog {
  config: RepoConfig;
  library: Library | null;
  error: string;
  refresh: boolean;
}

function initialCatalog(): Catalog {
  let config = DEFAULT_CONFIG;
  try {
    config = readSetting('connection', pageConfig());
    if (!config.owner && !config.repo) {
      return { config, library: packagedLibrary(config.libraryRoot), error: '', refresh: false };
    }
    const library = cachedLibrary(config);
    const expired = !library?.synced || Date.now() - library.synced > config.cacheMinutes * 60000;
    return { config, library, error: '', refresh: expired || config.refreshOnStart };
  } catch (error) {
    return { config, library: null, error: String(error), refresh: false };
  }
}

export function describeError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'El navegador no dio permiso de acceso. Autoriza el almacenamiento o vuelve a vincular el proyecto.';
    if (error.name === 'QuotaExceededError') return 'No queda espacio suficiente. Libera espacio o elige otro destino.';
    if (error.name === 'NoModificationAllowedError') return 'No se puede guardar. Cierra los archivos en otras aplicaciones y comprueba los permisos.';
    if (error.name === 'AbortError') return 'Operación cancelada.';
    if (error.name === 'NotFoundError' || error.name === 'NotReadableError') return 'La carpeta o un archivo cambió de lugar. Selecciona la carpeta otra vez.';
  }
  return error instanceof Error ? error.message : 'No se pudo actualizar la biblioteca.';
}

export function useLibrary() {
  const [initial] = useState(initialCatalog);
  const [library, setLibrary] = useState(initial.library);
  const [config, setConfig] = useState(initial.config);
  const [error, setError] = useState(initial.error);
  const [busy, setBusy] = useState(initial.refresh);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const handle = useRef<FileSystemDirectoryHandle | null>(null);
  const project = useRef<FileSystemDirectoryHandle | null>(null);
  const [linked, setLinked] = useState(false);
  const [remembered, setRemembered] = useState(false);
  const [pending, setPending] = useState<Awaited<ReturnType<typeof rememberedProject>>>();
  const [saving, setSaving] = useState('');
  const writing = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const load = useCallback(async (
    read: (signal: AbortSignal) => Promise<Library>,
    announce = true,
    inlineErrors = false,
  ) => {
    if (writing.current) return false;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setProgress(0);
    setNotice('');
    try {
      const next = await read(controller.signal);
      if (controller.signal.aborted) return false;
      if (next.source !== 'local') {
        handle.current = null;
        project.current = null;
        setLinked(false);
      }
      setLibrary(next);
      setError(next.warning || '');
      if (announce) setNotice('Biblioteca sincronizada');
      return true;
    } catch (e) {
      if (controller.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return false;
      if (inlineErrors) throw e;
      setError(describeError(e));
      return false;
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }, []);

  const scanProject = useCallback(async (selected: Project, signal: AbortSignal, write: boolean) => {
    const next = await scanDirectory(selected.content, signal, setProgress, selected.parent);
    if (write && next.indexError) throw new Error(next.indexError);
    if (!signal.aborted) {
      handle.current = selected.content;
      project.current = selected.parent;
      setLinked(write);
      setPending(undefined);
    }
    return next;
  }, []);

  useEffect(() => {
    if (initial.refresh) {
      const read = initial.library ? githubLibrary : openPublished;
      void load(signal => read(initial.config, signal, setProgress), false);
    }
    else if (initial.library?.source === 'package') {
      const base = initial.library;
      void load(async signal => {
        const saved = await rememberedProject().catch(() => undefined);
        if (saved && !signal.aborted) {
          setRemembered(true);
          if (await saved.queryPermission?.({ mode: 'read' }) === 'granted') {
            try {
              const selected = await projectFrom(saved, initial.config.libraryRoot);
              return await scanProject(selected, signal, false);
            } catch (error) {
              if (!signal.aborted) setPending(saved);
              throw error;
            }
          }
          if (!signal.aborted) setPending(saved);
        }
        return readBrowser(base, signal);
      }, false);
    }
    return () => request.current?.abort();
  }, [initial, load, scanProject]);

  async function forgetProject() {
    await rememberedProject(null);
    setPending(undefined);
    setRemembered(false);
  }

  async function reopenProject() {
    if (!pending) return;
    await load(async signal => {
      if (pending.requestPermission && await pending.requestPermission({ mode: 'read' }) !== 'granted') {
        throw new Error('No se ha autorizado el acceso al proyecto.');
      }
      return scanProject(await projectFrom(pending, config.libraryRoot), signal, false);
    });
  }

  async function connect(settings: RepoConfig | null) {
    const next = settings ?? pageConfig();
    const ok = await load(async signal => next.repo || next.owner
      ? githubLibrary(next, signal, setProgress)
      : readBrowser(packagedLibrary(next.libraryRoot), signal), true, true);
    if (ok) {
      setPending(undefined);
      setConfig(next);
      writeSetting('connection', settings);
    }
    return ok;
  }

  function selectFiles(files: File[]) {
    if (!files.length) return;
    void load(async signal => {
      const next = await libraryFromInput(files, config.libraryRoot);
      if (signal.aborted) return next;
      handle.current = null;
      project.current = null;
      setLinked(false);
      setPending(undefined);
      return next;
    });
  }

  async function chooseFolder() {
    if (!window.showDirectoryPicker || window.self !== window.top) {
      fileInput.current?.click();
      return;
    }
    try {
      const selected = await window.showDirectoryPicker({ mode: 'read' });
      await load(async signal => {
        const root = await localRoot(selected, config.libraryRoot);
        const parent = selected === root ? undefined : selected;
        const next = await scanDirectory(root, signal, setProgress, parent);
        if (!signal.aborted) {
          handle.current = root;
          project.current = parent ?? null;
          setLinked(false);
          setPending(undefined);
        }
        return next;
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      fileInput.current?.click();
    }
  }

  function sync(git?: GitWriter | null) {
    if (library?.source === 'browser') {
      void load(signal => readBrowser(packagedLibrary(config.libraryRoot), signal));
    } else if (library?.source === 'local' || library?.source === 'package' || !config.owner) {
      const dir = handle.current;
      if (dir) void load(signal => scanDirectory(dir, signal, setProgress, project.current ?? undefined));
      else void chooseFolder();
    } else if (git?.key === cacheKey(config)) {
      void load(signal => git.read(signal, setProgress));
    } else {
      const read = library ? githubLibrary : openPublished;
      void load(signal => read(config, signal, setProgress));
    }
  }

  async function openWithWriter(git: GitWriter) {
    if (git.key !== cacheKey(config)) throw new Error('El repositorio seleccionado ha cambiado.');
    return load(async signal => {
      const next = await git.read(signal, setProgress);
      if (next.indexError) throw new Error(next.indexError);
      return next;
    }, false, true);
  }

  async function linkProject(remember: boolean) {
    const selected = await pickProject(config.libraryRoot);
    return load(async signal => {
      const next = await scanProject(selected, signal, true);
      if (!signal.aborted && (remember || remembered)) {
        try {
          await rememberedProject(remember ? selected.parent : null);
          setRemembered(remember);
        } catch {
          next.warning = 'El proyecto se abrió, pero el navegador no permitió cambiar la preferencia de apertura automática.';
        }
      }
      return next;
    }, true, true);
  }

  async function commit(edit: Edit, git: GitWriter | null) {
    if (!library || busy || writing.current) throw new Error('Espera a que termine la operación en curso.');
    const plan = planEdit(library, edit);
    const apply = async () => {
      if (library.source === 'github') {
        if (!git || git.key !== library.key) throw new Error('Autoriza la escritura en el repositorio.');
        return git.save(library, plan, setSaving);
      }
      if (library.source === 'local') {
        if (!handle.current || !project.current || !linked) throw new Error('Vincula el proyecto para poder editar el disco.');
        return saveProject({ parent: project.current, content: handle.current }, library, plan, setSaving);
      }
      return saveBrowser(library, plan);
    };
    writing.current = true;
    setSaving('Guardando...');
    setNotice('');
    try {
      const next = navigator.locks ? await navigator.locks.request(`edit:${library.key}`, apply) : await apply();
      setLibrary(next);
      setError('');
      const where = next.source === 'github' ? 'GitHub' : next.source === 'local' ? 'Disco' : 'Este navegador';
      setNotice(`${plan.label} · ${where}`);
    } finally {
      writing.current = false;
      setSaving('');
    }
  }

  return { library, config, error, setError, busy: busy || !!saving, progress, notice, sync, connect, chooseFolder,
    fileInput, selectFiles, hasHandle: !!handle.current, linked, linkProject, saving, commit, release: () => setLinked(false),
    openWithWriter, pending, remembered, forgetProject, reopenProject };
}

export type CatalogModel = ReturnType<typeof useLibrary>;