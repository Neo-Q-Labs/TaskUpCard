/* Settings (admins) — who is told what, on which channel, and when the daily reminders run
   (Phase 3). Every workflow rule is an admin setting; the defaults are today's behaviour. The
   on/off switch for the whole console is not here — it stays with the people who run the platform. */
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { Empty, HeaderSlotProvider, I, PageHeader, Skel, TimeField, Toggle, useToast } from '../kit/ui.jsx';
import { PushControl } from '../push.jsx';

const CH = [{ key: 'inapp', label: 'In the app' }, { key: 'push', label: 'Browser' }, { key: 'mail', label: 'Mail' }];

export default function Settings() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [draft, setDraft] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { api('/console/settings').then((x) => { setD(x); setDraft({ notify: x.notify, reminderTime: x.reminderTime, managerDigest: x.managerDigest }); }).catch((e) => setErr(e.message)); }, []);
  const dirty = useMemo(() => d && draft && JSON.stringify({ notify: d.notify, reminderTime: d.reminderTime, managerDigest: d.managerDigest }) !== JSON.stringify(draft), [d, draft]);
  const flip = (ev, ch) => setDraft((x) => ({ ...x, notify: { ...x.notify, [ev]: { ...x.notify[ev], [ch]: !x.notify[ev][ch] } } }));
  const save = async () => {
    if (busy) return;
    setBusy('save');
    try { const x = await api('/console/settings', { method: 'PUT', body: draft }); setD((p) => ({ ...p, ...x })); setDraft({ notify: x.notify, reminderTime: x.reminderTime, managerDigest: x.managerDigest }); toast('Settings saved', { tone: 'success' }); }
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
        <PageHeader title="Settings" why="Who is told about what, and how. Mail counts against the daily mail allowance, so it is kept for decisions by default; everything else is in the app and in the browser." />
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
                <div className="cc-set-row"><span>Send at (IST)</span><TimeField value={draft.reminderTime} onChange={(v) => setDraft((x) => ({ ...x, reminderTime: v || '09:00' }))} quick={['08:00', '09:00', '10:00']} /></div>
                <Toggle checked={draft.managerDigest} onChange={(v) => setDraft((x) => ({ ...x, managerDigest: v }))} label="Daily overdue digest to each project manager"
                  hint="One mail a morning listing their late tasks. Off by default — it uses the mail allowance." />
              </section>
              <section className="n-card" aria-label="This browser">
                <div className="cc-sec">This browser</div>
                <div className="cc-set-row"><PushControl /><button type="button" className="n-btn sm ghost" onClick={test} disabled={!!busy}>{busy === 'test' ? 'Sending…' : 'Send me a test'}</button></div>
              </section>
              <div className="cc-set-save">
                <button type="button" className="n-btn" onClick={save} disabled={!dirty || !!busy}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button>
                {dirty && <button type="button" className="n-btn ghost" onClick={() => setDraft({ notify: d.notify, reminderTime: d.reminderTime, managerDigest: d.managerDigest })} disabled={!!busy}>Discard</button>}
              </div>
            </>
          )}
      </div>
    </HeaderSlotProvider>
  );
}
