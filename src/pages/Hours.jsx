/* Hours (Phase 4) — the week, answered first: who logged how much on which day, and each task's
   hours against its estimate. The view switch is the heading (Week · Table); the week picker and
   filters sit on its right. A freelancer sees their own week; a manager their projects; an admin
   everything. Every number is a sum of logged rows — nothing invented. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { DataTable, Empty, HeaderActions, HeaderSlotProvider, I, ModuleSwitch, PageHeader, Select } from '../kit/ui.jsx';
import { initialsOf } from '../parts.jsx';
import { Band, Bars, Columns, Tile } from '../kit/viz.jsx';
import { LogTimeDialog } from '../hours.jsx';
import { Modal } from '../kit/ui.jsx';
import { HoursSkel } from './skeletons.jsx';
import { hText } from '../hours.jsx';
import { shortDay } from '../taskModel.js';

const VIEWS = [
  { value: 'week', label: 'Week', sub: 'The week by day, and every task against its estimate', icon: I.sched },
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
          <span className="mono cc-wk-l">{d ? span(d.days) : '…'}</span>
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
          why={role === 'freelancer' ? 'Your week as a board: a column a day, each entry a block. Drag one of your tasks onto a day, or press Log on the day, to log time; a block opens to change it. Below, each task against its estimate.'
            : 'Hours logged on the projects you manage, by person and day, and each task against its estimate. Corrections are made from the task’s page.'} />
        {header}
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the hours" hint={err} /></div>
          : !d ? <HoursSkel />
            : (
              <div className="cc-stack">
                <HoursBand d={d} manages={manages} me={me} current={!week} />
                {view === 'table' ? <HoursTable d={d} nav={nav} manages={manages} />
                  : manages ? <WeekView d={d} nav={nav} /> : <><MyWeek d={d} me={me} nav={nav} /><WeekView d={d} nav={nav} estimatesOnly /></>}
              </div>
            )}
      </div>
    </HeaderSlotProvider>
  );
}

function WeekView({ d, nav, estimatesOnly = false }) {
  const dayTotals = d.days.map((_, i) => d.people.reduce((a, p) => a + p.days[i], 0));
  if (!d.people.length) {
    return <div className="n-card"><Empty icon={I.clock} title="No hours this week" hint="Hours appear here as they are logged on tasks." /></div>;
  }
  const max = Math.max(...d.tasks.map((t) => Math.max(t.estimate, t.actual)), 1);
  return (
    <>
      {!estimatesOnly && <section className="n-card" aria-label="By person and day">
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
      </section>}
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
    { key: 'code', label: 'Task', value: (r) => Number(String(r.code).replace(/\D/g, '')) || 0, render: (r) => (r.code ? <span className="cc-tt"><span className="mono cc-code">{r.code}</span><b>{r.title}</b></span> : <span className="n-cs">Task deleted</span>) },
    { key: 'project', label: 'Project', render: (r) => r.project || <span className="n-cs">—</span> },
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
      initialSort={{ key: 'date', dir: 'asc' }} pageSize={rows.length > 25 ? 25 : 0} onRowClick={(r) => { if (r.code) nav(`/tasks/${r.taskId}`); }} pickColumns minWidth={760} />
  );
}

/* the week, answered first (QLabs v4 §18): hours by day, the busiest, who logged nothing, tasks over their estimate */
function HoursBand({ d, manages, me, current }) {
  const [quiet, setQuiet] = useState(null);       // people on open work who logged nothing this week
  useEffect(() => {
    if (!manages || !current) { setQuiet(null); return; }
    api('/console/dashboard').then((x) => setQuiet((x.people || []).filter((p) => p.live > 0 && !p.hoursWeek))).catch(() => setQuiet([]));
  }, [manages, current, d]);
  const dayTotals = d.days.map((_, i) => d.people.reduce((a, p) => a + p.days[i], 0));
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const top = Math.max(...dayTotals, 0);
  const topDay = dayTotals.indexOf(top);
  const over = d.tasks.filter((t) => t.estimate > 0 && t.actual > t.estimate).sort((a, b) => (b.actual - b.estimate) - (a.actual - a.estimate));
  const mineToday = d.days.indexOf(today) >= 0 ? dayTotals[d.days.indexOf(today)] : 0;
  const todayBy = Object.values((d.rows || []).filter((r) => r.date === today).reduce((m, r) => {
    const k = r.code || 'deleted'; m[k] = m[k] || { key: k, label: r.code || 'Deleted task', n: 0 }; m[k].n = Math.round((m[k].n + r.hours) * 100) / 100; return m;
  }, {}));
  return (
    <Band cols={4}>
      <Tile label="Hours" info="Hours logged in this week, Monday to Sunday — one column a day." value={num(d.total) || 0} unit=" h" sub={`${manages ? `${d.people.length} ${d.people.length === 1 ? 'person' : 'people'} · ` : 'on '}${d.tasks.length} task${d.tasks.length === 1 ? '' : 's'}`}>
        <Columns height={44} cols={d.days.map((day, i) => ({ key: day, label: DOW[i].slice(0, 1), n: dayTotals[i], tone: day === today ? 'ok' : 'd', title: `${DOW[i]} ${shortDay(day)}: ${num(dayTotals[i]) || 0} h` }))} />
      </Tile>
      {manages ? (
        <Tile label="By person" info="Who logged the most this week." value={d.people.length} sub={top ? `busiest day ${DOW[topDay]} · ${num(top)} h` : 'nothing logged'}>
          <Bars rows={d.people.map((p) => ({ key: p.id, label: p.name, n: Math.round(p.total * 100) / 100 }))} max={3} unit=" h" />
        </Tile>
      ) : (
        <Tile label="Today" info="Hours you logged today." value={num(mineToday) || 0} unit=" h" sub={top ? `your busiest day ${DOW[topDay]} · ${num(top)} h` : 'nothing logged this week'}>
          {todayBy.length ? <Bars rows={todayBy} max={3} unit=" h" /> : <p className="cc-tile-quiet">Nothing logged today.</p>}
        </Tile>
      )}
      {manages ? (
        <Tile label="Logged nothing" info="People with open work on your projects who have logged no hours this week. Shown for the current week only." value={quiet == null ? (current ? '…' : '—') : quiet.length}
          sub={!current ? 'for the current week only' : quiet == null ? 'reading…' : quiet.length ? 'with open work' : 'everyone on open work has logged'}>
          {quiet && quiet.length > 0 && <Bars rows={quiet.map((p) => ({ key: p.id, label: p.name, n: p.live, tone: 'warn' }))} max={3} unit=" open" />}
        </Tile>
      ) : (
        <Tile label="Tasks this week" info="Tasks you logged time on this week." value={d.tasks.filter((t) => t.week).length} sub="with hours this week">
          <Bars rows={d.tasks.filter((t) => t.week).map((t) => ({ key: t.id, label: t.code, n: Math.round(t.week * 100) / 100 }))} max={3} unit=" h" />
        </Tile>
      )}
      <Tile label="Over estimate" info="Tasks whose hours logged so far (all time) are past their estimate." value={over.length} sub={over.length ? `+${num(over.reduce((s, t) => s + t.actual - t.estimate, 0))} h over in all` : 'every task within its estimate'}>
        {over.length ? <Bars rows={over.map((t) => ({ key: t.id, label: t.code, n: Math.round((t.actual - t.estimate) * 100) / 100, tone: 'warn' }))} max={3} unit=" h" /> : <p className="cc-tile-quiet">Nothing over.</p>}
      </Tile>
    </Band>
  );
}

/* A freelancer's week as a board: a column a day, each entry a block whose height follows its hours.
   Drag one of your tasks onto a day, or press Log, to log time there; a block opens to change it. */
function MyWeek({ d, me, nav }) {
  const [tasks, setTasks] = useState([]);
  const [log, setLog] = useState(null);         // { task, day } | { task, entry }
  const [pick, setPick] = useState('');         // the day a task is being picked for
  const [over, setOver] = useState('');
  useEffect(() => { api(`/console/tasks?limit=200&status=${encodeURIComponent('open,in_progress,revision,submitted')}`).then((x) => setTasks(x.tasks || [])).catch(() => setTasks([])); }, []);
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const mine = d.rows.filter((r) => r.person?.id === me.employeeId);
  const taskOf = (id, r) => tasks.find((t) => t.id === id) || { id, code: r?.code || '', title: r?.title || '', assignees: [] };
  const done = () => { setLog(null); window.dispatchEvent(new Event('cc:changed')); };
  return (
    <section className="n-card" aria-label="Your week">
      <div className="n-chd"><div><div className="n-ct">Your week</div><div className="n-cs">drag a task onto a day, or press Log on the day</div></div></div>
      {tasks.length > 0 && (
        <div className="cc-tray" aria-label="Your open tasks">
          {tasks.map((t) => (
            <span key={t.id} className="cc-tray-t" draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'copy'; }} title={`${t.code} · ${t.title} — drag onto a day`}>
              {I.grip}<span className="mono">{t.code}</span> {t.title}
            </span>
          ))}
        </div>
      )}
      <div className="cc-mw">
        {d.days.map((day, i) => {
          const list = mine.filter((r) => r.date === day);
          const total = list.reduce((s, r) => s + r.hours, 0);
          const future = day > today;
          return (
            <div key={day} className={`cc-mw-d${day === today ? ' now' : ''}${future ? ' later' : ''}${over === day ? ' drop' : ''}`}
              onDragOver={(e) => { if (!future) { e.preventDefault(); setOver(day); } }} onDragLeave={() => setOver('')}
              onDrop={(e) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('text/plain'); const t = tasks.find((x) => x.id === id); if (t && !future) setLog({ task: t, day }); }}>
              <header><b>{DOW[i]}</b><span className="mono">{shortDay(day).slice(0, 6)}</span><span className="mono cc-mw-n">{total ? `${num(total)} h` : ''}</span></header>
              <div className="cc-mw-b">
                {list.map((r) => (
                  <button key={r.id} type="button" className="cc-mw-e" style={{ minHeight: Math.max(38, r.hours * 16) }} disabled={!r.code} onClick={() => setLog({ task: taskOf(r.taskId, r), entry: r })} title={r.code ? `${r.code} · ${r.title} · ${hText(r.hours)}${r.note ? ` — ${r.note}` : ''}` : `${hText(r.hours)} on a task that was deleted`}>
                    <span className="mono">{r.code || 'Deleted'} · {hText(r.hours)}</span>
                    <small>{r.note || r.title || 'Task deleted'}</small>
                  </button>
                ))}
              </div>
              {!future && <button type="button" className="cc-mw-add" onClick={() => setPick(day)}>{I.plus}Log</button>}
            </div>
          );
        })}
      </div>
      {pick && (
        <Modal eyebrow={`Log time · ${shortDay(pick)}`} title="Which task?" size="sm" onClose={() => setPick('')} cancelLabel="Close">
          {!tasks.length ? <Empty icon={I.desk} title="No open tasks" hint="You can log time on tasks assigned to you." /> : (
            <div className="cc-linkable">{tasks.map((t) => (
              <button key={t.id} type="button" className="cc-li" onClick={() => { const day = pick; setPick(''); setLog({ task: t, day }); }}>
                <span className="cc-li-t"><b>{t.title}</b><small className="mono">{t.code}{t.project?.name ? ` · ${t.project.name}` : ''}</small></span>
                <span className="cc-li-a">Log</span>
              </button>
            ))}</div>
          )}
        </Modal>
      )}
      {log && <LogTimeDialog task={log.task} me={me} entry={log.entry} day={log.day} onClose={() => setLog(null)} onDone={done} />}
    </section>
  );
}
