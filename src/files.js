const packageType = { description: 'Bóveda Encrypted Locker', accept: { 'application/zip': ['.zip'] } };

export const directFiles = () => typeof window.showDirectoryPicker === 'function' && typeof window.showOpenFilePicker === 'function';

export async function pickPackage(manual = false) {
  if (!manual && typeof window.showOpenFilePicker === 'function') {
    const [handle] = await window.showOpenFilePicker({ types: [packageType], multiple: false });
    return { file: await handle.getFile(), handle, directory: null };
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,application/zip';
  input.hidden = true;
  document.body.append(input);
  return new Promise((resolve, reject) => {
    function complete() {
      const file = input.files[0];
      input.remove();
      if (file) resolve({ file, handle: null, directory: null });
      else reject(new DOMException('Selección cancelada.', 'AbortError'));
    }
    input.addEventListener('change', complete, { once: true });
    input.addEventListener('cancel', complete, { once: true });
    try { input.click(); }
    catch (error) { input.remove(); reject(error); }
  });
}

export function pickDirectory() {
  return window.showDirectoryPicker({ mode: 'readwrite' });
}

export async function requireEmpty(directory) {
  for await (const child of directory.keys()) {
    if (child) throw new Error('Elige una carpeta vacía para restaurar la bóveda.');
  }
}

export function packageName(revision) {
  const now = new Date().toISOString().replace(/[:.]/g, '-');
  return `locker-v${String(revision).padStart(4, '0')}-${now}-${crypto.randomUUID().slice(0, 8)}.locker.zip`;
}

export async function saveVersion(directory, name, blob) {
  try {
    await directory.getFileHandle(name);
    throw new Error('Ya existe un archivo con ese nombre. Vuelve a preparar la copia.');
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error;
  }
  const handle = await directory.getFileHandle(name, { create: true });
  const writer = await handle.createWritable({ mode: 'exclusive' });
  try {
    await writer.write(blob);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
  return { file: await handle.getFile(), handle, directory };
}

export function packageDownload(name, blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
