/* A freelancer's own home (Phase 5) — what to do next, in the order it wants doing:
   what is late and due today, what came back with the reviewer's words, what is waiting on a
   reviewer, the due dates they asked to move, and the hours they have logged this week.
   Their own work only (GET /console/me/home); no staff words, no staff controls. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, HeaderSlotProvider, I, PageHeader, Skel } from '../kit/ui.jsx';
import { Band, Bars, Columns, Segments, Tile } from '../kit/viz.jsx';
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
  /* the next seven days' due counts, today first, from the due list (it holds everything due this week) */
  const next7 = d ? Array.from({ length: 7 }, (_, i) => { const iso = new Date(Date.parse(`${d.today}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10); return { date: iso, n: d.due.filter((x) => (x.task?.dueDate || x.dueDate) === iso).length }; }) : [];
  const todayIx = d ? d.hours.days.indexOf(d.today) : -1;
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
                  {/* QLabs v4 §18: white numbers, a drawing in every tile, tone only in the drawing */}
                  <Tile label="Due today" info="Your tasks due today that are not handed in yet — the columns are late work, then the next seven days." value={k.today}
                    sub={k.late ? `and ${k.late} late` : k.week ? `${k.week} more this week` : 'nothing else this week'} onClick={() => nav('/tasks?view=calendar')}>
                    <Columns height={40} cols={[{ key: 'late', label: 'Late', n: k.late, tone: 'bad', title: `Late: ${k.late}` }, ...next7.map((x, i) => ({ key: x.date, label: i === 0 ? 'Today' : DOW[(new Date(`${x.date}T00:00:00Z`).getUTCDay() + 6) % 7].slice(0, 1), n: x.n, tone: i === 0 && x.n ? 'warn' : 'd', title: `${shortDay(x.date)}: ${x.n}` }))]} />
                  </Tile>
                  <Tile label="Sent back" info="Work the reviewer sent back with what to change. Start it again, then submit — the bar is which round each one came back on." value={k.sentBack}
                    sub={k.sentBack ? 'the reviewer’s notes are below' : 'nothing sent back'} onClick={() => nav('/tasks?view=board')}>
                    <Segments legend={3} parts={[1, 2, 3].map((r) => ({ key: `r${r}`, label: r === 3 ? 'Round 3+' : `Round ${r}`, n: d.sentBack.filter((x) => (r === 3 ? (x.round || 1) >= 3 : (x.round || 1) === r)).length, tone: r === 1 ? 'warn' : 'bad' }))} />
                  </Tile>
                  <Tile label="With the reviewer" info="Rounds you handed in that are waiting for a decision — the bars are how long each has waited." value={k.waiting}
                    sub={k.waiting ? `oldest ${ago(d.waiting[0].at)}` : 'nothing waiting'}>
                    {d.waiting.length ? <Bars max={3} unit=" h" rows={d.waiting.map((x) => ({ key: x.id, label: x.task.code || x.task.title, n: Math.round(x.waitedHours), tone: x.waitedHours > 48 ? 'warn' : '' }))} /> : <Columns height={40} cols={[0, 0, 0, 0, 0].map((n, i) => ({ key: i, label: '', n }))} />}
                  </Tile>
                  <Tile label="Date requests" info="Due dates you asked to move: still waiting, accepted or declined." value={k.dateOpen}
                    sub={d.dateRequests.length > k.dateOpen ? `${d.dateRequests.length - k.dateOpen} answered recently` : k.dateOpen ? 'waiting for an answer' : 'none open'}>
                    <Segments legend={3} parts={[{ key: 'open', label: 'Waiting', n: k.dateOpen, tone: 'warn' }, { key: 'ok', label: 'Accepted', n: d.dateRequests.filter((x) => x.state === 'accepted').length, tone: 'ok' }, { key: 'no', label: 'Declined', n: d.dateRequests.filter((x) => x.state === 'declined').length, tone: 'bad' }]} />
                  </Tile>
                  <Tile label="Hours this week" info="Hours you logged this week, Monday to Sunday — one column a day." value={hText(d.hours.total).replace(' h', '')} unit="h"
                    sub={d.hours.total ? `${hText(d.hours.byDay[todayIx] || 0)} today` : 'nothing logged yet'} onClick={() => nav('/hours')}>
                    <Columns height={40} cols={d.hours.byDay.map((n, i) => ({ key: d.hours.days[i], label: DOW[i].slice(0, 1), n, tone: i === todayIx ? 'ok' : 'd', title: `${DOW[i]} ${shortDay(d.hours.days[i])}: ${hText(n)}` }))} />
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
