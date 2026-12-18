/* ══ A person's journey (Karan, 18 Dec 2026) ═════════════════════════════════════════════
   What someone has done in Command Console, as a branching timeline: the person at the root,
   one branch per area curving off a spine into its own lane, time running left to right from
   when they joined to today (3 months / 12 months / All). Spans — a project, a task from start
   to approval — are bars stacked so they never overlap; moments — a hand-in, a send-back, an
   approval, a milestone — are nodes; monthly totals — hours, approvals — are small stacked
   columns. A node opens a centred dialog with the way to the task or project; a tile in the
   band opens its branch.

   /journey is your own; /people/:id/journey someone else's — the server decides who may (the
   person, a manager of a task they are on, admins) and sends the app-activity branch to admins
   only. Each branch is read on its own, and what is not recorded is said, never drawn. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, Empty, I, Modal, SegField, useTableDefault, useUrlState } from '../kit/ui.jsx';
import { Band, Columns, Tile } from '../kit/viz.jsx';
import { initialsOf } from '../parts.jsx';
import { STATUS_OF } from '../taskModel.js';
import { JourneySkel } from './skeletons.jsx';

const DAY = 864e5;
const BR = [
  { key: 'milestones', label: 'Milestones', tone: 'm' },
  { key: 'projects', label: 'Projects', tone: 'p' },
  { key: 'tasks', label: 'Tasks', tone: 't' },
  { key: 'reviews', label: 'Reviews', tone: 'r' },
  { key: 'hours', label: 'Hours', tone: 'h' },
  { key: 'dates', label: 'Due dates', tone: 'd' },
  { key: 'activity', label: 'App activity', tone: 'a' },
];
const SPANS = [{ value: '3m', label: '3 months' }, { value: '12m', label: '12 months' }, { value: 'all', label: 'All' }];
const PART_TONES = ['d', 'c', 'e', 'a', 'b'];
const KIND_WORD = { freelancer: 'Freelancer', manager: 'Manager', admin: 'Admin' };
const ms = (d) => (d ? new Date(String(d).length === 10 ? `${d}T00:00:00+05:30` : d).getTime() : NaN);
const fmt = (d) => (Number.isFinite(ms(d)) ? new Date(ms(d)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const monthName = (m) => new Date(`${m}-01T00:00:00+05:30`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
const h1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const tenure = (from) => {
  const d = Math.max(0, (Date.now() - ms(from)) / DAY);
  const y = Math.floor(d / 365); const m = Math.floor((d % 365) / 30.4);
  return y ? `${y} y ${m} m` : m ? `${m} m` : `${Math.round(d)} d`;
};

/* spans stacked into rows so two never draw over each other */
function stack(items) {
  const ends = [];
  return items.slice().sort((a, z) => a.x0 - z.x0).map((it) => {
    let r = ends.findIndex((e) => e < it.x0 - 3);
    if (r < 0) { r = ends.length; ends.push(0); }
    ends[r] = it.x1;
    return { ...it, row: r };
  });
}

export default function Journey({ me }) {
  const { id: param } = useParams();
  const nav = useNavigate();
  const id = param || me?.employeeId || '';
  const [span, setSpan] = useUrlState('span', '12m');
  const dv = useTableDefault('cc:journey', { state: { span: span === '12m' ? '' : span }, apply: (v) => setSpan(SPANS.some((s) => s.value === v.span) ? v.span : '12m'), what: 'Journey' });
  const [d, setD] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    setD(null);
    api(`/console/people/${encodeURIComponent(id)}/journey`).then((x) => live && setD(x)).catch((e) => live && setD({ error: e.message || 'Could not read the journey' }));
    return () => { live = false; };
  }, [id]);
  const manages = me?.consoleRole === 'admin' || me?.consoleRole === 'manager';
  const own = !param || param === me?.employeeId;
  const back = own ? null : (
    <div className="n-crumb"><button type="button" className="n-back" onClick={() => (window.history.length > 1 ? nav(-1) : nav(manages ? '/people' : '/'))}>{I.chevL}Back</button></div>
  );
  return (
    <div className="n-page cc-jy">
      {back}
      <header className="cc-jy-head">
        <div>
          <h1 className="cc-jy-t">{own ? 'Your journey' : d?.person?.name ? `${d.person.name} · journey` : 'Journey'}</h1>
          {d?.person && (
            <div className="cc-jy-who">
              <Badge tone="b-c">{KIND_WORD[d.person.kind] || d.person.kind}</Badge>
              <span className="mono n-cs">{d.person.id}</span>
              {d.person.track && <span className="n-cs">{d.person.track}</span>}
              {d.can?.narrowed && <Badge tone="b-m">Your projects only</Badge>}
            </div>
          )}
        </div>
        <div className="cc-jy-ctl">
          <SegField compact value={span} onChange={(v) => setSpan(v)} options={SPANS} title="How far back" />
          {dv.control}
        </div>
      </header>
      {!d ? <JourneySkel /> : d.error ? (
        <div className="n-card"><Empty icon={I.alert} title="Could not open this journey" hint={d.error} /></div>
      ) : <JourneyView d={d} span={span} nav={nav} manages={manages} />}
    </div>
  );
}

function JourneyView({ d, span, nav, manages }) {
  const b = d.branches;
  const free = d.person.kind === 'freelancer';
  const [open, setOpen] = useState(null);
  const laneRefs = useRef({});
  const goLane = (k) => laneRefs.current[k]?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const tasks = b.tasks || [];
  const done = tasks.filter((x) => x.done).length;
  const openN = tasks.filter((x) => !x.done && x.status !== 'cancelled' && !x.archived).length;
  const late = tasks.filter((x) => x.late && !x.done).length;
  const rm = b.reviews?.months || [];
  const first = rm.reduce((s, m) => s + m.first, 0);
  const after = rm.reduce((s, m) => s + m.after, 0);
  const back = rm.reduce((s, m) => s + m.back, 0);
  const hourMonths = b.hours?.months || [];
  const totalH = hourMonths.reduce((s, m) => s + m.total, 0);
  const last12 = useMemo(() => {
    const out = [];
    const now = new Date(Date.now() + 5.5 * 3600e3);
    for (let i = 11; i >= 0; i -= 1) {
      const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
      const n = hourMonths.find((x) => x.month === m)?.total || 0;
      out.push({ key: m, label: monthName(m).slice(0, 3), n: h1(n), title: `${monthName(m)}: ${h1(n)} h` });
    }
    return out;
  }, [hourMonths]);
  const dates = b.dates || [];

  return (
    <>
      <Band cols={6}>
        <Tile label="With us" value={tenure(d.person.joined)} onClick={() => goLane('milestones')}
          sub={d.person.joinedRecorded ? `joined ${fmt(d.person.joined)}` : `first record ${fmt(d.person.joined)}`}
          info={d.person.joinedRecorded ? 'From the day they accepted the invite to Command Console.' : 'When they joined is not recorded, so this counts from their first record here.'} />
        <Tile label="Projects" value={(b.projects || []).length} onClick={() => goLane('projects')}
          sub={(b.projects || []).length ? `${(b.projects || []).filter((p) => p.open).length} with open work` : 'none yet'}
          info="Drawn from their tasks: membership of a project is not kept as history." />
        <Tile label={free ? 'Tasks done' : 'Tasks set'} value={free ? `${done}/${tasks.length}` : tasks.length} onClick={() => goLane('tasks')}
          sub={`${openN} open${late ? ` · ${late} late` : ''}`} tone={late ? 'warn' : ''} />
        {free ? (
          <Tile label="First time" value={first + after ? `${Math.round((first / (first + after)) * 100)}%` : '—'} onClick={() => goLane('reviews')}
            sub={first + after ? `${first} of ${first + after} approvals at round 1` : 'nothing approved yet'}
            info="Of the work approved, how much was approved without being sent back first." />
        ) : (
          <Tile label="Decisions" value={first + after + back} onClick={() => goLane('reviews')}
            sub={first + after + back ? `${first + after} approved · ${back} sent back` : 'no reviews decided'} />
        )}
        <Tile label="Hours logged" value={h1(totalH).toLocaleString('en-GB')} unit=" h" onClick={() => goLane('hours')} sub="a column a month, the last 12">
          <Columns cols={last12} height={40} every={3} />
        </Tile>
        <Tile label="Due-date requests" value={dates.length} onClick={() => goLane('dates')}
          sub={free ? (['open', 'accepted', 'declined'].map((k) => [k, dates.filter((x) => x.state === k).length]).filter(([, n]) => n).map(([k, n]) => `${n} ${k === 'open' ? 'waiting' : k}`).join(' · ') || 'none asked') : 'answered by them'} />
      </Band>

      <Timeline d={d} span={span} onOpen={setOpen} laneRefs={laneRefs} />

      {d.notes?.length > 0 && (
        <ul className="cc-jy-notes n-cs">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      )}
      {open && <NodeDialog key={`${open.kind}-${open.at || open.month}-${open.title}`} node={open} d={d} nav={nav} manages={manages} onPick={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/* ── the branching timeline: every item reads without hovering ───────────────────────
   Lanes are rows with a header on the left (icon, name, count) hanging off the person's spine;
   months run along the top. A span is a bar with its title inside, or beside it with its dates
   when the bar is too short. A moment is a labelled flag on a short stem. Labels pack into rows
   so none overlap; where a lane would need too many rows, its items are grouped by month into
   labelled counts that open a list. Monthly totals are small bar charts with their values, an
   axis and a legend; app activity is a calendar strip, a square a day. */
const GUT = 196;          // the sticky lane headers
const PL = 34;            // the charts' value axis
const PR = 18;
const ROW = 24;           // a row of bars or flags
const CHIP = 20;
const FONT = '700 11px Nunito, system-ui, sans-serif';
const FONT_S = '600 11px Nunito, system-ui, sans-serif';
let ctx2d = null;
const textW = (txt, font = FONT) => {
  if (!ctx2d) ctx2d = document.createElement('canvas').getContext('2d');
  ctx2d.font = font;
  return Math.ceil(ctx2d.measureText(String(txt)).width);
};
const short = (d) => (Number.isFinite(ms(d)) ? new Date(ms(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const codeOf = (x) => String(x.sub || x.title || '').split(/\s+/)[0] || '';
const REVIEW_WORD = { submitted: 'Handed in', approved: 'Approved', sent_back: 'Sent back', withdrawn: 'Withdrew' };
const REVIEW_PLURAL = { submitted: ['hand-in', 'hand-ins'], approved: ['approval', 'approvals'], sent_back: ['sent back', 'sent back'], withdrawn: ['withdrawal', 'withdrawals'] };
const DATE_WORD = { accepted: 'accepted', declined: 'declined', withdrawn: 'withdrawn', open: 'waiting' };
const LANE_ICON = { milestones: I.medal, projects: I.programs, tasks: I.desk, reviews: I.audits, hours: I.clock, dates: I.sched, activity: I.eye };

/* rows for [a, z] intervals, first fit, so nothing overlaps */
function pack(list) {
  const ends = [];
  list.sort((p, q) => p.a - q.a).forEach((it) => {
    let r = ends.findIndex((e) => e + 6 <= it.a);
    if (r < 0) { r = ends.length; ends.push(-Infinity); }
    ends[r] = it.z; it.row = r;
  });
  return Math.max(0, ends.length);
}

function Timeline({ d, span, onOpen, laneRefs }) {
  const wrap = useRef(null);
  const [avail, setAvail] = useState(900);
  useEffect(() => {
    const el = wrap.current; if (!el) return undefined;
    setAvail(el.clientWidth);
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  /* open on the latest months (today at the right) when the timeline is wider than its card */
  useEffect(() => { const el = wrap.current; if (el) el.scrollLeft = el.scrollWidth; }, [span, avail]);
  const G = avail < 560 ? 138 : GUT;   // the phone layer: a narrower header column
  const b = d.branches;
  const free = d.person.kind === 'freelancer';
  const now = Date.now();
  const all = [...b.milestones, ...b.projects, ...b.tasks, ...(b.reviews?.items || []), ...b.dates].map((x) => ms(x.at)).filter(Number.isFinite);
  const firstAny = Math.min(ms(d.person.joined) || now, ...all, ...(b.hours?.months || []).map((m) => ms(`${m.month}-01`)));
  /* time runs from when they joined (their first record) to today: a window never opens on
     months before they were here, and it is at least six weeks wide */
  const spanStart = span === '3m' ? now - 92 * DAY : span === '12m' ? now - 365 * DAY : -Infinity;
  const t0 = Math.min(now - 42 * DAY, Math.max(spanStart, firstAny - 12 * DAY));
  const t1 = now + (span === '3m' ? 7 : 21) * DAY;
  const months = Math.max(1, (t1 - t0) / (30.4 * DAY));
  const minPW = span === '3m' ? 640 : Math.max(900, Math.round(months * 76));
  const PW = Math.max(minPW, avail - G - 2);
  const X = (t) => PL + ((t - t0) / (t1 - t0)) * (PW - PL - PR);
  const right = PW - PR;
  const inView = (a, z = a) => z >= t0 && a <= t1;
  const clampX = (t) => Math.max(PL, Math.min(right, X(t)));
  const monthKeys = [];
  for (let m = new Date(t0); m.getTime() < t1; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) monthKeys.push(new Date(m).toISOString().slice(0, 7));
  const monthX = (m) => clampX(ms(`${m}-01`));
  const monthW = (m) => { const [y, mo] = m.split('-').map(Number); const nx = new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 10); return clampX(ms(nx)) - monthX(m); };

  /* spans: a bar each, title inside or beside; too many rows → counts by month */
  const spanLane = (list, what, maxRows) => {
    const items = list.map((x) => {
      const t = ms(x.at); const te = x.end ? ms(x.end) + DAY : now;
      return { ...x, t, te };
    }).filter((x) => inView(x.t, x.te)).map((x) => {
      const x0 = clampX(x.t); const x1 = Math.max(clampX(x.te), x0 + 8);
      const label = x.title; const lw = textW(label);
      const inside = x1 - x0 >= lw + 16;
      const side = `${label} · ${short(x.at)} → ${x.end ? short(x.end) : 'now'}`;
      const sw = textW(side, FONT_S);
      const left = !inside && x1 + 6 + sw > right && x0 - 6 - sw >= PL;
      return { ...x, x0, x1, inside, side, sw, left, a: left ? x0 - 6 - sw : x0, z: inside ? x1 : left ? x1 : x1 + 6 + sw };
    });
    const rows = pack(items);
    if (rows <= maxRows) return { mode: 'items', items, rows: Math.max(1, rows) };
    return monthGroups(list, what, (g) => `${g.items.length} ${g.items.length === 1 ? what[0] : what[1]}`);
  };
  /* moments: a flag each; too many rows → a flag a month with counts by kind, then totals */
  const flagLabel = (x) => {
    if (x.br === 'milestones') return { text: x.title, extra: x.derived ? 'worked out' : '' };
    if (x.br === 'reviews') return { text: `${REVIEW_WORD[x.kind] || x.title} · ${codeOf(x)}`, extra: '' };
    if (free) return { text: `Asked to move · ${codeOf(x)}`, extra: DATE_WORD[x.state] || '' };
    return { text: `${x.kind === 'date_accepted' ? 'Moved' : 'Kept'} a date · ${codeOf(x)}`, extra: '' };
  };
  const flagLane = (list, br, maxRows, what) => {
    const items = list.map((x) => ({ ...x, br, t: ms(x.at) })).filter((x) => Number.isFinite(x.t) && inView(x.t)).map((x) => {
      const { text, extra } = flagLabel(x);
      const w = textW(text) + (extra ? textW(extra, FONT_S) + 8 : 0) + 18;
      const sx = X(x.t); const a = Math.max(0, Math.min(sx, right - w));
      return { ...x, text, extra, w, sx, a, z: a + w };
    });
    const rows = pack(items);
    if (rows <= maxRows) return { mode: 'items', items, rows: Math.max(1, rows) };
    const byKind = monthGroups(list, what, (g) => {
      const c = {}; g.items.forEach((x) => { c[x.kind] = (c[x.kind] || 0) + 1; });
      return Object.entries(c).map(([k, n]) => `${n} ${(REVIEW_PLURAL[k] || what)[n === 1 ? 0 : 1]}`).join(' · ');
    }, br);
    if (byKind.rows <= maxRows + 1) return byKind;
    return monthGroups(list, what, (g) => `${g.items.length} ${g.items.length === 1 ? what[0] : what[1]}`, br);
  };
  function monthGroups(list, what, labelOf, br) {
    const by = new Map();
    list.forEach((x) => { const t = ms(x.at); if (!Number.isFinite(t) || !inView(t)) return; const k = new Date(t + 5.5 * 3600e3).toISOString().slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push({ ...x, br: br || x.br }); });
    const groups = [...by.entries()].map(([month, items]) => {
      const g = { month, items };
      const text = `${monthName(month).slice(0, 3)} · ${labelOf(g)}`;
      const w = textW(text) + 18; const sx = Math.max(PL, monthX(month)); const a = Math.max(0, Math.min(sx, right - w));
      return { ...g, text, w, sx, a, z: a + w, group: true, what };
    });
    return { mode: 'groups', items: groups, rows: Math.max(1, pack(groups)) };
  }

  const lanes = [];
  const ms0 = flagLane(b.milestones, 'milestones', 5, ['milestone', 'milestones']);
  lanes.push({ ...BR[0], count: b.milestones.length, flags: ms0, h: 10 + ms0.rows * ROW, empty: 'Nothing recorded yet.' });
  const pj = spanLane(b.projects.map((x) => ({ ...x, br: 'projects' })), ['project', 'projects'], 6);
  lanes.push({ ...BR[1], count: b.projects.length, bars: pj, h: 10 + pj.rows * ROW, empty: 'No project work yet.' });
  const tk = spanLane(b.tasks.map((x) => ({ ...x, br: 'tasks' })), ['task started', 'tasks started'], 10);
  lanes.push({ ...BR[2], count: b.tasks.length, bars: tk, h: 10 + tk.rows * ROW, empty: free ? 'No tasks yet.' : 'No tasks set yet.' });
  const rv = flagLane(b.reviews?.items || [], 'reviews', 4, ['review event', 'review events']);
  const rm = (b.reviews?.months || []).filter((m) => monthKeys.includes(m.month));
  lanes.push({ ...BR[3], count: (b.reviews?.items || []).length, flags: rv, chart: { kind: 'reviews', months: rm }, h: 10 + rv.rows * ROW + 96, empty: '' });
  const hm = (b.hours?.months || []).filter((m) => monthKeys.includes(m.month));
  lanes.push({ ...BR[4], count: `${h1((b.hours?.months || []).reduce((s2, m) => s2 + m.total, 0))} h`, chart: { kind: 'hours', months: hm }, h: 100, empty: '' });
  const dt = flagLane(b.dates, 'dates', 3, ['request', 'requests']);
  lanes.push({ ...BR[5], count: b.dates.length, flags: dt, h: 10 + dt.rows * ROW, empty: 'No due-date requests.' });
  if (b.activity) {
    const n = b.activity.days.reduce((s2, x) => s2 + x.read + x.write, 0);
    lanes.push({ ...BR[6], count: n, heat: b.activity, h: 112 });
  }
  const AXIS = 34;
  let y = AXIS;
  lanes.forEach((l) => { l.y = y; y += l.h + 12; });
  const H = y;
  const SPX = 14;

  return (
    <section className="n-card cc-jy-card" aria-label="The timeline">
      <div className="cc-jy-scroll" ref={wrap}>
        <div className="cc-jy-plotwrap" style={{ width: G + PW, height: H }}>
          {/* the person, the spine and a lane header per branch — stays in view while the time scrolls */}
          <div className="cc-jy-gut" style={{ width: G, height: H }}>
            <svg className="cc-jy-gsvg" width={G} height={H} aria-hidden="true">
              <line className="cc-jy-spine" x1={SPX} x2={SPX} y1={20} y2={lanes[lanes.length - 1].y + 14} />
              {lanes.map((l) => <path key={l.key} className={`cc-jy-limb jt-${l.tone}`} d={`M${SPX},${Math.max(20, l.y - 16)} C${SPX},${l.y + 14} ${SPX + 8},${l.y + 14} 30,${l.y + 14}`} />)}
              <circle className="cc-jy-rootc" cx={SPX} cy={16} r={11} />
              <text className="cc-jy-roott" x={SPX} y={20} textAnchor="middle">{initialsOf(d.person.name)}</text>
            </svg>
            <div className="cc-jy-rootn" style={{ top: 6 }}><b>{d.person.name}</b></div>
            {lanes.map((l) => (
              <div key={l.key} className={`cc-jy-lh jt-${l.tone}`} style={{ top: l.y + 2 }} ref={(el) => { laneRefs.current[l.key] = el; }}>
                <span className="cc-jy-lh-ic">{LANE_ICON[l.key]}</span><span className="cc-jy-lh-n">{l.label}</span><span className="cc-jy-lh-c mono">{l.count}</span>
              </div>
            ))}
          </div>

          <div className="cc-jy-plot" style={{ width: PW, height: H }}>
            <svg className="cc-jy-psvg" width={PW} height={H} aria-hidden="true">
              {monthKeys.map((m, i) => <line key={m} className={`cc-jy-grid${m.endsWith('-01') ? ' yr' : ''}`} x1={monthX(m)} x2={monthX(m)} y1={AXIS - 6} y2={H} style={{ display: i === 0 && monthX(m) <= PL ? 'none' : undefined }} />)}
              {lanes.map((l) => <line key={l.key} className="cc-jy-sep" x1={0} x2={PW} y1={l.y - 6} y2={l.y - 6} />)}
              <line className="cc-jy-now" x1={X(now)} x2={X(now)} y1={AXIS - 6} y2={H} />
            </svg>
            {monthKeys.map((m, i) => {
              const x = monthX(m); const w = monthW(m);
              const jan = m.endsWith('-01');
              if (w < (i === 0 ? 64 : 26) && !jan) return null;
              const label = jan || i === 0 ? monthName(m) : monthName(m).slice(0, 3);
              /* never under "today", never past the right edge */
              const lw = textW(label); const nx = X(now);
              if (x + 4 + lw > PW - 2 || (x + 4 < nx && x + 4 + lw > nx - 44)) return null;
              return <span key={m} className={`cc-jy-mon${m.endsWith('-01') ? ' yr' : ''}`} style={{ left: x + 4, top: 8 }}>{label}</span>;
            })}
            <span className="cc-jy-nowl" style={{ left: X(now) - 4, top: 8 }}>today</span>

            {lanes.map((l) => (
              <div key={l.key} className={`cc-jy-lane jt-${l.tone}`} style={{ top: l.y, height: l.h }}>
                {l.bars && <Bars lane={l} onOpen={onOpen} />}
                {l.flags && <Flags lane={l} onOpen={onOpen} />}
                {l.chart && <MonthChart lane={l} chart={l.chart} top={l.flags ? 10 + l.flags.rows * ROW : 4} keys={b.hours?.keys || []} monthX={monthX} monthW={monthW} onOpen={onOpen} />}
                {l.heat && <Heat act={l.heat} X={X} onOpen={onOpen} />}
                {l.empty && !(l.bars?.items.length || l.flags?.items.length) && <span className="cc-jy-none n-cs" style={{ left: PL }}>{l.empty}</span>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Bars({ lane, onOpen }) {
  const { mode, items } = lane.bars;
  if (mode === 'groups') return <Flags lane={{ ...lane, flags: lane.bars }} onOpen={onOpen} />;
  return items.map((x, i) => (
    <button key={i} type="button" className={`cc-jy-barw${x.end ? '' : ' open'}${x.late ? ' late' : ''}${x.done ? ' done' : ''}`} style={{ left: x.a, top: 6 + x.row * ROW, width: x.z - x.a }}
      onClick={() => onOpen(x)} aria-label={`${x.title}, ${short(x.at)} to ${x.end ? short(x.end) : 'now'}`}>
      <span className="cc-jy-bar" style={{ left: x.x0 - x.a, width: x.x1 - x.x0 }}>{x.inside && <span className="cc-jy-bar-t">{x.title}</span>}</span>
      {!x.inside && <span className="cc-jy-bar-s" style={x.left ? { left: 0 } : { left: x.x1 - x.a + 6 }}>{x.side}</span>}
    </button>
  ));
}

function Flags({ lane, onOpen }) {
  const { items } = lane.flags;
  return items.map((x, i) => (
    <button key={i} type="button" className={`cc-jy-flag k-${x.group ? 'group' : x.kind}${x.derived ? ' derived' : ''}${x.state ? ` s-${x.state}` : ''}`}
      style={{ left: x.a, top: 6 + x.row * ROW, width: x.w, '--stem': `${6 + x.row * ROW}px`, '--sx': `${x.sx - x.a}px`, zIndex: 40 - x.row }}
      onClick={() => onOpen(x.group ? { kind: 'group', br: lane.key, title: `${monthName(x.month)} · ${x.items.length} ${x.items.length === 1 ? x.what[0] : x.what[1]}`, items: x.items, month: x.month } : x)}>
      <span className="cc-jy-flag-t">{x.text}</span>{x.extra && <em>{x.extra}</em>}
    </button>
  ));
}

/* a month a column: values on the bars, an axis, a legend */
function MonthChart({ lane, chart, top, keys, monthX, monthW, onOpen }) {
  const H = 58;
  const reviews = chart.kind === 'reviews';
  const parts = reviews ? [['first', 'First time', 'ok'], ['after', 'After a send-back', 'a'], ['back', 'Sent back', 'bad']]
    : [...keys.map((k, i) => [k.key, k.name, k.key === 'other' ? 'mute' : PART_TONES[i % PART_TONES.length]])];
  const total = (m) => (reviews ? m.first + m.after + m.back : m.total);
  const max = Math.max(1, ...chart.months.map(total));
  const unit = reviews ? '' : ' h';
  const val = (m, k) => (reviews ? m[k] : m.parts?.[k] || 0);
  return (
    <div className="cc-jy-chart" style={{ top, height: H + 26 }}>
      <span className="cc-jy-ax mono" style={{ top: 0 }}>{h1(max)}{unit}</span>
      <span className="cc-jy-ax mono" style={{ top: H - 8 }}>0</span>
      <i className="cc-jy-base" style={{ top: H }} />
      {chart.months.map((m) => {
        const mw = monthW(m.month); const w = Math.max(6, Math.min(56, mw - 8)); const x = monthX(m.month) + (mw - w) / 2;
        let yy = H;
        const tot = total(m);
        return (
          <button key={m.month} type="button" className="cc-jy-colw" style={{ left: x, width: w, top: 0, height: H }}
            aria-label={`${monthName(m.month)}: ${h1(tot)}${unit}`}
            onClick={() => onOpen({ kind: reviews ? 'reviewMonth' : 'hourMonth', br: lane.key, month: m.month, title: `${monthName(m.month)} · ${reviews ? plural(tot, 'decision') : `${h1(tot)} h`}`, parts: parts.map(([k, name, tone]) => [name, val(m, k), tone]).filter((p) => p[1] > 0) })}>
            {parts.map(([k, name, tone]) => {
              const v = val(m, k); const hh = (v / max) * (H - 14); yy -= hh;
              return v > 0 ? <span key={k} className={`cc-jy-seg t-${tone}`} style={{ top: yy, height: hh }}>{hh >= 13 && w >= 18 && parts.length > 1 ? <b>{h1(v)}</b> : null}</span> : null;
            })}
            <span className="cc-jy-tot mono" style={{ top: Math.max(-2, yy - 14) }}>{h1(tot)}{w >= 34 ? unit : ''}</span>
          </button>
        );
      })}
      {!chart.months.length && <span className="cc-jy-none n-cs" style={{ left: PL, top: H / 2 - 8 }}>{reviews ? 'Nothing decided in this window.' : 'No hours logged in this window.'}</span>}
      <div className="cc-jy-key n-cs" style={{ top: H + 6, left: PL }}>
        {parts.map(([k, name, tone]) => <span key={k}><i className={`cc-jy-sw t-${tone}`} />{name}</span>)}
        <span>{reviews ? 'decisions a month' : 'hours a month, by project'}</span>
      </div>
    </div>
  );
}

/* admins: a square a day for the last 92 days, Monday at the top */
function Heat({ act, X, onOpen }) {
  const by = new Map(act.days.map((x) => [x.day, x]));
  const max = Math.max(1, ...act.days.map((x) => x.read + x.write));
  const level = (n) => (n <= 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const cells = [];
  for (let t = ms(act.from); t <= ms(act.to); t += DAY) {
    const day = new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
    const wd = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
    const mon = t - wd * DAY;
    const x0 = X(mon); const x1 = X(mon + 7 * DAY);
    const r = by.get(day); const n = r ? r.read + r.write : 0;
    cells.push({ day, wd, x: x0 + 1, w: Math.max(4, x1 - x0 - 2), n, r });
  }
  return (
    <div className="cc-jy-heat">
      {['Mon', 'Wed', 'Fri'].map((w, i) => <span key={w} className="cc-jy-ax mono" style={{ top: 4 + i * 2 * 11 }}>{w}</span>)}
      {cells.map((c) => (
        <button key={c.day} type="button" className={`cc-jy-cell l${level(c.n)}`} style={{ left: c.x, top: 4 + c.wd * 11, width: c.w }} disabled={!c.n}
          aria-label={`${fmt(c.day)}: ${c.n} requests`} title={`${fmt(c.day)} · ${c.n ? `${c.r.write} changes, ${c.r.read} reads` : 'nothing'}`}
          onClick={() => onOpen({ kind: 'day', br: 'activity', day: c.day, at: c.day, title: `${plural(c.n, 'request')} on ${fmt(c.day)}`, sub: `${c.r.write} change${c.r.write === 1 ? '' : 's'} · ${c.r.read} read${c.r.read === 1 ? '' : 's'}` })} />
      ))}
      <div className="cc-jy-key n-cs" style={{ top: 4 + 7 * 11 + 8, left: PL }}>
        <span>A square a day, {fmt(act.from)} → {fmt(act.to)}:</span>
        <span>none <i className="cc-jy-cell-k l0" /><i className="cc-jy-cell-k l1" /><i className="cc-jy-cell-k l2" /><i className="cc-jy-cell-k l3" /><i className="cc-jy-cell-k l4" /> most ({max} requests)</span>
        <span>Admins only</span>
      </div>
    </div>
  );
}

/* a console request in words (the app-activity day) — the path stays beside it, small */
const SAID = [
  ['DELETE', /^\/tasks\/[^/]+$/, 'Deleted a task'], ['DELETE', /^\/time\//, 'Removed hours'],
  ['PATCH', /^\/tasks\/[^/]+\/comments\//, 'Edited a comment'], ['PATCH', /^\/tasks\/[^/]+$/, 'Changed a task'], ['PATCH', /^\/time\//, 'Changed hours'], ['PATCH', /^\/projects\//, 'Changed a project'],
  ['POST', /^\/tasks\/bulk/, 'Changed several tasks'], ['POST', /^\/tasks\/[^/]+\/time/, 'Logged hours'], ['POST', /^\/tasks\/[^/]+\/comments/, 'Commented'],
  ['POST', /^\/tasks\/[^/]+\/submit/, 'Handed in work'], ['POST', /^\/tasks\/[^/]+\/withdraw/, 'Withdrew a hand-in'], ['POST', /^\/tasks\/[^/]+\/date-request/, 'Asked to move a due date'],
  ['POST', /^\/tasks\/[^/]+\/files/, 'Added files'], ['POST', /^\/tasks\/[^/]+\/archive/, 'Archived a task'], ['POST', /^\/tasks\/[^/]+\/duplicate/, 'Copied a task'],
  ['POST', /^\/tasks$/, 'Created a task'], ['POST', /^\/submissions\/[^/]+\/decide/, 'Decided a review'], ['POST', /^\/reviews\/bulk/, 'Decided several reviews'],
  ['POST', /^\/date-requests\/[^/]+\/decide/, 'Answered a due-date request'], ['POST', /^\/date-requests\/[^/]+\/withdraw/, 'Withdrew a due-date request'],
  ['POST', /^\/files\/[^/]+\/remove/, 'Removed a file'], ['POST', /^\/inbox\//, 'Read a notice'], ['POST', /^\/undo\//, 'Undid a change'],
  ['POST', /^\/people\/[^/]+\/(revoke|restore|resend)/, 'Changed someone’s access'], ['POST', /^\/people$/, 'Invited a freelancer'], ['POST', /^\/projects$/, 'Added a project'],
  ['POST', /^\/push\//, 'Changed notifications'], ['POST', /^\/import/, 'Imported tasks'], ['PUT', /^\/settings/, 'Changed settings'],
];
const said = (e) => (e.method === 'GET' ? 'Opened a page' : (SAID.find(([m, rx]) => m === e.method && rx.test(e.path))?.[2] || `${e.method} request`));

/* ── a node, opened ───────────────────────────────────────────────────────────────── */
function NodeDialog({ node, d, nav, manages, onPick, onClose }) {
  const [events, setEvents] = useState(null);
  useEffect(() => {
    if (node.kind !== 'day') return undefined;
    let live = true;
    api(`/console/people/${encodeURIComponent(d.person.id)}/journey/day?day=${node.day}`)
      .then((r) => live && setEvents(r.events || [])).catch((e) => live && setEvents({ error: e.message }));
    return () => { live = false; };
  }, [node, d.person.id]);
  const br = BR.find((x) => x.key === node.br);
  const go = (to) => { onClose(); nav(to); };
  const when = node.month ? '' : node.te ? `${fmt(node.at)} → ${node.end ? fmt(node.end) : 'still going'}` : fmt(node.at);
  const projectTo = (pid) => (manages ? `/projects/${pid}` : `/tasks?project=${pid}`);
  return (
    <Modal eyebrow={`${br?.label || ''} · ${d.person.name}`} title={node.title} sub={when} onClose={onClose} cancelLabel="Close" size={node.kind === 'day' ? 'lg' : 'md'}>
      <div className="cc-jy-dlg">
        {node.sub && <p>{node.sub}</p>}
        {node.derived && <p className="n-cs">Worked out from the records, not recorded as a milestone when it happened.</p>}
        {node.reason && <p className="n-cs">Why: {node.reason}</p>}
        {node.kind === 'task' && (
          <p className="cc-jy-facts">
            <Badge tone={STATUS_OF[node.status]?.tone || 'b-m'}>{STATUS_OF[node.status]?.label || node.status}</Badge>
            {node.due && <span className="n-cs">due <span className="mono">{fmt(node.due)}</span></span>}
            {node.late && <Badge tone="b-r">Late</Badge>}
            {node.project && <span className="n-cs">{node.project}</span>}
          </p>
        )}
        {node.parts && (
          <ul className="cc-jy-parts">{node.parts.map(([name, v, tone]) => <li key={name}><i className={`cc-jy-sw t-${tone}`} />{name}<b className="mono">{node.kind === 'hourMonth' ? `${h1(v)} h` : v}</b></li>)}</ul>
        )}
        {node.kind === 'group' && (
          <ul className="cc-jy-glist">
            {node.items.slice().sort((p, q) => ms(p.at) - ms(q.at)).map((x, i) => (
              <li key={i}><button type="button" className="cc-pact-t" onClick={() => onPick(x)}>
                <span className="mono n-cs">{short(x.at)}</span> <b>{x.br === 'reviews' ? REVIEW_WORD[x.kind] || x.title : x.title}</b>{x.br === 'reviews' || x.br === 'milestones' || x.br === 'dates' ? <span className="n-cs"> · {x.sub}</span> : null}
              </button></li>
            ))}
          </ul>
        )}
        {node.kind === 'day' && (events == null ? <p className="n-cs">Reading the day…</p> : events.error ? <p className="n-cs">{events.error}</p> : (
          <ul className="cc-jy-evs">
            {events.map((e, i) => (
              <li key={i}><span className="mono">{new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                <span><b>{said(e)}</b> <small className="mono n-cs">{e.path}</small></span>
                {e.outcome && e.outcome !== 'ok' && <Badge tone="b-r">{e.outcome}</Badge>}</li>
            ))}
            {!events.length && <li className="n-cs">Nothing recorded that day.</li>}
          </ul>
        ))}
        <div className="cc-jy-go">
          {node.taskId && <button type="button" className="n-btn sm" onClick={() => go(`/tasks/${node.taskId}`)}>{I.desk}Open the task</button>}
          {node.projectId && <button type="button" className={`n-btn sm${node.taskId ? ' ghost' : ''}`} onClick={() => go(projectTo(node.projectId))}>{I.programs}Open the project</button>}
          {node.kind === 'hourMonth' && <button type="button" className="n-btn sm ghost" onClick={() => go(`/hours?view=entries&person=${encodeURIComponent(d.person.id)}`)}>{I.clock}Their hours</button>}
          {node.kind === 'reviewMonth' && <button type="button" className="n-btn sm ghost" onClick={() => go(d.person.kind === 'freelancer' && manages ? `/tasks?view=table&assignee=${encodeURIComponent(d.person.id)}` : '/tasks')}>{I.desk}{d.person.kind === 'freelancer' && manages ? 'All their tasks' : 'Tasks'}</button>}
        </div>
      </div>
    </Modal>
  );
}
