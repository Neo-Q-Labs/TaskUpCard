/* A task's own page — a full page, never a side drawer (QLabs v4 §17, no side panels).
   Crumb, the facts as a MetaBar, the moves the caller may make, then the brief, subtasks and
   checklist side by side, comments with @mentions, and the task's history. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, openFile } from '../api.js';
import { ActionMenu, Badge, Empty, I, MetaBar, Modal, Select, Textarea, useToast } from '../kit/ui.jsx';
import { initialsOf, useUndo } from '../parts.jsx';
import { TaskSkel } from './skeletons.jsx';
import TaskForm from '../taskForm.jsx';
import { ReasonDialog, Assignees } from './Tasks.jsx';
import { STATUS, STATUS_OF, PRIORITY_OF, shortDay, dueWord } from '../taskModel.js';

/* the stages a task moves through, in order (cancelled lives in More) */
const STAGES = STATUS.filter((x) => x.value !== 'cancelled');
import { ReviewSection } from '../review.jsx';
import { FilesSection, FilePicker } from '../files.jsx';
import { TaskHours } from '../hours.jsx';
import { useActivityFilters } from '../activityFilters.jsx';

const ago = (d) => {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

export default function Task({ me }) {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const offerUndo = useUndo();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(false);
  const [reason, setReason] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => api(`/console/tasks/${id}`).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { setD(null); load(); }, [load]);
  useEffect(() => { const h = () => load(); window.addEventListener('cc:changed', h); return () => window.removeEventListener('cc:changed', h); }, [load]);
  /* the history's filters (18 Dec 2026): the task's manager is its owner, or its creator where none is set */
  const lead = d?.task?.owner || d?.task?.creator || null;
  const owners = useMemo(() => (lead?.id ? [{ id: lead.id, name: lead.name, people: (d?.task?.assignees || []).map((a) => a.id) }] : []), [lead?.id, lead?.name, d?.task?.assignees]);
  const hist = useActivityFilters(d?.activity || [], { owners, get: (a) => ({ action: a.action, role: a.actor.role, actor: a.actor.id }), viewKey: 'cc:task-history', what: 'A task\'s history' });

  if (err) return <div className="n-page"><Crumb nav={nav} /><div className="n-card"><Empty icon={I.alert} title="Can't open this task" hint={err} /></div></div>;
  if (!d) return <div className="n-page"><Crumb nav={nav} /><TaskSkel /></div>;
  const t = d.task;
  const can = d.can;

  const patch = async (body, said) => {
    if (busy) return;
    setBusy('save');
    try { await api(`/console/tasks/${t.id}`, { method: 'PATCH', body }); if (said) toast(said, { tone: 'success' }); await load(); window.dispatchEvent(new Event('cc:inbox')); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const move = (to) => {
    if (to === 'completed' && t.status !== 'submitted') { setReason(true); return; }
    patch({ status: to }, `${t.code} → ${STATUS_OF[to].label}`);
  };
  const archive = async () => {
    setBusy('archive');
    try { const r = await api(`/console/tasks/${t.id}/archive`, { method: 'POST' }); toast(`${t.code} archived`, { tone: 'success' }); if (r.__undo) offerUndo(r, `${t.code} archived`); nav('/tasks'); }
    catch (e) { toast(e.message, { tone: 'error' }); setBusy(''); }
  };
  const duplicate = async () => {
    setBusy('dup');
    try { const r = await api(`/console/tasks/${t.id}/duplicate`, { method: 'POST' }); toast(`${r.task.code} made from ${t.code}`, { tone: 'success' }); nav(`/tasks/${r.task.id}`); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const del = async () => {
    setBusy('del');
    try { const r = await api(`/console/tasks/${t.id}`, { method: 'DELETE' }); toast(`${t.code} deleted`, { tone: 'success' }); if (r.__undo) offerUndo(r, `${t.code} deleted`); nav('/tasks'); }
    catch (e) { toast(e.message, { tone: 'error' }); setBusy(''); }
  };

  const facts = [
    { icon: I.programs, value: t.project?.name, label: 'Project' },
    { icon: I.client, value: t.project?.client, label: 'Client' },
    { icon: I.sched, value: t.dueDate ? `${shortDay(t.dueDate)} · ${dueWord(t.dueDate, t.status)}` : '', label: 'Due' },
    { icon: I.clock, value: t.estimateHours ? `${t.estimateHours} h estimated` : '', label: 'Estimate' },
    { icon: I.alloc, value: t.assignees.length ? t.assignees.map((a) => a.name).join(', ') : 'nobody assigned', label: 'Assigned to' },
  ];
  const moves = STATUS.filter((s) => can.move.includes(s.value));

  return (
    <div className="n-page">
      <Crumb nav={nav} />
      <header className="cc-task-head">
        <div className="cc-task-id">
          <span className="mono cc-code">{t.code}</span>
          {t.legacyCode && t.legacyCode !== t.code && <span className="n-cs mono cc-was" title="Its code in TaskUpCard">was {t.legacyCode}</span>}
          <Badge tone={STATUS_OF[t.status].tone}>{STATUS_OF[t.status].label}</Badge>
          {t.priority !== 'normal' && <Badge tone={PRIORITY_OF[t.priority].tone}>{PRIORITY_OF[t.priority].label}</Badge>}
          {t.archived && <Badge tone="b-m">Archived</Badge>}
        </div>
        <h1 className="cc-task-t">{t.title}</h1>
        <MetaBar items={facts} />
        <div className="cc-task-acts">
          {/* the stages, in order: where it is now, and the moves this person may make (the server decides) */}
          <div className="cc-stages" role="group" aria-label="Move the task">
            {STAGES.map((st, i) => {
              const here = t.status === st.value;
              const allowed = moves.some((m) => m.value === st.value);
              return (
                <button key={st.value} type="button" className={`cc-stage${here ? ' on' : ''}${allowed ? ' go' : ''}${STAGES.findIndex((x) => x.value === t.status) > i ? ' past' : ''}`}
                  disabled={here || !allowed || !!busy} onClick={() => move(st.value)} aria-current={here ? 'step' : undefined}
                  title={here ? 'Where it is now' : allowed ? `Move to ${st.label.toLowerCase()}` : st.value === 'submitted' ? 'Handed in through Submit for review' : 'Not a move you can make from here'}>
                  <i aria-hidden="true" />{st.value === 'in_progress' && allowed && me.consoleRole === 'freelancer' ? (t.status === 'revision' ? 'Pick it back up' : 'Start work') : st.label}
                </button>
              );
            })}
          </div>
          <span className="cc-task-tools">
            {can.edit && <button type="button" className="n-btn sm ghost" onClick={() => setEdit(true)} disabled={!!busy}>{I.pencil}Edit</button>}
            <ActionMenu label="More" icon={I.grip} items={[
              can.edit && { label: busy === 'dup' ? 'Copying…' : 'Duplicate', hint: 'A new open task with the same brief', icon: I.copy, onRun: duplicate },
              moves.some((m) => m.value === 'cancelled') && { label: 'Cancel the task', hint: 'Moves it to cancelled', icon: I.close, onRun: () => move('cancelled') },
              can.archive && !t.archived && { label: 'Archive', hint: 'Off the board and lists; undo straight after', icon: I.download, onRun: archive },
              can.archive && t.archived && { label: 'Bring back', hint: 'Back on the board', icon: I.undo, onRun: () => patch({ archived: false }, `${t.code} is back`) },
              can.delete && { label: 'Delete…', hint: 'For good, after a confirm', icon: I.trash, tone: 'danger', onRun: () => setConfirmDel(true) },
            ]} />
          </span>
        </div>
      </header>

      <section className="n-card cc-brief" aria-label="The brief">
        <div className="cc-sec">Brief</div>
        {t.description ? <p className="cc-desc">{t.description}</p> : <p className="n-cs">No brief written.</p>}
        <dl className="cc-facts-grid">
          <div><dt>Starts</dt><dd className="mono">{t.startDate ? shortDay(t.startDate) : '—'}</dd></div>
          <div><dt>Created by</dt><dd>{t.creator?.name || '—'}{t.createdAt ? <span className="mono n-cs"> · {shortDay(String(t.createdAt).slice(0, 10))}</span> : null}</dd></div>
          <div><dt>Watching</dt><dd>{t.watchers.length ? t.watchers.map((w) => w.name).join(', ') : 'nobody'}</dd></div>
          {t.tags.length ? <div><dt>Tags</dt><dd>{t.tags.map((x) => <span key={x} className="cc-chip">{x}</span>)}</dd></div> : null}
          {t.completedReason ? <div><dt>Completed because</dt><dd>{t.completedReason}</dd></div> : null}
        </dl>
      </section>

      <ReviewSection d={d} onChanged={load} me={me} />

      <div className="cc-pair">
        <FilesSection d={d} me={me} reload={load} />
        <TaskHours d={d} me={me} reload={load} />
      </div>

      <div className="cc-pair">
        <Items title="Subtasks" k="subtasks" t={t} can={can} busy={busy} patch={patch} />
        <Items title="Checklist" k="checklist" t={t} can={can} busy={busy} patch={patch} />
      </div>

      <div className="cc-pair">
        <Comments t={t} comments={d.comments} reload={load} toast={toast} me={me} files={d.files} canFiles={can.upload} />
        <section className="n-card" aria-label="History">
          <div className="cc-sec">History</div>
          {d.activity.length ? (<>
            {hist.bar}
            <ol className="cc-hist">
              {hist.shown.map((a) => <li key={a.id}><span className="cc-av sm">{initialsOf(a.actor.name)}</span><span><b>{a.actor.name}</b> {String(a.text || '').replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (x) => shortDay(x))}</span><time className="mono">{ago(a.at)}</time></li>)}
            </ol>
            {!hist.shown.length && <p className="n-cs">No events match these filters.</p>}
          </>) : <p className="n-cs">Nothing has happened yet.</p>}
        </section>
      </div>

      {edit && <TaskForm task={t} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); toast('Saved', { tone: 'success' }); load(); }} />}
      {reason && <ReasonDialog title={`Complete ${t.code} without a submission?`} line="It was never submitted for review, so say why it is done — the reason stays on its history."
        onClose={() => setReason(false)} onConfirm={async (why) => { setReason(false); await patch({ status: 'completed', reason: why }, `${t.code} completed`); }} />}
      {confirmDel && (
        <Modal eyebrow={t.code} title="Delete this task for good?" size="sm" danger onClose={() => setConfirmDel(false)} onConfirm={del} saving={busy === 'del'}
          confirmLabel={busy === 'del' ? 'Deleting…' : 'Delete'}>
          <p className="n-cs">The task and its comments go. You can undo it straight after; archiving keeps it instead.</p>
        </Modal>
      )}
    </div>
  );
}

/* a comment's files: open each through a short-lived link */
function CommentFiles({ files }) {
  const toast = useToast();
  return (
    <span className="cc-c-files">
      {files.map((f) => <button key={f.id} type="button" className="cc-chip cc-chip-btn" onClick={() => openFile(f.id).catch((e) => toast(e.message, { tone: 'error' }))}>{I.doc}{f.name}</button>)}
    </span>
  );
}

const Crumb = ({ nav }) => <div className="n-crumb"><button type="button" className="n-back" onClick={() => nav('/tasks')}>{I.chevL}Tasks</button></div>;

/* Subtasks / checklist. An assignee ticks; a manager also adds, renames and removes. */
function Items({ title, k, t, can, busy, patch }) {
  const [adding, setAdding] = useState('');
  const list = t[k] || [];
  const done = list.filter((x) => x.done).length;
  const send = (next, said) => patch({ [k]: next.map((x) => ({ id: x.id, title: x.title, done: x.done, doneAt: x.doneAt, doneBy: x.doneBy })) }, said);
  return (
    <section className="n-card" aria-label={title}>
      <div className="cc-sec">{title}{list.length ? <span className="mono n-cs"> · {done}/{list.length}</span> : null}</div>
      {list.length ? (
        <ul className="cc-items">
          {list.map((x) => (
            <li key={x.id} className={x.done ? 'done' : ''}>
              <label className="cc-item">
                <input type="checkbox" className="n-cbx" checked={x.done} disabled={!can.tick || !!busy}
                  onChange={() => send(list.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))} />
                <span>{x.title}</span>
              </label>
              {can.edit && <button type="button" className="n-xs ico mute" title="Remove" aria-label={`Remove ${x.title}`} disabled={!!busy} onClick={() => send(list.filter((y) => y.id !== x.id))}>{I.close}</button>}
            </li>
          ))}
        </ul>
      ) : !can.edit ? <p className="n-cs">None.</p> : null}
      {can.edit && (
        <form className="cc-itm-add" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) { send([...list, { title: adding.trim(), done: false }]); setAdding(''); } }}>
          <input className="n-inp" value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={`Add to ${title.toLowerCase()}`} aria-label={`Add to ${title.toLowerCase()}`} />
          <button type="submit" className="n-btn sm ghost" disabled={!adding.trim() || !!busy}>{I.plus}Add</button>
        </form>
      )}
    </section>
  );
}

/* Comments with @mentions — only people who can see the task are offered (and the server checks). */
function Comments({ t, comments, reload, toast, me, files, canFiles }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState([]);
  const [attach, setAttach] = useState(false);
  const [mentions, setMentions] = useState([]);
  const [people, setPeople] = useState([]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);   // { id, body }
  useEffect(() => { api(`/console/tasks/${t.id}/mentionable`).then((x) => setPeople(x.people)).catch(() => {}); }, [t.id]);
  const opts = useMemo(() => people.map((p) => ({ value: p.id, label: p.name, sub: p.id })), [people]);
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try { await api(`/console/tasks/${t.id}/comments`, { method: 'POST', body: { body: text.trim(), mentions, fileIds: picked } }); setText(''); setMentions([]); setPicked([]); setAttach(false); await reload(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy(false);
  };
  const change = async (c, body) => {
    try { await api(`/console/tasks/${t.id}/comments/${c.id}`, { method: 'PATCH', body }); setEditing(null); await reload(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
  };
  return (
    <section className="n-card" aria-label="Comments">
      <div className="cc-sec">Comments{comments.length ? <span className="mono n-cs"> · {comments.filter((c) => !c.deleted).length}</span> : null}</div>
      {comments.length ? (
        <ol className="cc-comments">
          {comments.map((c) => (
            <li key={c.id}>
              <span className="cc-av sm">{initialsOf(c.author.name)}</span>
              <div>
                <div className="cc-c-h"><b>{c.author.name}</b><time className="mono">{ago(c.at)}{c.edited ? ' · edited' : ''}</time>
                  {c.mine && !c.deleted && editing?.id !== c.id && <span className="cc-c-acts">
                    <button type="button" className="n-xs" onClick={() => setEditing({ id: c.id, body: c.body })}>Edit</button>
                    <button type="button" className="n-xs" onClick={() => change(c, { delete: true })}>Delete</button></span>}
                </div>
                {c.deleted ? <p className="n-cs">Comment deleted.</p> : editing?.id === c.id ? (
                  <div className="cc-c-edit"><Textarea rows={2} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
                    <span><button type="button" className="n-btn sm" onClick={() => change(c, { body: editing.body })}>Save</button> <button type="button" className="n-btn sm ghost" onClick={() => setEditing(null)}>Cancel</button></span></div>
                ) : <p className="cc-c-b">{c.body}</p>}
                {c.mentions.length > 0 && !c.deleted && <span className="cc-c-m">mentioned {c.mentions.map((m) => `@${m.name}`).join(', ')}</span>}
                {(c.files || []).length > 0 && <CommentFiles files={c.files} />}
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="n-cs">No comments yet.</p>}
      <div className="cc-c-new">
        {attach && <FilePicker task={t} me={me} value={picked} onChange={setPicked} files={files} />}
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a comment" aria-label="Write a comment" />
        <div className="cc-c-row">
          <Select multiple value={mentions} onChange={setMentions} options={opts} placeholder="@ Mention someone" minWidth={200} />
          {canFiles && <button type="button" className={`n-btn sm ghost${attach ? ' on' : ''}`} onClick={() => setAttach((x) => !x)} aria-pressed={attach}>{I.doc}{picked.length ? `${picked.length} file${picked.length === 1 ? '' : 's'}` : 'Attach'}</button>}
          <button type="button" className="n-btn sm" onClick={send} disabled={busy || !text.trim()}>{busy ? 'Posting…' : 'Comment'}</button>
        </div>
      </div>
    </section>
  );
}

