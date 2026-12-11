/* Home — answer first (QLabs v4 §18). A band of live figures over the work the caller sees,
   then the tasks that want attention. A manager's band spans the projects they manage; a
   freelancer has their own home (pages/MyHome.jsx). Every tile opens
   the tasks it counts. Nothing is invented: a figure is a count the server returned. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Empty, HeaderSlotProvider, I, PageHeader, Skel } from '../kit/ui.jsx';
import { Band, Bars, Columns, Ring, Tile } from '../kit/viz.jsx';
import { LoadDots, DayLanes } from '../viz2.jsx';
import { NeedsList, useNeeds, waitedH } from '../needs.jsx';
import { dayText } from '../parts.jsx';
import { shortDay } from '../taskModel.js';
import { HomeSkel } from './skeletons.jsx';
import MyHome from './MyHome.jsx';

const n = (x) => (x === 1 ? '1 task' : `${x} tasks`);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* the weekday of a YYYY-MM-DD, read as a calendar date (no time zone drift) */
const dow = (iso) => (iso ? DOW[new Date(`${iso}T00:00:00Z`).getUTCDay()] : '');

/* A freelancer lands on their own home (Phase 5, pages/MyHome.jsx); staff on the overview. */
export default function Home({ me }) {
  return me?.consoleRole === 'freelancer' ? <MyHome me={me} /> : <StaffHome me={me} />;
}

function StaffHome({ me }) {
  const nav = useNavigate();
  const role = me?.consoleRole;
  const [s, setS] = useState(null);
  const [live, setLive] = useState(null);
  const [err, setErr] = useState('');
  const needs = useNeeds();
  useEffect(() => {
    let on = true;
    const load = () => Promise.all([
      api('/console/tasks/summary'),
      api(`/console/tasks?limit=500&status=${encodeURIComponent('open,in_progress,revision,submitted')}`),
    ]).then(([sum, l]) => { if (on) { setS(sum); setLive(l.tasks); } }).catch((e) => on && setErr(e.message));
    load();
    window.addEventListener('cc:changed', load);
    return () => { on = false; window.removeEventListener('cc:changed', load); };
  }, [role]);
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  const go = (q = '') => nav(`/tasks${q}`);
  /* an older server sends no drawings — the band still stands, flat */
  const d = s?.draw || { lateByProject: [], dueByDay: [], doneByWeek: [0, 0, 0, 0, 0, 0], hoursDays: [], hoursByDay: [], onTime: { onTime: 0, late: 0, undated: 0 }, load: [] };
  const items = needs.d?.items || [];
  const waitingItems = items.filter((x) => x.kind === 'review' || x.kind === 'date');
  const ages = [
    { key: 'h24', label: 'Under a day', n: waitingItems.filter((x) => waitedH(x.at) < 24).length },
    { key: 'd2', label: '1–2 days', n: waitingItems.filter((x) => waitedH(x.at) >= 24 && waitedH(x.at) < 48).length },
    { key: 'more', label: 'Over 2 days', n: waitingItems.filter((x) => waitedH(x.at) >= 48).length, tone: 'warn' },
  ];
  const oldest = waitingItems.reduce((m, x) => Math.max(m, waitedH(x.at)), 0);
  const ot = d.onTime;
  const dated = ot.onTime + ot.late;
  const pct = dated ? Math.round((ot.onTime / dated) * 100) : null;
  const idle = d.load.filter((r) => r.n === 0).length;
  const busiest = d.load[0];
  /* this week by person: who has what due on which of the next seven days */
  const days = d.dueByDay.map((x) => x.date);
  const lanes = (() => {
    if (!live || !days.length) return [];
    const m = new Map();
    live.filter((t) => t.dueDate && t.dueDate >= days[0] && t.dueDate <= days[days.length - 1]).forEach((t) => {
      const who = t.assignees?.length ? t.assignees : [{ id: '', name: 'Nobody yet' }];
      who.forEach((a) => { if (!m.has(a.id)) m.set(a.id, { id: a.id || 'none', name: a.name, tasks: [] }); m.get(a.id).tasks.push(t); });
    });
    return [...m.values()].sort((a, b) => b.tasks.length - a.tasks.length);
  })();
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title="Command Console · Today"
          why={`Hello ${first}. What needs you, whether work lands on time, and who is carrying what — across the projects you manage${role === 'admin' ? ' (every project, as an admin)' : ''}. Every tile opens what it counts.`} />
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read your work" hint={err} /></div>
          : !s ? <HomeSkel tiles={5} lanes />
            : (
              <>
                <Band cols={5}>
                  {/* QLabs v4 §9.3/§18: the number stays white; tone lives in the drawing; every tile draws its answer and opens what it counts */}
                  <Tile label="On time · 30 days" info="Of the tasks completed in the last 30 days that had a due date, how many were done on or before it. Tasks with no due date are counted apart." value={pct == null ? '—' : pct} unit={pct == null ? '' : '%'}
                    sub={dated ? `${ot.onTime} of ${dated}${ot.undated ? ` · ${ot.undated} undated` : ''}` : 'nothing dated was completed'} onClick={() => nav('/reports')}>
                    <div className="cc-ringrow">
                      <Ring part={ot.onTime} whole={dated} size={118} tone="ok"><b className="mono">{ot.onTime}</b><small>on time</small></Ring>
                      <ul className="cc-ringkey"><li><i className="t-ok" />On time <b className="mono">{ot.onTime}</b></li><li><i className="t-bad" />Late <b className="mono">{ot.late}</b></li><li><i className="t-mute" />No date <b className="mono">{ot.undated}</b></li></ul>
                    </div>
                  </Tile>
                  <Tile label="Late now" info="Open tasks past their due date — the bars name the projects carrying them." value={s.overdue} sub={s.overdue ? `across ${d.lateByProject.length} project${d.lateByProject.length === 1 ? '' : 's'}` : 'nothing late'} onClick={() => go('?view=table')}>
                    {d.lateByProject.length ? <Bars rows={d.lateByProject.map((r) => ({ key: r.id || r.title, label: r.title, n: r.n, tone: 'bad' }))} max={4} /> : <p className="cc-tile-quiet">Every open task is within its date.</p>}
                  </Tile>
                  <Tile label="Waiting on you" info="Work handed in for your review and due-date requests on your projects, by how long they have waited." value={waitingItems.length}
                    sub={waitingItems.length ? `oldest ${oldest < 24 ? `${Math.round(oldest)} h` : `${Math.round(oldest / 24)} days`}` : 'nothing waiting'} onClick={() => nav('/inbox')}>
                    <Bars rows={ages.map((x) => ({ ...x, tone: x.tone || '' }))} max={3} />
                  </Tile>
                  <Tile label="Due this week" info={`Open tasks due between today and ${dayText(s.weekEnds)} — one column a day, today first.`} value={s.dueWeek} sub={s.dueWeek ? `next on ${dow((d.dueByDay.find((x) => x.n) || {}).date)}` : 'nothing due'} onClick={() => go('?view=calendar')}>
                    <Columns cols={d.dueByDay.map((x, i) => ({ key: x.date, label: i === 0 ? 'Today' : dow(x.date), n: x.n, tone: i === 0 && x.n ? 'warn' : 'd', title: `${dayText(x.date)}: ${n(x.n)}` }))} height={52} />
                  </Tile>
                  <Tile label="Load" info="Open tasks per person — a dot each, further right is more. Red dots have late work. Idle means an active freelancer with nothing open." value={d.load.length}
                    unit={d.load.length === 1 ? ' person' : ' people'} sub={d.load.length ? `${idle ? `${idle} idle · ` : ''}most: ${busiest?.name} (${busiest?.n})` : 'nobody on open work'} onClick={() => nav('/people')}>
                    <LoadDots rows={d.load} />
                  </Tile>
                </Band>

                <section className="n-card" aria-label="Needs you">
                  <div className="cc-sec">Needs you{needs.d ? <span className="mono n-cs"> · {needs.d.counts.total}</span> : null}
                    <button type="button" className="n-xs cc-sec-a" onClick={() => nav('/inbox')}>All in the Inbox {I.chevR}</button></div>
                  {needs.err ? <Empty icon={I.alert} title="Could not read what needs you" hint={needs.err} />
                    : !needs.d ? <div className="cc-skel-list">{[0, 1, 2].map((i) => <div key={i} className="cc-skel-row"><Skel w={58} h={12} /><Skel w="46%" h={12} /><Skel w={70} h={18} r={9} /></div>)}</div>
                      : <NeedsList items={items} limit={8} empty={<Empty icon={I.check} title="Nothing needs you" hint="Reviews, date requests, late work and unassigned tasks on your projects show here as they come in." />} />}
                  {needs.d && items.length > 8 && <p className="cc-note">and {items.length - 8} more in the Inbox.</p>}
                </section>

                <section className="n-card" aria-label="This week by person">
                  <div className="cc-sec">This week, by person<span className="mono n-cs"> · due {shortDay(days[0])} – {shortDay(days[days.length - 1])}</span>
                    <button type="button" className="n-xs cc-sec-a" onClick={() => go('?view=calendar')}>Calendar {I.chevR}</button></div>
                  {!live ? <div className="cc-skel-list">{[0, 1].map((i) => <div key={i} className="cc-skel-row"><Skel w={120} h={12} /><Skel w="60%" h={12} /></div>)}</div>
                    : !lanes.length ? <Empty icon={I.sched} title="Nothing due this week" hint="Tasks with a due date in the next seven days show here, on their day, by who is on them." />
                      : <DayLanes days={days} people={lanes} today={s.today} onOpen={(t) => nav(`/tasks/${t.id}`)} dayLabel={(x) => (x === s.today ? 'Today' : `${dow(x)} ${x.slice(8)}`)} />}
                </section>
              </>
            )}
      </div>
    </HeaderSlotProvider>
  );
}
