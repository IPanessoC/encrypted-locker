# Encrypted Locker

Bóveda portátil de contraseñas y notas para memorias USB · Portable USB password and notes vault

[Español](#español) · [English](#english)

## Español

Encrypted Locker es una aplicación web progresiva (PWA) que crea y abre bóvedas cifradas en una memoria USB. El navegador procesa los datos localmente. GitHub Pages sirve la aplicación estática y el archivo de la bóveda queda en la ubicación que el usuario elige.

### Funciones del MVP

- Crear una bóveda vacía o importar un CSV de Chrome, Firefox o Bitwarden. La vista previa permite editar alias y revisar duplicados, conflictos y campos faltantes.
- Guardar cuentas y notas en paquetes `.locker.zip` versionados. El catálogo muestra los alias. La consulta de un campo sensible pide de nuevo la frase maestra y descifra únicamente el KDBX seleccionado.
- Verificar el archivo guardado, respaldar una versión en otra USB y restaurarla en una ubicación nueva.
- Abrir una compilación de producción sin conexión después de cargarla en línea, mientras el navegador conserve los recursos en caché.

### Inicio rápido

El proyecto requiere Node.js 20.19 o posterior dentro de la serie 20, o Node.js 22.12 o posterior. Usa npm y un navegador con Web Crypto. Para probar la escritura directa en USB, comienza con Chrome de escritorio.

```sh
npm ci
npm run dev
```

Abre la URL que imprime Vite, normalmente `http://127.0.0.1:5173/dev/`. La ruta `/dev/` mantiene la vista de desarrollo separada de la página de producción en caché.

| Comando | Propósito |
| --- | --- |
| `npm ci` | Instalar las dependencias fijadas en `package-lock.json`. |
| `npm run dev` | Iniciar el servidor local con recarga automática. |
| `npm test` | Ejecutar las pruebas automatizadas de cifrado, edición e importación CSV. |
| `npm run build` | Generar la compilación estática en `dist/`. |
| `npm run preview` | Servir localmente la compilación de producción para verificar la instalación y el modo sin conexión. |
| `npm run test:pages -- /encrypted-locker/` | Comprobar las rutas, el manifiesto y la caché de una compilación hecha para esa ruta base. |

Para instalar la compilación de producción, usa **Instalar** cuando el navegador muestre esa opción. En iPhone, Safari permite añadirla a la pantalla de inicio desde su menú. Los paneles translúcidos difuminan el fondo interno de la aplicación.

### Uso de la bóveda

1. En **Crear bóveda** o **Importar CSV**, elige la carpeta de destino y establece una frase maestra. Si importas un CSV, revisa las filas antes de confirmar. El archivo original puede contener credenciales en texto legible. Después de verificar la importación, elimínalo según tu procedimiento para datos sensibles.
2. Guarda el paquete. Si utilizas el flujo manual, lleva la copia a la USB y selecciónala otra vez con **Verificar archivo guardado**. Al editar, usa como origen la última versión verificada. Cada versión anterior conserva el contenido que tenía al guardarse.
3. Con **Abrir bóveda**, selecciona el paquete e introduce la frase para ver los alias. Vuelve a autenticarte al consultar un campo sensible. Si copias una contraseña, el sistema operativo gestiona su historial y sincronización del portapapeles.
4. Usa **Respaldo** para verificar y copiar una versión a otra USB. En **Restauración**, selecciona el respaldo y, para escritura directa, una carpeta de destino vacía.

El acceso directo depende de que Chrome en escritorio o Android pueda leer y escribir en la memoria desde su selector. En Firefox y Safari, usa la selección y el guardado manual de archivos. Este flujo puede dejar una copia cifrada en Descargas. Comprueba en el selector del sistema qué unidad estás usando.

### Despliegue en GitHub Pages

1. En la raíz del repositorio, incluye `.github/`, `public/`, `scripts/`, `src/`, `test/`, `.gitignore`, `index.html`, `package.json`, `package-lock.json`, `vite.config.js` y este README. Sube el código fuente y los iconos de `public/icons/`. Deja fuera `node_modules/`, `dist/`, `pnpm-lock.yaml`, los paquetes de bóveda y los CSV con credenciales.
2. En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions** como origen.
3. Envía los cambios a la rama predeterminada o ejecuta manualmente **Deploy Encrypted Locker to GitHub Pages** desde esa rama. Abre la URL que aparece en la ejecución. [Configuración de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

El [workflow](.github/workflows/pages.yml) instala con `npm ci` y Node.js 24, ejecuta las pruebas, compila con la ruta base que informa Pages y publica solo `dist/`. Cada intento usa un nombre de artefacto distinto y espera un minuto después de la subida para dar tiempo a que el artefacto esté disponible para el despliegue. [Incidencia de visibilidad del artefacto](https://github.com/actions/deploy-pages/issues/451)

Para reproducir la estructura de URL de un sitio de proyecto en local:

```sh
npm run build -- --base /encrypted-locker/
npm run test:pages -- /encrypted-locker/
npm run preview -- --base /encrypted-locker/
```

### Prueba de recuperación con dos USB

Usa Chrome de escritorio y la URL publicada. Crea `EL-QA-Principal` en la USB A y `EL-QA-Respaldo` y `EL-QA-Restaurada` en la USB B. Deja vacía `EL-QA-Restaurada`. Usa una frase exclusiva para el ensayo, como `frase ficticia para este ensayo USB`.

1. **Crear.** Guarda una bóveda en `EL-QA-Principal`. Añade la cuenta `Correo de prueba` con `https://example.test`, `qa@example.test` y `solo-prueba-USB-2026`. Añade la nota `Nota de prueba` con el texto `Restauración con la unidad principal desconectada`. Anota la versión y las dos entradas.
2. **Respaldar.** Selecciona `EL-QA-Respaldo` en **Respaldo** y ejecuta **Preparar respaldo**. Comprueba que aparezca **Respaldo verificado** y que la versión coincida.
3. **Desconectar.** Bloquea la bóveda, cierra su pestaña y expulsa la USB A. Deja conectada solo la USB B.
4. **Restaurar.** Reabre la PWA. En **Restauración**, selecciona la copia de `EL-QA-Respaldo` y el destino `EL-QA-Restaurada`. Introduce la frase de prueba y espera **Bóveda restaurada y verificada**.
5. **Verificar.** Bloquea y abre explícitamente el paquete restaurado. Comprueba que la versión, los dos alias y los datos ficticios coinciden. El ensayo pasa si puedes consultar ambas entradas con la USB A desconectada y el respaldo sigue disponible.

### Formato y seguridad

- **Cifrado.** Cada paquete contiene `catalog.kdbx` y un KDBX 4 por entrada. Usa AES-256 y HMAC-SHA-256, con Argon2id configurado con 64 MiB, tres pasadas y cuatro carriles. El catálogo autenticado contiene las huellas de los archivos cifrados para verificar el respaldo y la restauración. [Especificación KDBX](https://keepass.info/help/kb/kdbx.html)
- **Sesión y caché.** Un worker procesa la frase por operación. El catálogo en memoria se descarta al bloquear o después de dos minutos de inactividad. La caché de producción guarda los recursos estáticos de la PWA. El navegador y el sistema operativo administran la memoria y el portapapeles.
- **Recuperación y límites.** Para restaurar una copia necesitas la frase maestra de esa versión. Conserva una copia verificada en otra unidad. La verificación de integridad detecta archivos alterados o faltantes. Una versión anterior auténtica puede seguir pasando la verificación, así que compara la versión al restaurar. Usa datos ficticios mientras validas el guardado y la recuperación en tus dispositivos.

### Estructura del proyecto

| Ruta | Contenido |
| --- | --- |
| [`src/`](src/) | Interfaz, importador CSV, manejo de archivos y motor de bóveda. |
| [`public/`](public/) | Manifiesto de la PWA e iconos. |
| [`test/`](test/) | Pruebas automatizadas de la bóveda. |
| [`scripts/check-pages.mjs`](scripts/check-pages.mjs) | Validación de la compilación para GitHub Pages. |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | Compilación, pruebas y despliegue en GitHub Actions. |

## English

Encrypted Locker is a progressive web app (PWA) that creates and opens encrypted vaults on a USB drive. The browser processes data locally. GitHub Pages serves the static app, and the vault file stays in the location the user selects.

### MVP features

- Create an empty vault or import a Chrome, Firefox, or Bitwarden CSV. The preview lets you edit aliases and review duplicates, conflicts, and missing fields.
- Store accounts and notes in versioned `.locker.zip` packages. The catalog displays aliases. Viewing a sensitive field prompts for the master passphrase again and decrypts only the selected KDBX file.
- Verify the saved file, back up a version to a second USB drive, and restore it to a new location.
- Open a production build offline after loading it online, while the browser retains the cached app resources.

### Quick start

The project requires Node.js 20.19 or later within the 20.x release line, or Node.js 22.12 or later. Use npm and a browser with Web Crypto. Start with desktop Chrome to test direct USB writes.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite, usually `http://127.0.0.1:5173/dev/`. The `/dev/` route keeps the development view separate from the cached production page.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the dependencies pinned in `package-lock.json`. |
| `npm run dev` | Start the local development server with live reload. |
| `npm test` | Run automated tests for encryption, editing, and CSV import. |
| `npm run build` | Generate the static production build in `dist/`. |
| `npm run preview` | Serve the production build locally to verify installation and offline operation. |
| `npm run test:pages -- /encrypted-locker/` | Check paths, the manifest, and the offline cache of a build made for that base path. |

To install the production build, select **Instalar** (Install) when your browser offers it. On iPhone, use Safari’s menu to add it to the Home Screen. The translucent panels blur the app’s internal background.

### Using the vault

The current app interface uses Spanish labels. The steps below use the labels you will see on screen.

1. Choose **Crear bóveda** (Create vault) or **Importar CSV** (Import CSV), select the destination folder, and set a master passphrase. When importing, review the rows before confirming. The original file can contain plaintext credentials. After verifying the import, delete it according to your sensitive-data handling procedure.
2. Save the package. For a manual save, move the copy to the USB drive and select it again with **Verificar archivo guardado** (Verify saved file). Use the latest verified version as the starting point for edits. Older versions retain the content they had when saved.
3. Choose **Abrir bóveda** (Open vault), select the package, and enter the passphrase to see the aliases. Authenticate again to view a sensitive field. If you copy a password, the operating system controls clipboard history and sync.
4. Use **Respaldo** (Backup) to verify and copy a version to another USB drive. In **Restauración** (Restore), select the backup and, for direct writes, an empty destination folder.

Direct access depends on whether Chrome on desktop or Android can read and write the drive through its file picker. On Firefox and Safari, use manual file selection and saving. This flow can leave an encrypted copy in Downloads. Check the system picker to confirm which drive you are using.

### Deploying to GitHub Pages

1. At the repository root, include `.github/`, `public/`, `scripts/`, `src/`, `test/`, `.gitignore`, `index.html`, `package.json`, `package-lock.json`, `vite.config.js`, and this README. Commit the source and the icons in `public/icons/`. Keep `node_modules/`, `dist/`, `pnpm-lock.yaml`, vault packages, and CSVs containing credentials out of the repository.
2. Under **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. Push to the default branch or manually run **Deploy Encrypted Locker to GitHub Pages** from that branch. Open the URL shown in the workflow run. [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

The [workflow](.github/workflows/pages.yml) uses `npm ci` and Node.js 24, runs the tests, builds with the base path reported by Pages, and publishes only `dist/`. Each attempt uses a distinct artifact name and waits one minute after upload to give GitHub Pages time to find the artifact. [Artifact visibility issue](https://github.com/actions/deploy-pages/issues/451)

To reproduce the URL structure of a project site locally:

```sh
npm run build -- --base /encrypted-locker/
npm run test:pages -- /encrypted-locker/
npm run preview -- --base /encrypted-locker/
```

### Recovery test with two USB drives

Use desktop Chrome and the published URL. Create `EL-QA-Principal` on USB A and `EL-QA-Respaldo` and `EL-QA-Restaurada` on USB B. Leave `EL-QA-Restaurada` empty. Use a passphrase created only for this test, such as `frase ficticia para este ensayo USB`.

1. **Create.** Save a vault to `EL-QA-Principal`. Add an account aliased `Correo de prueba` with `https://example.test`, `qa@example.test`, and `solo-prueba-USB-2026`. Add a note aliased `Nota de prueba` with the text `Restauración con la unidad principal desconectada`. Record the version and both entries.
2. **Back up.** Select `EL-QA-Respaldo` in **Respaldo** and run **Preparar respaldo** (Prepare backup). Check that **Respaldo verificado** (Backup verified) appears and the version matches.
3. **Disconnect.** Lock the vault, close its tab, and eject USB A. Keep only USB B connected.
4. **Restore.** Reopen the PWA. In **Restauración**, select the backup from `EL-QA-Respaldo` and the destination `EL-QA-Restaurada`. Enter the test passphrase and wait for **Bóveda restaurada y verificada** (Vault restored and verified).
5. **Verify.** Lock the vault and explicitly open the restored package. Check that the version, both aliases, and the sample data match. The test passes if you can access both entries while USB A remains disconnected and the backup remains available.

### Format and security

- **Encryption.** Each package contains `catalog.kdbx` and one KDBX 4 file per entry. It uses AES-256 and HMAC-SHA-256, with Argon2id configured for 64 MiB, three passes, and four lanes. The authenticated catalog contains hashes of the encrypted files for backup and restore verification. [KDBX format specification](https://keepass.info/help/kb/kdbx.html)
- **Session and cache.** A worker processes the passphrase for each operation. The in-memory catalog is discarded when locked or after two minutes of inactivity. The production cache stores the static PWA resources. The browser and operating system manage memory and the clipboard.
- **Recovery and limits.** Restoring a copy requires the master passphrase for that version. Keep a verified copy on a separate drive. Integrity checks detect modified or missing files. An older authentic version can still pass verification, so check the version when restoring. Use sample data while validating saving and recovery on your devices.

### Project structure

| Path | Contents |
| --- | --- |
| [`src/`](src/) | Interface, CSV importer, file handling, and vault engine. |
| [`public/`](public/) | PWA manifest and icons. |
| [`test/`](test/) | Automated vault tests. |
| [`scripts/check-pages.mjs`](scripts/check-pages.mjs) | Validation of the GitHub Pages build. |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | Build, tests, and deployment in GitHub Actions. |
