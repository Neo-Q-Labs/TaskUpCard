/* Command Console's API client. Everything goes to the shared backend: sign-in at /api/auth,
   the console's own data under /api/console. In development Vite proxies /api; a production
   build calls VITE_API_URL. */
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const KEY = 'cc_token';
export const token = {
  get: () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } },
  set: (t) => { try { localStorage.setItem(KEY, t); } catch { /* private window */ } },
  clear: () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } },
};

let onSignedOut = () => {};
export const whenSignedOut = (fn) => { onSignedOut = fn; };

/* Put back one change by its undo id — through the console's own undo (Phase 4): a freelancer's
   account cannot reach the platform's other routes, and the console undoes only its own actions. */
export const undo = (id) => api(`/console/undo/${encodeURIComponent(id)}`, { method: 'POST' });

/* One file to a task, with progress (Phase 4). XMLHttpRequest, because fetch cannot report upload
   progress; the server sends it on to SharePoint and answers with the file's record. */
export function uploadFile(taskId, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/api/console/tasks/${encodeURIComponent(taskId)}/files`);
    const t = token.get();
    if (t) xhr.setRequestHeader('Authorization', `Bearer ${t}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let data = null; try { data = JSON.parse(xhr.responseText); } catch { /* empty */ }
      if (xhr.status === 401) { token.clear(); onSignedOut(); }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
      const e = new Error(data?.message || `The server answered ${xhr.status}`); e.status = xhr.status; e.data = data; return reject(e);
    };
    xhr.onerror = () => { const e = new Error('Command Console cannot reach its server right now.'); e.status = 0; reject(e); };
    const fd = new FormData();
    fd.append('files', file, file.name);
    xhr.send(fd);
  });
}

/* A file's short-lived download link (checked against the task on the server), opened at once. */
export async function openFile(id) {
  const r = await api(`/console/files/${encodeURIComponent(id)}/download`);
  window.open(r.url, '_blank', 'noopener');
  return r;
}

/* A multipart request (Phase 6: the import's export file). `read` marks a request that changes
   nothing (the dry run), so the write guard does not cover the screen each time a choice changes. */
export async function apiForm(path, form, { read = false } = {}) {
  const t = token.get();
  let r;
  try {
    r = await fetch(`${BASE}/api${path}`, { method: 'POST', headers: t ? { Authorization: `Bearer ${t}` } : {}, body: form, ...(read ? { __guarded: true } : {}) });
  } catch {
    const e = new Error('Command Console cannot reach its server right now. Check your connection and try again.'); e.status = 0; throw e;
  }
  let data = null;
  try { data = await r.json(); } catch { /* empty */ }
  if (r.status === 401) { token.clear(); onSignedOut(); }
  if (!r.ok) { const e = new Error(data?.message || `The server answered ${r.status}`); e.status = r.status; e.data = data; throw e; }
  const u = r.headers.get('X-Nx-Undo');
  if (u && data && typeof data === 'object') Object.defineProperty(data, '__undo', { value: u, enumerable: false });
  return data;
}

export async function api(path, { method = 'GET', body } = {}) {
  const t = token.get();
  let r;
  try {
    r = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const e = new Error('Command Console cannot reach its server right now. Check your connection and try again.'); e.status = 0; throw e;
  }
  let data = null;
  try { data = await r.json(); } catch { /* empty */ }
  if (r.status === 401 && !path.startsWith('/auth/')) { token.clear(); onSignedOut(); }
  if (!r.ok) { const e = new Error(data?.message || `The server answered ${r.status}`); e.status = r.status; e.data = data; throw e; }
  /* an undoable change says so in a header; it rides on the answer, unseen by JSON */
  const undo = r.headers.get('X-Nx-Undo');
  if (undo && data && typeof data === 'object') Object.defineProperty(data, '__undo', { value: undo, enumerable: false });
  return data;
}
