import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Developer-only release tool. Visitors and the person publishing a library run no commands.
process.chdir(fileURLToPath(new URL('..', import.meta.url)));

async function inventory() {
  const dirs = (await readdir('.', { withFileTypes: true })).filter(e => e.isDirectory());
  const rootName = ['2Biblioteca', 'Biblioteca'].find(name => dirs.some(dir => dir.name === name));
  const entries = [];
  async function walk(prefix) {
    const children = await readdir(`${rootName}/${prefix}`, { withFileTypes: true });
    for (const node of children.sort((a, b) => a.name.localeCompare(b.name, 'es'))) {
      const path = prefix + node.name;
      if (node.isDirectory()) {
        entries.push({ path, folder: true });
        await walk(path + '/');
      } else if (node.isFile()) {
        const resource = `${rootName}/${path}`;
        const { size } = await stat(resource);
        const entry = { path, size };
        // Browsers allow relative media URLs on file:// but block fetch for local documents.
        if (size < 524288 && /\.(txt|md|csv|pdf|doc|docx|xlsx|pptx)$/i.test(path)) {
          entry.embedded = (await readFile(resource)).toString('base64');
        }
        entries.push(entry);
      }
    }
  }
  if (rootName) await walk('');
  const stored = await readFile('biblioteca.json', 'utf8').catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  const previous = stored ? JSON.parse(stored) : undefined;
  if (previous && (previous.version !== 1 || !Array.isArray(previous.anotaciones))) {
    throw new Error('No se sobrescribirá un biblioteca.json con formato desconocido.');
  }
  const manifest = {
    version: 1, raiz: rootName, actualizado: previous?.actualizado,
    carpetas: entries.filter(e => e.folder).map(e => e.path).sort((a, b) => a.localeCompare(b, 'es')),
    archivos: entries.filter(e => !e.folder && !(e.path.split('/').pop() === '.gitkeep' && !e.size))
      .map(e => ({ ruta: e.path, tamano: e.size })).sort((a, b) => a.ruta.localeCompare(b.ruta, 'es')),
    anotaciones: previous?.anotaciones ?? [],
  };
  if (rootName && JSON.stringify(manifest) !== JSON.stringify(previous)) {
    manifest.actualizado = new Date().toISOString();
    await writeFile('biblioteca.json', JSON.stringify(manifest, null, 2) + '\n');
  }
  return JSON.stringify({ rootName, entries, manifest }).replace(/</g, '\\u003c');
}

async function pdfResource(name) {
  const content = await readFile(`node_modules/pdfjs-dist/legacy/build/${name}.min.mjs`);
  return gzipSync(content, { level: 9 }).toString('base64');
}

async function licenseText() {
  const libraries = ['react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/inter', 'fflate', 'pdfjs-dist', 'tailwindcss', 'idb', 'legacy-doc'];
  const licenses = await Promise.all(libraries.map(async name => {
    const content = await readFile(`node_modules/${name}/LICENSE`, 'utf8');
    return `${name}\n${content}`;
  }));
  return licenses.join('\n\n');
}

const [bundle, local, engine, worker, licenses] = await Promise.all([
  build({
    configFile: false, publicDir: false, base: './', plugins: [react(), tailwindcss()],
    build: {
      write: false, cssCodeSplit: false, assetsInlineLimit: () => true, target: 'es2020',
      rollupOptions: { input: 'src/main.tsx', output: { format: 'iife', inlineDynamicImports: true } },
    },
  }),
  inventory(), pdfResource('pdf'), pdfResource('pdf.worker'), licenseText(),
]);

const js = bundle.output.find(item => item.type === 'chunk' && item.isEntry).code;
const css = bundle.output.find(item => item.fileName.endsWith('.css')).source;
const favicon = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="#6c45eb" d="M2 23l18 8 18-8v6L20 38 2 29Z"/><path fill="#8059f6" d="M2 14l18 8 18-8v6L20 29 2 20Z"/><path fill="#ab8dff" d="M2 10L20 1l18 9-18 9Z"/></svg>`);
const html = `<!doctype html>
<html lang="es" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Biblioteca Global</title>
  <meta name="description" content="Explora y reproduce los archivos de tu biblioteca multimedia.">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${favicon}">
  <!-- Configuración opcional. Deja los campos vacíos para la detección automática de GitHub Pages. -->
  <script id="configuracion" type="application/json">
  {
    "owner": "",
    "repo": "",
    "branch": "",
    "libraryRoot": "",
    "siteBase": "",
    "cacheMinutes": 15,
    "refreshOnStart": true
  }
  </script>
  <!-- Aplicación estática. No hay módulos de TypeScript ni dependencias externas. -->
  <style>${css}</style>
</head>
<body>
  <div id="root"><noscript>Activa JavaScript en el navegador para usar Biblioteca Global.</noscript></div>
  <script id="indice-local" type="application/json">${local}</script>
  <script id="pdfjs" type="application/octet-stream">${engine}</script>
  <script id="pdfworker" type="application/octet-stream">${worker}</script>
  <script id="licencias" type="text/plain">${licenses}</script>
  <!-- Solo Vite proporciona esta lista. La web publicada utiliza GitHub, y file: el inventario local o el selector de carpetas. -->
  <script type="module">
    if (import.meta.env) {
      window.bibliotecaVite = import.meta.glob(['./2Biblioteca/**/*', './Biblioteca/**/*'], {
        eager: true, query: '?url&no-inline', import: 'default'
      });
    }
  </script>
  <script>${js.replace(/<(\/script|!--)/gi, '\\x3c$1')}</script>
</body>
</html>
`;
await writeFile('index.html', html);
console.log(`index.html listo: ${(Buffer.byteLength(html) / 1024).toFixed(0)} KiB.`);