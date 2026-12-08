/* The task dialog — new and edit share it. A centred kit Modal, fields in a column grid
   (never a tall single column), guarded save that says what it is doing. Managers only. */
import { useEffect, useState } from 'react';
import { api } from './api.js';
import { DateField, Field, Input, Modal, SegField, Select, Textarea } from './kit/ui.jsx';
import { PRIORITY } from './taskModel.js';

/* the lists a form needs — read once per open */
export function useTaskLists(open) {
  const [lists, setLists] = useState({ projects: null, people: null, tags: null });
  useEffect(() => {
    if (!open) return;
    let live = true;
    Promise.all([
      api('/console/projects').then((d) => d.projects).catch(() => []),
      api('/console/tasks/assignable').then((d) => d.people).catch(() => []),
      api('/console/tasks/tags').then((d) => d.tags).catch(() => []),
    ]).then(([projects, people, tags]) => { if (live) setLists({ projects, people, tags }); });
    return () => { live = false; };
  }, [open]);
  return lists;
}

const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);

export default function TaskForm({ task, seed = {}, onClose, onSaved }) {
  const editing = !!task;
  const lists = useTaskLists(true);
  const [f, setF] = useState(() => ({
    projectId: task?.project?.id || seed.projectId || '',
    title: task?.title || '', description: task?.description || '',
    priority: task?.priority || 'normal',
    assignees: (task?.assignees || []).map((a) => a.id),
    startDate: task?.startDate || '', dueDate: task?.dueDate || seed.dueDate || '',
    estimateHours: task?.estimateHours ? String(task.estimateHours) : '',
    tags: task?.tags || [],
    subtasks: editing ? '' : '', checklist: editing ? '' : '',
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v && v.target ? v.target.value : v })); setErr(''); };
  const ready = f.projectId && f.title.trim() && !(f.startDate && f.dueDate && f.startDate > f.dueDate);
  const save = async () => {
    if (busy || !ready) return;
    setBusy(true); setErr('');
    const body = {
      projectId: f.projectId, title: f.title.trim(), description: f.description, priority: f.priority,
      assignees: f.assignees, startDate: f.startDate, dueDate: f.dueDate, estimateHours: Number(f.estimateHours) || 0, tags: f.tags,
    };
    if (!editing) { body.subtasks = lines(f.subtasks).map((title) => ({ title })); body.checklist = lines(f.checklist).map((title) => ({ title })); }
    try {
      const d = editing
        ? await api(`/console/tasks/${task.id}`, { method: 'PATCH', body })
        : await api('/console/tasks', { method: 'POST', body });
      onSaved(d.task);
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const projOpts = (lists.projects || []).filter((p) => p.active || p.id === f.projectId)
    .map((p) => ({ value: p.id, label: p.name, sub: [p.kind === 'code' ? 'Internal code' : p.kind === 'engagement' ? 'Engagement' : 'Programme', p.client, p.deliveryId].filter(Boolean).join(' · ') }));
  const peopleOpts = (lists.people || []).map((p) => ({ value: p.id, label: p.name, sub: [p.id, p.track].filter(Boolean).join(' · ') }));
  const tagOpts = [...new Set([...(lists.tags || []), ...f.tags])].map((t) => ({ value: t, label: t }));
  return (
    <Modal eyebrow={editing ? task.code : 'Tasks'} title={editing ? 'Edit the task' : 'New task'} size="lg" onClose={onClose} onConfirm={save} saving={busy}
      confirmLabel={busy ? 'Saving…' : editing ? 'Save changes' : 'Create the task'}
      confirmDisabled={!ready}>
      <div className="n-fgrid c2">
        <Field label="Project" span="all">
          {lists.projects === null ? <Input disabled value="Reading your projects…" readOnly />
            : projOpts.length ? <Select value={f.projectId} onChange={set('projectId')} options={projOpts} placeholder="Which project is this for?" searchable />
              : <p className="n-cs">No projects yet — link a programme, an engagement or a code in Projects first.</p>}
        </Field>
        <Field label="Title" span="all"><Input value={f.title} onChange={set('title')} placeholder="What has to be made" maxLength={240} autoFocus={!editing} /></Field>
        <Field label="Brief" span="all"><Textarea rows={4} value={f.description} onChange={set('description')} placeholder="What good looks like, links, the format to hand in" /></Field>
        <Field label="Priority"><SegField compact value={f.priority} onChange={set('priority')} options={PRIORITY.map((p) => ({ value: p.value, label: p.label }))} /></Field>
        <Field label="Assigned to">
          {lists.people === null ? <Input disabled value="Reading…" readOnly />
            : peopleOpts.length ? <Select multiple value={f.assignees} onChange={set('assignees')} options={peopleOpts} placeholder="Nobody yet" searchable />
              : <p className="n-cs">No freelancer has accepted an invite yet.</p>}
        </Field>
        <Field label="Starts"><DateField value={f.startDate} onChange={set('startDate')} placeholder="Optional" /></Field>
        <Field label="Due"><DateField value={f.dueDate} onChange={set('dueDate')} min={f.startDate || undefined} placeholder="Optional" /></Field>
        <Field label="Estimate (hours)"><Input type="number" min="0" step="0.5" value={f.estimateHours} onChange={set('estimateHours')} placeholder="0" /></Field>
        <Field label="Tags"><Select multiple allowCreate value={f.tags} onChange={set('tags')} options={tagOpts} placeholder="None" searchable /></Field>
        {!editing && <>
          <Field label="Subtasks"><Textarea rows={3} value={f.subtasks} onChange={set('subtasks')} placeholder="One per line" /></Field>
          <Field label="Checklist"><Textarea rows={3} value={f.checklist} onChange={set('checklist')} placeholder="One per line" /></Field>
        </>}
      </div>
      {f.startDate && f.dueDate && f.startDate > f.dueDate && <p className="cc-err" role="alert">The task is due before it starts.</p>}
      {err && <p className="cc-err" role="alert">{err}</p>}
    </Modal>
  );
}
