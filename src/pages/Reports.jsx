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
import { Band, Bars, Columns, Ring, Segments, Tile } from '../kit/viz.jsx';
import { PersonName } from '../person.jsx';
import { initialsOf } from '../parts.jsx';
import { ReportsSkel } from './skeletons.jsx';
import { hText } from '../hours.jsx';
import { shortDay, todayIso } from '../taskModel.js';

const VIEWS = [
  { value: 'delivery', label: 'Delivery', sub: 'How much got done, and whether it landed by its due date', icon: I.finish },
  { value: 'reviews', label: 'Reviews', sub: 'How long work waits for a decision, and how often it comes back', icon: I.audits },
  { value: 'people', label: 'People', sub: 'Each person’s delivered work: on time, first time, review time, hours', icon: I.alloc },
  { value: 'table', label: 'Table', sub: 'Every completed task behind the figures', icon: I.programs },
];
const MINE_VIEWS = VIEWS.filter((v) => v.value !== 'people');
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
  const view = (mine ? MINE_VIEWS : VIEWS).some((v) => v.value === params.get('view')) ? params.get('view') : 'delivery';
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
        <PageHeader title={<ModuleSwitch label="Show reports as" options={mine ? MINE_VIEWS : VIEWS} value={view} onChange={(v) => set('view', v === 'delivery' ? '' : v)} />}
          why={mine
            ? 'How your own work has gone: what you completed each week, how long it waited for review, how often it came back, and how much landed by its due date.'
            : `Work completed on ${role === 'admin' ? 'every project' : 'the projects you manage'}. On time means completed on or before the due date as agreed — an accepted date request moves it. Tasks with no due date are counted apart.`} />
        {header}
        {d && <p className="cc-note mono" aria-live="polite">{shortDay(d.from)} – {shortDay(d.to)} · {d.completed.total} completed · {d.review.decided} review decision{d.review.decided === 1 ? '' : 's'}</p>}
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the reports" hint={err} /></div>
          : !d ? <ReportsSkel table={view === 'table'} />
            : view === 'table' ? <ReportTable d={d} nav={nav} mine={mine} />
              : view === 'reviews' ? <Reviews d={d} nav={nav} mine={mine} />
                : view === 'people' && !mine ? <PeopleReport d={d} />
                  : <Delivery d={d} mine={mine} onTable={() => set('view', 'table')} />}
      </div>
    </HeaderSlotProvider>
  );
}

const noData = (d, mine) => (!d.completed.total && !d.review.decided && !d.review.pending
  ? <div className="n-card"><Empty icon={I.check} title="Nothing completed in these dates" hint={mine ? 'Tasks you finish show here once they are approved.' : 'Pick a longer range, or another project.'} /></div> : null);

/* Delivery — how much got done, and whether it landed by its due date */
function Delivery({ d, mine, onTable }) {
  const { c } = apexBase();
  const empty = noData(d, mine);
  if (empty) return empty;
  const weeks = d.completed.weeks;
  const ot = d.onTime;
  const est = d.rows.filter((r) => r.estimate);
  const within = est.filter((r) => (r.logged || 0) <= r.estimate).length;
  const loggedAll = d.rows.reduce((s, r) => s + (r.logged || 0), 0);
  const estAll = est.reduce((s, r) => s + r.estimate, 0);
  const lateRows = d.rows.filter((r) => r.daysLate > 0).sort((a, b) => b.daysLate - a.daysLate);
  return (
    <div className="cc-stack">
      <Band cols={4}>
        <Tile label="Completed" info="Tasks approved (or completed) in these dates — one column a week." value={d.completed.total}
          sub={`${d.completed.perWeek} a week over ${weeks.length} week${weeks.length === 1 ? '' : 's'}`}>
          <Columns cols={weeks.map((w, i) => ({ key: w.week, label: i === weeks.length - 1 ? 'Now' : '', n: w.done, tone: i === weeks.length - 1 ? 'ok' : 'd', title: `Week of ${weekLabel(w.monday)}: ${w.done}` }))} height={44} />
        </Tile>
        <Tile label="On time" info="Completed on or before the due date, out of the completed tasks that had one." value={ot.withDue ? ot.rate : '—'} unit={ot.withDue ? '%' : ''}
          sub={ot.withDue ? `${ot.onTime} of ${ot.withDue}${ot.noDue ? ` · ${ot.noDue} undated` : ''}` : 'no due dates in these tasks'}>
          {ot.withDue > 0 && <div className="cc-ringrow"><Ring part={ot.onTime} whole={ot.withDue} size={118} tone="ok"><b className="mono">{ot.onTime}</b><small>on time</small></Ring>
            <ul className="cc-ringkey"><li><i className="t-ok" />On time <b className="mono">{ot.onTime}</b></li><li><i className="t-bad" />Late <b className="mono">{ot.late}</b></li><li><i className="t-mute" />No date <b className="mono">{ot.noDue}</b></li></ul></div>}
        </Tile>
        <Tile label="How late" info="For the tasks that landed after their due date: by how many days, the latest first." value={ot.late ? ot.avgDaysLate : 0} unit={ot.late ? ' days' : ''}
          sub={ot.late ? `on average, over ${ot.late} late task${ot.late === 1 ? '' : 's'}` : 'nothing landed late'}>
          {lateRows.length ? <Bars rows={lateRows.map((r) => ({ key: r.id, label: r.code, n: r.daysLate, tone: 'bad' }))} max={3} unit="d" /> : <p className="cc-tile-quiet">Every dated task landed on time.</p>}
        </Tile>
        <Tile label="Against estimate" info="Completed tasks with an estimate: how many stayed within it, and the hours logged against the hours estimated." value={est.length ? Math.round((within / est.length) * 100) : '—'} unit={est.length ? '%' : ''}
          sub={est.length ? `${within} of ${est.length} within · ${hText(Math.round(loggedAll * 100) / 100)} of ${hText(estAll)}` : 'no estimates on these tasks'}>
          {est.length > 0 && <Segments legend={2} parts={[{ key: 'in', label: 'Within', n: within, tone: 'ok' }, { key: 'over', label: 'Over', n: est.length - within, tone: 'warn' }]} />}
        </Tile>
      </Band>
      <section className="n-card" aria-label="Completed each week">
        <div className="n-chd"><div><div className="n-ct">Completed each week</div><div className="n-cs">{d.completed.total} completed · {ot.noDue ? `${ot.noDue} without a due date` : 'every one dated'}</div></div></div>
        <CountBars height={230} categories={weeks.map((w) => weekLabel(w.monday))}
          colors={[c.ok, c.bad, c.tx2]}
          series={[
            { name: 'On time', data: weeks.map((w) => w.onTime) },
            { name: 'Late', data: weeks.map((w) => w.late) },
            { name: 'No due date', data: weeks.map((w) => w.noDue) },
          ]} />
      </section>
      <section className="n-card" aria-label="On time by project">
        <div className="n-chd"><div><div className="n-ct">On time, by project</div><div className="n-cs">one square per completed task with a due date</div></div>
          <button type="button" className="n-btn ghost sm" onClick={onTable}>The tasks behind these {I.chevR}</button></div>
        {ot.byProject.length ? <OnTimeRows rows={ot.byProject} /> : <Empty icon={I.sched} title="No due dates to meet" hint="Only completed tasks that had a due date count here." />}
      </section>
    </div>
  );
}

/* Reviews — how long work waits for a decision, and how often it comes back */
function Reviews({ d, nav, mine }) {
  const { c } = apexBase();
  const empty = noData(d, mine);
  if (empty) return empty;
  const rv = d.review;
  const rev = d.revisions;
  const slow = d.rows.filter((r) => r.reviewHours != null).sort((a, b) => b.reviewHours - a.reviewHours).slice(0, 8);
  return (
    <div className="cc-stack">
      <Band cols={4}>
        <Tile label="Decided" info="Rounds approved or sent back in these dates." value={rv.decided} sub={`${rv.approved} approved · ${rv.sentBack} sent back`}>
          <Segments legend={2} parts={[{ key: 'ok', label: 'Approved', n: rv.approved, tone: 'ok' }, { key: 'back', label: 'Sent back', n: rv.sentBack, tone: 'warn' }]} />
        </Tile>
        <Tile label="Time in review" info="From a submission to its decision. Half of the rounds were decided faster than this; the bars show the spread." value={rv.decided ? dur(rv.medianHours) : '—'}
          sub={rv.decided ? `median · slowest tenth over ${dur(rv.p90Hours)}` : 'no decisions yet'}>
          <Bars rows={rv.buckets.filter((b) => b.n).map((b) => ({ key: b.key, label: b.label, n: b.n, tone: /d3|d7|more/.test(b.key) ? 'warn' : '' }))} max={3} />
        </Tile>
        <Tile label="First time" info="Completed tasks approved without being sent back." value={rev.tasks ? Math.round((rev.firstTime / rev.tasks) * 100) : '—'} unit={rev.tasks ? '%' : ''}
          sub={rev.tasks ? `${rev.firstTime} of ${rev.tasks} · ${rev.average} rounds back on average` : 'no completed tasks'}>
          {rev.tasks > 0 && <div className="cc-ringrow"><Ring part={rev.firstTime} whole={rev.tasks} size={118} tone="ok"><b className="mono">{rev.firstTime}</b><small>first time</small></Ring>
            <ul className="cc-ringkey">{rev.dist.map((x, i) => <li key={x.key}><i className={i === 0 ? 't-ok' : i === 1 ? 't-warn' : 't-bad'} />{x.label} <b className="mono">{x.n}</b></li>)}</ul></div>}
        </Tile>
        <Tile label="Waiting now" info="Rounds handed in and not decided yet." value={rv.pending} sub={rv.pending ? `oldest ${dur(rv.oldestPendingHours)}` : 'nothing waiting'} onClick={mine ? undefined : () => nav('/inbox')}>
          {!rv.pending && <p className="cc-tile-quiet">Every round is decided.</p>}
        </Tile>
      </Band>
      <div className="n-two cc-two">
        <section className="n-card" aria-label="How long work waits for review">
          <div className="n-chd"><div><div className="n-ct">How long work waits for review</div><div className="n-cs">rounds decided, by how long they waited</div></div></div>
          {rv.decided ? <CountBars height={210} categories={rv.buckets.map((b) => b.label)} colors={[c.ac]} series={[{ name: 'Rounds decided', data: rv.buckets.map((b) => b.n) }]} />
            : <Empty icon={I.clock} title="No decisions in these dates" />}
        </section>
        <section className="n-card" aria-label="Rounds before approval">
          <div className="n-chd"><div><div className="n-ct">Rounds before approval</div><div className="n-cs">how often a completed task came back first</div></div></div>
          {rev.tasks ? <Donut height={230} labels={rev.dist.map((x) => x.label)} series={rev.dist.map((x) => x.n)} colors={[c.ok, c.warn, c.orange, c.bad]} centerLabel="Average" centerValue={rev.average} />
            : <Empty icon={I.check} title="No completed tasks" />}
        </section>
      </div>
      {slow.length > 0 && (
        <section className="n-card" aria-label="The slowest reviews">
          <div className="n-chd"><div><div className="n-ct">The longest waits</div><div className="n-cs">completed tasks whose rounds waited longest for a decision, in all</div></div></div>
          <ul className="cc-tlist">
            {slow.map((r) => (
              <li key={r.id}>
                <button type="button" className="cc-trow" onClick={() => nav(`/tasks/${r.id}`)}>
                  <span className="mono cc-code">{r.code}</span>
                  <span className="cc-trow-t"><b>{r.title}</b><small>{r.project?.name}{r.people?.length ? ` · ${r.people.map((p) => p.name).join(', ')}` : ''}</small></span>
                  <span className="mono n-cs">{r.rounds} round{r.rounds === 1 ? '' : 's'}</span>
                  <span className="mono cc-due">{dur(r.reviewHours)} in review</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* People — each person's delivered work, as a scorecard */
function PeopleReport({ d }) {
  const cards = useMemo(() => {
    const m = new Map();
    d.rows.forEach((r) => (r.people || []).forEach((p) => {
      if (!m.has(p.id)) m.set(p.id, { id: p.id, name: p.name, done: 0, firstTime: 0, review: [], logged: 0, est: 0 });
      const x = m.get(p.id);
      x.done += 1;
      if (!r.revisions) x.firstTime += 1;
      if (r.reviewHours != null) x.review.push(r.reviewHours);
      x.logged += r.logged || 0;
      x.est += r.estimate || 0;
    }));
    const ot = new Map(d.onTime.byPerson.map((p) => [p.id, p]));
    const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    return [...m.values()].map((x) => ({ ...x, ot: ot.get(x.id) || null, medReview: med(x.review) })).sort((a, b) => b.done - a.done);
  }, [d]);
  if (!cards.length) return <div className="n-card"><Empty icon={I.alloc} title="Nobody completed work in these dates" hint="Pick a longer range, or another project." /></div>;
  return (
    <div className="cc-scorecards">
      {cards.map((x) => (
        <article key={x.id} className="n-card cc-score">
          <header><span className="cc-av lg">{initialsOf(x.name)}</span><span className="cc-score-t"><PersonName id={x.id} name={x.name} /><small className="mono">{x.id}</small></span></header>
          <div className="cc-score-rings">
            <span><Ring part={x.ot ? x.ot.onTime : 0} whole={x.ot ? x.ot.n : 0} size={84} tone="ok"><b className="mono">{x.ot ? `${x.ot.rate}%` : '—'}</b></Ring><small>on time</small></span>
            <span><Ring part={x.firstTime} whole={x.done} size={84} tone="d"><b className="mono">{x.done ? `${Math.round((x.firstTime / x.done) * 100)}%` : '—'}</b></Ring><small>first time</small></span>
          </div>
          <dl className="cc-prj-nums cc-score-nums">
            <div><dt>Done</dt><dd className="mono">{x.done}</dd></div>
            <div><dt>Late</dt><dd className={`mono${x.ot?.late ? ' bad' : ''}`}>{x.ot ? x.ot.late : 0}</dd></div>
            <div><dt>Review</dt><dd className="mono">{x.medReview == null ? '—' : (() => { const t = dur(x.medReview); if (!/^\d/.test(t)) return <small>{t}</small>; const [n, ...u] = t.split(' '); return <>{n}<small> {u.join(' ')}</small></>; })()}</dd></div>
            <div><dt>Hours</dt><dd className="mono">{Math.round(x.logged * 100) / 100}{x.est ? <small> / {x.est}</small> : null}</dd></div>
          </dl>
        </article>
      ))}
    </div>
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
