/* ══ One write at a time, and visibly so — all of TVA ═══════════════════════════════
   Three identical stints were saved on one seat in three seconds (Nexus, 12 Oct 2026): a
   save that gave no sign it was working, clicked until something happened. Nexus fixed
   it in its own fetch helper; this is the same guard for every app in the suite.

     · the same write while it is still in flight → the same answer; nothing re-sent
     · the same write again within two seconds of succeeding → the same answer; nothing
       re-sent (the second click of a double-click that lands after a fast reply)
     · while a save runs, WriteStatus covers the screen with a clear layer so a click
       lands on nothing, and after a moment says what is being saved

   "The same write" is method + URL + body: two different saves are never merged.

   WHERE IT SITS. Not on each of the suite's buttons — the next button added forgets.
   Every write leaves through `fetch` (Timesheet, Settings, push) or axios (Cerebro,
   SkyNet), so installWriteGuard() wraps those two doors once, before any app code loads.
   Nexus keeps its own helper (nexusv3/writeGuard.js) on this same store and marks its
   requests so they are not guarded twice.

   A SLOW SAVE IS NEVER ABANDONED. After a few seconds it can be sent to the background
   (Keep working): the screen comes back, the save runs to the end, and the page that
   started it still reports how it went.

   LONG JOBS AND PREVIEWS are de-duplicated but never cover the screen: SkyNet's
   generation and export, AI tests and probes, LeetCode/GitHub previews and syncs, push
   subscriptions, exports. A four-minute deck build must not freeze the app. */

const inflight = new Map();     // key → { id, key, label, startedAt, controller, promise, shield, detached }
const recent = new Map();       // key → { at, data }
const subs = new Set();
const REPEAT_MS = 2000;
let seq = 0;

const notify = () => subs.forEach((f) => { try { f(); } catch { /* a listener's problem */ } });

export const subscribeWrites = (f) => { subs.add(f); return () => subs.delete(f); };
export const currentWrites = () => [...inflight.values()];

/* What the person is waiting for, in their words, from the request alone. Generic: an
   app with better words passes its own `label` (Nexus does). */
const LABELS = [
  [/\/timesheet\/bulk$/, 'Saving the entries'],
  [/\/timesheet(\/|$)/, 'Saving the entry'],
  [/\/date-change-requests?|\/requests?\//, 'Recording the request'],
  [/\/users(\/|$)/, 'Saving the user'],
  [/\/settings(\/|$)/, 'Saving the settings'],
  [/\/dropdowns(\/|$)/, 'Saving the list'],
  [/\/cerebro\/cards\/[^/]+\/comments|\/comments\//, 'Posting the comment'],
  [/\/cerebro\//, 'Saving the card'],
  [/\/competency\/certifications/, 'Saving the certification'],
  [/\/competency\//, 'Saving the profile'],
  [/\/leetcode|\/github/, 'Saving the profile'],
  [/\/bank\/|\/presentations/, 'Saving the content bank'],
  [/\/ai\/admin|\/admin\//, 'Saving the settings'],
];
export function labelFor(method, path) {
  const p = String(path || '').split('?')[0];
  const hit = LABELS.find(([rx]) => rx.test(p));
  if (hit) return hit[1];
  return String(method).toUpperCase() === 'DELETE' ? 'Deleting' : 'Saving';
}

/**
 * Run `send(signal)` as a guarded write.
 *   label   what is being saved, in words (else worked out from the path)
 *   shield  false for a write that must not cover the screen (a preview, a long job)
 *   bodyKey the body as a string, when `body` is not plain JSON
 *   share   hands each caller its own copy of a shared answer — a fetch Response can be
 *           read only once, so every caller gets a clone and the original stays unread
 *   ok      whether an answer may be remembered for the repeat window. A fetch that came
 *           back 4xx/5xx does not throw, and remembering it would hand the failure straight
 *           back to the person trying again — so only a success is remembered.
 */
export function guardWrite({ method, path, body, bodyKey, signal, shield = true, label, share, ok = () => true }, send) {
  const m = String(method).toUpperCase();
  const key = `${m} ${path} ${bodyKey !== undefined ? bodyKey : body === undefined ? '' : JSON.stringify(body)}`;
  const out = (p) => (share ? p.then(share) : p);
  const live = inflight.get(key);
  if (live) return out(live.promise);
  const done = recent.get(key);
  if (done && Date.now() - done.at < REPEAT_MS) return out(Promise.resolve(done.data));

  const controller = new AbortController();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const entry = { id: ++seq, key, label: label || labelFor(m, path), startedAt: Date.now(), controller, shield, detached: false };
  /* Additive (16 Nov 2026): every guarded write is announced as a `tva:write` window event —
     phase start / done / fail — so a screen can react to saves it did not make itself (the
     Ms Minutes mascot acts out "saving", "saved", "that didn't go through"). Listening is
     optional; nothing here depends on anyone hearing it. */
  const emit = (phase) => {
    try { window.dispatchEvent(new CustomEvent('tva:write', { detail: { phase, method: m, path, label: entry.label } })); } catch { /* no window */ }
  };
  emit('start');
  entry.promise = (async () => {
    try {
      const data = await send(controller.signal);
      if (!ok(data)) { emit('fail'); return data; }
      recent.set(key, { at: Date.now(), data });
      setTimeout(() => { const r = recent.get(key); if (r && Date.now() - r.at >= REPEAT_MS) recent.delete(key); }, REPEAT_MS + 50);
      emit('done');
      return data;
    } catch (e) {
      emit('fail');
      throw e;
    } finally {
      inflight.delete(key);
      notify();
    }
  })();
  inflight.set(key, entry);
  notify();
  return out(entry.promise);
}

/** Give the screen back while a slow write finishes in the background (Keep working). */
export function detachWrite(id) {
  const e = [...inflight.values()].find((x) => x.id === id);
  if (!e) return;
  e.detached = true;
  notify();
}

/* ── the two doors ─────────────────────────────────────────────────────────────── */
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/* Long jobs and previews: de-duplicated, never covering the screen. */
const NO_SHIELD = new RegExp([
  '/(generate|generate-mcqs|regenerate-slide|export|export-pdf|extract-url)$',
  '/planner$', '/ai/', '/byok/', '/probe$', '/discover$',
  '/preview$', '/resolve-handles$', '/github/refresh/', '/github/sync$', '/leetcode/plan$',
  '/push/', '/auth/', '/competency/seed$',
].join('|'));
/* Not guarded at all: conversation, where sending the same line twice can be meant. */
const SKIP = /\/(chat|ultron)(\/|$)/;

/* The build REPLACES `process.env.REACT_APP_BACKEND_API_URL` with the address as text
   (vite.config.js `define`); `process` itself never exists in the browser. The old
   `typeof process !== 'undefined' && …` guard was therefore always false in production, so
   this fell back to '/' — the PAGE's own origin — and every call to the API's own address
   (backend-timesheet…) read as "not ours": the write guard and the audit headers skipped
   all of them (found 20 Nov 2026). Read the replaced value directly; the try is for a
   context without the build's replacement, where `process` would throw. */
let RAW_BACKEND = '/';
try { RAW_BACKEND = import.meta.env.VITE_API_URL || '/'; } catch { RAW_BACKEND = '/'; }  /* stand-in: Vite env */
let backendOrigin = '';
try { backendOrigin = new URL(RAW_BACKEND, window.location.href).origin; } catch { /* relative */ }

/** Our own API, on this origin or the configured backend — never a third party. */
export function ourApi(url) {
  return (url.origin === window.location.origin || url.origin === backendOrigin) && url.pathname.includes('/api/');
}

/* A body that is not a string still needs a stable key, or two different uploads would
   merge. Returns null for a body that cannot be described without reading it (a stream),
   which is then simply not guarded. */
function bodySignature(body) {
  if (body == null) return '';
  if (typeof body === 'string') return body;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return body.toString();
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const parts = [];
    body.forEach((v, k) => {
      parts.push(typeof v === 'string' ? `${k}=${v}` : `${k}=file:${v.name || ''}:${v.size}:${v.lastModified || ''}`);
    });
    return `form:${parts.join('&')}`;
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) return `blob:${body.type}:${body.size}`;
  if (body instanceof ArrayBuffer) return `buf:${body.byteLength}`;
  if (ArrayBuffer.isView(body)) return `buf:${body.byteLength}`;
  return null;
}

/* Additive (16 Nov 2026): reads of our own API are announced too — `tva:read`, phase
   start / end — so a screen can show that data is on its way (the Ms Minutes mascot thinks
   while a page loads). Nothing is changed about the request itself. */
let readSeq = 0;
function announceRead(input, go) {
  let url;
  try { url = new URL(String(input), window.location.href); } catch { return go(); }
  if (!ourApi(url)) return go();
  const detail = { id: ++readSeq, path: url.pathname };
  const emit = (phase) => { try { window.dispatchEvent(new CustomEvent('tva:read', { detail: { ...detail, phase } })); } catch { /* none */ } };
  emit('start');
  const p = go();
  p.then(() => emit('end'), () => emit('end'));
  return p;
}

function installFetch() {
  if (typeof window === 'undefined' || window.__tvaFetchGuard) return;
  window.__tvaFetchGuard = true;
  const original = window.fetch.bind(window);
  window.fetch = function guardedFetch(input, init) {
    try {
      // a Request object carries its own body, which cannot be read here without spending it
      if (typeof Request !== 'undefined' && input instanceof Request) return original(input, init);
      const method = String(init?.method || 'GET').toUpperCase();
      if (!MUTATING.has(method)) return announceRead(input, () => original(input, init));
      if (init?.__guarded || init?.keepalive) return original(input, init);
      const url = new URL(String(input), window.location.href);
      if (!ourApi(url) || SKIP.test(url.pathname)) return original(input, init);
      const bodyKey = bodySignature(init?.body);
      if (bodyKey === null) return original(input, init);
      const { __guarded, ...rest } = init || {};
      return guardWrite({
        method, path: url.pathname + url.search, bodyKey, signal: init?.signal,
        shield: !NO_SHIELD.test(url.pathname), share: (r) => r.clone(), ok: (r) => r.ok,
      }, (signal) => original(input, { ...rest, signal }));
    } catch {
      return original(input, init);
    }
  };
}

function installAxios(axios) {
  if (!axios || axios.__tvaGuard || typeof axios.getAdapter !== 'function') return;
  axios.__tvaGuard = true;
  const base = axios.getAdapter(axios.defaults.adapter);
  /* Set on the DEFAULTS, before any app module runs: axios.create() copies the adapter
     when an instance is made, so SkyNet's and Cerebro's clients carry this one. */
  axios.defaults.adapter = function guardedAdapter(config) {
    try {
      const method = String(config.method || 'get').toUpperCase();
      if (!MUTATING.has(method) || config.__guarded) return base(config);
      const url = new URL(axios.getUri(config), window.location.href);
      if (!ourApi(url) || SKIP.test(url.pathname)) return base(config);
      // by now transformRequest has run: JSON is a string, an upload is still FormData
      const bodyKey = bodySignature(config.data);
      if (bodyKey === null) return base(config);
      return guardWrite({
        method, path: url.pathname + url.search, bodyKey, signal: config.signal,
        shield: !NO_SHIELD.test(url.pathname), share: (r) => ({ ...r }),
      }, (signal) => base({ ...config, signal }));
    } catch {
      return base(config);
    }
  };
}

/** Wrap both doors. Called once, first thing, from index.jsx. */
export function installWriteGuard(axios) {
  installFetch();
  installAxios(axios);
}
