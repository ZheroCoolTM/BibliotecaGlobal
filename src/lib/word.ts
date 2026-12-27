import source from 'legacy-doc/src/docToText.js?raw';

// Parse untrusted binary Word files off the UI thread. Only a text result is accepted.
export async function legacyWord(bytes: Uint8Array, signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
  const workerScript = new Blob([source, '\nself.onmessage = e => self.postMessage(self.docToText(e.data));'], { type: 'text/javascript' });
  const url = URL.createObjectURL(workerScript);
  const worker = new Worker(url);
  const failed = new Error('El archivo DOC no es un documento de Word 97-2003 legible. Puede estar protegido, dañado o en otro formato.');
  let timer = 0;
  let stop: () => void = () => {};
  try {
    return await new Promise<string>((resolve, reject) => {
      stop = () => reject(failed);
      timer = window.setTimeout(stop, 7000);
      signal.addEventListener('abort', stop, { once: true });
      worker.onerror = stop;
      worker.onmessage = e => typeof e.data === 'string' ? resolve(e.data) : stop();
      worker.postMessage(bytes, [bytes.buffer]);
    });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    worker.terminate();
    URL.revokeObjectURL(url);
  }
}