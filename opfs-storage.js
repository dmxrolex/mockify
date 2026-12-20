// Client bridge to opfs-worker.js (FileSystemSyncAccessHandle). Keeps large source
// recordings and exported MP4 files disk-backed in Android WebView & iOS WebView so the
// renderer process never holds 60-150 MB of in-memory Blobs/ArrayBuffers.

const MEDIA_PREFIX = 'mockify-media-';
const EXPORT_PREFIX = 'mockify-export-';
const COPY_SLICE = 2 * 1024 * 1024;
const activeMediaFiles = new Set();

let worker = null;
let workerFailed = false;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (workerFailed || typeof Worker === 'undefined' || !navigator.storage?.getDirectory) return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./opfs-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const entry = pending.get(data.id);
        if (!entry) return;
        pending.delete(data.id);
        if (data.ok) entry.resolve();
        else entry.reject(new Error(data.error || 'OPFS operation failed.'));
      };
      worker.onerror = () => {
        workerFailed = true;
        for (const entry of pending.values()) entry.reject(new Error('OPFS worker error.'));
        pending.clear();
        try { worker?.terminate(); } catch {}
        worker = null;
      };
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return worker;
}

function call(msg, transfer = []) {
  const w = getWorker();
  if (!w) return Promise.reject(new Error('OPFS worker unavailable.'));
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    try {
      w.postMessage({ ...msg, id }, transfer);
    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}

let prunedMediaOnce = false;

// Copy a picked File (>2 MB) onto OPFS disk in 2 MB slices so Android picker revocation never
// causes NotReadableError AND the source video uses ~0 MB of persistent renderer RAM.
export async function stageFileToOpfs(file) {
  if (!navigator.storage?.getDirectory || !getWorker()) return null;
  const name = `${MEDIA_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2)}.bin`;
  try {
    const prunePrefix = prunedMediaOnce ? null : MEDIA_PREFIX;
    await call({ op: 'open', name, prunePrefix, keep: [...activeMediaFiles] });
    prunedMediaOnce = true;
    for (let offset = 0; offset < file.size; offset += COPY_SLICE) {
      const slice = await file.slice(offset, Math.min(file.size, offset + COPY_SLICE)).arrayBuffer();
      const view = new Uint8Array(slice);
      await call({ op: 'write', name, position: offset, data: view }, [view.buffer]);
    }
    await call({ op: 'close', name });
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(name);
    const diskFile = await handle.getFile();
    // Wrapping in Blob preserves disk backing while ensuring instanceof File is false so cloned
    // playback/thumbnail <video> elements never re-stage the same file.
    const typed = new Blob([diskFile], { type: file.type || '' });
    activeMediaFiles.add(name);
    return { blob: typed, opfsName: name };
  } catch {
    await call({ op: 'remove', name }).catch(() => {});
    return null;
  }
}

export function releaseOpfsMedia(opfsName) {
  if (!opfsName) return;
  activeMediaFiles.delete(opfsName);
  void call({ op: 'remove', name: opfsName }).catch(() => {});
}

// Open a random-access OPFS disk writer via SyncAccessHandle for StreamTarget + fastStart:'reserve'.
export async function openOpfsExportWriter() {
  if (!navigator.storage?.getDirectory || !getWorker()) return null;
  const name = `${EXPORT_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`;
  try {
    await call({ op: 'open', name, prunePrefix: EXPORT_PREFIX });
    let closed = false;
    const stream = new WritableStream({
      async write(chunk) {
        const copy = chunk.data.slice();
        await call({ op: 'write', name, position: chunk.position, data: copy }, [copy.buffer]);
      },
      async close() {
        if (!closed) {
          closed = true;
          await call({ op: 'close', name });
        }
      },
      async abort() {
        if (!closed) {
          closed = true;
          await call({ op: 'remove', name }).catch(() => {});
        }
      },
    });
    return {
      stream,
      async toBlob() {
        if (!closed) {
          closed = true;
          await call({ op: 'close', name });
        }
        const root = await navigator.storage.getDirectory();
        const handle = await root.getFileHandle(name);
        const file = await handle.getFile();
        return new Blob([file], { type: 'video/mp4' });
      },
      async discard() {
        closed = true;
        await call({ op: 'remove', name }).catch(() => {});
      },
    };
  } catch {
    await call({ op: 'remove', name }).catch(() => {});
    return null;
  }
}
