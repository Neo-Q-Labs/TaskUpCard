/* Browser notifications for Command Console (Phase 3): the console's own service worker
   (/cc-sw.js) and its own subscriptions on the server. One control, used in the Inbox and in
   Settings: it says what is true on THIS browser and offers the one next step. */
import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useToast } from './kit/ui.jsx';

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};
async function registration() { return navigator.serviceWorker.register('/cc-sw.js'); }
async function current() {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}

export function usePush() {
  const [st, setSt] = useState({ loading: true });
  const read = useCallback(async () => {
    try {
      const server = await api('/console/push');
      const sub = await current().catch(() => null);
      setSt({ loading: false, ready: server.ready, publicKey: server.publicKey, devices: server.devices, here: !!sub, permission: supported() ? Notification.permission : 'unsupported', supported: supported() });
    } catch (e) { setSt({ loading: false, error: e.message }); }
  }, []);
  useEffect(() => { read(); }, [read]);
  const enable = async () => {
    if (!supported()) throw new Error('This browser cannot show notifications.');
    if (!st.ready) throw new Error('Notifications are not set up on the server yet.');
    const reg = await registration();
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('The browser blocked notifications — allow them in the site settings, then try again.');
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(st.publicKey) });
    await api('/console/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
    await read();
  };
  const disable = async () => {
    const sub = await current();
    if (sub) { await api('/console/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }); await sub.unsubscribe().catch(() => {}); }
    await read();
  };
  return { st, enable, disable, read };
}

/* The control: "Allow notifications" / "On for this browser · Turn off". */
export function PushControl({ compact = false }) {
  const toast = useToast();
  const { st, enable, disable } = usePush();
  const [busy, setBusy] = useState(false);
  if (st.loading || st.error || !st.supported) return compact ? null : <span className="n-cs">{st.error || (st.supported === false ? 'This browser cannot show notifications.' : '')}</span>;
  if (!st.ready) return compact ? null : <span className="n-cs">Browser notifications are not set up on the server yet.</span>;
  const run = async (fn, said) => { if (busy) return; setBusy(true); try { await fn(); toast(said, { tone: 'success' }); } catch (e) { toast(e.message, { tone: 'error' }); } setBusy(false); };
  return st.here
    ? <span className="cc-push on"><span className="cc-push-dot" aria-hidden="true" />{compact ? 'Notifications on' : 'On for this browser'}<button type="button" className="n-xs" disabled={busy} onClick={() => run(disable, 'Notifications off for this browser')}>Turn off</button></span>
    : <button type="button" className="n-btn sm ghost" disabled={busy || st.permission === 'denied'} title={st.permission === 'denied' ? 'Blocked in this browser’s site settings' : ''}
      onClick={() => run(enable, 'Notifications on for this browser')}>{busy ? 'Turning on…' : st.permission === 'denied' ? 'Notifications blocked' : 'Allow notifications'}</button>;
}
