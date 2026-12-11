/* Recent (11 Dec 2026) — the rail's undo tray, after Nexus's Recent (QLabs v4 §24: undo for
   consequences). Your own recent console changes, newest first, each with Undo while it still can
   be; Cmd/Ctrl+Z puts back the latest one (never while you are typing). The server decides what is
   undoable (GET /console/undo/recent → the shared undo store, console actions only). */
import { useCallback, useEffect, useState } from 'react';
import { api, undo } from './api.js';
import { Empty, I, Modal, Skel, useToast } from './kit/ui.jsx';
import { ago } from './needs.jsx';

const CAN = new Set(['clean', 'told']);
const STATE = { clean: '', told: 'they were told — undoing tells them again', undone: 'undone', gone: 'nothing left to put back', conflict: 'changed since', depends: 'a later change depends on it', 'too-large': 'too large to undo' };

export function RecentButton() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(() => api('/console/undo/recent').then((d) => { setRows(d.items || []); setErr(''); return d.items || []; }).catch((e) => { setErr(e.message); return []; }), []);
  useEffect(() => { if (open) { setRows(null); load(); } }, [open, load]);
  const run = useCallback(async (r) => {
    if (busy) return;
    setBusy(r.id);
    try { await undo(r.id); toast(`Put back: ${r.sentence}`, { tone: 'success' }); window.dispatchEvent(new Event('cc:changed')); window.dispatchEvent(new Event('cc:inbox')); await load(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  }, [busy, load, toast]);
  /* Cmd/Ctrl+Z — the latest change that can still be put back */
  useEffect(() => {
    const h = async (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      e.preventDefault();
      const list = await load();
      const last = list.find((r) => CAN.has(r.state));
      if (last) run(last); else toast('Nothing to undo', { tone: 'info' });
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [load, run, toast]);
  return (
    <>
      <button type="button" className="n-nav" onClick={() => setOpen(true)} aria-label="Recent — undo">{I.undo}<span className="n-tip">Recent — undo (⌘Z)</span></button>
      {open && (
        <Modal eyebrow="Recent" title="Your recent changes" sub="Put back a change you made here. The latest one also goes back with ⌘Z / Ctrl+Z." size="md" onClose={() => setOpen(false)} cancelLabel="Close">
          {err ? <Empty icon={I.alert} title="Could not read your changes" hint={err} />
            : !rows ? <div className="cc-recent-skel"><Skel h={38} /><Skel h={38} /><Skel h={38} /></div>
              : !rows.length ? <Empty icon={I.undo} title="Nothing to put back" hint="Changes you make here — a decision, an edit, a move — show up for a while, each with Undo." />
                : (
                  <ul className="cc-recent">
                    {rows.map((r) => (
                      <li key={r.id} className={r.state === 'undone' ? 'done' : ''}>
                        <span className="cc-recent-t"><b>{r.sentence}</b><small className="mono">{ago(r.at)}{STATE[r.state] ? ` · ${STATE[r.state]}` : ''}</small></span>
                        {CAN.has(r.state) && <button type="button" className="n-btn sm ghost" onClick={() => run(r)} disabled={!!busy}>{busy === r.id ? 'Putting back…' : 'Undo'}</button>}
                      </li>
                    ))}
                  </ul>
                )}
        </Modal>
      )}
    </>
  );
}
