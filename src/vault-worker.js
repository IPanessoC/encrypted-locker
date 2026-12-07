import { createVault, digest, openVault, readEntry, saveEntry, verifyVault } from './vault.js';
import { importPreview, readCsv, selectedImports } from './csv.js';

const actions = {
  create: ({ phrase }) => createVault(phrase),
  async preview({ file }) {
    return { rows: importPreview(await readCsv(file)), fingerprint: await digest(file) };
  },
  async import({ file, fingerprint, plan, phrase }, progress) {
    if (await digest(file) !== fingerprint) throw new Error('El CSV cambió. Vuelve a revisar las filas.');
    return createVault(phrase, selectedImports(await readCsv(file), plan), progress);
  },
  open: ({ blob, phrase }) => openVault(blob, phrase),
  verify: ({ blob, phrase }) => verifyVault(blob, phrase),
  entry: ({ blob, catalog, id, phrase, field }) => readEntry(blob, catalog, id, phrase, field),
  update: ({ blob, catalog, id, data, phrase }) => saveEntry(blob, catalog, id, data, phrase),
  digest: ({ blob }) => digest(blob),
};

self.addEventListener('message', async ({ data }) => {
  try {
    const progress = (done, total) => self.postMessage({ progress: [done, total] });
    const result = await actions[data.operation](data.payload, progress);
    self.postMessage({ result });
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : 'No se pudo completar la operación.';
    self.postMessage({ error: message });
  }
}, { once: true });
