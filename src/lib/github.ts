import { configProblem, detectRoot, readSetting, siteFromUrl, writeSetting } from '../config';
import type { Entry, Library, Manifest, RepoConfig } from '../types';
import { encodeRepoPath } from './fileTypes';
import { makeLibrary } from './tree';
import { INDEX, indexProblem, parseManifest } from './manifest';

interface GitNode { path: string; type: 'tree' | 'blob' | 'commit'; sha: string; size?: number }
interface GitTree { tree: GitNode[]; truncated: boolean; sha: string }
interface Snapshot {
  rootName: string;
  entries: Entry[];
  synced: number;
  branch: string;
  remaining?: string;
  revision?: string;
  manifest?: Manifest;
  indexError?: string;
}

class GitError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function errorMessage(response: Response) {
  const { status, headers } = response;
  if (status === 429 || (status === 403 && (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')))) {
    const reset = Number(headers.get('x-ratelimit-reset'));
    const time = reset ? new Date(reset * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : '';
    return `Se alcanzó el límite de consultas de GitHub. Vuelve a intentarlo ${time ? 'a las ' + time : 'más tarde'}.`;
  }
  if (status === 401 || status === 403) return 'GitHub denegó el acceso. Verifica los permisos y que el repositorio sea público.';
  if (status === 404) return 'No se encontró el repositorio o la rama. Comprueba el nombre y el acceso público.';
  if (status === 409) return 'El repositorio de GitHub aún no tiene contenido publicado.';
  return `No se pudo consultar la estructura del repositorio (GitHub ${status}).`;
}

export function cacheKey(c: RepoConfig) {
  return `tree:${JSON.stringify([c.owner, c.repo, c.branch, c.libraryRoot])}`;
}

function fromSnapshot(c: RepoConfig, data: Snapshot) {
  const site = siteFromUrl(new URL(location.href));
  const sameSite = site?.owner.toLowerCase() === c.owner.toLowerCase() && site?.repo.toLowerCase() === c.repo.toLowerCase();
  const raw = `https://raw.githubusercontent.com/${encodeRepoPath(`${c.owner}/${c.repo}/${data.branch}`)}/`;
  const base = c.siteBase ? c.siteBase.replace(/\/*$/, '/') : sameSite && !c.branch ? './' : raw;
  return makeLibrary(data.entries, {
    source: 'github', key: cacheKey(c), title: `${c.owner}/${c.repo}`, rootName: data.rootName,
    synced: data.synced, remaining: data.remaining, base, fallback: base !== raw ? raw : undefined,
    revision: data.revision, manifest: data.manifest, indexError: data.indexError,
  });
}

export function cachedLibrary(c: RepoConfig) {
  if (c.cacheMinutes <= 0) return null;
  try {
    const data = readSetting<Snapshot | null>(cacheKey(c), null);
    if (!data?.rootName || !Array.isArray(data.entries) || !data.synced) return null;
    return fromSnapshot(c, data);
  } catch { return null; }
}

type Progress = (count: number) => void;

// A published manifest is a real, read-only fallback during API rate limits. It has no
// revision, so a writer must obtain a fresh Git tree before it can commit anything.
export async function openPublished(c: RepoConfig, signal: AbortSignal, onProgress: Progress) {
  try { return await githubLibrary(c, signal, onProgress); }
  catch (error) {
    const site = siteFromUrl(new URL(location.href));
    if (signal.aborted || !(error instanceof GitError) || ![403, 429, 500, 502, 503, 504].includes(error.status)
      || site?.owner !== c.owner || site.repo !== c.repo || c.branch || c.siteBase) throw error;
    try {
      const response = await fetch(`./${INDEX}`, { cache: 'no-store', credentials: 'omit', signal });
      if (!response.ok) throw error;
      const data = await response.json() as Manifest;
      const rootName = detectRoot([data.raiz], c.libraryRoot);
      const manifest = parseManifest(data, rootName);
      const entries = manifest.carpetas.map<Entry>(path => ({ path, folder: true }));
      for (const row of manifest.archivos) entries.push({ path: row.ruta, size: row.tamano });
      const result = fromSnapshot(c, { rootName, entries, branch: 'HEAD', synced: Date.parse(manifest.actualizado), manifest });
      return { ...result, warning: `${error.message} Se muestra el índice publicado en ${INDEX}.` };
    } catch { throw error; }
  }
}

export async function githubLibrary(c: RepoConfig, signal: AbortSignal, onProgress?: Progress, token?: string) {
  const problem = configProblem(c);
  if (problem) throw new Error(problem);
  const endpoint = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`;
  let remaining: string | undefined;
  let count = 0;
  async function get<T>(path: string, raw = false): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort);
    const timer = setTimeout(abort, 20000);
    try {
      const response = await fetch(endpoint + path, {
        signal: controller.signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: {
          Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      remaining = response.headers.get('x-ratelimit-remaining') ?? undefined;
      if (!response.ok) throw new GitError(response.status, errorMessage(response));
      onProgress?.(++count);
      return await response.json() as T;
    } catch (e) {
      if (e instanceof GitError || signal.aborted) throw e;
      if (controller.signal.aborted) throw new Error('GitHub tardó demasiado en responder. Inténtalo de nuevo.');
      throw new Error('No se pudo leer la respuesta de GitHub. Revisa la conexión a Internet.');
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }

  async function tree(ref: string, recursive: boolean) {
    const result = await get<GitTree>(`/git/trees/${encodeURIComponent(ref)}${recursive ? '?recursive=1' : ''}`);
    if (!Array.isArray(result.tree)) throw new Error('GitHub no devolvió una estructura de carpetas válida.');
    if (result.truncated && !recursive) throw new Error('GitHub no pudo devolver un directorio completo. Divide las carpetas con demasiados archivos.');
    return result;
  }

  // HEAD follows the default branch even when it is not named main.
  let branch = c.branch || 'HEAD';
  let result: GitTree;
  try {
    result = await tree(branch, true);
  } catch (e) {
    if (c.branch || !(e instanceof GitError) || e.status !== 404) throw e;
    branch = (await get<{ default_branch: string }>('')).default_branch;
    result = await tree(branch, true);
  }
  const top = result.truncated ? await tree(result.sha || branch, false) : result;
  const roots = top.tree.filter(t => t.type === 'tree' || t.path.includes('/')).map(t => t.path.split('/')[0]);
  const rootName = detectRoot(roots, c.libraryRoot);
  const entries: Entry[] = [];
  function add(node: GitNode, path: string) {
    if (node.type === 'tree') entries.push({ path, folder: true });
    if (node.type === 'blob') entries.push({ path, size: node.size, sha: node.sha });
  }
  // A truncated recursive tree is not a complete index. Only walk subtrees of the selected root.
  async function walk(sha: string, prefix: string) {
    const subset = await tree(sha, true);
    const nodes = subset.truncated ? (await tree(sha, false)).tree : subset.tree;
    for (const node of nodes) {
      const path = prefix + node.path;
      add(node, path);
      if (subset.truncated && node.type === 'tree') await walk(node.sha, path + '/');
    }
  }
  if (result.truncated) {
    const dir = top.tree.find(t => t.path === rootName && t.type === 'tree');
    if (!dir) throw new Error(`GitHub no pudo leer el directorio ${rootName}.`);
    await walk(dir.sha, '');
  } else {
    for (const node of result.tree) {
      if (node.path.startsWith(rootName + '/')) add(node, node.path.slice(rootName.length + 1));
    }
  }
  // The tree remains authoritative, including manual additions outside the admin UI.
  // Fetch notes from the blob in this exact tree, not a potentially stale Pages deployment.
  const indexNode = top.tree.find(t => t.path === INDEX);
  let manifest: Manifest | undefined;
  let indexError: string | undefined;
  if (indexNode) {
    try {
      if (indexNode.type !== 'blob') throw new Error(indexProblem);
      const raw = await get<unknown>(`/git/blobs/${encodeURIComponent(indexNode.sha)}`, true);
      manifest = parseManifest(raw, rootName);
    } catch (e) {
      if (signal.aborted) throw e;
      indexError = e instanceof GitError ? `${e.message} No se pudo leer ${INDEX}.` : indexProblem;
    }
  }
  const data: Snapshot = { rootName, branch, entries, synced: Date.now(), remaining, revision: result.sha, manifest, indexError };
  const library = fromSnapshot(c, data);
  if (!signal.aborted) writeSetting(cacheKey(c), c.cacheMinutes > 0 ? data : null);
  return library;
}

export function publishedLibrary(config: RepoConfig, next: Library, revision: string) {
  const entries: Entry[] = [];
  for (const item of next.items.values()) {
    if (!item.path) continue;
    if (item.kind === 'folder') entries.push({ path: item.path, folder: true });
    else entries.push({ path: item.path, size: item.size, sha: item.sha });
  }
  const data: Snapshot = {
    rootName: next.root.name, entries, branch: config.branch || 'HEAD',
    synced: Date.now(), manifest: next.manifest, revision,
  };
  writeSetting(cacheKey(config), config.cacheMinutes > 0 ? data : null);
  const result = fromSnapshot(config, data);
  // Allow immediate playback while the Pages deployment is still in progress.
  for (const item of next.items.values()) {
    const saved = result.items.get(item.path);
    if (item.kind !== 'folder' && item.file && saved && saved.kind !== 'folder') saved.file = item.file;
  }
  return result;
}