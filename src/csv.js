import Papa from 'papaparse';

export const MAX_ENTRIES = 1000;
const MAX_CSV_BYTES = 8 * 1024 * 1024;

function mask(value) {
  if (!value) return '';
  const [name, domain] = value.split('@');
  return `${[...name][0] ?? ''}•••${domain ? `@${domain}` : ''}`;
}

function siteLabel(url) {
  try { return new URL(url).hostname || 'Cuenta'; }
  catch { return 'Cuenta'; }
}

export async function readCsv(file) {
  if (!file?.size || file.size > MAX_CSV_BYTES) throw new Error('Elige un CSV de hasta 8 MB que contenga al menos una entrada.');
  const result = Papa.parse(await file.text(), {
    header: false,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
  });
  if (result.errors.length || result.data.length < 2 || result.data.length > MAX_ENTRIES + 1) {
    throw new Error(`El CSV debe tener encabezados válidos y entre 1 y ${MAX_ENTRIES} entradas.`);
  }
  const [header, ...data] = result.data;
  const keys = header.map(key => key.trim().toLowerCase().replace(/^\ufeff/, ''));
  if (!keys.some(key => ['password', 'login_password', 'notes', 'note'].includes(key)) || new Set(keys).size !== keys.length) {
    throw new Error('El formato del CSV no coincide con una exportación compatible.');
  }
  const exact = new Set();
  const accounts = new Set();
  return data.map((row, index) => {
    const values = Object.fromEntries(keys.map((key, i) => [key, row[i] ?? '']));
    const kind = ['note', 'securenote', 'secure_note'].includes(values.type) ? 'note' : 'account';
    const url = (values.login_uri || values.url || values.origin || '').trim();
    const username = (values.login_username || values.username || '').trim();
    const password = values.login_password || values.password || '';
    const notes = values.notes || values.note || '';
    const title = (values.name || values.title || '').trim();
    const identity = JSON.stringify([url, username, url || username ? '' : title]);
    const fingerprint = JSON.stringify([kind, title, url, username, password, notes]);
    let status = 'ready';
    if (row.length !== keys.length || !['', undefined, '0', '1', 'login', 'password', 'note', 'securenote', 'secure_note'].includes(values.type)) status = 'unsupported';
    else if (kind === 'note' ? !notes.trim() : !password) status = 'missing';
    else if (exact.has(fingerprint)) status = 'duplicate';
    else if (kind === 'account' && accounts.has(identity)) status = 'conflict';
    if (status === 'ready' || status === 'conflict') {
      exact.add(fingerprint);
      if (kind === 'account') accounts.add(identity);
    }
    return {
      index, status, kind, label: kind === 'note' ? 'Nota' : siteLabel(url), maskedUser: mask(username),
      alias: ` ${kind === 'note' ? 'Nota' : 'Acceso'} ${String(index + 1).padStart(2, '0')}`.trim(),
      fields: { url, username, password, notes },
    };
  });
}

export function importPreview(records) {
  return records.map(({ fields, ...summary }) => summary);
}

export function selectedImports(records, plan) {
  if (!Array.isArray(plan) || !plan.length) throw new Error('Selecciona al menos una entrada para importar.');
  const seen = new Set();
  return plan.map(({ index, alias }) => {
    const record = records[index];
    if (!record || seen.has(index) || !['ready', 'conflict'].includes(record.status)) {
      throw new Error('Revisa las filas seleccionadas antes de importar.');
    }
    seen.add(index);
    return { ...record.fields, kind: record.kind, alias };
  });
}
