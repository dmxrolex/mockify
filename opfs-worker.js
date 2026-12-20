// Dedicated Worker for Origin Private File System (OPFS) random-access disk I/O via
// FileSystemSyncAccessHandle. Unlike main-thread createWritable(), createSyncAccessHandle()
// works in Android WebView 109+ (Telegram Android) and iOS WebView 15.2+, keeping large
// source videos and exported MP4 files on flash storage instead of WebView renderer RAM.

const handles = new Map();

async function getRoot() {
  return navigator.storage.getDirectory();
}

self.onmessage = async ({ data: msg }) => {
  const { id, op } = msg;
  try {
    if (op === 'open') {
      const root = await getRoot();
      if (msg.prunePrefix && typeof root.keys === 'function') {
        const keep = new Set(msg.keep ?? []);
        for await (const key of root.keys()) {
          if (key.startsWith(msg.prunePrefix) && !keep.has(key) && !handles.has(key)) {
            await root.removeEntry(key).catch(() => {});
          }
        }
      }
      const fileHandle = await root.getFileHandle(msg.name, { create: true });
      const access = await fileHandle.createSyncAccessHandle();
      if (msg.truncate !== false) access.truncate(0);
      handles.set(msg.name, access);
      self.postMessage({ id, ok: true });
    } else if (op === 'write') {
      const access = handles.get(msg.name);
      if (!access) throw new Error('OPFS handle not open.');
      const bytes = msg.data instanceof Uint8Array ? msg.data : new Uint8Array(msg.data);
      access.write(bytes, { at: msg.position });
      self.postMessage({ id, ok: true });
    } else if (op === 'close') {
      const access = handles.get(msg.name);
      if (access) {
        handles.delete(msg.name);
        try { access.flush(); } catch {}
        try { access.close(); } catch {}
      }
      self.postMessage({ id, ok: true });
    } else if (op === 'remove') {
      const access = handles.get(msg.name);
      if (access) {
        handles.delete(msg.name);
        try { access.close(); } catch {}
      }
      const root = await getRoot();
      await root.removeEntry(msg.name).catch(() => {});
      self.postMessage({ id, ok: true });
    } else {
      throw new Error(`Unknown OPFS op: ${op}`);
    }
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || String(error) });
  }
};
