/* Inbox (11 Dec 2026: Reviews folded in) — everything that reaches you, in three views:
     Needs you  what waits on you, with the action that clears it — the review desk lives here
                (QLabs v4 §22: a Needs-you list beats a KPI). The rail badge counts this list.
     Updates    the notices: assigned, taken off, mentioned, moved, decided — grouped by day.
     Decided    (reviewers) the last decisions on your projects: submissions and date requests.
   Old /reviews links redirect here (main.jsx). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, Empty, HeaderActions, HeaderSlotProvider, I, ModuleSwitch, PageHeader, useToast } from '../kit/ui.jsx';
import { Band, Bars, Ring, Tile } from '../kit/viz.jsx';
import { dayText, initialsOf } from '../parts.jsx';
import { InboxSkel, HomeSkel } from './skeletons.jsx';
import { PushControl } from '../push.jsx';
import { NEED, NeedsList, useNeeds, waitedH } from '../needs.jsx';
import { DECISION, DATE_STATE } from '../review.jsx';
import { shortDay } from '../taskModel.js';
const KIND = { assigned: 'Assigned', unassigned: 'Taken off', mentioned: 'Mentioned', status: 'Moved', submitted: 'Submitted', approved: 'Approved', revision: 'Sent back', withdrawn: 'Withdrawn', date_request: 'Date asked', date_decided: 'Date decided', due: 'Due soon', overdue: 'Late' };
const dayHead = (d) => {
  const x = new Date(d); const t = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(x, t)) return 'Today';
  if (same(x, new Date(t.getTime() - 86400000))) return 'Yesterday';
  return x.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
};

function Updates() {
  const nav = useNavigate();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [only, setOnly] = useState(false);
  const load = useCallback(() => api(`/console/inbox?limit=200${only ? '&unread=1' : ''}`).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message)), [only]);
  useEffect(() => { load(); }, [load]);
  const mark = async (id) => {
    try { await api(`/console/inbox/${id}/read`, { method: 'POST' }); window.dispatchEvent(new Event('cc:inbox')); await load(); }
    catch (e) { toast(e.message, { tone: 'error' }); }
  };
  const open = async (n) => { if (!n.read) await mark(n.id); if (n.taskId) nav(`/tasks/${n.taskId}`); };
  const groups = useMemo(() => {
    const m = new Map();
    (d?.items || []).forEach((n) => { const h = dayHead(n.at); if (!m.has(h)) m.set(h, []); m.get(h).push(n); });
    return [...m.entries()];
  }, [d]);
  return (
      <>
        <HeaderActions>
          <div className="cc-hfilters">
            <div className="n-seg" role="group" aria-label="Which notices">
              <button type="button" className={!only ? 'on' : ''} onClick={() => setOnly(false)}>All</button>
              <button type="button" className={only ? 'on' : ''} onClick={() => setOnly(true)}>Unread{d?.unread ? ` · ${d.unread}` : ''}</button>
            </div>
            <button type="button" className="n-btn ghost" disabled={!d?.unread} onClick={() => mark('all')}>{I.check}Mark all read</button>
            <PushControl compact />
          </div>
        </HeaderActions>
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read your inbox" hint={err} /></div>
          : d === null ? <InboxSkel />
            : !d.items.length ? <div className="n-card"><Empty icon={I.inbox} title={only ? 'Nothing unread' : 'No notices yet'} hint="When someone assigns you work, mentions you or moves one of your tasks, it shows here." /></div>
              : (
                <div className="cc-stack">
                  {groups.map(([h, list]) => (
                    <section key={h} className="n-card cc-inbox" aria-label={h}>
                      <div className="cc-sec">{h}</div>
                      <ul>
                        {list.map((n) => (
                          <li key={n.id} className={n.read ? '' : 'unread'}>
                            <button type="button" className="cc-inbox-i" onClick={() => open(n)}>
                              <span className="cc-av sm">{initialsOf(n.actor)}</span>
                              <span className="cc-inbox-t"><b>{n.text}</b><small><span className="cc-chip">{KIND[n.kind]}</span> <span className="mono">{n.code}</span> {n.title}</small></span>
                              <time className="mono">{new Date(n.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
                              {!n.read && <i className="cc-unread" aria-label="Unread" />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
      </>
  );
}

const hrs = (h) => (h < 24 ? `${Math.round(h)} h` : `${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? '' : 's'}`);
const byAge = (list) => [
  { key: 'h24', label: 'Under a day', n: list.filter((x) => waitedH(x.at) < 24).length },
  { key: 'd2', label: '1–2 days', n: list.filter((x) => waitedH(x.at) >= 24 && waitedH(x.at) < 48).length },
  { key: 'more', label: 'Over 2 days', n: list.filter((x) => waitedH(x.at) >= 48).length, tone: 'warn' },
];

/* Needs you — a band of answers, then the list, grouped by what it needs */
function Needs({ manages, kind }) {
  const { d, err } = useNeeds();
  const [rep, setRep] = useState(null);
  useEffect(() => { if (manages) api('/console/reports').then(setRep).catch(() => setRep({})); }, [manages]);
  const items = (d?.items || []).filter((x) => !kind || x.kind === kind);
  const all = d?.items || [];
  const of = (k) => all.filter((x) => x.kind === k);
  if (err) return <div className="n-card"><Empty icon={I.alert} title="Could not read what needs you" hint={err} /></div>;
  if (!d) return <HomeSkel tiles={4} />;
  const rv = rep?.revisions;
  const rq = rep?.review;
  return (
    <div className="cc-stack">
      {manages ? (
        <Band cols={4}>
          <Tile label="Waiting for review" info="Work handed in on your projects, by how long it has waited. Approve it or send it back from the list below." value={of('review').length}
            sub={of('review').length ? `oldest ${hrs(Math.max(...of('review').map((x) => waitedH(x.at))))}` : 'nothing waiting'}>
            <Bars rows={byAge(of('review'))} max={3} />
          </Tile>
          <Tile label="Date requests" info="Freelancers asking to move a due date, by how long they have waited." value={of('date').length} sub={of('date').length ? 'move it or keep it below' : 'none open'}>
            <Bars rows={byAge(of('date'))} max={3} />
          </Tile>
          <Tile label="First time" info={`Tasks approved without being sent back, of those completed since ${rep?.from ? dayText(rep.from) : 'the report window began'}.`} value={rv ? `${rv.tasks ? Math.round((rv.firstTime / rv.tasks) * 100) : 0}` : '…'} unit={rv ? '%' : ''}
            sub={rv ? `${rv.firstTime} of ${rv.tasks} approved first time` : 'reading…'}>
            {rv && <div className="cc-ringrow"><Ring part={rv.firstTime} whole={rv.tasks} size={118} tone="ok"><b className="mono">{rv.firstTime}</b><small>first time</small></Ring>
              <ul className="cc-ringkey">{rv.dist.map((x, i) => <li key={x.key}><i className={i === 0 ? 't-ok' : i === 1 ? 't-warn' : 't-bad'} />{x.label} <b className="mono">{x.n}</b></li>)}</ul></div>}
          </Tile>
          <Tile label="Time in review" info="How long work waited for a decision — the median, and how the decided rounds spread." value={rq ? rq.medianHours : '…'} unit={rq ? ' h' : ''}
            sub={rq ? `median · slowest tenth ${hrs(rq.p90Hours || 0)}` : 'reading…'}>
            {rq && <Bars rows={rq.buckets.filter((b) => b.n).map((b) => ({ key: b.key, label: b.label, n: b.n, tone: /d3|d7|more/.test(b.key) ? 'warn' : '' }))} max={4} />}
          </Tile>
        </Band>
      ) : (
        <Band cols={3}>
          <Tile label="Sent back" info="Work a reviewer sent back, with what to change." value={of('sentback').length} sub={of('sentback').length ? 'start it again, then submit' : 'nothing sent back'}>
            <Bars rows={of('sentback').map((x) => ({ key: x.key, label: x.task.code, n: x.round || 1, tone: 'warn' }))} max={3} />
          </Tile>
          <Tile label="Late" info="Your tasks past their due date and not handed in." value={of('late').length} sub={of('late').length ? 'oldest first below' : 'nothing late'}>
            <Bars rows={of('late').map((x) => ({ key: x.key, label: x.task.code, n: x.days, tone: 'bad' }))} max={3} unit="d" />
          </Tile>
          <Tile label="Due today" info="Your tasks due today and not handed in." value={of('today').length} sub={of('mention').length ? `${of('mention').length} mention${of('mention').length === 1 ? '' : 's'} too` : 'and no mentions'}>
            <Bars rows={of('today').map((x) => ({ key: x.key, label: x.task.code, n: 1 }))} max={3} />
          </Tile>
        </Band>
      )}
      <div className="n-card cc-needs-card">
        <NeedsList items={items} grouped pickable={manages}
          empty={<Empty icon={I.check} title={kind ? `Nothing here: ${NEED[kind]?.group.toLowerCase()}` : 'Nothing needs you'} hint={manages ? 'Reviews, date requests, late work and unassigned tasks on your projects show here as they come in.' : 'Work sent back, late or due today, and mentions show here.'} />} />
      </div>
    </div>
  );
}

/* Decided — the last decisions on your projects, newest first */
function Decided() {
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    Promise.all([api('/console/reviews?tab=submissions&state=all'), api('/console/reviews?tab=dates&state=all')])
      .then(([s, dd]) => setRows([
        ...s.items.filter((x) => x.decision !== 'pending').map((x) => ({ id: `s-${x.id}`, kind: 'Submission', what: `Round ${x.round}`, state: DECISION[x.decision] || { label: x.decision, tone: 'b-m' }, by: x.by.name, decidedBy: x.decidedBy?.name || '', at: x.decidedAt, reason: x.reason, task: x.task })),
        ...dd.items.filter((x) => x.state !== 'open').map((x) => ({ id: `d-${x.id}`, kind: 'Due date', what: `${x.from ? shortDay(x.from) : 'no date'} → ${shortDay(x.to)}`, state: DATE_STATE[x.state] || { label: x.state, tone: 'b-m' }, by: x.by.name, decidedBy: x.decidedBy?.name || '', at: x.decidedAt, reason: x.decisionReason, task: x.task })),
      ].sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))))
      .catch((e) => setErr(e.message));
  }, []);
  if (err) return <div className="n-card"><Empty icon={I.alert} title="Could not read the decisions" hint={err} /></div>;
  if (!rows) return <InboxSkel />;
  const columns = [
    { key: 'code', label: 'Task', value: (r) => r.task.code, render: (r) => <span className="cc-tt"><span className="mono cc-code">{r.task.code}</span><b>{r.task.title}</b></span> },
    { key: 'kind', label: 'What', render: (r) => <span className="cc-nowrap">{r.kind} · <span className="mono">{r.what}</span></span> },
    { key: 'state', label: 'Decision', value: (r) => r.state.label, render: (r) => <Badge tone={r.state.tone}>{r.state.label}</Badge> },
    { key: 'by', label: 'From' },
    { key: 'decidedBy', label: 'Decided by' },
    { key: 'at', label: 'When', value: (r) => r.at || '', render: (r) => <span className="mono">{r.at ? dayText(r.at) : '—'}</span> },
    { key: 'reason', label: 'Note', render: (r) => <span className="cc-clip">{r.reason || ''}</span> },
  ];
  return rows.length ? (
    <DataTable viewKey="cc:decided" rows={rows} rowId={(r) => r.id} columns={columns} searchKeys={['by', 'decidedBy', 'reason']}
      filters={[{ key: 'kind', label: 'What', column: 'kind', options: ['Submission', 'Due date'] }, { key: 'by', label: 'From', column: 'by', options: [...new Set(rows.map((r) => r.by))].sort() }]}
      initialSort={{ key: 'at', dir: 'desc' }} pageSize={25} onRowClick={(r) => nav(`/tasks/${r.task.id}`)} minWidth={860} />
  ) : <div className="n-card"><Empty icon={I.check} title="No decisions yet" hint="Approvals, send-backs and due-date answers on your projects show here." /></div>;
}

export default function Inbox({ me }) {
  const manages = me?.consoleRole === 'admin' || me?.consoleRole === 'manager';
  const [sp, setSp] = useSearchParams();
  const VIEWS = [
    { value: 'needs', label: 'Needs you', sub: 'What waits on you, with the action that clears it', icon: I.alert },
    { value: 'updates', label: 'Updates', sub: 'Notices: assigned, mentioned, moved, decided', icon: I.bell },
    ...(manages ? [{ value: 'decided', label: 'Decided', sub: 'The last decisions on your projects', icon: I.check }] : []),
  ];
  const view = VIEWS.some((v) => v.value === sp.get('view')) ? sp.get('view') : 'needs';
  const kind = NEED[sp.get('kind')] ? sp.get('kind') : '';
  const setView = (v) => { const n = new URLSearchParams(); if (v !== 'needs') n.set('view', v); setSp(n, { replace: true }); };
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={<ModuleSwitch label="Show" options={VIEWS} value={view} onChange={setView} />}
          why={manages
            ? 'Needs you is your desk: work to review, date requests, late and unassigned tasks on your projects, oldest first — each with the action that clears it. Updates are the notices; Decided is what was settled.'
            : 'Needs you is what waits on you: work sent back, late or due today, and mentions. Updates are the notices about your tasks.'} />
        {view === 'needs' && kind && (
          <HeaderActions><button type="button" className="n-btn ghost" onClick={() => setSp(new URLSearchParams(), { replace: true })}>{I.close}Only: {NEED[kind].group}</button></HeaderActions>
        )}
        {view === 'needs' ? <Needs manages={manages} kind={kind} /> : view === 'decided' && manages ? <Decided /> : <Updates />}
      </div>
    </HeaderSlotProvider>
  );
}
