/* Reports (Phase 5) — four questions about delivered work, answered first (QLabs v4 §18–19):
     how much gets done   tasks completed per week, split on time / late / no due date
     how long review takes  submission → decision, as a spread (a median hides the long tail)
     how often work comes back  revision rounds before approval
     whether it lands on time   completed by the agreed due date
   Each gets the drawing its question wants — columns over weeks, a histogram, a donut of
   rounds, a dial — never one bar per number. The table holds the tasks behind every figure.
   Admins see every project, managers their own, a freelancer only their own work. */
import { useEffect, useMemo, useState } from 'react';
import Chart from 'react-apexcharts';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, DateField, Donut, Empty, HeaderActions, HeaderSlotProvider, I, ModuleSwitch, PageHeader, Select, apexBase } from '../kit/ui.jsx';
import { Band, Columns, Ring, Tile } from '../kit/viz.jsx';
import { initialsOf } from '../parts.jsx';
import { ReportsSkel } from './skeletons.jsx';
import { hText } from '../hours.jsx';
import { shortDay, todayIso } from '../taskModel.js';

const VIEWS = [
  { value: 'charts', label: 'Reports', sub: 'Throughput, review time, revisions and on-time delivery', icon: I.dash },
  { value: 'table', label: 'Table', sub: 'Every completed task behind the figures', icon: I.programs },
];
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const mondayOf = (d) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
const RANGES = [
  { value: '4w', label: 'Last 4 weeks', weeks: 4 },
  { value: '12w', label: 'Last 12 weeks', weeks: 12 },
  { value: '26w', label: 'Last 26 weeks', weeks: 26 },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Pick dates' },
];
function rangeDays(range, from, to) {
  const today = todayIso();
  const r = RANGES.find((x) => x.value === range) || RANGES[1];
  if (r.value === 'custom') return { from: from || addDays(today, -83), to: to || today };
  if (r.value === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  return { from: addDays(mondayOf(today), -(r.weeks - 1) * 7), to: today };
}
/* hours as people say them: "5 h", "1.5 days" */
const dur = (h) => (h == null ? '—' : h < 1 ? 'under an hour' : h < 48 ? `${Math.round(h * 10) / 10} h` : `${Math.round((h / 24) * 10) / 10} days`);
const pct = (n) => (n == null ? '—' : `${n}%`);
const weekLabel = (monday) => shortDay(monday).replace(/ \d{4}$/, '');

/* Columns of COUNTS: whole numbers on the axis (the kit's bar chart lets Apex pick 0.5 steps,
   and half a task is not a thing). Stacked when there is more than one series. */
function CountBars({ categories, series, colors, height = 220 }) {
  const { c, base } = apexBase();
  useEffect(() => { const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 90); return () => clearTimeout(t); }, []);
  const top = Math.max(1, ...categories.map((_, i) => series.reduce((a, s) => a + (s.data[i] || 0), 0)));
  const options = {
    ...base, chart: { ...base.chart, type: 'bar', height, stacked: series.length > 1 },
    colors: colors || [c.ac],
    plotOptions: { bar: { columnWidth: '55%', borderRadius: 5, borderRadiusApplication: 'end' } },
    legend: { ...base.legend, show: series.length > 1 },
    xaxis: { ...base.xaxis, categories },
    yaxis: { ...base.yaxis, min: 0, max: top < 5 ? top + 1 : undefined, tickAmount: top < 5 ? top + 1 : undefined, forceNiceScale: top >= 5, labels: { ...base.yaxis.labels, formatter: (v) => (Number.isInteger(v) ? String(v) : '') } },
    tooltip: { ...base.tooltip, y: { formatter: (v) => String(v) } },
  };
  return <Chart options={options} series={series} type="bar" height={height} />;
}

/* One square per completed task with a due date — on time or late — so a project with two
   tasks never reads like one with forty. The rate is the number on the right. */
function OnTimeRows({ rows }) {
  return (
    <ul className="cc-otr">
      {rows.map((g) => (
        <li key={g.id}>
          <span className="cc-otr-n"><b>{g.name}</b><small>{g.onTime} of {g.n} on time{g.late ? ` · ${g.late} late, ${Math.round((g.daysLate / g.late) * 10) / 10} days on average` : ''}</small></span>
          <span className="cc-otr-sq" aria-hidden="true">
            {Array.from({ length: Math.min(g.onTime, 40) }, (_, i) => <i key={`o${i}`} className="ok" />)}
            {Array.from({ length: Math.min(g.late, 40) }, (_, i) => <i key={`l${i}`} className="late" />)}
            {g.n > 80 && <em>…</em>}
          </span>
          <b className={`mono cc-otr-r${g.rate < 70 ? ' low' : ''}`}>{g.rate}%</b>
        </li>
      ))}
    </ul>
  );
}

export default function Reports({ me }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const role = me.consoleRole;
  const mine = role === 'freelancer';
  const view = params.get('view') === 'table' ? 'table' : 'charts';
  const range = params.get('range') || '12w';
  const f = { project: params.get('project') || '', person: params.get('person') || '' };
  const days = rangeDays(range, params.get('from') || '', params.get('to') || '');
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const setRange = (v) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (v && v !== '12w') n.set('range', v); else n.delete('range');
    if (v === 'custom') { n.set('from', days.from); n.set('to', days.to); } else { n.delete('from'); n.delete('to'); }
    return n;
  }, { replace: true });
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [projects, setProjects] = useState([]);
  const [people, setPeople] = useState([]);
  const [by, setBy] = useState('project');
  useEffect(() => {
    let live = true;
    const q = new URLSearchParams({ from: days.from, to: days.to });
    if (f.project) q.set('project', f.project);
    if (f.person && !mine) q.set('person', f.person);
    setD(null); setErr('');
    api(`/console/reports?${q}`).then((x) => live && setD(x)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [days.from, days.to, f.project, f.person, mine]);
  useEffect(() => { api('/console/projects').then((x) => setProjects(x.projects || x.items || [])).catch(() => {}); }, []);
  useEffect(() => { if (!mine) api('/console/people').then((x) => setPeople((x.people || []).filter((p) => p.access !== 'none'))).catch(() => {}); }, [mine]);

  const projOpts = [{ value: '', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name || p.title, sub: p.code || p.deliveryId || '' }))];
  const header = (
    <HeaderActions>
      <div className="cc-hfilters">
        <Select value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.value, label: r.label }))} minWidth={150} searchable={false} />
        {range === 'custom' && (
          <span className="cc-range">
            <DateField value={days.from} onChange={(v) => set('from', v)} max={days.to} minWidth={140} />
            <span className="n-cs">to</span>
            <DateField value={days.to} onChange={(v) => set('to', v)} min={days.from} max={todayIso()} minWidth={140} />
          </span>
        )}
        <Select value={f.project} onChange={(v) => set('project', v)} options={projOpts} placeholder="All projects" minWidth={170} />
        {!mine && <Select value={f.person} onChange={(v) => set('person', v)} options={[{ value: '', label: 'Everyone' }, ...people.map((p) => ({ value: p.extId, label: p.name, sub: p.extId }))]} placeholder="Everyone" minWidth={160} />}
      </div>
    </HeaderActions>
  );
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={<ModuleSwitch label="Show reports as" options={VIEWS} value={view} onChange={(v) => set('view', v === 'charts' ? '' : v)} />}
          why={mine
            ? 'How your own work has gone: what you completed each week, how long it waited for review, how often it came back, and how much landed by its due date.'
            : `Work completed on ${role === 'admin' ? 'every project' : 'the projects you manage'}. On time means completed on or before the due date as agreed — an accepted date request moves it. Tasks with no due date are counted apart.`} />
        {header}
        {d && <p className="cc-note mono" aria-live="polite">{shortDay(d.from)} – {shortDay(d.to)} · {d.completed.total} completed · {d.review.decided} review decision{d.review.decided === 1 ? '' : 's'}</p>}
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the reports" hint={err} /></div>
          : !d ? <ReportsSkel table={view === 'table'} />
            : view === 'table' ? <ReportTable d={d} nav={nav} mine={mine} />
              : <Charts d={d} by={by} setBy={setBy} mine={mine} onTable={() => set('view', 'table')} />}
      </div>
    </HeaderSlotProvider>
  );
}

function Charts({ d, by, setBy, mine, onTable }) {
  const { c } = apexBase();
  const weeks = d.completed.weeks;
  const nothing = !d.completed.total && !d.review.decided && !d.review.pending;
  if (nothing) {
    return <div className="n-card"><Empty icon={I.check} title="Nothing completed in these dates" hint={mine ? 'Tasks you finish show here once they are approved.' : 'Pick a wider range, or another project.'} /></div>;
  }
  const ot = d.onTime;
  const rv = d.review;
  const groups = by === 'person' ? ot.byPerson : ot.byProject;
  return (
    <>
      <Band cols={4}>
        <Tile label="Completed" info="Tasks approved (or completed) in these dates." value={d.completed.total}
          sub={`${d.completed.perWeek} a week over ${weeks.length} week${weeks.length === 1 ? '' : 's'}`}>
          <Columns cols={weeks.map((w) => ({ key: w.week, label: '', n: w.done, title: `Week of ${weekLabel(w.monday)}: ${w.done}` }))} height={40} />
        </Tile>
        <Tile label="Time in review" info="From a submission to its decision, for the rounds decided in these dates. Half of them took less than this." value={dur(rv.medianHours)}
          sub={rv.decided ? `slowest tenth over ${dur(rv.p90Hours)}${rv.pending ? ` · ${rv.pending} waiting now` : ''}` : rv.pending ? `${rv.pending} waiting now` : 'nothing decided yet'}
          tone={rv.oldestPendingHours > 72 ? 'warn' : ''} />
        <Tile label="Revision rounds" info="How often a completed task was sent back before it was approved, on average." value={d.revisions.average ?? '—'} unit={d.revisions.average != null ? ' per task' : ''}
          sub={d.revisions.tasks ? `${d.revisions.firstTime} of ${d.revisions.tasks} approved first time` : 'no completed tasks'} />
        <Tile label="On time" info="Completed on or before the due date, out of the completed tasks that had one." value={pct(ot.rate)}
          tone={ot.rate != null && ot.rate < 70 ? 'warn' : ''}
          sub={ot.withDue ? `${ot.onTime} of ${ot.withDue}${ot.late ? ` · late by ${ot.avgDaysLate} day${ot.avgDaysLate === 1 ? '' : 's'} on average` : ''}` : 'no due dates to meet'}>
          {ot.withDue > 0 && <Ring part={ot.onTime} whole={ot.withDue} size={58} tone={ot.rate >= 70 ? 'ok' : 'warn'}><b className="mono">{ot.onTime}</b></Ring>}
        </Tile>
      </Band>

      <section className="n-card" aria-label="Completed each week">
        <div className="cc-sec">Completed each week{ot.noDue ? <span className="n-cs cc-sec-a">{ot.noDue} without a due date</span> : null}</div>
        <CountBars height={230} categories={weeks.map((w) => weekLabel(w.monday))}
          colors={[c.ok, c.bad, c.tx2]}
          series={[
            { name: 'On time', data: weeks.map((w) => w.onTime) },
            { name: 'Late', data: weeks.map((w) => w.late) },
            { name: 'No due date', data: weeks.map((w) => w.noDue) },
          ]} />
      </section>

      <div className="cc-pair">
        <section className="n-card" aria-label="How long work waits for review">
          <div className="cc-sec">How long work waits for review{rv.pending ? <span className="n-cs cc-sec-a">{rv.pending} waiting · oldest {dur(rv.oldestPendingHours)}</span> : null}</div>
          {rv.decided ? (
            <>
              <CountBars height={210} categories={rv.buckets.map((b) => b.label)} colors={[c.ac]} series={[{ name: 'Rounds decided', data: rv.buckets.map((b) => b.n) }]} />
              <p className="cc-note">{rv.approved} approved · {rv.sentBack} sent back · half decided within {dur(rv.medianHours)}</p>
            </>
          ) : <Empty icon={I.clock} title="No decisions in these dates" hint={rv.pending ? `${rv.pending} round${rv.pending === 1 ? ' is' : 's are'} waiting for a decision.` : ''} />}
        </section>
        <section className="n-card" aria-label="Rounds before approval">
          <div className="cc-sec">Rounds before approval</div>
          {d.revisions.tasks ? (
            <Donut height={230} labels={d.revisions.dist.map((x) => x.label)} series={d.revisions.dist.map((x) => x.n)}
              colors={[c.ok, c.warn, c.orange, c.bad]} centerLabel="Average" centerValue={d.revisions.average} />
          ) : <Empty icon={I.check} title="No completed tasks" />}
        </section>
      </div>

      <section className="n-card" aria-label="On time">
        <div className="cc-sec">
          On time, {by === 'person' ? 'by person' : 'by project'}
          {!mine && (
            <span className="n-seg cc-sec-a" role="group" aria-label="Group on-time delivery by">
              <button type="button" className={by === 'project' ? 'on' : ''} onClick={() => setBy('project')}>By project</button>
              <button type="button" className={by === 'person' ? 'on' : ''} onClick={() => setBy('person')}>By person</button>
            </span>
          )}
        </div>
        {groups.length ? (
          <OnTimeRows rows={groups} />
        ) : <Empty icon={I.sched} title="No due dates to meet" hint="Only completed tasks that had a due date count here." />}
        <button type="button" className="n-xs" style={{ marginTop: 10 }} onClick={onTable}>The tasks behind these figures {I.chevR}</button>
      </section>
    </>
  );
}

function ReportTable({ d, nav, mine }) {
  const rows = useMemo(() => d.rows.map((r) => ({
    ...r, projectName: r.project.name, peopleNames: r.people.map((p) => p.name).join(', '),
    result: r.onTime === true ? 'On time' : r.onTime === false ? 'Late' : 'No due date',
  })), [d]);
  const columns = [
    { key: 'code', label: 'Task', value: (r) => Number(String(r.code).replace(/\D/g, '')) || 0, render: (r) => <span className="cc-tt"><span className="mono cc-code">{r.code}</span><b>{r.title}</b></span> },
    { key: 'projectName', label: 'Project' },
    ...(mine ? [] : [{ key: 'peopleNames', label: 'People', render: (r) => <span className="cc-person">{r.people.slice(0, 2).map((p) => <span key={p.id} className="cc-av sm" title={p.name}>{initialsOf(p.name)}</span>)}{r.peopleNames}</span> }]),
    { key: 'dueDate', label: 'Due', value: (r) => r.dueDate || '9999', render: (r) => (r.dueDate ? <span className="mono cc-nowrap">{shortDay(r.dueDate)}</span> : <span className="n-cs">—</span>) },
    { key: 'completedDay', label: 'Completed', render: (r) => <span className="mono cc-nowrap">{shortDay(r.completedDay)}</span> },
    { key: 'result', label: 'On time', value: (r) => (r.onTime === false ? 1000 + r.daysLate : r.onTime ? 0 : 500),
      render: (r) => (r.onTime === true ? <Badge tone="b-g">On time</Badge> : r.onTime === false ? <Badge tone="b-r">{r.daysLate} day{r.daysLate === 1 ? '' : 's'} late</Badge> : <Badge tone="b-m">No due date</Badge>) },
    { key: 'revisions', label: 'Revisions', align: 'right', value: (r) => r.revisions, render: (r) => <span className="mono">{r.revisions}</span> },
    { key: 'reviewHours', label: 'In review', align: 'right', value: (r) => r.reviewHours, render: (r) => <span className="mono">{dur(r.reviewHours)}</span> },
    { key: 'logged', label: 'Hours', align: 'right', value: (r) => r.logged, render: (r) => <span className="mono cc-nowrap">{hText(r.logged)}{r.estimate ? <span className="n-cs"> / {hText(r.estimate)}</span> : ''}</span> },
  ];
  const filters = [
    { key: 'result', label: 'On time', column: 'result', options: ['On time', 'Late', 'No due date'].filter((x) => rows.some((r) => r.result === x)) },
    { key: 'projectName', label: 'Project', column: 'projectName', options: [...new Set(rows.map((r) => r.projectName))].sort() },
  ];
  if (!rows.length) return <div className="n-card"><Empty icon={I.check} title="Nothing completed in these dates" hint="Pick a wider range, or another project." /></div>;
  return (
    <DataTable viewKey="cc:reports" viewWhat="The reports table" search rows={rows} rowId={(r) => r.id} columns={columns} filters={filters}
      initialSort={{ key: 'completedDay', dir: 'desc' }} pageSize={rows.length > 25 ? 25 : 0} onRowClick={(r) => nav(`/tasks/${r.id}`)} pickColumns minWidth={860} />
  );
}
