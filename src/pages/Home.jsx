/* Home — answer first (QLabs v4 §18). A band of live figures over the work the caller sees,
   then the tasks that want attention. A freelancer's band is their own work, and their
   profile sits below; a manager's band spans the projects they manage. Every tile opens
   the tasks it counts. Nothing is invented: a figure is a count the server returned. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, HeaderSlotProvider, I, PageHeader, Skel } from '../kit/ui.jsx';
import { Band, Tile } from '../kit/viz.jsx';
import { ACCESS, dayText, initialsOf } from '../parts.jsx';
import { HomeSkel } from './skeletons.jsx';
import { Assignees } from './Tasks.jsx';
import { STATUS_OF, PRIORITY_OF, dueWord } from '../taskModel.js';

const n = (x) => (x === 1 ? '1 task' : `${x} tasks`);
const hNum = (h) => Number(h || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 });

function Profile() {
  const [p, setP] = useState(undefined);
  useEffect(() => { api('/console/me/profile').then((d) => setP(d.person)).catch(() => setP(null)); }, []);
  if (p === undefined) return <div className="n-card cc-me"><Skel w="40%" h={18} /><Skel w="70%" h={12} style={{ marginTop: 12 }} /></div>;
  if (!p) return null;
  const c = p.contract || {};
  const span = c.from || c.to ? `${dayText(c.from) || '…'} → ${dayText(c.to) || '…'}` : '';
  return (
    <section className="n-card cc-me" aria-label="Your profile">
      <div className="cc-sec">You, on file</div>
      <header>
        <span className="cc-av lg">{initialsOf(p.name)}</span>
        <span className="cc-pcard-t"><b>{p.name}</b><small className="mono">{p.extId} · {p.email}</small></span>
        <Badge tone={ACCESS[p.access]?.tone || 'b-m'}>{ACCESS[p.access]?.label || p.access}</Badge>
      </header>
      <dl className="cc-facts">
        <dt>Track</dt><dd>{p.track || <span className="n-cs">not set</span>}</dd>
        <dt>Contract</dt><dd>{c.pay || span ? <span className="mono">{[c.pay && `${c.pay[0].toUpperCase()}${c.pay.slice(1)}`, span].filter(Boolean).join(' · ')}</span> : <span className="n-cs">not on file</span>}</dd>
      </dl>
      {(p.skills || []).length ? <div className="cc-chips">{p.skills.map((s) => <span key={s} className="cc-chip">{s}</span>)}</div> : null}
    </section>
  );
}

export default function Home({ me }) {
  const nav = useNavigate();
  const role = me?.consoleRole;
  const manages = role === 'admin' || role === 'manager';
  const [s, setS] = useState(null);
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all([
      api('/console/tasks/summary'),
      api(`/console/tasks?limit=12&status=${encodeURIComponent('open,in_progress,revision,submitted')}${role === 'freelancer' ? '&view=my' : ''}`),
    ]).then(([sum, l]) => { if (live) { setS(sum); setList(l.tasks); } }).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [role]);
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  const go = (q = '') => nav(`/tasks${q}`);
  const urgentFirst = (l) => [...(l || [])].sort((a, b) => (b.overdue - a.overdue) || (a.status === 'revision' ? -1 : 0) - (b.status === 'revision' ? -1 : 0) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={`Command Console · ${role === 'freelancer' ? 'Your work' : 'Overview'}`}
          why={role === 'freelancer' ? `Hello ${first}. These are your tasks — what is due, what came back for changes, and what is late.`
            : `Hello ${first}. Figures span the projects you manage${role === 'admin' ? ' (every project, as an admin)' : ''}. Each tile opens the tasks it counts.`} />
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read your work" hint={err} /></div>
          : !s ? <HomeSkel tiles={role === 'freelancer' ? 5 : 6} />
            : (
              <>
                {role === 'freelancer' ? (
                  <Band cols={5}>
                    <Tile label="Due this week" info={`Due between today and ${dayText(s.weekEnds)}, not finished.`} value={s.dueWeek} sub={s.dueWeek ? 'open or in progress' : 'nothing due'} onClick={() => go('?view=calendar')} />
                    <Tile label="Sent back" info="Sent back by the reviewer with what to change — pick it back up and submit again." value={s.sentBack ?? s.revision} tone={(s.sentBack ?? s.revision) ? 'warn' : ''} sub={(s.sentBack ?? s.revision) ? 'pick them back up' : 'none'} onClick={() => go('?view=board')} />
                    <Tile label="Late" info="Past their due date and not finished." value={s.overdue} tone={s.overdue ? 'bad' : ''} sub={s.overdue ? 'past the due date' : 'nothing late'} onClick={() => go('?view=table')} />
                    <Tile label="Not started" info="Assigned to you, still open." value={s.open} sub={`${s.inProgress} in progress · ${s.submitted} in review`} onClick={() => go('?view=board')} />
                    <Tile label="Hours this week" info="Hours you logged on your tasks this week (Monday to Sunday)." value={hNum(s.hoursWeek)} sub={s.hoursWeek ? 'logged this week' : 'nothing logged yet'} onClick={() => nav('/hours')} />
                  </Band>
                ) : (
                  <Band cols={6}>
                    <Tile label="Late" info="Past their due date and not finished, across your projects." value={s.overdue} tone={s.overdue ? 'bad' : ''} sub={s.overdue ? 'past the due date' : 'nothing late'} onClick={() => go('?view=table')} />
                    <Tile label="Due this week" info={`Due between today and ${dayText(s.weekEnds)}, not finished.`} value={s.dueWeek} sub="open or in progress" onClick={() => go('?view=calendar')} />
                    <Tile label="Waiting for review" info="Work handed in on your projects, waiting for you to approve it or send it back — plus due-date requests." value={s.waitingReview ?? s.submitted} tone={(s.waitingReview ?? s.submitted) ? 'warn' : ''} sub={s.dateRequests ? `${s.dateRequests} date request${s.dateRequests === 1 ? '' : 's'} too` : 'oldest first in Reviews'} onClick={() => nav('/reviews')} />
                    <Tile label="Sent back" info="Sent back for a revision, waiting on the freelancer." value={s.revision} sub={`waiting on them · ${s.inProgress} in progress`} onClick={() => go('?view=board')} />
                    <Tile label="Done · 30 days" info="Completed in the last 30 days." value={s.done30} sub={s.done30 ? 'completed' : 'none yet'} onClick={() => go('?view=table')} />
                    <Tile label="Hours this week" info="Hours logged on your projects this week (Monday to Sunday), by everyone on them." value={hNum(s.hoursWeek)} sub={s.hoursWeek ? `by ${s.hoursPeople} ${s.hoursPeople === 1 ? 'person' : 'people'}` : 'nothing logged yet'} onClick={() => nav('/hours')} />
                  </Band>
                )}
                <section className="n-card" aria-label="Wants attention">
                  <div className="cc-sec">{role === 'freelancer' ? 'Your open tasks' : 'Open work, most urgent first'}<button type="button" className="n-xs cc-sec-a" onClick={() => go()}>All tasks {I.chevR}</button></div>
                  {!list?.length ? (
                    <Empty icon={I.desk} title={role === 'freelancer' ? 'Nothing assigned to you yet' : 'No open tasks'}
                      hint={role === 'freelancer' ? 'When a project manager gives you work, it shows here.' : manages ? 'Create tasks from Tasks → New task.' : ''} />
                  ) : (
                    <ul className="cc-tlist">
                      {urgentFirst(list).map((t) => (
                        <li key={t.id}>
                          <button type="button" className={`cc-trow${t.overdue ? ' late' : ''}`} onClick={() => nav(`/tasks/${t.id}`)}>
                            <span className="mono cc-code">{t.code}</span>
                            <span className="cc-trow-t"><b>{t.title}</b><small>{t.project?.name}</small></span>
                            <Badge tone={STATUS_OF[t.status].tone}>{STATUS_OF[t.status].label}</Badge>
                            {t.priority !== 'normal' && <Badge tone={PRIORITY_OF[t.priority].tone}>{PRIORITY_OF[t.priority].label}</Badge>}
                            {manages && <Assignees people={t.assignees} />}
                            <span className={`mono cc-due${t.overdue ? ' late' : ''}`}>{dueWord(t.dueDate, t.status) || 'no due date'}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                {role === 'freelancer' && <Profile />}
                {s && role !== 'freelancer' && <p className="cc-note">{n(s.open + s.inProgress + s.revision + s.submitted)} open across your projects · counts exclude archived tasks.</p>}
              </>
            )}
      </div>
    </HeaderSlotProvider>
  );
}
