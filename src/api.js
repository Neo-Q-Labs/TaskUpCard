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

/* Put back one change by its undo id (managers and admins — the change they just made). */
export const undo = (id) => api(`/nexus/undo/${encodeURIComponent(id)}`, { method: 'POST' });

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
