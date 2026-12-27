import { useEffect, useRef, useState } from 'react';
import { checkAdmin } from '../lib/auth';
import { cacheKey } from '../lib/github';
import type { Edit } from '../lib/manifest';
import { authorizeGitHub, type GitWriter, PermissionError } from '../lib/publish';
import type { CatalogModel } from './useLibrary';

export function useAdmin(catalog: CatalogModel) {
  const [username, setUsername] = useState('');
  const [branch, setBranch] = useState('');
  const writer = useRef<GitWriter | null>(null);
  const session = useRef(0);
  const lib = catalog.library;
  const git = lib?.source === 'github' || (!lib && !!catalog.config.owner);
  const disk = lib?.source === 'local';
  const ready = !!lib && !!username && (git ? !!branch && writer.current?.key === lib.key : !disk || catalog.linked);

  function disconnect() {
    writer.current = null;
    setBranch('');
  }

  function logout() {
    session.current++;
    setUsername('');
    disconnect();
    catalog.release();
  }

  const scope = git ? cacheKey(catalog.config) : lib?.key;
  useEffect(() => { session.current++; disconnect(); }, [scope]);

  useEffect(() => {
    if (!username) return;
    // Do not revive an admin session when the browser restores the page from its back/forward cache.
    window.addEventListener('pagehide', logout);
    return () => window.removeEventListener('pagehide', logout);
  }, [username]);

  async function login(name: string, password: string, signal: AbortSignal) {
    const attempt = ++session.current;
    if (!await checkAdmin(name, password)) throw new Error('Usuario o contraseña incorrectos.');
    if (attempt !== session.current || signal.aborted) return false;
    setUsername(name.trim());
    return true;
  }

  async function authorize(token: string, signal: AbortSignal) {
    if (!username || !git) throw new Error('Primero inicia sesión y selecciona un repositorio.');
    const attempt = session.current;
    const result = await authorizeGitHub(catalog.config, token.trim());
    if (attempt !== session.current || signal.aborted) return false;
    if (!lib?.revision || lib.indexError || catalog.error) {
      if (!await catalog.openWithWriter(result) || attempt !== session.current) return false;
    }
    writer.current = result;
    setBranch(result.branch);
    return true;
  }

  async function save(edit: Edit) {
    if (!ready) throw new Error('Inicia sesión y autoriza el destino antes de editar.');
    try { await catalog.commit(edit, writer.current); }
    catch (e) {
      if (e instanceof PermissionError) disconnect();
      throw e;
    }
  }

  const destination = git ? 'GitHub' : disk ? 'Disco local' : 'Este navegador';
  return { username, active: !!username, ready, destination, branch, git, disk, login, logout, authorize, disconnect, save,
    sync: () => catalog.sync(writer.current) };
}

export type Admin = ReturnType<typeof useAdmin>;