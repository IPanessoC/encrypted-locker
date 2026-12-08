# Encrypted Locker

[Español](#español) · [English](#english)

## Español

Encrypted Locker es una aplicación web progresiva (PWA) para guardar contraseñas y notas en bóvedas cifradas portátiles. El navegador procesa los datos localmente y guarda la bóveda en una ubicación elegida por el usuario, como una memoria USB.

### Funciones principales

- Creación de bóvedas vacías e importación de CSV de Chrome, Firefox y Bitwarden, con alias editables y revisión de duplicados, conflictos y campos faltantes.
- Administración de cuentas y notas mediante un catálogo cifrado de alias. La consulta de datos sensibles requiere volver a introducir la frase maestra.
- Guardado por versiones, verificación de integridad, respaldo y restauración mediante paquetes `.locker.zip`.
- Funcionamiento sin conexión de la compilación de producción mientras el navegador conserve los recursos de la aplicación en caché.

### Arquitectura y seguridad

Cada paquete contiene un catálogo cifrado y un archivo KDBX 4 por entrada. El cifrado usa AES-256 y HMAC-SHA-256, con derivación de clave mediante Argon2id. Las operaciones criptográficas se ejecutan en un worker del navegador, y la consulta descifra solo el archivo de la entrada seleccionada. El catálogo abierto permanece en memoria hasta el bloqueo o el cierre de la sesión.

## English

Encrypted Locker is a progressive web app (PWA) for storing passwords and notes in portable encrypted vaults. The browser processes data locally and saves the vault to a user-selected location, such as a USB drive.

### Core features

- Empty vault creation and CSV import from Chrome, Firefox, and Bitwarden, with editable aliases and review of duplicates, conflicts, and missing fields.
- Account and note management through an encrypted alias catalog. Accessing sensitive data requires the master passphrase again.
- Versioned saves, integrity verification, backup, and restore through `.locker.zip` packages.
- Offline operation of the production build while the browser retains the cached app resources.

### Architecture and security

Each package contains an encrypted catalog and one KDBX 4 file per entry. Encryption uses AES-256 and HMAC-SHA-256, with Argon2id for key derivation. A browser worker handles cryptographic operations, and viewing an entry decrypts only its selected file. The open catalog stays in memory until the vault locks or the session closes.
