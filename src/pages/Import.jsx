/* Settings → Import (Phase 6, admins) — moving TaskUpCard's work across. The order is the
   point, so it is numbered: export there, check the dry run here, decide what it asks, move.
   Every choice re-runs the dry run on the server (which writes nothing) so the numbers on
   screen are always the server's. The move is one action with one undo. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, apiForm, undo } from '../api.js';
import { Badge, Empty, I, Select, Toggle, useToast } from '../kit/ui.jsx';
import { Band, Tile } from '../kit/viz.jsx';
import { ImportSkel } from './skeletons.jsx';

const n = (v) => Number(v || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 });
const plural = (k, one, many = `${one}s`) => `${n(k)} ${Number(k) === 1 ? one : many}`;
const mb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const STATUS = { open: 'Open', in_progress: 'In progress', submitted: 'Submitted', revision: 'Revision needed', completed: 'Completed', cancelled: 'Cancelled' };
const STATE = {
  needs: { tone: 'b-y', label: 'Needs a decision' }, matched: { tone: 'b-g', label: 'Found' }, ready: { tone: 'b-g', label: 'Ready' },
  skip: { tone: 'b-m', label: 'Skipped' }, unused: { tone: 'b-m', label: 'Nothing to move' }, empty: { tone: 'b-m', label: 'No tasks' },
};
const ROLE = { super_admin: 'Super admin', project_manager: 'Project manager', freelancer: 'Freelancer' };
const KIND = { programme: 'Programme', engagement: 'Engagement', code: 'Code' };

export default function Import() {
  const toast = useToast();
  const nav = useNavigate();
  const pickRef = useRef(null);
  const [file, setFile] = useState(null);
  const [choices, setChoices] = useState({ projects: {}, people: {}, leaveOut: { cancelled: true, archived: false } });
  const [plan, setPlan] = useState(null);
  const [err, setErr] = useState('');
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [linkable, setLinkable] = useState([]);
  const seq = useRef(0);

  useEffect(() => { api('/console/projects/linkable').then((x) => setLinkable(Array.isArray(x) ? x : (x.items || x.projects || []))).catch(() => {}); }, []);

  /* the dry run — the server's plan for this file and these choices; writes nothing */
  const check = useCallback(async (f, c) => {
    if (!f) return;
    const my = ++seq.current;
    setChecking(true);
    try {
      const fd = new FormData();
      fd.append('export', f, f.name);
      fd.append('dryRun', 'true');
      fd.append('choices', JSON.stringify(c));
      const x = await apiForm('/console/import', fd, { read: true });
      if (my === seq.current) { setPlan(x.plan); setErr(''); }
    } catch (e) { if (my === seq.current) { setErr(e.message); setPlan(null); } }
    if (my === seq.current) setChecking(false);
  }, []);
  useEffect(() => { const t = setTimeout(() => check(file, choices), plan ? 250 : 0); return () => clearTimeout(t); }, [file, choices]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (f) => { if (!f) return; setFile(f); setPlan(null); setErr(''); setDone(null); setChoices({ projects: {}, people: {}, leaveOut: { cancelled: true, archived: false } }); };
  const setProject = (id, v) => setChoices((c) => {
    const projects = { ...c.projects };
    if (!v) delete projects[id]; else if (v === 'skip') projects[id] = { skip: true };
    else { const [kind, ...rest] = v.split('|'); projects[id] = { kind, refId: rest.join('|') }; }
    return { ...c, projects };
  });
  const setPerson = (id, v) => setChoices((c) => {
    const people = { ...c.people };
    if (!v) delete people[id]; else if (v === 'skip') people[id] = { skip: true }; else people[id] = { to: v };
    return { ...c, people };
  });
  const setLeave = (k, v) => setChoices((c) => ({ ...c, leaveOut: { ...c.leaveOut, [k]: v } }));

  const move = async () => {
    if (busy || !plan?.ready) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('export', file, file.name);
      fd.append('dryRun', 'false');
      fd.append('choices', JSON.stringify(choices));
      const r = await apiForm('/console/import', fd);
      setDone({ ...r, undoId: r.__undo || '' });
      toast(`Moved ${plural(r.moved.tasks, 'task')} from TaskUpCard`, { tone: 'success' });
      window.dispatchEvent(new Event('cc:changed'));
      check(file, choices);
    } catch (e) {
      toast(e.message, { tone: 'error' });
      if (e.data?.plan) setPlan(e.data.plan);
    }
    setBusy(false);
  };
  const putBack = async () => {
    if (busy || !done?.undoId) return;
    setBusy(true);
    try { await undo(done.undoId); toast('Put back — the moved work is gone again', { tone: 'success' }); setDone(null); window.dispatchEvent(new Event('cc:changed')); check(file, choices); }
    catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy(false);
  };

  const projOptions = useMemo(() => linkable.map((p) => ({ value: `${p.kind}|${p.refId}`, label: p.name, sub: [KIND[p.kind], p.code || p.deliveryId, p.client, p.linked ? 'already a project' : ''].filter(Boolean).join(' · ') })), [linkable]);
  const needs = plan ? plan.projects.filter((p) => p.state === 'needs').length + plan.people.filter((p) => p.state === 'needs' || p.error).length : 0;

  return (
    <div className="cc-imp">
      <ol className="cc-imp-steps" aria-label="How the move works">
        <li className={file ? 'done' : 'on'}><b>Export from TaskUpCard</b><span>Run the exporter (tools/taskupcard-export in the Command Console repository). It only reads, and writes one file.</span></li>
        <li className={plan ? 'done' : file ? 'on' : ''}><b>Check the dry run</b><span>Choose the file. Nothing is written until you move it.</span></li>
        <li className={plan && !plan.ready && !done ? 'on' : plan?.ready || done ? 'done' : ''}><b>Decide what it asks</b><span>Where each project’s tasks go; who unmatched people are.</span></li>
        <li className={done ? 'done' : plan?.ready ? 'on' : ''}><b>Move</b><span>One action. Undo puts it all back.</span></li>
      </ol>

      <section className="n-card" aria-label="Export file">
        <div className="cc-imp-file">
          <span className="cc-drop-ic" aria-hidden="true">{I.doc}</span>
          <div className="cc-imp-file-t">
            {file ? <><b className="mono">{file.name}</b><small className="n-cs">{mb(file.size)}{plan?.source?.exportedAt ? ` · exported ${new Date(plan.source.exportedAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}{plan?.source?.host ? ` · from ${plan.source.host}` : ''}</small></>
              : <><b>No export chosen</b><small className="n-cs">The file holds names and emails — keep it on your machine and delete it after the move.</small></>}
          </div>
          <input ref={pickRef} type="file" accept="application/json,.json" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
          <button type="button" className={`n-btn${file ? ' ghost' : ''}`} onClick={() => pickRef.current?.click()} disabled={busy}>{file ? 'Choose another file' : 'Choose the export file'}</button>
        </div>
      </section>

      {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read that export" hint={err} /></div>
        : file && !plan ? <ImportSkel />
          : plan && (
            <>
              <Band cols={4}>
                <Tile label="Tasks to move" info="Tasks that move with this file and these choices. Already-moved tasks are never moved twice." value={n(plan.tasks.move)}
                  sub={`${n(plan.source.tasks)} in TaskUpCard${plan.tasks.already ? ` · ${n(plan.tasks.already)} already here` : ''}`} />
                <Tile label="Comments" info="Comments on the moving tasks, plus new ones on tasks moved before." value={n(plan.comments.move)}
                  sub={plan.comments.replies ? `${plural(plan.comments.replies, 'reply', 'replies')} become ordinary comments` : 'kept in time order'} />
                <Tile label="Hours" info="Logged hours that move, rounded to the quarter hour." value={n(plan.hours.total)} unit=" h"
                  sub={`${plural(plan.hours.move, 'entry', 'entries')}${plan.hours.rounded ? ` · ${n(plan.hours.rounded)} rounded` : ''}`} />
                <Tile label="Needs a decision" info="Projects without a destination and people who were not found." value={n(needs)} tone={needs ? 'warn' : ''}
                  sub={needs ? 'below — projects first, then people' : 'nothing left to decide'} />
              </Band>
              {checking && <p className="cc-note mono" aria-live="polite">Checking again…</p>}

              <section className="n-card" aria-label="Projects">
                <div className="cc-sec">Projects <small className="n-cs">— where each one’s tasks go</small></div>
                <div className="cc-mx-wrap">
                  <table className="n-tbl cc-imp-tbl">
                    <thead><tr><th>In TaskUpCard</th><th className="num">Tasks</th><th>Moves into</th><th>State</th></tr></thead>
                    <tbody>
                      {plan.projects.map((p) => {
                        const c = choices.projects[p.oldId];
                        const value = c?.skip ? 'skip' : c?.kind ? `${c.kind}|${c.refId}` : '';
                        const sugg = (p.suggestions || []).map((s) => ({ value: `${s.kind}|${s.refId}`, label: s.name, sub: ['Suggested', KIND[s.kind], s.code, s.client, s.linked ? 'already a project' : ''].filter(Boolean).join(' · ') }));
                        /* the current choice always has its own option, or the picker shows its placeholder */
                        if (p.choice && !p.choice.skip && !sugg.some((s) => s.value === `${p.choice.kind}|${p.choice.refId}`)) {
                          sugg.unshift({ value: `${p.choice.kind}|${p.choice.refId}`, label: p.choice.name, sub: [KIND[p.choice.kind], p.choice.code, p.choice.client].filter(Boolean).join(' · ') });
                        }
                        const seen = new Set(sugg.map((s) => s.value));
                        const opts = [{ value: 'skip', label: 'Skip — leave its tasks behind' }, ...sugg, ...projOptions.filter((o) => !seen.has(o.value))];
                        return (
                          <tr key={p.oldId}>
                            <td><b>{p.name}</b><small className="n-cs mono"> {p.code}{p.status ? ` · ${p.status.replace('_', ' ')}` : ''}</small></td>
                            <td className="num mono">{n(p.tasks)}</td>
                            <td>
                              {p.state === 'empty' ? <span className="n-cs">Nothing to move</span> : (
                                <>
                                  <Select value={value} onChange={(v) => setProject(p.oldId, v)} options={opts} placeholder="Choose a programme, engagement or code" minWidth={280} searchMin={4} />
                                  {p.choice && !p.choice.skip && <small className="n-cs cc-imp-sub">{p.choice.existing ? `Joins the existing project${p.choice.active === false ? ' (switched off)' : ''}` : 'Becomes a new project'}</small>}
                                  {p.error && <p className="cc-warn-t">{p.error}</p>}
                                </>
                              )}
                            </td>
                            <td><Badge tone={STATE[p.state]?.tone}>{STATE[p.state]?.label}</Badge></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="cc-imp-opts">
                  <Toggle checked={choices.leaveOut.cancelled} onChange={(v) => setLeave('cancelled', v)} label="Leave out cancelled tasks" hint={`${plural(plan.tasks.leftOut.cancelled, 'cancelled task')} ${choices.leaveOut.cancelled ? 'stay' : 'would stay'} behind.`} />
                  <Toggle checked={choices.leaveOut.archived} onChange={(v) => setLeave('archived', v)} label="Leave out archived tasks" hint="Off: archived tasks move and stay archived." />
                </div>
              </section>

              <section className="n-card" aria-label="People">
                <div className="cc-sec">People <small className="n-cs">— staff matched to their accounts and freelancers to external trainers, by email</small></div>
                <div className="cc-mx-wrap">
                  <table className="n-tbl cc-imp-tbl">
                    <thead><tr><th>In TaskUpCard</th><th>Their work</th><th>Here</th><th>State</th></tr></thead>
                    <tbody>
                      {plan.people.map((p) => {
                        const c = choices.people[p.oldId];
                        const pool = p.kind === 'freelancer' ? plan.candidates?.freelancers || [] : plan.candidates?.staff || [];
                        const opts = [{ value: 'skip', label: 'Skip', sub: 'Comments stay under their old name; assignments, watching and hours are left out' },
                          ...(p.match && !pool.some((x) => x.id === p.match.id) ? [{ value: p.match.id, label: p.match.name, sub: p.match.id }] : []),
                          ...pool.map((x) => ({ value: x.id, label: x.name, sub: `${x.id}${x.status && x.status !== 'active' ? ` · ${x.status}` : ''}` }))];
                        const work = [p.refs.assigned && plural(p.refs.assigned, 'assignment'), p.refs.comments && plural(p.refs.comments, 'comment'), p.refs.hours && plural(p.refs.hours, 'time entry', 'time entries'), p.refs.watching && `watches ${n(p.refs.watching)}`, p.refs.created && `created ${n(p.refs.created)}`].filter(Boolean);
                        const picking = p.state === 'needs' || p.error || (c && !c.skip && p.match?.how === 'chosen') || c?.skip;
                        return (
                          <tr key={p.oldId}>
                            <td><b>{p.name}</b><small className="n-cs"> {ROLE[p.oldRole] || p.oldRole}{p.oldStatus && p.oldStatus !== 'active' ? ` · ${p.oldStatus}` : ''}</small><div className="n-cs mono">{p.email}</div></td>
                            <td className="n-cs">{work.length ? work.join(' · ') : '—'}</td>
                            <td>
                              {p.match && !picking ? <span><b>{p.match.name}</b> <small className="n-cs mono">{p.match.id}</small></span>
                                : p.state === 'unused' ? <span className="n-cs">Nothing of theirs moves</span>
                                  : <Select value={c?.skip ? 'skip' : c?.to || ''} onChange={(v) => setPerson(p.oldId, v)} options={opts} placeholder={p.kind === 'freelancer' ? 'Match to an external trainer, or skip' : 'Match to a staff account, or skip'} minWidth={260} searchMin={4} />}
                              {p.error && <p className="cc-warn-t">{p.error}</p>}
                              {p.notes.map((t) => <small key={t} className="n-cs cc-imp-sub">{t}</small>)}
                            </td>
                            <td><Badge tone={STATE[p.error ? 'needs' : p.state]?.tone}>{STATE[p.error ? 'needs' : p.state]?.label}</Badge></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="n-card" aria-label="What moves">
                <div className="cc-sec">What moves, and how</div>
                <div className="cc-imp-grid">
                  <div>
                    <div className="cc-imp-h">Tasks by status here</div>
                    {Object.keys(plan.tasks.byStatus).length ? (
                      <ul className="cc-imp-list">{Object.entries(plan.tasks.byStatus).map(([k, v]) => <li key={k}><span>{STATUS[k] || k}</span><b className="mono">{n(v)}</b></li>)}</ul>
                    ) : <p className="n-cs">{plan.tasks.already ? `Nothing new — ${plural(plan.tasks.already, 'task')} from this file ${plan.tasks.already === 1 ? 'is' : 'are'} already here.` : 'Nothing yet — decide the projects above.'}</p>}
                    {plan.tasks.inReview > 0 && <p className="n-cs">{plural(plan.tasks.inReview, 'task')} waiting for review there {plan.tasks.inReview === 1 ? 'arrives' : 'arrive'} in Reviews with the round carried over.</p>}
                  </div>
                  <div>
                    <div className="cc-imp-h">With the tasks</div>
                    <ul className="cc-imp-list">
                      <li><span>Subtasks</span><b className="mono">{n(plan.subtasks)}</b></li>
                      <li><span>Checklist items</span><b className="mono">{n(plan.checklistItems)}</b></li>
                      <li><span>Watchers</span><b className="mono">{n(plan.watchers)}</b></li>
                      <li><span>Tags</span><b className="mono">{plan.tags.length ? plan.tags.join(', ') : '—'}</b></li>
                    </ul>
                  </div>
                  <div>
                    <div className="cc-imp-h">Not moved</div>
                    <ul className="cc-imp-list">
                      <li><span>Files (listed in the export)</span><b className="mono">{plan.attachments.count ? `${n(plan.attachments.count)} · ${mb(plan.attachments.bytes)}` : '—'}</b></li>
                      {plan.hours.skippedPerson > 0 && <li><span>Hours of skipped people</span><b className="mono">{n(plan.hours.skippedPerson)}</b></li>}
                      {plan.hours.tooLong > 0 && <li><span>Time entries over 24 h</span><b className="mono">{n(plan.hours.tooLong)}</b></li>}
                      <li><span>Notifications, activity, invitations, settings</span><b className="mono">{n((plan.skipped?.notifications || 0) + (plan.skipped?.activityLogs || 0) + (plan.skipped?.invitations || 0) + (plan.skipped?.appSettings || 0))}</b></li>
                    </ul>
                  </div>
                </div>
                {plan.attachments.count > 0 && <p className="n-cs">Files stay in TaskUpCard’s storage for now; the export keeps their list so they can follow once storage here is writable.</p>}
                {plan.warnings.length > 0 && <div className="n-note"><b>Worth knowing</b><ul>{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
              </section>

              {done ? (
                <section className="n-card cc-imp-done" aria-label="Moved">
                  <div>
                    <b>Moved {[plural(done.moved.tasks, 'task'), done.moved.comments && plural(done.moved.comments, 'comment'), done.moved.hours && plural(done.moved.hours, 'time entry', 'time entries')].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</b>
                    <small className="n-cs">{done.moved.projectsCreated ? `${plural(done.moved.projectsCreated, 'new project')} · ` : ''}{done.moved.projectsJoined ? `${plural(done.moved.projectsJoined, 'existing project')} joined · ` : ''}{done.codes.join(', ')}{done.moved.tasks > done.codes.length ? '…' : ''}. Nobody was notified.</small>
                  </div>
                  <div className="cc-set-row">
                    <button type="button" className="n-btn ghost" onClick={() => nav('/tasks')}>Open tasks</button>
                    {done.undoId && <button type="button" className="n-btn ghost" onClick={putBack} disabled={busy}>{busy ? 'Putting back…' : 'Undo the move'}</button>}
                  </div>
                </section>
              ) : (
                <div className="cc-imp-go">
                  {plan.blocking.length > 0
                    ? <div className="n-note"><b>Before moving</b><ul>{plan.blocking.map((b) => <li key={b}>{b}</li>)}</ul></div>
                    : !plan.ready ? <p className="n-cs">Nothing new to move{plan.tasks.already ? ` — ${plural(plan.tasks.already, 'task')} from this file ${plan.tasks.already === 1 ? 'is' : 'are'} already here` : ''}.</p>
                      : <p className="n-cs">{plan.undoable ? 'One action: Undo puts every moved record back, as long as nobody has changed them since.' : `This touches about ${n(plan.records)} records — more than Undo can hold (${n(plan.undoLimit)}). It can still be run again safely; it never doubles anything.`} Nobody is mailed or notified.</p>}
                  <button type="button" className="n-btn" onClick={move} disabled={!plan.ready || busy || checking}>
                    {busy ? 'Moving…' : `Move ${plural(plan.tasks.move, 'task')}${plan.comments.move ? `, ${plural(plan.comments.move, 'comment')}` : ''}${plan.hours.move ? ` and ${n(plan.hours.total)} h` : ''}`}
                  </button>
                </div>
              )}
            </>
          )}
      {!file && <div className="n-card"><Empty icon={I.doc} title="Choose the export to see the plan" hint="The dry run shows every task, person and project that would move, and what it needs from you. Nothing is written until you press Move." /></div>}
    </div>
  );
}
