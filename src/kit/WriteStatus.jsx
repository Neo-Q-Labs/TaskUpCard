import { useEffect, useState, useSyncExternalStore } from 'react';
import { subscribeWrites, currentWrites, detachWrite } from './writeGuard.js';

/* The other half of writeGuard.js: what the person SEES while a write runs.
   A clear layer over the whole screen the moment a write starts — so the second click of
   a double-click, or a third out of impatience, lands on nothing — and, only if it is
   still running after a beat, a small pill saying what is being saved. Under a quarter
   of a second nothing is drawn: a fast save should not flash. Keys are held too: Return
   on a focused Save is the keyboard's double-click.

   ITS OWN LOADER, NOT THE BOLT. The bolt is the app starting or a page that cannot be
   drawn; this is one small save. A pulsing dot and a light sweeping the pill's foot say
   "working" at this size without competing with the page.

   A SLOW SAVE: after a few seconds the pill says so and offers "Keep working", which
   gives the screen back while the save finishes in the background. Nothing is cancelled
   — the page that started it still reports how it went. */
const SHOW_AFTER = 250;
const SLOW_AFTER = 4000;

let snapshot = currentWrites();
const subscribe = (f) => subscribeWrites(() => { snapshot = currentWrites(); f(); });
const getSnapshot = () => snapshot;

export default function WriteStatus() {
  const writes = useSyncExternalStore(subscribe, getSnapshot);
  const shown = writes.filter((w) => w.shield);
  const blocking = shown.filter((w) => !w.detached);
  const busy = blocking.length > 0;
  const [, tick] = useState(0);

  // re-render while anything is running, so the pill and the slow notice appear on time
  useEffect(() => {
    if (!shown.length) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(t);
  }, [shown.length]);

  // hold keys that would activate a control a second time
  useEffect(() => {
    if (!busy) return undefined;
    const hold = (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener('keydown', hold, true);
    return () => window.removeEventListener('keydown', hold, true);
  }, [busy]);

  if (!shown.length) return null;
  const list = busy ? blocking : shown;
  const oldest = list.reduce((a, b) => (a.startedAt <= b.startedAt ? a : b));
  const age = Date.now() - oldest.startedAt;
  const label = list.length > 1 ? `${oldest.label} and ${list.length - 1} more` : oldest.label;
  const slow = busy && age >= SLOW_AFTER;
  return (
    <>
      {busy && (
        <div className="nx-shield" aria-hidden="true"
          onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onMouseDownCapture={(e) => { e.preventDefault(); e.stopPropagation(); }} />
      )}
      {age >= SHOW_AFTER && (
        <div className={`nx-busy${slow ? ' slow' : ''}${busy ? '' : ' bg'}`} role="status" aria-live="polite">
          <span className="nx-busy-dot" aria-hidden="true" />
          <span className="nx-busy-txt">
            <span className="nx-busy-l">{busy ? `${label}…` : `${label} — finishing in the background`}</span>
            {slow && <span className="nx-busy-s">Taking longer than usual. It will finish on its own.</span>}
          </span>
          {slow && (
            <button type="button" className="nx-busy-keep" onClick={() => blocking.forEach((w) => detachWrite(w.id))}>Keep working</button>
          )}
          <span className="nx-busy-sweep" aria-hidden="true" />
        </div>
      )}
    </>
  );
}
