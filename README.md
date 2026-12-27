# Biblioteca Global

**No hay que instalar nada.** El `index.html` de la raíz ya incluye la aplicación, sus estilos, los iconos, la tipografía y el visor PDF. No apunta a TypeScript. Funciona con un navegador moderno.

## Modo admin

Pulsa el engranaje superior o entra en **Configuración > Modo admin**. Accede con el usuario y la contraseña definidos por el propietario. El botón de salida y la recarga de la página cierran la sesión.

**Antes del primer cambio, comprueba el destino que aparece junto al usuario.** Son ubicaciones independientes. Cambiar de una a otra no copia, borra ni publica los cambios de la anterior.

| Destino | Dónde quedan los archivos y `biblioteca.json` |
| --- | --- |
| **Disco local** | En una pestaña propia de Chrome o Edge de escritorio pulsa **Vincular proyecto**. Selecciona la carpeta **que contiene** `index.html` y `2Biblioteca/`, no solo `2Biblioteca/`. Acepta el permiso de escritura. El sitio usa los archivos y carpetas reales del equipo. |
| **GitHub** | En tu dirección de Pages o al conectar el repositorio en Configuración, pulsa **Autorizar GitHub**. Cada operación confirmada crea un commit con el índice y los cambios en la rama elegida. No se modifica la copia del equipo. |
| **Este navegador** | Si abres el HTML sin vincular una carpeta y sin conectar GitHub, se mantiene una copia privada. Los archivos añadidos y el índice se almacenan en IndexedDB por ruta. No escribe en el proyecto ni en GitHub. Borrar los datos del sitio o salir de una ventana privada puede eliminar esta copia. |

### Administrar el contenido

1. **Nueva carpeta** crea un directorio en la ubicación elegida. También puedes indicar una ruta relativa como `Viajes/Perú/Lima`. No incluyas `2Biblioteca` delante de la ruta.
2. Entra en la carpeta y usa **Subir archivos**. Selecciona o arrastra uno o más archivos. Comprueba la carpeta de destino y confirma. Se rechazan nombres duplicados en lugar de sobrescribir y no se admiten scripts ni ejecutables en la subida.
3. En el menú de tres puntos de cada elemento aparecen las acciones de administración. **Eliminar** pide confirmación y, si es una carpeta, también elimina su contenido. No hay papelera en la aplicación. Haz una copia de seguridad antes de eliminar archivos importantes.
4. Abre **Actualizaciones > Nueva anotación**. Indica título, texto y estado. Puedes editar las anotaciones o eliminarlas. En la versión publicada son públicas, también para los visitantes que no inician sesión.
5. En **Modo admin > biblioteca.json** puedes consultar el índice guardado. Si has modificado el contenido a mano desde fuera del sitio, pulsa **Sincronizar** y después **Actualizar índice** para reflejarlo en el archivo. El explorador sigue detectando las carpetas físicas aunque el índice no se haya regenerado.

Al crear una carpeta, subir, borrar o anotar desde la web no se necesita actualizar el índice a mano. `biblioteca.json` se escribe en la raíz, junto a `index.html`. Contiene la versión, la carpeta raíz, la fecha de edición, todas las rutas relativas de carpetas y archivos, sus tamaños en bytes y las anotaciones. Los archivos multimedia **no** se guardan como texto en el JSON. Por ejemplo, al subir `Foto.jpg` a `Viajes/Perú`, la imagen va a `2Biblioteca/Viajes/Perú/Foto.jpg` y el índice registra `Viajes/Perú/Foto.jpg`. Las carpetas vacías pueden contener un marcador `.gitkeep` que el explorador oculta.

### Autorización y seguridad

El inicio de sesión incluido usa Web Crypto y un verificador con sal PBKDF2, no una contraseña en claro. Es un control de interfaz, **no una autenticación de servidor**: el HTML es público y no puede conceder permisos de GitHub ni de escritura en el equipo. No reutilices esta contraseña en otros servicios. Para restringir el acceso con solo un usuario y contraseña haría falta autenticar en un servicio de confianza y autorizar allí cada escritura.

En GitHub, crea un [token de acceso detallado](https://docs.github.com/es/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) en **Settings > Developer settings > Personal access tokens > Fine-grained tokens**. Ponle caducidad corta, selecciona **Only select repositories** y únicamente el repositorio de la biblioteca. En **Repository permissions** asigna **Contents: Read and write**. Confirma la organización y rama correctas. Introduce el token únicamente en el formulario de administración de una copia de confianza, nunca en `index.html`, `biblioteca.json`, el código, un chat ni un campo de configuración general.

La aplicación conserva el token solo en memoria durante la sesión y lo envía exclusivamente a la API de GitHub. Si otra persona modifica la rama, el sitio pide sincronizar en lugar de forzar la publicación. Las reglas de protección de ramas se respetan. Si la conexión se interrumpe, sincroniza para comprobar el resultado antes de reintentar. El despliegue de Pages puede tardar unos minutos después del commit. Al borrar de GitHub no se borra el historial de Git.

## Abrir en el equipo

1. Extrae **todo** el ZIP. No abras el HTML dentro del archivo comprimido.
2. Abre `index.html` con doble clic. Debe quedar al lado de la carpeta `2Biblioteca`.
3. Si cambias sus archivos o usas otra carpeta, pulsa **Abrir carpeta local** y elige `2Biblioteca`. En móvil, abre primero el menú lateral. También puedes elegir la carpeta del proyecto que contiene `2Biblioteca`.

El navegador no permite que un HTML enumere libremente el disco. La primera apertura local utiliza el inventario de los archivos físicos incluidos al preparar el proyecto. No detecta por sí solo lo que cambies en el disco. Al elegir la carpeta, el explorador reconstruye el árbol desde los archivos que autorizaste. No se suben a ningún servidor. **Sincronizar** reutiliza el permiso de la pestaña si el navegador lo admite; en otros casos solicita seleccionar la carpeta otra vez. Al cerrar la pestaña puede ser necesario volver a elegirla.

**Abrir carpeta local** es solo para leer. Selecciona la carpeta del proyecto si quieres leer también las anotaciones del JSON. Para modificar los originales utiliza **Modo admin > Vincular proyecto**. Si marcas **Recordar el proyecto**, el navegador guarda una referencia a la carpeta elegida en IndexedDB e intenta volver a abrirla en modo lectura. Puede pedirte renovar el permiso. Para olvidar la referencia, pulsa el origen de la biblioteca en el pie del panel lateral. Puedes revocar los permisos del sistema de archivos en el navegador. No se restaura una sesión de administrador.

## Publicar en GitHub Pages

1. Crea un repositorio **público** de GitHub. Si ya tienes uno, utiliza su rama predeterminada, normalmente `main`.
2. En **Add file > Upload files**, arrastra `index.html`, `biblioteca.json` y la carpeta `2Biblioteca` a la raíz. Conserva también `.nojekyll` para servir los archivos tal como están. Si el navegador oculta ese archivo, puedes crearlo con **Add file > Create new file** escribiendo `.nojekyll` como nombre. Confirma con **Commit changes**.
3. Verifica en GitHub que `index.html` y `2Biblioteca/` están al mismo nivel, no dentro de una carpeta contenedora. No subas el ZIP cerrado. No necesitas subir `node_modules`, `dist`, `src`, `scripts` ni `tests` para publicar la página.
4. En **Settings > Pages > Build and deployment**, elige **Deploy from a branch**, la rama que acabas de usar y **/ (root)**. Pulsa **Save**.
5. Espera a que termine el despliegue y utiliza **Visit site**. La página estará en `https://usuario.github.io/repositorio/` o en `https://usuario.github.io/` si el repositorio se llama `usuario.github.io`. No es la página de código de `github.com`.

Si habías publicado desde `/docs`, cambia la selección a **/ (root)**. No tienes que descargar ningún programa, usar una terminal, compilar el código ni configurar GitHub Actions.

## Carpeta de contenido

Una estructura válida es:

```text
MiRepositorio/
  index.html
  biblioteca.json
  .nojekyll
  2Biblioteca/
    Documentos/
      Manuales/
        Explorador.pdf
    Imágenes/
      Montañas/
        Lagos/
          Auronzo.jpg
    Videos/
      Naturaleza/
        Acantilados.webm
    Guía de fotografía.pdf
```

Los archivos incluidos son reemplazables. En Pages no hay categorías programadas: el panel lateral empieza en los directorios **dentro** de `2Biblioteca/`. Los archivos que dejes directamente en `2Biblioteca/` aparecen en «Mi biblioteca». Nada fuera de ese directorio forma parte del catálogo. Si prefieres el nombre `Biblioteca/`, renombra la carpeta; si existen las dos, `2Biblioteca/` tiene prioridad.

Para añadir contenido en GitHub, entra en `2Biblioteca/`, usa **Add file > Upload files** y arrastra los archivos o subcarpetas. También puedes crear un archivo con una ruta, por ejemplo `Viajes/Perú/Notas.txt`. Git no conserva carpetas vacías. Una carpeta con un archivo vacío `.gitkeep` aparecerá sin mostrar ese marcador. Para dar portada a una carpeta puedes añadir `Portada.jpg`, `cover.png` u otras variantes compatibles.

Confirma los cambios. Al abrir la dirección de Pages o pulsar **Sincronizar**, la aplicación consulta la estructura del repositorio. No hay que cambiar el HTML para añadir, eliminar o renombrar carpetas o archivos. El árbol puede actualizarse antes de que Pages termine de publicar los nuevos archivos. En ese caso espera al final del despliegue y vuelve a intentarlo.

## Configuración opcional

En las direcciones estándar de GitHub Pages la aplicación deduce usuario y repositorio de la URL. Usa `HEAD` para seguir la rama predeterminada. No hace falta configurar nada en ese caso.

Para usar otro repositorio desde tu navegador abre **Configuración**. Puedes probar una conexión antes de aplicarla. **Restaurar detección automática** elimina esa elección. Si usas un dominio personalizado, una rama distinta de la predeterminada o quieres fijar otro origen para todos, edita el bloque JSON `configuracion` al principio de `index.html` **antes de publicarlo**. No pegues tokens, claves ni contraseñas.

| Campo | Valor predeterminado y uso |
| --- | --- |
| `owner` y `repo` | Vacíos: detección por la dirección de Pages. En un dominio personalizado, indica ambos nombres, no una URL. |
| `branch` | Vacío: rama predeterminada. Indica el nombre si publicas desde otra. |
| `libraryRoot` | Vacío: `2Biblioteca` o `Biblioteca`. Para otro directorio, solo su nombre, sin barras. |
| `siteBase` | Vacío: ruta relativa en el mismo sitio o lectura pública de GitHub. Si la especificas, debe ser una URL HTTPS de la carpeta donde está el index, sin parámetros. |
| `cacheMinutes` | `15` por defecto. `0` desactiva la caché del árbol. No se guardan en ella los archivos multimedia. |
| `refreshOnStart` | `true`: consulta al abrir, aunque haya una lectura previa. `false`: usa la caché mientras esté vigente. Sincronizar siempre vuelve a consultar. |

El tema, el color, la presentación y la ordenación se guardan en el navegador si permite almacenamiento local. En la biblioteca publicada también se recuerdan favoritos, recientes y la última carpeta.

## Uso y límites

- Pulsa una carpeta o un archivo para abrirlo. En el menú de los tres puntos puedes consultar los detalles, marcar favoritos o ver la ubicación de un resultado. Usa Ctrl o Cmd + K para buscar, Alt + flecha para el historial, flechas para las fotos y Esc para cerrar.
- La aplicación usa la [API de árboles de GitHub](https://docs.github.com/en/rest/git/trees#get-a-tree). Normalmente hace una consulta recursiva y lee el JSON de esa misma revisión. Si GitHub recorta la respuesta, se recorren los subárboles pertinentes. Si falla una consulta conserva la lectura anterior. En la primera visita a Pages, si se agota la cuota, intenta mostrar el `biblioteca.json` publicado en el sitio, sin sustituirlo por datos ficticios ni permitir cambios sobre una revisión desconocida.
- GitHub limita las [consultas públicas sin token](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) a 60 por hora e IP. Si se agota la cuota, espera antes de volver a sincronizar. Comprueba el nombre de la rama y los permisos si la ruta no se encuentra.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) limita el sitio publicado a 1 GB. La [carga desde el navegador](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository) admite hasta 25 MiB por archivo y 100 archivos a la vez. Git normal en GitHub no admite archivos superiores a 100 MiB. No se resuelven punteros de Git LFS.
- La reproducción de audio y video depende del navegador y los códecs. Los PDF se muestran como páginas en un lienzo con zoom. TXT y Markdown se leen como texto. DOC de Word 97-2003, DOCX, XLSX y PPTX tienen una vista de texto, no una reproducción exacta del diseño. Los formatos no compatibles conservan su ficha. Por memoria, los límites de vista previa son 64 MiB para PDF, 4 MiB para texto y 16 MiB para Office. No se ejecutan macros ni programas.
- El sitio no presenta enlaces de descarga ni de apertura externa. Oculta los controles de descarga cuando es posible y desactiva el menú contextual de los visores. **Esto no protege los archivos públicos contra su extracción.** No publiques información privada. Para restringir de verdad el acceso necesitas almacenamiento privado, autenticación, autorización y un servicio que compruebe los permisos al servir cada archivo.

## Comprobación rápida

1. Comprueba que el panel muestre los nombres de tus carpetas, sin el contenedor `2Biblioteca`.
2. Entra en una subcarpeta, vuelve atrás y busca un nombre con acentos. Abre una imagen, un audio, un video y un PDF.
3. Cambia el tema y el acento en **Apariencia**, recarga y verifica que se conservan.
4. En GitHub crea `2Biblioteca/Nueva categoría/Notas.txt`, confirma los cambios y pulsa **Sincronizar** en la página publicada. Comprueba que aparece esa nueva categoría y puedes abrir el texto.

## Solo para desarrollar la interfaz

Estos pasos **no** forman parte de la publicación ni de la incorporación de contenido. Se incluyen para quien quiera cambiar el código fuente.

`src/App.tsx` compone la interfaz React. `src/lib/tree.ts` indexa los directorios, `src/lib/github.ts` consulta GitHub, `src/lib/local.ts` lee la selección local y `src/lib/reader.ts` prepara las vistas previas. Los controles y visores están en `src/components/`; navegación, preferencias y sincronización en `src/hooks/`. `src/config.ts` contiene la detección del sitio y los valores de configuración. Vite y Tailwind empaquetan el código y los estilos para que no haga falta un servidor de aplicación.

Con Node 20.19 o posterior, utiliza `npm ci`, `npx tsc --noEmit` y `node scripts/empaquetar.mjs` para regenerar el index raíz a partir de las fuentes. El empaquetador reemplaza el HTML, incluido su bloque de configuración. El inventario sin conexión se genera recorriendo las carpetas reales y puede incluir copias de documentos pequeños para la apertura mediante `file://`. No ejecutes el empaquetador sobre archivos privados. En GitHub Pages el explorador **no** consulta ese inventario. `npm run dev` sirve la versión empaquetada; `npm run build` prepara una copia de validación en `dist/` que no necesitas para publicar.

`src/lib/manifest.ts` prepara las operaciones y el índice. `src/lib/project.ts` escribe en el proyecto autorizado, `src/lib/publish.ts` publica en GitHub y `src/lib/browserStore.ts` mantiene la copia privada. La sesión está en `src/hooks/useAdmin.ts` y el control de acceso en `src/lib/auth.ts`.

Para las pruebas automatizadas con la colección incluida: `npx playwright install chromium firefox` y `node --test tests/*.test.cjs`. La variable de entorno `BROWSER=firefox` permite repetir la prueba con Firefox. Las pruebas que requieren iniciar sesión usan `BIBLIOTECA_ADMIN_PASSWORD` desde el entorno, nunca un valor guardado en el repositorio. Si no se define, esas pruebas se omiten. Se comprueban la apertura sin red, las operaciones locales con directorios reales del sistema de archivos privado del navegador y peticiones simuladas a GitHub Pages y su API. Las pruebas no usan un token real ni publican cambios.

Consulta también [Créditos](CREDITOS.md).