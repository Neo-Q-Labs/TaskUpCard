/* FIRST: the suite's write guard wraps fetch before any app module loads */
import './installGuard.js';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
/* the vendored kit (refreshed, never edited), then Command Console's host layer — the accent lives in cc.css */
import './kit/nexus.css';
import './kit/rail.css';
import './kit/appMark.css';
import './kit/loader.css';
import './kit/viz.css';
import './kit/railFlyout.css';
import './kit/mobile.css';
import './kitDeepAccent.css';   /* generated (tools/deep-accent.mjs): the kit's bright-accent text, in deep-accent colours */
import './cc.css';
import { api, token, whenSignedOut } from './api.js';
import { AuthContext } from './kit/auth.js';
import { I, ToastProvider } from './kit/ui.jsx';
import Loader from './kit/Loader.jsx';
import RailFlyout from './kit/RailFlyout.jsx';
import WriteStatus from './kit/WriteStatus.jsx';
import { Mark, RI, UndoProvider } from './parts.jsx';
import { RecentButton } from './recent.jsx';
import { PersonProvider } from './person.jsx';
import { versionLabel, versionLong } from './version.js';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import People from './pages/People.jsx';
import Projects from './pages/Projects.jsx';
import Project from './pages/Project.jsx';
import Journey from './pages/Journey.jsx';
import Tasks from './pages/Tasks.jsx';
import Task from './pages/Task.jsx';
import Inbox from './pages/Inbox.jsx';
import Hours from './pages/Hours.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';

const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/* A whole-screen notice — off, no access, cannot reach the server — with a way out. */
function Gate({ cls, title, text, onSignOut, onRetry }) {
  return (
    <div className={cls}>
      <main className="cc-gate">
        <div className="cc-gate-card">
          <Mark lg />
          <h1>{title}</h1>
          <p>{text}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {onRetry && <button type="button" className="n-btn" onClick={onRetry}>Try again</button>}
            <button type="button" className={`n-btn${onRetry ? ' ghost' : ''}`} onClick={onSignOut}>Sign out</button>
          </div>
        </div>
      </main>
    </div>
  );
}

/* each rail group's views — the same lists the pages' heading switches show */
const TASK_VIEWS = [{ key: 'board', label: 'Board', icon: I.grid }, { key: 'table', label: 'Table', icon: I.programs }, { key: 'calendar', label: 'Calendar', icon: I.sched }];
const INBOX_VIEWS = (manages) => [{ key: 'needs', label: 'Needs you', icon: I.alert }, { key: 'updates', label: 'Updates', icon: I.bell }, ...(manages ? [{ key: 'decided', label: 'Decided', icon: I.check }] : [])];
const PROJECT_VIEWS = [{ key: 'cards', label: 'Projects', icon: I.grid }, { key: 'table', label: 'Table', icon: I.programs }];
const PEOPLE_VIEWS = [{ key: 'workload', label: 'Workload', icon: I.sched }, { key: 'directory', label: 'Directory', icon: I.alloc }];
const HOUR_VIEWS = [{ key: 'week', label: 'Week', icon: I.sched }, { key: 'table', label: 'Entries', icon: I.programs }];
const REPORT_VIEWS = [{ key: 'delivery', label: 'Delivery', icon: I.finish }, { key: 'reviews', label: 'Reviews', icon: I.audits }, { key: 'people', label: 'People', icon: I.alloc }, { key: 'table', label: 'Table', icon: I.programs }];
const SETTINGS_VIEWS = [{ key: 'settings', label: 'Settings', icon: I.gear }, { key: 'import', label: 'Import', icon: I.download }];

/* /reviews and /reviews?tab=dates → the Inbox's Needs you */
function ReviewsMoved() {
  const loc = useLocation();
  return <Navigate to={`/inbox?view=needs${/tab=dates/.test(loc.search) ? '&kind=date' : ''}`} replace />;
}

function Shell() {
  const nav = useNavigate();
  const loc = useLocation();
  /* /accept?email=&code= — the invite link; works signed out (it is how a freelancer first gets in) */
  const invite = loc.pathname === '/accept'
    ? (() => { const p = new URLSearchParams(loc.search); return { email: p.get('email') || '', code: p.get('code') || '' }; })()
    : null;
  /* a group's flyout items; the first view is the page's default (no ?view=) */
  const views = (path, list) => list.map((v, i) => ({ key: v.key, label: v.label, icon: v.icon, to: i === 0 ? path : `${path}?view=${v.key}`,
    on: loc.pathname === path && (i === 0 ? !/view=/.test(loc.search) || new RegExp(`view=${v.key}(&|$)`).test(loc.search) : new RegExp(`view=${v.key}(&|$)`).test(loc.search)) }));
  const [light, setLight] = useState(() => { try { return localStorage.getItem('cc_theme') !== 'dark'; } catch { return true; } });
  useEffect(() => {
    try { localStorage.setItem('cc_theme', light ? 'light' : 'dark'); } catch { /* private window */ }
    document.body.style.background = light ? '#F0F2F8' : '#0B0D12';
    document.body.style.margin = '0';
  }, [light]);
  const [me, setMe] = useState(undefined);   // undefined = checking · null = signed out · { error } = unreachable
  const load = useCallback(() => {
    if (!token.get()) { setMe(null); return; }
    setMe(undefined);
    api('/console/whoami').then(setMe).catch((e) => setMe(e.status === 401 ? null : { error: e.message }));
  }, []);
  useEffect(() => { load(); whenSignedOut(() => setMe(null)); }, [load]);
  /* a new page opens at its top — the window kept the last page's scroll, so People opened mid-list */
  /* (the page scrolls inside .n-body on a desktop and in the window on a phone — reset both) */
  useEffect(() => { document.querySelector('.nx3.cc .n-body')?.scrollTo(0, 0); window.scrollTo(0, 0); }, [loc.pathname]);
  const signOut = () => { token.clear(); setMe(null); nav('/'); };
  /* the inbox's unread count on the rail — on load, after any change, on focus, and every minute */
  const [unread, setUnread] = useState(0);
  const [waiting, setWaiting] = useState(0);      // reviews waiting on a manager (Phase 3)
  const signedIn = !!(me && !me.error && me.consoleRole && me.enabled);
  const reviewer = signedIn && ['admin', 'manager'].includes(me.consoleRole);
  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    const count = () => {
      /* one number on the Inbox: everything that needs you (the same feed as the list) */
      api('/console/needs').then((d) => { if (live) { setUnread(d.counts?.total || 0); setWaiting(d.counts?.review || 0); } }).catch(() => {});
    };
    count();
    const t = setInterval(() => { if (document.visibilityState === 'visible') count(); }, 60000);
    ['cc:changed', 'cc:inbox', 'focus'].forEach((e) => window.addEventListener(e, count));
    return () => { live = false; clearInterval(t); ['cc:changed', 'cc:inbox', 'focus'].forEach((e) => window.removeEventListener(e, count)); };
  }, [signedIn, reviewer, loc.pathname]);

  const cls = `nx3 cc${light ? ' light' : ''}`;
  if (me === undefined) return <div className={cls} style={{ minHeight: '100vh' }}><Loader fullScreen label="Checking your sign-in…" /></div>;
  if (!me || (invite && me && !me.error && !me.consoleRole)) return <Login onIn={(m) => { setMe(m); nav('/'); }} dark={!light} onTheme={() => setLight((x) => !x)} invite={invite} />;
  if (me.error) return <Gate cls={cls} title="Can't reach Command Console" text={me.error} onRetry={load} onSignOut={signOut} />;
  if (!me.consoleRole) {
    return <Gate cls={cls} title="No access to Command Console" text="Your account isn't set up for Command Console. If you should have access, ask the person who manages your work to add you." onSignOut={signOut} />;
  }
  if (!me.enabled) {
    return <Gate cls={cls} title="Command Console is closed for now" text="It hasn't been switched on yet. You'll be able to sign in here as soon as it opens." onRetry={load} onSignOut={signOut} />;
  }
  const user = { name: me.name, employeeId: me.employeeId, email: me.email, consoleRole: me.consoleRole };
  const manages = me.consoleRole === 'admin' || me.consoleRole === 'manager';
  return (
    <div className={cls}>
      <AuthContext.Provider value={{ user }}>
        <ToastProvider>
          <UndoProvider>
          <PersonProvider enabled={manages}>
          <WriteStatus />
          <div className="n-app">
            <aside className="n-sb">
              <div className="n-sb-top">
                <button type="button" className="n-logo" title="Command Console" onClick={() => nav('/')}>
                  <Mark rail /><span className="n-tip">Command Console · {versionLabel()}</span>
                </button>
                <div className="n-sb-div" />
                {/* the rail is groups, not pages (QLabs v4 §9.4): each opens its views on hover, as Nexus's does */}
                <NavLink to="/" end className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{I.dash}<span className="n-tip">Today</span></NavLink>
                <RailFlyout label="Inbox" items={views('/inbox', INBOX_VIEWS(manages))}>
                  <NavLink to="/inbox" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{I.inbox}{unread > 0 && <span className="n-nav-badge">{unread > 99 ? '99+' : unread}</span>}<span className="n-tip">Inbox{unread ? ` · ${unread} need${unread === 1 ? 's' : ''} you` : ''}</span></NavLink>
                </RailFlyout>
                <RailFlyout label={manages ? 'Tasks' : 'My tasks'} items={views('/tasks', TASK_VIEWS)}>
                  <NavLink to="/tasks" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{I.desk}<span className="n-tip">{manages ? 'Tasks' : 'My tasks'}</span></NavLink>
                </RailFlyout>
                {manages && (
                  <RailFlyout label="Projects" items={views('/projects', PROJECT_VIEWS)}>
                    <NavLink to="/projects" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{I.programs}<span className="n-tip">Projects</span></NavLink>
                  </RailFlyout>
                )}
                {manages && (
                  <RailFlyout label="People" items={views('/people', PEOPLE_VIEWS)}>
                    <NavLink to="/people" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{RI.people}<span className="n-tip">People</span></NavLink>
                  </RailFlyout>
                )}
                <RailFlyout label="Hours" items={views('/hours', HOUR_VIEWS)}>
                  <NavLink to="/hours" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{I.clock}<span className="n-tip">Hours</span></NavLink>
                </RailFlyout>
                <RailFlyout label="Reports" items={views('/reports', REPORT_VIEWS)}>
                  <NavLink to="/reports" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{RI.reports}<span className="n-tip">Reports</span></NavLink>
                </RailFlyout>
              </div>
              <div className="n-sb-bot">
                {/* utilities, as Nexus's foot: Recent (undo), then Settings for an admin */}
                <RecentButton />
                {me.consoleRole === 'admin' && (
                  <RailFlyout label="Settings" items={views('/settings', SETTINGS_VIEWS)}>
                    <NavLink to="/settings" className={({ isActive }) => `n-nav${isActive ? ' on' : ''}`}>{I.gear}<span className="n-tip">Settings</span></NavLink>
                  </RailFlyout>
                )}
                <div className="ql-foot">
                  <button type="button" className="ql-foot-theme" onClick={() => setLight((x) => !x)} title="Toggle theme" aria-label="Toggle theme" aria-pressed={!light}>
                    <span className={`ql-foot-knob ${!light ? 'up' : 'down'}`} />
                    <svg className={`ql-foot-ic ${!light ? 'on' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 14a8 8 0 01-10-10 8 8 0 1010 10z" strokeLinejoin="round" /></svg>
                    <svg className={`ql-foot-ic ${light ? 'on' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.5-6.5l-1.5 1.5M8 16l-1.5 1.5m11 0L16 16M8 8L6.5 6.5" strokeLinecap="round" /></svg>
                  </button>
                  {/* no app drawer to sign out from, so the rail carries it */}
                  <button type="button" className="n-nav cc-signout" onClick={signOut} aria-label="Sign out">{RI.power}<span className="n-tip">Sign out</span></button>
                  <NavLink to="/journey" className={({ isActive }) => `ql-foot-av cc-foot-av${isActive ? ' on' : ''}`} aria-label="Your journey" title={`Your journey · ${me.name || ''}${me.employeeId ? ` · ${me.employeeId}` : ''}`}>{initials(me.name)}</NavLink>
                  <div className="ql-foot-ver" title={versionLong()}>{versionLabel()}</div>
                </div>
              </div>
            </aside>
            <div className="n-body">
              <Routes>
                <Route path="/" element={<Home me={me} />} />
                <Route path="/tasks" element={<Tasks me={me} />} />
                <Route path="/tasks/:id" element={<Task me={me} />} />
                <Route path="/inbox" element={<Inbox me={me} />} />
                <Route path="/hours" element={<Hours me={me} />} />
                <Route path="/reports" element={<Reports me={me} />} />
                {manages && <Route path="/people" element={<People />} />}
                <Route path="/journey" element={<Journey me={me} />} />
                <Route path="/people/:id/journey" element={<Journey me={me} />} />
                {manages && <Route path="/projects" element={<Projects />} />}
                {manages && <Route path="/projects/:id" element={<Project />} />}
                {/* Reviews folded into the Inbox (11 Dec 2026); old links and mail links land on the same queue */}
                <Route path="/reviews" element={<ReviewsMoved />} />
                {me.consoleRole === 'admin' && <Route path="/settings" element={<Settings />} />}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </div>
          </PersonProvider>
          </UndoProvider>
        </ToastProvider>
      </AuthContext.Provider>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  </StrictMode>,
);
