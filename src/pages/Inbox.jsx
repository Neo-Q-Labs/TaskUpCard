/* Inbox — the in-app notices (Phase 2): assigned, taken off, mentioned, moved by someone
   else. Grouped by day; a notice opens its task and is marked read. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Empty, HeaderActions, HeaderSlotProvider, I, PageHeader, useToast } from '../kit/ui.jsx';
import { initialsOf } from '../parts.jsx';
import { InboxSkel } from './skeletons.jsx';
import { PushControl } from '../push.jsx';

const KIND = { assigned: 'Assigned', unassigned: 'Taken off', mentioned: 'Mentioned', status: 'Moved', submitted: 'Submitted', approved: 'Approved', revision: 'Sent back', withdrawn: 'Withdrawn', date_request: 'Date asked', date_decided: 'Date decided', due: 'Due soon', overdue: 'Late' };
const dayHead = (d) => {
  const x = new Date(d); const t = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(x, t)) return 'Today';
  if (same(x, new Date(t.getTime() - 86400000))) return 'Yesterday';
  return x.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
};

export default function Inbox() {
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
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title="Inbox" why="What happened to your tasks while you were away: work assigned or taken off, submissions and decisions, due-date requests, mentions, and the daily reminders. Turn on browser notifications to hear about the important ones as they happen." />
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
      </div>
    </HeaderSlotProvider>
  );
}
