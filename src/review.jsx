/* The review loop on screen (Phase 3): submit, withdraw, approve / send back, ask to move a due
   date and decide it. Dialogs are centred (QLabs v4 §21); the server decides every rule — these
   only offer what the task page's `review` flags allow. */
import { useState } from 'react';
import { api } from './api.js';
import { Badge, DateField, Field, I, Input, Modal, Textarea, useToast } from './kit/ui.jsx';
import { initialsOf, useUndo } from './parts.jsx';
import { FilePicker } from './files.jsx';
import { openFile } from './api.js';
import { shortDay, todayIso } from './taskModel.js';

export const DECISION = {
  pending: { label: 'Waiting for review', tone: 'b-y' },
  approved: { label: 'Approved', tone: 'b-g' },
  revision: { label: 'Sent back', tone: 'b-o' },
  withdrawn: { label: 'Withdrawn', tone: 'b-m' },
};
export const DATE_STATE = {
  open: { label: 'Waiting for a decision', tone: 'b-y' },
  accepted: { label: 'Accepted', tone: 'b-g' },
  declined: { label: 'Declined', tone: 'b-r' },
  withdrawn: { label: 'Withdrawn', tone: 'b-m' },
};
const when = (d) => new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const changed = () => { window.dispatchEvent(new Event('cc:changed')); window.dispatchEvent(new Event('cc:inbox')); };

/* Submit for review: a note (required), the hours, files next. */
export function SubmitDialog({ task, me, files, onClose, onDone }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState([]);
  const [hours, setHours] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy || !note.trim()) return;
    setBusy(true);
    try {
      const r = await api(`/console/tasks/${task.id}/submit`, { method: 'POST', body: { note: note.trim(), hours: hours === '' ? null : Number(hours), fileIds: picked } });
      toast(`${task.code} submitted for review · round ${r.round}`, { tone: 'success' }); changed(); onDone?.();
    } catch (e) { toast(e.message, { tone: 'error' }); setBusy(false); }
  };
  return (
    <Modal eyebrow={task.code} title="Submit for review" size="sm" onClose={onClose} onConfirm={save} saving={busy}
      confirmLabel={busy ? 'Submitting…' : 'Submit'} confirmDisabled={!note.trim()}>
      <p className="n-cs">The reviewer sees your note and hours, then approves the work or sends it back with what to change.</p>
      <Field label="What you are handing in"><Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Slides 1–24 done, speaker notes added; the lab answers are in the shared folder" autoFocus /></Field>
      <Field label="Hours spent (optional)"><Input type="number" min="0" max="1000" step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 6.5" /></Field>
      {me ? <Field label="Files with this round (optional)"><FilePicker task={task} me={me} value={picked} onChange={setPicked} files={files} /></Field> : null}
    </Modal>
  );
}

/* Approve or send back — one submission, or several at once (bulk). */
export function DecideDialog({ decision, items, onClose, onDone }) {
  const toast = useToast();
  const offerUndo = useUndo();
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const back = decision === 'revision';
  const many = items.length > 1;
  const save = async () => {
    if (busy || (back && !why.trim())) return;
    setBusy(true);
    try {
      if (many) {
        const r = await api('/console/reviews/bulk', { method: 'POST', body: { ids: items.map((x) => x.id), decision, reason: why.trim() } });
        const said = [r.done.length ? `${r.done.length} ${back ? 'sent back' : 'approved'}` : '', r.refused.length ? `not done: ${r.refused.map((x) => `${x.code || 'one'} (${x.why})`).join('; ')}` : ''].filter(Boolean).join(' · ') || 'Nothing changed';
        toast(said, { tone: r.refused.length ? (r.done.length ? 'info' : 'error') : 'success' });
        if (r.__undo) offerUndo(r, `${r.done.length} ${back ? 'sent back' : 'approved'}`);
      } else {
        const it = items[0];
        const r = await api(`/console/submissions/${it.id}/decide`, { method: 'POST', body: { decision, reason: why.trim() } });
        toast(`${r.code} ${back ? 'sent back' : 'approved'}`, { tone: 'success' });
        if (r.__undo) offerUndo(r, `${r.code} ${back ? 'sent back' : 'approved'}`);
      }
      changed(); onDone?.();
    } catch (e) { toast(e.message, { tone: 'error' }); setBusy(false); }
  };
  const label = many ? `${items.length} submissions` : `${items[0]?.task?.code || items[0]?.code || ''}`;
  return (
    <Modal eyebrow={label} title={back ? (many ? `Send ${items.length} back?` : 'Send it back?') : (many ? `Approve ${items.length}?` : 'Approve this work?')} size="sm"
      onClose={onClose} onConfirm={save} saving={busy} confirmDisabled={back && !why.trim()}
      confirmLabel={busy ? 'Saving…' : back ? 'Send back' : 'Approve'}>
      <p className="n-cs">{back
        ? `${many ? 'Each freelancer' : 'The freelancer'} sees the reason and picks the task back up. ${many ? 'Everyone gets one mail for all of theirs.' : ''}`
        : `The task${many ? 's are' : ' is'} marked complete. ${many ? 'Each freelancer gets one mail listing all of theirs.' : ''}`} You can undo it straight after.</p>
      <Field label={back ? 'What needs to change' : 'A note for them (optional)'}>
        <Textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={back ? 'e.g. Slide 12 uses the old syllabus — update it to Unit 3' : 'e.g. Clean work, thank you'} autoFocus />
      </Field>
    </Modal>
  );
}

/* A freelancer asking for a new due date. */
export function DateRequestDialog({ task, onClose, onDone }) {
  const toast = useToast();
  const [date, setDate] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy || !date || !why.trim()) return;
    setBusy(true);
    try { await api(`/console/tasks/${task.id}/date-request`, { method: 'POST', body: { date, reason: why.trim() } }); toast('Asked — the project manager decides', { tone: 'success' }); changed(); onDone?.(); }
    catch (e) { toast(e.message, { tone: 'error' }); setBusy(false); }
  };
  return (
    <Modal eyebrow={task.code} title="Ask to move the due date" size="sm" onClose={onClose} onConfirm={save} saving={busy}
      confirmLabel={busy ? 'Asking…' : 'Ask'} confirmDisabled={!date || !why.trim()}>
      <p className="n-cs">Due {task.dueDate ? shortDay(task.dueDate) : 'with no date set'} now. Your project manager accepts the new date or keeps this one.</p>
      <Field label="New due date"><DateField value={date} onChange={setDate} min={todayIso()} placeholder="Pick a date" /></Field>
      <Field label="Why"><Textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. The client moved the review to next week" /></Field>
    </Modal>
  );
}

/* The reviewer's answer to a date request. */
export function DateDecideDialog({ request, task, accept, onClose, onDone }) {
  const toast = useToast();
  const offerUndo = useUndo();
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy || (!accept && !why.trim())) return;
    setBusy(true);
    try {
      const r = await api(`/console/date-requests/${request.id}/decide`, { method: 'POST', body: { accept, reason: why.trim() } });
      toast(accept ? `${r.code} now due ${shortDay(request.to)}` : `${r.code} keeps its due date`, { tone: 'success' });
      if (r.__undo) offerUndo(r, accept ? `${r.code} moved` : `${r.code} kept`);
      changed(); onDone?.();
    } catch (e) { toast(e.message, { tone: 'error' }); setBusy(false); }
  };
  return (
    <Modal eyebrow={task?.code || 'Due date'} title={accept ? `Move it to ${shortDay(request.to)}?` : 'Keep the due date?'} size="sm" onClose={onClose} onConfirm={save} saving={busy}
      confirmLabel={busy ? 'Saving…' : accept ? 'Move the date' : 'Keep it'} confirmDisabled={!accept && !why.trim()}>
      <p className="n-cs">{request.by.name} asked to move it from {request.from ? shortDay(request.from) : 'no date'} to {shortDay(request.to)} — “{request.reason}”.</p>
      <Field label={accept ? 'A note (optional)' : 'Why the date stays'}><Textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={accept ? '' : 'e.g. The client date is fixed'} autoFocus /></Field>
    </Modal>
  );
}

/* The task page's review section: every round, newest first, and the open date request. */
export function ReviewSection({ d, onChanged, me }) {
  const toast = useToast();
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  const t = d.task;
  const rv = d.review || {};
  const subs = d.submissions || [];
  const dates = d.dateRequests || [];
  const pending = subs.find((s) => s.decision === 'pending');
  const open = dates.find((x) => x.state === 'open');
  const withdraw = async () => {
    if (busy) return;
    setBusy(true);
    try { await api(`/console/tasks/${t.id}/withdraw`, { method: 'POST' }); toast('Submission taken back — the task is in progress again', { tone: 'success' }); changed(); onChanged(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy(false);
  };
  const withdrawDate = async () => {
    if (busy) return;
    setBusy(true);
    try { await api(`/console/date-requests/${open.id}/withdraw`, { method: 'POST' }); toast('Request withdrawn', { tone: 'success' }); changed(); onChanged(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy(false);
  };
  const close = () => { setDlg(null); onChanged(); };
  if (!subs.length && !dates.length && !rv.submit && !rv.requestDate) return null;
  return (
    <section className="n-card cc-review" aria-label="Review">
      <div className="cc-sec">Review{subs.length ? <span className="mono n-cs"> · {subs.length} round{subs.length === 1 ? '' : 's'}</span> : null}</div>
      {pending && (
        <div className="cc-rv-now">
          <span>{rv.decide ? `${pending.by.name} submitted round ${pending.round} — it waits on you.` : `Round ${pending.round} is waiting for review.`}</span>
          <span className="cc-rv-acts">
            {rv.decide && <button type="button" className="n-btn sm" onClick={() => setDlg({ kind: 'decide', decision: 'approved' })}>{I.check}Approve</button>}
            {rv.decide && <button type="button" className="n-btn sm ghost" onClick={() => setDlg({ kind: 'decide', decision: 'revision' })}>Send back</button>}
            {rv.withdraw && <button type="button" className="n-btn sm ghost" onClick={withdraw} disabled={busy}>{busy ? 'Taking back…' : 'Withdraw'}</button>}
          </span>
        </div>
      )}
      {open && (
        <div className="cc-rv-now">
          <span>{open.by.name} asked to move the due date {open.from ? shortDay(open.from) : '—'} → <b className="mono">{shortDay(open.to)}</b> · “{open.reason}”</span>
          <span className="cc-rv-acts">
            {rv.decideDate && <button type="button" className="n-btn sm" onClick={() => setDlg({ kind: 'date', accept: true })}>Move the date</button>}
            {rv.decideDate && <button type="button" className="n-btn sm ghost" onClick={() => setDlg({ kind: 'date', accept: false })}>Keep it</button>}
            {rv.withdrawDate && <button type="button" className="n-btn sm ghost" onClick={withdrawDate} disabled={busy}>Withdraw</button>}
          </span>
        </div>
      )}
      {(rv.submit || rv.requestDate) && (
        <div className="cc-rv-start">
          {rv.submit && <button type="button" className="n-btn sm" onClick={() => setDlg({ kind: 'submit' })}>{I.check}Submit for review</button>}
          {rv.requestDate && <button type="button" className="n-btn sm ghost" onClick={() => setDlg({ kind: 'ask' })}>{I.sched}Ask to move the due date</button>}
        </div>
      )}
      {subs.length ? (
        <ol className="cc-rounds">
          {subs.map((s) => (
            <li key={s.id}>
              <span className="cc-av sm">{initialsOf(s.by.name)}</span>
              <div>
                <div className="cc-c-h"><b>Round {s.round}</b> · {s.by.name}<Badge tone={DECISION[s.decision].tone}>{DECISION[s.decision].label}</Badge><time className="mono">{when(s.at)}</time></div>
                <p className="cc-c-b">{s.note}</p>
                {s.hours != null && <span className="mono n-cs">{s.hours} h claimed</span>}
                {(s.files || []).length > 0 && <span className="cc-c-files">{s.files.map((f) => <button key={f.id} type="button" className="cc-chip cc-chip-btn" onClick={() => openFile(f.id).catch((e) => toast(e.message, { tone: 'error' }))}>{I.doc}{f.name}</button>)}</span>}
                {s.decidedBy && s.decision !== 'withdrawn' && (
                  <p className={`cc-rv-said ${s.decision}`}><b>{s.decidedBy.name}</b>{s.decision === 'approved' ? ' approved it' : ' sent it back'}{s.reason ? ` — “${s.reason}”` : ''}<time className="mono"> · {when(s.decidedAt)}</time></p>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="n-cs">Not submitted yet.</p>}
      {dates.filter((x) => x.state !== 'open').length > 0 && (
        <ul className="cc-dates">
          {dates.filter((x) => x.state !== 'open').map((x) => (
            <li key={x.id}><Badge tone={DATE_STATE[x.state].tone}>{DATE_STATE[x.state].label}</Badge>
              <span>{x.by.name} asked for <span className="mono">{shortDay(x.to)}</span>{x.decidedBy && x.state !== 'withdrawn' ? ` · ${x.decidedBy.name}${x.decisionReason ? `: “${x.decisionReason}”` : ''}` : ''}</span></li>
          ))}
        </ul>
      )}
      {dlg?.kind === 'submit' && <SubmitDialog task={t} me={me} files={d.files} onClose={() => setDlg(null)} onDone={close} />}
      {dlg?.kind === 'ask' && <DateRequestDialog task={t} onClose={() => setDlg(null)} onDone={close} />}
      {dlg?.kind === 'decide' && <DecideDialog decision={dlg.decision} items={[{ id: pending.id, code: t.code }]} onClose={() => setDlg(null)} onDone={close} />}
      {dlg?.kind === 'date' && <DateDecideDialog request={open} task={t} accept={dlg.accept} onClose={() => setDlg(null)} onDone={close} />}
    </section>
  );
}
