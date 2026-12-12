/* Needs you (11 Dec 2026) — what waits on the person signed in, as one list with the action that
   clears each item. Read by Today (the first few) and the Inbox (all of them); the rail badge counts
   the same feed (GET /console/needs), so the number and the list never disagree (QLabs v4 §22).

   The review dialog is the review desk: the brief, the checklist, this round's note, files and
   hours, the earlier rounds — then Approve or Send back, without leaving the queue (§21: dense
   targets open a centred dialog). J / K step through the queue; A approves; S starts a send-back. */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, openFile } from './api.js';
import { Badge, Empty, I, Modal, Skel, Textarea, useToast } from './kit/ui.jsx';
import { initialsOf, useUndo } from './parts.jsx';
import { DateDecideDialog, DecideDialog } from './review.jsx';
import { hText } from './hours.jsx';
import { STATUS_OF, shortDay, dueWord } from './taskModel.js';

export const NEED = {
  review: { label: 'To review', tone: 'b-y', group: 'Waiting for your review', folder: 'To review' },
  date: { label: 'Date request', tone: 'b-c', group: 'Asking to move a due date', folder: 'Date requests' },
  sentback: { label: 'Sent back', tone: 'b-o', group: 'Sent back — what to change', folder: 'Sent back' },
  late: { label: 'Late', tone: 'b-r', group: 'Late', folder: 'Late' },
  today: { label: 'Due today', tone: 'b-y', group: 'Due today', folder: 'Due today' },
  unassigned: { label: 'Nobody on it', tone: 'b-m', group: 'Nobody assigned', folder: 'Nobody on it' },
  mention: { label: 'Mentioned', tone: 'b-c', group: 'You were mentioned', folder: 'Mentions' },
  answer: { label: 'Answered', tone: 'b-g', group: 'Your date requests, answered', folder: 'Answers' },
};

export const ago = (d) => {
  if (!d) return '';
  const h = (Date.now() - new Date(d).getTime()) / 3600000;
  if (h < 1) return 'just now';
  if (h < 24) return `${Math.round(h)} h ago`;
  const days = Math.round(h / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};
export const waitedH = (d) => (d ? (Date.now() - new Date(d).getTime()) / 3600000 : 0);

/* the feed, refreshed after any change in the app */
export function useNeeds(project = '') {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api(`/console/needs${project ? `?project=${encodeURIComponent(project)}` : ''}`).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message)), [project]);
  useEffect(() => {
    load();
    window.addEventListener('cc:changed', load);
    return () => window.removeEventListener('cc:changed', load);
  }, [load]);
  return { d, err, reload: load };
}

/* the line under a row's title: the fact that makes it need you */
export function fact(x) {
  switch (x.kind) {
    case 'review': return `${x.by} · round ${x.round}${x.files ? ` · ${x.files} file${x.files === 1 ? '' : 's'}` : ''} · waiting ${ago(x.at).replace(' ago', '')}`;
    case 'date': return `${x.by} asks ${x.from ? shortDay(x.from) : 'no date'} → ${shortDay(x.to)} · “${x.reason}”`;
    case 'sentback': return `${x.by ? `${x.by}: ` : ''}“${x.reason || 'see the task'}”`;
    case 'late': return `${x.days} day${x.days === 1 ? '' : 's'} late${x.task.assignees?.length ? ` · ${x.task.assignees.map((a) => a.name).join(', ')}` : ' · nobody on it'}`;
    case 'today': return `due today · ${STATUS_OF[x.task.status]?.label || ''}`;
    case 'unassigned': return x.task.dueDate ? dueWord(x.task.dueDate, x.task.status) : 'no due date';
    case 'mention': return `${x.by || 'Someone'} mentioned you · ${ago(x.at)}`;
    case 'answer': return `${x.by || 'Reviewer'} ${x.state === 'accepted' ? `moved it to ${shortDay(x.to)}` : 'kept the date'}${x.reason ? ` · “${x.reason}”` : ''}`;
    default: return '';
  }
}

/* One row: the whole row opens the item; its buttons keep their own action (§9.4). */
export function NeedRow({ x, onReview, onDate, picked, onPick, pad = false }) {
  const nav = useNavigate();
  const open = async () => {
    if (x.kind === 'review') return onReview?.(x);
    if (x.kind === 'mention') await api(`/console/inbox/${x.ref}/read`, { method: 'POST' }).then(() => window.dispatchEvent(new Event('cc:inbox'))).catch(() => {});
    if (x.task?.id) nav(`/tasks/${x.task.id}`);
    return undefined;
  };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  return (
    <li className={`cc-need k-${x.kind}${picked ? ' on' : ''}`}>
      {onPick && (
        <input type="checkbox" className="n-cbx cc-need-cbx" checked={!!picked} onChange={() => onPick(x)} onClick={(e) => e.stopPropagation()} aria-label={`Pick ${x.task?.code || ''}`} />
      )}
      {!onPick && pad && <span className="cc-need-cbx-sp" aria-hidden="true" />}
      <div className="cc-need-row" role="button" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); }}>
        <span className="mono cc-code">{x.task?.code}</span>
        <span className="cc-need-t"><b>{x.task?.title}</b><small>{fact(x)}</small></span>
        <Badge tone={NEED[x.kind].tone}>{NEED[x.kind].label}</Badge>
        <span className="cc-need-acts">
          {x.kind === 'review' && <button type="button" className="n-btn sm" onClick={stop(() => onReview?.(x))}>Review</button>}
          {x.kind === 'date' && <>
            <button type="button" className="n-btn sm" onClick={stop(() => onDate?.(x, true))}>Move it</button>
            <button type="button" className="n-btn sm ghost" onClick={stop(() => onDate?.(x, false))}>Keep it</button>
          </>}
          {['late', 'today', 'sentback', 'unassigned', 'mention', 'answer'].includes(x.kind) && (
            <button type="button" className="n-btn sm ghost" onClick={stop(open)}>{x.kind === 'unassigned' ? 'Assign' : 'Open'}</button>
          )}
        </span>
      </div>
    </li>
  );
}

/* A list of needs with the dialogs they open. `limit` shows the first few (Today); `grouped` heads
   each kind (Inbox); `pickable` lets reviews be picked for a bulk decision. */
export function NeedsList({ items, limit = 0, grouped = false, pickable = false, empty }) {
  const [rv, setRv] = useState(null);        // index into the review items
  const [date, setDate] = useState(null);     // { x, accept }
  const [bulk, setBulk] = useState(null);     // { decision, items }
  const [picked, setPicked] = useState(() => new Set());
  const reviews = items.filter((x) => x.kind === 'review');
  const shown = limit ? items.slice(0, limit) : items;
  const onReview = (x) => setRv(reviews.findIndex((r) => r.key === x.key));
  const onDate = (x, accept) => setDate({ x, accept });
  const pick = (x) => setPicked((s) => { const n = new Set(s); if (n.has(x.key)) n.delete(x.key); else n.add(x.key); return n; });
  const pickedItems = reviews.filter((r) => picked.has(r.key)).map((r) => ({ id: r.ref, task: r.task }));
  if (!items.length) return empty || null;
  const groups = grouped
    ? Object.keys(NEED).map((k) => [k, shown.filter((x) => x.kind === k)]).filter(([, l]) => l.length)
    : [['', shown]];
  return (
    <>
      {pickable && pickedItems.length > 0 && (
        <div className="n-bulk cc-need-bulk" role="toolbar" aria-label="Picked reviews">
          <b className="n-bulk-n">{pickedItems.length} picked</b>
          <button type="button" className="n-btn sm" onClick={() => setBulk({ decision: 'approved', items: pickedItems })}>{I.check}Approve…</button>
          <button type="button" className="n-btn sm ghost" onClick={() => setBulk({ decision: 'revision', items: pickedItems })}>Send back…</button>
          <button type="button" className="n-btn sm ghost" onClick={() => setPicked(new Set())}>Clear</button>
        </div>
      )}
      {groups.map(([k, list]) => (
        <section key={k || 'all'} className="cc-need-grp" aria-label={k ? NEED[k].group : 'Needs you'}>
          {k && <div className="cc-sec">{NEED[k].group}<span className="mono n-cs"> · {list.length}</span></div>}
          <ul className="cc-needs">
            {list.map((x) => (
              <NeedRow key={x.key} x={x} onReview={onReview} onDate={onDate}
                picked={picked.has(x.key)} onPick={pickable && x.kind === 'review' ? pick : undefined} pad={pickable && reviews.length > 0} />
            ))}
          </ul>
        </section>
      ))}
      {rv != null && rv >= 0 && <ReviewDialog queue={reviews} at={rv} onMove={setRv} onClose={() => setRv(null)} />}
      {date && <DateDecideDialog request={{ id: date.x.ref, by: { name: date.x.by }, from: date.x.from, to: date.x.to, reason: date.x.reason }} task={date.x.task} accept={date.accept}
        onClose={() => setDate(null)} onDone={() => setDate(null)} />}
      {bulk && <DecideDialog decision={bulk.decision} items={bulk.items} onClose={() => setBulk(null)} onDone={() => { setBulk(null); setPicked(new Set()); }} />}
    </>
  );
}

/* ── the review desk: one pane, shown in the Inbox's reader and in Today's dialog ─────────── */
export function ReviewPane({ item, onDecided, extra = null, keys = true }) {
  const nav = useNavigate();
  const toast = useToast();
  const offerUndo = useUndo();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState('');       // '' · 'back' (writing what to change)
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setD(null); setErr(''); setMode(''); setWhy('');
    api(`/console/tasks/${item.task.id}`).then((x) => live && setD(x)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [item.task.id]);
  const decide = async (decision) => {
    if (busy || (decision === 'revision' && !why.trim())) return;
    setBusy(true);
    try {
      const r = await api(`/console/submissions/${item.ref}/decide`, { method: 'POST', body: { decision, reason: why.trim() } });
      const said = `${r.code} ${decision === 'revision' ? 'sent back' : 'approved'}`;
      toast(said, { tone: 'success' });
      if (r.__undo) offerUndo(r, said);
      window.dispatchEvent(new Event('cc:changed')); window.dispatchEvent(new Event('cc:inbox'));
      onDecided?.();
    } catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy(false);
  };
  /* A approves, S starts a send-back — never while typing */
  useEffect(() => {
    if (!keys) return undefined;
    const h = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'a' && d && !mode) { e.preventDefault(); decide('approved'); }
      else if (k === 's' && d) { e.preventDefault(); setMode('back'); }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  });
  const t = d?.task;
  const sub = d?.submissions?.find((x) => x.id === item.ref) || null;
  const earlier = (d?.submissions || []).filter((x) => x.id !== item.ref && x.decision !== 'pending');
  const files = (sub?.files || []).map((f) => (typeof f === 'string' ? (d?.files || []).find((x) => x.id === f) || { id: f, name: 'File' } : f));
  return (
    <div className="cc-rv">
      <div className="cc-rd">
        {err ? <Empty icon={I.alert} title="Could not open the task" hint={err} />
          : !d ? <div className="cc-rd-skel"><Skel h={16} w="40%" /><Skel h={64} /><Skel h={16} w="30%" /><Skel h={90} /></div>
            : (
              <>
                <section className="cc-rd-sec">
                  <div className="cc-rd-h">This round</div>
                  <p className="cc-rd-note">“{sub?.note || item.note || 'No note'}”</p>
                  <div className="cc-rd-facts mono">
                    {(sub?.hours ?? item.hours) ? <span>{hText(sub?.hours ?? item.hours)} this round</span> : null}
                    <span>{hText(t.actualHours || 0)} logged of {t.estimateHours ? hText(t.estimateHours) : 'no estimate'}</span>
                    <span>{t.dueDate ? dueWord(t.dueDate, 'in_progress') : 'no due date'}</span>
                  </div>
                  {files.length ? (
                    <div className="cc-rd-files">{files.map((f) => <button key={f.id} type="button" className="cc-chip cc-chip-btn" onClick={() => openFile(f.id).catch((e) => toast(e.message, { tone: 'error' }))}>{I.doc}{f.name}</button>)}</div>
                  ) : <p className="n-cs">No files with this round.</p>}
                </section>
                <section className="cc-rd-sec">
                  <div className="cc-rd-h">The brief</div>
                  {t.description ? <p className="cc-rd-brief">{t.description}</p> : <p className="n-cs">No brief written.</p>}
                </section>
                {(t.checklist || []).length > 0 && (
                  <section className="cc-rd-sec">
                    <div className="cc-rd-h">Checklist <span className="mono n-cs">{t.checklistDone}/{t.checklistTotal}</span></div>
                    <ul className="cc-rd-check">{t.checklist.map((c, i) => <li key={c.id || i} className={c.done ? 'done' : ''}><span aria-hidden="true">{c.done ? I.check : ''}</span>{c.title}</li>)}</ul>
                  </section>
                )}
                {earlier.length > 0 && (
                  <section className="cc-rd-sec">
                    <div className="cc-rd-h">Earlier rounds</div>
                    <ol className="cc-rd-rounds">{earlier.map((x) => (
                      <li key={x.id}><span className="cc-av sm">{initialsOf(x.decidedBy?.name || '')}</span>
                        <span><b>Round {x.round}</b> · {x.decision === 'revision' ? 'sent back' : x.decision} {x.decidedAt ? ago(x.decidedAt) : ''}{x.reason ? <> — “{x.reason}”</> : null}</span></li>
                    ))}</ol>
                  </section>
                )}
                {mode === 'back' && (
                  <section className="cc-rd-sec">
                    <div className="cc-rd-h">What needs to change</div>
                    <Textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. Slide 12 uses the old syllabus — update it to Unit 3" autoFocus />
                  </section>
                )}
              </>
            )}
      </div>
      <div className="cc-rd-act">
        <span className="cc-rd-nav">
          {extra}
          <button type="button" className="n-btn sm ghost" onClick={() => nav(`/tasks/${item.task.id}`)}>Open the task</button>
        </span>
        {mode === 'back' ? (
          <span className="cc-rd-dec">
            <button type="button" className="n-btn sm ghost" onClick={() => setMode('')} disabled={busy}>Cancel</button>
            <button type="button" className="n-btn sm" onClick={() => decide('revision')} disabled={busy || !why.trim()}>{busy ? 'Sending…' : 'Send back'}</button>
          </span>
        ) : (
          <span className="cc-rd-dec">
            <button type="button" className="n-btn sm ghost" onClick={() => setMode('back')} disabled={!d || busy} title="S">Send back…</button>
            <button type="button" className="n-btn sm" onClick={() => decide('approved')} disabled={!d || busy} title="A">{busy ? 'Approving…' : <>{I.check}Approve</>}</button>
          </span>
        )}
      </div>
    </div>
  );
}

/* Today's dialog over the same pane: J / K step through the queue */
function ReviewDialog({ queue, at, onMove, onClose }) {
  const item = queue[at];
  useEffect(() => {
    const h = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'j' && at < queue.length - 1) { e.preventDefault(); onMove(at + 1); }
      else if (k === 'k' && at > 0) { e.preventDefault(); onMove(at - 1); }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  });
  const after = () => { if (queue.length > 1) onMove(at >= queue.length - 1 ? at - 1 : at); else onClose(); };
  return (
    <Modal eyebrow={`${item.task.code} · ${at + 1} of ${queue.length}`} title={item.task.title} size="lg" onClose={onClose}
      sub={`${item.by} · round ${item.round} · handed in ${ago(item.at)}${item.task.project?.name ? ` · ${item.task.project.name}` : ''}`}>
      <ReviewPane item={item} onDecided={after} extra={<>
        <button type="button" className="n-btn sm ghost" disabled={at === 0} onClick={() => onMove(at - 1)} title="Previous (K)">{I.chevL}</button>
        <button type="button" className="n-btn sm ghost" disabled={at >= queue.length - 1} onClick={() => onMove(at + 1)} title="Next (J)">{I.chevR}</button>
      </>} />
    </Modal>
  );
}
