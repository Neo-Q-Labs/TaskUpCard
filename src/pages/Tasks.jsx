/* Tasks — Phase 2 (8 Dec 2026). The heading IS the view switch: Board · Table · Calendar
   (QLabs v4 §17). The page's filters sit on the heading's right; the view and every filter
   live in the URL. Visual first: the board opens; the table is the toggle for bulk work.
   The board only lets a card go where the server allows it to go. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, DateField, Empty, Field, HeaderActions, HeaderSlotProvider, I, Modal, ModuleSwitch, PageHeader, SegField, Select, Textarea, useToast } from '../kit/ui.jsx';
import { initialsOf, useUndo } from '../parts.jsx';
import { BoardSkel, CalendarSkel, TableSkel } from './skeletons.jsx';
import TaskForm from '../taskForm.jsx';
import { SubmitDialog } from '../review.jsx';
import { STATUS, STATUS_OF, PRIORITY, PRIORITY_OF, PRIORITY_RANK, moveRefusal, shortDay, dueWord, todayIso } from '../taskModel.js';

const VIEWS = [
  { value: 'board', label: 'Board', sub: 'Tasks by where they stand — drag a card to move it', icon: I.grid },
  { value: 'table', label: 'Table', sub: 'Every task in rows — filter, sort and change many at once', icon: I.programs },
  { value: 'calendar', label: 'Calendar', sub: 'Tasks on the day they are due', icon: I.sched },
];
const BOARD_COLS = ['open', 'in_progress', 'submitted', 'revision', 'completed'];

export function Assignees({ people = [], max = 3 }) {
  if (!people.length) return <span className="n-cs">nobody</span>;
  return (
    <span className="cc-avs" title={people.map((p) => p.name).join(', ')}>
      {people.slice(0, max).map((p) => <span key={p.id} className="cc-av sm">{initialsOf(p.name)}</span>)}
      {people.length > max && <span className="cc-av sm more">+{people.length - max}</span>}
    </span>
  );
}

/* The reason a manager gives when a task is completed without a submission (or a bulk move). */
export function ReasonDialog({ title, line, onClose, onConfirm }) {
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal eyebrow="Tasks" title={title} size="sm" onClose={onClose} saving={busy} confirmLabel={busy ? 'Saving…' : 'Mark complete'} confirmDisabled={!why.trim()}
      onConfirm={async () => { setBusy(true); try { await onConfirm(why.trim()); } finally { setBusy(false); } }}>
      <p className="n-cs">{line}</p>
      <Field label="Why"><Textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. delivered over mail, checked on the call" autoFocus /></Field>
    </Modal>
  );
}

export default function Tasks({ me }) {
  const nav = useNavigate();
  const toast = useToast();
  const offerUndo = useUndo();
  const [sp, setSp] = useSearchParams();
  const view = VIEWS.some((v) => v.value === sp.get('view')) ? sp.get('view') : 'board';
  const f = { project: sp.get('project') || '', assignee: sp.get('assignee') || '', priority: sp.get('priority') || '', tag: sp.get('tag') || '', q: sp.get('q') || '', archived: sp.get('archived') === 'only' ? 'only' : '' };
  const setParam = (k, v) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const role = me.consoleRole;
  const manages = role === 'admin' || role === 'manager';

  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [projects, setProjects] = useState([]);
  const [people, setPeople] = useState([]);
  const [tags, setTags] = useState([]);
  const [form, setForm] = useState(null);         // null | { seed }
  const [reason, setReason] = useState(null);     // { task, to }
  const [showCancelled, setShowCancelled] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [submit, setSubmit] = useState(null);     // a task dropped into In review

  const query = useMemo(() => {
    const n = new URLSearchParams({ limit: '500' });
    Object.entries(f).forEach(([k, v]) => { if (v) n.set(k, v); });
    return n.toString();
  }, [f.project, f.assignee, f.priority, f.tag, f.q, f.archived]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = useCallback(() => api(`/console/tasks?${query}`).then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message)), [query]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const h = () => load(); window.addEventListener('cc:changed', h); return () => window.removeEventListener('cc:changed', h); }, [load]);
  useEffect(() => {
    api('/console/projects').then((d) => setProjects(d.projects)).catch(() => {});
    api('/console/tasks/tags').then((d) => setTags(d.tags)).catch(() => {});
    if (manages) api('/console/tasks/assignable').then((d) => setPeople(d.people)).catch(() => {});
  }, [manages]);

  const all = data?.tasks || [];
  /* quick filters — the answers this page is opened for (QLabs v4 §17: a one-line key above the view),
     each a chip that narrows every view; in the address as ?quick= */
  const today = todayIso();
  const in7 = new Date(Date.parse(`${today}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  const LIVE = ['open', 'in_progress', 'submitted', 'revision'];
  const QUICK = [
    { key: 'late', label: 'Late', test: (t) => t.overdue },
    { key: 'week', label: 'Due this week', test: (t) => LIVE.includes(t.status) && t.dueDate && t.dueDate >= today && t.dueDate <= in7 },
    { key: 'review', label: 'In review', test: (t) => t.status === 'submitted' },
    { key: 'back', label: 'Sent back', test: (t) => t.status === 'revision' },
    ...(manages ? [{ key: 'loose', label: 'Nobody on it', test: (t) => LIVE.includes(t.status) && !(t.assignees || []).length }] : []),
    { key: 'high', label: 'Urgent or high', test: (t) => LIVE.includes(t.status) && ['urgent', 'high'].includes(t.priority) },
  ];
  const quick = QUICK.find((x) => x.key === sp.get('quick')) || null;
  const tasks = quick ? all.filter(quick.test) : all;
  const move = async (t, to, why = '') => {
    const refusal = moveRefusal(role, me.employeeId, t, to);
    if (refusal) { toast(refusal, { tone: 'info' }); return; }
    if (to === 'completed' && t.status !== 'submitted' && manages && !why) { setReason({ task: t, to }); return; }
    /* dropping your own task into In review opens the submission — a note is what the reviewer sees */
    if (to === 'submitted') { setSubmit(t); return; }
    setData((d) => d && ({ ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, status: to, statusWord: STATUS_OF[to].label } : x)) }));
    try {
      await api(`/console/tasks/${t.id}`, { method: 'PATCH', body: { status: to, ...(why ? { reason: why } : {}) } });
      toast(`${t.code} → ${STATUS_OF[to].label}`, { tone: 'success' });
    } catch (e) { toast(e.message, { tone: 'error' }); }
    load();
  };

  /* ── the header: the view switch is the heading; filters on its right ── */
  const projOpts = [{ value: '', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name, sub: p.client || '' }))];
  const filtersBar = (
    <HeaderActions>
      <div className="cc-hfilters">
        <div className="n-search cc-hsearch">{I.search}<input value={f.q} onChange={(e) => setParam('q', e.target.value)} placeholder="Find a task" aria-label="Find a task by title, code or tag" /></div>
        <Select value={f.project} onChange={(v) => setParam('project', v)} options={projOpts} placeholder="All projects" minWidth={170} />
        {manages && <Select value={f.assignee} onChange={(v) => setParam('assignee', v)} options={[{ value: '', label: 'Anyone' }, ...people.map((p) => ({ value: p.id, label: p.name, sub: p.id }))]} placeholder="Anyone" minWidth={140} />}
        <Select value={f.priority} onChange={(v) => setParam('priority', v)} options={[{ value: '', label: 'Any priority' }, ...PRIORITY.map((p) => ({ value: p.value, label: p.label }))]} placeholder="Any priority" minWidth={130} searchable={false} />
        {tags.length > 0 && <Select value={f.tag} onChange={(v) => setParam('tag', v)} options={[{ value: '', label: 'Any tag' }, ...tags.map((t) => ({ value: t, label: t }))]} placeholder="Any tag" minWidth={120} />}
        {manages && <button type="button" className="n-btn" onClick={() => setForm({ seed: { projectId: f.project } })}>{I.plus}New task</button>}
      </div>
    </HeaderActions>
  );

  const body = err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the tasks" hint={err} /></div>
    : data === null ? (view === 'board' ? <BoardSkel /> : view === 'table' ? <TableSkel /> : <CalendarSkel />)
      : !all.length && !Object.values(f).some(Boolean) ? (
        <div className="n-card"><Empty icon={I.desk} title={role === 'freelancer' ? 'Nothing assigned to you yet' : 'No tasks yet'}
          hint={role === 'freelancer' ? 'When a project manager gives you work, it shows here.' : projects.length ? 'Create the first task with “New task”.' : 'Link a project first, then create its tasks.'} /></div>
      ) : view === 'board' ? (
        <Board tasks={tasks} role={role} me={me} dragging={dragging} setDragging={setDragging} onMove={move} onOpen={(t) => nav(`/tasks/${t.id}`)}
          showCancelled={showCancelled} setShowCancelled={setShowCancelled} byStatus={data.byStatus || {}} />
      ) : view === 'table' ? (
        <TaskTable tasks={tasks} manages={manages} people={people} onOpen={(t) => nav(`/tasks/${t.id}`)} toast={toast} offerUndo={offerUndo} reload={load} />
      ) : <TaskCalendar tasks={tasks} onOpen={(t) => nav(`/tasks/${t.id}`)} onDay={manages ? (d) => setForm({ seed: { dueDate: d, projectId: f.project } }) : null} />;

  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={<ModuleSwitch label="Show tasks as" options={VIEWS} value={view} onChange={(v) => setParam('view', v === 'board' ? '' : v)} />}
          why={role === 'freelancer' ? 'The tasks assigned to you, or that you watch. Start an open task, submit it for review (drag it into In review, or from the task), pick it back up after a revision, tick its subtasks and comment.'
            : 'The tasks on the projects you manage. Drag a card to move it; work in review is approved or sent back from the task or from the Inbox; completing a task that was never submitted asks why.'} />
        {filtersBar}
        {data && (
          <div className="cc-quick" role="group" aria-label="Quick filters">
            <button type="button" className={`cc-pulse-c${!quick ? ' has on' : ''}`} onClick={() => setParam('quick', '')}><b className="mono">{all.length}</b> All</button>
            {QUICK.map((x) => { const n = all.filter(x.test).length; return (
              <button key={x.key} type="button" className={`cc-pulse-c${n ? ' has' : ''}${quick?.key === x.key ? ' on' : ''}${x.key === 'late' && n ? ' bad' : ''}`} onClick={() => setParam('quick', quick?.key === x.key ? '' : x.key)} disabled={!n && quick?.key !== x.key}>
                <b className="mono">{n}</b> {x.label}
              </button>
            ); })}
            {data.total > all.length && <span className="n-cs mono">showing {all.length} of {data.total}</span>}
            {manages && (
              <button type="button" className={`cc-pulse-c cc-quick-arch${f.archived ? ' on' : ''}`} onClick={() => { const n = new URLSearchParams(sp); if (f.archived) n.delete('archived'); else { n.set('archived', 'only'); n.delete('quick'); n.set('view', 'table'); } setSp(n, { replace: true }); }}
                title={f.archived ? 'Back to the live tasks' : 'Tasks taken off the board — open one to bring it back'}>
                {I.download}{f.archived ? 'Showing archived · back to live' : 'Archived'}
              </button>
            )}
          </div>
        )}
        {body}
      </div>
      {form && <TaskForm seed={form.seed} onClose={() => setForm(null)} onSaved={(t) => { setForm(null); toast(`${t.code} created`, { tone: 'success' }); load(); nav(`/tasks/${t.id}`); }} />}
      {submit && <SubmitDialog task={submit} me={me} onClose={() => setSubmit(null)} onDone={() => { setSubmit(null); load(); }} />}
      {reason && <ReasonDialog title={`Complete ${reason.task.code} without a submission?`} line="It was never submitted for review, so say why it is done — the reason stays on the task's history."
        onClose={() => setReason(null)} onConfirm={async (why) => { const r = reason; setReason(null); await move(r.task, r.to, why); }} />}
    </HeaderSlotProvider>
  );
}

/* ── Board ─────────────────────────────────────────────────────────────────── */
function TaskCard({ t, draggable, onDragStart, onDragEnd, onOpen }) {
  const due = dueWord(t.dueDate, t.status);
  return (
    <article className={`cc-tcard${t.overdue ? ' late' : ''}`} draggable={draggable} onDragStart={onDragStart} onDragEnd={onDragEnd}
      onClick={() => onOpen(t)} onKeyDown={(e) => e.key === 'Enter' && onOpen(t)} tabIndex={0} role="button" aria-label={`${t.code} ${t.title}`}>
      <div className="cc-tcard-top"><span className="mono cc-code">{t.code}</span>{t.priority !== 'normal' && <Badge tone={PRIORITY_OF[t.priority].tone}>{PRIORITY_OF[t.priority].label}</Badge>}</div>
      <b className="cc-tcard-t">{t.title}</b>
      <span className="cc-tcard-p">{t.project?.name}</span>
      <div className="cc-tcard-m">
        <Assignees people={t.assignees} />
        {t.subtasksTotal > 0 && <span className="mono cc-sub" title="Subtasks done">{I.check}{t.subtasksDone}/{t.subtasksTotal}</span>}
        {due && <span className={`mono cc-due${t.overdue ? ' late' : ''}`}>{due}</span>}
      </div>
    </article>
  );
}

function Board({ tasks, role, me, dragging, setDragging, onMove, onOpen, showCancelled, setShowCancelled, byStatus }) {
  const [allDone, setAllDone] = useState(false);
  const cols = showCancelled ? [...BOARD_COLS, 'cancelled'] : BOARD_COLS;
  const by = useMemo(() => {
    const m = Object.fromEntries(cols.map((c) => [c, []]));
    tasks.forEach((t) => { if (m[t.status]) m[t.status].push(t); });
    Object.values(m).forEach((l) => l.sort((a, b) => (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))));
    /* done work: the latest first — the column is a record, not a queue */
    ['completed', 'cancelled'].forEach((k) => m[k] && m[k].sort((a, b) => String(b.completedAt || b.updatedAt || '').localeCompare(String(a.completedAt || a.updatedAt || ''))));
    return m;
  }, [tasks, cols.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = dragging && tasks.find((t) => t.id === dragging);
  const canDrop = (c) => drag && c !== drag.status && !moveRefusal(role, me.employeeId, drag, c);
  return (
    <>
      <div className="cc-board" role="list" aria-label="Tasks by status">
        {cols.map((c) => {
          const ok = canDrop(c);
          return (
            <section key={c} className={`cc-col${drag ? (ok ? ' can' : drag.status === c ? '' : ' cannot') : ''}`} role="listitem" aria-label={STATUS_OF[c].label}
              onDragOver={(e) => { if (ok) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (ok) onMove(drag, c); setDragging(null); }}>
              <header className="cc-col-h"><Badge tone={STATUS_OF[c].tone}>{STATUS_OF[c].label}</Badge><span className="mono">{by[c].length}</span></header>
              <div className="cc-col-b">
                {(c === 'completed' && !allDone ? by[c].slice(0, 5) : by[c]).map((t) => {
                  const movable = role !== 'freelancer' || (t.assignees || []).some((a) => a.id === me.employeeId);
                  return <TaskCard key={t.id} t={t} draggable={movable} onOpen={onOpen}
                    onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); setDragging(t.id); }}
                    onDragEnd={() => setDragging(null)} />;
                })}
                {!by[c].length && <p className="cc-col-empty">{drag && ok ? 'Drop here' : 'None'}</p>}
                {c === 'completed' && by[c].length > 5 && (
                  <button type="button" className="cc-col-more" onClick={() => setAllDone((x) => !x)}>{allDone ? 'Show the latest five' : `Show all ${by[c].length}`}</button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {(byStatus.cancelled || 0) > 0 && (
        <button type="button" className="n-btn ghost sm cc-cancelled" onClick={() => setShowCancelled((x) => !x)}>{showCancelled ? 'Hide' : 'Show'} cancelled · {byStatus.cancelled}</button>
      )}
    </>
  );
}

/* ── Table ─────────────────────────────────────────────────────────────────── */
function BulkDialog({ kind, rows, people, onClose, onDone }) {
  const [v, setV] = useState(kind === 'priority' ? 'normal' : kind === 'status' ? 'in_progress' : '');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const titles = { status: 'Move to…', priority: 'Set the priority', due: 'Set the due date', assign: 'Add someone', unassign: 'Take someone off', archive: 'Archive' };
  const ready = kind === 'archive' || (v && (kind !== 'status' || v !== 'completed' || why.trim()));
  const run = async () => {
    setBusy(true);
    const set = { status: { status: v }, priority: { priority: v }, due: { dueDate: v }, assign: { addAssignee: v }, unassign: { removeAssignee: v }, archive: { archived: true } }[kind];
    try { const d = await api('/console/tasks/bulk', { method: 'POST', body: { ids: rows.map((r) => r.id), set, ...(why ? { reason: why } : {}) } }); onDone(d); }
    catch (e) { onDone({ done: [], refused: [{ code: '', why: e.message }] }); }
  };
  return (
    <Modal eyebrow={`${rows.length} task${rows.length === 1 ? '' : 's'}`} title={titles[kind]} size="sm" onClose={onClose} onConfirm={run} saving={busy}
      confirmLabel={busy ? 'Changing…' : kind === 'archive' ? `Archive ${rows.length}` : `Change ${rows.length}`} confirmDisabled={!ready}>
      {kind === 'status' && <>
        <SegField value={v} onChange={setV} options={STATUS.filter((s) => s.value !== 'submitted').map((s) => ({ value: s.value, label: s.label }))} />
        {v === 'completed' && <Field label="Why (for any not submitted)"><Textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} /></Field>}
      </>}
      {kind === 'priority' && <SegField value={v} onChange={setV} options={PRIORITY.map((p) => ({ value: p.value, label: p.label }))} />}
      {kind === 'due' && <DateField value={v} onChange={setV} placeholder="New due date" />}
      {(kind === 'assign' || kind === 'unassign') && <Select value={v} onChange={setV} options={people.map((p) => ({ value: p.id, label: p.name, sub: p.id }))} placeholder="Who…" />}
      {kind === 'archive' && <p className="n-cs">They leave the board and lists; you can undo it straight after.</p>}
      <p className="n-cs cc-gap">Each task is checked on its own — any that can't change are named, and the rest still go.</p>
    </Modal>
  );
}

function TaskTable({ tasks, manages, people, onOpen, toast, offerUndo, reload }) {
  const [bulk, setBulk] = useState(null);
  const rows = useMemo(() => tasks.map((t) => ({ ...t, statusLabel: STATUS_OF[t.status]?.label, priorityLabel: PRIORITY_OF[t.priority]?.label, projectName: t.project?.name || '',
    assigneeNames: t.assignees.map((a) => a.name).join(', '), tagText: (t.tags || []).join(', ') })), [tasks]);
  const columns = [
    { key: 'code', label: 'Task', value: (t) => Number(String(t.code).replace(/\D/g, '')) || 0, render: (t) => <span className="cc-tt"><span className="mono cc-code">{t.code}</span><b>{t.title}</b></span> },
    { key: 'projectName', label: 'Project' },
    { key: 'statusLabel', label: 'Status', value: (t) => STATUS.findIndex((s) => s.value === t.status) * 1e6 + (t.dueDate ? Date.parse(`${t.dueDate}T00:00:00Z`) / 864e5 : 99999), render: (t) => <Badge tone={STATUS_OF[t.status].tone}>{STATUS_OF[t.status].label}</Badge> },
    { key: 'priorityLabel', label: 'Priority', value: (t) => PRIORITY_RANK[t.priority], render: (t) => (t.priority === 'normal' ? <span className="n-cs">—</span> : <Badge tone={PRIORITY_OF[t.priority].tone}>{PRIORITY_OF[t.priority].label}</Badge>) },
    { key: 'assigneeNames', label: 'Assigned', render: (t) => (t.assignees.length ? <span className="cc-nowrap">{t.assigneeNames}</span> : <span className="n-cs">nobody</span>) },
    { key: 'dueDate', label: 'Due', value: (t) => t.dueDate || '9999', render: (t) => (t.dueDate ? <span className={`mono cc-nowrap${t.overdue ? ' cc-late' : ''}`}>{shortDay(t.dueDate)}{t.overdue ? ' · late' : ''}</span> : <span className="n-cs">—</span>) },
    { key: 'subtasks', label: 'Subtasks', value: (t) => (t.subtasksTotal ? t.subtasksDone / t.subtasksTotal : -1), render: (t) => (t.subtasksTotal ? <span className="mono">{t.subtasksDone}/{t.subtasksTotal}</span> : <span className="n-cs">—</span>) },
    { key: 'tagText', label: 'Tags', hide: true, render: (t) => (t.tags.length ? t.tags.map((x) => <span key={x} className="cc-chip">{x}</span>) : <span className="n-cs">—</span>) },
  ];
  const filters = [
    { key: 'statusLabel', label: 'Status', column: 'statusLabel', options: STATUS.map((s) => s.label).filter((l) => rows.some((r) => r.statusLabel === l)) },
    { key: 'priorityLabel', label: 'Priority', column: 'priorityLabel', options: PRIORITY.map((p) => p.label).filter((l) => rows.some((r) => r.priorityLabel === l)) },
    { key: 'projectName', label: 'Project', column: 'projectName', options: [...new Set(rows.map((r) => r.projectName))].sort() },
  ];
  const run = (kind) => (sel) => setBulk({ kind, rows: sel });
  const done = (d) => {
    setBulk(null);
    const said = [d.done.length ? `${d.done.length} changed` : '', d.refused.length ? `not changed: ${d.refused.map((r) => `${r.code || 'a task'} (${r.why})`).join('; ')}` : ''].filter(Boolean).join(' · ') || 'Nothing changed';
    toast(said, { tone: d.refused.length ? (d.done.length ? 'info' : 'error') : 'success' });
    if (d.__undo) offerUndo(d, `${d.done.length} task${d.done.length === 1 ? '' : 's'} changed`);
    reload();
  };
  return (
    <>
      <DataTable viewKey="cc:tasks" search={false} rows={rows} rowId={(t) => t.id} columns={columns} filters={filters}
        initialSort={{ key: 'statusLabel', dir: 'asc' }} pageSize={rows.length > 25 ? 25 : 0} onRowClick={onOpen} pickColumns minWidth={900}
        rowClass={(t) => (t.overdue ? 'cc-row-late' : '')}
        selectable={manages} bulkActions={manages ? [
          { key: 'status', label: 'Move to…', onRun: run('status') },
          { key: 'priority', label: 'Priority…', tone: 'ghost', onRun: run('priority') },
          { key: 'due', label: 'Due date…', tone: 'ghost', onRun: run('due') },
          { key: 'assign', label: 'Add someone…', tone: 'ghost', onRun: run('assign') },
          { key: 'unassign', label: 'Take someone off…', tone: 'ghost', onRun: run('unassign') },
          { key: 'archive', label: 'Archive', tone: 'ghost', onRun: run('archive') },
        ] : []} />
      {bulk && <BulkDialog kind={bulk.kind} rows={bulk.rows} people={people} onClose={() => setBulk(null)} onDone={done} />}
    </>
  );
}

/* ── Calendar: a real month grid and a week time grid (QLabs v4 §20) ─────────── */
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function TaskCalendar({ tasks, onOpen, onDay }) {
  const [mode, setMode] = useState('month');
  const [anchor, setAnchor] = useState(() => new Date(`${todayIso()}T00:00:00`));
  const today = todayIso();
  const byDay = useMemo(() => {
    const m = new Map();
    tasks.forEach((t) => { if (t.dueDate) { if (!m.has(t.dueDate)) m.set(t.dueDate, []); m.get(t.dueDate).push(t); } });
    return m;
  }, [tasks]);
  const undated = tasks.filter((t) => !t.dueDate).length;
  let days; let label;
  if (mode === 'month') {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const start = addDays(first, -first.getDay());
    days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    if (days[35].getMonth() !== anchor.getMonth()) days = days.slice(0, 35);
    label = `${MONTHS[anchor.getMonth()]} ${anchor.getFullYear()}`;
  } else {
    const start = addDays(anchor, -anchor.getDay());
    days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    label = `${days[0].getDate()} ${MONTHS[days[0].getMonth()].slice(0, 3)} – ${days[6].getDate()} ${MONTHS[days[6].getMonth()].slice(0, 3)} ${days[6].getFullYear()}`;
  }
  const step = (n) => setAnchor((a) => (mode === 'month' ? new Date(a.getFullYear(), a.getMonth() + n, 1) : addDays(a, 7 * n)));
  const onToday = days.some((d) => isoOf(d) === today);
  const chip = (t) => (
    <button key={t.id} type="button" className={`cc-cal-t${t.overdue ? ' late' : ''} s-${t.status}`} onClick={(e) => { e.stopPropagation(); onOpen(t); }} title={`${t.code} · ${t.title} · ${STATUS_OF[t.status].label}`}>
      <span className="mono">{t.code}</span> {t.title}
    </button>
  );
  const nowPct = (() => { const n = new Date(); return ((n.getHours() * 60 + n.getMinutes() - 8 * 60) / (12 * 60)) * 100; })();
  return (
    <div className="n-card cc-cal">
      <div className="cc-cal-bar">
        <ModuleSwitch size="sm" label="Calendar range" value={mode} onChange={setMode}
          options={[{ value: 'month', label: 'Month', sub: 'A month of due dates', icon: I.sched }, { value: 'week', label: 'Week', sub: 'One week, as a time grid', icon: I.clock }]} />
        <div className="cc-cal-nav">
          <button type="button" className="n-btn ghost sm" onClick={() => step(-1)} aria-label="Earlier">{I.chevL}</button>
          <b className="cc-cal-lbl">{label}</b>
          <button type="button" className="n-btn ghost sm" onClick={() => step(1)} aria-label="Later">{I.chevR}</button>
          {!onToday && <button type="button" className="n-btn ghost sm" onClick={() => setAnchor(new Date(`${today}T00:00:00`))}>Today</button>}
        </div>
        <span className="cc-note mono">{undated ? `${undated} without a due date — not shown` : ''}</span>
      </div>
      {mode === 'month' ? (
        <>
          <div className="cc-cal-head">{DOW.map((d) => <span key={d}>{d}</span>)}</div>
          <div className="cc-cal-grid">
            {days.map((d) => {
              const iso = isoOf(d); const list = byDay.get(iso) || [];
              return (
                <div key={iso} className={`cc-cal-d${d.getMonth() !== anchor.getMonth() ? ' out' : ''}${iso === today ? ' today' : ''}${d.getDay() === 0 ? ' off' : ''}${onDay ? ' click' : ''}`}
                  onClick={onDay ? () => onDay(iso) : undefined} title={onDay ? 'Add a task due this day' : undefined}>
                  <span className="cc-cal-n mono">{d.getDate()}</span>
                  {list.slice(0, 3).map(chip)}
                  {list.length > 3 && <span className="cc-cal-more">+{list.length - 3} more</span>}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="cc-week">
          <div className="cc-week-head"><span />{days.map((d) => <span key={isoOf(d)} className={isoOf(d) === today ? 'today' : ''}>{DOW[d.getDay()]} <b className="mono">{d.getDate()}</b></span>)}</div>
          <div className="cc-week-all"><span className="cc-week-l">Due</span>{days.map((d) => <div key={isoOf(d)} className={`cc-week-c${isoOf(d) === today ? ' today' : ''}${d.getDay() === 0 ? ' off' : ''}`}>{(byDay.get(isoOf(d)) || []).map(chip)}</div>)}</div>
          <div className="cc-week-grid">
            <div className="cc-week-hours">{Array.from({ length: 12 }, (_, i) => <span key={i} className="mono">{String(8 + i).padStart(2, '0')}:00</span>)}</div>
            {days.map((d) => (
              <div key={isoOf(d)} className={`cc-week-col${isoOf(d) === today ? ' today' : ''}${d.getDay() === 0 ? ' off' : ''}`}>
                {Array.from({ length: 12 }, (_, i) => <span key={i} className="cc-week-slot" />)}
                {isoOf(d) === today && nowPct >= 0 && nowPct <= 100 && <i className="cc-now" style={{ top: `${nowPct}%` }} title="Now" />}
              </div>
            ))}
          </div>
          <p className="cc-note">Tasks have a due day, not a time — they sit in the Due row; the grid shows the working day.</p>
        </div>
      )}
    </div>
  );
}
