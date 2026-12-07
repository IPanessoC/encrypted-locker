# Encrypted Locker

PWA de escritorio y móvil para administrar contraseñas y notas en una bóveda cifrada guardada por el usuario en una USB.

## Inicio local

Usa Node.js 20.19+ en la serie 20 o Node.js 22.12+. Para probar la compilación instalable y su carga sin internet:

```sh
npm ci
npm run test
npm run build
npm run preview
```

Para desarrollar con recarga en caliente, usa `npm run dev` y abre la dirección que imprime Vite, normalmente `http://127.0.0.1:5173/dev/`. La ruta `/dev/` separa el código de desarrollo de la página instalada en caché. La compilación de producción queda en `dist/` y se puede servir por HTTPS con un servidor estático. La caché sin conexión solo se registra en producción y contiene los recursos de la PWA. Si el navegador admite el botón **Instalar**, aparecerá en la barra superior. En iPhone se puede usar el menú de Safari para añadir la aplicación a la pantalla de inicio.

## GitHub Pages

En la raíz del repositorio, incluye `.github/workflows/pages.yml`, `.gitignore`, `index.html`, `package.json`, `package-lock.json`, `vite.config.js`, `README.md`, `scripts/check-pages.mjs` y las carpetas completas `public/`, `src/` y `test/`. Para este flujo con npm, deja `pnpm-lock.yaml`, `node_modules/`, `dist/` y los datos de prueba o bóvedas fuera del repositorio. El proyecto usa los iconos de `public/icons/`.

Sube el proyecto al repositorio de GitHub. En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions** como origen. En **Actions**, ejecuta **Deploy Encrypted Locker to GitHub Pages** desde la rama predeterminada. Los siguientes cambios en esa rama también ejecutan el flujo. El despliegue publica la URL en la ejecución del workflow.

El workflow ejecuta `npm ci` con Node.js 24, corre las pruebas y compila con la ruta base que devuelve GitHub Pages. Antes de desplegar, comprueba las rutas de los recursos, el manifiesto y la caché sin conexión. El artefacto de Pages se limita a `dist/`.

Para ensayar la misma estructura de URL en local:

```sh
npm run build -- --base /encrypted-locker/
npm run test:pages -- /encrypted-locker/
npm run preview -- --base /encrypted-locker/
```

Usa la URL con `/encrypted-locker/` que imprime Vite.

## Uso del MVP

1. **Crear bóveda vacía** prepara un catálogo cifrado. **Importar CSV** reconoce columnas de cuentas de Chrome, Firefox y Bitwarden y las notas declaradas como tales. Revisa los alias, las filas faltantes y los conflictos antes de confirmar. Los CSV de origen contienen texto legible. Elimínalos conforme a tu manejo de archivos sensibles después de confirmar la importación.
2. **Guardar y verificar** escribe un paquete `.locker.zip` nuevo en una carpeta de la USB. Si el navegador no da acceso directo, guarda el archivo mediante el diálogo del sistema y vuelve a seleccionarlo en la PWA. No uses la versión anterior como origen después de activar una nueva versión. Las versiones conservadas son instantáneas independientes.
3. **Abrir bóveda** muestra el catálogo de alias. Cada consulta vuelve a pedir la frase maestra. Copiar una contraseña usa el portapapeles del sistema. Su historial y sincronización tienen un ciclo de vida independiente.
4. **Respaldo** comprueba el catálogo y todos los KDBX antes de preparar una copia para la segunda USB. **Restauración** verifica un paquete y escribe a una carpeta vacía o crea un archivo nuevo para su guardado manual. Reabre esa copia con la unidad principal desconectada para ensayar la recuperación.

## Ensayo con dos USB y datos ficticios

Usa Chrome de escritorio y abre la URL de GitHub Pages. Prepara la carpeta `EL-QA-Principal` en la USB A y dos carpetas distintas en la USB B, `EL-QA-Respaldo` y `EL-QA-Restaurada`. Deja vacía `EL-QA-Restaurada`. Usa una frase exclusiva para el ensayo, por ejemplo `frase ficticia para este ensayo USB`.

1. **Crear en USB A.** Elige **Crear bóveda → Elegir carpeta USB** y selecciona `EL-QA-Principal`. Tras ver **Bóveda guardada y verificada**, añade una cuenta con alias `Correo de prueba`, sitio `https://example.test`, usuario `qa@example.test` y contraseña `solo-prueba-USB-2026`. Añade una nota con alias `Nota de prueba` y texto `Restauración con la unidad principal desconectada`. Anota la versión y el número de entradas que muestra la bóveda.
2. **Respaldar en USB B.** En **Respaldo**, elige `EL-QA-Respaldo` y pulsa **Preparar respaldo**. Introduce la frase y confirma que aparece **Respaldo verificado** para la misma versión. El paquete recién guardado debe estar en `EL-QA-Respaldo`.
3. **Desconectar USB A.** Bloquea la bóveda, cierra su pestaña y expulsa la USB A desde Windows. Deja la USB B conectada. Vuelve a abrir el sitio y comprueba en el selector de archivos que la unidad A ya no aparece.
4. **Restaurar solo desde USB B.** En **Restauración**, elige `EL-QA-Restaurada` como destino y selecciona el paquete de `EL-QA-Respaldo` mediante **Seleccionar copia**. Introduce la frase. Espera **Bóveda restaurada y verificada**. Después bloquea y abre explícitamente el paquete de `EL-QA-Restaurada`.
5. **Comprobar la recuperación.** Confirma que coinciden la versión, los dos alias y el contenido ficticio. Consulta por separado la cuenta y la nota, reintroduciendo la frase en cada consulta. El ensayo pasa si la USB A continúa desconectada y la copia de `EL-QA-Respaldo` permanece disponible.

## Formato y límites

- El paquete ZIP contiene `catalog.kdbx` y un KDBX independiente por entrada, con nombres aleatorios. Los KDBX usan AES-256, HMAC-SHA-256 y Argon2id con 64 MiB, tres pasadas y cuatro carriles. El catálogo autentica las huellas de los archivos cifrados. Una consulta lee el catálogo cifrado para comprobar la versión y solo descifra el KDBX solicitado.
- La PWA no guarda credenciales, frases, archivos de origen ni permisos de carpeta en almacenamiento persistente. La frase se procesa en un worker por operación. El catálogo en memoria se descarta al bloquear o después de dos minutos de inactividad. El navegador y el sistema administran su memoria y portapapeles.
- Chrome en escritorio y Android puede ofrecer acceso directo si el dispositivo y el selector exponen la unidad. Firefox y Safari pueden usar selección de archivo y guardado manual. Ese guardado puede dejar una copia cifrada en Descargas. La PWA no determina qué carpeta pertenece a una USB física.
- Los paneles glassmorfistas difuminan el fondo integrado de Encrypted Locker. La transparencia CSS se aplica al contenido de la página, dentro de la ventana del navegador.
- Usa datos ficticios hasta verificar desconexiones, restauración y portabilidad con tus memorias físicas. El formato versionado preserva copias anteriores. La PWA carece de un registro externo que pueda detectar la sustitución de todo el paquete por una versión anterior auténtica.
