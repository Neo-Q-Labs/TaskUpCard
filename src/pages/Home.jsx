/* Home — answer first (QLabs v4 §18). A band of live figures over the work the caller sees,
   then the tasks that want attention. A manager's band spans the projects they manage; a
   freelancer has their own home (pages/MyHome.jsx). Every tile opens
   the tasks it counts. Nothing is invented: a figure is a count the server returned. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, HeaderSlotProvider, I, PageHeader } from '../kit/ui.jsx';
import { Band, Tile } from '../kit/viz.jsx';
import { dayText } from '../parts.jsx';
import { HomeSkel } from './skeletons.jsx';
import MyHome from './MyHome.jsx';
import { Assignees } from './Tasks.jsx';
import { STATUS_OF, PRIORITY_OF, dueWord } from '../taskModel.js';

const n = (x) => (x === 1 ? '1 task' : `${x} tasks`);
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
                    <Tile label="Late" info="Past their due date and not finished, across your projects." value={s.overdue} tone={s.overdue ? 'bad' : ''} sub={s.overdue ? 'past the due date' : 'nothing late'} onClick={() => go('?view=table')} />
                    <Tile label="Due this week" info={`Due between today and ${dayText(s.weekEnds)}, not finished.`} value={s.dueWeek} sub="open or in progress" onClick={() => go('?view=calendar')} />
                    <Tile label="Waiting for review" info="Work handed in on your projects, waiting for you to approve it or send it back — plus due-date requests." value={s.waitingReview ?? s.submitted} tone={(s.waitingReview ?? s.submitted) ? 'warn' : ''} sub={s.dateRequests ? `${s.dateRequests} date request${s.dateRequests === 1 ? '' : 's'} too` : 'oldest first in Reviews'} onClick={() => nav('/reviews')} />
                    <Tile label="Sent back" info="Sent back for a revision, waiting on the freelancer." value={s.revision} sub={`waiting on them · ${s.inProgress} in progress`} onClick={() => go('?view=board')} />
                    <Tile label="Done · 30 days" info="Completed in the last 30 days." value={s.done30} sub={s.done30 ? 'completed' : 'none yet'} onClick={() => go('?view=table')} />
                    <Tile label="Hours this week" info="Hours logged on your projects this week (Monday to Sunday), by everyone on them." value={hNum(s.hoursWeek)} sub={s.hoursWeek ? `by ${s.hoursPeople} ${s.hoursPeople === 1 ? 'person' : 'people'}` : 'nothing logged yet'} onClick={() => nav('/hours')} />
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
