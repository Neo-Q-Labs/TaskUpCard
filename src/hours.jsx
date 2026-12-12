/* Hours on a task (Phase 4): log time, the task's own list, and the edit of an entry. The server
   holds the rules (quarter hours, the daily cap, the edit window) — these only say them up front. */
import { useEffect, useState } from 'react';
import { api } from './api.js';
import { DateField, Empty, Field, I, Input, Modal, Select, useToast } from './kit/ui.jsx';
import { initialsOf, useUndo } from './parts.jsx';
import { shortDay, todayIso } from './taskModel.js';
import { storageStatus } from './files.jsx';

/* the hours rules (daily cap, edit window) as the settings say — they ride on the storage status */
export const hoursCfg = () => storageStatus().then((x) => x?.hours || { dailyCap: 12, editDays: 3 });
export const hText = (h) => `${Number(h || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 })} h`;
const minus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

export function LogTimeDialog({ task, me, entry, day = '', people = [], onClose, onDone }) {
  const toast = useToast();
  const manages = me.consoleRole === 'admin' || me.consoleRole === 'manager';
  const [date, setDate] = useState(entry?.date || day || todayIso());
  const [hours, setHours] = useState(entry ? String(entry.hours) : '');
  const [note, setNote] = useState(entry?.note || '');
  const [person, setPerson] = useState(entry?.person?.id || (manages ? (task.assignees[0]?.id || me.employeeId) : me.employeeId));
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState({ dailyCap: 12, editDays: 3 });
  useEffect(() => { hoursCfg().then(setCfg); }, []);
  const h = Number(hours);
  const quarter = hours !== '' && Number.isFinite(h) && h > 0 && Math.abs(h * 4 - Math.round(h * 4)) < 1e-9;
  const earliest = manages ? '' : minus(todayIso(), cfg.editDays);
  const save = async () => {
    if (busy || !quarter) return;
    setBusy(true);
    try {
      const r = entry
        ? await api(`/console/time/${entry.id}`, { method: 'PATCH', body: { date, hours: h, note } })
        : await api(`/console/tasks/${task.id}/time`, { method: 'POST', body: { date, hours: h, note, ...(manages ? { person } : {}) } });
      toast(entry ? 'Hours changed' : `${hText(h)} logged on ${task.code}`, { tone: 'success' });
      onDone?.(r);
    } catch (e) { toast(e.message, { tone: 'error' }); setBusy(false); }
  };
  const who = [...new Map([...task.assignees, { id: me.employeeId, name: `${me.name} (you)` }, ...people].map((p) => [p.id, p])).values()];
  return (
    <Modal eyebrow={task.code} title={entry ? 'Change hours' : 'Log time'} size="sm" onClose={onClose} onConfirm={save} saving={busy}
      confirmLabel={busy ? 'Saving…' : entry ? 'Save' : 'Log hours'} confirmDisabled={!quarter || !date}>
      {manages && !entry && (
        <Field label="Whose hours"><Select value={person} onChange={setPerson} options={who.map((p) => ({ value: p.id, label: p.name, sub: p.id }))} /></Field>
      )}
      <div className="cc-form-2">
        <Field label="Day"><DateField value={date} onChange={(v) => setDate(v || '')} max={todayIso()} min={earliest || undefined} /></Field>
        <Field label="Hours"><Input type="number" min="0.25" max={cfg.dailyCap} step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 2.5" autoFocus /></Field>
      </div>
      <Field label="What you did (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Drafted slides 10–18" maxLength={500} /></Field>
      <p className="n-cs">Quarter hours, at most {cfg.dailyCap} a day across all tasks.{manages ? '' : ` You can log or change the last ${cfg.editDays} days; older entries are your project manager’s to change.`}</p>
      {hours !== '' && !quarter && <p className="cc-warn-t">Use quarter hours — 0.25, 0.5, 0.75 …</p>}
    </Modal>
  );
}

/* The task page's Hours section. */
export function TaskHours({ d, me, reload }) {
  const toast = useToast();
  const offerUndo = useUndo();
  const t = d.task;
  const rows = d.time || [];
  const manages = me.consoleRole === 'admin' || me.consoleRole === 'manager';
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState('');
  const total = rows.reduce((a, r) => a + r.hours, 0);
  const del = async (r) => {
    if (busy) return;
    setBusy(r.id);
    try { const x = await api(`/console/time/${r.id}`, { method: 'DELETE' }); toast(`${hText(r.hours)} removed`, { tone: 'success' }); if (x.__undo) offerUndo(x, `${hText(r.hours)} on ${shortDay(r.date)} removed`); await reload(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const [cfg, setCfg] = useState({ dailyCap: 12, editDays: 3 });
  useEffect(() => { hoursCfg().then(setCfg); }, []);
  const mayChange = (r) => manages || (r.person.id === me.employeeId && r.date >= minus(todayIso(), cfg.editDays));
  const est = t.estimateHours || 0;
  return (
    <section className="n-card cc-hours" aria-label="Hours">
      <div className="cc-sec">Hours
        {d.can?.logTime && <button type="button" className="n-xs cc-sec-a" onClick={() => setDlg({})}>{I.plus}Log time</button>}
      </div>
      <div className="cc-hours-sum">
        <span><b className="mono">{hText(total)}</b><small>logged</small></span>
        <span><b className="mono">{est ? hText(est) : '—'}</b><small>estimated</small></span>
        {est > 0 && <span className={total > est ? 'over' : ''}><b className="mono">{total > est ? `+${hText(total - est)}` : hText(est - total)}</b><small>{total > est ? 'over the estimate' : 'left of the estimate'}</small></span>}
      </div>
      {est > 0 && <div className={`cc-meter cc-hours-meter${total > est ? ' over' : ''}`} title={`${hText(total)} of ${hText(est)}`}><i style={{ width: `${Math.min(100, (total / est) * 100)}%` }} /></div>}
      {rows.length ? (
        <ul className="cc-tlog">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="cc-av sm">{initialsOf(r.person.name)}</span>
              <span className="cc-tlog-t"><b>{r.person.name}</b>{r.note ? <small>{r.note}</small> : null}{r.by && r.by.id !== r.person.id ? <small className="n-cs">logged by {r.by.name}</small> : null}</span>
              <span className="mono">{shortDay(r.date)}</span>
              <b className="mono">{hText(r.hours)}</b>
              {mayChange(r) ? (
                <span className="cc-file-acts">
                  <button type="button" className="n-xs ico mute" title="Change" aria-label="Change these hours" onClick={() => setDlg({ entry: r })} disabled={!!busy}>{I.pencil}</button>
                  <button type="button" className="n-xs ico mute" title="Remove" aria-label="Remove these hours" onClick={() => del(r)} disabled={!!busy}>{I.trash}</button>
                </span>
              ) : <span />}
            </li>
          ))}
        </ul>
      ) : <Empty icon={I.clock} title="No hours logged yet" hint={d.can?.logTime ? 'Log time as you work — it adds up here and in Hours.' : ''} />}
      {dlg && <LogTimeDialog task={t} me={me} entry={dlg.entry} onClose={() => setDlg(null)} onDone={() => { setDlg(null); reload(); window.dispatchEvent(new Event('cc:changed')); }} />}
    </section>
  );
}
