const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { chromium, firefox } = require('playwright');
const { zipSync, strToU8 } = require('fflate');

let browser, extracted, entry;
before(async () => {
  extracted = await fs.mkdtemp(path.join(os.tmpdir(), 'Biblioteca global ñ '));
  await fs.copyFile('index.html', path.join(extracted, 'index.html'));
  await fs.cp('2Biblioteca', path.join(extracted, '2Biblioteca'), { recursive: true });
  entry = pathToFileURL(path.join(extracted, 'index.html')).href;
  // Headless Linux may default to POSIX, which cannot address accented local paths.
  const engine = process.env.BROWSER === 'firefox' ? firefox : chromium;
  browser = await engine.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });
});
after(async () => {
  await browser?.close();
  if (extracted) await fs.rm(extracted, { force: true, recursive: true });
});

const button = (p, name) => p.getByRole('button', { name, exact: true });
const open = (p, name) => button(p, 'Abrir ' + name).click();
async function pageFor(t, online = false, width = 1366) {
  const p = await browser.newPage({ locale: 'es-ES', offline: !online, viewport: { width, height: 820 } });
  const errors = [];
  p.setDefaultTimeout(7500);
  p.on('pageerror', e => errors.push(e.message));
  p.on('download', () => errors.push('Descarga inesperada'));
  if (!online) p.on('request', req => { if (/^https?:/.test(req.url())) errors.push('Recurso externo al abrir en local'); });
  t.after(async () => {
    assert.equal(await p.locator('a[download], iframe, a[target="_blank"]').count(), 0);
    await p.close();
    assert.deepEqual(errors, []);
  });
  if (!online) await p.goto(entry);
  return p;
}

test('Doble clic sin servidor: solo el index y el directorio físico, sin conexión', async t => {
  const p = await pageFor(t);
  await p.locator('.folder-card').first().waitFor();
  const children = await fs.readdir('2Biblioteca', { withFileTypes: true });
  const dirs = children.filter(f => f.isDirectory()).map(f => f.name);
  assert.deepEqual((await p.locator('.tree-label').allTextContents()).sort(), dirs.sort());
  assert.equal(await p.locator('.file-card').count(), children.length - dirs.length);
  assert.equal(await p.locator('#boot-loader, script[src]').count(), 0);
  await button(p, 'Expandir Imágenes').click();
  await button(p, 'Montañas').click();
  await open(p, 'Lagos');
  assert.deepEqual(await p.locator('.breadcrumbs button').allTextContents(), ['Mi biblioteca', 'Imágenes', 'Montañas', 'Lagos']);
  await button(p, 'Atrás').click();
  assert.equal(await p.locator('h1').innerText(), 'Montañas');
  await button(p, 'Adelante').click();
  await open(p, 'Auronzo.jpg');
  await p.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth > 0);
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('dialog h2').innerText(), 'Tre Cime.jpg');
  await p.keyboard.press('Escape');
  await p.locator('.breadcrumbs button').first().click();
  await button(p, 'Contraer panel lateral').click();
  await button(p, 'Mostrar panel lateral').click();
  await p.locator('.tree-label').first().waitFor();
});

test('Video y audio se reproducen, PDF multipágina con zoom y texto sin enlaces externos', async t => {
  const p = await pageFor(t);
  for (const [name, element] of [['Costa salvaje.webm', 'video'], ['Ecos nocturnos.mp3', 'audio']]) {
    await open(p, name);
    const media = p.locator(`dialog ${element}`);
    await media.evaluate(async el => { el.muted = true; await el.play(); });
    await p.waitForFunction(tag => document.querySelector(`dialog ${tag}`)?.currentTime > 0, element);
    const result = await media.evaluate(el => {
      el.pause();
      return [el.paused, el.duration > 0, el.controls, el.getAttribute('controlslist').includes('nodownload'), !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))];
    });
    assert.deepEqual(result, [true, true, true, true, true]);
    await button(p, 'Cerrar visor').click();
  }
  await open(p, 'Guía de fotografía.pdf');
  await p.waitForFunction(() => document.querySelector('dialog canvas')?.width > 900);
  assert.equal(await p.locator('dialog canvas').count(), 5);
  await button(p, 'Ampliar').click();
  assert.equal(await p.locator('.zoom-reset').innerText(), '120%');
  await p.locator('dialog canvas').last().scrollIntoViewIfNeeded();
  await p.waitForFunction(() => document.querySelector('.pdf-page:last-child canvas').width > 900);
  await p.keyboard.press('Escape');
  await open(p, 'Documentos');
  await open(p, 'Notas');
  await open(p, 'Formatos multimedia.txt');
  await p.getByText('FORMATOS Y COMPATIBILIDAD', { exact: false }).waitFor();
});

test('Búsqueda, favoritos, tipo de archivo, vista, tema y persistencia', async t => {
  const p = await pageFor(t);
  await p.keyboard.press('Control+k');
  await p.getByRole('searchbox').fill('musica');
  assert.deepEqual(await p.locator('.item-name').allTextContents(), ['Música']);
  await button(p, 'Limpiar búsqueda').click();
  await button(p, 'Opciones de Videos').click();
  await button(p, 'Añadir a favoritos').click();
  await button(p, 'Favoritos').click();
  assert.deepEqual(await p.locator('.item-name').allTextContents(), ['Videos']);
  await button(p, 'Mi biblioteca').click();
  await button(p, 'Filtrar por tipo').click();
  await p.locator('.popover').getByText('Audio').click();
  assert.deepEqual(await p.locator('.item-name').allTextContents(), ['Ecos nocturnos.mp3']);
  await button(p, 'Personalizar apariencia').click();
  await button(p, 'Claro').click();
  await p.getByLabel('Color HEX').fill('#f0cf00');
  await button(p, 'Pequeño').click();
  await p.keyboard.press('Escape');
  await button(p, 'Vista de lista').click();
  await p.reload();
  await p.locator('.view-list').waitFor();
  assert.deepEqual(await p.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.size, document.documentElement.style.getPropertyValue('--accent')]), ['light', 'compact', '#f0cf00']);
  await button(p, 'Favoritos').click();
  assert.deepEqual(await p.locator('.item-name').allTextContents(), ['Videos']);
});

test('Selección local real: directorios nuevos, acentos, Office y formatos no compatibles', async t => {
  const p = await pageFor(t);
  const project = path.join(extracted, 'Otra biblioteca');
  const folder = path.join(project, '2Biblioteca', 'Día #3', 'Área & río');
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(project, 'Fuera.txt'), 'No mostrar');
  await fs.writeFile(path.join(folder, 'Día de lluvia.txt'), 'Hola desde el disco');
  await fs.writeFile(path.join(folder, 'datos.bin'), Buffer.from([12, 26, 1]));
  await fs.writeFile(path.join(folder, 'Texto.docx'), zipSync({ 'word/document.xml': strToU8('<w:document xmlns:w="urn:word"><w:p><w:t>Nota de prueba</w:t></w:p></w:document>') }));
  await p.locator('input[type="file"]').setInputFiles(project);
  await button(p, 'Día #3').waitFor();
  assert.deepEqual(await p.locator('.item-name').allTextContents(), ['Día #3']);
  await open(p, 'Día #3');
  await open(p, 'Área & río');
  await open(p, 'Día de lluvia.txt');
  await p.getByText('Hola desde el disco').waitFor();
  await button(p, 'Cerrar visor').click();
  await open(p, 'datos.bin');
  await p.getByText(/No hay un visor compatible/).waitFor();
  await p.keyboard.press('Escape');
  await open(p, 'Texto.docx');
  await p.getByText('Nota de prueba').waitFor();
  await p.keyboard.press('Escape');
  await fs.writeFile(path.join(folder, 'Nueva.txt'), 'Nueva entrada');
  await p.locator('input[type="file"]').setInputFiles(path.join(project, '2Biblioteca'));
  await button(p, 'Abrir Nueva.txt').waitFor();
});

test('El botón de sincronización reutiliza un directorio local ya autorizado', async t => {
  const p = await pageFor(t);
  await p.evaluate(() => {
    window.readCount = 0;
    window.pickCount = 0;
    window.showDirectoryPicker = async () => {
      window.pickCount++;
      return { name: '2Biblioteca', kind: 'directory', async *values() {
        const name = `Nivel ${++window.readCount}`;
        yield { name, kind: 'directory', async *values() {
          yield { kind: 'file', name: 'Día.txt', getFile: async () => new File(['Lunes'], 'Día.txt', { type: 'text/plain' }) };
        } };
      } };
    };
  });
  await button(p, 'Sincronizar').click();
  await button(p, 'Elegir carpeta').click();
  await open(p, 'Nivel 1');
  await button(p, 'Abrir Día.txt').waitFor();
  await button(p, 'Sincronizar').click();
  await button(p, 'Abrir Nivel 2').waitFor();
  assert.equal(await p.evaluate(() => window.pickCount), 1);
  assert.equal(await button(p, 'Nivel 1').count(), 0);
});

const response = (json, status = 200, headers = {}) => ({ status, json, headers: {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-RateLimit-Remaining', ...headers,
} });
const directory = path => ({ type: 'tree', path, sha: 'abc123' });
const file = path => ({ type: 'blob', path, size: 17, sha: 'cc10' });

test('Pages de proyecto: autodetección, ruta relativa real, sincronización y error de cuota sin datos ficticios', async t => {
  const p = await pageFor(t, true);
  let calls = 0;
  let readUrl = '';
  const paths = [directory('src'), directory('2Biblioteca'), directory('2Biblioteca/Estación #1'), file('Fuera.txt'),
    file('2Biblioteca/Raíz.txt'), file('2Biblioteca/Estación #1/niño & sol?.txt'), directory('2Biblioteca2/No mostrar')];
  await p.route('https://lectora.github.io/MiArchivo/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/MiArchivo/') return route.fulfill({ path: 'index.html' });
    readUrl = url.pathname;
    return route.fulfill({ body: 'Texto de GitHub Pages', contentType: 'text/plain' });
  });
  await p.route('https://api.github.com/**', route => {
    assert.equal(route.request().url(), 'https://api.github.com/repos/lectora/MiArchivo/git/trees/HEAD?recursive=1');
    if (++calls === 3) return route.fulfill(response({}, 403, { 'X-RateLimit-Remaining': '0' }));
    return route.fulfill(response({ tree: paths, truncated: false }));
  });
  await p.goto('https://lectora.github.io/MiArchivo/');
  await button(p, 'Estación #1').waitFor();
  assert.deepEqual(await p.locator('.item-name').allTextContents(), ['Estación #1', 'Raíz.txt']);
  await open(p, 'Estación #1');
  await open(p, 'niño & sol?.txt');
  await p.getByText('Texto de GitHub Pages').waitFor();
  assert.equal(readUrl, '/MiArchivo/2Biblioteca/Estaci%C3%B3n%20%231/ni%C3%B1o%20%26%20sol%3F.txt');
  await p.keyboard.press('Escape');
  paths.push(directory('2Biblioteca/Novedades'), file('2Biblioteca/Novedades/nuevo.md'));
  await button(p, 'Sincronizar').click();
  await button(p, 'Novedades').click();
  await button(p, 'Abrir nuevo.md').waitFor();
  await button(p, 'Sincronizar').click();
  await p.getByText(/límite de consultas/).waitFor();
  assert.equal(await button(p, 'Abrir nuevo.md').count(), 1);
  assert.equal(calls, 3);
  paths.push(directory('2Biblioteca/Otra carpeta'));
  await p.reload();
  await button(p, 'Otra carpeta').waitFor();
  assert.equal(calls, 4);
  assert.equal(await p.locator('h1').innerText(), 'Novedades');
});

test('Pages de usuario: reconoce Biblioteca, árbol truncado y raíz ausente', async t => {
  const p = await pageFor(t, true);
  let missing = false;
  const calls = [];
  await p.route('https://ejemplo.github.io/index.html', route => route.fulfill({ path: 'index.html' }));
  await p.route('https://api.github.com/**', route => {
    const url = route.request().url();
    calls.push(url);
    if (missing) return route.fulfill(response({ tree: [directory('site')], truncated: false }));
    if (url.endsWith('/root')) return route.fulfill(response({ tree: [directory('Biblioteca')], truncated: false }));
    if (url.endsWith('/abc123?recursive=1')) return route.fulfill(response({ tree: [file('Una/Dos/Tres/Cuatro/Cinco.md')], truncated: false }));
    return route.fulfill(response({ tree: [], sha: 'root', truncated: true }));
  });
  await p.goto('https://ejemplo.github.io/index.html');
  await button(p, 'Una').waitFor();
  assert.equal(calls[0], 'https://api.github.com/repos/ejemplo/ejemplo.github.io/git/trees/HEAD?recursive=1');
  assert.equal(calls.length, 3);
  for (const name of ['Una', 'Dos', 'Tres', 'Cuatro']) await open(p, name);
  await button(p, 'Abrir Cinco.md').waitFor();
  missing = true;
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByText(/No se encontró la carpeta/).waitFor();
  assert.equal(await p.locator('.item-card').count(), 0);
});

test('Móvil: navegación lateral y cuadrícula sin desbordamiento horizontal', async t => {
  const p = await pageFor(t, false, 390);
  await p.locator('.folder-card').first().waitFor();
  await button(p, 'Abrir panel lateral').click();
  await button(p, 'Proyectos').click();
  await open(p, 'Diario de viaje');
  assert.equal(await p.locator('h1').innerText(), 'Diario de viaje');
  assert.equal(await p.locator('.main-scroll').evaluate(node => node.scrollWidth), 390);
});

test('Conexión manual en un dominio personalizado, caché y actualización sin límite de mil archivos', async t => {
  const p = await pageFor(t, true);
  let queries = 0;
  await p.route('https://sitio.test/**', route => route.request().resourceType() === 'document'
    ? route.fulfill({ path: 'index.html' }) : route.fulfill({ status: 404 }));
  await p.route('https://api.github.com/**', route => {
    assert.equal(route.request().url(), 'https://api.github.com/repos/ana/fotos/git/trees/publicacion?recursive=1');
    queries++;
    const tree = Array.from({ length: 1001 }, (_, i) => file(`Mis fotos/Paisajes/Toma ${i + 1}.txt`));
    if (queries > 1) tree.push(file('Mis fotos/Retratos/Apunte.txt'));
    return route.fulfill(response({ tree, truncated: false }));
  });
  await p.goto('https://sitio.test/');
  await button(p, 'Configuración').click();
  const dialog = p.locator('dialog');
  await dialog.getByLabel('Usuario u organización').fill('ana');
  await dialog.getByLabel('Repositorio', { exact: true }).fill('fotos');
  await dialog.getByLabel('Carpeta raíz').fill('Mis fotos');
  await dialog.getByLabel('Rama').fill('publicacion');
  await dialog.locator('summary').click();
  await dialog.locator('input[type=checkbox]').uncheck();
  await button(p, 'Guardar y sincronizar').click();
  await button(p, 'Paisajes').waitFor();
  await p.reload();
  await button(p, 'Paisajes').waitFor();
  await p.getByRole('searchbox').fill('Toma 1001');
  await button(p, 'Abrir Toma 1001.txt').waitFor();
  assert.equal(queries, 1);
  await button(p, 'Sincronizar').click();
  await button(p, 'Retratos').waitFor();
  assert.equal(queries, 2);
});