/* A project's own page (11 Dec 2026) — what a Projects card opens. The header names it (client,
   code, dates, managers, and both of its states: the programme's own, and whether it takes work);
   then a strip of views, each in the address (?view=):

     Overview  a band of answers — on time, the work by stage, late, hours against the estimates —
               then the next tasks to fall due and who is carrying the work here
     Tasks     every task on the project in a table (Tasks opens with this project chosen)
     People    each person on the project: their open work by stage, done, late, hours
     Activity  what happened on the project's tasks, newest first, by day

   Reads GET /console/projects/:id/overview and /activity — scoped as the Projects list is. */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, Empty, I, MetaBar, Skel, ViewStrip } from '../kit/ui.jsx';
import { Band, Bars, Ring, Segments, Tile } from '../kit/viz.jsx';
import { PersonName } from '../person.jsx';
import { RI, dayText, initialsOf } from '../parts.jsx';
import { hText } from '../hours.jsx';
import { Assignees } from './Tasks.jsx';
import { STATUS_OF, PRIORITY_OF, shortDay, dueWord } from '../taskModel.js';
import { HomeSkel } from './skeletons.jsx';
import { useActivityFilters } from '../activityFilters.jsx';

const KIND = { programme: 'Programme', engagement: 'Engagement', code: 'Internal code' };
const VIEWS = [
  { value: 'overview', label: 'Overview', icon: I.dash },
  { value: 'tasks', label: 'Tasks', icon: I.desk },
  { value: 'people', label: 'People', icon: RI.people },
  { value: 'activity', label: 'Activity', icon: I.clock },
];
const STAGE = [
  { key: 'open', label: 'Open', tone: 'mute' },
  { key: 'in_progress', label: 'In progress', tone: 'd' },
  { key: 'submitted', label: 'In review', tone: 'warn' },
  { key: 'revision', label: 'Sent back', tone: 'bad' },
  { key: 'completed', label: 'Completed', tone: 'ok' },
];
const ACTION = { created: 'created', status: 'moved', submitted: 'handed in', approved: 'approved', sent_back: 'sent back', time: 'logged time on', date_request: 'asked to move', comment: 'commented on',
  edited: 'edited', assigned: 'assigned', unassigned: 'took someone off', items: 'updated the checklist of', deleted: 'deleted', withdrawn: 'withdrew', import: 'imported',
  files: 'added files to', file_removed: 'removed a file from', date_accepted: 'moved the due date of', date_declined: 'kept the due date of', date_withdrawn: 'withdrew a date request on' };
const dayHead = (d) => new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short' });

export default function Project() {
  const { id } = useParams();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const view = VIEWS.some((v) => v.value === sp.get('view')) ? sp.get('view') : 'overview';
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => api(`/console/projects/${id}/overview`).then((x) => live && setD(x)).catch((e) => live && setErr(e.message));
    load();
    window.addEventListener('cc:changed', load);
    return () => { live = false; window.removeEventListener('cc:changed', load); };
  }, [id]);
  const crumb = <div className="n-crumb"><button type="button" className="n-back" onClick={() => nav('/projects')}>{I.chevL}Projects</button></div>;
  if (err) return <div className="n-page">{crumb}<div className="n-card"><Empty icon={I.alert} title="Can't open this project" hint={err} /></div></div>;
  if (!d) return <div className="n-page">{crumb}<Skel h={22} w="40%" /><div style={{ height: 14 }} /><HomeSkel tiles={4} /></div>;
  const p = d.project;
  const facts = [
    { icon: I.client, value: p.client, label: 'Client' },
    { icon: I.programs, value: [p.deliveryId, p.code].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '), label: 'Code' },
    { icon: I.sched, value: p.startDate || p.endDate ? `${dayText(p.startDate) || '…'} → ${dayText(p.endDate) || '…'}` : '', label: 'Dates' },
    { icon: RI.people, value: (p.pms || []).join(', '), label: 'Project managers' },
  ];
  const setView = (v) => { const n = new URLSearchParams(sp); if (v === 'overview') n.delete('view'); else n.set('view', v); setSp(n, { replace: true }); };
  return (
    <div className="n-page">
      {crumb}
      <header className="cc-task-head">
        <div className="cc-task-id">
          <Badge tone="b-c">{KIND[p.kind] || p.kind}</Badge>
          {p.status && <Badge tone="b-m">{`Programme ${String(p.status).toLowerCase()}`}</Badge>}
          <Badge tone={p.active ? 'b-g' : 'b-m'}>{p.active ? 'Taking work' : 'Not taking work'}</Badge>
        </div>
        <h1 className="cc-task-t">{p.name}</h1>
        <MetaBar items={facts} />
        <div className="cc-task-acts">
          <button type="button" className="n-btn sm" onClick={() => nav(`/tasks?view=board&project=${p.id}`)}>{I.grid}Open its board</button>
          <button type="button" className="n-btn sm ghost" onClick={() => nav(`/hours?project=${p.id}`)}>{I.clock}Its hours</button>
        </div>
      </header>
      <ViewStrip label="Project views" value={view} options={VIEWS} onChange={setView} />
      {view === 'overview' && <Overview d={d} nav={nav} />}
      {view === 'tasks' && <ProjectTasks id={p.id} nav={nav} />}
      {view === 'people' && <People d={d} />}
      {view === 'activity' && <Activity id={p.id} nav={nav} />}
    </div>
  );
}

function Overview({ d, nav }) {
  const st = d.stages;
  const live = st.open + st.in_progress + st.submitted + st.revision;
  const ot = d.onTime;
  const pct = ot.withDue ? Math.round((ot.onTime / ot.withDue) * 100) : null;
  const h = d.hours;
  return (
    <div className="cc-stack">
      <Band cols={4}>
        <Tile label="On time" info="Of the tasks completed here that had a due date, how many were done on or before it." value={pct == null ? '—' : pct} unit={pct == null ? '' : '%'}
          sub={ot.withDue ? `${ot.onTime} of ${ot.withDue}${ot.noDue ? ` · ${ot.noDue} undated` : ''}` : 'nothing dated completed yet'}>
          <div className="cc-ringrow"><Ring part={ot.onTime} whole={ot.withDue} size={118} tone="ok"><b className="mono">{ot.onTime}</b><small>on time</small></Ring>
            <ul className="cc-ringkey"><li><i className="t-ok" />On time <b className="mono">{ot.onTime}</b></li><li><i className="t-bad" />Late <b className="mono">{ot.late}</b></li><li><i className="t-mute" />No date <b className="mono">{ot.noDue}</b></li></ul></div>
        </Tile>
        <Tile label="The work" info="Every task on the project, by where it stands." value={d.total} sub={`${live} open · ${st.completed} completed`} onClick={() => nav(`/tasks?view=board&project=${d.project.id}`)}>
          <Segments legend={5} parts={STAGE.map((x) => ({ key: x.key, label: x.label, n: st[x.key], tone: x.tone }))} />
        </Tile>
        <Tile label="Late" info="Open tasks past their due date (work waiting for review is not counted late)." value={d.late} sub={d.late ? 'past the due date' : 'nothing late'} onClick={() => nav(`/tasks?view=table&project=${d.project.id}`)}>
          <Bars rows={d.people.filter((x) => x.late).map((x) => ({ key: x.id, label: x.name, n: x.late, tone: 'bad' }))} max={3} />
          {!d.late && <p className="cc-tile-quiet">Every open task is within its date.</p>}
        </Tile>
        <Tile label="Hours" info="Hours logged on the project's tasks, against the sum of their estimates." value={hText(h.logged).replace(' h', '')} unit=" h"
          sub={`of ${hText(h.estimate)} estimated · ${hText(h.thisWeek)} this week${h.overEstimate ? ` · ${h.overEstimate} over estimate` : ''}`} onClick={() => nav(`/hours?project=${d.project.id}`)}>
          <div className="cc-meter" title={`${h.logged} of ${h.estimate} h`}><i style={{ width: `${h.estimate ? Math.min(100, (h.logged / h.estimate) * 100) : 0}%` }} /></div>
        </Tile>
      </Band>
      <div className="n-two cc-two">
        <section className="n-card" aria-label="Next due">
          <div className="n-chd"><div><div className="n-ct">Next to fall due</div><div className="n-cs">{d.next.length ? `late first · ${d.undated ? `${d.undated} open without a date` : 'every open task is dated'}` : 'nothing dated is open'}</div></div></div>
          {!d.next.length ? <Empty icon={I.sched} title="Nothing dated is open" hint="Open tasks with a due date show here, the soonest first." /> : (
            <ul className="cc-tlist">
              {d.next.map((t) => (
                <li key={t.id}>
                  <button type="button" className={`cc-trow${t.overdue ? ' late' : ''}`} onClick={() => nav(`/tasks/${t.id}`)}>
                    <span className="mono cc-code">{t.code}</span>
                    <span className="cc-trow-t"><b>{t.title}</b></span>
                    <Badge tone={STATUS_OF[t.status].tone}>{STATUS_OF[t.status].label}</Badge>
                    {t.priority !== 'normal' && <Badge tone={PRIORITY_OF[t.priority].tone}>{PRIORITY_OF[t.priority].label}</Badge>}
                    <Assignees people={t.assignees} />
                    <span className={`mono cc-due${t.overdue ? ' late' : ''}`}>{dueWord(t.dueDate, t.status)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="n-card" aria-label="Who carries the work">
          <div className="n-chd"><div><div className="n-ct">Who carries the work</div><div className="n-cs">{d.people.length ? `${d.people.length} ${d.people.length === 1 ? 'person' : 'people'} on this project` : 'nobody assigned yet'}</div></div>
            <span className="cc-key">{STAGE.slice(0, 4).map((x) => <span key={x.key}><i className={`t-${x.tone}`} />{x.label}</span>)}</span></div>
          <LoadList people={d.people} />
        </section>
      </div>
    </div>
  );
}

function LoadList({ people }) {
  const top = Math.max(1, ...people.map((p) => p.live));
  if (!people.length) return <Empty icon={RI.people} title="Nobody assigned yet" hint="Assign tasks on this project and the people show here." />;
  return (
    <ul className="cc-load">
      {people.map((p) => (
        <li key={p.id}>
          <span className="cc-load-who"><span className="cc-av sm">{initialsOf(p.name)}</span><PersonName id={p.id} name={p.name} /></span>
          <span className="cc-load-bar" title={STAGE.slice(0, 4).map((x) => `${x.label}: ${p[x.key]}`).join(' · ')}>
            {STAGE.slice(0, 4).map((x) => (p[x.key] ? <i key={x.key} className={`t-${x.tone}`} style={{ width: `${(p[x.key] / top) * 100}%` }} /> : null))}
          </span>
          <span className="mono cc-load-n">{p.live} <small>· {p.done} done</small></span>
          {p.late ? <Badge tone="b-r">{p.late} late</Badge> : <span className="cc-load-ok">—</span>}
        </li>
      ))}
    </ul>
  );
}

function People({ d }) {
  const rows = d.people.map((p) => ({ ...p }));
  const columns = [
    { key: 'name', label: 'Person', render: (r) => <span className="cc-load-who"><span className="cc-av sm">{initialsOf(r.name)}</span><PersonName id={r.id} name={r.name} /></span> },
    { key: 'live', label: 'Open', render: (r) => <span className="mono">{r.live}</span> },
    { key: 'in_progress', label: 'In progress', render: (r) => <span className="mono">{r.in_progress}</span> },
    { key: 'submitted', label: 'In review', render: (r) => <span className="mono">{r.submitted}</span> },
    { key: 'revision', label: 'Sent back', render: (r) => <span className="mono">{r.revision}</span> },
    { key: 'late', label: 'Late', render: (r) => (r.late ? <Badge tone="b-r">{r.late} late</Badge> : <span className="n-cs">—</span>) },
    { key: 'done', label: 'Done', render: (r) => <span className="mono">{r.done}</span> },
    { key: 'hours', label: 'Hours', render: (r) => <span className="mono">{r.hours} <small className="n-cs">· {r.hoursWeek} this week</small></span> },
  ];
  return rows.length
    ? <DataTable viewKey="cc:project-people" rows={rows} rowId={(r) => r.id} columns={columns} search={false} initialSort={{ key: 'live', dir: 'desc' }} minWidth={760} />
    : <div className="n-card"><Empty icon={RI.people} title="Nobody assigned yet" hint="Assign tasks on this project and the people show here." /></div>;
}

function ProjectTasks({ id, nav }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/console/tasks?limit=500&project=${id}`).then((x) => setRows(x.tasks)).catch((e) => setErr(e.message)); }, [id]);
  if (err) return <div className="n-card"><Empty icon={I.alert} title="Could not read the tasks" hint={err} /></div>;
  if (!rows) return <Skel h={240} />;
  const columns = [
    { key: 'code', label: 'Task', value: (r) => Number(String(r.code).replace(/\D/g, '')) || 0, render: (r) => <span className="cc-tt"><span className="mono cc-code">{r.code}</span><b>{r.title}</b></span> },
    { key: 'status', label: 'Status', value: (r) => STATUS_OF[r.status]?.label, render: (r) => <Badge tone={STATUS_OF[r.status].tone}>{STATUS_OF[r.status].label}</Badge> },
    { key: 'who', label: 'On it', value: (r) => (r.assignees || []).map((a) => a.name).join(', '), render: (r) => <Assignees people={r.assignees} /> },
    { key: 'dueDate', label: 'Due', value: (r) => r.dueDate || '9999', render: (r) => <span className={`mono${r.overdue ? ' cc-due late' : ''}`}>{r.dueDate ? `${shortDay(r.dueDate)}${r.overdue ? ` · ${dueWord(r.dueDate, r.status)}` : ''}` : '—'}</span> },
    { key: 'estimateHours', label: 'Hours', value: (r) => r.actualHours || 0, render: (r) => <span className="mono">{r.actualHours || 0}{r.estimateHours ? ` / ${r.estimateHours}` : ''}</span> },
  ];
  return (
    <>
      <div className="cc-tabbar"><span className="n-cs mono">{rows.length} task{rows.length === 1 ? '' : 's'}</span><button type="button" className="n-btn ghost sm" onClick={() => nav(`/tasks?view=table&project=${id}`)}>Open in Tasks {I.chevR}</button></div>
      <DataTable viewKey="cc:project-tasks" rows={rows} rowId={(r) => r.id} columns={columns} searchKeys={['code', 'title']}
        filters={[{ key: 'status', label: 'Status', column: 'status', options: [...new Set(rows.map((r) => STATUS_OF[r.status]?.label))] }]}
        initialSort={{ key: 'dueDate', dir: 'asc' }} pageSize={25} onRowClick={(r) => nav(`/tasks/${r.id}`)} minWidth={780} />
    </>
  );
}

function Activity({ id, nav }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/console/projects/${id}/activity?limit=300`).then(setD).catch((e) => setErr(e.message)); }, [id]);
  const f = useActivityFilters(d?.items || [], { owners: d?.owners || [], get: (x) => ({ action: x.action, role: x.role, actor: x.actor }), viewKey: 'cc:project-activity', what: 'Project activity' });
  const groups = useMemo(() => {
    const m = new Map();
    f.shown.forEach((x) => { const h = dayHead(x.at); if (!m.has(h)) m.set(h, []); m.get(h).push(x); });
    return [...m.entries()];
  }, [f.shown]);
  if (err) return <div className="n-card"><Empty icon={I.alert} title="Could not read what happened" hint={err} /></div>;
  if (!d) return <><Skel h={36} /><div style={{ height: 10 }} /><Skel h={240} /></>;
  if (!d.items.length) return <div className="n-card"><Empty icon={I.clock} title="Nothing has happened yet" hint="Tasks created, moved, handed in and decided on this project show here." /></div>;
  return (
    <div className="cc-stack">
      {f.bar}
      {d.capped && <p className="n-cs cc-afl-cap">The latest {d.items.length} events are read; older ones are on each task's history.</p>}
      {!f.shown.length && <div className="n-card"><Empty icon={I.filter || I.clock} title="No events match" hint="Change a filter or clear them to see every event." /></div>}
      {groups.map(([h, list]) => (
        <section key={h} className="n-card cc-pact" aria-label={h}>
          <div className="cc-sec">{h}<span className="mono n-cs"> · {list.length}</span></div>
          <ul>
            {list.map((x) => (
              <li key={x.id} className={x.undone ? 'undone' : ''}>
                <span className="cc-av sm">{initialsOf(x.by)}</span>
                <button type="button" className="cc-pact-t" onClick={() => nav(`/tasks/${x.task.id}`)}>
                  <b>{x.by}</b> {ACTION[x.action] || x.action} <span className="mono">{x.task.code}</span> {x.task.title}
                  {x.action === 'status' && x.to ? <> → <Badge tone={STATUS_OF[x.to]?.tone || 'b-m'}>{STATUS_OF[x.to]?.label || x.to}</Badge></> : null}
                </button>
                {x.undone && <Badge tone="b-m">Undone</Badge>}
                <time className="mono">{new Date(x.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
