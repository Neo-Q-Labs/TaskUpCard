/* Home — answer first (QLabs v4 §18). A band of live figures over the work the caller sees,
   then the tasks that want attention. A manager's band spans the projects they manage; a
   freelancer has their own home (pages/MyHome.jsx). Every tile opens
   the tasks it counts. Nothing is invented: a figure is a count the server returned. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, HeaderSlotProvider, I, PageHeader } from '../kit/ui.jsx';
import { Band, Bars, Columns, Segments, Tile } from '../kit/viz.jsx';
import { dayText } from '../parts.jsx';
import { HomeSkel } from './skeletons.jsx';
import MyHome from './MyHome.jsx';
import { Assignees } from './Tasks.jsx';
import { STATUS_OF, PRIORITY_OF, dueWord } from '../taskModel.js';

const n = (x) => (x === 1 ? '1 task' : `${x} tasks`);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/* the weekday of a YYYY-MM-DD, read as a calendar date (no time zone drift) */
const dow = (iso) => (iso ? DOW[new Date(`${iso}T00:00:00Z`).getUTCDay()] : '');
const hNum = (h) => Number(h || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 });

/* A freelancer lands on their own home (Phase 5, pages/MyHome.jsx); staff on the overview. */
export default function Home({ me }) {
  return me?.consoleRole === 'freelancer' ? <MyHome me={me} /> : <StaffHome me={me} />;
}

function StaffHome({ me }) {
  const nav = useNavigate();
  const role = me?.consoleRole;
  const [s, setS] = useState(null);
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all([
      api('/console/tasks/summary'),
      api(`/console/tasks?limit=12&status=${encodeURIComponent('open,in_progress,revision,submitted')}`),
    ]).then(([sum, l]) => { if (live) { setS(sum); setList(l.tasks); } }).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [role]);
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  const go = (q = '') => nav(`/tasks${q}`);
  /* an older server sends no drawings — the band still stands, flat */
  const d = s?.draw || { lateByProject: [], dueByDay: [], doneByWeek: [0, 0, 0, 0, 0, 0], hoursDays: [], hoursByDay: [] };
  const waiting = s ? (s.waitingReview ?? s.submitted) + (s.dateRequests || 0) : 0;
  const inFlight = s ? s.open + s.inProgress + s.submitted + s.revision : 0;
  const urgentFirst = (l) => [...(l || [])].sort((a, b) => (b.overdue - a.overdue) || (a.status === 'revision' ? -1 : 0) - (b.status === 'revision' ? -1 : 0) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title="Command Console · Overview"
          why={`Hello ${first}. Figures span the projects you manage${role === 'admin' ? ' (every project, as an admin)' : ''}. Each tile opens the tasks it counts.`} />
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read your work" hint={err} /></div>
          : !s ? <HomeSkel tiles={6} />
            : (
              <>
                  <Band cols={6}>
                    {/* QLabs v4 §9.3/§18: the number stays white; tone lives in the drawing; every tile draws its answer */}
                    <Tile label="Late" info="Past their due date and not finished, across your projects — the bars name the projects carrying them." value={s.overdue} sub={s.overdue ? `across ${d.lateByProject.length} project${d.lateByProject.length === 1 ? '' : 's'}` : 'nothing late'} onClick={() => go('?view=table')}>
                      {d.lateByProject.length ? <Bars rows={d.lateByProject.map((r) => ({ key: r.id || r.title, label: r.title, n: r.n, tone: 'bad' }))} max={3} /> : <Columns cols={d.dueByDay.map((x) => ({ key: x.date, label: dow(x.date), n: 0 }))} height={44} />}
                    </Tile>
                    <Tile label="Due this week" info={`Due between today and ${dayText(s.weekEnds)}, not finished — one column a day.`} value={s.dueWeek} sub={s.dueWeek ? `next on ${dow((d.dueByDay.find((x) => x.n) || {}).date)}` : 'nothing due'} onClick={() => go('?view=calendar')}>
                      <Columns cols={d.dueByDay.map((x, i) => ({ key: x.date, label: i === 0 ? 'Today' : dow(x.date), n: x.n, tone: i === 0 && x.n ? 'warn' : 'd', title: `${dayText(x.date)}: ${n(x.n)}` }))} height={44} />
                    </Tile>
                    <Tile label="Waiting on you" info="Work handed in on your projects, waiting for you to approve it or send it back — plus due-date requests." value={waiting} sub={waiting ? `${s.waitingReview ?? s.submitted} to review · ${s.dateRequests || 0} date ${s.dateRequests === 1 ? 'request' : 'requests'}` : 'nothing waiting'} onClick={() => nav('/reviews')}>
                      <Segments parts={[{ key: 'sub', label: 'Submissions', n: s.waitingReview ?? s.submitted, tone: 'warn' }, { key: 'date', label: 'Date requests', n: s.dateRequests || 0, tone: 'd' }]} legend={2} />
                    </Tile>
                    <Tile label="In flight" info="Every open task on your projects, by where it stands." value={inFlight} sub={`${s.inProgress} being worked on`} onClick={() => go('?view=board')}>
                      <Bars rows={[{ key: 'open', label: 'Open', n: s.open, tone: 'mute' }, { key: 'prog', label: 'In progress', n: s.inProgress }, { key: 'rev', label: 'In review', n: s.submitted, tone: 'warn' }, { key: 'back', label: 'Sent back', n: s.revision, tone: 'bad' }]} max={4} />
                    </Tile>
                    <Tile label="Done · 30 days" info="Completed in the last 30 days; the columns are the last six weeks, this week on the right." value={s.done30} sub={`${d.doneByWeek[5]} this week`} onClick={() => go('?view=table')}>
                      <Columns cols={d.doneByWeek.map((x, i) => ({ key: `w${i}`, label: i === 5 ? 'Now' : `−${5 - i}w`, n: x, tone: i === 5 ? 'ok' : 'd', title: `${i === 5 ? 'This week' : `${5 - i} week${5 - i === 1 ? '' : 's'} ago`}: ${n(x)}` }))} height={44} />
                    </Tile>
                    <Tile label="Hours this week" info="Hours logged on your projects this week (Monday to Sunday), by everyone on them — one column a day." value={hNum(s.hoursWeek)} unit="h" sub={s.hoursWeek ? `by ${s.hoursPeople} ${s.hoursPeople === 1 ? 'person' : 'people'}` : 'nothing logged yet'} onClick={() => nav('/hours')}>
                      <Columns cols={d.hoursByDay.map((h, i) => ({ key: d.hoursDays[i] || i, label: dow(d.hoursDays[i]).slice(0, 1), n: h, tone: d.hoursDays[i] === s.today ? 'ok' : 'd', title: `${dayText(d.hoursDays[i])}: ${hNum(h)} h` }))} height={44} />
                    </Tile>
                  </Band>
                <section className="n-card" aria-label="Wants attention">
                  <div className="cc-sec">Open work, most urgent first<button type="button" className="n-xs cc-sec-a" onClick={() => go()}>All tasks {I.chevR}</button></div>
                  {!list?.length ? (
                    <Empty icon={I.desk} title="No open tasks"
                      hint="Create tasks from Tasks → New task." />
                  ) : (
                    <ul className="cc-tlist">
                      {urgentFirst(list).map((t) => (
                        <li key={t.id}>
                          <button type="button" className={`cc-trow${t.overdue ? ' late' : ''}`} onClick={() => nav(`/tasks/${t.id}`)}>
                            <span className="mono cc-code">{t.code}</span>
                            <span className="cc-trow-t"><b>{t.title}</b><small>{t.project?.name}</small></span>
                            <Badge tone={STATUS_OF[t.status].tone}>{STATUS_OF[t.status].label}</Badge>
                            {t.priority !== 'normal' && <Badge tone={PRIORITY_OF[t.priority].tone}>{PRIORITY_OF[t.priority].label}</Badge>}
                            {<Assignees people={t.assignees} />}
                            <span className={`mono cc-due${t.overdue ? ' late' : ''}`}>{dueWord(t.dueDate, t.status) || 'no due date'}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                {s && <p className="cc-note">{n(s.open + s.inProgress + s.revision + s.submitted)} open across your projects · counts exclude archived tasks.</p>}
              </>
            )}
      </div>
    </HeaderSlotProvider>
  );
}
