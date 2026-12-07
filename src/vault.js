import kdbx from 'kdbxweb';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { argon2id } from 'hash-wasm';
import { BlobReader, BlobWriter, Uint8ArrayWriter, ZipReader, ZipWriter } from '@zip.js/zip.js';
import { MAX_ENTRIES } from './csv.js';

// KDBX needs an XML implementation inside a worker and in Node-based tests.
globalThis.DOMParser ??= class extends DOMParser {
  constructor() { super({ onError() { throw new Error('Documento XML inválido.'); } }); }
};
globalThis.XMLSerializer ??= XMLSerializer;

const { BinaryStream, ByteUtils, Consts, Credentials, CryptoEngine, Int64, Kdbx, KdbxContext, KdbxHeader, ProtectedValue, VarDictionary } = kdbx;
const MEMORY_KIB = 64 * 1024;
const PASSES = 3;
const LANES = 4;
const CATALOG = 'catalog.kdbx';
const RECORD_NAME = /^entries\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.kdbx$/;
const HASH = /^[0-9a-f]{64}$/;
const FORMAT = 1;
const MAX_FILE = 8 * 1024 * 1024;
const MAX_PACKAGE = 128 * 1024 * 1024;
const encoder = new TextEncoder();

CryptoEngine.setArgon2Impl((password, salt, memorySize, iterations, hashLength, parallelism, type, version) => {
  if (type !== 2 || version !== 0x13 || memorySize !== MEMORY_KIB || iterations !== PASSES || parallelism !== LANES || hashLength !== 32) {
    throw new Error('Los parámetros de Argon2id de este archivo no son compatibles.');
  }
  return argon2id({ password: new Uint8Array(password), salt: new Uint8Array(salt), memorySize, iterations, hashLength, parallelism, outputType: 'binary' });
});

const recordPath = id => `entries/${id}.kdbx`;
const zipOptions = { useWebWorkers: false };
const formatError = () => new Error('El paquete de la bóveda está incompleto, alterado o usa un formato incompatible.');

export async function digest(data) {
  const bytes = data instanceof Blob ? await data.arrayBuffer() : data;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function validatePhrase(phrase) {
  if (typeof phrase !== 'string' || [...phrase].length < 14 || phrase.length > 1024 || !phrase.trim()) {
    throw new Error('Usa una frase maestra de al menos 14 caracteres.');
  }
}

function credentials(phrase) {
  validatePhrase(phrase);
  const bytes = encoder.encode(phrase);
  try { return new Credentials(ProtectedValue.fromBinary(bytes)); }
  finally { bytes.fill(0); }
}

async function encodeKdbx(fields, phrase, metadata) {
  const db = Kdbx.create(credentials(phrase), 'Encrypted Locker');
  db.setKdf(Consts.KdfId.Argon2id);
  db.header.compression = Consts.CompressionAlgorithm.None;
  const parameters = db.header.kdfParameters;
  parameters.set('M', VarDictionary.ValueType.UInt64, Int64.from(MEMORY_KIB * 1024));
  parameters.set('I', VarDictionary.ValueType.UInt64, Int64.from(PASSES));
  parameters.set('P', VarDictionary.ValueType.UInt32, LANES);
  const group = db.getDefaultGroup();
  db.meta.recycleBinEnabled = false;
  db.meta.recycleBinUuid = undefined;
  group.groups.length = 0;
  const record = db.createEntry(group);
  for (const [name, value] of Object.entries(fields)) record.fields.set(name, value);
  record.fields.set('LockerMetadata', ProtectedValue.fromString(JSON.stringify(metadata)));
  const bytes = await db.save();
  if (bytes.byteLength > MAX_FILE) throw new Error('La entrada supera el tamaño permitido.');
  return new Blob([bytes]);
}

function getText(record, name) {
  const value = record.fields.get(name);
  return value instanceof ProtectedValue ? value.getText() : typeof value === 'string' ? value : '';
}

async function decodeKdbx(blob, phrase) {
  const bytes = await blob.arrayBuffer();
  try {
    const context = new KdbxContext({ kdbx: new Kdbx() });
    const header = KdbxHeader.read(new BinaryStream(bytes), context);
    const parameters = header.kdfParameters;
    if (header.versionMajor !== 4 || header.compression !== Consts.CompressionAlgorithm.None || header.dataCipherUuid.toString() !== Consts.CipherId.Aes ||
        ByteUtils.bytesToBase64(parameters.get('$UUID')) !== Consts.KdfId.Argon2id ||
        Number(parameters.get('M')) !== MEMORY_KIB * 1024 || Number(parameters.get('I')) !== PASSES || parameters.get('P') !== LANES || parameters.get('V') !== 0x13) throw formatError();
    const db = await Kdbx.load(bytes, credentials(phrase));
    const group = db.getDefaultGroup();
    if (group.entries.length !== 1 || group.groups.length) throw formatError();
    const record = group.entries[0];
    return { record, metadata: JSON.parse(getText(record, 'LockerMetadata')) };
  } catch (error) {
    if (error.code === 'InvalidKey') throw new Error('La frase maestra no coincide o el archivo fue alterado.');
    throw formatError();
  }
}

function validateCatalog(catalog, files) {
  if (catalog?.format !== FORMAT || typeof catalog.id !== 'string' || !RECORD_NAME.test(recordPath(catalog.id)) ||
      !Number.isSafeInteger(catalog.revision) || catalog.revision < 1 || Number.isNaN(Date.parse(catalog.updated)) ||
      !Array.isArray(catalog.entries) || catalog.entries.length > MAX_ENTRIES || catalog.entries.length + 1 !== files.size) throw formatError();
  const seen = new Set();
  for (const entry of catalog.entries) {
    if (typeof entry?.id !== 'string' || !RECORD_NAME.test(recordPath(entry.id)) || !files.has(recordPath(entry.id)) || seen.has(entry.id) ||
        !HASH.test(entry.hash) || typeof entry.alias !== 'string' || !entry.alias.trim() || entry.alias.length > 80 || !['account', 'note'].includes(entry.kind)) throw formatError();
    seen.add(entry.id);
  }
}

async function readArchive(blob, action) {
  if (!(blob instanceof Blob) || blob.size < 22 || blob.size > MAX_PACKAGE) throw formatError();
  const reader = new ZipReader(new BlobReader(blob), zipOptions);
  try {
    const files = new Map();
    for await (const item of reader.getEntriesGenerator()) {
      if (files.size > MAX_ENTRIES || item.directory || item.encrypted || item.compressionMethod !== 0 ||
          (item.filename !== CATALOG && !RECORD_NAME.test(item.filename)) || files.has(item.filename) ||
          item.uncompressedSize < 1 || item.uncompressedSize > MAX_FILE || item.compressedSize !== item.uncompressedSize) throw formatError();
      files.set(item.filename, item);
    }
    if (!files.has(CATALOG)) throw formatError();
    const read = async path => {
      try { return await files.get(path).getData(new BlobWriter(), { ...zipOptions, checkSignature: true }); }
      catch { throw formatError(); }
    };
    return await action({ files, read });
  } finally { await reader.close(); }
}

async function writeArchive(catalog, encryptedFiles, phrase) {
  const manifest = await encodeKdbx({ Title: 'Encrypted Locker catalog' }, phrase, catalog);
  const writer = new ZipWriter(new BlobWriter('application/zip'), zipOptions);
  try {
    for (const [path, blob] of encryptedFiles) await writer.add(path, new BlobReader(blob), { ...zipOptions, level: 0 });
    await writer.add(CATALOG, new BlobReader(manifest), { ...zipOptions, level: 0 });
  } catch (error) {
    await writer.close().catch(() => {});
    throw error;
  }
  const blob = await writer.close();
  if (blob.size > MAX_PACKAGE) throw new Error('La bóveda supera el tamaño permitido de 128 MB.');
  return { blob, catalog: { ...catalog, tag: await digest(manifest) }, fingerprint: await digest(blob) };
}

async function encodeEntry(vaultId, id, data, phrase) {
  const alias = String(data.alias ?? '').trim();
  if (!alias || alias.length > 80 || !['account', 'note'].includes(data.kind)) throw new Error('Escribe un alias válido para la entrada.');
  const details = {};
  for (const key of ['url', 'username', 'password', 'notes']) {
    const value = String(data[key] ?? '');
    if (value.length > (key === 'notes' ? 65_536 : 4096) || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new Error('Un campo es demasiado largo o contiene caracteres incompatibles.');
    details[key] = value;
  }
  if (data.kind === 'note' ? !details.notes.trim() : !details.password) throw new Error('Completa la contraseña o el contenido de la nota.');
  const blob = await encodeKdbx({
    Title: alias,
    URL: ProtectedValue.fromString(data.kind === 'account' ? details.url : ''),
    UserName: ProtectedValue.fromString(data.kind === 'account' ? details.username : ''),
    Password: ProtectedValue.fromString(data.kind === 'account' ? details.password : ''),
    Notes: ProtectedValue.fromString(details.notes),
  }, phrase, { format: FORMAT, vaultId, id, kind: data.kind });
  return { blob, entry: { id, alias, kind: data.kind, hash: await digest(blob) } };
}

export async function createVault(phrase, records = [], progress = () => {}) {
  validatePhrase(phrase);
  if (records.length > MAX_ENTRIES) throw new Error(`El máximo es de ${MAX_ENTRIES} entradas.`);
  const catalog = { format: FORMAT, id: crypto.randomUUID(), revision: 1, updated: new Date().toISOString(), entries: [] };
  const files = new Map();
  for (const data of records) {
    const id = crypto.randomUUID();
    const { blob, entry } = await encodeEntry(catalog.id, id, data, phrase);
    files.set(recordPath(id), blob);
    catalog.entries.push(entry);
    progress(catalog.entries.length, records.length);
  }
  return writeArchive(catalog, files, phrase);
}

async function loadCatalog(archive, phrase) {
  const manifest = await archive.read(CATALOG);
  const { metadata } = await decodeKdbx(manifest, phrase);
  validateCatalog(metadata, archive.files);
  return { ...metadata, tag: await digest(manifest) };
}

export function openVault(blob, phrase) {
  return readArchive(blob, archive => loadCatalog(archive, phrase));
}

export function verifyVault(blob, phrase) {
  return readArchive(blob, async archive => {
    const catalog = await loadCatalog(archive, phrase);
    for (const entry of catalog.entries) {
      if (await digest(await archive.read(recordPath(entry.id))) !== entry.hash) throw formatError();
    }
    return { blob, catalog, fingerprint: await digest(blob) };
  });
}

export function readEntry(blob, catalog, id, phrase, field) {
  return readArchive(blob, async archive => {
    if (await digest(await archive.read(CATALOG)) !== catalog.tag) throw new Error('La versión cambió. Vuelve a abrir la bóveda.');
    const selected = catalog.entries.find(entry => entry.id === id);
    if (!selected || !archive.files.has(recordPath(id))) throw formatError();
    const encrypted = await archive.read(recordPath(id));
    if (await digest(encrypted) !== selected.hash) throw formatError();
    const { record, metadata } = await decodeKdbx(encrypted, phrase);
    if (metadata?.format !== FORMAT || metadata.vaultId !== catalog.id || metadata.id !== id || metadata.kind !== selected.kind) throw formatError();
    const fields = { username: 'UserName', password: 'Password', url: 'URL', notes: 'Notes' };
    if (field === 'edit') return Object.fromEntries(Object.entries(fields).map(([key, name]) => [key, getText(record, name)]));
    if (!Object.hasOwn(fields, field)) throw new Error('Elige un campo de la entrada.');
    return getText(record, fields[field]);
  });
}

export function saveEntry(blob, expected, id, data, phrase) {
  return readArchive(blob, async archive => {
    const current = await loadCatalog(archive, phrase);
    if (current.tag !== expected.tag) throw new Error('La versión cambió. Vuelve a abrir la bóveda.');
    if (id && !current.entries.some(entry => entry.id === id)) throw formatError();
    if (!id && current.entries.length >= MAX_ENTRIES) throw new Error(`El máximo es de ${MAX_ENTRIES} entradas.`);
    const entryId = id || crypto.randomUUID();
    const replacement = await encodeEntry(current.id, entryId, data, phrase);
    const files = new Map();
    for (const record of current.entries) {
      if (record.id === entryId) continue;
      const existing = await archive.read(recordPath(record.id));
      if (await digest(existing) !== record.hash) throw formatError();
      files.set(recordPath(record.id), existing);
    }
    files.set(recordPath(entryId), replacement.blob);
    const entries = id ? current.entries.map(entry => entry.id === id ? replacement.entry : entry) : [...current.entries, replacement.entry];
    const { tag, ...manifest } = current;
    return writeArchive({ ...manifest, entries, revision: current.revision + 1, updated: new Date().toISOString() }, files, phrase);
  });
}
