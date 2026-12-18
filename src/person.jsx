/* The person dialog (11 Dec 2026) — QLabs v4 §21: a person opens something useful. For a reviewer,
   any freelancer's name opens it: actions first (email, chat on Teams, copy the address), then their
   open work here (late first), hours over the last four weeks, how often their work was approved
   first time, and their recent rounds. Reads GET /console/people/:extId/summary — only the work on
   the caller's own projects. Freelancers see names as plain text. */
import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { Badge, Empty, I, Modal, Skel, useToast } from './kit/ui.jsx';
import { Columns, Ring } from './kit/viz.jsx';
import { ACCESS, initialsOf } from './parts.jsx';
import { DECISION } from './review.jsx';
import { STATUS_OF, shortDay, dueWord } from './taskModel.js';

const Ctx = createContext(null);
export const usePerson = () => useContext(Ctx);

export function PersonProvider({ enabled, children }) {
  const [who, setWho] = useState(null);       // { id, name }
  return (
    <Ctx.Provider value={enabled ? setWho : null}>
      {children}
      {who && <PersonDialog id={who.id} name={who.name} onClose={() => setWho(null)} />}
    </Ctx.Provider>
  );
}

/* a name that opens the dialog (plain text where the caller cannot open it) */
export function PersonName({ id, name, className = '' }) {
  const open = usePerson();
  if (!open || !id || !/^EXT-/i.test(String(id))) return <b className={className}>{name}</b>;
  return (
    <button type="button" className={`cc-pname ${className}`} onClick={(e) => { e.stopPropagation(); open({ id, name }); }} title={`Open ${name}`}>
      {name}
    </button>
  );
}

function PersonDialog({ id, name, onClose }) {
  const nav = useNavigate();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/console/people/${encodeURIComponent(id)}/summary`).then(setD).catch((e) => setErr(e.message)); }, [id]);
  const p = d?.person;
  const go = (to) => { onClose(); nav(to); };
  const copy = async () => { try { await navigator.clipboard.writeText(p.email); toast('Address copied', { tone: 'success' }); } catch { toast(p.email, { tone: 'info' }); } };
  return (
    <Modal eyebrow={id} title={p?.name || name} size="md" onClose={onClose} cancelLabel="Close"
      sub={p ? [p.track, p.agency].filter(Boolean).join(' · ') || 'Freelancer' : ''}>
      {err ? <Empty icon={I.alert} title="Could not open this person" hint={err} />
        : !d ? <div className="cc-rd-skel"><Skel h={32} /><Skel h={90} /><Skel h={120} /></div>
          : (
            <div className="cc-person-d">
              <div className="cc-pd-acts">
                <span className="cc-av lg">{initialsOf(p.name)}</span>
                <Badge tone={ACCESS[p.access]?.tone || 'b-m'}>{ACCESS[p.access]?.label || p.access}</Badge>
                <span className="cc-pd-btns">
                  {p.email && <a className="n-btn sm ghost" href={`mailto:${p.email}`}>{I.mail}Email</a>}
                  {p.email && <a className="n-btn sm ghost" href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(p.email)}`} target="_blank" rel="noreferrer">{I.feedback}Chat on Teams</a>}
                  {p.email && <button type="button" className="n-btn sm ghost" onClick={copy}>{I.copy}Copy email</button>}
                </span>
              </div>
              <div className="cc-pd-band">
                <div className="cc-pd-tile"><span>Open here</span><b className="mono">{d.open.length}</b><small>{d.late ? `${d.late} late` : 'none late'}</small></div>
                <div className="cc-pd-tile"><span>Hours · 4 weeks</span><b className="mono">{d.hours.total}<small> h</small></b>
                  <Columns height={34} cols={d.hours.weeks.map((w, i) => ({ key: w.monday, label: i === 3 ? 'Now' : shortDay(w.monday).slice(0, 6), n: w.hours, tone: i === 3 ? 'ok' : 'd', title: `Week of ${shortDay(w.monday)}: ${w.hours} h` }))} /></div>
                <div className="cc-pd-tile cc-pd-ring"><span>First time</span>
                  <Ring part={d.firstTime} whole={d.done} size={84} tone="ok"><b className="mono">{d.done ? Math.round((d.firstTime / d.done) * 100) : 0}%</b></Ring>
                  <small>{d.firstTime} of {d.done} done</small></div>
              </div>
              <section>
                <div className="cc-rd-h">Open work on your projects</div>
                {!d.open.length ? <p className="n-cs">Nothing open on your projects.</p> : (
                  <ul className="cc-tlist">
                    {d.open.map((t) => (
                      <li key={t.id}>
                        <button type="button" className={`cc-trow${t.overdue ? ' late' : ''}`} onClick={() => go(`/tasks/${t.id}`)}>
                          <span className="mono cc-code">{t.code}</span>
                          <span className="cc-trow-t"><b>{t.title}</b><small>{t.project?.name}</small></span>
                          <Badge tone={STATUS_OF[t.status].tone}>{STATUS_OF[t.status].label}</Badge>
                          <span className={`mono cc-due${t.overdue ? ' late' : ''}`}>{t.dueDate ? dueWord(t.dueDate, t.status) : 'no due date'}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {d.recent.length > 0 && (
                <section>
                  <div className="cc-rd-h">Recent rounds</div>
                  <ul className="cc-pd-rounds">
                    {d.recent.map((s) => (
                      <li key={s.id}>
                        <button type="button" className="cc-pact-t" onClick={() => go(`/tasks/${s.task.id}`)}><span className="mono">{s.task.code}</span> {s.task.title} · round {s.round}</button>
                        <Badge tone={DECISION[s.decision]?.tone || 'b-m'}>{DECISION[s.decision]?.label || s.decision}</Badge>
                        <time className="mono n-cs">{shortDay(String(s.at).slice(0, 10))}</time>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <div className="cc-reader-acts">
                <button type="button" className="n-btn sm" onClick={() => go(`/tasks?view=table&assignee=${encodeURIComponent(id)}`)}>{I.desk}All their tasks</button>
                <button type="button" className="n-btn sm ghost" onClick={() => go(`/hours?person=${encodeURIComponent(id)}`)}>{I.clock}Their hours</button>
                <button type="button" className="n-btn sm ghost" onClick={() => go(`/people/${encodeURIComponent(id)}/journey`)}>{I.sched}Their journey</button>
              </div>
            </div>
          )}
    </Modal>
  );
}
