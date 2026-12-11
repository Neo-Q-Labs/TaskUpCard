/* Home — answer first (QLabs v4 §18). A band of live figures over the work the caller sees,
   then the tasks that want attention. A manager's band spans the projects they manage; a
   freelancer has their own home (pages/MyHome.jsx). Every tile opens
   the tasks it counts. Nothing is invented: a figure is a count the server returned. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, HeaderActions, HeaderSlotProvider, I, PageHeader, Select, Skel, StatCard, Why } from '../kit/ui.jsx';
import { Bars, Ring } from '../kit/viz.jsx';
import { DayLanes } from '../viz2.jsx';
import { NeedsList, useNeeds } from '../needs.jsx';
import TaskForm from '../taskForm.jsx';
import { PersonName } from '../person.jsx';
import { RI, initialsOf } from '../parts.jsx';
import { shortDay } from '../taskModel.js';
import { HomeSkel } from './skeletons.jsx';
import MyHome from './MyHome.jsx';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* the weekday of a YYYY-MM-DD, read as a calendar date (no time zone drift) */
const dow = (iso) => (iso ? DOW[new Date(`${iso}T00:00:00Z`).getUTCDay()] : '');

/* A freelancer lands on their own home (Phase 5, pages/MyHome.jsx); staff on the overview. */
export default function Home({ me }) {
  return me?.consoleRole === 'freelancer' ? <MyHome me={me} /> : <StaffHome me={me} />;
}

const PERIODS = [{ value: '7d', label: 'Last 7 days' }, { value: 'month', label: 'This month' }, { value: 'all', label: 'All time' }];
const STAGE = [
  { key: 'open', label: 'Open', tone: 'mute', q: '?view=board' },
  { key: 'in_progress', label: 'In progress', tone: 'd', q: '?view=board' },
  { key: 'submitted', label: 'In review', tone: 'warn', q: '?view=board' },
  { key: 'revision', label: 'Sent back', tone: 'bad', q: '?view=board' },
];
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const ago = (d) => { if (!d) return '—'; const h = (Date.now() - new Date(d).getTime()) / 3600000; return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)}d ago`; };

/* Today for the people who manage the work — after the Hiring dashboard (Karan, 11 Dec 2026):
   what moved, four cards, what needs you beside who carries what, the work by stage, the work done
   per project (by client), how the work is going over the period, and the week by person. */
function StaffHome({ me }) {
  const nav = useNavigate();
  const role = me?.consoleRole;
  const [sp, setSp] = useSearchParams();
  const period = PERIODS.some((x) => x.value === sp.get('period')) ? sp.get('period') : '7d';
  const project = /^[a-f0-9]{24}$/.test(sp.get('project') || '') ? sp.get('project') : '';
  const [projects, setProjects] = useState([]);
  useEffect(() => { api('/console/projects').then((x) => setProjects(x.projects || [])).catch(() => {}); }, []);
  const pq = project ? `&project=${project}` : '';
  const [moved, setMoved] = useState('today');
  const [s, setS] = useState(null);
  const [dash, setDash] = useState(null);
  const [rep, setRep] = useState(null);
  const [live, setLive] = useState(null);
  const [err, setErr] = useState('');
  const [newTask, setNewTask] = useState(false);
  const needs = useNeeds(project);
  const load = useCallback(() => Promise.all([
    api(`/console/tasks/summary${project ? `?project=${project}` : ''}`),
    api(`/console/dashboard?period=${period}&moved=${moved}${pq}`),
    api(`/console/tasks?limit=500&status=${encodeURIComponent('open,in_progress,revision,submitted')}${pq}`),
  ]).then(([sum, db, l]) => { setS(sum); setDash(db); setLive(l.tasks); setErr(''); }).catch((e) => setErr(e.message)), [period, moved, project, pq]);
  useEffect(() => { load(); window.addEventListener('cc:changed', load); return () => window.removeEventListener('cc:changed', load); }, [load]);
  useEffect(() => { setRep(null); api(`/console/reports${project ? `?project=${project}` : ''}`).then(setRep).catch(() => setRep({})); }, [project]);
  const setProject = (v) => { const n = new URLSearchParams(sp); if (v) n.set('project', v); else n.delete('project'); setSp(n, { replace: true }); };
  const setPeriod = (v) => { const n = new URLSearchParams(sp); if (v === '7d') n.delete('period'); else n.set('period', v); setSp(n, { replace: true }); };
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  const go = (q = '') => nav(`/tasks${q}`);
  const items = needs.d?.items || [];
  const waiting = (needs.d?.counts.review || 0) + (needs.d?.counts.date || 0);
  const st = dash?.stages;
  const liveN = st ? st.open + st.in_progress + st.submitted + st.revision : 0;
  const mv = dash?.moved;
  const chips = mv ? [['Created', mv.created], ['Started', mv.started], ['Handed in', mv.submitted], ['Approved', mv.approved], ['Sent back', mv.sentBack], ['Hours logged', mv.hours]] : [];
  const clients = useMemo(() => {
    const m = new Map();
    (dash?.projects || []).forEach((p) => { const k = p.client || 'No client'; if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
    return [...m.entries()];
  }, [dash]);
  const topLoad = Math.max(1, ...(dash?.people || []).map((p) => p.live));
  const days = s?.draw?.dueByDay?.map((x) => x.date) || [];
  const lanes = useMemo(() => {
    if (!live || !days.length) return [];
    const m = new Map();
    live.filter((t) => t.dueDate && t.dueDate >= days[0] && t.dueDate <= days[days.length - 1]).forEach((t) => {
      (t.assignees?.length ? t.assignees : [{ id: '', name: 'Nobody yet' }]).forEach((a) => { if (!m.has(a.id)) m.set(a.id, { id: a.id || 'none', name: a.name, tasks: [] }); m.get(a.id).tasks.push(t); });
    });
    return [...m.values()].sort((a, b) => b.tasks.length - a.tasks.length);
  }, [live, days.join()]);
  const weeks = rep?.completed?.weeks || [];
  const topWeek = Math.max(1, ...weeks.map((w) => w.done));
  const periodWord = PERIODS.find((x) => x.value === period).label.toLowerCase();

  return (
    <HeaderSlotProvider>
      <div className="n-page cc-today">
        <PageHeader title="Command Console · Today"
          why={`What needs you now, and how the work is going — across the projects you manage${role === 'admin' ? ' (every project, as an admin)' : ''}. Every card and row opens what it counts.`} />
        <HeaderActions>
          <div className="cc-hfilters">
            <Select value={project} onChange={setProject} minWidth={190} placeholder="All projects"
              options={[{ value: '', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name, sub: p.client || '' }))]} />
            <div className="n-seg" role="group" aria-label="Period">{PERIODS.map((x) => <button key={x.value} type="button" className={period === x.value ? 'on' : ''} onClick={() => setPeriod(x.value)}>{x.label}</button>)}</div>
            <button type="button" className="n-btn" onClick={() => setNewTask(true)}>{I.plus}New task</button>
          </div>
        </HeaderActions>
        <p className="cc-greet">{greet()}, {first} — what needs you now, and how the work is going{project ? <> on <b>{(projects.find((p) => p.id === project) || {}).name || 'this project'}</b></> : ''}.</p>
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read your work" hint={err} /></div>
          : !dash || !s ? <HomeSkel tiles={4} lanes />
            : (
              <>
                {/* what moved — Hiring's "Today in hiring" */}
                <section className="n-card cc-pulse" aria-label="What moved">
                  <span className="n-ct">{moved === 'today' ? 'Today in the console' : 'The last 7 days'}</span>
                  <span className="cc-pulse-line">{chips.map(([l, v]) => <span key={l} className={`cc-pulse-c${v ? ' has' : ''}`}><b className="mono">{v}</b> {l}</span>)}</span>
                  <span className="cc-pulse-r">
                    <span className="n-seg" role="group" aria-label="When">{[['today', 'Today'], ['7d', '7 days']].map(([k, l]) => <button key={k} type="button" className={moved === k ? 'on' : ''} onClick={() => setMoved(k)}>{l}</button>)}</span>
                    <button type="button" className="n-btn ghost sm" onClick={() => nav('/inbox?view=updates')}>Updates {I.chevR}</button>
                  </span>
                </section>

                {/* four cards — the number stays white (QLabs v4 §9.3); attention is the card's whole border and a dot */}
                <div className="n-stats n-4up">
                  <StatCard label="Open work" icon={I.desk} value={liveN} sub={`${s.dueWeek} due this week · ${st.done30} done in 30 days`} onClick={() => go('?view=board')} />
                  <StatCard label="Waiting on you" icon={I.audits} value={waiting} risk={waiting ? 'warn' : undefined}
                    sub={waiting ? `${needs.d.counts.review || 0} to review · ${needs.d.counts.date || 0} date request${needs.d.counts.date === 1 ? '' : 's'}` : 'nothing waiting'} onClick={() => nav('/inbox')} />
                  <StatCard label="Late" icon={I.alert} value={st.late} risk={st.late ? 'bad' : undefined}
                    sub={st.late ? `across ${(dash.projects || []).filter((p) => p.late).length} project${(dash.projects || []).filter((p) => p.late).length === 1 ? '' : 's'}` : 'every open task is within its date'} onClick={() => go('?view=table')} />
                  <StatCard label="Hours this week" icon={I.clock} value={Number(s.hoursWeek || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 })} unit=" h"
                    sub={s.hoursWeek ? `by ${s.hoursPeople} ${s.hoursPeople === 1 ? 'person' : 'people'}` : 'nothing logged yet'} onClick={() => nav('/hours')} />
                </div>

                {/* what needs you, beside who carries what — Hiring's action center + interviewer load */}
                <div className="n-two cc-two">
                  <section className="n-card" aria-label="Needs you">
                    <div className="n-chd"><div><div className="n-ct">Needs you<Why>Work to review, date requests, late and unassigned tasks on your projects — oldest first, each with the action that clears it.</Why></div>
                      <div className="n-cs">{items.length ? `${needs.d.counts.total} waiting on you` : 'Nothing waiting'}</div></div>
                      {items.length > 0 && <button type="button" className="n-btn ghost sm" onClick={() => nav('/inbox')}>All in the Inbox {I.chevR}</button>}</div>
                    {needs.err ? <Empty icon={I.alert} title="Could not read what needs you" hint={needs.err} />
                      : !needs.d ? <div className="cc-skel-list">{[0, 1, 2].map((i) => <div key={i} className="cc-skel-row"><Skel w={58} h={12} /><Skel w="46%" h={12} /></div>)}</div>
                        : <NeedsList items={items} limit={5} empty={<Empty icon={I.check} title="Nothing needs you" hint="Reviews, date requests, late work and unassigned tasks show here as they come in." />} />}
                    {items.length > 5 && <button type="button" className="cc-more" onClick={() => nav('/inbox')}>View all {items.length} in the Inbox {I.chevR}</button>}
                  </section>
                  <section className="n-card" aria-label="Load">
                    <div className="n-chd"><div><div className="n-ct">Who carries what<Why>Each person's open work by stage, with what is late and the hours they logged this week.</Why></div>
                      <div className="n-cs">{dash.people.length ? `${dash.people.length} ${dash.people.length === 1 ? 'person' : 'people'} on open work` : 'Nobody on open work'}</div></div>
                      {dash.people.length > 0 && <span className="cc-key">{STAGE.map((x) => <span key={x.key}><i className={`t-${x.tone}`} />{x.label}</span>)}</span>}</div>
                    {!dash.people.length ? <Empty icon={RI.people} title="Nobody on open work" hint="Assign tasks to freelancers and their load shows here." /> : (
                      <ul className="cc-load">
                        {dash.people.slice(0, 8).map((p) => (
                          <li key={p.id}>
                            <span className="cc-load-who"><span className="cc-av sm">{initialsOf(p.name)}</span><PersonName id={p.id} name={p.name} /></span>
                            <span className="cc-load-bar" title={STAGE.map((x) => `${x.label}: ${p[x.key]}`).join(' · ')}>
                              {STAGE.map((x) => p[x.key] ? <i key={x.key} className={`t-${x.tone}`} style={{ width: `${(p[x.key] / topLoad) * 100}%` }} /> : null)}
                            </span>
                            <span className="mono cc-load-n">{p.live} <small>· {p.hoursWeek} h</small></span>
                            {p.late ? <Badge tone="b-r">{p.late} late</Badge> : <span className="cc-load-ok">—</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                {/* the work right now — Hiring's "Pipeline right now" */}
                <button type="button" className="cc-flow" onClick={() => go('?view=board')}>
                  <div className="n-chd"><div><div className="n-ct">The work right now</div><div className="n-cs">{liveN} open task{liveN === 1 ? '' : 's'}{st.late ? ` · ${st.late} late` : ''}</div></div><span className="cc-flow-go">Open the board {I.chevR}</span></div>
                  <div className="cc-flow-row">
                    {[...STAGE, { key: 'done30', label: 'Done · 30 days', tone: 'ok' }].map((x) => {
                      const nn = st[x.key] || 0;
                      const max = Math.max(1, ...STAGE.map((y) => st[y.key] || 0), st.done30 || 0);
                      return (
                        <div key={x.key} className={`cc-flow-s t-${x.tone}`}>
                          <span className="cc-flow-l">{x.label}</span>
                          <b className="mono">{nn}</b>
                          <span className="cc-flow-b"><i style={{ height: `${(100 * nn) / max}%` }} /></span>
                        </div>
                      );
                    })}
                  </div>
                </button>

                {/* the work done per project, by client — Hiring's requirements table */}
                <section className="n-card cc-wd" aria-label="Projects — the work done">
                  <div className="n-chd"><div><div className="n-ct">Projects — the work done<Why>{`Open work by stage on each project, what is late, and what was done and logged ${periodWord}. A row opens the project.`}</Why></div>
                    <div className="n-cs">{(dash.projects || []).length} project{dash.projects.length === 1 ? '' : 's'} · done and hours {periodWord}</div></div></div>
                  <div className="cc-wd-wrap">
                    <table className="n-tbl cc-wd-t">
                      <thead><tr><th>Project</th><th>Open</th><th>In progress</th><th>In review</th><th>Sent back</th><th>Late</th><th>Done</th><th>Hours</th><th>Last moved</th></tr></thead>
                      <tbody>
                        {clients.map(([client, list]) => [
                          <tr key={`c-${client}`} className="cc-wd-client"><td colSpan={9}>{client}<span className="mono n-cs"> · {list.length}</span></td></tr>,
                          ...list.map((p) => (
                            <tr key={p.id} className="cc-wd-row" tabIndex={0} onClick={() => nav(`/projects/${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/projects/${p.id}`)}>
                              <td><b>{p.name}</b></td>
                              {['open', 'in_progress', 'submitted', 'revision'].map((k) => <td key={k} className={`mono${p[k] ? '' : ' z'}`}>{p[k]}</td>)}
                              <td className={`mono${p.late ? ' bad' : ' z'}`}>{p.late}</td>
                              <td className={`mono${p.done ? '' : ' z'}`}>{p.done}</td>
                              <td className={`mono${p.hours ? '' : ' z'}`}>{p.hours}</td>
                              <td className="mono n-cs">{ago(p.lastMoved)}</td>
                            </tr>
                          )),
                        ])}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* how the work is going — Hiring's "How hiring is going" */}
                <div className="cc-going-h"><span className="n-ct">How the work is going</span><span className="n-cs mono">{rep?.from ? `${shortDay(rep.from)} – ${shortDay(rep.to)}` : ''}</span>
                  <button type="button" className="n-btn ghost sm" onClick={() => nav('/reports')}>Every chart in Reports {I.chevR}</button></div>
                <div className="n-two cc-two">
                  <section className="n-card" aria-label="Completed each week">
                    <div className="n-chd"><div><div className="n-ct">Completed each week</div><div className="n-cs">{rep?.completed ? `${rep.completed.total} completed · ${rep.completed.perWeek} a week` : 'reading…'}</div></div>
                      <span className="cc-key"><span><i className="t-ok" />On time</span><span><i className="t-bad" />Late</span><span><i className="t-mute" />No date</span></span></div>
                    {!rep ? <Skel h={120} /> : !weeks.length ? <Empty icon={I.check} title="Nothing completed yet" hint="Approved work shows here week by week." /> : (
                      <div className="cc-stack-cols">
                        {weeks.map((w) => (
                          <span key={w.week} title={`Week of ${shortDay(w.monday)}: ${w.done} done · ${w.onTime} on time · ${w.late} late · ${w.noDue} no date`}>
                            <span className="cc-stack-col" style={{ height: `${(w.done / topWeek) * 100}%` }}>
                              {w.late ? <i className="t-bad" style={{ flexGrow: w.late }} /> : null}
                              {w.noDue ? <i className="t-mute" style={{ flexGrow: w.noDue }} /> : null}
                              {w.onTime ? <i className="t-ok" style={{ flexGrow: w.onTime }} /> : null}
                            </span>
                            <em className="mono">{shortDay(w.monday).slice(0, 6)}</em>
                          </span>
                        ))}
                      </div>
                    )}
                  </section>
                  <section className="n-card" aria-label="On time">
                    <div className="n-chd"><div><div className="n-ct">On time<Why>Completed tasks that had a due date, done on or before it — overall and by project.</Why></div><div className="n-cs">{rep?.onTime ? `${rep.onTime.onTime} of ${rep.onTime.withDue}${rep.onTime.avgDaysLate ? ` · late by ${rep.onTime.avgDaysLate} days on average` : ''}` : 'reading…'}</div></div></div>
                    {!rep ? <Skel h={120} /> : !rep.onTime?.withDue ? <Empty icon={I.check} title="Nothing dated was completed" hint="Tasks with a due date show here once they are done." /> : (
                      <div className="cc-ringrow cc-ot">
                        <Ring part={rep.onTime.onTime} whole={rep.onTime.withDue} size={132} tone="ok"><b className="mono">{rep.onTime.rate}%</b><small>on time</small></Ring>
                        <Bars rows={rep.onTime.byProject.map((p) => ({ key: p.id, label: p.name, n: p.rate ?? 0, tone: (p.rate ?? 100) < 70 ? 'warn' : '' }))} max={5} unit="%" />
                      </div>
                    )}
                  </section>
                </div>

                <section className="n-card" aria-label="This week by person">
                  <div className="n-chd"><div><div className="n-ct">This week, by person</div><div className="n-cs mono">due {shortDay(days[0])} – {shortDay(days[days.length - 1])}</div></div>
                    <button type="button" className="n-btn ghost sm" onClick={() => go('?view=calendar')}>Calendar {I.chevR}</button></div>
                  {!lanes.length ? <Empty icon={I.sched} title="Nothing due this week" hint="Tasks with a due date in the next seven days show here, on their day, by who is on them." />
                    : <DayLanes days={days} people={lanes} today={s.today} onOpen={(t) => nav(`/tasks/${t.id}`)} dayLabel={(x) => (x === s.today ? 'Today' : `${dow(x)} ${x.slice(8)}`)} />}
                </section>
              </>
            )}
      </div>
      {newTask && <TaskForm onClose={() => setNewTask(false)} onSaved={(t) => { setNewTask(false); window.dispatchEvent(new Event('cc:changed')); if (t?.id) nav(`/tasks/${t.id}`); }} />}
    </HeaderSlotProvider>
  );
}
