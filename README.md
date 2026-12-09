# Encrypted Locker

[Español](#español) · [English](#english)

## Español

**Bóveda cifrada portátil para contraseñas y notas**

Diseñé y desarrollé Encrypted Locker para guardar contraseñas y notas en archivos cifrados bajo el control de la persona que los usa. La aplicación web es instalable, procesa los datos en el navegador y permite conservar la bóveda en una carpeta elegida o en una memoria USB.

[Abrir Encrypted Locker](https://ipanessoc.github.io/encrypted-locker/)

### El producto

- **Bóveda portátil.** Creación de bóvedas, administración de cuentas y notas y consulta de datos sensibles con la frase maestra.
- **Importación con revisión.** Admite archivos CSV de Chrome, Firefox y Bitwarden. Permite revisar campos faltantes, duplicados, conflictos y alias antes de guardar.
- **Respaldo y restauración.** Genera versiones verificables en paquetes .locker.zip y permite restaurarlas.
- **Uso sin conexión.** La versión de producción funciona sin conexión mientras el navegador conserve los recursos de la aplicación en caché.

### Modelo de protección

Cada paquete contiene un catálogo cifrado de alias y un archivo KDBX 4 por entrada. El cifrado usa AES-256 y HMAC-SHA-256, con derivación de clave mediante Argon2id. Al consultar un dato sensible, la aplicación solicita la frase maestra y descifra el archivo seleccionado. El catálogo permanece en memoria hasta bloquear o cerrar la bóveda.

### Desarrollo y decisiones técnicas

- **Procesamiento en el navegador.** Implementé un worker para las operaciones criptográficas y separé el catálogo de las entradas, de modo que una consulta abra solo el archivo necesario. [Worker](src/vault-worker.js) · [Formato de la bóveda](src/vault.js)
- **Importación en dos pasos.** Separé la revisión del CSV de la creación de la bóveda y comprobé que el archivo no haya cambiado entre las dos operaciones. [Análisis de CSV](src/csv.js) · [Pruebas de la bóveda](test/vault.test.js)
- **Acceso a archivos.** Integré el guardado en una carpeta elegida cuando el navegador ofrece esa capacidad, con selección y descarga de archivos como alternativa. [Acceso a archivos](src/files.js)

### Autoría

**Inti Panesso Chávez** · Desarrollador web con enfoque en seguridad · Pasto, Colombia. [GitHub](https://github.com/IPanessoC) · [LinkedIn](https://www.linkedin.com/in/inti-panesso-ch%C3%A1vez-2b2260362/)

## English

**Portable encrypted vault for passwords and notes**

I designed and built Encrypted Locker to store passwords and notes in encrypted files that users control. The installable web app processes data in the browser and lets users keep their vault in a folder of their choice or on a USB drive.

[Open Encrypted Locker](https://ipanessoc.github.io/encrypted-locker/)

### The product

- **Portable vault.** Create vaults, manage accounts and notes, and access sensitive fields with a master passphrase.
- **Import preview.** Import CSV files from Chrome, Firefox, and Bitwarden, then review missing fields, duplicates, conflicts, and aliases before saving.
- **Backup and restore.** Create verifiable, versioned .locker.zip packages and restore them.
- **Offline access.** The production app works offline as long as its resources remain cached in the browser.

### Security model

Each package has an encrypted alias catalog and a KDBX 4 file for each entry. The format uses AES-256 and HMAC-SHA-256, with Argon2id key derivation. When a user views a sensitive field, the app asks for the master passphrase and decrypts the selected file. The open catalog stays in memory until the vault is locked or closed.

### Development and engineering decisions

- **Browser-side processing.** I implemented a worker for cryptographic operations and separated individual entries from the catalog. Looking up an entry decrypts only the file needed for that request. [Worker](src/vault-worker.js) · [Vault format](src/vault.js)
- **Two-step import.** I separated CSV review from vault creation and added a check to detect file changes between the two operations. [CSV parsing](src/csv.js) · [Vault tests](test/vault.test.js)
- **File access.** I implemented saving to a user-selected folder when the browser supports it, with file selection and downloads as an alternative. [File access](src/files.js)

### Author

**Inti Panesso Chávez** · Web developer focused on security · Pasto, Colombia. [GitHub](https://github.com/IPanessoC) · [LinkedIn](https://www.linkedin.com/in/inti-panesso-ch%C3%A1vez-2b2260362/)
