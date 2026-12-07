import assert from 'node:assert/strict';
import test from 'node:test';
import { BlobReader, BlobWriter, ZipReader, ZipWriter } from '@zip.js/zip.js';
import { createVault, openVault, readEntry, saveEntry, verifyVault } from '../src/vault.js';
import { importPreview, readCsv, selectedImports } from '../src/csv.js';

const phrase = 'frase ficticia de prueba para Encrypted Locker';
const account = { alias: 'Correo de prueba', kind: 'account', username: 'ana@example.test', password: 'solo-datos-de-prueba' };
const note = { alias: 'Nota de prueba', kind: 'note', notes: 'contenido ficticio' };

test('crea y vuelve a abrir un catálogo vacío, protegido con frase maestra', async () => {
  const created = await createVault(phrase);
  assert.equal((await openVault(created.blob, phrase)).entries.length, 0);
  assert.equal((await verifyVault(created.blob, phrase)).fingerprint, created.fingerprint);
  await assert.rejects(openVault(created.blob, 'otra frase maestra de prueba'), /frase maestra|alterado/);
});

test('una consulta solo abre el archivo seleccionado y la verificación detecta archivos alterados', async () => {
  const created = await createVault(phrase, [account, note]);
  const catalog = await openVault(created.blob, phrase);
  const [first, second] = catalog.entries;
  const reader = new ZipReader(new BlobReader(created.blob), { useWebWorkers: false });
  const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false });
  try {
    for (const file of await reader.getEntries()) {
      const data = await file.getData(new BlobWriter());
      const output = file.filename === `entries/${second.id}.kdbx` ? new Blob(['entrada alterada']) : data;
      await writer.add(file.filename, new BlobReader(output), { level: 0 });
    }
  } finally { await reader.close(); }
  const altered = await writer.close();
  assert.equal(await readEntry(altered, catalog, first.id, phrase, 'password'), account.password);
  await assert.rejects(readEntry(altered, catalog, second.id, phrase, 'notes'), /alterado/);
  await assert.rejects(verifyVault(altered, phrase), /alterado/);
});

test('la edición escribe una nueva versión sin modificar la anterior', async () => {
  const original = await createVault(phrase, [account]);
  const [entry] = original.catalog.entries;
  const updated = await saveEntry(original.blob, original.catalog, entry.id, { ...account, password: 'segunda contraseña ficticia' }, phrase);
  assert.equal(updated.catalog.revision, original.catalog.revision + 1);
  assert.equal(await readEntry(original.blob, original.catalog, entry.id, phrase, 'password'), account.password);
  assert.equal(await readEntry(updated.blob, updated.catalog, entry.id, phrase, 'password'), 'segunda contraseña ficticia');
  await assert.rejects(saveEntry(updated.blob, original.catalog, entry.id, account, phrase), /versión cambió/);
});

test('el CSV clasifica duplicados, conflictos y faltantes sin incluir contraseñas en la vista previa', async () => {
  const csv = new Blob(['name,url,username,password,note\r\nCorreo,https://example.test,ana@example.test,uno,\r\nCorreo,https://example.test,ana@example.test,uno,\r\nCorreo,https://example.test,ana@example.test,dos,\r\nSin clave,https://second.test,ana,,\r\n']);
  const rows = await readCsv(csv);
  const preview = importPreview(rows);
  assert.deepEqual(preview.map(row => row.status), ['ready', 'duplicate', 'conflict', 'missing']);
  assert.ok(preview.every(row => !Object.hasOwn(row, 'fields')));
  assert.equal(selectedImports(rows, [{ index: 2, alias: 'Cuenta alternativa' }])[0].password, 'dos');
  assert.throws(() => selectedImports(rows, [{ index: 1, alias: 'Duplicada' }]), /filas seleccionadas/);
});
