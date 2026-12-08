/* Stand-in for TVA's account views (same shape: { value, ready, save, clear }): a table's
   "Set default" is kept in this browser rather than on the TVA account. */
import { useCallback, useState } from 'react';

const KEY = (page, me) => `cc_view:${me}:${page}`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };

export function useAccountView(page, me) {
  const on = Boolean(page && me);
  const k = on ? KEY(page, me) : '';
  const [, tick] = useState(0);
  const value = on ? read(k) : null;
  const save = useCallback(async (v) => {
    if (!on) return false;
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ }
    tick((n) => n + 1); return true;
  }, [on, k]);
  const clear = useCallback(async () => {
    if (!on) return false;
    try { localStorage.removeItem(k); } catch { /* ignore */ }
    tick((n) => n + 1); return true;
  }, [on, k]);
  return { value, ready: on, save, clear };
}
export default useAccountView;
