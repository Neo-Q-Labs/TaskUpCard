/* Vendored from TVA src/nexusv3/ui.jsx (refreshed 8 Dec 2026). Imports re-pointed to ./ stand-ins; otherwise unchanged — refresh it from TVA, do not fork it. */
/* ══════════════════════════════════════════════════════════════════════════
   Nexus v3 — shared UI kit. Every dropdown is searchable (Select); every table
   gets search + sortable headers + optional column filters (DataTable).
   ══════════════════════════════════════════════════════════════════════════ */
import { useState, useRef, useEffect, useLayoutEffect, useMemo, createContext, useContext, useCallback, Fragment } from 'react';
import { useTicker } from './activeApp.js';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import Chart from 'react-apexcharts';
import Loader from './Loader.jsx';
import { TEMPLATES, downloadTemplate } from './templates.js';
import { toneOf } from './toastTone.js';
import { explain } from './toastExplain.js';
import { BookmarkIcon, ArrowUturnLeftIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolid } from '@heroicons/react/24/solid';
import { AuthContext } from './auth.js';
import { useAccountView } from './accountViews.js';
import { asBurst } from './mailBurst.js';
import './defaultView.css';

/* ── HoverCard ────────────────────────────────────────────────────────────────
   A styled hover panel, for detail that would otherwise widen a table column.

   PORTAL TARGET is the `.nx3` root, NOT document.body — and that distinction is the
   whole reason this works:
     · every design token (--bg2, --brd, --tx, --shadow) is declared ON `.nx3`, and
       `.nx3.light` swaps the palette. Portalled to <body> the card sits outside that
       scope, every var() resolves to nothing, and it renders as bare unstyled text on
       the page with no surface at all.
     · it must still escape `.n-tw{overflow-x:auto}`, which would clip a panel positioned
       inside the table — being a child of the `.nx3` root does that.
     · it must NOT go inside `.n-page`: that carries `animation:n-fade … both`, whose
       final keyframe leaves a `transform` applied, and a transformed ancestor becomes
       the containing block for `position:fixed`, which would anchor the card to the page
       box instead of the viewport.

   Replaces a native `title` tooltip, which could not be styled and — with `cursor:help` —
   drew a question mark beside the pointer. Opens on hover AND keyboard focus, flips above
   or clamps to the viewport rather than running off the edge, and closes on scroll so it
   can never be left stranded. `pointer-events:none` stops it flickering when the pointer
   moves toward it. */
export function HoverCard({ card, children, width = 264, gap = 10, className = '' }) {
  const [pos, setPos] = useState(null);
  const [host, setHost] = useState(null);
  const ref = useRef(null);
  const place = useCallback(() => {
    const el = ref.current;
    const r = el?.getBoundingClientRect();
    if (!r) return;
    setHost(el.closest('.nx3') || document.body);
    const vw = window.innerWidth, vh = window.innerHeight;
    // keep it on screen horizontally; drop below unless the room is only above
    const left = Math.max(8, Math.min(r.left, vw - width - 8));
    const below = vh - r.bottom;
    setPos(below > 190 || below > r.top
      ? { top: r.bottom + gap, left }
      : { bottom: vh - r.top + gap, left });
  }, [width, gap]);
  const hide = useCallback(() => setPos(null), []);
  // a scroll or resize while it is open would leave it stranded at a stale position
  useEffect(() => {
    if (!pos) return undefined;
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => { window.removeEventListener('scroll', hide, true); window.removeEventListener('resize', hide); };
  }, [pos, hide]);
  return (
    <span ref={ref} className={`n-hc-t ${className}`.trim()} tabIndex={0}
      onMouseEnter={place} onMouseLeave={hide} onFocus={place} onBlur={hide}>
      {children}
      {pos && host && createPortal(
        <div className="n-hc" role="tooltip" style={{ ...pos, width }}>{card}</div>,
        host,
      )}
    </span>
  );
}

/* in-page loading placeholder — green bolt centered in a min-height area */
export function PageLoader({ label = 'Loading…', height = 260 }) {
  return <div className="n-pageloader" style={{ minHeight: height }}><Loader size="lg" label={label} /></div>;
}

/* ── loading skeletons ────────────────────────────────────────────────────────
   Every page branched on `data.length === 0` — which is ALSO true for the moment
   before the first fetch resolves. So each one flashed its "nothing here yet" empty
   state and then popped to content, which reads as "no records" rather than "still
   loading". A skeleton says loading AND holds the page's shape, so there is no layout
   jump when the data lands. `loading` already comes out of useNx; it was just unused.
   Motion is disabled globally under prefers-reduced-motion (see the .nx3 * rule). */
export const Skel = ({ w = '100%', h = 12, r = 6, style }) => (
  <span className="n-skel" style={{ width: w, height: h, borderRadius: r, ...style }} />
);
export const SkelStats = ({ n = 4 }) => (
  <div className={`n-stats n-${n}up`} role="status" aria-label="Loading figures">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="n-stat">
        <Skel w="52%" h={10} /><Skel w="38%" h={24} style={{ marginTop: 13 }} /><Skel w="30%" h={9} style={{ marginTop: 11 }} />
      </div>
    ))}
  </div>
);
/* the search + filter row, so a bar that appears with the data does not shift the page */
export const SkelBar = () => (
  <div className="n-skel-bar" role="status" aria-label="Loading filters">
    <Skel w="34%" h={36} r={9} /><Skel w="17%" h={36} r={9} /><Skel w="17%" h={36} r={9} />
  </div>
);
export function SkelTable({ rows = 6, cols = 5, bar = true }) {
  const w = (i) => (i === 0 ? '22%' : i === cols - 1 ? '10%' : `${Math.max(8, Math.round(58 / Math.max(1, cols - 1)))}%`);
  return (
    <div className="n-skel-tbl" role="status" aria-label="Loading records">
      {bar && <SkelBar />}
      <div className="n-skel-row head">{Array.from({ length: cols }, (_, i) => <Skel key={i} w={w(i)} h={9} />)}</div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="n-skel-row">{Array.from({ length: cols }, (_, i) => <Skel key={i} w={w(i)} h={13} />)}</div>
      ))}
    </div>
  );
}
export const SkelCards = ({ n = 6, lines = 3 }) => (
  <div className="n-skel-cards" role="status" aria-label="Loading">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="n-skel-card">
        <Skel w="62%" h={13} />
        {Array.from({ length: lines }, (_, j) => <Skel key={j} w={j % 2 ? '72%' : '88%'} h={9} />)}
        <Skel w="40%" h={9} />
      </div>
    ))}
  </div>
);
/* a shaped block for grids that are neither a table nor cards (calendar, gantt, chart) */
export const SkelBlock = ({ h = 300, label = 'Loading' }) => (
  <div role="status" aria-label={label}><Skel h={h} r={12} /></div>
);

/* ── role context (lives here so every page can import RoleGate/useRole) ───── */
/* Holds EVERY persona the signed-in person holds, primary first.

   Somebody can be a team lead who also delivers as an SME, and inside Nexus their access
   is the union — the server resolves it the same way (middleware/nexusPersona), so what
   the nav offers and what the API allows cannot disagree.

   The context carries the list while useRole() still returns a single string, because
   46 comparisons across these pages are written as `role === 'admin'` or
   `LIST.includes(role)`. Turning those into array checks all at once would be a large,
   uniform edit whose failure mode is a silently missing gate; the primary keeps them
   all working unchanged, and the checks that decide ACCESS — RoleGate, the nav, the
   route table — read the union instead. */
export const RoleCtx = createContext(['admin']);
/** The PRIMARY persona. One string, as every existing comparison expects. */
export const useRole = () => useContext(RoleCtx)[0];
/** Everything they hold. Use this for anything that grants access. */
export const useRoles = () => useContext(RoleCtx);
/* Accepts either shape on purpose: existing callers pass the primary string, access
   checks pass the whole list, and both mean "is any of this allowed?". */
/* ── WHO ADMINISTERS NEXUS ────────────────────────────────────────────────────
   Admin and the allocation team. They run staffing across the estate and the work does
   not stop there — they create programmes, correct them and manage them — so every door
   an Admin has, they have. The backend's isNexusAdmin is the same rule; these two must
   agree or the UI offers a button the server refuses.

   THE PERSONA IS NOW 'admin' — mapAuthRole in App.jsx maps 'alloc' and 'alloclead' to
   it, because "the same access as admin" means the same UI, not the same handful of
   checks that happen to name both. An earlier version of this comment argued the
   opposite: that mapping them would erase them from every audience, label and filter.
   It would not. Those read `nexusRole` off the user record on the server, which still
   says 'alloc' / 'alloclead'; mapAuthRole decides only what this browser renders.

   So these lists are a backstop, not the live path: nothing reaches them holding a raw
   'alloc' today, and they stay correct if something ever does. */
export const NEXUS_ADMIN_ROLES = ['admin', 'alloc', 'alloclead'];
export const isNexusAdmin = (role) => (Array.isArray(role)
  ? role.some((r) => NEXUS_ADMIN_ROLES.includes(r))
  : NEXUS_ADMIN_ROLES.includes(role));

export const can = (role, allowed) => {
  if (!allowed) return true;
  return Array.isArray(role) ? role.some((r) => allowed.includes(r)) : allowed.includes(role);
};

/* ── view-only personas ───────────────────────────────────────────────────────
   Finance and Sales reach the Trainer Matrix and nothing else. The rule lives HERE
   rather than in App.jsx because Schedule needs it too, and importing it from App
   would close a cycle (App -> Schedule -> App) whose failure mode is an undefined
   import at module load rather than an error anyone would attribute to the cycle. */
export const VIEW_ONLY_PERSONAS = ['view'];
export const isViewOnly = (role) => VIEW_ONLY_PERSONAS.includes(role);
/* Everything else redirects here — for these roles the dashboard is not a page either. */
export const VIEW_ONLY_HOME = '/nexus/schedule?view=matrix';

/* §13 — student identities (names, roll numbers, LeetCode/GitHub handles) are PII and
   belong to the roles that run the delivery. Everyone else sees the same aggregates
   with no identities. Defined ONCE here because it governs four separate screens (the
   batch roster, the batch LeetCode/GitHub leaderboards, the program-wide LeetCode and
   GitHub pages, and the student detail page) and three copies of a security rule is
   how one of them silently drifts. An ALLOW-list, so a persona added later has to be
   granted access deliberately rather than inheriting it. */
/* SME sits with PM by the access model — an SME runs delivery on their programmes and
   needs the roster the PM needs. Trainer/TA stay off it: identities are not theirs. */
export const CAN_SEE_STUDENTS = ['admin', 'pm', 'sme', 'lead', 'alloc', 'alloclead'];

/**
 * A learner's handle → the public page it belongs to.
 *
 * Rosters are typed by hand and people paste what they have: a bare handle, a full
 * profile URL, or a URL with a trailing slash. All three are the same person, so all
 * three resolve here rather than at each of the four places that render a handle.
 * Returns '' for anything it cannot make a URL out of, and every caller treats that as
 * "render plain text, not a dead link" — a link that goes nowhere is worse than none.
 */
export const profileUrl = (platform, handle) => {
  const raw = String(handle || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const clean = raw.replace(/^@/, '').replace(/\/+$/, '').split('/').pop();
  if (!clean) return '';
  return platform === 'github'
    ? `https://github.com/${encodeURIComponent(clean)}`
    : `https://leetcode.com/u/${encodeURIComponent(clean)}/`;
};

/** The handle, as a link out to the platform. `stop` keeps a click off the row
 *  underneath — the row goes to OUR learner page, this goes to theirs, and a table
 *  that does both on one click does neither predictably. */
export function HandleLink({ platform, handle, children, className = 'n-ts mono' }) {
  const href = profileUrl(platform, handle);
  const text = children ?? handle;
  if (!href) return <span className={className}>{text || '—'}</span>;
  return (
    <a className={`${className} n-hlink`} href={href} target="_blank" rel="noreferrer"
      title={`Open ${handle} on ${platform === 'github' ? 'GitHub' : 'LeetCode'}`}
      onClick={(e) => e.stopPropagation()}>{text}</a>
  );
}
// gates ACCESS, so it reads the union rather than the primary
/* `fallback` is what somebody without the role sees instead — a sentence saying who can,
   where silence would read as a missing feature. */
export const RoleGate = ({ roles, children, fallback = null }) => (can(useRoles(), roles) ? children : fallback);

/* ── "this list is scoped, not empty" ─────────────────────────────────────────
   Feedback and audit rows name a trainer, and a trainer may read their own team's
   rows only (server: visibleTrainerKeys). Without this, a scoped page is
   indistinguishable from a broken one — the reader sees four rows where a colleague
   sees ninety and has no way to tell whether the rest are hidden, missing, or never
   existed. Say which it is, and say how many.

   Renders nothing for an unrestricted viewer, so the note never appears to the people
   who see everything. */
export const ScopeNote = ({ withheld, reason, what = 'rows', scope }) => {
  if (!withheld) return null;
  const n = Number(withheld);
  // crude but sufficient: the three nouns in use are rows / responses / audits / people
  const noun = n === 1 ? String(what).replace(/s$/, '') : what;
  return (
    <div className="n-note n-scope-note" role="status">
      <b>{scope === 'self' ? 'Showing your own data only.' : 'Showing your team only.'}</b>{' '}
      {n} more {noun} {n === 1 ? 'is' : 'are'} not shown.
      {reason ? <span className="n-scope-why"> {String(reason).charAt(0).toUpperCase() + String(reason).slice(1)}.</span> : null}
    </div>
  );
};


/* ── icons (Heroicons-style, outline) ─────────────────────────────────────── */
export const I = {
  dash: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>,
  programs: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 5h16M4 12h16M4 19h10" strokeLinecap="round" /><circle cx="19" cy="19" r="2.2" /></svg>,
  alloc: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0111 0" strokeLinecap="round" /><path d="M16 8h6M19 5v6" strokeLinecap="round" /></svg>,
  // calendar grid — the trainer matrix. Distinct from `sched` (a calendar with a
  // header bar) so the two nav items do not read as the same page.
  grid: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11M15 9v11" strokeLinecap="round" /></svg>,
  sched: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" /></svg>,
  feedback: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 5h16v11H9l-5 4V5z" strokeLinejoin="round" /><path d="M8 9h8M8 12h5" strokeLinecap="round" /></svg>,
  audits: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 11l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" /><path d="M5 4h14v16l-7-3-7 3V4z" strokeLinejoin="round" /></svg>,
  repl: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 7h13l-3-3M20 17H7l3 3" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  /* Heroicons arrow-path. `repl` is a SWAP — two arrows passing each other — which is
     the right glyph for replacing an allocation and the wrong one for "re-read the
     source": it says exchange, not refresh. */
  // Heroicons arrow-down-tray — the canon's Export glyph. The Matrix export borrowed
  // I.doc for want of one; both can use this now.
  reorder: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 7.5L7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  grip: <svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4" /><circle cx="15" cy="6" r="1.4" /><circle cx="9" cy="12" r="1.4" /><circle cx="15" cy="12" r="1.4" /><circle cx="9" cy="18" r="1.4" /><circle cx="15" cy="18" r="1.4" /></svg>,
  upload: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  download: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  sync: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992M2.985 14.652l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  doc: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M7 3h8l4 4v14H7V3z" strokeLinejoin="round" /><path d="M15 3v4h4M10 12h6M10 16h6" strokeLinecap="round" /></svg>,
  plus: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 5v14M5 12h14" strokeLinecap="round" /></svg>,
  /* ── row-action icons ─────────────────────────────────────────────────────
     Drawn in the same 24-box stroke style as the nav glyphs above rather than
     pulled from Heroicons, because the v3 pages have no Heroicons dependency and
     mixing two icon families in one table is exactly the kind of seam this design
     system exists to avoid. Sized by .n-xs.ico in the stylesheet. */
  copy: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 5.5A1.5 1.5 0 0013.5 4h-8A1.5 1.5 0 004 5.5v8A1.5 1.5 0 005.5 15" strokeLinecap="round" /></svg>,
  pencil: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 20h4L18.5 9.5a2.12 2.12 0 00-3-3L5 17v3z" strokeLinecap="round" strokeLinejoin="round" /><path d="M13.5 7.5l3 3" strokeLinecap="round" /></svg>,
  trash: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M9 7V5.5A1.5 1.5 0 0110.5 4h3A1.5 1.5 0 0115 5.5V7" strokeLinecap="round" strokeLinejoin="round" /><path d="M6.5 7l.9 12.1A1.5 1.5 0 008.9 20.5h6.2a1.5 1.5 0 001.5-1.4L17.5 7" strokeLinecap="round" strokeLinejoin="round" /><path d="M10.5 11v5.5M13.5 11v5.5" strokeLinecap="round" /></svg>,
  close: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" strokeLinecap="round" /></svg>,
  info: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 11.5v5M12 7.6v.01" strokeLinecap="round" /></svg>,
  chevL: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  chevR: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  chevLL: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M18 6l-6 6 6 6M12 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  chevRR: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M6 6l6 6-6 6M12 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  search: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4-4" strokeLinecap="round" /></svg>,
  chev: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  ext: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 3h7v7M21 3l-9 9" strokeLinecap="round" strokeLinejoin="round" /><path d="M9 5H5a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2v-4" strokeLinecap="round" /></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12l5 5 9-9" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  leet: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 21l-4.9 2.6.9-5.5-4-3.9 5.5-.8z" strokeLinejoin="round" /></svg>,
  gh: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M9 19c-3 1-4-1-5-2m5 4v-3.2c0-.8-.3-1.4-.7-1.8 2.6-.3 5.3-1.3 5.3-5.7a4 4 0 00-1.1-2.8 3.7 3.7 0 00-.1-2.8s-.9-.3-3 1a10 10 0 00-5 0c-2.1-1.3-3-1-3-1a3.7 3.7 0 00-.1 2.8A4 4 0 006 10.6c0 4.4 2.7 5.4 5.3 5.7-.3.3-.6.9-.6 1.8V21" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  bell: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" strokeLinecap="round" strokeLinejoin="round" /><path d="M13.7 21a2 2 0 01-3.4 0" strokeLinecap="round" /></svg>,
  /* A real envelope for the mail log. `inbox` is a TRAY and `doc` a page — both were
     near enough to reach for and wrong enough to read as something else in a rail where
     the icon is the only label. */
  mail: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  /* The allocation desk — a clipboard, i.e. the roster somebody works FROM. Distinct
     from `alloc` (a person with a plus, which is the act of allocating). */
  desk: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 5h14v16H5z" strokeLinejoin="round" /><path d="M9 3h6v3H9z" strokeLinejoin="round" /><path d="M9 11h6M9 15h4" strokeLinecap="round" /></svg>,
  inbox: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 12h5l2 3h4l2-3h5" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 5h16v14H4z" strokeLinejoin="round" /></svg>,
  // awaiting sign-off — a request has gone out but nothing is confirmed yet
  clock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  /* Lifecycle marks. The toolbar turned text into icons, and three of its actions had
     no glyph: holding delivery, resuming it, and declaring it finished. */
  pause: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9.5 5v14M14.5 5v14" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  play: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M7 4.8v14.4a.6.6 0 00.92.5l11.1-7.2a.6.6 0 000-1l-11.1-7.2a.6.6 0 00-.92.5z" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  /* A finish line, not a lock: a closed programme is delivered, not sealed. */
  finish: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 21V4M5 4h11l-1.8 3.2L16 10.5H5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  /* Staging — one step along the lifecycle, short of live. */
  stage: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 12h12M12 7l5 5-5 5M20 5v14" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  gear: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 00.34 1.87l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.87-.34 1.7 1.7 0 00-1.03 1.56V21a2 2 0 11-4 0v-.09A1.7 1.7 0 007.9 19.3a1.7 1.7 0 00-1.87.34l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.7 1.7 0 00.34-1.87 1.7 1.7 0 00-1.56-1.03H3a2 2 0 110-4h.09A1.7 1.7 0 004.7 7.9a1.7 1.7 0 00-.34-1.87l-.06-.06a2 2 0 112.83-2.83l.06.06a1.7 1.7 0 001.87.34H9.1a1.7 1.7 0 001.03-1.56V3a2 2 0 114 0v.09a1.7 1.7 0 001.03 1.56 1.7 1.7 0 001.87-.34l.06-.06a2 2 0 112.83 2.83l-.06.06a1.7 1.7 0 00-.34 1.87v.01a1.7 1.7 0 001.56 1.03H21a2 2 0 110 4h-.09a1.7 1.7 0 00-1.56 1.03z" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  lock: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4.5" y="10.5" width="15" height="10" rx="2" /><path d="M8 10.5V7a4 4 0 018 0v3.5" strokeLinecap="round" /></svg>,
  undo: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9h11a5 5 0 010 10h-6" strokeLinecap="round" strokeLinejoin="round" /><path d="M8 5L4 9l4 4" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  /* Person with a minus — taking somebody OFF a roster. Deliberately the mirror of
     `alloc` (person with a plus) so add and remove read as one pair, and deliberately
     NOT `trash`: removing a trainer from a pool ends a commitment, it does not delete
     the record of it. */
  userMinus: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0111 0" strokeLinecap="round" /><path d="M16 8h6" strokeLinecap="round" /></svg>,
  /* A medal — what somebody has been ASSESSED as able to teach. The competency
     profile is the only record of that for a freelancer, so it earns its own glyph
     rather than borrowing `doc` (a page) or `audits` (the audit shield). */
  /* A drawing pin seen from the side: head, shaft, point. Outline like everything else
     here — the FILLED state is the accent colour, not a different glyph, so a pinned and
     an unpinned row differ by colour rather than by shape. */
  client: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 21V6.5a1 1 0 01.7-.95l7-2.3a1 1 0 011.3.95V21" strokeLinecap="round" strokeLinejoin="round" /><path d="M13 10h6a1 1 0 011 1v10" strokeLinecap="round" strokeLinejoin="round" /><path d="M3 21h18M7 8.5v0M7 12v0M7 15.5v0M16.5 14v0M16.5 17.5v0" strokeLinecap="round" /></svg>,
  /* A warning triangle — failure, distinct at a glance from the bell that means
     "somebody is being told about this". */
  alert: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M10.3 3.9 1.9 18a2 2 0 001.7 3h16.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" strokeLinecap="round" strokeLinejoin="round" /><path d="M12 9v4" strokeLinecap="round" /><path d="M12 17v.01" strokeLinecap="round" /></svg>,
  pin: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 4h6M10 4v6.2L7.2 13A1 1 0 008 14.6h8a1 1 0 00.8-1.6L14 10.2V4" strokeLinecap="round" strokeLinejoin="round" /><path d="M12 14.6V21" strokeLinecap="round" /></svg>,
  medal: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="15" r="5" /><path d="M8.4 3l2.3 6.3M15.6 3l-2.3 6.3" strokeLinecap="round" /></svg>,
  /* Look at it, don't act on it. `search` (a magnifier) means "find among many"; this
     one means "read this one before deciding", which is what a review control does. */
  eye: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" strokeLinejoin="round" /><circle cx="12" cy="12" r="2.9" /></svg>,
};

/* empty state — used by DataTable and page-level "nothing here" */
/* Download the blank Excel template for one of the SharePoint-backed documents.
   The sheets are generated from the same spec the parsers define (templates.js), so
   the file a user gets always matches what the server will accept — the alternative,
   a committed .xlsx, drifts silently and fails as "no data" rather than as an error. */
/* `label` omitted renders the icon alone — for toolbars where three text buttons
   crowd out the heading they sit beside. The title still carries the full explanation,
   and aria-label names it for anyone not seeing the icon. */
export function TemplateButton({ kind, program, batch, label, tip, className = 'n-btn ghost' }) {
  const toast = useToast();
  const spec = TEMPLATES[kind];
  const bare = label === undefined || label === null || label === '';
  return (
    <button
      type="button"
      className={`${className}${bare ? ' ico' : ''}`}
      title={bare ? `Download the ${spec?.label || 'template'} template — ${spec?.hint || ''}`.trim() : spec?.hint}
      aria-label={bare ? `Download the ${spec?.label || 'template'} template` : undefined}
      onClick={() => {
        try { toast(`Template downloaded · ${downloadTemplate(kind, { program, batch })}`); }
        catch (e) { toast(e.message || 'Could not build the template'); }
      }}
    >
      {I.doc}{bare ? null : label}
      {/* So a template button in a header toolbar wears the same instant tooltip as the
          glyphs beside it, instead of a native one that arrives a second later. */}
      {tip && <span className="n-ttip">{tip}</span>}
    </button>
  );
}

/**
 * Why a platform dashboard is thin, when it is.
 *
 * GitHub answers 0 for everything it cannot actually read, and a wall of zeroes is
 * indistinguishable from a cohort that wrote no code. Three separate things cause it and
 * each has a different fix, so each is stated rather than averaged into one apology:
 *
 *   no handles  → nothing to ask about. A roster problem, not a GitHub one.
 *   no token    → 60 requests an hour for the whole host, and no GraphQL at all.
 *   no headroom → the hour's budget is spent; it comes back on its own.
 *
 * Renders NOTHING when the platform is healthy and handles exist — a banner that is
 * always there stops being read.
 */
/* An instant as the reader's wall clock, zone named so it is unambiguous. */
const clockOf = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  let zone = '';
  try {
    zone = new Intl.DateTimeFormat([], { timeZoneName: 'short' })
      .formatToParts(d).find((x) => x.type === 'timeZoneName')?.value || '';
  } catch { zone = ''; }
  return zone ? `${t} ${zone}` : t;
};

export function PlatformNote({ platform, withUsername, total }) {
  if (!platform) return null;
  const noHandles = total != null && !withUsername;
  const spent = platform.remaining != null && platform.remaining <= 5;
  if (!noHandles && platform.hasToken && !spent) return null;

  const lines = [];
  if (noHandles) {
    lines.push(`None of the ${total} learners here has a GitHub handle on the roster, so there is nothing to look up. Add handles via Manage Roster.`);
  }
  if (!platform.hasToken) lines.push(platform.note);
  else if (spent) {
    lines.push(`GitHub's hourly budget is spent (${platform.remaining} of ${platform.limit} left).`
      /* The reader's own clock. `resetAt` is an ISO instant and slicing characters 11..16
         out of it prints UTC — five and a half hours away from what the person reading
         this has on their wall, which is the one number the sentence exists to give. */
      + (platform.resetAt ? ` It resets at ${clockOf(platform.resetAt)}.` : ''));
  }

  return (
    <div className="n-card" style={{ background: 'color-mix(in srgb, var(--warn) 7%, var(--bg2))' }}>
      <div className="n-row" style={{ gap: 10, alignItems: 'flex-start' }}>
        <span style={{ color: 'var(--warn)', display: 'flex', marginTop: 1 }}>{I.info}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="n-tm">These numbers are not the whole picture</div>
          {lines.map((l) => <div className="n-ts" key={l} style={{ marginTop: 3 }}>{l}</div>)}
        </div>
      </div>
    </div>
  );
}

export function Empty({ icon, title = 'Nothing here yet', hint }) {
  return (
    <div className="n-empty-state">
      <span className="n-empty-ic">{icon || I.inbox}</span>
      <div className="n-empty-t">{title}</div>
      {hint && <div className="n-empty-h">{hint}</div>}
    </div>
  );
}

/* ── toast ─────────────────────────────────────────────────────────────────── */
/* ══════════════════════════════════════════════════════════════════════════════
   NOTIFICATIONS.

   These used to be a single line, on screen for 2.6 seconds, unclickable, and
   `white-space: nowrap` — so the longest and most useful messages ("the resource, their
   lead and the affected programme have been mailed") were the ones most likely to be cut
   off and gone before they were read.

   Three things changed:

   HOW LONG. 2.6s is enough for "Saved" and not for a sentence. The timer is now a
   reading time — a base plus about 55ms a character, capped — so a short confirmation
   still gets out of the way quickly and a long one stays. Hovering stops the clock
   entirely: if somebody is reading it, it has no business disappearing.

   CLICKABLE. The message is the summary; the modal is the whole of it, with the time it
   arrived and the ones before it. A notification that flashed past while you were
   looking elsewhere is recoverable rather than lost, which is the actual complaint.

   HISTORY. The last ten, kept in memory for the session. Not persisted: these are
   transient by nature, and a notification worth keeping belongs in the activity log.
   ══════════════════════════════════════════════════════════════════════════════ */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

/* Long enough to read, short enough not to loiter. Measured against the real messages:
   "Saved" is gone in four seconds, the longest in the codebase gets about twelve. */
const readMs = (m) => Math.min(14000, Math.max(4000, 2600 + String(m || '').length * 55));

/* What kind of message it is, at a glance: colour AND icon, so the difference survives
   colour blindness. See toastTone.js for how an untagged message is classified. */
const TONE_ICON = {
  success: I.check,
  error: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" strokeLinecap="round" /></svg>,
  warn: I.alert,
  info: I.info,
};
const TONE_TITLE = { success: 'Done', error: 'Did not go through', warn: 'Needs your input', info: 'For your information' };

/* `scope` — the kit's root classes (e.g. 'nx3 cereb light') for an app whose own root is not
   `.nx3`: the toast and its detail are drawn inside them, so they are styled there too. Cerebro
   had no provider at all until 25 Nov 2026, so every toast in it — a refused Submit included —
   went to the context's empty default and nobody saw it. */
export function ToastProvider({ children, scope = '' }) {
  const [current, setCurrent] = useState(null);     // { id, msg, detail, at }
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);          // the detail modal
  const [log, setLog] = useState([]);               // most recent first
  const tRef = useRef();
  const pausedRef = useRef(false);

  const arm = useCallback((ms) => {
    clearTimeout(tRef.current);
    tRef.current = setTimeout(() => { if (!pausedRef.current) setShow(false); }, ms);
  }, []);

  /* `toast(message)` is the whole of the existing surface and still is. The options are
     additive, so no call site has to change to keep working. */
  const toast = useCallback((m, opts = {}) => {
    /* say why, not the status code (26 Nov 2026) — a technical message is put in words; the
       server's own text stays in Details for whoever looks into it */
    const raw = String(m ?? '');
    const ex = explain(raw);
    const msg = ex.message;
    const t0 = toneOf(raw, opts.tone);
    const tone = ex.changed && t0 === 'success' ? 'error' : t0;
    const detail = [opts.detail, ex.changed ? `What the server said: ${raw}` : ''].filter(Boolean).join('\n\n');
    const entry = { id: Date.now() + Math.random(), msg, tone, detail, at: new Date() };
    setCurrent(entry);
    setLog((l) => [entry, ...l].slice(0, 10));
    setShow(true);
    // a failure is the one worth reading twice
    arm(readMs(m) * (tone === 'error' ? 1.5 : 1));
  }, [arm]);

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      {(current || open) && scope ? <span className={scope} style={{ display: 'contents' }}>{renderToast()}</span> : renderToast()}
    </ToastCtx.Provider>
  );
  function renderToast() {
    return <>
      {current && (
        <button
          type="button"
          className={`n-toast t-${current.tone || 'success'}${show ? ' show' : ''}`}
          /* Hover holds it open — reading is the one thing that should stop the clock. */
          onMouseEnter={() => { pausedRef.current = true; clearTimeout(tRef.current); }}
          onMouseLeave={() => { pausedRef.current = false; arm(2200); }}
          onClick={() => { pausedRef.current = true; clearTimeout(tRef.current); setOpen(true); }}
          title="Open this notification"
        >
          <span className="n-toast-ic" aria-label={TONE_TITLE[current.tone] || ''}>{TONE_ICON[current.tone] || I.check}</span>
          <span className="n-toast-m">{current.msg}</span>
          <span className="n-toast-more">Details</span>
        </button>
      )}
      {open && (
        <ToastDetail
          entry={current}
          log={log}
          onClose={() => { setOpen(false); pausedRef.current = false; setShow(false); }}
        />
      )}
    </>;
  }
}

/* The modal grows from the toast's own corner rather than appearing in the middle, so
   the connection between what was clicked and what opened is visible rather than
   inferred. Honours prefers-reduced-motion, where it simply appears. */
function ToastDetail({ entry, log, onClose }) {
  /* Browser time on purpose — a person reads this where they are, and the clock they
     compare it against is their own. */
  const when = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const earlier = (log || []).filter((x) => x.id !== entry?.id);

  /* THE PORTAL CARRIES ITS OWN THEME. Everything this modal paints with lives on `.nx3`
     — `--bg3`, `--brd`, `--tx` are declared there and on `.nx3.light`, nowhere else. A
     portal mounts on document.body, OUTSIDE that element, so every one of those vars
     resolves to nothing and `background:var(--bg3)` computes to `transparent`.

     On dark that is nearly invisible: a see-through panel over a dark scrim still reads
     as a dark panel. On light it is the bug — the page shows straight through the modal
     and the text sits on whatever happens to be behind it. So the theme is read off the
     app root at open time and stamped on the overlay, and the stylesheet gives the
     portal its own solid values for both. */
  const light = typeof document !== 'undefined'
    && !!document.querySelector('.nx3.light');

  return createPortal((
    <div className={`n-tdl-ov${light ? ' light' : ''} t-${entry?.tone || 'success'}`} onClick={onClose} role="presentation">
      <div className="n-tdl" role="dialog" aria-modal="true" aria-label="Notification"
        onClick={(e) => e.stopPropagation()}>
        <div className="n-tdl-hd">
          <span className="n-tdl-ic">{TONE_ICON[entry?.tone] || I.check}</span>
          <div className="n-tdl-t">{TONE_TITLE[entry?.tone] || 'Notification'}</div>
          <span className="n-tdl-when mono">{entry ? when(entry.at) : ''}</span>
          <button type="button" className="n-tdl-x" onClick={onClose} aria-label="Close">{I.close}</button>
        </div>
        <div className="n-tdl-msg">{entry?.msg}</div>
        {entry?.detail && <div className="n-tdl-detail">{entry.detail}</div>}
        {earlier.length > 0 && (
          <>
            <div className="n-tdl-sub">Earlier this session</div>
            <ul className="n-tdl-log">
              {earlier.map((x) => (
                <li key={x.id} className={`t-${x.tone || 'success'}`}>
                  <span className="n-tdl-dot" aria-hidden="true" />
                  <span className="mono n-tdl-when">{when(x.at)}</span>
                  <span>{x.msg}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  ), document.body);
}

/* ── primitives ────────────────────────────────────────────────────────────── */
/* ── A HEADER TOOLBAR BUTTON ──────────────────────────────────────────────────
   One glyph, and the words it replaced on hover. Used where a header had grown a row of
   full-size text buttons — a programme carried eleven — which at that count reads as a
   paragraph rather than a toolbar.

   `label` is not decoration: it is the tooltip, the accessible name and the native
   title, so the action is reachable by pointer, by screen reader and by the reader who
   waits. There is no way to render one of these without saying what it does.

   `danger` is carried at rest rather than on hover, because which button destroys
   something is the one thing nobody should have to discover by pointing at it. */
export const ToolButton = ({ icon, label, onClick, danger, disabled, hint }) => (
  <button type="button" className={`n-tbtn${danger ? ' danger' : ''}`}
    onClick={onClick} disabled={disabled} title={label} aria-label={label}>
    {icon}
    <span className="n-ttip">{hint ? `${label} — ${hint}` : label}</span>
  </button>
);

/* ── ONE CONTROL FOR A LIFECYCLE ──────────────────────────────────────────────
   Where a header offered three or four one-way steps — go live, pause, close, cancel —
   as separate glyphs, they read as four more grey squares among the routine ones and
   the thing you came to do was the hardest to find. This is the step itself: a button
   that SAYS where the programme is, opening a short menu of where it can go next.

   Each destination carries its own colour and its own consequence, because they are not
   interchangeable: going live notifies trainers, pausing keeps the allocations,
   cancelling releases them. A menu has room to say that; a row of icons does not.

   Renders NOTHING when there is nowhere to go — a closed programme has no next step,
   and a disabled dropdown onto an empty list is a control that only disappoints. */
export function ActionMenu({ label, icon, tone = '', items = [], title }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    /* mousedown, not click: a menu that closes on click would fire the document handler
       and the item's own handler in an order that depends on where the press landed. */
    const onDoc = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const live = items.filter(Boolean);
  if (!live.length) return null;
  return (
    <div className="n-amenu" ref={wrap}>
      <button type="button" title={title} aria-haspopup="menu" aria-expanded={open}
        className={`n-amenu-btn${tone ? ` t-${tone}` : ''}${open ? ' on' : ''}`}
        onClick={() => setOpen((o) => !o)}>
        {icon}<span>{label}</span>{I.chev}
      </button>
      {open && (
        <div className="n-amenu-pop" role="menu">
          {live.map((it) => (it.heading
            /* a quiet label that groups the items under it (24 Nov 2026 — "Move back") */
            ? <div key={`h-${it.heading}`} className="n-amenu-h" role="presentation">{it.heading}</div>
            : (
            <button type="button" role="menuitem" key={it.label}
              className={`n-amenu-item${it.tone ? ` t-${it.tone}` : ''}`}
              onClick={() => { setOpen(false); it.onRun(); }}>
              <span className="n-amenu-ic">{it.icon}</span>
              <span className="n-amenu-txt">
                <b>{it.label}</b>
                {it.hint && <span>{it.hint}</span>}
              </span>
            </button>
          )))}
        </div>
      )}
    </div>
  );
}

/* Separates the routine actions from the ones that end things. */
export const ToolSep = () => <span className="n-hbar-sep" aria-hidden="true" />;

export const Badge = ({ tone = 'b-m', children, style }) => <span className={`n-bdg ${tone}`} style={style}>{children}</span>;

/**
 * The explanation that used to be a paragraph under a card title.
 *
 * Every panel in Nexus carried a sentence saying how its number was derived, which is
 * honest and worth keeping — but eighty-one of them, stacked above the data, pushed the
 * first row of the Activity tab to 503px on a 1080px screen. Half the fold spent on
 * prose that is read once and then skipped forever.
 *
 * So the prose moves behind a mark rather than being deleted. The one clause that stops
 * somebody MISREADING the number stays on the card; the paragraph that explains where it
 * came from lives here, a pointer away. Focusable, so it is not mouse-only, and it
 * carries its text as the accessible name because a tooltip nobody can reach is the same
 * as no tooltip.
 */
export function Why({ children, label }) {
  const text = label || (typeof children === 'string' ? children : 'More about this');
  /* Opens to the LEFT when a tooltip would not fit to the right of the mark — inside
     its dialog if it is in one, else the window. Measured when it opens, so the same
     ⓘ is right wherever a layout happens to put it. */
  const [flip, setFlip] = useState(false);
  const measure = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const box = e.currentTarget.closest('.n-modal')?.getBoundingClientRect() || { right: window.innerWidth };
    setFlip(r.left + 340 > box.right);
  };
  return (
    <span className={`n-why${flip ? ' r' : ''}`} tabIndex={0} role="note" aria-label={text} onMouseEnter={measure} onFocus={measure}>
      {I.info}
      <span className="n-ttip wrap">{children}</span>
    </span>
  );
}

/**
 * The Delivery ID, wherever a programme is named.
 *
 * It is the id the CLIENT and the deployment tracker know the work by, so it is the
 * only handle that lets somebody check a Nexus screen against a spreadsheet nobody in
 * Nexus controls. It existed on the register, the matrix tile and the engagements
 * table, and nowhere else — so cross-checking a programme meant opening a third page.
 *
 * A programme holds MANY: one sales order routinely spans several deployments, so this
 * takes the list and renders all of them. A batch quotes one of its programme's, and a
 * blank one inherits the first — `inherited` says so rather than showing a different id
 * with no explanation of where it came from.
 *
 * Renders NOTHING when there is no id. A badge reading "—" would imply the field is
 * meaningfully empty, when the truth is that this programme has not been mapped to the
 * register yet, which the Delivery Mapping page is the place to say.
 */
export function DeliveryBadge({ id, ids, inherited = false, title }) {
  const list = (ids && ids.length ? ids : [id]).filter(Boolean);
  if (!list.length) return null;
  return (
    <span className="n-delb-wrap">
      {list.map((d) => (
        <span key={d} className={`n-delb${inherited ? ' inh' : ''}`}
          title={title || (inherited
            ? `Delivery ID ${d} — inherited from the programme`
            : `Delivery ID ${d} — the id the client and the deployment tracker know this by`)}>
          {d}
        </span>
      ))}
    </span>
  );
}

/* "x seconds ago" for freshness read-outs. Coarse on purpose — a live indicator
   ticking every second draws the eye away from the data it describes. */
export function agoText(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}

/* ── LiveBadge ─────────────────────────────────────────────────────────────────
   Says, honestly, how current the data on screen is for a SharePoint-backed view:
   when this view last synced, and when the underlying workbook itself last changed.
   It re-renders on a timer purely so "synced 12s ago" doesn't freeze.

   `sourceLastModified` matters as much as the check time: it tells a reader whether
   nothing is changing because nobody has edited the sheet, versus because the page
   has stopped polling. Those look identical without it. */
export function LiveBadge({ updatedAt, sourceLastModified, intervalMs = 20000, error, onRefresh, busy, compact = false }) {
  // keeps the "synced 2m ago" text honest; no network, and needed whether or not
  // there is a poll behind it — but not while the tab is hidden, where the label is
  // being read by nobody and is corrected the instant it comes back
  useTicker(5000);
  /* `intervalMs: 0` means the page reads on demand — when a programme is picked, when
     the reader returns to the tab, and when they press ↻ — with no standing timer.
     The badge has to say that rather than "Live": a dot promising a sync every 20s
     above data nothing is re-reading is the most confident kind of wrong. Staleness is
     also meaningless without a poll, so only a real error marks the dot. */
  const polling = intervalMs > 0;
  const stale = !!error || (polling && !!updatedAt && Date.now() - updatedAt > intervalMs * 3);
  const src = sourceLastModified ? new Date(sourceLastModified) : null;
  const srcText = src && !Number.isNaN(src.getTime()) ? agoText(src.getTime()) : null;
  return (
    <span className="n-live" title={[
      error ? `Last sync failed: ${error.message || error}. Showing the last good data.`
        : polling
          ? `Auto-syncs with SharePoint every ${Math.round(intervalMs / 1000)}s, and immediately when you return to this tab.`
          : 'Read when you opened this, and again whenever you come back to this tab. Press ↻ to re-read the workbook now.',
      /* compact: the dot, the word and ↻ — the times move into this tooltip. */
      compact && updatedAt ? `Synced ${agoText(updatedAt)}.` : null,
      srcText ? `Workbook last changed ${srcText} (${src.toLocaleString()})` : null,
      'An edit appears once SharePoint has finished syncing it.',
    ].filter(Boolean).join('\n')}>
      <i className={`n-live-dot${stale ? ' stale' : ''}`} />
      {error ? 'Reconnecting' : (polling ? (stale ? 'Reconnecting' : 'Live') : 'Synced')}
      {!compact && updatedAt && <span className="n-live-sub">· synced {agoText(updatedAt)}</span>}
      {/* The sheet's own date and time, always — compact included (Karan, 10 Nov). */}
      {srcText && <span className="n-live-sub">· sheet updated <b className="mono">{stampAt(src)}</b></span>}
      {onRefresh && (
        <button type="button" className="n-live-btn" disabled={busy} onClick={onRefresh}
          title="Re-read the workbook now, skipping change detection">{busy ? '…' : '↻'}</button>
      )}
    </span>
  );
}
/* ── SourceStamp ───────────────────────────────────────────────────────────────
   When the SharePoint file behind a page last changed — a date and a time, not only
   "3h ago" — and when Nexus read it. These pages are only as current as somebody's last
   upload, so the date says whether a figure is this morning's or last week's. A link
   when the file has one. (Karan, 10 Nov.) */
const IST = { timeZone: 'Asia/Kolkata' };
export const stampAt = (d) => {
  const t = d ? new Date(d) : null;
  if (!t || Number.isNaN(t.getTime())) return '';
  return `${t.toLocaleDateString('en-GB', { ...IST, day: 'numeric', month: 'short', year: 'numeric' })}, ${t.toLocaleTimeString('en-GB', { ...IST, hour: '2-digit', minute: '2-digit' })}`;
};
const ageOf = (d) => {
  const ms = Date.now() - new Date(d).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '';
  const h = ms / 3.6e6;
  if (h < 1) return `${Math.max(1, Math.round(ms / 6e4))}m ago`;
  if (h < 48) return `${Math.round(h)}h ago`;
  return `${Math.round(h / 24)} days ago`;
};
export function SourceStamp({ label = 'Updated', at, file = '', url = '', read = null, readLabel = 'read', stale = 7, atTip = 'Last changed in SharePoint' }) {
  if (!at && !read) return null;
  const old = at && (Date.now() - new Date(at).getTime()) / 864e5 > stale;
  const body = (
    <>
      {I.clock}
      {at ? <><span className="n-stamp-l">{label}</span><b className="mono">{stampAt(at)}</b><em>{ageOf(at)}</em></> : <span className="n-stamp-l">Source date unknown</span>}
      {read && <span className="n-stamp-r">· {readLabel} <span className="mono">{stampAt(read)}</span></span>}
    </>
  );
  const title = [file && `File: ${file}`, at && `${atTip}: ${stampAt(at)} IST`, read && `Read by Nexus: ${stampAt(read)} IST`,
    old ? (atTip === 'Last changed in SharePoint' ? `Not changed for over ${stale} days.` : `Over ${stale} days old.`) : ''].filter(Boolean).join('\n');
  return url
    ? <a className={`n-stamp${old ? ' old' : ''}`} href={url} target="_blank" rel="noreferrer" title={`${title}\nOpen the file`}>{body}</a>
    : <span className={`n-stamp${old ? ' old' : ''}`} title={title}>{body}</span>;
}
export const Bar = ({ pct, style }) => <div className="n-bar" style={style}><i style={{ width: `${pct}%`, ...(pct < 40 ? { background: 'linear-gradient(90deg,var(--orange),var(--warn))' } : {}) }} /></div>;
// `role` tints the avatar per §3 (PM / SME / Trainer / TA each get their own colour)
export const Avatar = ({ children, more, size = 26, style, role }) => (
  <span className={`n-avt${more ? ' more' : ''}${role ? ` av-${String(role).toLowerCase()}` : ''}`}
    style={{ width: size, height: size, ...style }}>{children}</span>
);

/* staffing health viz — replaces on-track/behind status badges */
export function Staffing({ trainer, ta, needTa = true }) {
  return (
    <div className="n-row" style={{ gap: 5 }}>
      <span className={`n-sf ${trainer ? 'ok' : 'gap'}`} title={trainer ? `Trainer: ${trainer}` : 'Trainer gap'}>T</span>
      {needTa && <span className={`n-sf ${ta ? 'ok' : 'gap'}`} title={ta ? `TA: ${ta}` : 'TA gap'}>TA</span>}
    </div>
  );
}
/* fill meter — segmented health bar for a pool (allocated / required) */
export function FillMeter({ filled, required }) {
  const pct = Math.round(100 * filled / Math.max(1, required));
  const tone = pct >= 100 ? 'ac' : pct >= 70 ? 'warn' : 'bad';
  return (
    <div className="n-row" style={{ gap: 8 }}>
      <div className="n-bar" style={{ width: 84 }}><i style={{ width: `${Math.min(100, pct)}%`, background: pct >= 100 ? 'linear-gradient(90deg,var(--ac-deep),var(--ac))' : pct >= 70 ? 'linear-gradient(90deg,var(--orange),var(--warn))' : 'var(--bad)' }} /></div>
      <span className="mono n-ts" style={{ color: `var(--${tone})`, minWidth: 42 }}>{filled}/{required}</span>
    </div>
  );
}

export function Spark({ data, height = 30 }) {
  const max = Math.max(...data, 1);
  return <div className="n-spark" style={{ height }}>{data.map((v, i) => <i key={i} className={v === max ? 'hi' : ''} style={{ height: `${(v / max) * 100}%` }} />)}</div>;
}

/**
 * A glass stat tile.
 *
 * `risk` ('warn' | 'bad') marks a tile that needs attention. It does NOT colour the
 * number — a coloured KPI is the one thing the canon is explicit about — it lights the
 * 2px top line that is otherwise a hover flourish, and puts a dot beside the label.
 * The figure stays in primary text and stays readable; the tile carries the alarm.
 *
 * `onClick` makes the tile a real control: a number that names a problem should take
 * you to the thing it is counting. A clickable tile renders as a <button> so it is
 * keyboard-reachable and focusable, which a div with a handler is not.
 */
export function StatCard({ label, icon, value, unit, sub, tone, risk, onClick, title }) {
  const cls = `n-stat${risk ? ` risk-${risk}` : ''}${onClick ? ' is-link' : ''}`;
  const body = (
    <>
      <div className="n-stat-l">
        <span>{label}{risk && <s className="n-stat-dot" aria-hidden="true" />}</span>
        {icon && icon}
      </div>
      <div className="n-stat-v" style={tone ? { color: `var(--${tone})` } : undefined}>{value}{unit && <small>{unit}</small>}</div>
      {sub && <div className="n-stat-s">{sub}</div>}
    </>
  );
  if (!onClick) return <div className={cls} title={title}>{body}</div>;
  return <button type="button" className={cls} onClick={onClick} title={title}>{body}</button>;
}

/**
 * `tabs` is a SLOT, not a child, and that is the whole point.
 *
 * Passed among `children` the pane tabs landed inside `.n-act`, which `.n-phead`
 * right-aligns as one block — so the tabs' position depended on the combined width of
 * everything beside them. Learner Feedback carries a batch picker that Audits does not,
 * so switching between two panes of the SAME page moved their own tab strip sideways.
 * A control you click to switch views cannot move when you switch views.
 *
 * The slot pins them to the TOP RIGHT of the header, on the title's line. Their right
 * edge is the header's right edge — fixed — and the strip is the same width on both
 * panes of a pair, so the position is identical on every page that has tabs. The
 * actions wrap to the line below and can grow or shrink without moving anything.
 */
/* ── WHERE A TAB'S OWN ACTIONS GO ────────────────────────────────────────────────────
   A module's tabs each grew their own home for their actions. On one programme they sat
   at seven different places — card heads at y=251, 253, 261, 315 and 323, a row of their
   own at 289, loose on the page at 668 and 938, and x anywhere from 478 to 1635. Nothing
   about the first tab told you where to look on the second.

   So a tab that acts on ITSELF hands its actions up to the page header, which is the one
   thing that does not move. A tab with several cards does NOT: "Add batch" belongs to the
   batches table it adds to, and lifting it away from that table would trade one confusion
   for a worse one. The test is whose content the action changes — the tab's, or one card
   among several.

   Done with context rather than a portal deliberately: a portal to document.body escapes
   `.nx3` and every scoped custom property with it, which is a trap this codebase has
   already paid for once. */
const HeaderSlotCtx = createContext(null);

/** Wraps a page whose tabs publish actions into its header.
 *
 * `at="tabs"` puts the slot at the end of the tab strip instead (TabSlot). A programme's
 * header already carries a full row of programme actions, and a tab's tools added to it
 * wrapped the toolbar onto two rows — so on those pages a tab's tools sit on the tabs
 * row: still one place that does not move, and visibly the tab's, not the programme's. */
export function HeaderSlotProvider({ children, at = 'header' }) {
  /* The slot's DOM NODE, not its contents. A ref callback sets it once on mount, so this
     state settles immediately instead of being rewritten on every render. */
  const [node, setNode] = useState(null);
  const value = useMemo(() => ({ node, setNode, at }), [node, at]);
  return <HeaderSlotCtx.Provider value={value}>{children}</HeaderSlotCtx.Provider>;
}

/** PageHeader's own end of the wire: the empty node a tab's actions are portalled into. */
function HeaderSlotTarget({ where = 'header' }) {
  const ctx = useContext(HeaderSlotCtx);
  if (!ctx || (ctx.at || 'header') !== where) return null;
  return <div className={`n-act-slot${where === 'tabs' ? ' at-tabs' : ''}`} ref={ctx.setNode} />;
}
/** The tab strip's end of the wire, for a HeaderSlotProvider with at="tabs". */
export const TabSlot = () => <HeaderSlotTarget where="tabs" />;

/**
 * A record's views as a full-width strip with their names (Karan, 10 Nov — the icon
 * switch hid them). Used by the programme, batch and engagement pages. `children` go on
 * the line beneath the strip: a view's own actions (a TabSlot) or a caption chip.
 * options: [{ value, label, icon }]
 */
export function ViewStrip({ label, value, options, onChange, children }) {
  return (
    <div className="n-ptabs">
      <div className="n-tabs n-tabs-fill" role="tablist" aria-label={label}>
        {options.map((o) => (
          <button type="button" role="tab" aria-selected={value === o.value} key={o.value} className={value === o.value ? 'on' : ''}
            onClick={() => onChange(o.value)}>
            {o.icon || I.dash}{o.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

/**
 * A tab's own actions, rendered up in the page header.
 *
 * CARRYING THE JSX IN STATE DOES NOT WORK, and the way it fails is worth recording: the
 * actions are a new object on every render, so an effect that publishes them re-renders
 * the provider, which re-renders the tab, which builds new actions — 410 "Maximum update
 * depth exceeded" in one page load. A portal has no such cycle: the content re-renders
 * with its owner and simply lands somewhere else in the tree.
 *
 * The target is inside `.nx3`, which is the whole point. A portal to document.body
 * escapes the scope every `--ac`, `--bg3` and `--brd` in this kit is defined on, and
 * renders a toolbar with no colours at all. This one stays within it.
 */
export function HeaderActions({ children }) {
  const ctx = useContext(HeaderSlotCtx);
  if (!ctx?.node) return null;
  return createPortal(children, ctx.node);
}

/**
 * The facts about a record, as icon-led chips rather than a run-on mono line.
 *
 * A detail page used to open with its identity typed out as one string —
 * "NX3-PRG-145 · 23 Sept → 06 Oct · full day · 1 batches · 1 trainers + 0 TAs required" —
 * which is five different kinds of fact separated by interpuncts and readable only
 * left-to-right. An icon per kind makes it scannable: you look for the calendar when you
 * want the dates, instead of reading until you reach them.
 *
 * `items` are {icon, value, label} and anything falsy is dropped, so a caller can list
 * every fact a record MIGHT have without guarding each one. `label` is the accessible
 * name and the tooltip — the icon alone says "calendar", not "the window it runs in".
 */
export function MetaBar({ items = [] }) {
  const live = items.filter((x) => x && x.value !== '' && x.value != null && x.value !== false);
  if (!live.length) return null;
  return (
    <div className="n-meta">
      {live.map((x, i) => (
        <span className="n-meta-i" key={x.label || i} title={x.label}>
          {x.icon}
          <span className="n-meta-v">{x.value}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * `sub` is for LIVE META, not for a description of the page.
 *
 * Every page used to open with a sentence saying what it was — "Match open seats to
 * candidates and track live allocations" above a page titled Allocation, in a rail whose
 * icon is already lit. Twenty-five of them, each one read once and skipped forever,
 * each one costing a line above the fold on a screen where the first row of data had
 * already fallen to y=503.
 *
 * What survives is what a title cannot say: a programme's code and dates, a count, the
 * scope a reader is seeing. Anything that merely explains the page moves to `why` — the
 * ⓘ beside the title — where it is one hover away instead of permanently in the way.
 */
export function PageHeader({ title, sub, why, tabs, children }) {
  return (
    <div className="n-phead">
      <div>
        <div className="n-title">{title}{why && <Why>{why}</Why>}</div>
        {sub && <div className="n-sub">{sub}</div>}
      </div>
      <div className="n-act">
        {/* The active tab's actions land here. The divider is a border on the slot
            itself, so it appears only when a tab has actually published something —
            `:empty` doing the job a conditional would otherwise have to. */}
        <HeaderSlotTarget />
        {children}
      </div>
      {tabs && <div className="n-phead-tabs">{tabs}</div>}
    </div>
  );
}

/* Pane tabs — the toggle that lets two adjacent questions share one sidebar icon.
   Schedule pioneered this (Schedule | Trainer Matrix); Coding, Quality and Allocation
   now use the same control so the pattern reads identically wherever it appears. The
   active pane lives in the URL so a link opens on the right side, and it sits in the
   PageHeader's action slot rather than above the page, which would look bolted on. */
/**
 * The page's heading, as a switch between the views behind one rail icon — Programs |
 * Engagements, Learner | Audit feedback, LeetCode | GitHub, the Schedule's views, a
 * tab's Week | Day. It REPLACES the heading rather than sitting beside one: the view
 * you are on reads as the title (icon + name), every other view is its icon alone,
 * which opens out to its name on hover, and a click switches. One control, so the
 * gesture is the same on every page. `size="sm"` inside a card or a tab's top row.
 * `options` are { value, label, sub, icon }; `sub` is the tooltip.
 */
export function ModuleSwitch({ options, value, onChange, label = 'Switch module', size }) {
  return (
    <div className={`n-modsw${size === 'sm' ? ' sm' : ''}`} role="tablist" aria-label={label}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} type="button" role="tab" aria-selected={on} aria-label={o.label}
            className={on ? 'on' : ''} onClick={() => !on && onChange(o.value)}
            title={on ? (o.sub || o.label) : `Switch to ${o.label}${o.sub ? ` — ${o.sub.toLowerCase()}` : ''}`}>
            {/* an optional count rides on the icon, so a collapsed view still says
                something is waiting in it */}
            <span className="n-modsw-ic">{o.icon}{o.count > 0 && <i className="n-modsw-n mono">{o.count > 99 ? '99+' : o.count}</i>}</span>
            <span className="n-modsw-t"><b>{o.label}</b></span>
          </button>
        );
      })}
    </div>
  );
}

/* Pane tabs — a plain segmented choice WITHIN a view (a picker's tracks). A switch
   between modules or views is ModuleSwitch, the heading, not this. */
export function PaneTabs({ value, onChange, options }) {
  return (
    <div className="n-seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value}
          className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** The `?view=` plumbing behind PaneTabs, so three wrappers do not write it three times. */
export function usePane(options, param = 'view') {
  const [sp, setSp] = useSearchParams();
  const raw = sp.get(param);
  const value = options.some((o) => o.value === raw) ? raw : options[0].value;
  /* Only `param` is touched. This used to hand setSearchParams a whole new object, so
     switching pane threw away every OTHER param on the URL — which is fine while the
     pane is the only thing in the address bar and silently destructive the moment a
     page puts its own selection there. The default value clears the key rather than
     writing it, so a default pane still has a clean URL. */
  const set = (v) => setSp((prev) => {
    const next = new URLSearchParams(prev);
    if (v === options[0].value) next.delete(param); else next.set(param, v);
    return next;
  }, { replace: true });
  return [value, set];
}

/**
 * A page selection that survives leaving the page and coming back.
 *
 * Plain useState does not: navigating into a learner and pressing Back remounts the
 * page with its defaults, so the programme and batch someone had chosen are gone and
 * they land on an empty picker. Keeping the selection in the URL makes Back restore it
 * for free — the browser already remembers the address — and makes the view linkable,
 * which a leaderboard somebody wants to send to a PM should be.
 *
 * `replace` is deliberate: choosing a programme is refining the view you are on, not a
 * new place. Pushing each change would make Back walk every dropdown the reader tried
 * before it left the page.
 */
export function useUrlState(param, fallback = '') {
  const [sp, setSp] = useSearchParams();
  const value = sp.get(param) ?? fallback;
  const set = (v) => setSp((prev) => {
    const next = new URLSearchParams(prev);
    if (v == null || v === '' || v === fallback) next.delete(param); else next.set(param, String(v));
    return next;
  }, { replace: true });
  return [value, set];
}

/**
 * Filters handed in by a link, read ONCE.
 *
 * A report mail's CTA carries the exact scope the mail describes — programme, window,
 * trainer, section — so the page it opens shows that report and not whatever the
 * reader last had selected. Two rules make that safe:
 *
 *   · read at first render, never re-read. The params seed `useState`; after that the
 *     page's own controls own the state, and a param that kept re-applying would fight
 *     every change the reader makes.
 *   · cleared from the address bar once applied, keeping `view`. Leaving them there
 *     means a refresh silently undoes whatever the reader changed, and a copied URL
 *     promises a scope the page is no longer showing.
 */
export function useLinkFilters(keys) {
  const [sp, setSp] = useSearchParams();
  // captured at first render — `sp` changes identity on every navigation
  const [seed] = useState(() => Object.fromEntries(keys.map((k) => [k, sp.get(k) || ''])));
  const had = keys.some((k) => seed[k]);
  useEffect(() => {
    if (!had) return;
    setSp((cur) => {
      const next = new URLSearchParams(cur);
      keys.forEach((k) => next.delete(k));
      return next;
    }, { replace: true });
    // once, on mount: `keys` is a literal at every call site and setSp is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return seed;
}

/* ── searchable Select ─────────────────────────────────────────────────────── */
// `prefix` names the dimension in the closed button ("Status: Running") while the open
// list stays clean ("Running") — without it a filter row reads as a set of bare values
// and you cannot tell which select a value belongs to.
/* An option may be a plain string, or { value, label, sub, keywords } where:
     sub      — a second line rendered under the label (disambiguates people with the
                same name: employee id, designation, track)
     keywords — extra text the search matches on but never displays
   `searchMin` is the option count above which the search box appears. It defaults to 6,
   but a people picker should pass 0: hiding the search box on a short list was exactly
   the "the search thing isn't right" complaint — the field looked like it had no search
   at all whenever the designated-PM list was small. */
/* `allowCreate` turns the search box into an entry field as well: when what is typed
   matches nothing, the list offers to add it verbatim. For vocabularies that are a
   convenience rather than a constraint — tracks, where a new engagement can teach
   something nobody has recorded before — the alternative is a dead end. */
export function Select({ value, onChange, options, placeholder = 'Select…', minWidth, searchable = true, searchMin = 6, prefix, searchPlaceholder = 'Search…', allowCreate = false, createLabel = null, enterCreates = false, multiple = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [pos, setPos] = useState(null); // {top|bottom, left, width, host} once placed
  const ref = useRef(null);
  const popRef = useRef(null);
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  /* Multi-select is this control with a flag, not a second component. Picking one person
     and picking eight should search, place and read identically — the only differences
     are that a pick toggles instead of closing, and the button reports a count. A
     separate MultiSelect would mean two popovers to keep in step, and the placement
     maths below is the fiddly half. With `multiple`, `value` is an array and `onChange`
     is handed the new array. */
  const many = !!multiple;
  const picked = many ? (Array.isArray(value) ? value : []) : [];
  const has = (v) => picked.includes(v);
  const sel = many ? null : opts.find((o) => o.value === value);
  /* One name when one is picked, a count after that. Listing them runs past the field
     at three, and a truncated list reads as if the rest were lost. */
  const shown = many
    ? (picked.length === 0 ? placeholder
      : picked.length === 1 ? (opts.find((o) => o.value === picked[0])?.label || picked[0])
        : `${picked.length} selected`)
    : (sel ? sel.label : placeholder);
  /* Popover is portalled + `position:fixed`, not the CSS-driven `absolute` it used to be —
     see HoverCard above for why: a Select opened low inside a scrollable modal (`.n-modal`
     has its own `overflow-y:auto`, and its entrance animation's final transform makes it a
     containing block for `position:fixed` too) could render its option list past the
     modal's visible edge with no way to reveal it short of scrolling blind. Mirrors
     HoverCard's flip/clamp math, but repositions on scroll instead of closing — this is an
     active control someone may be mid-search in, not a passive hover panel. */
  const hasSearch = searchable && opts.length > searchMin;
  const place = useCallback(() => {
    const el = ref.current;
    const r = el?.getBoundingClientRect();
    if (!r) return;
    const host = el.closest('.nx3') || document.body;
    const vw = window.innerWidth, vh = window.innerHeight;
    const width = Math.max(200, r.width);
    // clamp horizontally — a field near the right edge must not push the popover
    // past the window, same rule HoverCard already applies for its own panel
    const left = Math.max(8, Math.min(r.left, vw - width - 8));
    const below = vh - r.bottom, above = r.top;
    // open upward only when below is thin AND above genuinely has more room —
    // then size the LIST to whichever side's actual clear space, so a window too
    // short for the full popover in either direction scrolls instead of running
    // off the edge (repositioning alone can't fix that case, only sizing can)
    const openUp = below < 150 && above > below;
    const room = (openUp ? above : below) - 12;
    // the multi footer (select-all / clear) is part of the popover's height too
    const listMax = Math.max(80, Math.min(240, room - (hasSearch ? 47 : 0) - (multiple ? 41 : 0)));
    setPos(openUp
      ? { bottom: vh - r.top + 6, left, width, host, listMax }
      : { top: r.bottom + 6, left, width, host, listMax });
  }, [hasSearch, multiple]);
  useEffect(() => {
    if (!open) { setPos(null); return undefined; }
    place();
    const h = (e) => {
      const inside = (ref.current && ref.current.contains(e.target)) || (popRef.current && popRef.current.contains(e.target));
      if (!inside) setOpen(false);
    };
    const onScrollOrResize = () => place();
    document.addEventListener('mousedown', h);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', h);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, place]);
  // match label + sub + keywords, not just the label, so someone can be found by
  // employee id / track / designation and not only by exact name spelling
  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? opts.filter((o) => [o.label, o.sub, o.keywords].filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(needle)))
    : opts;
  return (
    <div className="n-sel" ref={ref} style={{ minWidth }}>
      <button type="button" className={`n-sel-btn${open ? ' open' : ''}`} aria-haspopup="listbox" aria-expanded={open}
        disabled={disabled}
        onClick={() => { setOpen((o) => !o); setQ(''); }} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
        <span className="lbl" style={(many ? !picked.length : !sel) ? { color: 'var(--tx2)' } : undefined}>
          {prefix && <b className="n-sel-pre">{prefix}</b>}{shown}
        </span>
        <span className="cv">{I.chev}</span>
      </button>
      {open && pos && createPortal(
        <div className="n-sel-pop" ref={popRef} style={{ position: 'fixed', top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width }}>
          {/* Escape closes from the search box too. The button carries the same handler,
              but the box is autofocused the moment the popover opens, so it is where
              every keystroke — including the one meant to back out — lands. */}
          {searchable && opts.length > searchMin && (
            <div className="n-sel-search">
              <input autoFocus placeholder={searchPlaceholder} value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
                  /* opt-in (24 Nov 2026, the time box): Enter takes what was typed */
                  if (e.key === 'Enter' && enterCreates && allowCreate && q.trim()) { e.preventDefault(); onChange(q.trim()); setQ(''); setOpen(false); }
                }} />
            </div>
          )}
          <div className="n-sel-list" style={{ maxHeight: pos.listMax }}>
            {allowCreate && q.trim() && !opts.some((o) => String(o.label).toLowerCase() === q.trim().toLowerCase()) && (
              <div className="n-sel-opt create" onClick={() => { onChange(q.trim()); setQ(''); setOpen(false); }}>
                {createLabel ? createLabel(q.trim()) : `Add “${q.trim()}”`}
              </div>
            )}
            {filtered.length === 0 && !allowCreate && <div className="n-sel-opt none">No matches</div>}
            {filtered.map((o) => (
              <div key={o.value} className={`n-sel-opt${(many ? has(o.value) : o.value === value) ? ' sel' : ''}${many ? ' multi' : ''}`}
                onClick={() => {
                  /* A multi popover stays open — the whole point is picking several, and
                     re-opening between each one is the thing that makes native
                     multi-selects unusable. */
                  if (many) { onChange(has(o.value) ? picked.filter((v) => v !== o.value) : [...picked, o.value]); return; }
                  onChange(o.value); setOpen(false);
                }}>
                {many && <span className={`n-ck${has(o.value) ? ' on' : ''}`}>{has(o.value) ? I.check : null}</span>}
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {o.sub ? (
                    <>
                      <div>{o.label}</div>
                      <div className="n-ts mono" style={{ opacity: 0.6 }}>{o.sub}</div>
                    </>
                  ) : o.label}
                </span>
              </div>
            ))}
          </div>
          {/* Acts on what is VISIBLE, and says so — "these 12" after a search means the
              12 matches, not the whole directory. Selecting 400 people by accident is
              the failure this wording exists to prevent. */}
          {many && (
            <div className="n-sel-foot">
              <button type="button" disabled={!filtered.length}
                onClick={() => onChange([...new Set([...picked, ...filtered.map((x) => x.value)])])}>
                Select {needle ? `these ${filtered.length}` : `all ${filtered.length}`}
              </button>
              <button type="button" disabled={!picked.length} onClick={() => onChange([])}>
                Clear{picked.length ? ` (${picked.length})` : ''}
              </button>
            </div>
          )}
        </div>,
        pos.host,
      )}
    </div>
  );
}

/* ── DataTable — search + sortable headers + optional filter pills ─────────── */
// `fixed` opts a table into table-layout:fixed so per-column `width` hints are
// honoured and long cell content truncates instead of stretching the column.
// `dense` tightens gutters/type for wide working tables. A column may also carry
// `align:'right'` to pin row actions to the table edge.
// All three are opt-in — the default layout is unchanged for every other table.
// NOTE the emitted class names are `n-fix` / `n-dense` / `n-ta-r`, never the bare
// prop names: this sub-app renders unscoped inside the Tailwind host, where a class
// called `fixed` means `position:fixed` and silently took the table out of flow.
/* `initialFilters` seeds the filter pills on first render, e.g. {status:'Pending'} so a
   queue opens on the work that needs attention instead of on everything. It is a
   STARTING value only — the user can change or clear it like any other filter. */
/**
 * `selectable` adds a checkbox column and a bulk bar. Because every Nexus table
 * is this one component, turning it on is per-table but the behaviour is shared.
 *
 *   selectable   – show checkboxes
 *   rowId        – (row) => stable id. Defaults to row.id ?? row._id; selection
 *                  is keyed by it, so it survives sorting, filtering and paging.
 *   bulkActions  – [{ key, label, tone, disabled?, onRun(selectedRows) }]
 *                  onRun may be async; the bar disables itself while it runs so
 *                  a double-click can't fire a bulk write twice.
 */
/**
 * `rowActions(row)` — optional. Return the per-row controls and they are rendered in a
 * right-pinned final column; return null for a row and that cell is simply blank, which
 * is how a table shows some rows as editable and others as read-only without two
 * different tables. Clicks inside it must stopPropagation if the table also has
 * `onRowClick`, or acting on a row opens it as well.
 *
 * It is a prop rather than "just add a column" because the actions column has to be
 * excluded from sorting and from the search keys — an unsortable column of buttons with
 * a ↕ affordance on its header is a lie the reader will click.
 */
/**
 * `renderExpanded(row)` — optional. Return content and it is rendered in a full-width
 * row DIRECTLY BELOW that row; return null and nothing is added.
 *
 * Added because the alternative in use was to render the detail panel after the whole
 * table, which on a paged table puts it far from the row that opened it — on the
 * allocation workbench you had to scroll past ten rows to see the history you had just
 * asked for. Optional, so every existing caller is unaffected.
 */
/**
 * Copy a string, and tell the caller whether it landed.
 *
 * Two paths, because the modern one is not always available: navigator.clipboard is
 * async, needs a secure context AND clipboard-write permission, and throws
 * NotAllowedError when an embedded or automated browser has denied it. The old
 * execCommand path has none of those requirements and still works everywhere that
 * matters, so it is the fallback rather than the primary — and between them, a user
 * gesture almost always succeeds.
 *
 * Returns true/false rather than throwing, so a caller can say "Copied" or offer a
 * manual route instead of failing silently, which is the one outcome worth avoiding.
 */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through — permission denied or no clipboard API */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    // off-screen rather than hidden: display:none elements cannot be selected
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch {
    return false;
  }
}

/**
 * A column's own filter, opened from its header.
 *
 * A filter that belongs to one column reads better ON that column: the reader is
 * already looking at the dates when they want to narrow by date. `filters` are the
 * DataTable filters marked with this column; `date` is the table's date range when it
 * is marked with this column too. The popover is portalled and fixed-positioned
 * because the table scrolls sideways, and a scrolling box clips anything absolute.
 */
export function HeadFilter({ label, filters, active, setActive, date, sortDir, onSort }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [q, setQ] = useState('');
  const btn = useRef(null);
  const pop = useRef(null);
  const on = filters.some((f) => active[f.key] && active[f.key] !== '__all') || (date && (date.from || date.to));
  useEffect(() => {
    if (!open) return undefined;
    const r = btn.current.getBoundingClientRect();
    const width = 250;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left - 12, window.innerWidth - width - 8)), width });
    /* Clicks inside a date picker or select opened FROM this popover land in their own
       portals, so they are not outside it. */
    const away = (e) => {
      if (btn.current?.contains(e.target) || pop.current?.contains(e.target)) return;
      if (e.target.closest?.('.n-df-pop, .n-sel-pop')) return;
      setOpen(false);
    };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    const scroll = (e) => { if (!pop.current?.contains(e.target) && !e.target.closest?.('.n-df-pop, .n-sel-pop')) setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open]);
  const pick = (k, v) => setActive((a) => ({ ...a, [k]: v }));
  return (
    <>
      {/* ONE target for the whole header: the label, its sort and its filter. Two
          glyphs a few pixels apart were two things to aim at with a mouse and nothing
          you could hit on a touch screen. */}
      <button type="button" ref={btn} className={`n-hf${on ? ' on' : ''}${open ? ' open' : ''}`}
        aria-label={`Sort or filter ${label}`} aria-haspopup="dialog" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setQ(''); setOpen((o) => !o); }}>
        <span>{label}</span>
        {sortDir && <span className="n-hf-sort">{sortDir === 'asc' ? '▲' : '▼'}</span>}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M4 5h16l-6 7.5V19l-4 1.5v-8L4 5z" strokeLinejoin="round" /></svg>
      </button>
      {open && pos && createPortal(
        <div className="n-hf-pop" ref={pop} style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
          onClick={(e) => e.stopPropagation()}>
          {onSort && (
            <div className="n-hf-sec">
              <div className="n-hf-h">Sort</div>
              <div className="n-hf-list row">
                <button type="button" className={sortDir === 'asc' ? 'on' : ''} onClick={() => { onSort('asc'); setOpen(false); }}>▲ Ascending</button>
                <button type="button" className={sortDir === 'desc' ? 'on' : ''} onClick={() => { onSort('desc'); setOpen(false); }}>▼ Descending</button>
              </div>
            </div>
          )}
          {date && (
            <div className="n-hf-sec">
              <div className="n-hf-h">{date.label || 'Runs between'}</div>
              <DateField value={date.from} onChange={date.setFrom} max={date.to || undefined} placeholder={date.fromLabel || 'From'} minWidth={0} />
              <DateField value={date.to} onChange={date.setTo} min={date.from || undefined} placeholder={date.toLabel || 'To'} minWidth={0} />
            </div>
          )}
          {/* One search for the popover, however many of its filters are long — a column
              that carries several (a task's activity, category, technology) showed a box
              per filter, all typing into the same query. */}
          {filters.some((f) => f.options.length > 8) && (
            <input className="n-inp n-hf-q" placeholder={filters.length > 1 ? 'Find in these lists…' : `Find a ${filters[0].label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
          )}
          {filters.map((f) => {
            const opts = f.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
            const shown = opts.length > 8 && q ? opts.filter((o) => String(o.label).toLowerCase().includes(q.toLowerCase())) : opts;
            const cur = active[f.key] || '__all';
            return (
              <div key={f.key} className="n-hf-sec">
                {(filters.length > 1 || date) && <div className="n-hf-h">{f.label}</div>}
                {/* a short list (CAPEX / OPEX, four activities) reads as one row of choices */}
                <div className={`n-hf-list${opts.length <= 4 ? ' row' : ''}`}>
                  <button type="button" className={cur === '__all' ? 'on' : ''} onClick={() => pick(f.key, '__all')}>All</button>
                  {shown.map((o) => (
                    <button type="button" key={o.value} className={String(cur) === String(o.value) ? 'on' : ''}
                      onClick={() => pick(f.key, String(cur) === String(o.value) ? '__all' : o.value)}>{o.label}</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>,
        /* Into the app root, not <body>: the date picker inside portals itself next to
           its own .nx3 ancestor, and outside one it renders unstyled. */
        btn.current?.closest('.nx3') || document.body,
      )}
    </>
  );
}

/* ── The column chooser (23 Nov 2026) ─────────────────────────────────────────────
   A small button in the table's header: tick the columns to show, or go back to the
   table's own default. It looks and closes like a header filter (.n-hf-pop). */
export function ColumnPicker({ columns, isShown, chosen, defaults, onChange }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const pop = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const r = btn.current.getBoundingClientRect();
    const width = 230;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)), width });
    const away = (e) => { if (!btn.current?.contains(e.target) && !pop.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    const scroll = (e) => { if (!pop.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', scroll, true); };
  }, [open]);
  const shown = columns.filter(isShown).map((c) => c.key);
  const toggle = (k) => {
    const next = shown.includes(k) ? shown.filter((x) => x !== k) : columns.map((c) => c.key).filter((x) => x === k || shown.includes(x));
    if (!next.length) return;                                   // keep at least one
    onChange(next.join(',') === defaults.join(',') ? null : next);
  };
  const custom = chosen != null;
  return (
    <>
      <button type="button" ref={btn} className={`n-colpick${custom ? ' on' : ''}${open ? ' open' : ''}`} aria-label="Choose columns" title="Choose columns"
        aria-haspopup="dialog" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h16v14H4zM9.5 5v14M14.5 5v14" strokeLinejoin="round" /></svg>
        <span className="mono">{shown.length}/{columns.length}</span>
      </button>
      {open && pos && createPortal(
        <div className="n-hf-pop n-colpick-pop" ref={pop} style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }} onClick={(e) => e.stopPropagation()}>
          <div className="n-hf-sec">
            <div className="n-hf-h">Columns</div>
            <div className="n-hf-list">
              {columns.map((c) => (
                <button type="button" key={c.key} className={shown.includes(c.key) ? 'on' : ''} role="menuitemcheckbox" aria-checked={shown.includes(c.key)} onClick={() => toggle(c.key)}>
                  <i className="n-colpick-tick" aria-hidden="true">{shown.includes(c.key) ? '✓' : ''}</i>{c.title || c.label}{c.title && typeof c.label === 'string' && /^[A-Z0-9]{2,3}$/.test(c.label) && c.label !== c.title ? <small className="mono">{c.label}</small> : null}
                </button>
              ))}
            </div>
          </div>
          {custom && <div className="n-hf-sec"><button type="button" className="n-xs mute" onClick={() => onChange(null)}>Back to the default columns</button></div>}
        </div>,
        btn.current?.closest('.nx3') || document.body,
      )}
    </>
  );
}

/* ── Set default · Default · Back to default ─────────────────────────────────────
   One control for every app (Karan, 19 Nov: "in all tables of all apps"). `saved` is
   useAccountView(...) — the default lives on the account, so it follows the person to any
   device. `current` is the view as a string; `onApply` puts a saved string back. */
export function DefaultView({ saved, current, onApply, what = 'This page' }) {
  const toast = useToast();
  const isDefault = saved.value != null && saved.value === current;
  const lower = what.charAt(0).toLowerCase() + what.slice(1);
  if (isDefault) {
    return (
      <span className="mm-dv on" title={`${what} opens like this for your account, on any device`}>
        <BookmarkSolid aria-hidden="true" /> Default
        <button type="button" className="mm-dv-x" aria-label="Stop using this as the default view" title="Stop using this as the default view"
          onClick={() => saved.clear().then(() => toast('Default view removed', { tone: 'info' }), (e) => toast(e.message || 'Could not remove the default', { tone: 'error' }))}><XMarkIcon /></button>
      </span>
    );
  }
  return (
    <span className="mm-dv-set">
      <button type="button" className="mm-dv" title={`Set as default view — ${lower} opens like this for your account: filters, sort, search and rows per page`} aria-label="Set as default view"
        onClick={() => saved.save(current).then(() => toast(`Saved to your account — ${lower} will open like this`, { tone: 'success' }), (e) => toast(e.message || 'Could not save the default', { tone: 'error' }))}>
        <BookmarkIcon aria-hidden="true" /> Set default
      </button>
      {saved.value != null && (
        <button type="button" className="mm-dv ghost ico" title="Back to your default view" aria-label="Back to your default view"
          onClick={() => onApply(new URLSearchParams(saved.value))}>
          <ArrowUturnLeftIcon aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

/* ── useTableDefault — the same control for a table that keeps its own state ──────
   For pages that draw their own <table> rather than DataTable. The page hands over its
   view as a flat object of strings — search, each filter, sort, rows per page, any view
   option — and a function that puts such an object back:

     const dv = useTableDefault('sk:history', {
       state: { q, status, sort: sortKey, dir: sortDir },
       apply: (v) => { setQ(v.q || ''); setStatus(v.status || 'all'); … },
     });
     … {dv.control} in the filter bar …

   Empty values are left out, so a view says only what differs from blank. The saved
   default is put back once the account's defaults are read, unless the person arrived on
   a link that set the view (`arrived`) or has already changed it. */
const viewString = (state) => {
  const n = new URLSearchParams(); n.set('v', '1');
  Object.keys(state).sort().forEach((k) => {
    const v = state[k];
    if (v == null || v === '' || v === false) return;
    n.set(k, v === true ? '1' : String(v));
  });
  return n.toString();
};
export function useTableDefault(key, { state, apply, what = 'This table', arrived = false, enabled = true }) {
  const auth = useContext(AuthContext);
  const me = auth?.user?.employeeId || auth?.user?._id || '';
  const on = enabled && Boolean(key && me);
  const saved = useAccountView(on ? key : '', on ? me : '');
  const current = viewString(state);
  const first = useRef(current);
  const t0 = useRef(Date.now());
  const placed = useRef(false);
  const put = (sp) => { const o = {}; sp.forEach((v, k) => { if (k !== 'v') o[k] = v; }); apply(o); };
  useLayoutEffect(() => {
    if (!on || placed.current || !saved.ready) return;
    placed.current = true;
    if (!arrived && saved.value && saved.value !== current && current === first.current && Date.now() - t0.current < 2500) {
      put(new URLSearchParams(saved.value));
    }
  }, [on, saved.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const control = on ? <DefaultView saved={saved} current={current} onApply={put} what={what} /> : null;
  return { control, saved, current };
}

/* A table's default-view key when the caller names none: the page it is on (record ids
   folded out, so every programme's page shares one default) and the columns it shows, so
   two tables on one page do not share a default. */
const hashStr = (str) => { let h = 5381; for (let i = 0; i < str.length; i += 1) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return h.toString(36); };
export const tableViewKey = (columns) => {
  const path = (typeof window !== 'undefined' ? window.location.pathname : '')
    .replace(/\/[0-9a-f]{24}(?=\/|$)/gi, '/id').replace(/\/\d+(?=\/|$)/g, '/n').replace(/[^A-Za-z0-9/._-]/g, '');
  return `t:${path.slice(0, 80)}:${hashStr(columns.map((c) => c.key).join(','))}`;
};

export function DataTable({ columns, rows, search = true, searchKeys, filters = [], dateRange = null, onRowClick, empty, emptyHint, initialSort, initialFilters, minWidth, pageSize = 0, pageSizes = [10, 25, 50, 100], toolbar, fixed = false, dense = false, selectable = false, rowId, bulkActions = [], renderExpanded, rowActions, actionsLabel = '', rowClass, pinKey = '', filterState, searchState, searchNode, viewKey, viewWhat = 'This table', views, viewParam, pickColumns = false }) {
  /* `searchState` = [query, setter] and `searchNode` let a page bring its own search
     box (one that also suggests filters) while the table keeps doing the matching. */
  const [ownQ, setOwnQ] = useState('');
  const [q, setQ] = searchState || [ownQ, setOwnQ];
  /* `filterState` = [value, setter] hands the filters to the caller, so something
     outside the table (a chart above it) can set and read the same filters. Without it
     the table keeps its own, as every existing caller expects. */
  const [ownActive, setOwnActive] = useState(() => initialFilters || {}); // filterKey -> value
  const [active, setActive] = filterState || [ownActive, setOwnActive];
  /* `dateRange` is {fromKey, toKey} naming the two columns that bound a row's window,
     plus optional labels. Kept here rather than as a caller-side pre-filter so every
     table gets the same control in the same place. */
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState(initialSort || null); // {key, dir}
  /* ── Columns you choose (Karan, 23 Nov 2026: "Can we have the columns customisable?") ──
     Opt-in with `pickColumns`. A column with `hide: true` starts hidden; `pick: false`
     (or no label) is always there. `chosen` is null while the reader keeps the default,
     else the keys they show — it rides in the table's view (`cols=`), so Set default keeps
     it. `title` is a column's full name, for a short header ("SH" → "Shortlisted"). */
  const [chosen, setChosen] = useState(null);
  const pickable = pickColumns ? columns.filter((c) => c.pick !== false && c.label) : [];
  const shownByDefault = pickable.filter((c) => !c.hide).map((c) => c.key);
  const isShown = (c) => !pickColumns || c.pick === false || !c.label || (chosen ? chosen.includes(c.key) : !c.hide);
  const cols = columns.filter(isShown);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState(() => new Set());
  const [running, setRunning] = useState(false);
  const keys = searchKeys || columns.map((c) => c.key);
  const idOf = rowId || ((r) => r.id ?? r._id);
  /* Reset to page 1 when the QUERY changes, or when the row set changes SIZE — not on
     every new `rows` identity. A live-polled table (the feedback report re-reads
     SharePoint every 20s) hands over a fresh array each tick with the same contents,
     and depending on the array itself yanked the reader back to page 1 mid-read. When
     the count is unchanged, staying put is also the better answer. */
  useEffect(() => { setPage(1); }, [q, active, sort, from, to, rows.length]);

  const view = useMemo(() => {
    let r = rows;
    if (q) { const ql = q.toLowerCase(); r = r.filter((row) => keys.some((k) => String(row[k] ?? '').toLowerCase().includes(ql))); }
    /* A filter matches on strict equality against `row[key]` unless it carries its own
       `match(row, value)`. The escape hatch exists for fields that are not one value —
       a programme teaches several tracks, and equality against the joined string would
       only ever match a row that teaches exactly that combination. */
    filters.forEach((f) => {
      const v = active[f.key];
      if (!v || v === '__all') return;
      r = f.match ? r.filter((row) => f.match(row, v)) : r.filter((row) => String(row[f.key]) === String(v));
    });
    /* A row bounded by two dates owns a WINDOW, not a moment: a stint running June to
       October IS part of August, so the test is intersection rather than containment.
       A missing start reads as "always had been" and a missing end as "still running",
       which is what an open-ended allocation means — never as "excluded". */
    if (dateRange && (from || to)) {
      const t = (v) => (v ? Date.parse(`${String(v).slice(0, 10)}T00:00:00Z`) : null);
      const lo = t(from) ?? -Infinity;
      const hi = t(to) ?? Infinity;
      r = r.filter((row) => {
        const s = t(row[dateRange.fromKey]) ?? -Infinity;
        const e = t(row[dateRange.toKey]) ?? Infinity;
        return s <= hi && e >= lo;
      });
    }
    if (sort) {
      const { key, dir } = sort;
      const sc = columns.find((c) => c.key === key);
      const val = sc?.value || ((row) => row[key]);           // a column may say what it sorts by
      r = [...r].sort((a, b) => {
        const av = val(a), bv = val(b);
        const na = typeof av === 'number', nb = typeof bv === 'number';
        let c = (na && nb) ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
        return dir === 'asc' ? c : -c;
      });
    }
    /* PINNED ROWS FLOAT, after every other rule rather than instead of them. A pin says
       "keep this where I can see it", which a sort that buries it on page four does not
       honour — so this runs last, and the reader's own sort still orders within each
       group. Opt-in per table via `pinKey`: nothing else changes shape. */
    if (pinKey) {
      r = [...r].sort((a, b) => (b[pinKey] ? 1 : 0) - (a[pinKey] ? 1 : 0));
    }
    return r;
  }, [rows, q, active, sort, filters, keys, dateRange, from, to, pinKey, columns]);

  const toggleSort = (k) => setSort((s) => (s && s.key === k ? { key: k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'asc' }));
  /* Is anything actually narrowing the view? The empty state and the Clear button both
     read this, so they cannot disagree — and it tests the filter VALUES rather than
     Object.keys(active), which stays non-empty after a filter is set back to All. */
  const narrowed = Boolean(q) || Boolean(from) || Boolean(to)
    || Object.values(active).some((v) => v && v !== '__all');

  /* `pageSize` is the STARTING size, not a fixed one: the reader decides how much of
     a long list they want in front of them. Held here rather than by every caller —
     it is a property of reading a table, not of the data in it. The prop's own value
     is offered even when it is not one of the standard steps, so a table that opens
     on 12 can be returned to 12. */
  const [size, setSize] = useState(pageSize);
  /* Only when the prop really changes — not on mount, where it would undo a default view
     that has just set the rows per page. */
  const lastPageSize = useRef(pageSize);
  useEffect(() => { if (lastPageSize.current !== pageSize) { lastPageSize.current = pageSize; setSize(pageSize); } }, [pageSize]);
  const sizeChoices = useMemo(
    () => [...new Set([pageSize, ...pageSizes])].filter((n) => n > 0).sort((a2, b2) => a2 - b2),
    [pageSize, pageSizes],
  );
  const totalPages = size ? Math.max(1, Math.ceil(view.length / size)) : 1;
  /* A size change can strand the reader past the end — 200 rows at 100/page is two
     pages, and switching to 10 while on page 2 must not show an empty table. */
  const safePage = Math.min(page, totalPages);
  useEffect(() => { if (page !== safePage) setPage(safePage); }, [page, safePage]);
  const pageRows = size ? view.slice((safePage - 1) * size, safePage * size) : view;

  /* ── Default view, per account (Karan, 19 Nov) ──────────────────────────────────
     The search, filters, dates, sort and rows per page, saved as the table's default on
     the person's account. On by default wherever the table has a filter bar or a pager;
     a page that already keeps its whole view itself (it passes filterState/searchState)
     owns the default, unless it names a `viewKey`. `views={false}` turns it off. */
  const auth = useContext(AuthContext);
  const me = auth?.user?.employeeId || auth?.user?._id || '';
  /* `viewParam` = [string, setter]: the page keeps its OWN default (Hiring's usePageView,
     Ms Minutes' views) and this table's sort, rows per page and own search/filters ride
     inside it as one value — so the page's single Set default covers the table too. */
  const pageOwnsView = Boolean(viewParam) || (Boolean(filterState || searchState) && !viewKey);
  const hasBar = Boolean(search || filters.length > 0 || dateRange || toolbar);
  const viewOn = views !== false && !pageOwnsView && Boolean(me) && (hasBar || pageSize > 0 || Boolean(viewKey));
  const [vKey] = useState(() => viewKey || tableViewKey(columns));
  const saved = useAccountView(viewOn ? vKey : '', viewOn ? me : '');
  const skipOwned = Boolean(viewParam);       // the page's own view already holds what it owns
  const currentView = useMemo(() => {
    const n = new URLSearchParams(); n.set('v', '1');
    if (q && !(skipOwned && searchState)) n.set('q', q);
    if (!(skipOwned && filterState)) Object.keys(active).sort().forEach((k) => { const v = active[k]; if (v && v !== '__all') n.set(`f_${k}`, v); });
    if (from) n.set('from', from);
    if (to) n.set('to', to);
    if (sort) n.set('sort', `${sort.key}:${sort.dir}`);
    if (size !== pageSize) n.set('n', String(size));
    if (chosen && chosen.join(',') !== shownByDefault.join(',')) n.set('cols', chosen.join(','));
    return n.toString();
  }, [q, active, from, to, sort, size, pageSize, chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyView = (n) => {
    if (!(skipOwned && searchState)) setQ(n.get('q') || '');
    const f = {};
    n.forEach((v, k) => { if (k.startsWith('f_') && filters.some((x) => x.key === k.slice(2))) f[k.slice(2)] = v; });
    if (!(skipOwned && filterState)) setActive(f);
    setFrom(n.get('from') || ''); setTo(n.get('to') || '');
    const so = n.get('sort');
    if (so && so.includes(':')) { const [key, dir] = so.split(':'); if (columns.some((c) => c.key === key)) setSort({ key, dir: dir === 'desc' ? 'desc' : 'asc' }); }
    else setSort(initialSort || null);
    const nz = n.get('n');
    setSize(nz != null && Number.isFinite(Number(nz)) ? Number(nz) : pageSize);
    const cs = n.get('cols');
    setChosen(cs ? cs.split(',').filter((k) => pickable.some((c) => c.key === k)) : null);
    setPage(1);
  };
  /* Open on the default once the account's defaults are read — at mount when they are
     already held, or within the first moments after a reload. Never over a table the
     person has already started narrowing. */
  const viewT0 = useRef(Date.now());
  const viewPlaced = useRef(false);
  useLayoutEffect(() => {
    if (!viewOn || viewPlaced.current || !saved.ready) return;
    viewPlaced.current = true;
    const pristine = !q && !from && !to && !Object.values(active).some((v) => v && v !== '__all');
    if (saved.value && saved.value !== currentView && pristine && Date.now() - viewT0.current < 2500) applyView(new URLSearchParams(saved.value));
  }, [viewOn, saved.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewControl = viewOn ? <DefaultView saved={saved} current={currentView} onApply={applyView} what={viewWhat} /> : null;
  /* Riding inside the page's view: an untouched table writes nothing, so the page's
     address stays clean; a value the page puts back (its default, a link) is applied. */
  const baseView = useMemo(() => {
    const n = new URLSearchParams(); n.set('v', '1');
    if (initialSort) n.set('sort', `${initialSort.key}:${initialSort.dir}`);
    return n.toString();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const paramVal = viewParam ? (viewParam[0] || '') : null;
  /* Two-way, without a chase: a render whose layout effect PUTS the page's value onto the
     table still carries the table's old view, and its write-back would undo what was just
     put (React's development double-run makes that a loop). So the write-back skips the
     very render that applied, by identity — the next render carries the applied view. */
  const thisRender = {};
  const appliedIn = useRef(null);
  useLayoutEffect(() => {
    if (paramVal == null) return;
    if ((paramVal || baseView) !== currentView) { appliedIn.current = thisRender; applyView(new URLSearchParams(paramVal || baseView)); }
  }, [paramVal]); // eslint-disable-line react-hooks/exhaustive-deps
  const paramMounted = useRef(false);
  useEffect(() => {
    if (paramVal == null) return;
    if (!paramMounted.current) { paramMounted.current = true; return; }
    if (appliedIn.current === thisRender) return;
    if (currentView !== (paramVal || baseView)) viewParam[1](currentView === baseView ? '' : currentView);
  }, [currentView]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Drop ids that no longer exist so a bulk action can never target a row that
     was deleted or filtered away server-side between render and click. */
  useEffect(() => {
    if (!selectable) return;
    setSel((prev) => {
      if (!prev.size) return prev;
      const live = new Set(rows.map(idOf));
      const next = new Set([...prev].filter((id) => live.has(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, selectable]);

  const viewIds = useMemo(() => view.map(idOf).filter((v) => v != null), [view, idOf]);
  const selectedInView = viewIds.filter((id) => sel.has(id));
  const allChecked = viewIds.length > 0 && selectedInView.length === viewIds.length;
  const someChecked = selectedInView.length > 0 && !allChecked;
  const selectedRows = useMemo(() => rows.filter((r) => sel.has(idOf(r))), [rows, sel, idOf]);

  const toggleRow = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  /* Select-all covers the FILTERED view, not just the visible page — otherwise
     "select all" on a paged table silently means "select these ten". */
  const toggleAll = () => setSel((s) => {
    const n = new Set(s);
    if (allChecked) viewIds.forEach((id) => n.delete(id));
    else viewIds.forEach((id) => n.add(id));
    return n;
  });

  const runBulk = async (action) => {
    if (running || !selectedRows.length) return;
    setRunning(true);
    /* one bulk action → one mail per person for everything it changed (shared/mailBurst.js) */
    try { await asBurst(() => action.onRun(selectedRows)); setSel(new Set()); }
    finally { setRunning(false); }
  };

  const colCount = cols.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0) + (pickColumns && !cols.some((c) => c.pickHere) ? 1 : 0);
  /* The column chooser sits in the header cell of the column that says `pickHere` (an
     actions column with no label), else in a narrow cell of its own at the end. */
  const pickerHost = pickColumns ? (cols.find((c) => c.pickHere)?.key || '') : '';
  const picker = pickColumns ? <ColumnPicker columns={pickable} isShown={isShown} chosen={chosen} defaults={shownByDefault} onChange={setChosen} /> : null;

  return (
    <div>
      {(search || filters.some((f) => !f.column || (active[f.key] && active[f.key] !== '__all')) || dateRange || toolbar || (viewControl && hasBar)) && (
        <div className="n-tbar">
          {search && (searchNode || <div className="n-search">{I.search}<input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>)}
          {filters.filter((f) => !f.column).map((f) => (
            <div key={f.key} style={{ minWidth: 168 }}>
              {/* The label is a `prefix`, not part of every option string, so the pill
                  always reads "Status: Pending" instead of dropping to a bare "Pending"
                  the moment a value is picked. prefix uses its own smaller styling, so
                  it costs far less width than baking the words into each label. */}
              <Select value={active[f.key] || '__all'} prefix={`${f.label}:`}
                onChange={(v) => setActive((a) => ({ ...a, [f.key]: v }))}
                options={[{ value: '__all', label: 'All' }, ...f.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))]}
                searchable={f.options.length > 6} />
            </div>
          ))}
          {/* Filters that live in a column header are listed here only once SET, as
              chips — so what is narrowing the table is always visible from one place. */}
          {filters.filter((f) => f.column && active[f.key] && active[f.key] !== '__all').map((f) => (
            <button key={f.key} type="button" className="n-fchip" title={`Remove the ${f.label.toLowerCase()} filter`}
              onClick={() => setActive((a) => ({ ...a, [f.key]: '__all' }))}>
              <i>{f.label}</i>{(f.options.find((o) => (typeof o === 'string' ? o : o.value) === active[f.key])?.label) || active[f.key]}<b>{I.close}</b>
            </button>
          ))}
          {dateRange?.column && (from || to) && (
            <button type="button" className="n-fchip" title="Remove the date filter" onClick={() => { setFrom(''); setTo(''); }}>
              <i>Dates</i>{from ? from.slice(5) : '…'} → {to ? to.slice(5) : '…'}<b>{I.close}</b>
            </button>
          )}
          {dateRange && !dateRange.column && (
            /* Grouped so the pair wraps together — split across two lines they stop
               reading as one range. */
            <div className="n-tbar-dates">
              <DateField value={from} onChange={setFrom} minWidth={146} max={to || undefined}
                placeholder={dateRange.fromLabel || 'From'} />
              <span className="n-tbar-arrow">→</span>
              <DateField value={to} onChange={setTo} minWidth={146} min={from || undefined}
                placeholder={dateRange.toLabel || 'To'} />
            </div>
          )}
          {narrowed && (
            <button className="n-xs mute" title="Clear the search, filters and dates"
              onClick={() => { setQ(''); setActive({}); setFrom(''); setTo(''); }}>Clear</button>
          )}
          {/* Controls that belong WITH the filters but are not filters — a date span,
              a refresh. Pinned right so they read as their own group; in the page
              header they sat beside the nav tabs, where two rows of pills next to each
              other are indistinguishable from one another. */}
          {(toolbar || viewControl) && <div className="n-tbar-x">{viewControl}{toolbar}</div>}
        </div>
      )}
      {selectable && sel.size > 0 && (
        <div className="n-bulk">
          <span className="n-bulk-n">{sel.size} selected</span>
          {bulkActions.map((a) => (
            <button key={a.key} className={`n-btn sm${a.tone === 'ghost' ? ' ghost' : ''}${a.tone === 'danger' ? ' danger' : ''}`}
              disabled={running || a.disabled} onClick={() => runBulk(a)}>
              {running ? 'Working…' : a.label}
            </button>
          ))}
          <button className="n-btn ghost sm" onClick={() => setSel(new Set())} disabled={running}>Clear</button>
        </div>
      )}
      <div className="n-tw">
        <table className={`n-tbl${fixed ? ' n-fix' : ''}${dense ? ' n-dense' : ''}`} style={minWidth ? { minWidth } : undefined}>
          <thead><tr>
          {selectable && (
            <th className="n-cbx-c" style={{ width: 38 }} onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" className="n-cbx" checked={allChecked}
                ref={(el) => { if (el) el.indeterminate = someChecked; }}
                onChange={toggleAll} aria-label="Select all rows in view" />
            </th>
          )}
          {cols.map((c) => (
            c.key === pickerHost ? <th key={c.key} className={`n-ta-r n-colpick-c${c.className ? ` ${c.className}` : ''}`} style={c.width ? { width: c.width } : undefined}>{picker}</th> :
            (filters.some((f) => f.column === c.key) || dateRange?.column === c.key) ? (
              <th key={c.key} className={`n-th-hf${sort && sort.key === c.key ? ' sorted' : ''}${c.className ? ` ${c.className}` : ''}`}
                style={c.width ? { width: c.width } : undefined} title={c.title}>
                <HeadFilter label={typeof c.label === 'string' ? c.label : c.key}
                  filters={filters.filter((f) => f.column === c.key)} active={active} setActive={setActive}
                  date={dateRange?.column === c.key ? { ...dateRange, from, to, setFrom, setTo } : null}
                  sortDir={sort && sort.key === c.key ? sort.dir : null}
                  onSort={c.sort !== false ? (dir) => setSort({ key: c.key, dir }) : null} />
              </th>
            ) : (
            <th key={c.key} className={`${c.align === 'right' ? 'n-ta-r' : ''}${sort && sort.key === c.key ? ' sorted' : ''}${c.className ? ` ${c.className}` : ''}`.trim() || undefined}
              style={c.width ? { width: c.width } : undefined} title={c.title}
              onClick={() => c.sort !== false && toggleSort(c.key)}>
              {c.label}{c.sort !== false && <span className="sort">{sort && sort.key === c.key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>}
            </th>
            )
          ))}
          {rowActions && <th className="n-ta-r n-act-c">{actionsLabel}</th>}
          {pickColumns && !pickerHost && <th className="n-ta-r n-colpick-c">{picker}</th>}</tr></thead>
          <tbody>
            {view.length === 0 && <tr><td colSpan={colCount}><Empty title={narrowed ? 'No matches' : (empty || 'No records yet')} hint={narrowed ? 'Try clearing the search, filters or dates.' : emptyHint} /></td></tr>}
            {pageRows.map((row, i) => {
              const rid = idOf(row);
              const checked = sel.has(rid);
              const expanded = renderExpanded ? renderExpanded(row) : null;
              return (
              <Fragment key={rid ?? i}>
              <tr className={`${onRowClick ? 'click' : ''}${checked ? ' n-sel' : ''}${expanded ? ' n-expanded' : ''}${rowClass ? ` ${rowClass(row)}` : ''}`.trim() || undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {selectable && (
                  /* stopPropagation so ticking a row never also opens it */
                  <td className="n-cbx-c" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" className="n-cbx" checked={checked}
                      disabled={rid == null} onChange={() => toggleRow(rid)}
                      aria-label="Select row" />
                  </td>
                )}
                {cols.map((c) => <td key={c.key} className={[c.align === 'right' ? 'n-ta-r' : '', c.className || ''].join(' ').trim() || undefined}>{c.render ? c.render(row) : row[c.key]}</td>)}
                {rowActions && <td className="n-ta-r n-act-c">{rowActions(row)}</td>}
                {pickColumns && !pickerHost && <td />}
              </tr>
              {expanded && (
                <tr className="n-exp-row">
                  <td colSpan={colCount}>{expanded}</td>
                </tr>
              )}
              </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* The pager shows once the list outruns the SMALLEST size on offer, not the
          current one — otherwise picking 100 on a 40-row table hides the control that
          would let you pick 10 again. */}
      {pageSize > 0 && view.length > Math.min(...sizeChoices) && (
        <div className="n-pager">
          <span className="n-pager-info">
            {size ? `${(safePage - 1) * size + 1}–${Math.min(safePage * size, view.length)} of ${view.length}` : `${view.length} rows`}
          </span>
          <div className="n-pager-btns">
            {!hasBar && viewControl}
            <label className="n-pager-size">
              <span>Rows</span>
              <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}
                aria-label="Rows per page">
                {sizeChoices.map((n) => <option key={n} value={n}>{n}</option>)}
                <option value={0}>All</option>
              </select>
            </label>
            <button disabled={safePage === 1 || !size} onClick={() => setPage((p) => p - 1)} title="Previous page" aria-label="Previous page">{I.chevL}</button>
            <span className="mono">{safePage} / {totalPages}</span>
            <button disabled={safePage === totalPages || !size} onClick={() => setPage((p) => p + 1)} title="Next page" aria-label="Next page">{I.chevR}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Modal + Drawer ────────────────────────────────────────────────────────── */
export function Modal({ eyebrow, title, sub, children, onClose, onConfirm, confirmLabel = 'Save', cancelLabel = 'Cancel', width, size = 'md', danger, over, saving, confirmDisabled = false }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className={`n-mov${over ? ' over' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`n-modal ${size}`} style={width ? { width } : undefined} role="dialog" aria-modal="true" aria-label={title}
        ref={ref} tabIndex={-1}>
        <button type="button" className="n-m-close" onClick={onClose} aria-label="Close" title="Close">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" /></svg>
        </button>
        {eyebrow && <div className="n-m-eyebrow">{eyebrow}</div>}
        <div className="n-m-title">{title}</div>
        {sub && <div className="n-m-sub">{sub}</div>}
        {children}
        <div className="n-m-act">
          <button className="n-btn ghost sm" onClick={onClose} disabled={saving}>{cancelLabel}</button>
          {/* `saving` blocks the double-submit. Without it a slow write invites a second
              click, and for anything that mints a record that means two of them. */}
          {onConfirm && (
            /* `confirmDisabled` — the form is not ready yet; its label says why (27 Nov 2026) */
            <button className={`n-btn sm${danger ? ' danger' : ''}`} disabled={saving || confirmDisabled}
              onClick={() => onConfirm()}>{saving ? 'Working…' : confirmLabel}</button>
          )}
        </div>
      </div>
    </div>
  );
}
/* The picked set of a multi-Select, spelled out. The field's button can only afford a
   count once there are several, and "8 selected" is not something anyone can check —
   this is where you see that you picked the right eight, and drop the wrong one. */
export const Chips = ({ items = [], onRemove, empty }) => (
  items.length === 0
    ? (empty ? <div className="n-ts" style={{ marginTop: 8 }}>{empty}</div> : null)
    : (
      <div className="n-chips">
        {items.map((c) => (
          <span key={c.value} className="n-chip-x">
            {c.label}
            {onRemove && (
              <button type="button" onClick={() => onRemove(c.value)} title={`Remove ${c.label}`} aria-label={`Remove ${c.label}`}>×</button>
            )}
          </span>
        ))}
      </div>
    )
);

export const Field = ({ label, children, span }) => <div className={`n-field${span ? ` ${span === 'all' ? 'span-all' : 'span2'}` : ''}`}><label className="n-fl">{label}</label>{children}</div>;
/* A "how is this worked out?" affordance for any number the reader did not compute.
   A ? rather than the word "help", because it sits beside headings and figures where a
   word competes with the thing it is explaining; the title and aria-label carry the
   meaning, and the 18px circle gets a padded hit area in CSS. */
export const HelpDot = ({ onClick, label = 'How is this worked out?' }) => (
  <button type="button" className="n-hbtn" title={label} aria-label={label}
    onClick={(e) => { e.stopPropagation(); onClick(e); }}>?</button>
);

export const Input = (p) => <input className="n-inp" {...p} />;
export const Textarea = (p) => <textarea className="n-inp" {...p} />;

export function Drawer({ children, onClose }) {
  return <div className="n-drawer-ov" onClick={(e) => e.target === e.currentTarget && onClose()}><div className="n-drawer">{children}</div></div>;
}

export function SegField({ options, value, onChange, compact = false, title }) {
  return (
    <div className={`n-segf${compact ? ' compact' : ''}`} title={title}>
      {options.map((o) => (
        <button key={o.value} type="button" className={value === o.value ? 'on' : ''}
          title={o.title} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/* ── ApexCharts (theme-aware, reads .nx3 tokens · mirrors cerebro useApex) ──── */
const FONT = "'Nunito',sans-serif";
const MONO = "'JetBrains Mono',monospace";
/* number → shortest exact-looking label: 4 → "4", 4.25 → "4.25", 4.5 → "4.5". Used for
   chart threshold labels, where rounding to 1 dp would misstate the threshold. */
const trimNum = (n) => String(Math.round((Number(n) + Number.EPSILON) * 100) / 100);
export function apexBase() {
  const root = (typeof document !== 'undefined' && document.querySelector('.nx3')) || null;
  const light = root ? root.classList.contains('light') : false;
  const cs = root ? getComputedStyle(root) : null;
  const v = (n, fb) => (cs && cs.getPropertyValue(n).trim()) || fb;
  const c = {
    ac: v('--ac', '#22D3A5'), acDeep: v('--ac-deep', '#0EA47C'), tx: v('--tx', '#EEF0F8'),
    tx2: v('--tx2', '#7A8398'), grid: v('--grid', '#20242f'), bg2: v('--bg2', '#0F1117'),
    warn: v('--warn', '#eab308'), bad: v('--bad', '#ef4444'), cyan: v('--cyan', '#06b6d4'),
    purple: v('--purple', '#a855f7'), orange: v('--orange', '#f97316'), blue: v('--blue', '#60a5fa'), ok: v('--ok', '#22c55e'),
  };
  const base = {
    chart: { toolbar: { show: false }, background: 'transparent', foreColor: c.tx2, fontFamily: FONT, animations: { enabled: true, speed: 380 } },
    grid: { borderColor: c.grid, strokeDashArray: 4, padding: { left: 6, right: 6 } },
    legend: { labels: { colors: c.tx2 }, fontFamily: FONT, fontSize: '12px', markers: { radius: 3 } },
    xaxis: { labels: { style: { fontFamily: MONO, colors: c.tx2, fontSize: '10px' } }, axisBorder: { color: c.grid }, axisTicks: { color: c.grid } },
    yaxis: { labels: { style: { fontFamily: MONO, colors: c.tx2, fontSize: '10px' } } },
    dataLabels: { enabled: false },
    theme: { mode: light ? 'light' : 'dark' },
    tooltip: { theme: light ? 'light' : 'dark', style: { fontFamily: FONT } },
    states: { hover: { filter: { type: 'lighten', value: 0.06 } } },
    noData: { text: 'No data yet', style: { color: c.tx2, fontFamily: FONT, fontSize: '13px' } },
  };
  return { c, base };
}

/* `onSelect(index, seriesIndex)` — an optional click on a chart's point, bar or slice.
   Additive: a chart without it behaves exactly as before. The selection state is turned
   off so a clicked bar does not stay dimmed after its action has run. For an area chart
   the click lands anywhere in the plot and picks the point the hover line is on. */
function selectEvents(onSelect, area = false) {
  if (!onSelect) return {};
  const pick = (cfg, ctx) => {
    const i = cfg?.dataPointIndex >= 0 ? cfg.dataPointIndex : ctx?.w?.globals?.capturedDataPointIndex;
    if (i != null && i >= 0) onSelect(i, Math.max(0, cfg?.seriesIndex ?? ctx?.w?.globals?.capturedSeriesIndex ?? 0));
  };
  return area
    ? { events: { click: (e, ctx, cfg) => pick(cfg, ctx) } }
    : { events: { dataPointSelection: (e, ctx, cfg) => pick(cfg, ctx) } };
}
const NO_ACTIVE = { active: { allowMultipleDataPointsSelection: false, filter: { type: 'none' } } };

/* Apex measures container width at init and can read 0 inside flex/grid before
   layout settles → charts render blank. Nudge a resize once after mount. */
function useNudge() {
  useEffect(() => {
    const t = setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch { /* noop */ } }, 90);
    return () => clearTimeout(t);
  }, []);
}

/* `every` prints one x label in that many, counted back from the last so the newest
   day is always named and the gaps stay even, flat — for a narrow card, where every label
   rotated and printed over its neighbours. The categories become their indexes so the
   axis can be thinned without blank (and so duplicate) categories, which merge points;
   the hover still names each one in full. Omitted, the chart labels as it always has. */
export function Area({ categories, series, colors, height = 210, every, onSelect }) {
  useNudge();
  const { c, base } = apexBase();
  const options = {
    ...base, chart: { ...base.chart, type: 'area', height, stacked: false, ...selectEvents(onSelect, true) },
    colors: colors || [c.ac, c.cyan, c.purple],
    stroke: { curve: 'smooth', width: 2.5 },
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.03, stops: [0, 90] } },
    xaxis: every
      ? { ...base.xaxis, categories: categories.map((_, i) => String(i)), tickPlacement: 'on',
        labels: { ...(base.xaxis?.labels || {}), rotate: 0, hideOverlappingLabels: false,
          formatter: (v) => { const i = +v; return (categories.length - 1 - i) % every === 0 ? categories[i] : ''; } } }
      : { ...base.xaxis, categories, tickPlacement: 'on' },
    ...(every ? { tooltip: { ...(base.tooltip || {}), x: { formatter: (v, o) => categories[o?.dataPointIndex ?? +v] ?? v } } } : {}),
  };
  const el = <Chart options={options} series={series} type="area" height={height} />;
  return onSelect ? <div className="n-chart-pick">{el}</div> : el;
}
/**
 * Axis labels that stay DISTINCT after shortening.
 *
 * A plain `name.slice(0, n)` keeps the start of the string, which is exactly the part
 * that tends to be shared. This estate names programmes by client first — "SKG — Colab
 * Meta (2028)", "SKG — Colab Meta (2030)", "SKG — Colab Meta (2027 — Electives Group A,
 * PE VI)" — so the dashboard's top-six chart drew five bars labelled "SKG — Colab Me"
 * and one other. Six bars, two readable labels, and no way to tell which programme any
 * of them was.
 *
 * So: truncate, then look for collisions, and for anything that collided show the head
 * AND the tail instead. The tail is where the distinguishing part lives in every naming
 * scheme this estate uses — a year, a cohort, a group letter.
 */
export function shortLabels(names, max = 28) {
  const ell = '…';
  const head = (s) => (s.length <= max ? s : s.slice(0, max - 1).trimEnd() + ell);
  const out = (names || []).map((n) => head(String(n ?? '')));
  const groups = new Map();
  out.forEach((v, i) => { if (!groups.has(v)) groups.set(v, []); groups.get(v).push(i); });
  for (const [, idx] of groups) {
    if (idx.length < 2) continue;
    idx.forEach((i) => {
      const full = String(names[i] ?? '');
      const keep = Math.max(6, Math.floor((max - 1) / 3));
      const tail = full.slice(-(max - keep - 1)).replace(/^[\s—–-]+/, '');
      out[i] = full.slice(0, keep).trimEnd() + ell + tail;
    });
  }
  return out;
}

export function Bars({ categories, series, colors, height = 220, stacked = false, horizontal = false, distributed = false, gradient = false, onSelect }) {
  useNudge();
  const { c, base } = apexBase();
  const options = {
    ...base, chart: { ...base.chart, type: 'bar', height, stacked, ...selectEvents(onSelect) },
    ...(onSelect ? { states: { ...base.states, ...NO_ACTIVE } } : {}),
    colors: colors || [c.ac, c.cyan, c.purple],
    plotOptions: { bar: { columnWidth: '55%', barHeight: '62%', borderRadius: 6, borderRadiusApplication: 'end', horizontal, distributed } },
    fill: gradient
      ? { type: 'gradient', gradient: { shade: base.theme.mode === 'light' ? 'light' : 'dark', type: horizontal ? 'horizontal' : 'vertical', shadeIntensity: 0.4, opacityFrom: 1, opacityTo: 0.72, stops: [0, 100] } }
      : { opacity: 1 },
    legend: { ...base.legend, show: series.length > 1 && !distributed },
    xaxis: { ...base.xaxis, categories },
  };
  const el = <Chart options={options} series={series} type="bar" height={height} />;
  return onSelect ? <div className="n-chart-pick">{el}</div> : el;
}
/* Polar-area — a radial take on a distribution (cooler than a flat bar/pie). Series is
   a flat number[] like a pie; each slice's radius scales with its value. */
export function PolarArea({ labels, series, colors, height = 250 }) {
  useNudge();
  const { c, base } = apexBase();
  const options = {
    ...base, chart: { ...base.chart, type: 'polarArea', height },
    labels, colors: colors || [c.ac, c.cyan, c.warn, c.bad, c.purple],
    stroke: { colors: [c.bg2], width: 1.5 },
    fill: { opacity: 0.85 },
    legend: { ...base.legend, position: 'bottom' },
    yaxis: { show: false },
    plotOptions: { polarArea: { rings: { strokeColor: c.grid }, spokes: { strokeWidth: 1, connectorColors: c.grid } } },
  };
  return <Chart options={options} series={series} type="polarArea" height={height} />;
}
export function Donut({ labels, series, colors, height = 230, totalLabel = 'Total', centerValue, centerLabel, onSelect }) {
  useNudge();
  const { c, base } = apexBase();
  // centerValue/centerLabel override the default "sum of series" in the middle —
  // e.g. show an average rating there instead of a raw total (spec §5).
  const options = {
    ...base, chart: { ...base.chart, type: 'donut', height, ...selectEvents(onSelect) },
    ...(onSelect ? { states: { ...base.states, ...NO_ACTIVE } } : {}),
    labels, colors: colors || [c.ac, c.warn, c.bad, c.cyan, c.purple, c.orange],
    stroke: { width: 2, colors: [c.bg2] }, legend: { ...base.legend, position: 'bottom' },
    plotOptions: { pie: { donut: { size: '70%', labels: { show: true,
      name: { fontFamily: FONT, fontSize: '12px', color: c.tx2 },
      value: { fontFamily: MONO, fontSize: '24px', fontWeight: 900, color: c.tx, formatter: (v) => `${v}` },
      total: { show: true, label: centerLabel || totalLabel, color: c.tx2, fontFamily: FONT, fontSize: '11px',
        formatter: (w) => (centerValue != null ? String(centerValue) : `${w.globals.seriesTotals.reduce((a, b) => a + b, 0)}`) },
    } } } },
  };
  const el = <Chart options={options} series={series} type="donut" height={height} />;
  return onSelect ? <div className="n-chart-pick">{el}</div> : el;
}

/* Concentric radial bars — one ring per item, each filled to its score (value/max),
   with an average/summary in the hollow centre and a colour legend below. */
export function RadialBars({ labels, values, max = 5, decimals = 1, colors, centerLabel = 'Avg', centerValue, height = 340 }) {
  useNudge();
  const { c, base } = apexBase();
  const series = values.map((v) => Math.max(0, Math.min(100, Math.round((Number(v) / (max || 1)) * 100))));
  const options = {
    ...base,
    chart: { ...base.chart, type: 'radialBar', height },
    labels,
    colors: colors || [c.ac, c.cyan, c.blue, c.purple, c.acDeep, c.warn, c.orange, c.bad],
    stroke: { lineCap: 'round' },
    legend: { ...base.legend, show: true, position: 'bottom', fontSize: '11px', markers: { radius: 6 } },
    plotOptions: { radialBar: {
      hollow: { size: series.length > 4 ? '30%' : '44%' },
      track: { background: c.grid, opacity: 0.3, margin: series.length > 6 ? 3 : 6 },
      dataLabels: {
        name: { fontFamily: FONT, fontSize: '12px', color: c.tx2 },
        value: { fontFamily: MONO, fontSize: '15px', fontWeight: 800, color: c.tx, offsetY: 4, formatter: (v) => (Number(v) / 100 * max).toFixed(decimals) },
        total: { show: true, label: centerLabel, color: c.tx2, fontFamily: FONT, fontSize: '11px', formatter: () => (centerValue != null ? String(centerValue) : '') },
      },
    } },
  };
  return <Chart options={options} series={series} type="radialBar" height={height} />;
}

/* Diverging bars around a target — each item's bar grows RIGHT (above target, good)
   or LEFT (below target, low) from a centre line at `target`. Colour follows the SIGN
   (green above / red below), never identity, so the sections/criteria dragging below
   the benchmark jump out instantly. `data` = [{label, value}]; sorted best→worst.
   `target` defaults to the INCENTIVE BENCHMARK (4.25) — the incentive policy pays out
   only at 4.25 and above, so that, not a round 4.0, is the line a rating is judged
   against. Charts measuring something else (e.g. audit delivery criteria) pass their
   own `target` explicitly. */
export function DivergingBars({ data = [], target = 4.25, max = 5, height, valueSuffix = '/ 5', targetLabel = 'target' }) {
  useNudge();
  const { c, base } = apexBase();
  const sorted = [...data].filter((d) => Number.isFinite(Number(d.value))).sort((a, b) => Number(b.value) - Number(a.value));
  const deltas = sorted.map((d) => +(Number(d.value) - target).toFixed(2));
  const maxAbs = Math.max(0.5, ...deltas.map((v) => Math.abs(v)));
  const h = height || Math.max(200, sorted.length * 44);

  /* AXIS PRECISION. The axis is a derived scale — each tick is `target + delta` — so
     with a 4.25 target the raw ticks are 3.75 / 4.00 / 4.25 / 4.50 / 4.75. Formatting
     those at 1 decimal printed the centre tick as "4.3": the chart contradicted its
     own benchmark.

     Two things make the labels trustworthy at any spread:

     1. NICE STEPS. Dividing the range into a fixed 4 slices produced arbitrary tick
        values (a 2.15 arm gave 1.075-wide steps → ticks like 3.175, which no sane
        number of decimals can print exactly). Steps are now chosen from human
        increments, so every tick is a clean multiple and therefore printable exactly.
     2. PRECISION FROM THE TICKS, not assumed. 1dp only when every tick is exactly
        representable at 1dp, else 2dp — so a whole-number target (audits, target 4)
        still reads "3.5 / 4.0 / 4.5" without gaining a pointless second decimal. */
  const NICE_STEPS = [0.05, 0.1, 0.25, 0.5, 1, 2];
  const step = NICE_STEPS.find((s) => s * 2 >= maxAbs - 1e-9) || Math.ceil(maxAbs / 2);
  const ceilStep = (v) => Math.ceil(v / step - 1e-9) * step;
  // Arms sized to the DATA and rounded out to a whole step, so the plot is not padded
  // with empty range on a side that has no bars.
  const upArm = ceilStep(Math.max(step, 0, ...deltas));
  const downArm = ceilStep(Math.max(step, 0, ...deltas.map((v) => -v)));
  const tickCount = Math.max(2, Math.round((upArm + downArm) / step));
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => target - downArm + i * step);
  const axisDp = ticks.some((t) => Math.abs(t * 10 - Math.round(t * 10)) > 1e-9) ? 2 : 1;
  const axisFmt = (v) => (Math.round((target + Number(v)) * 100) / 100).toFixed(axisDp);
  /* Deltas at 1dp collapsed genuinely different bars onto the same label — three
     sections at -0.25, -0.31 and -0.34 all read "-0.3" while visibly differing in
     length. 2dp matches the precision the comparison table uses. */
  const deltaFmt = (v) => {
    const n = Number(v);
    return `${n > 0 ? '+' : ''}${n.toFixed(2)}`;
  };

  const options = {
    ...base,
    chart: { ...base.chart, type: 'bar', height: h },
    colors: deltas.map((v) => (v >= 0 ? c.ac : c.bad)),
    // Headroom for the centre-line label, which sits above the plot (see annotations).
    grid: { ...base.grid, padding: { ...(base.grid?.padding || {}), top: 16 } },
    plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 5, borderRadiusApplication: 'end', barHeight: '60%' } },
    dataLabels: { enabled: true, formatter: deltaFmt, style: { colors: [c.tx2], fontWeight: 800, fontSize: '11px' } },
    legend: { show: false },
    xaxis: { ...base.xaxis, categories: sorted.map((d) => d.label), min: -downArm, max: upArm, tickAmount: tickCount, labels: { ...base.xaxis.labels, formatter: axisFmt } },
    yaxis: { ...base.yaxis, labels: { ...base.yaxis.labels, maxWidth: 170 } },
    /* Centre-line label. Two things matter here:
       · FULL PRECISION — `trimNum`, not toFixed(1), so a 4.25 benchmark is never
         labelled "4.3".
       · HORIZONTAL — ApexCharts draws x-axis annotation labels VERTICALLY by default,
         which rendered "target 4.25" rotated straight through the bars nearest the
         centre line and over their data labels. Forced horizontal and lifted clear of
         the plot area (with matching grid padding above). */
    annotations: {
      xaxis: [{
        x: 0,
        strokeDashArray: 3,
        borderColor: c.tx2,
        label: {
          text: `${targetLabel} ${trimNum(target)}`,
          orientation: 'horizontal',
          position: 'top',
          textAnchor: 'middle',
          offsetY: -6,
          borderColor: 'transparent',
          style: { color: c.tx2, background: 'transparent', fontFamily: FONT, fontSize: '10px', fontWeight: 700 },
        },
      }],
    },
    tooltip: { ...base.tooltip, y: { formatter: (v) => `${(target + Number(v)).toFixed(2)} ${valueSuffix}  ·  ${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(2)} vs ${targetLabel}` } },
  };
  return <Chart options={options} series={[{ name: `vs ${targetLabel}`, data: deltas }]} type="bar" height={h} />;
}

/* Radial "skill web" — a central node ringed by satellite nodes on a spider-web
   grid, each satellite carrying a value badge. Pure themed SVG (accent = --ac), no
   chart lib. `nodes` = [{label, value}]. Scales to its container via viewBox. */
export function SkillWeb({ center = 'Overall', nodes = [], rings = 5, size = 520 }) {
  // Measure the container and render the SVG at an explicit PIXEL square — percentage /
  // aspect-ratio sizing collapses inside this flex/grid card, so we size it directly.
  const wrapRef = useRef(null);
  const [dim, setDim] = useState(360);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => setDim(Math.max(260, Math.min(size, el.clientWidth || size)));
    measure();
    let ro;
    try { ro = new ResizeObserver(measure); ro.observe(el); } catch { /* noop */ }
    return () => { if (ro) ro.disconnect(); };
  }, [size]);
  const list = nodes.filter(Boolean);
  const N = Math.max(list.length, 3);
  const S = 560, cx = S / 2, cy = S / 2, R = S * 0.37;
  const ang = (i) => ((-90 + i * (360 / N)) * Math.PI) / 180;
  const pt = (i, rad) => [cx + rad * Math.cos(ang(i)), cy + rad * Math.sin(ang(i))];
  const ringPoly = (k) => Array.from({ length: N }, (_, i) => pt(i, (R * k) / rings).join(',')).join(' ');
  const words = String(center).split(/\s+/).slice(0, 2);
  const lw = (s) => String(s).length * 6.6 + 18;
  return (
    <div ref={wrapRef} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <svg viewBox={`0 0 ${S} ${S}`} width={dim} height={dim} style={{ display: 'block' }}>
        <defs>
          <radialGradient id="sw-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--ac)" stopOpacity="0.85" />
            <stop offset="65%" stopColor="var(--ac)" stopOpacity="0.30" />
            <stop offset="100%" stopColor="var(--ac)" stopOpacity="0.10" />
          </radialGradient>
        </defs>
        <polygon points={ringPoly(rings)} fill="var(--ac)" fillOpacity="0.045" stroke="none" />
        {Array.from({ length: rings }, (_, k) => (
          <polygon key={k} points={ringPoly(k + 1)} fill="none" stroke="var(--ac)" strokeOpacity={0.14 + 0.045 * k} strokeWidth={k === rings - 1 ? 1.4 : 1} />
        ))}
        {list.map((_, i) => { const [x, y] = pt(i, R); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--ac)" strokeOpacity="0.18" strokeWidth="1" />; })}
        <circle cx={cx} cy={cy} r={R * 0.26} fill="url(#sw-core)" stroke="var(--ac)" strokeOpacity="0.55" strokeWidth="2" />
        {words.map((w, i) => (
          <text key={i} x={cx} y={cy + (i - (words.length - 1) / 2) * 17 + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="var(--tx)" style={{ letterSpacing: '.05em' }}>{w.toUpperCase()}</text>
        ))}
        {list.map((n, i) => {
          const [x, y] = pt(i, R);
          const w = lw(n.label);
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="21" fill="var(--ac)" fillOpacity="0.16" />
              <circle cx={x} cy={y} r="15" fill="var(--ac)" stroke="var(--bg2)" strokeWidth="3" />
              {n.value != null && n.value !== '' && (
                <>
                  <circle cx={x + 15} cy={y + 13} r="9.5" fill="var(--bg3)" stroke="var(--ac)" strokeWidth="1.4" />
                  <text x={x + 15} y={y + 16.5} textAnchor="middle" fontSize="9" fontWeight="800" fill="var(--ac)">{n.value}</text>
                </>
              )}
              <rect x={x - w / 2} y={y + 24} width={w} height="20" rx="6" fill="var(--bg3)" stroke="var(--brd)" />
              <text x={x} y={y + 37.5} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--tx)">{n.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* GitHub-style activity heatmap with a timeline selector (30d / 6mo / 1yr) */
const HEAT_RANGES = [{ id: '30d', label: '30d', weeks: 5 }, { id: '6mo', label: '6mo', weeks: 26 }, { id: '1yr', label: '1yr', weeks: 53 }];
const HEAT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const hfrac = (x) => { const s = Math.sin(x) * 43758.5453; return s - Math.floor(s); };
export function Heatmap({ seed = 3, accent = 'green', unit = 'contributions' }) {
  const [range, setRange] = useState('6mo');
  const weeks = HEAT_RANGES.find((r) => r.id === range).weeks;
  const cells = useMemo(() => {
    const out = [];
    for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
      const v = hfrac(w * 31.7 + d * 7.3 + seed * 13.1 + 1);
      const weekend = d === 0 || d === 6;
      const z = weekend ? 0.68 : 0.36;                 // more empty days on weekends
      const lvl = v < z ? 0 : v < z + 0.18 ? 1 : v < z + 0.32 ? 2 : v < z + 0.42 ? 3 : 4;
      out.push(lvl);
    }
    return out;
  }, [weeks, seed]);
  const total = cells.reduce((a, l) => a + l * 3, 0);
  const now = 6; // Jul index (mock "today")
  const labels = [];
  const stepW = Math.max(1, Math.round(weeks / (range === '30d' ? 1.5 : range === '6mo' ? 6 : 12)));
  for (let w = 0; w < weeks - 1; w += stepW) {
    const m = (now - Math.round((weeks - w) / 4.345) + 24) % 12;
    labels.push({ w, m: HEAT_MONTHS[m] });
  }
  const DOW = ['', 'Mon', '', 'Wed', '', 'Fri', ''];
  return (
    <div>
      <div className="n-row n-bt" style={{ marginBottom: 12 }}>
        <span className="n-ts">{total.toLocaleString()} {unit} · {range === '30d' ? 'last 30 days' : range === '6mo' ? 'last 6 months' : 'last year'}</span>
        <div className="n-seg">{HEAT_RANGES.map((r) => <button key={r.id} className={range === r.id ? 'on' : ''} onClick={() => setRange(r.id)}>{r.label}</button>)}</div>
      </div>
      <div className="n-heat-scroll">
        <div className="n-heat-body">
          <div className="n-hdow">{DOW.map((d, i) => <span key={i}>{d}</span>)}</div>
          <div>
            <div className={`n-hgrid acc-${accent}`}>{cells.map((lvl, i) => <span key={i} className={`n-cc l${lvl}`} />)}</div>
            <div className="n-hmonths" style={{ width: weeks * 14 }}>{labels.map((l, i) => <span key={i} style={{ left: l.w * 14 }}>{l.m}</span>)}</div>
          </div>
        </div>
      </div>
      <div className="n-row" style={{ gap: 6, marginTop: 8, justifyContent: 'flex-end' }}>
        <span className="n-ts">Less</span>
        {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`n-cc l${l} acc-${accent}`} />)}
        <span className="n-ts">More</span>
      </div>
    </div>
  );
}

/* ── activity / audit trail timeline ──────────────────────────────────────── */
export function ActivityTrail({ items, kindColor, max }) {
  const rows = max ? items.slice(0, max) : items;
  return (
    <div className="n-trail">
      {rows.map((a) => (
        <div className="n-trail-row" key={a.id}>
          <span className="n-trail-dot" style={{ background: `var(--${(kindColor && kindColor[a.kind]) || 'ac'})` }} />
          <div className="n-trail-body">
            <div className="n-trail-main"><b>{a.who}</b> <span className="n-ts" style={{ display: 'inline' }}>{a.action}</span> <b>{a.target}</b></div>
            <div className="n-ts">{a.role} · {a.ts}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── OASIS-style score breakdown ───────────────────────────────────────────── */
export function ScoreBreakdown({ rows }) {
  return (
    <div className="n-brk">
      {rows.map((r) => (
        <div className="n-brk-row" key={r.label}>
          <span className="bl">{r.label}</span>
          <Bar pct={(r.pts / r.max) * 100} />
          <span className="bv">{r.pts}/{r.max}</span>
        </div>
      ))}
    </div>
  );
}

/* ── DateField ────────────────────────────────────────────────────────────────
   A date picker in the Nexus idiom, replacing <input type="date">.

   The native control renders as whatever the OS decides — a different shape, font and
   colour on every machine — so a form row would have three Nexus-styled controls and
   one that looked borrowed. It is also slow to drive: reaching a date three months out
   means clicking a chevron twelve times.

   So this carries a TYPE-AHEAD as well as a grid. The box accepts what people actually
   write: an ISO date, "4 sep", "sep 4", "today", "tomorrow", "+7", "-3", "4/9/2026".
   That is the "search" — the grid is for browsing, the box is for when you already know.

   Value in and out is always ISO yyyy-mm-dd, so it is a drop-in for the inputs it
   replaces and nothing downstream has to change. */

const DF_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DF_DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

const dfIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dfParseIso = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};
const dfShift = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };

/** What someone typed → a date, or null. Tolerant on purpose; this is the fast path. */
function dfParse(text, ref = new Date()) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return null;
  if (/^(today|tod|now)$/.test(t)) return dfShift(0);
  if (/^(tomorrow|tmr|tom)$/.test(t)) return dfShift(1);
  if (/^(yesterday|yest)$/.test(t)) return dfShift(-1);
  const rel = /^([+-])\s*(\d{1,3})\s*(d|day|days|w|week|weeks)?$/.exec(t);
  if (rel) {
    const n = Number(rel[2]) * (/^w/.test(rel[3] || '') ? 7 : 1);
    return dfShift(rel[1] === '-' ? -n : n);
  }
  const iso = dfParseIso(t);
  if (iso) return iso;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(t);
  if (dmy) {
    const y = dmy[3] ? Number(dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : ref.getFullYear();
    const d = new Date(y, Number(dmy[2]) - 1, Number(dmy[1]));
    if (!Number.isNaN(d.getTime())) return d;
  }
  // "4 sep 2026" / "sep 4" / "september 2026"
  const words = t.replace(/[,]/g, ' ').split(/\s+/).filter(Boolean);
  let month = -1; let dayN = null; let year = null;
  for (const w of words) {
    const mi = DF_MONTHS.findIndex((mm) => mm.toLowerCase().startsWith(w) && w.length >= 3);
    if (mi >= 0 && month < 0) { month = mi; continue; }
    if (/^\d{4}$/.test(w)) { year = Number(w); continue; }
    if (/^\d{1,2}$/.test(w) && dayN == null) dayN = Number(w);
  }
  if (month >= 0) {
    const d = new Date(year ?? ref.getFullYear(), month, dayN ?? 1);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

const dfLabel = (v) => {
  const d = dfParseIso(v);
  if (!d) return '';
  return `${DF_DOW[(d.getDay() + 6) % 7]} ${d.getDate()} ${DF_MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
};

/* A time, the kit's way (26 Nov 2026, Karan on the browser's own blue picker: "we need to stylize all
   elements right??"). Built like DateField (Karan, 26 Nov: "Use the same styling cue as the date
   picker … with search box and everything to choose my own time"): a button, and a popover with a box
   to type any time (1340 · 930 · 13:40 · 2 pm), quick picks, and an hour and a minute column.
   Value 'HH:MM' (24-hour); `min`/`max` bound it (the whole day by default); the columns are `step`
   minutes apart, typing takes any minute. An hour pick keeps the minutes; a minute pick closes it.
   Scrolling a column scrolls it — the popover re-places only when the PAGE scrolls (a column's own
   scroll used to re-place it and snap the column back to the chosen time). */
const tfMin = (t) => { const [a, b] = String(t || '').split(':').map(Number); return (a || 0) * 60 + (b || 0); };
const tfFmt = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
/** A time typed the way people type it → 'HH:MM', or '': 1340 · 930 · 9 · 13.40 · 13:40 · 2pm · 2:30 pm. */
export function tfParse(raw) {
  const t = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  const m = /^(\d{1,2})(?:[:.](\d{1,2}))?(am|pm)?$/.exec(t) || /^(\d{1,2})(\d{2})(am|pm)?$/.exec(t);
  if (!m) return '';
  let h = Number(m[1]); const mi = Number(m[2] || 0);
  if (m[3] && (h < 1 || h > 12)) return '';
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || mi > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}
const tfNow = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
export function TimeField({ value, onChange, min = '00:00', max = '23:59', step = 5, disabled = false, minWidth = 124, id, label = 'Time', quick = ['09:00', '12:00', '18:00'] }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [text, setText] = useState('');
  const ref = useRef(null);
  const popRef = useRef(null);
  const settled = useRef(false);
  const lo = tfMin(min); const hi = tfMin(max);
  const cur = value ? tfMin(value) : null;
  const place = useCallback(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const host = ref.current.closest('.nx3') || document.body;
    const width = Math.max(240, r.width);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom;
    const openUp = below < 360 && r.top > below;
    setPos({ host, left, width, ...(openUp ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    place();
    const onDoc = (e) => { if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return; setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onScroll = (e) => { if (popRef.current && e.target instanceof Node && popRef.current.contains(e.target)) return; place(); };
    document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', place);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', place); };
  }, [open, place]);
  useEffect(() => { if (open) { setText(''); settled.current = false; } }, [open]);
  /* once, as it opens: each column brought to the chosen hour and minute — inside the column only,
     never the page */
  useEffect(() => {
    if (!open || !pos || settled.current) return;
    settled.current = true;
    popRef.current?.querySelectorAll('.n-tf-col').forEach((col) => {
      const on = col.querySelector('.n-tf-opt.on');
      /* the column is position:relative, so an option's offsetTop is already within it */
      if (on) col.scrollTop = on.offsetTop - col.clientHeight / 2 + on.offsetHeight / 2;
    });
  }, [open, pos]);
  const hours = []; for (let h = Math.floor(lo / 60); h <= Math.floor(hi / 60); h += 1) hours.push(h);
  const mins = []; for (let mm = 0; mm < 60; mm += step) mins.push(mm);
  const inRange = (t) => { const v = tfMin(t); return v >= lo && v <= hi; };
  const clamp = (t) => Math.min(hi, Math.max(lo, t));
  const h0 = cur != null ? Math.floor(cur / 60) : null; const m0 = cur != null ? cur % 60 : null;
  const pickHour = (h) => onChange(tfFmt(clamp(h * 60 + (m0 ?? 0))));
  const pickMin = (mm) => { onChange(tfFmt(clamp((h0 ?? Math.floor(lo / 60)) * 60 + mm))); setOpen(false); };
  const nudge = (d) => onChange(tfFmt(clamp((cur ?? lo) + d * step)));
  const commit = (t) => { if (!t || !inRange(t)) return; onChange(t); setOpen(false); };
  const typed = tfParse(text);
  const chips = [['Now', tfNow()], ...quick.map((t) => [t, t])].filter(([, t]) => inRange(t));
  return (
    <div className="n-tf" ref={ref} style={{ minWidth }}>
      <button type="button" id={id} disabled={disabled} className={`n-sel-btn${open ? ' open' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-label={label}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); nudge(1); } if (e.key === 'ArrowDown') { e.preventDefault(); nudge(-1); } }}>
        <span className="n-df-ic">{I.clock || I.sched}</span>
        <span className="lbl mono">{value || '—'}</span>
        <span className="n-tf-tz">IST</span>
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="n-sel-pop n-df-pop n-tf-pop" role="dialog" aria-label={label}
          style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}>
          <div className="n-sel-search">
            <input autoFocus value={text} placeholder="Type a time — 1340, 9:30, 2 pm" aria-label={`${label} — type a time`}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && typed) { e.preventDefault(); commit(typed); } }} />
            {text && (typed && inRange(typed) ? (
              <button type="button" className="n-df-hint ok" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(typed)} title="Use this time">
                {typed} IST<span className="n-df-kbd">↵</span>
              </button>
            ) : <div className="n-df-hint">{typed ? `${typed} is outside ${min}–${max}` : 'Not a time I recognise — try 1340 or 2:30 pm'}</div>)}
          </div>
          {chips.length > 0 && <div className="n-df-quick">{chips.map(([l, t]) => <button key={l} type="button" onClick={() => commit(t)}>{l === 'Now' ? `Now · ${t}` : t}</button>)}</div>}
          <div className="n-tf-h"><span>Hour</span><span>Minute</span></div>
          <div className="n-tf-cols">
            <div className="n-tf-col" role="listbox" aria-label="Hour">
              {hours.map((h) => <button key={h} type="button" role="option" aria-selected={h === h0} className={`n-tf-opt mono${h === h0 ? ' on' : ''}`} onClick={() => pickHour(h)}>{String(h).padStart(2, '0')}</button>)}
            </div>
            <div className="n-tf-col" role="listbox" aria-label="Minute">
              {[...new Set([...mins, ...(m0 != null && !mins.includes(m0) ? [m0] : [])])].sort((a, z) => a - z).map((mm) => {
                const t = (h0 ?? Math.floor(lo / 60)) * 60 + mm;
                const bad = t < lo || t > hi;
                return <button key={mm} type="button" role="option" aria-selected={mm === m0} disabled={bad} className={`n-tf-opt mono${mm === m0 ? ' on' : ''}`} onClick={() => pickMin(mm)}>{String(mm).padStart(2, '0')}</button>;
              })}
            </div>
          </div>
        </div>, pos.host)}
    </div>
  );
}

export function DateField({
  value, onChange, placeholder = 'Pick a date', min, max, clearable = true, minWidth = 168, id,
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(() => dfParseIso(value) || new Date());
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const popRef = useRef(null);

  const place = useCallback(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const host = ref.current.closest('.nx3') || document.body;
    const width = Math.max(268, r.width);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom;
    const openUp = below < 330 && r.top > below;
    setPos({ host, left, width, ...(openUp ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    place();
    const onDoc = (e) => {
      if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  useEffect(() => { if (open) { setText(''); setCursor(dfParseIso(value) || new Date()); } }, [open, value]);

  const typed = dfParse(text);
  const commit = (d) => {
    if (!d) return;
    const iso = dfIso(d);
    if (min && iso < min) return;
    if (max && iso > max) return;
    onChange?.(iso);
    setOpen(false);
  };

  /* Monday-first grid, padded so a month always starts in the right column. */
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const todayIso = dfIso(new Date());

  return (
    <div className="n-df" ref={ref} style={{ minWidth }}>
      <button type="button" id={id} className={`n-sel-btn${open ? ' open' : ''}`}
        onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}>
        <span className="n-df-ic">{I.sched}</span>
        <span className="lbl">{value ? dfLabel(value) : <span className="n-df-ph">{placeholder}</span>}</span>
        {value && clearable && (
          <span className="n-df-x" role="button" tabIndex={-1} title="Clear"
            onClick={(e) => { e.stopPropagation(); onChange?.(''); }}>{I.close}</span>
        )}
      </button>

      {open && pos && createPortal(
        <div ref={popRef} className="n-sel-pop n-df-pop"
          style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}>
          <div className="n-sel-search">
            <input autoFocus value={text} placeholder="Type a date — 4 sep, today, +7, 2026-09-04"
              onChange={(e) => {
                setText(e.target.value);
                const d = dfParse(e.target.value);
                if (d) setCursor(d);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter' && typed) commit(typed); }} />
            {text && (
              /* Clickable, not just a hint. It reads as an offer — "4 Sep 2026" sitting
                 under what you typed — and it was inert: Enter was the only way to take
                 it, so typing a date and clicking the thing it showed you did nothing. */
              typed ? (
                <button type="button" className="n-df-hint ok" onMouseDown={(e) => e.preventDefault()}
                  onClick={() => commit(typed)} title="Use this date">
                  {dfLabel(dfIso(typed))}<span className="n-df-kbd">↵</span>
                </button>
              ) : (
                <div className="n-df-hint">Not a date I recognise</div>
              )
            )}
          </div>

          <div className="n-df-quick">
            {[['Today', 0], ['Tomorrow', 1], ['+1 week', 7]].map(([lbl, n]) => (
              <button key={lbl} type="button" onClick={() => commit(dfShift(n))}>{lbl}</button>
            ))}
          </div>

          <div className="n-df-nav">
            <button type="button" title="Previous month" aria-label="Previous month"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>{I.chevL}</button>
            <span>{DF_MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</span>
            <button type="button" title="Next month" aria-label="Next month"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>{I.chevR}</button>
          </div>

          <div className="n-df-grid">
            {DF_DOW.map((d) => <span key={d} className="n-df-dow">{d}</span>)}
            {cells.map((n, i) => {
              if (n == null) return <span key={`p${i}`} />;
              const d = new Date(cursor.getFullYear(), cursor.getMonth(), n);
              const iso = dfIso(d);
              const disabled = (min && iso < min) || (max && iso > max);
              return (
                <button key={iso} type="button" disabled={disabled}
                  className={`n-df-day${iso === value ? ' on' : ''}${iso === todayIso ? ' today' : ''}`}
                  onClick={() => commit(d)}>{n}</button>
              );
            })}
          </div>
        </div>, pos.host)}
    </div>
  );
}

/* ── Toggle ───────────────────────────────────────────────────────────────────
   An on/off switch in the Nexus idiom. A bare <input type="checkbox"> is drawn by
   the operating system — a white square that matches nothing else on the page —
   and it reads as "tick this to submit" rather than "this is on".

   A real <input> stays underneath, so it keeps the checkbox's keyboard behaviour,
   focus ring and form semantics; only the paint is ours. */
export function Toggle({ checked, onChange, label, hint, disabled, id }) {
  return (
    <label className={`n-tgl${disabled ? ' off' : ''}`} title={hint}>
      <input type="checkbox" id={id} checked={!!checked} disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)} />
      <span className="n-tgl-track" aria-hidden="true"><span className="n-tgl-knob" /></span>
      {label && <span className="n-tgl-lbl">{label}</span>}
    </label>
  );
}
