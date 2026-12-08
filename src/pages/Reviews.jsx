/* Reviews — the reviewer's queue (Phase 3). The heading IS the switch: Submissions · Date
   requests (QLabs v4 §17). Cards first, the table as a toggle for bulk work (approve or send back
   several with one reason — each freelancer still gets one mail). Oldest first: what has waited
   longest is at the top. Only the projects you manage; admins see every project. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, openFile } from '../api.js';
import { Badge, DataTable, Empty, HeaderActions, HeaderSlotProvider, I, ModuleSwitch, PageHeader, SegField, Select } from '../kit/ui.jsx';
import { initialsOf } from '../parts.jsx';
import { PeopleSkel } from './skeletons.jsx';
import { DateDecideDialog, DecideDialog } from '../review.jsx';
import { PRIORITY_OF, shortDay, dueWord } from '../taskModel.js';

const TABS = [
  { value: 'submissions', label: 'Submissions', sub: 'Work handed in — approve it or send it back', icon: I.check },
  { value: 'dates', label: 'Date requests', sub: 'Freelancers asking to move a due date', icon: I.sched },
];
const waited = (d) => {
  const h = Math.round((Date.now() - new Date(d).getTime()) / 3600000);
  if (h < 1) return 'just now';
  if (h < 24) return `${h} h`;
  const days = Math.round(h / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
};

export default function Reviews() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'dates' ? 'dates' : 'submissions';
  const layout = sp.get('as') === 'table' ? 'table' : 'cards';
  const project = sp.get('project') || '';
  const person = sp.get('person') || '';
  const set = (k, v) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [dlg, setDlg] = useState(null);
  const load = useCallback(() => {
    const q = new URLSearchParams({ tab, ...(project ? { project } : {}), ...(person ? { freelancer: person } : {}) });
    return api(`/console/reviews?${q}`).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  }, [tab, project, person]);
  useEffect(() => { setD(null); load(); }, [load]);
  useEffect(() => { const h = () => load(); window.addEventListener('cc:changed', h); return () => window.removeEventListener('cc:changed', h); }, [load]);
  const items = d?.items || [];
  /* the filter lists come from what is waiting, so nothing offered leads nowhere */
  const projOpts = useMemo(() => {
    const m = new Map(); items.forEach((x) => x.task.project && m.set(x.task.project.id, x.task.project.name));
    return [{ value: '', label: 'All projects' }, ...[...m].map(([value, label]) => ({ value, label }))];
  }, [items]);
  const personOpts = useMemo(() => {
    const m = new Map(); items.forEach((x) => m.set(x.by.id, x.by.name));
    return [{ value: '', label: 'Anyone' }, ...[...m].map(([value, label]) => ({ value, label }))];
  }, [items]);
  const done = () => { setDlg(null); load(); };
  const counts = d?.counts;

  const head = (
    <HeaderActions>
      <div className="cc-hfilters">
        <Select value={project} onChange={(v) => set('project', v)} options={projOpts} placeholder="All projects" minWidth={170} />
        <Select value={person} onChange={(v) => set('person', v)} options={personOpts} placeholder="Anyone" minWidth={150} />
        {tab === 'submissions' && <SegField compact value={layout} onChange={(v) => set('as', v === 'cards' ? '' : v)} options={[{ value: 'cards', label: 'Cards' }, { value: 'table', label: 'Table' }]} title="Show as" />}
      </div>
    </HeaderActions>
  );

  const subCard = (x) => (
    <article key={x.id} className="n-card cc-rcard">
      <header>
        <button type="button" className="cc-rcard-t" onClick={() => nav(`/tasks/${x.task.id}`)}>
          <span className="mono cc-code">{x.task.code}</span><b>{x.task.title}</b><small>{x.task.project?.name}</small>
        </button>
        <span className="mono n-cs" title="Waiting since">{waited(x.at)}</span>
      </header>
      <div className="cc-rcard-who"><span className="cc-av sm">{initialsOf(x.by.name)}</span><span><b>{x.by.name}</b> · round {x.round}{x.hours != null ? <span className="mono"> · {x.hours} h</span> : null}</span>
        {x.task.priority && x.task.priority !== 'normal' && <Badge tone={PRIORITY_OF[x.task.priority].tone}>{PRIORITY_OF[x.task.priority].label}</Badge>}
        {x.task.dueDate && <span className="mono cc-due">{dueWord(x.task.dueDate, 'in_progress')}</span>}</div>
      <p className="cc-c-b">{x.note}</p>
      {(x.files || []).length > 0 && <span className="cc-c-files">{x.files.map((f) => <button key={f.id} type="button" className="cc-chip cc-chip-btn" onClick={(e) => { e.stopPropagation(); openFile(f.id).catch(() => {}); }}>{I.doc}{f.name}</button>)}</span>}
      <footer>
        <button type="button" className="n-btn sm" onClick={() => setDlg({ kind: 'decide', decision: 'approved', items: [x] })}>{I.check}Approve</button>
        <button type="button" className="n-btn sm ghost" onClick={() => setDlg({ kind: 'decide', decision: 'revision', items: [x] })}>Send back</button>
      </footer>
    </article>
  );
  const dateCard = (x) => (
    <article key={x.id} className="n-card cc-rcard">
      <header>
        <button type="button" className="cc-rcard-t" onClick={() => nav(`/tasks/${x.task.id}`)}>
          <span className="mono cc-code">{x.task.code}</span><b>{x.task.title}</b><small>{x.task.project?.name}</small>
        </button>
        <span className="mono n-cs" title="Waiting since">{waited(x.at)}</span>
      </header>
      <div className="cc-rcard-who"><span className="cc-av sm">{initialsOf(x.by.name)}</span><span><b>{x.by.name}</b> asks for <span className="mono">{x.from ? shortDay(x.from) : 'no date'} → {shortDay(x.to)}</span></span></div>
      <p className="cc-c-b">“{x.reason}”</p>
      <footer>
        <button type="button" className="n-btn sm" onClick={() => setDlg({ kind: 'date', accept: true, item: x })}>Move the date</button>
        <button type="button" className="n-btn sm ghost" onClick={() => setDlg({ kind: 'date', accept: false, item: x })}>Keep it</button>
      </footer>
    </article>
  );

  const rows = items.map((x) => ({ ...x, code: x.task.code, title: x.task.title, projectName: x.task.project?.name || '', who: x.by.name, waitedH: (Date.now() - new Date(x.at).getTime()) / 3600000 }));
  const columns = [
    { key: 'code', label: 'Task', value: (r) => Number(String(r.code).replace(/\D/g, '')) || 0, render: (r) => <span className="cc-tt"><span className="mono cc-code">{r.code}</span><b>{r.title}</b></span> },
    { key: 'projectName', label: 'Project' },
    { key: 'who', label: 'From', render: (r) => <span className="cc-nowrap">{r.who} · round {r.round}</span> },
    { key: 'hours', label: 'Hours', value: (r) => (r.hours == null ? -1 : r.hours), render: (r) => (r.hours == null ? <span className="n-cs">—</span> : <span className="mono">{r.hours}</span>) },
    { key: 'note', label: 'Note', render: (r) => <span className="cc-clip">{r.note}</span> },
    { key: 'files', label: 'Files', value: (r) => (r.files || []).length, render: (r) => ((r.files || []).length ? <span className="mono">{r.files.length}</span> : <span className="n-cs">—</span>) },
    { key: 'waitedH', label: 'Waiting', render: (r) => <span className="mono">{waited(r.at)}</span> },
  ];

  const body = err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the queue" hint={err} /></div>
    : !d ? <PeopleSkel view={layout === 'table' && tab === 'submissions' ? 'table' : 'cards'} />
      : !items.length ? (
        <div className="n-card"><Empty icon={I.check} title={tab === 'dates' ? 'No date requests waiting' : 'Nothing waiting for review'}
          hint={tab === 'dates' ? 'When a freelancer asks to move a due date, it shows here.' : 'When a freelancer submits work on your projects, it shows here, oldest first.'} /></div>
      ) : tab === 'dates' ? <div className="cc-rgrid">{items.map(dateCard)}</div>
        : layout === 'cards' ? <div className="cc-rgrid">{items.map(subCard)}</div>
          : (
            <DataTable viewKey="cc:reviews" search={false} rows={rows} rowId={(r) => r.id} columns={columns}
              filters={[{ key: 'projectName', label: 'Project', column: 'projectName', options: [...new Set(rows.map((r) => r.projectName))].sort() }, { key: 'who', label: 'From', column: 'who', options: [...new Set(rows.map((r) => r.who))].sort() }]}
              initialSort={{ key: 'waitedH', dir: 'desc' }} pageSize={rows.length > 25 ? 25 : 0} onRowClick={(r) => nav(`/tasks/${r.task.id}`)} minWidth={820}
              selectable bulkActions={[
                { key: 'approve', label: 'Approve…', onRun: (sel) => setDlg({ kind: 'decide', decision: 'approved', items: sel }) },
                { key: 'back', label: 'Send back…', tone: 'ghost', onRun: (sel) => setDlg({ kind: 'decide', decision: 'revision', items: sel }) },
              ]} />
          );

  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={<ModuleSwitch label="Show" options={TABS.map((t) => ({ ...t, label: `${t.label}${counts ? ` · ${t.value === 'dates' ? counts.dates : counts.submissions}` : ''}` }))} value={tab} onChange={(v) => set('tab', v === 'submissions' ? '' : v)} />}
          why="Work and date changes waiting on you, on the projects you manage — the longest-waiting first. Approving completes the task; sending back needs a reason, and the freelancer picks it back up. Every decision can be undone straight after." />
        {head}
        {d && <p className="cc-note mono" aria-live="polite">{items.length} waiting{project || person ? ' · filtered' : ''}</p>}
        {body}
      </div>
      {dlg?.kind === 'decide' && <DecideDialog decision={dlg.decision} items={dlg.items} onClose={() => setDlg(null)} onDone={done} />}
      {dlg?.kind === 'date' && <DateDecideDialog request={dlg.item} task={dlg.item.task} accept={dlg.accept} onClose={() => setDlg(null)} onDone={done} />}
    </HeaderSlotProvider>
  );
}
