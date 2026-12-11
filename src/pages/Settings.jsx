/* Settings (admins) — who is told what, on which channel, and when the daily reminders run
   (Phase 3). Every workflow rule is an admin setting; the defaults are today's behaviour. The
   on/off switch for the whole console is not here — it stays with the people who run the platform. */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Empty, Field, HeaderSlotProvider, I, Input, ModuleSwitch, PageHeader, Skel, TimeField, Toggle, useToast } from '../kit/ui.jsx';
import Import from './Import.jsx';
import { PushControl } from '../push.jsx';
import { storageStatus } from '../files.jsx';

/* Phase 6: Settings · Import — the view switch is the heading */
const VIEWS = [
  { value: 'settings', label: 'Settings', sub: 'Notifications, reminders, files and hours', icon: I.gear },
  { value: 'import', label: 'Import', sub: 'Move work across from the old task board'   /* the kit lowercases a sub in its tooltip, which mangled "TaskUpCard" */, icon: I.download },
];
const CH = [{ key: 'inapp', label: 'In the app' }, { key: 'push', label: 'Browser' }, { key: 'mail', label: 'Mail' }];

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'import' ? 'import' : 'settings';
  const setView = (v) => setParams((p) => { const nx = new URLSearchParams(p); if (v === 'import') nx.set('view', v); else nx.delete('view'); return nx; }, { replace: true });
  const heading = <ModuleSwitch label="Show" options={VIEWS} value={view} onChange={setView} />;
  if (view === 'import') {
    return (
      <HeaderSlotProvider>
        <div className="n-page">
          <PageHeader title={heading} why="Moves TaskUpCard’s projects, tasks, comments and hours into Command Console. The dry run writes nothing; the move is one action with one undo, re-running it never doubles anything, and nobody is notified about moved history." />
          <Import />
        </div>
      </HeaderSlotProvider>
    );
  }
  return <SettingsView heading={heading} />;
}

function SettingsView({ heading }) {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [draft, setDraft] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const pick = (x) => ({ notify: x.notify, reminderTime: x.reminderTime, managerDigest: x.managerDigest, files: x.files, hours: x.hours });
  useEffect(() => { api('/console/settings').then((x) => { setD(x); setDraft(pick(x)); }).catch((e) => setErr(e.message)); }, []);
  const dirty = useMemo(() => d && draft && JSON.stringify(pick(d)) !== JSON.stringify(draft), [d, draft]);
  const setF = (k, v) => setDraft((x) => ({ ...x, files: { ...x.files, [k]: v } }));
  const setH = (k, v) => setDraft((x) => ({ ...x, hours: { ...x.hours, [k]: v } }));
  const flip = (ev, ch) => setDraft((x) => ({ ...x, notify: { ...x.notify, [ev]: { ...x.notify[ev], [ch]: !x.notify[ev][ch] } } }));
  const save = async () => {
    if (busy) return;
    setBusy('save');
    try {
      const body = { ...draft, files: { ...draft.files, maxMb: Number(draft.files.maxMb), maxCount: Number(draft.files.maxCount), types: typeof draft.files.types === 'string' ? draft.files.types.split(/[\s,]+/).filter(Boolean) : draft.files.types },
        hours: { dailyCap: Number(draft.hours.dailyCap), editDays: Number(draft.hours.editDays) } };
      const x = await api('/console/settings', { method: 'PUT', body }); setD((p) => ({ ...p, ...x })); setDraft(pick(x)); storageStatus(true); toast('Settings saved', { tone: 'success' });
    }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const test = async () => {
    if (busy) return;
    setBusy('test');
    try { const r = await api('/console/push/test', { method: 'POST' }); toast(r.ok ? 'Sent — it should appear on this browser in a moment' : r.why, { tone: r.ok ? 'success' : 'error' }); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={heading} why="Who is told about what, and how. Mail counts against the daily mail allowance, so it is kept for decisions by default; everything else is in the app and in the browser." />
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the settings" hint={err} /></div>
          : !draft ? <div className="n-card"><Skel w="30%" h={14} /><Skel w="90%" h={160} style={{ marginTop: 14 }} /></div> : (
            <>
              <section className="n-card" aria-label="Notifications">
                <div className="cc-sec">Notifications</div>
                <div className="cc-mx-wrap">
                  <table className="n-tbl cc-mx">
                    <thead><tr><th>When</th><th>Who is told</th>{CH.map((c) => <th key={c.key} className="cc-mx-c">{c.label}</th>)}</tr></thead>
                    <tbody>
                      {Object.entries(d.events).map(([k, ev]) => (
                        <tr key={k}>
                          <td><b>{ev.label}</b></td>
                          <td className="n-cs">{ev.who}</td>
                          {CH.map((c) => (
                            <td key={c.key} className="cc-mx-c">
                              <input type="checkbox" className="n-cbx" checked={!!draft.notify[k]?.[c.key]} onChange={() => flip(k, c.key)}
                                aria-label={`${ev.label} — ${c.label}`} disabled={c.key === 'push' && !d.push?.ready} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!d.push?.ready && <p className="n-cs">Browser notifications are not set up on the server, so that column is off.</p>}
              </section>
              <section className="n-card" aria-label="Reminders">
                <div className="cc-sec">Daily reminders</div>
                <p className="n-cs">Once a working day (week-offs and holidays skipped), freelancers are reminded of tasks due today or the next working day, and of late ones. Nobody is told the same thing twice in a day.</p>
                <div className="cc-set-row"><span>Send at</span><TimeField value={draft.reminderTime} onChange={(v) => setDraft((x) => ({ ...x, reminderTime: v || '09:00' }))} quick={['08:00', '09:00', '10:00']} /></div>
                <Toggle checked={draft.managerDigest} onChange={(v) => setDraft((x) => ({ ...x, managerDigest: v }))} label="Daily overdue digest to each project manager"
                  hint="One mail a morning listing their late tasks. Off by default — it uses the mail allowance." />
              </section>
              <section className="n-card" aria-label="Files">
                <div className="cc-sec">Files</div>
                <p className={`cc-store ${d.storage?.writable ? 'ok' : 'no'}`}>
                  <b>Storage {d.storage?.writable ? 'is writable' : 'is not writable'}</b>
                  <span>{d.storage?.writable
                    ? 'Files go to the task’s own folder — a programme’s under its folder, everything else under the folder named below.'
                    : (d.storage?.reason || 'Uploads are off until the server may write to storage.')}</span>
                </p>
                <div className="cc-set-grid">
                  <Field label="Largest file (MB)"><Input type="number" min="1" max="250" value={draft.files.maxMb} onChange={(e) => setF('maxMb', e.target.value)} /></Field>
                  <Field label="Files at a time"><Input type="number" min="1" max="20" value={draft.files.maxCount} onChange={(e) => setF('maxCount', e.target.value)} /></Field>
                  <Field label="Folder for projects that are not a programme"><Input value={draft.files.rootFolder} onChange={(e) => setF('rootFolder', e.target.value)} maxLength={120} /></Field>
                </div>
                <Field label="Allowed file types (extensions)"><Input value={Array.isArray(draft.files.types) ? draft.files.types.join(', ') : draft.files.types} onChange={(e) => setF('types', e.target.value)} /></Field>
              </section>
              <section className="n-card" aria-label="Hours">
                <div className="cc-sec">Hours</div>
                <div className="cc-set-grid">
                  <Field label="Most hours a person can log in a day"><Input type="number" min="1" max="24" step="0.25" value={draft.hours.dailyCap} onChange={(e) => setH('dailyCap', e.target.value)} /></Field>
                  <Field label="Days a freelancer can log or change back"><Input type="number" min="0" max="60" value={draft.hours.editDays} onChange={(e) => setH('editDays', e.target.value)} /></Field>
                </div>
                <p className="n-cs">Older hours, and hours for someone else, are corrected by the project’s manager from the task. Approving a week is not part of this yet.</p>
              </section>
              <section className="n-card" aria-label="This browser">
                <div className="cc-sec">This browser</div>
                <div className="cc-set-row"><PushControl />{d.push?.ready && <button type="button" className="n-btn sm ghost" onClick={test} disabled={!!busy}>{busy === 'test' ? 'Sending…' : 'Send me a test'}</button>}</div>
              </section>
              <div className="cc-set-save">
                <button type="button" className="n-btn" onClick={save} disabled={!dirty || !!busy}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button>
                {dirty && <button type="button" className="n-btn ghost" onClick={() => setDraft(pick(d))} disabled={!!busy}>Discard</button>}
              </div>
            </>
          )}
      </div>
    </HeaderSlotProvider>
  );
}
