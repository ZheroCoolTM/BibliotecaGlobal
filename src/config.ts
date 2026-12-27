import type { RepoConfig } from './types';

// These options can also be changed in the JSON block at the top of index.html.
// Leave owner, repo, branch and libraryRoot empty for automatic Pages detection.
export const DEFAULT_CONFIG: RepoConfig = {
  owner: 'ZheroCoolTM',
  repo: 'BibliotecaGlobal-Contenido',
  branch: 'main',
  libraryRoot: '',
  siteBase: '',
  cacheMinutes: 15,
  refreshOnStart: true,
};

export const ROOT_NAMES = ['2Biblioteca', 'Biblioteca'];
export const COVER_NAME = /^(portada|cover|folder|thumbnail|miniatura)\.(jpe?g|png|webp|avif|gif|bmp)$/i;

export function siteFromUrl(url: URL) {
  const match = /^([a-z0-9-]+)\.github\.io$/i.exec(url.hostname);
  if (!match) return null;
  const project = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] ?? '');
  return { owner: match[1], repo: !project || /^index\.html?$/i.test(project) ? url.hostname : project };
}

export function detectRoot(names: Iterable<string>, requested = '') {
  const values = new Set(names);
  const options = requested ? [requested] : ROOT_NAMES;
  const name = options.find(n => values.has(n)) ?? Array.from(values).find(n => options.some(t => n.toLowerCase() === t.toLowerCase()));
  if (!name) {
    throw new Error(`No se encontró la carpeta ${options.join(' ni ')} junto al index.html. Comprueba el nombre y la rama.`);
  }
  return name;
}

export function configProblem(c: RepoConfig) {
  if (!c.owner || !c.repo || !/^[\w-]+$/.test(c.owner) || !/^[\w.-]+$/.test(c.repo) || /^\.+$/.test(c.repo)) {
    return 'Escribe el usuario y el nombre del repositorio, sin la URL de GitHub.';
  }
  if (c.branch && (c.branch.includes('..') || /[\s~^:?*\[\\]/.test(c.branch))) return 'El nombre de la rama no es válido.';
  if (c.libraryRoot && (/[/\\]/.test(c.libraryRoot) || /^\.+$/.test(c.libraryRoot))) return 'Indica solo el nombre de la carpeta que está junto a index.html.';
  if (c.siteBase) {
    try {
      const url = new URL(c.siteBase);
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw Error();
    } catch { return 'Utiliza una URL base HTTPS sin parámetros ni credenciales.'; }
  }
  return '';
}

export function pageConfig(): RepoConfig {
  let overrides: Partial<RepoConfig> = {};
  try {
    overrides = JSON.parse(document.getElementById('configuracion')?.textContent ?? '{}');
  } catch { throw new Error('La configuración al principio de index.html no es un JSON válido.'); }
  const config = { ...DEFAULT_CONFIG, ...overrides };
  if (!config.owner && !config.repo) Object.assign(config, siteFromUrl(new URL(location.href)) ?? {});
  return config;
}

// Namespacing prevents two projects hosted on the same github.io origin from sharing settings.
function prefix() {
  if (location.protocol === 'file:') return 'biblioteca-v3:local:';
  return `biblioteca-v3:${new URL('.', location.href).pathname}:`;
}

export function readSetting<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(prefix() + key) ?? 'null') ?? fallback;
  } catch { return fallback; }
}

export function writeSetting(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(prefix() + key);
    else localStorage.setItem(prefix() + key, JSON.stringify(value));
  } catch { /* File URLs, private mode and quota limits can disable storage. */ }
}
