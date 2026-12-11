/* Command Console's mark — its drawer card in miniature (QLabs v4 §33): the card's cobalt gradient
   with the prompt art, the same tile the app drawer shows. One component, every size; in the rail
   it is the kit's AppMark box (`ql-mark`, kit/appMark.css). */
export const MARK_BG = 'linear-gradient(155deg, #3B82F6 0%, #2563EB 52%, #1E3A8A 100%)';
export function Mark({ lg = false, rail = false, className = '' }) {
  if (rail) {
    return (
      <span className="ql-mark" data-app-mark="console" aria-hidden="true" style={{ '--mk-bg': MARK_BG, '--mk-scale': '62%' }}>
        <img alt="" draggable="false" src="/console-art.svg" />
      </span>
    );
  }
  return <span className={`cc-mark${lg ? ' lg' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true"><img alt="" draggable="false" src="/console-art.svg" /></span>;
}

/* Rail icons the kit's set (kit/ui.jsx `I`) lacks — drawn the same way: 24-unit box, outline,
   round caps, stroke from the rail's own rule — so the rail reads as one family, as Nexus's does. */
export const RI = {
  reports: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 20h16" strokeLinecap="round" /><path d="M7 16v-4M12 16V6M17 16v-7" strokeLinecap="round" /></svg>,
  people: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0111 0" strokeLinecap="round" /><path d="M15.5 5.2a3 3 0 010 5.6M17.5 14.6A5.5 5.5 0 0120.5 20" strokeLinecap="round" /></svg>,
  power: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 3v8" strokeLinecap="round" /><path d="M7.1 6.6a7.5 7.5 0 109.8 0" strokeLinecap="round" /></svg>,
};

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
