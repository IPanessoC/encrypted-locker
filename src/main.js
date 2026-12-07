import { directFiles, packageDownload, packageName, pickDirectory, pickPackage, requireEmpty, saveVersion } from './files.js';

const screen = document.querySelector('#screen');
const navigation = document.querySelector('#navigation');
const feedback = document.querySelector('#feedback');
const dialog = document.querySelector('#dialog');
const lockButton = document.querySelector('#lock');
const installButton = document.querySelector('#install');
const state = { page: 'home', catalog: null, source: null, draft: null, pending: null, destination: null, busy: false, backup: null };
let inactivity;
let secretTimer;
let installPrompt;
let expiresAt = 0;
const timeout = 120_000;
const date = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const counts = n => `${n} ${n === 1 ? 'entrada' : 'entradas'}`;

const artwork = {
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 21v-7h6v7"/>',
  vault: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="12" cy="12" r="3"/><path d="M12 9V7m0 10v-2m3-3h2m-10 0h2"/>',
  backup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  restore: '<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6m2-4v5l3 2"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zm0 0v6h6m-8 8v-6m-3 3 3-3 3 3"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8 2 2-2 2m-3-1 2 2"/>',
  note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zm0 0v6h6M8 13h8m-8 4h5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};

function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${artwork[name]}</svg>`;
}

const views = { home: 'Inicio', vault: 'Bóveda', backup: 'Respaldo', restore: 'Restauración', create: 'Crear bóveda', import: 'Importar CSV', detail: 'Entrada', edit: 'Editar entrada', pending: 'Guardar versión' };
const statuses = { ready: 'Lista', duplicate: 'Duplicada', conflict: 'Revisar conflicto', missing: 'Incompleta', unsupported: 'No compatible' };

function notice(message = '', kind = 'info') {
  feedback.hidden = !message;
  feedback.dataset.kind = kind;
  feedback.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  feedback.textContent = message;
}

function worker(operation, payload, onProgress) {
  const job = new Worker(new URL('./vault-worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    job.onmessage = ({ data }) => {
      if (data.progress) { onProgress?.(...data.progress); return; }
      job.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    job.onerror = () => {
      job.terminate();
      reject(new Error('El navegador no pudo iniciar el procesamiento local de la bóveda.'));
    };
    job.postMessage({ operation, payload });
  });
}

async function run(action, message = 'Procesando en este dispositivo…') {
  if (state.busy) return;
  state.busy = true;
  document.body.dataset.busy = 'true';
  screen.setAttribute('aria-busy', 'true');
  notice(message);
  try { await action(); }
  catch (error) {
    notice(error.name === 'AbortError' ? '' : (error.message || 'No se pudo completar la operación.'), 'error');
  } finally {
    state.busy = false;
    delete document.body.dataset.busy;
    screen.setAttribute('aria-busy', 'false');
    touch();
  }
}

function touch() {
  if (!(state.catalog || state.draft?.source || state.pending)) return;
  expiresAt = Date.now() + timeout;
  clearTimeout(inactivity);
  inactivity = setTimeout(expire, timeout);
}

function expire() {
  if (state.busy) { touch(); return; }
  if (expiresAt && Date.now() >= expiresAt) lock('Bóveda bloqueada por inactividad.');
}

function lock(message = 'Bóveda bloqueada.') {
  if (state.busy) return;
  clearTimeout(inactivity);
  expiresAt = 0;
  closeDialog();
  Object.assign(state, { catalog: null, source: null, draft: null, pending: null, destination: null, backup: null, selected: null });
  route('home');
  notice(message);
}

function route(page) {
  state.page = page;
  render();
  screen.focus();
}

function navigationView() {
  const current = ['detail', 'edit'].includes(state.page) ? 'vault' : state.page;
  navigation.innerHTML = ['home', 'vault', 'backup', 'restore'].map(page =>
    `<button type="button" class="nav-button" data-nav="${page}" ${page === current ? 'aria-current="page"' : ''}>${icon(page)}<span>${views[page]}</span></button>`).join('');
  document.querySelector('#breadcrumb').textContent = views[state.page];
  lockButton.hidden = !(state.catalog || state.draft || state.pending);
  document.querySelector('#connection').innerHTML = `<span class="connection-dot"></span><span>${navigator.onLine ? 'Procesamiento local' : 'Sin conexión'}</span>`;
}

function button(label, action, symbol, variant = 'secondary', attrs = '') {
  return `<button type="button" class="button ${variant}" data-action="${action}" ${attrs}>${symbol ? icon(symbol, 17) : ''}${label}</button>`;
}

function panel(title, wording, body) {
  return `<section class="glass panel"><div class="panel-head"><h1>${title}</h1><p>${wording}</p></div>${body}</section>`;
}

function home() {
  return `<section class="glass hero">
      <div class="hero-copy"><h1>Bóveda USB</h1><p>Guarda tus contraseñas y notas cifradas en una memoria que puedas llevar contigo.</p>
      <div class="actions">${button('Abrir bóveda', 'open', 'folder', 'primary')}${button('Restaurar copia', 'go-restore', 'restore', 'secondary')}</div></div>
      <div class="hero-lock" aria-hidden="true"><div class="halo halo-one"></div><div class="halo halo-two"></div><img src="./icons/pwa-512.png" alt="" width="178" height="178"></div>
    </section>
    <div class="start-grid">
      <section class="glass start-card"><span class="feature-icon">${icon('plus', 24)}</span><div><h2>Crear bóveda vacía</h2><p>Empieza con un catálogo vacío y añade cuentas o notas.</p></div>${button('Crear bóveda', 'new', null)}</section>
      <section class="glass start-card"><span class="feature-icon">${icon('upload', 24)}</span><div><h2>Importar desde CSV</h2><p>Revisa las filas y elige un alias antes de cifrar las entradas.</p></div>${button('Importar CSV', 'import', null)}</section>
    </div>`;
}

function destinationBlock(destination, label = 'Ubicación de la bóveda') {
  return `<div class="destination"><span class="feature-icon compact">${icon('folder', 18)}</span><div><strong>${label}</strong><small>${destination ? escape(destination.name) : 'Elige una carpeta o guarda el paquete manualmente.'}</small></div>
    <div class="actions">${directFiles() ? button(destination ? 'Cambiar carpeta' : 'Elegir carpeta USB', 'directory') : ''}${directFiles() && destination ? button('Usar guardado manual', 'manual') : ''}</div></div>`;
}

function phraseFields() {
  return `<div class="two-fields"><label>Frase maestra<input name="phrase" type="password" autocomplete="new-password" required minlength="14" maxlength="1024"></label>
    <label>Confirma la frase<input name="confirm" type="password" autocomplete="new-password" required minlength="14" maxlength="1024"></label></div><p class="field-help">Usa una frase larga y exclusiva. La necesitarás para abrir cualquier copia.</p>`;
}

function importRows(rows) {
  const valid = rows.filter(row => row.status === 'ready').length;
  return `<div class="import-summary"><strong>${rows.length} filas</strong><span>${valid} listas</span><span>${rows.length - valid} por revisar u omitir</span></div>
  <p class="field-help">Confirma cada conflicto que quieras conservar. Las filas incompatibles, incompletas o idénticas se omiten.</p>
  <div class="table-scroll"><table><thead><tr><th scope="col">Incluir</th><th scope="col">Origen</th><th scope="col">Alias</th><th scope="col">Estado</th></tr></thead><tbody>
    ${rows.map(row => {
      const eligible = ['ready', 'conflict'].includes(row.status);
      return `<tr><td>${eligible ? `<input type="checkbox" class="check" name="include-${row.index}" aria-label="Incluir fila ${row.index + 1}" ${row.status === 'ready' ? 'checked' : ''}>` : '—'}</td>
        <td>${escape(row.label)}${row.maskedUser ? `<small>${escape(row.maskedUser)}</small>` : ''}</td>
        <td>${eligible ? `<input class="alias" name="alias-${row.index}" aria-label="Alias de la fila ${row.index + 1}" maxlength="80" value="${escape(row.alias)}">` : '—'}</td>
        <td><span class="tag ${row.status === 'ready' ? 'success' : 'attention'}">${statuses[row.status]}</span></td></tr>`;
    }).join('')}
  </tbody></table></div>`;
}

function createView() {
  const importing = state.page === 'import';
  const rows = state.draft?.preview?.rows;
  const csv = importing ? `<label class="file-field">Archivo CSV<input id="csv" type="file" accept=".csv,text/csv,application/vnd.ms-excel"></label>${state.draft?.source ? `<p class="file-name">Seleccionado · ${escape(state.draft.source.name)}</p>` : ''}` : '';
  return panel(importing ? 'Importar CSV' : 'Crear bóveda vacía', importing ? 'Elige el destino y revisa las cuentas y notas que vas a guardar.' : 'Crea un catálogo cifrado. Podrás agregar tu primera entrada después.',
    `<form id="creation" class="stack">${destinationBlock(state.destination)}${csv}${rows ? importRows(rows) : ''}${phraseFields()}
     <div class="actions"><button type="submit" class="button primary">${icon(importing ? 'upload' : 'plus', 17)}${importing ? 'Cifrar e importar' : 'Crear bóveda'}</button>${button('Cancelar', 'home')}</div></form>`);
}

function vaultView() {
  const catalog = state.catalog;
  if (!catalog) return panel('Bóveda bloqueada', 'Selecciona el paquete de la USB y escribe tu frase maestra.', button('Abrir bóveda', 'open', 'folder', 'primary'));
  return panel('Tu bóveda', 'El listado muestra los alias. Cada consulta vuelve a pedir la frase maestra.',
    `<div class="toolbar"><div class="meta"><span class="tag success">Versión ${catalog.revision}</span><span>${counts(catalog.entries.length)} · ${date.format(new Date(catalog.updated))}</span></div>${button('Añadir entrada', 'new-entry', 'plus', 'primary')}</div>
    ${catalog.entries.length ? `<ul class="entries">${catalog.entries.map(entry => `<li><button type="button" class="entry" data-action="detail" data-id="${entry.id}"><span class="feature-icon compact">${icon(entry.kind === 'note' ? 'note' : 'key', 18)}</span><span><strong>${escape(entry.alias)}</strong><small>${entry.kind === 'note' ? 'Nota' : 'Cuenta'}</small></span><span class="entry-end">Consultar</span></button></li>`).join('')}</ul>` : '<div class="empty"><h2>Tu bóveda está vacía</h2><p>Agrega una cuenta o nota para guardar tu primera entrada.</p></div>'}`);
}

function detailView() {
  const entry = state.selected;
  const actions = entry.kind === 'note'
    ? button('Ver nota', 'read-entry', 'note', 'primary', 'data-field="notes"')
    : button('Copiar contraseña', 'read-entry', 'key', 'primary', 'data-field="password"') + button('Ver usuario', 'read-entry', null, 'secondary', 'data-field="username"') + button('Ver sitio', 'read-entry', null, 'secondary', 'data-field="url"') + button('Ver notas', 'read-entry', null, 'secondary', 'data-field="notes"');
  return panel(escape(entry.alias), 'Confirma la frase maestra para consultar un campo.',
    `<div class="actions">${actions}</div><div class="actions">${button('Editar entrada', 'edit-entry', null)}${button('Volver a la bóveda', 'go-vault')}</div>`);
}

function editor() {
  const entry = state.selected;
  return panel(entry ? 'Editar entrada' : 'Añadir entrada', 'Los cambios se guardan como una versión nueva.',
    `<form id="entry-form" class="stack"><div class="two-fields"><label>Alias<input name="alias" required maxlength="80" value="${escape(entry?.alias)}"></label>
    <label>Tipo<select name="kind"><option value="account" ${entry?.kind === 'account' ? 'selected' : ''}>Cuenta</option><option value="note" ${entry?.kind === 'note' ? 'selected' : ''}>Nota</option></select></label></div>
    <div class="stack" id="account-fields"><div class="two-fields"><label>Usuario o correo<input name="username" maxlength="4096" autocomplete="off"></label><label>Sitio web<input name="url" maxlength="4096" autocomplete="off" inputmode="url"></label></div>
    <label>Contraseña<input name="password" type="password" maxlength="4096" autocomplete="new-password"></label></div>
    <label>Nota<textarea name="notes" rows="4" maxlength="65536"></textarea></label>
    <div class="actions"><button class="button primary" type="submit">Guardar entrada</button>${button('Cancelar', 'go-vault')}</div></form>`);
}

function backupView() {
  if (!state.catalog) return panel('Crear respaldo', 'Abre primero la bóveda que quieres respaldar.', button('Abrir bóveda', 'open', 'folder', 'primary'));
  const message = state.backup ? `<p class="saved-note">${icon('check', 16)} Última copia verificada en esta sesión · versión ${state.backup}</p>` : '';
  return panel('Crear respaldo', 'Conecta una segunda USB. El respaldo conserva completos el catálogo y los archivos cifrados.',
    `<div class="meta"><span class="tag success">Versión ${state.catalog.revision}</span><span>${counts(state.catalog.entries.length)}</span></div>${destinationBlock(state.destination, 'Carpeta de respaldo')}${message}<div class="actions">${button('Preparar respaldo', 'backup', 'backup', 'primary')}</div>`);
}

function restoreView() {
  return panel('Restaurar bóveda', 'Selecciona una copia y verifica su contenido antes de usarla en una USB nueva.',
    `${destinationBlock(state.destination, 'Carpeta vacía de destino')}<div class="actions">${button('Seleccionar copia', 'restore', 'restore', 'primary')}</div>`);
}

function pendingView() {
  const pending = state.pending;
  return panel('Guardar y verificar', 'Conserva la versión anterior hasta que la nueva esté verificada.',
    `<div class="meta"><span class="tag attention">Pendiente de verificar</span><span>Versión ${pending.catalog.revision} · ${counts(pending.catalog.entries.length)}</span></div>
    <p class="file-name">${escape(pending.name)}</p>
    <div class="actions">${directFiles() ? button('Guardar en carpeta USB', 'save-direct', 'folder', 'primary') : ''}${typeof navigator.share === 'function' ? button('Guardar en Archivos', 'share', 'folder') : ''}${button('Descargar paquete', 'download', 'backup', directFiles() ? 'secondary' : 'primary')}${button('Verificar archivo guardado', 'verify-file', 'check')}${button('Cancelar', 'discard')}</div>
    <p class="field-help">Si usas Archivos o Descargas, selecciona después la copia desde la USB para comprobarla.</p>`);
}

function render() {
  navigationView();
  const renderView = { home, vault: vaultView, create: createView, import: createView, detail: detailView, edit: editor, backup: backupView, restore: restoreView, pending: pendingView };
  screen.innerHTML = renderView[state.page]();
  if (state.page === 'edit') updateEditorKind();
}

function updateEditorKind() {
  const form = document.querySelector('#entry-form');
  const note = form.elements.kind.value === 'note';
  form.querySelector('#account-fields').hidden = note;
  form.elements.password.required = !note;
  form.elements.notes.required = note;
}

function closeDialog() {
  clearTimeout(secretTimer);
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
}

function askPhrase(title, action) {
  closeDialog();
  dialog.innerHTML = `<form id="unlock-form" class="stack"><div><h2 id="dialog-title">${title}</h2><p>La frase se usa solo para esta operación.</p></div><label>Frase maestra<input name="phrase" type="password" autocomplete="off" required maxlength="1024" autofocus></label><div class="actions"><button type="submit" class="button primary">Confirmar</button>${button('Cancelar', 'close-dialog')}</div></form>`;
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (state.busy) return;
    const input = event.currentTarget.elements.phrase;
    const phrase = input.value;
    input.value = '';
    closeDialog();
    void run(() => action(phrase));
  });
  dialog.showModal();
}

function showField(value, field) {
  const labels = { username: 'Usuario', password: 'Contraseña', url: 'Sitio', notes: 'Nota' };
  dialog.innerHTML = `<div class="stack"><div><h2 id="dialog-title">${labels[field]}</h2><p>Disponible durante 15 segundos.</p></div>${field === 'password' ? '<p class="field-help">El historial del portapapeles puede conservar lo que copies.</p>' : '<pre class="secret-output"></pre>'}<div class="actions">${button('Copiar', 'copy-field', 'backup', 'primary')}${button('Cerrar', 'close-dialog')}</div></div>`;
  const output = dialog.querySelector('.secret-output');
  if (output) output.textContent = value || 'Campo vacío';
  const copy = dialog.querySelector('[data-action="copy-field"]');
  copy.disabled = !value;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      closeDialog();
      notice('Copiado al portapapeles.', 'success');
    } catch {
      notice('El navegador impidió copiar el campo.', 'error');
    }
  };
  dialog.showModal();
  secretTimer = setTimeout(closeDialog, 15_000);
}

async function freshSource() {
  if (!state.source) throw new Error('Vuelve a abrir la bóveda desde la USB.');
  if (!state.source.handle) return pickPackage(true);
  try { return { ...state.source, file: await state.source.handle.getFile() }; }
  catch {
    state.source = null;
    state.catalog = null;
    route('home');
    throw new Error('Se perdió el acceso a la USB. Vuelve a seleccionar la bóveda.');
  }
}

function finishSave(saved) {
  const { pending } = state;
  if (pending.kind === 'backup') {
    state.backup = pending.catalog.revision;
    state.pending = null;
    route('backup');
    notice('Respaldo verificado. Conserva la copia anterior hasta probar la restauración.', 'success');
  } else {
    state.catalog = pending.catalog;
    state.source = saved;
    state.pending = null;
    state.draft = null;
    state.destination = null;
    route('vault');
    notice(pending.kind === 'restore' ? 'Bóveda restaurada y verificada.' : 'Bóveda guardada y verificada.', 'success');
  }
}

async function verifySaved(saved) {
  if (await worker('digest', { blob: saved.file }) !== state.pending.fingerprint) throw new Error('Este archivo no coincide con el paquete preparado. Vuelve a elegirlo.');
  finishSave(saved);
}

async function saveTo(directory) {
  if (state.pending.kind === 'restore') await requireEmpty(directory);
  if (state.pending.kind === 'backup' && state.source?.handle && await directory.resolve(state.source.handle)) {
    throw new Error('Elige una carpeta de respaldo que no contenga la bóveda principal.');
  }
  // Every attempt uses a new name so an interrupted write cannot overwrite a good version.
  state.pending.name = packageName(state.pending.catalog.revision);
  const saved = await saveVersion(directory, state.pending.name, state.pending.blob);
  await verifySaved(saved);
}

async function stage(result, kind, directory) {
  state.pending = { ...result, kind, name: packageName(result.catalog.revision) };
  state.draft = null;
  route('pending');
  notice('Paquete cifrado preparado. Elige cómo guardarlo.', 'success');
  if (directory) await saveTo(directory);
}

async function shareManually() {
  const file = new File([state.pending.blob], state.pending.name, { type: 'application/zip' });
  if (!navigator.canShare?.({ files: [file] })) throw new Error('Este navegador requiere usar Descargar paquete.');
  try { await navigator.share({ files: [file] }); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('El diálogo de Archivos no está disponible. Usa Descargar paquete y mueve el archivo a la USB.');
  }
  notice('Vuelve a seleccionar el archivo de la USB para verificar el guardado.');
}

function saveManually() {
  packageDownload(state.pending.name, state.pending.blob);
  notice('Vuelve a seleccionar el archivo de la USB para verificar el guardado.');
}

async function chooseDirectory() {
  const draftForm = document.querySelector('#creation');
  const choices = draftForm ? new FormData(draftForm) : null;
  if (choices) { choices.delete('phrase'); choices.delete('confirm'); }
  state.destination = await pickDirectory();
  render();
  if (choices && state.draft?.preview) {
    const form = document.querySelector('#creation');
    for (const row of state.draft.preview.rows) {
      const alias = form.elements[`alias-${row.index}`];
      if (!alias) continue;
      alias.value = choices.get(`alias-${row.index}`) ?? '';
      form.elements[`include-${row.index}`].checked = choices.has(`include-${row.index}`);
    }
  }
  notice('Carpeta seleccionada.');
}

async function openFlow() {
  const source = await pickPackage();
  notice('');
  askPhrase('Desbloquear bóveda', async phrase => {
    const catalog = await worker('open', { blob: source.file, phrase });
    Object.assign(state, { catalog, source, pending: null, draft: null, backup: null, destination: null });
    route('vault');
    notice('Catálogo abierto.', 'success');
  });
}

async function restoreFlow() {
  const source = await pickPackage(true);
  notice('');
  askPhrase('Verificar copia', async phrase => {
    const result = await worker('verify', { blob: source.file, phrase });
    await stage(result, 'restore', state.destination);
  });
}

async function backupFlow() {
  const source = await freshSource();
  notice('');
  askPhrase('Verificar la bóveda para respaldar', async phrase => {
    const result = await worker('verify', { blob: source.file, phrase });
    if (result.catalog.tag !== state.catalog.tag) throw new Error('La versión seleccionada cambió. Vuelve a abrir la bóveda.');
    await stage(result, 'backup', state.destination);
  });
}

async function readFlow(field) {
  const source = await freshSource();
  const selected = state.selected;
  notice('');
  askPhrase('Confirmar acceso a la entrada', async phrase => {
    const value = await worker('entry', { blob: source.file, catalog: state.catalog, id: selected.id, field, phrase });
    notice('');
    if (field !== 'edit') { showField(value, field); return; }
    route('edit');
    const form = document.querySelector('#entry-form');
    for (const [key, text] of Object.entries(value)) form.elements[key].value = text;
  });
}

function go(page) {
  if (state.pending && page !== 'pending') {
    notice('Guarda o cancela la versión pendiente antes de ir a otra pantalla.', 'error');
    return;
  }
  state.draft = null;
  state.destination = null;
  state.selected = null;
  notice('');
  route(page);
}

const actions = {
  home: () => go('home'),
  'go-vault': () => go('vault'),
  'go-restore': () => go('restore'),
  open: () => run(openFlow, 'Selecciona la bóveda en la USB.'),
  new() { state.draft = {}; state.destination = null; notice(''); route('create'); },
  import() { state.draft = {}; state.destination = null; notice(''); route('import'); },
  directory: () => run(chooseDirectory, 'Selecciona una carpeta en la USB.'),
  manual() { state.destination = null; notice('La aplicación preparará un paquete para guardar manualmente.'); render(); },
  detail(button) { state.selected = state.catalog.entries.find(entry => entry.id === button.dataset.id); if (state.selected) route('detail'); },
  'new-entry'() { state.selected = null; route('edit'); },
  'edit-entry': () => run(() => readFlow('edit')),
  'read-entry': button => run(() => readFlow(button.dataset.field)),
  backup: () => run(backupFlow),
  restore: () => run(restoreFlow),
  'save-direct': () => run(async () => saveTo(await pickDirectory())),
  share: () => run(shareManually),
  download: () => run(saveManually),
  'verify-file': () => run(async () => verifySaved(await pickPackage(true))),
  discard() { const kind = state.pending.kind; state.pending = null; go(kind === 'backup' ? 'backup' : 'home'); },
  'close-dialog': closeDialog,
};

document.addEventListener('click', event => {
  const nav = event.target.closest('[data-nav]');
  const control = event.target.closest('[data-action]');
  if (nav) event.preventDefault();
  if (state.busy) return;
  if (!dialog.open) expire();
  if (nav) go(nav.dataset.nav);
  if (control?.isConnected) actions[control.dataset.action]?.(control);
  touch();
});

screen.addEventListener('submit', event => {
  event.preventDefault();
  if (state.busy) return;
  const form = event.target;
  const data = Object.fromEntries(new FormData(form));
  if (form.id === 'creation') {
    if (data.phrase !== data.confirm) { notice('Las frases maestras no coinciden.', 'error'); return; }
    if (!state.destination && directFiles()) {
      // Manual saves use the same pending verification flow as browsers without a directory picker.
      notice('El paquete se preparará para guardarlo manualmente.');
    }
    const importing = state.page === 'import';
    if (importing && !state.draft.preview) { notice('Selecciona y revisa un archivo CSV.', 'error'); return; }
    const phrase = data.phrase;
    delete data.phrase;
    delete data.confirm;
    form.elements.phrase.value = '';
    form.elements.confirm.value = '';
    const plan = importing ? state.draft.preview.rows.filter(row => data[`include-${row.index}`]).map(row => ({ index: row.index, alias: data[`alias-${row.index}`] })) : [];
    void run(async () => {
      const payload = importing ? { phrase, file: state.draft.source, fingerprint: state.draft.preview.fingerprint, plan } : { phrase };
      const result = await worker(importing ? 'import' : 'create', payload, (done, total) => notice(`Cifrando entradas · ${done} de ${total}`));
      await stage(result, 'vault', state.destination);
    });
  }
  if (form.id === 'entry-form') {
    const id = state.selected?.id;
    void run(async () => {
      const source = await freshSource();
      notice('');
      askPhrase('Guardar una nueva versión', async phrase => {
        const result = await worker('update', { blob: source.file, catalog: state.catalog, id, data, phrase });
        await stage(result, 'vault', state.source.directory);
      });
    });
  }
});

screen.addEventListener('change', event => {
  if (event.target.matches('#entry-form select')) updateEditorKind();
  if (event.target.id !== 'csv' || state.busy) return;
  const file = event.target.files[0];
  if (!file) return;
  state.draft.preview = null;
  state.draft.source = null;
  void run(async () => {
    state.draft.preview = await worker('preview', { file });
    state.draft.source = file;
    render();
    notice('CSV analizado en memoria. Revisa los alias y las filas.', 'success');
  });
});

lockButton.addEventListener('click', () => lock());
dialog.addEventListener('close', () => { if (!dialog.open) closeDialog(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && secretTimer && dialog.querySelector('[data-action="copy-field"]')) closeDialog();
  if (!document.hidden) expire();
});
document.addEventListener('keydown', () => { expire(); touch(); });
window.addEventListener('online', navigationView);
window.addEventListener('offline', navigationView);
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = undefined;
  installButton.hidden = true;
  try { await prompt.prompt(); }
  catch { notice('Puedes instalar la aplicación desde el menú del navegador.'); }
});
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('./sw.js', document.baseURI)).catch(() => notice('Este navegador no pudo preparar el inicio sin conexión.', 'error'));
}
render();
if (!window.isSecureContext) notice('Abre Encrypted Locker por HTTPS o desde localhost para usar el cifrado.', 'error');
