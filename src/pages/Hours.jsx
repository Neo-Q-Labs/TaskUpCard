/* Hours (Phase 4) — the week, answered first: who logged how much on which day, and each task's
   hours against its estimate. The view switch is the heading (Week · Table); the week picker and
   filters sit on its right. A freelancer sees their own week; a manager their projects; an admin
   everything. Every number is a sum of logged rows — nothing invented. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { DataTable, Empty, HeaderActions, HeaderSlotProvider, I, ModuleSwitch, PageHeader, Select } from '../kit/ui.jsx';
import { initialsOf } from '../parts.jsx';
import { HoursSkel } from './skeletons.jsx';
import { hText } from '../hours.jsx';
import { shortDay } from '../taskModel.js';

const VIEWS = [
  { value: 'week', label: 'Week', sub: 'Each person by day, and every task against its estimate', icon: I.sched },
  { value: 'table', label: 'Table', sub: 'Every entry in rows — filter and sort', icon: I.programs },
];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const span = (days) => (days?.length ? `${shortDay(days[0])} – ${shortDay(days[6])}` : '');
const num = (h) => (h ? Number(h).toLocaleString('en-GB', { maximumFractionDigits: 2 }) : '');

export default function Hours({ me }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const role = me.consoleRole;
  const manages = role === 'admin' || role === 'manager';
  const view = params.get('view') === 'table' ? 'table' : 'week';
  const week = params.get('week') || '';
  const f = { project: params.get('project') || '', person: params.get('person') || '' };
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [projects, setProjects] = useState([]);
  const load = useCallback(() => {
    const q = new URLSearchParams();
    if (week) q.set('week', week);
    if (f.project) q.set('project', f.project);
    if (f.person && manages) q.set('person', f.person);
    return api(`/console/hours?${q}`).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  }, [week, f.project, f.person, manages]);
  useEffect(() => { setD(null); load(); }, [load]);
  useEffect(() => { const h = () => load(); window.addEventListener('cc:changed', h); return () => window.removeEventListener('cc:changed', h); }, [load]);
  useEffect(() => { api('/console/projects').then((x) => setProjects(x.projects || x.items || [])).catch(() => {}); }, []);
  const projOpts = [{ value: '', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name || p.title, sub: p.code || p.deliveryId || '' }))];
  const people = d?.people || [];

  const header = (
    <HeaderActions>
      <div className="cc-hfilters">
        <div className="cc-wk" role="group" aria-label="Which week">
          <button type="button" className="n-xs ico" onClick={() => set('week', d?.prev)} disabled={!d} aria-label="Previous week">{I.chevL}</button>
          <span className="mono cc-wk-l">{d ? `${d.week} · ${span(d.days)}` : '…'}</span>
          <button type="button" className="n-xs ico" onClick={() => set('week', d?.next)} disabled={!d} aria-label="Next week">{I.chevR}</button>
          {week && <button type="button" className="n-xs" onClick={() => set('week', '')}>This week</button>}
        </div>
        <Select value={f.project} onChange={(v) => set('project', v)} options={projOpts} placeholder="All projects" minWidth={170} />
        {manages && <Select value={f.person} onChange={(v) => set('person', v)} options={[{ value: '', label: 'Everyone' }, ...people.map((p) => ({ value: p.id, label: p.name, sub: p.id }))]} placeholder="Everyone" minWidth={150} />}
      </div>
    </HeaderActions>
  );

  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={<ModuleSwitch label="Show hours as" options={VIEWS} value={view} onChange={(v) => set('view', v === 'week' ? '' : v)} />}
          why={role === 'freelancer' ? 'Your logged hours, day by day, and how each task stands against its estimate. Log time from a task’s page.'
            : 'Hours logged on the projects you manage, by person and day, and each task against its estimate. Corrections are made from the task’s page.'} />
        {header}
        {d && <p className="cc-note mono" aria-live="polite">{hText(d.total)} logged · {people.length} {people.length === 1 ? 'person' : 'people'} · {d.tasks.length} task{d.tasks.length === 1 ? '' : 's'}</p>}
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the hours" hint={err} /></div>
          : !d ? <HoursSkel />
            : view === 'table' ? <HoursTable d={d} nav={nav} manages={manages} />
              : <WeekView d={d} nav={nav} />}
      </div>
    </HeaderSlotProvider>
  );
}

function WeekView({ d, nav }) {
  const dayTotals = d.days.map((_, i) => d.people.reduce((a, p) => a + p.days[i], 0));
  if (!d.people.length) {
    return <div className="n-card"><Empty icon={I.clock} title="No hours this week" hint="Hours appear here as they are logged on tasks." /></div>;
  }
  const max = Math.max(...d.tasks.map((t) => Math.max(t.estimate, t.actual)), 1);
  return (
    <>
      <section className="n-card" aria-label="By person and day">
        <div className="cc-sec">By person and day</div>
        <div className="cc-mx-wrap">
          <table className="n-tbl cc-wk-grid">
            <thead><tr><th>Person</th>{d.days.map((day, i) => <th key={day} className="cc-mx-c"><span>{DOW[i]}</span><small className="mono">{shortDay(day).replace(/ \d{4}$/, '')}</small></th>)}<th className="cc-mx-c">Week</th></tr></thead>
            <tbody>
              {d.people.map((p) => (
                <tr key={p.id}>
                  <td><span className="cc-person"><span className="cc-av sm">{initialsOf(p.name)}</span><b>{p.name}</b></span></td>
                  {p.days.map((h, i) => <td key={i} className={`cc-mx-c mono${h ? ' has' : ''}`}>{num(h) || <span className="n-cs">·</span>}</td>)}
                  <td className="cc-mx-c mono"><b>{num(p.total)}</b></td>
                </tr>
              ))}
            </tbody>
            {d.people.length > 1 && <tfoot><tr><td><b>All</b></td>{dayTotals.map((h, i) => <td key={i} className="cc-mx-c mono">{num(h) || '·'}</td>)}<td className="cc-mx-c mono"><b>{num(d.total)}</b></td></tr></tfoot>}
          </table>
        </div>
      </section>
      <section className="n-card" aria-label="Tasks against their estimates">
        <div className="cc-sec">Tasks against their estimates</div>
        <ul className="cc-est">
          {d.tasks.map((t) => {
            const over = t.estimate > 0 && t.actual > t.estimate;
            return (
              <li key={t.id}>
                <button type="button" className="cc-est-row" onClick={() => nav(`/tasks/${t.id}`)}>
                  <span className="cc-tt"><span className="mono cc-code">{t.code}</span><b>{t.title}</b><small>{t.project}</small></span>
                  <span className="cc-est-bars" aria-hidden="true">
                    <i className="est" style={{ width: `${(t.estimate / max) * 100}%` }} />
                    <i className={`act${over ? ' over' : ''}`} style={{ width: `${(t.actual / max) * 100}%` }} />
                  </span>
                  <span className="cc-est-n mono">
                    <span><b>{hText(t.actual)}</b> logged</span>
                    <span>{t.estimate ? `${hText(t.estimate)} est.` : 'no estimate'}</span>
                    <span className={over ? 'cc-late' : 'n-cs'}>{t.estimate ? (over ? `+${hText(t.actual - t.estimate)} over` : `${hText(t.estimate - t.actual)} left`) : ''}</span>
                    <span className="n-cs">{hText(t.week)} this week</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="cc-est-key"><span><i className="est" />Estimate</span><span><i className="act" />Logged so far, all time</span><span className="n-cs">The week’s share is the last figure on each row.</span></div>
      </section>
    </>
  );
}

function HoursTable({ d, nav, manages }) {
  const rows = useMemo(() => d.rows.map((r) => ({ ...r, personName: r.person.name, dayName: DOW[d.days.indexOf(r.date)] || '' })), [d]);
  const columns = [
    { key: 'date', label: 'Day', value: (r) => r.date, render: (r) => <span className="mono cc-nowrap">{r.dayName} {shortDay(r.date)}</span> },
    { key: 'personName', label: 'Person', render: (r) => <span className="cc-person"><span className="cc-av sm">{initialsOf(r.person.name)}</span>{r.person.name}</span> },
    { key: 'code', label: 'Task', value: (r) => Number(String(r.code).replace(/\D/g, '')) || 0, render: (r) => <span className="cc-tt"><span className="mono cc-code">{r.code}</span><b>{r.title}</b></span> },
    { key: 'project', label: 'Project' },
    { key: 'hours', label: 'Hours', align: 'right', value: (r) => r.hours, render: (r) => <b className="mono">{hText(r.hours)}</b> },
    { key: 'note', label: 'Note', render: (r) => (r.note ? r.note : <span className="n-cs">—</span>) },
    { key: 'byName', label: 'Logged by', hide: true, value: (r) => r.by?.name || '', render: (r) => r.by?.name || '—' },
  ];
  const filters = [
    ...(manages ? [{ key: 'personName', label: 'Person', column: 'personName', options: [...new Set(rows.map((r) => r.personName))].sort() }] : []),
    { key: 'project', label: 'Project', column: 'project', options: [...new Set(rows.map((r) => r.project))].filter(Boolean).sort() },
    { key: 'dayName', label: 'Day', column: 'date', options: DOW.filter((x) => rows.some((r) => r.dayName === x)) },
  ];
  if (!rows.length) return <div className="n-card"><Empty icon={I.clock} title="No hours this week" hint="Hours appear here as they are logged on tasks." /></div>;
  return (
    <DataTable viewKey="cc:hours" search={false} rows={rows} rowId={(r) => r.id} columns={columns} filters={filters}
      initialSort={{ key: 'date', dir: 'asc' }} pageSize={rows.length > 25 ? 25 : 0} onRowClick={(r) => nav(`/tasks/${r.taskId}`)} pickColumns minWidth={760} />
  );
}
