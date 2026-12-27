import { configProblem } from '../config';
import type { Library, RepoConfig } from '../types';
import { cacheKey, githubLibrary, publishedLibrary } from './github';
import { encodeRepoPath } from './fileTypes';
import { INDEX, type Plan, serialize, stale } from './manifest';

type Hash = { sha: string };
type Branch = { name: string; commit: Hash & { commit: { tree: Hash } } };
type Change = { path: string; mode: '100644' | '040000'; type: 'blob' | 'tree'; content?: string; sha?: string | null };
export interface GitWriter {
  key: string;
  branch: string;
  read: (signal: AbortSignal, progress: (n: number) => void) => Promise<Library>;
  save: (lib: Library, plan: Plan, progress: (status: string) => void) => Promise<Library>;
}

function base64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}.`));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}

export class PermissionError extends Error {}

// The credential is scoped to this in-memory writer, never to the catalog, UI settings or JSON.
export async function authorizeGitHub(config: RepoConfig, token: string): Promise<GitWriter> {
  if (!window.isSecureContext) throw new Error('Usa HTTPS para conectar GitHub.');
  const issue = configProblem(config);
  if (issue) throw new Error(issue);
  if (!token || /\s/.test(token)) throw new Error('Introduce un token de acceso válido.');
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
  async function send<T>(path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<T> {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), path === '/git/blobs' ? 240000 : 30000);
    try {
      const response = await fetch(url + path, {
        method, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28',
        },
        body: body && JSON.stringify(body),
      });
      if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
        throw new Error('GitHub alcanzó su límite de solicitudes. Espera antes de volver a guardar.');
      }
      if (response.status === 401 || response.status === 403) {
        throw new PermissionError('GitHub denegó la operación. Revisa la vigencia del token y el permiso Contents: Read and write.');
      }
      if (response.status === 404) throw new PermissionError('No se pudo acceder al repositorio o a la rama con este token.');
      if (response.status === 409 || (method === 'PATCH' && response.status === 422)) {
        throw new Error('La rama cambió o está protegida. Sincroniza y comprueba los permisos antes de repetir la operación.');
      }
      if (response.status === 413) throw new Error('GitHub rechazó el archivo por su tamaño.');
      if (!response.ok) throw new Error(`GitHub no aceptó el cambio (${response.status}). Revisa los archivos y la rama.`);
      return await response.json() as T;
    } catch (e) {
      if (e instanceof TypeError || e instanceof DOMException || e instanceof SyntaxError) {
        throw new Error('No se pudo confirmar la operación con GitHub. Sincroniza antes de volver a intentarlo.');
      }
      throw e;
    } finally { clearTimeout(timeout); }
  }

  const repo = await send<{ default_branch: string; private: boolean; permissions?: { push: boolean } }>('');
  if (repo.private) throw new PermissionError('Este explorador está configurado para repositorios públicos.');
  if (repo.permissions?.push === false) throw new PermissionError('Tu cuenta no tiene permiso de escritura en este repositorio.');
  const branch = config.branch || repo.default_branch;
  if (!branch || branch.split('/').some(p => !p || /^\.+$/.test(p))) throw new Error('No se pudo determinar la rama de destino.');
  const key = cacheKey(config);

  return {
    key, branch,
    read: (signal, progress) => githubLibrary(config, signal, progress, token),
    async save(lib, plan, progress) {
      if (lib.key !== key || lib.source !== 'github' || !lib.revision) throw new Error(stale);
      progress('Comprobando la rama...');
      const head = await send<Branch>('/branches/' + encodeURIComponent(branch));
      // GET git/trees by branch can return its resolved commit ID, not the tree ID.
      const baseTree = head.commit?.commit?.tree?.sha;
      if (head.name !== branch || !head.commit?.sha || !baseTree || ![baseTree, head.commit.sha].includes(lib.revision)) throw new Error(stale);
      const prefix = lib.root.name + '/';
      const tree: Change[] = [{ path: INDEX, mode: '100644', type: 'blob', content: serialize(plan.index) }];
      if (plan.keep) tree.push({ path: prefix + plan.keep, mode: '100644', type: 'blob', content: '' });
      if (plan.removed) {
        const isDir = plan.removed.kind === 'folder';
        tree.push({ path: prefix + plan.removed.path, mode: isDir ? '040000' : '100644', type: isDir ? 'tree' : 'blob', sha: null });
      }
      let count = 0;
      for (const entry of plan.additions) {
        if (!entry.file) continue;
        progress(`Subiendo archivo ${++count} de ${plan.additions.length}...`);
        const { sha } = await send<Hash>('/git/blobs', { content: await base64(entry.file), encoding: 'base64' });
        if (!sha) throw new Error('GitHub no confirmó la subida.');
        const saved = plan.next.items.get(entry.path);
        if (saved && saved.kind !== 'folder') saved.sha = sha;
        tree.push({ path: prefix + entry.path, type: 'blob', mode: '100644', sha });
      }
      // One fast-forward commit publishes all files and their index together or neither.
      progress('Publicando en GitHub...');
      const created = await send<Hash>('/git/trees', { base_tree: baseTree, tree });
      if (!created.sha) throw new Error('GitHub no pudo crear el árbol.');
      const commit = await send<Hash>('/git/commits', {
        message: `Biblioteca Global: ${plan.label}`, tree: created.sha, parents: [head.commit.sha],
      });
      if (!commit.sha) throw new Error('GitHub no confirmó el commit.');
      const ref = await send<{ object: Hash }>('/git/refs/heads/' + encodeRepoPath(branch), { sha: commit.sha, force: false }, 'PATCH');
      if (ref.object?.sha !== commit.sha) throw new Error('No se pudo verificar la publicación. Sincroniza la biblioteca.');
      return publishedLibrary(config, plan.next, commit.sha);
    },
  };
}