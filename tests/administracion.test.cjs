const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium, firefox } = require('playwright');
const textToDoc = require('legacy-doc/src/textToDoc.js');

// Supply the password outside the working tree. No live repository credentials are used.
const password = process.env.BIBLIOTECA_ADMIN_PASSWORD;
const adminTest = password ? test : test.skip;
let browser;
before(async () => {
  const engine = process.env.BROWSER === 'firefox' ? firefox : chromium;
  browser = await engine.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });
});
after(async () => browser?.close());

const entry = pathToFileURL(path.resolve('index.html')).href;
const button = (el, name) => el.getByRole('button', { name, exact: true });
const click = (el, name) => button(el, name).click();
const dialog = p => p.locator('dialog[open]');
const bar = p => p.locator('.admin-bar');
const open = (p, name) => click(p, `Abrir ${name}`);
const textFile = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
const adminFields = async (p, user, value) => {
  await dialog(p).getByLabel('Usuario', { exact: true }).fill(user);
  await dialog(p).getByLabel('Contraseña', { exact: true }).fill(value);
  await click(dialog(p), 'Iniciar sesión');
};

async function page(t, offline = true, mobile = false) {
  const p = await browser.newPage({ locale: 'es-ES', offline, viewport: { width: mobile ? 390 : 1300, height: 810 } });
  p.setDefaultTimeout(9000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('download', () => errors.push('Descarga inesperada'));
  if (offline) p.on('request', req => { if (/^https?:/.test(req.url())) errors.push('No se permiten peticiones externas en esta prueba'); });
  t.after(async () => {
    const values = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    if (password) assert.ok(!values.includes(password), 'La contraseña no debe persistir');
    assert.equal(values.includes('un-token-simulado'), false);
    assert.deepEqual(errors, []);
    await p.close();
  });
  if (offline) await p.goto(entry);
  return p;
}

async function login(p) {
  await click(p, 'Configuración y modo admin');
  await adminFields(p, 'Zhero', password);
  await bar(p).waitFor();
}

async function createFolder(p, name, expected = true) {
  await click(bar(p), 'Nueva carpeta');
  await dialog(p).getByLabel('Nombre de la carpeta').fill(name);
  await click(dialog(p), 'Crear carpeta');
  if (expected) await dialog(p).waitFor({ state: 'hidden' });
}

async function upload(p, files, destination, expected = true) {
  await click(bar(p), 'Subir archivos');
  if (destination !== undefined) assert.equal(await dialog(p).locator('select').inputValue(), destination);
  await dialog(p).locator('input[type=file]').setInputFiles(files);
  await click(dialog(p), 'Subir archivos');
  if (expected) await dialog(p).waitFor({ state: 'hidden' });
}

async function remove(p, name) {
  await click(p, `Opciones de ${name}`);
  await click(p.locator('.popover'), 'Eliminar');
  await click(dialog(p), 'Eliminar');
  await dialog(p).waitFor({ state: 'hidden' });
}

async function indexView(p) {
  await click(bar(p), 'Opciones de administrador');
  await click(dialog(p), 'biblioteca.json');
  const data = JSON.parse(await dialog(p).locator('pre').textContent());
  await p.keyboard.press('Escape');
  return data;
}

async function addNote(p, title) {
  await click(bar(p), 'Anotaciones');
  await click(bar(p), 'Nueva anotación');
  await dialog(p).getByLabel('Título', { exact: true }).fill(title);
  await dialog(p).getByLabel('Anotación', { exact: true }).fill('Próximamente: nuevos archivos de audio.');
  await click(dialog(p), 'Guardar anotación');
  await p.getByRole('heading', { name: title }).waitFor();
}

test('El índice de distribución contiene solo rutas y tamaños de los archivos físicos', async () => {
  const json = await fs.readFile('biblioteca.json', 'utf8');
  const manifest = JSON.parse(json);
  const files = await fs.readdir(manifest.raiz, { recursive: true, withFileTypes: true });
  const rel = f => path.relative(manifest.raiz, path.join(f.parentPath, f.name)).split(path.sep).join('/');
  assert.deepEqual(manifest.carpetas.sort(), files.filter(f => f.isDirectory()).map(rel).sort());
  assert.deepEqual(manifest.archivos.map(row => row.ruta).sort(), files.filter(f => f.isFile() && f.name !== '.gitkeep').map(rel).sort());
  for (const row of manifest.archivos) assert.equal((await fs.stat(path.join(manifest.raiz, row.ruta))).size, row.tamano);
  if (password) {
    assert.ok(!json.includes(password));
    assert.ok(!(await fs.readFile('index.html', 'utf8')).includes(password));
  }
});

test('El visitante no tiene controles de escritura y se rechazan credenciales incorrectas', async t => {
  const p = await page(t);
  assert.equal(await bar(p).count(), 0);
  await click(p, 'Opciones de Imágenes');
  assert.equal(await button(p, 'Eliminar').count(), 0);
  await p.keyboard.press('Escape');
  await click(p, 'Configuración');
  await click(dialog(p), 'Modo admin');
  await adminFields(p, 'Zhero', 'incorrecta');
  await p.getByText('Usuario o contraseña incorrectos.').waitFor();
  assert.equal(await p.locator('#admin-password').inputValue(), '');
  assert.equal(await bar(p).count(), 0);
});

adminTest('Sin conexión: subdirectorios, colisiones, archivos Word, PDF y multimedia persisten tras recargar', async t => {
  const p = await page(t);
  await login(p);
  await createFolder(p, '../fuera', false);
  await dialog(p).getByRole('alert').waitFor();
  await p.keyboard.press('Escape');
  await createFolder(p, 'Cámara/Vídeos 2027');
  await createFolder(p, 'cámara', false);
  await p.getByText(/Ya existe/).waitFor();
  await click(dialog(p), 'Cancelar');
  await open(p, 'Cámara');
  await open(p, 'Vídeos 2027');
  const doc = { name: 'Guía.doc', mimeType: 'application/msword', buffer: Buffer.from(textToDoc('Prueba de Word: áéíóú y ñ')) };
  await upload(p, [doc, textFile('Uno.txt', 'Documento de prueba')], 'Cámara/Vídeos 2027');
  await upload(p, [textFile('Dos.txt', 'No se debe guardar'), textFile('Uno.txt', 'No reemplazar')], 'Cámara/Vídeos 2027', false);
  await dialog(p).getByRole('alert').waitFor();
  await click(dialog(p), 'Cancelar');
  await upload(p, ['2Biblioteca/Guía de fotografía.pdf', '2Biblioteca/Costa salvaje.webm', '2Biblioteca/Ecos nocturnos.mp3']);
  const data = await indexView(p);
  assert.ok(data.carpetas.includes('Cámara/Vídeos 2027'));
  assert.equal(data.archivos.filter(f => f.ruta.startsWith('Cámara/Vídeos 2027/')).length, 5);
  await p.reload();
  await p.getByText('Copia del navegador', { exact: true }).waitFor();
  assert.equal(await bar(p).count(), 0);
  await click(p.locator('.main-nav'), 'Mi biblioteca');
  await open(p, 'Cámara');
  await open(p, 'Vídeos 2027');
  await open(p, 'Guía.doc');
  await p.getByText(/Prueba de Word: áéíóú y ñ/).waitFor();
  await p.keyboard.press('Escape');
  await open(p, 'Uno.txt');
  assert.equal(await dialog(p).locator('pre').innerText(), 'Documento de prueba');
  await p.keyboard.press('Escape');
  await open(p, 'Guía de fotografía.pdf');
  await p.waitForFunction(() => document.querySelector('dialog canvas')?.width > 900);
  await p.keyboard.press('Escape');
  for (const [name, tag] of [['Costa salvaje.webm', 'video'], ['Ecos nocturnos.mp3', 'audio']]) {
    await open(p, name);
    await p.locator(`dialog ${tag}`).evaluate(async el => { el.muted = true; await el.play(); });
    await p.waitForFunction(type => document.querySelector(`dialog ${type}`)?.currentTime > 0, tag);
    await p.keyboard.press('Escape');
  }
  await login(p);
  await remove(p, 'Guía.doc');
  await click(bar(p), 'Eliminar carpeta actual');
  await click(dialog(p), 'Cancelar');
  await button(p, 'Abrir Uno.txt').waitFor();
  await click(p.locator('.main-nav'), 'Mi biblioteca');
  await remove(p, 'Cámara');
  const updated = await indexView(p);
  assert.equal(updated.carpetas.some(f => f.startsWith('Cámara')), false);
  assert.equal(updated.archivos.some(f => f.ruta.startsWith('Cámara/')), false);
});

adminTest('Anotaciones en móvil: crear, editar, leer sin permisos y borrar', async t => {
  const p = await page(t, true, true);
  await login(p);
  await addNote(p, 'Biblioteca de audio');
  await click(p, 'Editar Biblioteca de audio');
  await dialog(p).getByLabel('Estado').selectOption('en-curso');
  await click(dialog(p), 'Guardar anotación');
  await p.getByText('En curso', { exact: true }).waitFor();
  const data = await indexView(p);
  assert.equal(data.anotaciones[0].estado, 'en-curso');
  await click(bar(p), 'Cerrar sesión');
  assert.equal(await button(p, 'Nueva anotación').count(), 0);
  assert.equal(await p.locator('.main-scroll').evaluate(el => el.scrollWidth === el.clientWidth), true);
  await p.reload();
  await click(p, 'Abrir panel lateral');
  await click(p, 'Actualizaciones');
  await p.getByText('Biblioteca de audio').waitFor();
  await login(p);
  await click(p, 'Eliminar Biblioteca de audio');
  await click(dialog(p), 'Eliminar');
  await p.getByText('Aún no hay anotaciones').waitFor();
  assert.equal((await indexView(p)).anotaciones.length, 0);
});

// Use the browser's native filesystem handles. Only the OS folder-picker UI is substituted.
adminTest('Proyecto autorizado: escribe en los directorios y en biblioteca.json, protege la raíz y detecta cambios externos', async t => {
  const p = await page(t, false);
  await p.route('https://archivo.test/**', route => route.request().resourceType() === 'document'
    ? route.fulfill({ path: 'index.html' }) : route.fulfill({ status: 404 }));
  await p.goto('https://archivo.test/');
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await root.getFileHandle('index.html', { create: true });
    const content = await root.getDirectoryHandle('2Biblioteca', { create: true });
    await content.getFileHandle('Mantener.txt', { create: true });
    window.showDirectoryPicker = async options => {
      if (options.mode !== 'readwrite') throw new Error('Falta permiso de escritura');
      return root;
    };
  });
  await login(p);
  await click(bar(p), 'Vincular proyecto');
  await dialog(p).getByLabel(/Recordar el proyecto/).check();
  await click(dialog(p), 'Vincular proyecto');
  await button(p, 'Abrir Mantener.txt').waitFor();
  await createFolder(p, 'Música/Piano');
  const diskJson = () => p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle('biblioteca.json')).getFile();
    return JSON.parse(await file.text());
  });
  assert.deepEqual((await diskJson()).carpetas, ['Música', 'Música/Piano']);
  await open(p, 'Música');
  await open(p, 'Piano');
  await upload(p, [textFile('Canción.txt', 'Contenido real')], 'Música/Piano');
  const saved = await p.evaluate(async () => {
    let dir = await navigator.storage.getDirectory();
    for (const name of ['2Biblioteca', 'Música', 'Piano']) dir = await dir.getDirectoryHandle(name);
    return (await (await dir.getFileHandle('Canción.txt')).getFile()).text();
  });
  assert.equal(saved, 'Contenido real');
  await addNote(p, 'Más conciertos');
  const index = await diskJson();
  assert.equal(index.anotaciones[0].titulo, 'Más conciertos');
  assert.ok(index.archivos.some(f => f.ruta === 'Música/Piano/Canción.txt'));
  await click(p, 'Mi biblioteca');
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('2Biblioteca');
    await dir.getFileHandle('Cambio externo.txt', { create: true });
  });
  await createFolder(p, 'No debe quedar', false);
  await p.getByText(/biblioteca cambió/).waitFor();
  await click(dialog(p), 'Cancelar');
  await click(p, 'Sincronizar');
  await button(p, 'Abrir Cambio externo.txt').waitFor();
  await remove(p, 'Música');
  assert.deepEqual((await diskJson()).carpetas, []);
  assert.equal((await diskJson()).archivos.length, 2);
  assert.deepEqual(await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const items = [];
    for await (const name of (await root.getDirectoryHandle('2Biblioteca')).keys()) items.push(name);
    return items.sort();
  }), ['Cambio externo.txt', 'Mantener.txt']);
  await p.reload();
  const reopen = p.locator('.reopen-project button:enabled').filter({ hasText: 'Volver a abrir' });
  await reopen.or(button(p, 'Abrir Mantener.txt')).first().waitFor();
  if (await reopen.isVisible()) await reopen.click();
  await button(p, 'Abrir Mantener.txt').waitFor();
  await click(p, 'Actualizaciones');
  await p.getByText('Más conciertos').waitFor();
  assert.equal(await bar(p).count(), 0);
  await click(p, 'Origen de la biblioteca');
  await click(dialog(p), 'Olvidar proyecto y volver al sitio');
  await dialog(p).waitFor({ state: 'hidden' });
  await p.reload();
  await button(p, 'Abrir Imágenes').waitFor();
  assert.equal(await button(p, 'Abrir Mantener.txt').count(), 0);
});

test('Pages con la API sin cuota: el índice publicado sigue disponible para consulta', async t => {
  const p = await page(t, false);
  const json = {
    version: 1, raiz: '2Biblioteca', actualizado: new Date().toISOString(),
    carpetas: ['Publicaciones'], archivos: [{ ruta: 'Publicaciones/Primera.txt', tamano: 4 }],
    anotaciones: [{ id: 'a', titulo: 'Nuevo horario', texto: 'Mañana', fecha: new Date().toISOString(), estado: 'pendiente' }],
  };
  await p.route('https://archivo.github.io/coleccion/**', route => {
    if (route.request().resourceType() === 'document') return route.fulfill({ path: 'index.html' });
    if (route.request().url().endsWith('/biblioteca.json')) return route.fulfill({ json });
    return route.fulfill({ body: 'Hola', contentType: 'text/plain' });
  });
  await p.route('https://api.github.com/**', route => route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' }, json: {} }));
  await p.goto('https://archivo.github.io/coleccion/');
  await p.getByText(/Se muestra el índice publicado/).waitFor();
  await open(p, 'Publicaciones');
  await open(p, 'Primera.txt');
  await p.getByText('Hola').waitFor();
  await p.keyboard.press('Escape');
  await click(p, 'Actualizaciones');
  await p.getByRole('heading', { name: 'Nuevo horario' }).waitFor();
  assert.equal(await bar(p).count(), 0);
});

adminTest('GitHub Pages: publica árbol, archivos e índice en un commit, verifica conflictos y no persiste el token', async t => {
  const p = await page(t, false);
  const api = 'https://api.github.com/repos/archivo/coleccion';
  const token = 'un-token-simulado';
  const commits = [];
  const trees = [];
  const blobs = [];
  const updates = [];
  const access = [];
  let revision = 0;
  let conflict = false;
  let manifest;
  const publicTree = () => {
    const tree = [{ type: 'tree', path: '2Biblioteca', sha: 'library' }, { type: 'blob', path: 'index.html', sha: 'ignored' }];
    if (manifest) {
      tree.push({ type: 'blob', path: 'biblioteca.json', sha: 'index-' + revision });
      for (const path of manifest.carpetas) tree.push({ type: 'tree', path: `2Biblioteca/${path}`, sha: 'dir' });
      for (const f of manifest.archivos) tree.push({ type: 'blob', path: `2Biblioteca/${f.ruta}`, sha: 'file', size: f.tamano });
    } else tree.push({ type: 'blob', path: '2Biblioteca/.gitkeep', sha: 'keep', size: 0 });
    return { sha: 'commit-' + revision, truncated: false, tree };
  };
  await p.route('https://archivo.github.io/coleccion/**', async route => {
    const req = route.request();
    if (req.headers().authorization) access.push('leak');
    if (req.resourceType() === 'document') return route.fulfill({ path: 'index.html' });
    return route.fulfill({ body: 'Nota remota' });
  });
  await p.route('https://api.github.com/**', async route => {
    const req = route.request();
    const endpoint = req.url().slice(api.length);
    const auth = req.headers().authorization;
    const respond = (json, status = 200) => route.fulfill({ status, json, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (!req.url().startsWith(api)) return respond({}, 404);
    if (endpoint === '/git/trees/HEAD?recursive=1') return respond(publicTree());
    if (endpoint === '/git/blobs/index-' + revision) return respond(manifest);
    if (auth !== 'Bearer ' + token) return respond({}, 401);
    access.push(req.method() + ' ' + endpoint);
    if (endpoint === '') return respond({ default_branch: 'main', permissions: { push: true } });
    if (endpoint === '/branches/main') return respond({ name: 'main', commit: {
      sha: conflict ? 'otro' : `commit-${revision}`, commit: { tree: { sha: conflict ? 'conflicto' : `tree-${revision}` } },
    } });
    if (endpoint === '/git/blobs') {
      blobs.push(req.postDataJSON());
      return respond({ sha: 'new-blob' }, 201);
    }
    if (endpoint === '/git/trees') {
      trees.push(req.postDataJSON());
      return respond({ sha: `tree-${revision + 1}` }, 201);
    }
    if (endpoint === '/git/commits') {
      commits.push(req.postDataJSON());
      return respond({ sha: `commit-${revision + 1}` }, 201);
    }
    if (endpoint === '/git/refs/heads/main' && req.method() === 'PATCH') {
      updates.push(req.postDataJSON());
      manifest = JSON.parse(trees.at(-1).tree.find(item => item.path === 'biblioteca.json').content);
      revision++;
      return respond({ object: { sha: `commit-${revision}` } });
    }
    return respond({}, 400);
  });
  await p.goto('https://archivo.github.io/coleccion/');
  await p.getByText('archivo/coleccion', { exact: true }).waitFor();
  await login(p);
  await dialog(p).getByLabel('Token de GitHub').fill('token-no-válido');
  await click(dialog(p), 'Autorizar GitHub');
  await dialog(p).getByRole('alert').waitFor();
  assert.equal(revision, 0);
  await dialog(p).getByLabel('Token de GitHub').fill(token);
  await click(dialog(p), 'Autorizar GitHub');
  await dialog(p).waitFor({ state: 'hidden' });
  await createFolder(p, 'Recursos/Ensayos');
  assert.deepEqual(manifest.carpetas, ['Recursos', 'Recursos/Ensayos']);
  assert.equal(trees[0].tree[1].path, '2Biblioteca/Recursos/Ensayos/.gitkeep');
  await open(p, 'Recursos');
  await open(p, 'Ensayos');
  await upload(p, [textFile('Notas #1.txt', 'Nota remota')], 'Recursos/Ensayos');
  assert.deepEqual(blobs, [{ content: Buffer.from('Nota remota').toString('base64'), encoding: 'base64' }]);
  assert.equal(trees[1].tree[1].path, '2Biblioteca/Recursos/Ensayos/Notas #1.txt');
  assert.deepEqual(manifest.archivos, [{ ruta: 'Recursos/Ensayos/Notas #1.txt', tamano: 11 }]);
  await open(p, 'Notas #1.txt');
  await p.getByText('Nota remota').waitFor();
  await p.keyboard.press('Escape');
  await addNote(p, 'Calendario de ensayos');
  assert.equal(manifest.anotaciones.length, 1);
  await click(p, 'Mi biblioteca');
  await remove(p, 'Recursos');
  assert.equal(manifest.archivos.length, 0);
  assert.equal(manifest.carpetas.length, 0);
  assert.deepEqual(trees[3].tree.find(e => e.path === '2Biblioteca/Recursos'), { path: '2Biblioteca/Recursos', mode: '040000', type: 'tree', sha: null });
  conflict = true;
  await createFolder(p, 'Sin publicar', false);
  await p.getByText(/biblioteca cambió/).waitFor();
  assert.equal(trees.length, 4);
  assert.equal(revision, 4);
  for (const [i, commit] of commits.entries()) {
    assert.equal(trees[i].base_tree, `tree-${i}`);
    assert.equal(commit.tree, `tree-${i + 1}`);
    assert.deepEqual(commit.parents, [`commit-${i}`]);
    assert.deepEqual(updates[i], { sha: `commit-${i + 1}`, force: false });
  }
  assert.ok(!JSON.stringify(trees).includes(token));
  assert.ok(!JSON.stringify(trees).includes(password));
  assert.ok(!access.includes('leak'));
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await click(p, 'Actualizaciones');
  await p.getByRole('heading', { name: 'Calendario de ensayos' }).waitFor();
  assert.equal(await bar(p).count(), 0);
});