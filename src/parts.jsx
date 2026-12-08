/* Command Console's mark: a prompt — "›_" — in a cobalt tile. One component, every size. */
export function Mark({ lg = false, className = '' }) {
  return <span className={`cc-mark${lg ? ' lg' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true"><span>›_</span></span>;
}

/* ── Undo after a change (Phase 1) ─────────────────────────────────────────────
   The server marks an undoable change; this bar offers to put it back for a few seconds.
   One at a time: a new change replaces the bar. */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { undo as undoCall } from './api.js';

const UndoCtx = createContext(() => {});
export const useUndo = () => useContext(UndoCtx);

export function UndoProvider({ children, onUndone }) {
  const [bar, setBar] = useState(null);           // { id, text }
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const t = useRef(null);
  const offer = useCallback((data, text) => {
    const id = data && data.__undo;
    if (!id) return;
    clearTimeout(t.current);
    setDone(''); setBar({ id, text });
    t.current = setTimeout(() => setBar(null), 9000);
  }, []);
  useEffect(() => () => clearTimeout(t.current), []);
  const run = async () => {
    if (!bar || busy) return;
    setBusy(true);
    try { await undoCall(bar.id); setDone('Put back.'); onUndone?.(); window.dispatchEvent(new Event('cc:changed')); }
    catch (e) { setDone(e.message || 'Could not put it back.'); }
    setBusy(false);
    clearTimeout(t.current); t.current = setTimeout(() => setBar(null), 3500);
  };
  return (
    <UndoCtx.Provider value={offer}>
      {children}
      {bar && (
        <div className="cc-undo" role="status">
          <span>{done || bar.text}</span>
          {!done && <button type="button" className="n-btn sm" onClick={run} disabled={busy}>{busy ? 'Putting back…' : 'Undo'}</button>}
          <button type="button" className="cc-undo-x" aria-label="Dismiss" onClick={() => setBar(null)}>×</button>
        </div>
      )}
    </UndoCtx.Provider>
  );
}

/* Initials for an avatar */
export const initialsOf = (n) => String(n || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/* A date as "08 Dec 2026"; blank stays blank */
export const dayText = (d) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/* Access state → its badge */
export const ACCESS = {
  none: { label: 'No access', tone: 'b-m' },
  invited: { label: 'Invited', tone: 'b-y' },
  active: { label: 'Active', tone: 'b-g' },
  revoked: { label: 'Access removed', tone: 'b-r' },
};
