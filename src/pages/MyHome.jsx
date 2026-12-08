/* A freelancer's own home (Phase 5) — what to do next, in the order it wants doing:
   what is late and due today, what came back with the reviewer's words, what is waiting on a
   reviewer, the due dates they asked to move, and the hours they have logged this week.
   Their own work only (GET /console/me/home); no staff words, no staff controls. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, HeaderSlotProvider, I, PageHeader, Skel } from '../kit/ui.jsx';
import { Band, Columns, Tile } from '../kit/viz.jsx';
import { ACCESS, dayText, initialsOf } from '../parts.jsx';
import { MyHomeSkel } from './skeletons.jsx';
import { hText } from '../hours.jsx';
import { STATUS_OF, PRIORITY_OF, dueWord, shortDay } from '../taskModel.js';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ago = (at) => {
  const h = (Date.now() - new Date(at).getTime()) / 3600000;
  if (h < 1) return 'less than an hour ago';
  if (h < 24) return `${Math.floor(h)} hour${Math.floor(h) === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
};
const DATE_STATE = {
  open: { label: 'Waiting', tone: 'b-y' }, accepted: { label: 'Accepted', tone: 'b-g' },
  declined: { label: 'Declined', tone: 'b-r' }, withdrawn: { label: 'Withdrawn', tone: 'b-m' },
};

export function Profile() {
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

export default function MyHome({ me }) {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => api('/console/me/home').then((x) => { if (live) { setD(x); setErr(''); } }).catch((e) => live && setErr(e.message));
    load();
    window.addEventListener('cc:changed', load);
    return () => { live = false; window.removeEventListener('cc:changed', load); };
  }, []);
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  const open = (id) => nav(`/tasks/${id}`);
  const k = d?.counts;
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title="Command Console · Your work"
          why={`Hello ${first}. What is late and due first, then what came back for changes, what is waiting on a reviewer, and the hours you logged this week.`} />
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read your work" hint={err} /></div>
          : !d ? <MyHomeSkel />
            : (
              <>
                <Band cols={5}>
                  <Tile label="Due today" info="Your tasks due today that are not handed in yet." value={k.today}
                    sub={k.late ? `and ${k.late} late` : k.week ? `${k.week} more this week` : 'nothing else this week'} tone={k.late ? 'bad' : ''} onClick={() => nav('/tasks?view=calendar')} />
                  <Tile label="Sent back" info="Work the reviewer sent back with what to change. Start it again, then submit." value={k.sentBack}
                    tone={k.sentBack ? 'warn' : ''} sub={k.sentBack ? 'the reviewer’s notes are below' : 'nothing sent back'} onClick={() => nav('/tasks?view=board')} />
                  <Tile label="With the reviewer" info="Rounds you handed in that are waiting for a decision." value={k.waiting}
                    sub={k.waiting ? `oldest ${ago(d.waiting[0].at)}` : 'nothing waiting'} />
                  <Tile label="Date requests" info="Due dates you asked to move that are still waiting for an answer." value={k.dateOpen}
                    sub={d.dateRequests.length > k.dateOpen ? `${d.dateRequests.length - k.dateOpen} answered recently` : k.dateOpen ? 'waiting for an answer' : 'none open'} />
                  <Tile label="Hours this week" info="Hours you logged this week, Monday to Sunday." value={hText(d.hours.total).replace(' h', '')} unit=" h"
                    sub={d.hours.total ? 'by day, Monday first' : 'nothing logged yet'} onClick={() => nav('/hours')}>
                    <Columns height={36} cols={d.hours.byDay.map((n, i) => ({ key: d.hours.days[i], label: '', n, title: `${DOW[i]} ${shortDay(d.hours.days[i])}: ${hText(n)}` }))} />
                  </Tile>
                </Band>

                <section className="n-card" aria-label="Due next">
                  <div className="cc-sec">Due next<button type="button" className="n-xs cc-sec-a" onClick={() => nav('/tasks')}>All your tasks {I.chevR}</button></div>
                  {!d.due.length ? (
                    <Empty icon={I.sched} title="Nothing due" hint={k.undated ? `${k.undated} of your open tasks ${k.undated === 1 ? 'has' : 'have'} no due date.` : 'When you are given work with a due date, it shows here.'} />
                  ) : (
                    <ul className="cc-tlist">
                      {d.due.map((t) => (
                        <li key={t.id}>
                          <button type="button" className={`cc-trow${t.when === 'late' ? ' late' : ''}`} onClick={() => open(t.id)}>
                            <span className="mono cc-code">{t.code}</span>
                            <span className="cc-trow-t"><b>{t.title}</b><small>{t.project}</small></span>
                            <Badge tone={STATUS_OF[t.status]?.tone}>{STATUS_OF[t.status]?.label}</Badge>
                            {t.priority !== 'normal' && <Badge tone={PRIORITY_OF[t.priority]?.tone}>{PRIORITY_OF[t.priority]?.label}</Badge>}
                            {t.estimate > 0 && <span className="mono n-cs cc-nowrap">{hText(t.logged)} of {hText(t.estimate)}</span>}
                            <span className={`mono cc-due${t.when === 'late' ? ' late' : ''}`}>{dueWord(t.dueDate, t.status)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {k.undated > 0 && d.due.length > 0 && <p className="cc-note" style={{ marginTop: 8 }}>{k.undated} more open task{k.undated === 1 ? '' : 's'} with no due date.</p>}
                </section>

                <div className="cc-pair">
                  <section className="n-card" aria-label="Sent back">
                    <div className="cc-sec">Sent back — what to change</div>
                    {!d.sentBack.length ? <Empty icon={I.check} title="Nothing sent back" hint="If a reviewer asks for changes, their notes show here." /> : (
                      <ul className="cc-back">
                        {d.sentBack.map((x) => (
                          <li key={x.task.id}>
                            <button type="button" className="cc-back-row" onClick={() => open(x.task.id)}>
                              <span className="cc-tt"><span className="mono cc-code">{x.task.code}</span><b>{x.task.title}</b></span>
                              {x.reason && <q>{x.reason}</q>}
                              <small className="n-cs">{x.by ? `${x.by}, ` : ''}round {x.round || '—'}{x.at ? ` · ${ago(x.at)}` : ''}{x.task.dueDate ? ` · ${dueWord(x.task.dueDate, x.task.status)}` : ''}</small>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section className="n-card" aria-label="With the reviewer">
                    <div className="cc-sec">With the reviewer</div>
                    {!d.waiting.length ? <Empty icon={I.clock} title="Nothing waiting" hint="Work you submit waits here until it is approved or sent back." /> : (
                      <ul className="cc-tlist">
                        {d.waiting.map((x) => (
                          <li key={x.id}>
                            <button type="button" className="cc-trow" onClick={() => open(x.task.id)}>
                              <span className="mono cc-code">{x.task.code}</span>
                              <span className="cc-trow-t"><b>{x.task.title}</b><small>Round {x.round} · handed in {ago(x.at)}{x.hours != null ? ` · ${hText(x.hours)}` : ''}</small></span>
                              <Badge tone="b-y">Waiting</Badge>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                {d.dateRequests.length > 0 && (
                  <section className="n-card" aria-label="Your date requests">
                    <div className="cc-sec">Your date requests</div>
                    <ul className="cc-tlist">
                      {d.dateRequests.map((x) => (
                        <li key={x.id}>
                          <button type="button" className="cc-trow" onClick={() => open(x.task.id)}>
                            <span className="mono cc-code">{x.task.code}</span>
                            <span className="cc-trow-t"><b>{x.task.title}</b>
                              <small>{x.from ? shortDay(x.from) : 'no date'} → {shortDay(x.to)} · {x.state === 'open' ? `asked ${ago(x.at)}` : `${x.by ? `${x.by} · ` : ''}${x.decisionReason || ago(x.decidedAt)}`}</small></span>
                            <Badge tone={DATE_STATE[x.state]?.tone}>{DATE_STATE[x.state]?.label || x.state}</Badge>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <Profile />
              </>
            )}
      </div>
    </HeaderSlotProvider>
  );
}
