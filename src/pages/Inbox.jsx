/* Inbox — a mailbox, after TVA's own (Karan, 11 Dec 2026: "Inbox should be a proper mailbox like
   UI from TVA"). The vendored kit/mailbox.css (`mlx-`, unedited) draws it: three columns that
   scroll on their own — where to look, the list, the thing itself.

     WHERE TO LOOK   Needs you (and each kind of it), Updates (unread, and each kind of notice),
                     Decided (reviewers), and this browser's notifications.
     THE LIST        one search box, the folder's name and count, a time range on Updates, rows
                     grouped by kind (Needs you) or by day (Updates).
     THE THING       a review opens the review desk in place (needs.jsx ReviewPane) — the round,
                     the brief, the checklist, earlier rounds, Approve / Send back; a date request
                     its Move it / Keep it; a notice its text and the task, marked read on opening.
   Keys: j / k move, / searches. Everything chosen is in the address, so a link reopens it.
   Old /reviews links land here (main.jsx). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, Empty, HeaderSlotProvider, I, PageHeader, useToast } from '../kit/ui.jsx';
import '../kit/mailbox.css';
import { dayText, initialsOf } from '../parts.jsx';
import { PushControl } from '../push.jsx';
import { NEED, ReviewPane, ago, fact, useNeeds } from '../needs.jsx';
import { DECISION, DATE_STATE, DateDecideDialog, DecideDialog } from '../review.jsx';
import TaskForm from '../taskForm.jsx';
import { STATUS_OF, shortDay, dueWord } from '../taskModel.js';

const KIND = { assigned: 'Assigned', unassigned: 'Taken off', mentioned: 'Mentioned', status: 'Moved', submitted: 'Submitted', approved: 'Approved', revision: 'Sent back', withdrawn: 'Withdrawn', date_request: 'Date asked', date_decided: 'Date decided', due: 'Due soon', overdue: 'Late' };
const RANGES = [{ id: '7d', label: '7d', days: 7 }, { id: '30d', label: '30d', days: 30 }, { id: 'all', label: 'All', days: 0 }];
const TONE = { review: 'warn', date: '', sentback: 'warn', late: 'bad', today: 'warn', unassigned: '', mention: '', answer: '' };
const dayHead = (d) => {
  const x = new Date(d); const t = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(x, t)) return 'Today';
  if (same(x, new Date(t.getTime() - 86400000))) return 'Yesterday';
  return x.toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short' });
};
const clock = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/* one folder in the sidebar — the kit's mailbox item */
function Folder({ label, icon, n, on, tone, small, dot, onClick, hint }) {
  return (
    <button type="button" className={`mlx-si${on ? ' on' : ''}${tone ? ` ${tone}` : ''}${small ? ' small' : ''}`} onClick={onClick} title={hint || label} aria-current={on ? 'true' : undefined}>
      <span className="mlx-si-ic">{dot ? <i /> : icon}</span>
      <span className="mlx-si-l">{label}</span>
      {n != null && n > 0 && <span className="mlx-si-n mono">{n > 999 ? `${Math.round(n / 100) / 10}k` : n}</span>}
    </button>
  );
}

export default function Inbox({ me }) {
  const nav = useNavigate();
  const toast = useToast();
  const manages = me?.consoleRole === 'admin' || me?.consoleRole === 'manager';
  const [sp, setSp] = useSearchParams();
  const view = ['needs', 'updates', 'decided', 'notify'].includes(sp.get('view')) && (sp.get('view') !== 'decided' || manages) ? sp.get('view') : 'needs';
  const kind = sp.get('kind') || '';
  const range = RANGES.some((r) => r.id === sp.get('range')) ? sp.get('range') : '30d';
  const openKey = sp.get('open') || '';
  const [q, setQ] = useState('');
  const set = (patch, keepOpen = false) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => { if (v) n.set(k, v); else n.delete(k); });
    if (!keepOpen && !('open' in patch)) n.delete('open');
    setSp(n, { replace: true });
  };
  const go = (v, k = '') => { setQ(''); set({ view: v === 'needs' ? '' : v, kind: k, range: v === 'updates' ? (sp.get('range') || '') : '' }); };

  /* the two feeds */
  const needs = useNeeds();
  const [ups, setUps] = useState(null);
  const [upErr, setUpErr] = useState('');
  const loadUps = useCallback(() => api('/console/inbox?limit=200').then((x) => { setUps(x); setUpErr(''); }).catch((e) => setUpErr(e.message)), []);
  useEffect(() => { loadUps(); const h = () => loadUps(); window.addEventListener('cc:inbox', h); window.addEventListener('cc:changed', h); return () => { window.removeEventListener('cc:inbox', h); window.removeEventListener('cc:changed', h); }; }, [loadUps]);

  const needItems = needs.d?.items || [];
  const upItems = ups?.items || [];
  const needKinds = Object.keys(NEED).filter((k) => needItems.some((x) => x.kind === k));
  const upKinds = Object.keys(KIND).filter((k) => upItems.some((x) => x.kind === k));

  /* the list for the folder, narrowed by the search box */
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const has = (...xs) => !t || xs.some((x) => String(x || '').toLowerCase().includes(t));
    if (view === 'needs') {
      return needItems.filter((x) => (!kind || x.kind === kind) && has(x.task?.code, x.task?.title, x.by, x.reason, x.note, x.task?.project?.name))
        .map((x) => ({ key: x.key, kind: 'need', x }));
    }
    if (view === 'updates') {
      const days = RANGES.find((r) => r.id === range).days;
      const since = days ? Date.now() - days * 86400000 : 0;
      return upItems.filter((n) => (kind === 'unread' ? !n.read : !kind || n.kind === kind) && new Date(n.at).getTime() >= since && has(n.text, n.code, n.title, n.actor))
        .map((n) => ({ key: `n-${n.id}`, kind: 'note', n }));
    }
    return [];
  }, [view, kind, range, q, needItems, upItems]);
  const groups = useMemo(() => {
    const m = new Map();
    rows.forEach((r) => {
      const h = r.kind === 'need' ? NEED[r.x.kind].group : dayHead(r.n.at);
      if (!m.has(h)) m.set(h, []);
      m.get(h).push(r);
    });
    return [...m.entries()];
  }, [rows]);
  const open = rows.find((r) => r.key === openKey) || null;
  const pick = (r) => set({ open: r ? r.key : '' }, true);

  /* opening a notice marks it read */
  useEffect(() => {
    if (open?.kind === 'note' && !open.n.read) {
      api(`/console/inbox/${open.n.id}/read`, { method: 'POST' }).then(() => { window.dispatchEvent(new Event('cc:inbox')); }).catch(() => {});
    }
  }, [open?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  /* keys: j / k move through the list, / finds — never while typing */
  const findRef = useRef(null);
  const listRef = useRef(null);
  useEffect(() => {
    const h = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('.n-modal')) return;
      const k = e.key;
      if (k === '/') { e.preventDefault(); findRef.current?.focus(); return; }
      if (k !== 'j' && k !== 'k') return;
      e.preventDefault();
      const i = rows.findIndex((r) => r.key === openKey);
      const next = rows[k === 'j' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1)];
      if (next) { pick(next); listRef.current?.querySelector(`[data-key="${next.key}"]`)?.scrollIntoView({ block: 'nearest' }); }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  });

  const [date, setDate] = useState(null);       // { x, accept }
  const [bulk, setBulk] = useState(null);       // { decision, items }
  const [newTask, setNewTask] = useState(false);
  const after = () => {                          // after a decision, open the next item in the list
    const i = rows.findIndex((r) => r.key === openKey);
    const next = rows[i + 1] || rows[i - 1];
    pick(next && next.key !== openKey ? next : null);
  };

  const title = view === 'needs' ? (kind ? NEED[kind]?.group || 'Needs you' : 'Needs you')
    : view === 'updates' ? (kind === 'unread' ? 'Unread' : kind ? KIND[kind] || 'Updates' : 'Updates')
      : view === 'decided' ? 'Decided' : 'This browser';
  const loading = view === 'needs' ? !needs.d && !needs.err : view === 'updates' ? !ups && !upErr : false;
  const listErr = view === 'needs' ? needs.err : view === 'updates' ? upErr : '';
  const reviewsShown = rows.filter((r) => r.kind === 'need' && r.x.kind === 'review').map((r) => ({ id: r.x.ref, task: r.x.task }));
  const paned = view === 'decided' || view === 'notify';

  return (
    <HeaderSlotProvider>
      <div className="n-page cc-mailpage">
        <PageHeader title="Inbox" why={manages
          ? 'Needs you is your desk: work to review, date requests, late and unassigned tasks on your projects — each opens here with the action that clears it. Updates are the notices; Decided is what was settled. Keys: j / k move, / searches.'
          : 'Needs you is what waits on you: work sent back, late or due today, and mentions. Updates are the notices about your tasks. Keys: j / k move, / searches.'} />
        <div className={`mlx${open ? ' reading' : ''}${paned ? ' paned' : ''}`} tabIndex={-1}>
          {/* ── 1. where to look ── */}
          <aside className="mlx-side" aria-label="Folders">
            {manages && <button type="button" className="mlx-new" onClick={() => setNewTask(true)}>{I.plus}New task</button>}
            <div className="mlx-sec">Inbox</div>
            <Folder label="Needs you" icon={I.alert} n={needs.d?.counts.total} tone={needs.d?.counts.total ? 'warn' : ''} on={view === 'needs' && !kind} onClick={() => go('needs')} hint="What waits on you" />
            <Folder label="Updates" icon={I.bell} n={ups?.unread} on={view === 'updates' && !kind} onClick={() => go('updates')} hint="Notices about your tasks" />
            {manages && <Folder label="Decided" icon={I.check} on={view === 'decided'} onClick={() => go('decided')} hint="The last decisions on your projects" />}
            {needKinds.length > 0 && <div className="mlx-sec">Needs you</div>}
            {needKinds.map((k) => <Folder key={k} small dot label={NEED[k].folder || NEED[k].group} hint={NEED[k].group} n={needItems.filter((x) => x.kind === k).length} tone={TONE[k]} on={view === 'needs' && kind === k} onClick={() => go('needs', k)} />)}
            {upKinds.length > 0 && <div className="mlx-sec">Updates</div>}
            {upKinds.length > 0 && <Folder small dot label="Unread" n={ups?.unread} on={view === 'updates' && kind === 'unread'} onClick={() => go('updates', 'unread')} />}
            {upKinds.map((k) => <Folder key={k} small dot label={KIND[k]} n={upItems.filter((x) => x.kind === k).length} on={view === 'updates' && kind === k} onClick={() => go('updates', k)} />)}
            <div className="mlx-sec">Settings</div>
            <Folder small label="Notifications here" icon={I.bell} on={view === 'notify'} onClick={() => go('notify')} hint="Browser notifications on this device" />
          </aside>

          {/* a folder that is not a list takes the list's and the reader's place */}
          {view === 'decided' && <section className="mlx-pane" aria-label="Decided"><Decided /></section>}
          {view === 'notify' && (
            <section className="mlx-pane" aria-label="Notifications here">
              <div className="cc-notify">
                <h3>Notifications on this browser</h3>
                <p className="n-cs">The important ones — work assigned to you, a submission decided, a review waiting — can reach this browser as they happen, even with the console closed. Which events reach you, and how, is set by an admin.</p>
                <PushControl />
              </div>
            </section>
          )}

          {/* ── 2. the list ── */}
          {!paned && (
            <section className="mlx-list-col" aria-label="The list">
              <header className="mlx-list-hd">
                <div className="mlx-find">
                  {I.search}
                  <input ref={findRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks, people, notes  ( / )" aria-label="Search the inbox" />
                  {q && <button type="button" className="mlx-ic" onClick={() => setQ('')} aria-label="Clear the search">{I.close}</button>}
                </div>
                <div className="mlx-list-sub">
                  <b>{title}</b>
                  <span className="mono">{rows.length}</span>
                  {view === 'updates' && ups?.unread > 0 && (
                    <button type="button" className="mlx-sort" style={{ marginLeft: 'auto' }} onClick={() => api('/console/inbox/all/read', { method: 'POST' }).then(() => { window.dispatchEvent(new Event('cc:inbox')); loadUps(); }).catch((e) => toast(e.message, { tone: 'error' }))}>{I.check}Mark all read</button>
                  )}
                  {view === 'needs' && manages && reviewsShown.length > 1 && (
                    <button type="button" className="mlx-sort" style={{ marginLeft: 'auto' }} onClick={() => setBulk({ decision: 'approved', items: reviewsShown })}>{I.check}Approve {reviewsShown.length}…</button>
                  )}
                </div>
                {view === 'updates' && (
                  <div className="n-seg mlx-range" role="group" aria-label="How far back">
                    {RANGES.map((r) => <button key={r.id} type="button" className={range === r.id ? 'on' : ''} onClick={() => set({ range: r.id === '30d' ? '' : r.id })}>{r.label}</button>)}
                  </div>
                )}
              </header>
              <div className="mlx-list" ref={listRef}>
                {loading && <div className="mlx-list-busy">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} />)}</div>}
                {!loading && listErr && <div className="mlx-none"><Empty icon={I.alert} title="Could not read the inbox" hint={listErr} /></div>}
                {!loading && !listErr && !rows.length && (
                  <div className="mlx-none">
                    <Empty icon={view === 'needs' ? I.check : I.inbox} title={q ? 'Nothing matches' : view === 'needs' ? 'Nothing needs you' : 'No notices here'}
                      hint={q ? 'Try fewer words.' : view === 'needs' ? (manages ? 'Reviews, date requests, late and unassigned work on your projects land here.' : 'Work sent back, late or due today, and mentions land here.') : 'When someone assigns you work, mentions you or moves one of your tasks, it shows here.'} />
                  </div>
                )}
                {!loading && groups.map(([h, list]) => (
                  <div key={h} className="mlx-day">
                    <div className="mlx-day-h">{h}<span className="mono">{list.length}</span></div>
                    {list.map((r) => (r.kind === 'need' ? (
                      <button type="button" key={r.key} data-key={r.key} className={`mlx-row${r.key === openKey ? ' on' : ''}${r.x.kind === 'late' ? ' failed' : ''}`} onClick={() => pick(r)}>
                        <span className="mlx-row-m">
                          <span className="mlx-row-t"><b>{r.x.by || (r.x.task.assignees?.map((a) => a.name).join(', ')) || r.x.task.code}</b><time className="mono">{r.x.kind === 'late' || r.x.kind === 'today' || r.x.kind === 'unassigned' ? (r.x.task.dueDate ? shortDay(r.x.task.dueDate) : '—') : ago(r.x.at)}</time></span>
                          <span className="mlx-row-s"><span className="mono">{r.x.task.code}</span> · {r.x.task.title}</span>
                          <span className="mlx-row-b">
                            <i className={`mlx-tag cc-tag-${r.x.kind}`}>{NEED[r.x.kind].label}</i>
                            {r.x.task.project?.name && <i className="mlx-tag k">{r.x.task.project.name}</i>}
                            <span className="cc-row-fact">{fact(r.x)}</span>
                          </span>
                        </span>
                      </button>
                    ) : (
                      <button type="button" key={r.key} data-key={r.key} className={`mlx-row${r.key === openKey ? ' on' : ''}${r.n.read ? '' : ' cc-unread-row'}`} onClick={() => pick(r)}>
                        <span className="mlx-row-m">
                          <span className="mlx-row-t"><b>{!r.n.read && <i className="cc-dotu" aria-label="Unread" />}{r.n.actor || 'Command Console'}</b><time className="mono">{clock(r.n.at)}</time></span>
                          <span className="mlx-row-s">{r.n.text}</span>
                          <span className="mlx-row-b"><i className="mlx-tag k">{KIND[r.n.kind] || r.n.kind}</i>{r.n.code && <i className="mlx-tag k mono">{r.n.code}</i>}<span className="cc-row-fact">{r.n.title}</span></span>
                        </span>
                      </button>
                    )))}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── 3. the thing itself ── */}
          {!paned && (
            <section className="mlx-read" aria-label="The item">
              {!open ? (
                <div className="mlx-nopick">
                  <span className="mlx-nopick-art" aria-hidden="true">{view === 'needs' ? I.alert : I.inbox}</span>
                  <b>{view === 'needs' ? 'Pick something to act on' : 'Pick a notice to read it'}</b>
                  <p>{view === 'needs' ? 'A review opens here with the work, the brief and the checklist.' : 'Opening a notice marks it read.'}</p>
                  <p className="mlx-keys"><kbd>j</kbd><kbd>k</kbd> move · <kbd>/</kbd> search</p>
                </div>
              ) : open.kind === 'need' ? (
                <div className="mlx-msg" key={open.key}>
                  <button type="button" className="mlx-back" onClick={() => pick(null)}>{I.chevL}Back</button>
                  <div className="mlx-msg-hd">
                    <div className="mlx-msg-tags"><span className={`mlx-kind${TONE[open.x.kind] ? ` ${TONE[open.x.kind]}` : ''}`}>{NEED[open.x.kind].label}</span>
                      <span className="mlx-kind mono">{open.x.task.code}</span>
                      {open.x.task.status && STATUS_OF[open.x.task.status] && <Badge tone={STATUS_OF[open.x.task.status].tone}>{STATUS_OF[open.x.task.status].label}</Badge>}</div>
                    <h2 className="mlx-subj-h">{open.x.task.title}</h2>
                    <div className="mlx-msg-meta">
                      {open.x.task.project?.name && <span><b>{open.x.task.project.name}</b>{open.x.task.project.client ? ` · ${open.x.task.project.client}` : ''}</span>}
                      <span>· {fact(open.x)}</span>
                    </div>
                  </div>
                  {open.x.kind === 'review' ? <ReviewPane item={open.x} onDecided={after} />
                    : open.x.kind === 'date' ? (
                      <div className="cc-rd-sec cc-reader-box">
                        <div className="cc-rd-h">The request</div>
                        <p className="cc-rd-note">{open.x.by} asks to move the due date <span className="mono">{open.x.from ? shortDay(open.x.from) : 'no date'} → {shortDay(open.x.to)}</span>.</p>
                        <p className="cc-rd-brief">“{open.x.reason}”</p>
                        <div className="cc-reader-acts">
                          <button type="button" className="n-btn sm" onClick={() => setDate({ x: open.x, accept: true })}>Move it to {shortDay(open.x.to)}</button>
                          <button type="button" className="n-btn sm ghost" onClick={() => setDate({ x: open.x, accept: false })}>Keep the date</button>
                          <button type="button" className="n-btn sm ghost" onClick={() => nav(`/tasks/${open.x.task.id}`)}>Open the task</button>
                        </div>
                      </div>
                    ) : (
                      <div className="cc-rd-sec cc-reader-box">
                        <dl className="cc-reader-facts">
                          <dt>Due</dt><dd className="mono">{open.x.task.dueDate ? `${shortDay(open.x.task.dueDate)} · ${dueWord(open.x.task.dueDate, open.x.task.status)}` : 'no due date'}</dd>
                          <dt>On it</dt><dd>{open.x.task.assignees?.length ? open.x.task.assignees.map((a) => <span key={a.id} className="cc-reader-who"><span className="cc-av sm">{initialsOf(a.name)}</span>{a.name}</span>) : 'nobody yet'}</dd>
                          {open.x.reason && <><dt>{open.x.kind === 'sentback' ? 'What to change' : 'Note'}</dt><dd>“{open.x.reason}”</dd></>}
                          {open.x.text && <><dt>Said</dt><dd>{open.x.text}</dd></>}
                        </dl>
                        <div className="cc-reader-acts">
                          <button type="button" className="n-btn sm" onClick={async () => {
                            if (open.x.kind === 'mention') await api(`/console/inbox/${open.x.ref}/read`, { method: 'POST' }).catch(() => {});
                            nav(`/tasks/${open.x.task.id}`);
                          }}>{open.x.kind === 'unassigned' ? 'Assign someone' : open.x.kind === 'sentback' ? 'Pick it back up' : 'Open the task'}</button>
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                <div className="mlx-msg" key={open.key}>
                  <button type="button" className="mlx-back" onClick={() => pick(null)}>{I.chevL}Back</button>
                  <div className="mlx-msg-hd">
                    <div className="mlx-msg-tags"><span className="mlx-kind">{KIND[open.n.kind] || open.n.kind}</span>{open.n.code && <span className="mlx-kind mono">{open.n.code}</span>}</div>
                    <h2 className="mlx-subj-h">{open.n.text}</h2>
                    <div className="mlx-msg-meta"><span><b>{open.n.actor || 'Command Console'}</b></span><span>· {dayText(open.n.at)} {clock(open.n.at)}</span></div>
                  </div>
                  {open.n.title && (
                    <div className="cc-rd-sec cc-reader-box">
                      <div className="cc-rd-h">The task</div>
                      <p className="cc-rd-note"><span className="mono">{open.n.code}</span> · {open.n.title}</p>
                      {open.n.taskId && <div className="cc-reader-acts"><button type="button" className="n-btn sm" onClick={() => nav(`/tasks/${open.n.taskId}`)}>Open the task</button></div>}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
      {date && <DateDecideDialog request={{ id: date.x.ref, by: { name: date.x.by }, from: date.x.from, to: date.x.to, reason: date.x.reason }} task={date.x.task} accept={date.accept}
        onClose={() => setDate(null)} onDone={() => { setDate(null); after(); }} />}
      {bulk && <DecideDialog decision={bulk.decision} items={bulk.items} onClose={() => setBulk(null)} onDone={() => { setBulk(null); pick(null); }} />}
      {newTask && <TaskForm onClose={() => setNewTask(false)} onSaved={(t) => { setNewTask(false); window.dispatchEvent(new Event('cc:changed')); if (t?.id) nav(`/tasks/${t.id}`); }} />}
    </HeaderSlotProvider>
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
  if (err) return <Empty icon={I.alert} title="Could not read the decisions" hint={err} />;
  if (!rows) return <div className="mlx-list-busy">{[0, 1, 2, 3, 4].map((i) => <span key={i} />)}</div>;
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
      initialSort={{ key: 'at', dir: 'desc' }} pageSize={25} onRowClick={(r) => nav(`/tasks/${r.task.id}`)} minWidth={820} />
  ) : <Empty icon={I.check} title="No decisions yet" hint="Approvals, send-backs and due-date answers on your projects show here." />;
}
