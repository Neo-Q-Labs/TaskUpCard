/* People — Phase 1 (8 Dec 2026). The freelancers who can be given Command Console: every
   external trainer, with where their access stands. Cards first; the table is a toggle with
   header filters, sorting, a saved default and bulk resend / remove. Onboarding is one dialog
   that says exactly what it will create before it does. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, Empty, Field, HeaderActions, HeaderSlotProvider, I, Input, Modal, ModuleSwitch, PageHeader, SegField, Select, useToast, DateField } from '../kit/ui.jsx';
import { Band, Bars, Segments, Tile } from '../kit/viz.jsx';
import { DayLanes } from '../viz2.jsx';
import { PersonName } from '../person.jsx';
import { shortDay } from '../taskModel.js';
import { HomeSkel, PeopleSkel } from './skeletons.jsx';
import { ACCESS, RI, dayText, initialsOf, useUndo } from '../parts.jsx';

const contractText = (c) => {
  if (!c || (!c.pay && !c.from && !c.to)) return '';
  const pay = c.pay ? `${c.pay[0].toUpperCase()}${c.pay.slice(1)}` : '';
  const span = c.from || c.to ? `${dayText(c.from) || '…'} → ${dayText(c.to) || '…'}` : '';
  return [pay, span].filter(Boolean).join(' · ');
};
const VIEW_KEY = 'cc_people_view';

const VIEWS = [
  { value: 'workload', label: 'Workload', sub: 'Who carries what, and what falls due on whom in the next two weeks', icon: I.sched },
  { value: 'directory', label: 'Directory', sub: 'Every freelancer on file and where their access stands', icon: RI.people },
];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function People() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('view') === 'directory' ? 'directory' : 'workload';
  const setTab = (v) => { const n = new URLSearchParams(sp); if (v === 'workload') n.delete('view'); else n.set('view', v); setSp(n, { replace: true }); };
  const heading = <ModuleSwitch label="Show" options={VIEWS} value={tab} onChange={setTab} />;
  return tab === 'workload' ? <Workload heading={heading} /> : <Directory heading={heading} />;
}

/* Workload — QLabs v4 §19 "who is where for the next weeks": a band of answers, then a row per
   person and a column per day for the next fourteen, each due task a chip; names open the person. */
function Workload({ heading }) {
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [live, setLive] = useState(null);
  const [folks, setFolks] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    const load = () => Promise.all([api('/console/dashboard'), api(`/console/tasks?limit=500&status=${encodeURIComponent('open,in_progress,revision,submitted')}`), api('/console/people')])
      .then(([a, b, c]) => { if (on) { setD(a); setLive(b.tasks); setFolks(c.people); setErr(''); } }).catch((e) => on && setErr(e.message));
    load();
    window.addEventListener('cc:changed', load);
    return () => { on = false; window.removeEventListener('cc:changed', load); };
  }, []);
  const today = d?.today;
  const days = useMemo(() => (today ? Array.from({ length: 14 }, (_, i) => new Date(Date.parse(`${today}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10)) : []), [today]);
  const lanes = useMemo(() => {
    if (!d || !live || !folks) return [];
    const m = new Map();
    const row = (id, name) => { if (!m.has(id)) m.set(id, { id, name, tasks: [], load: null }); return m.get(id); };
    (d.people || []).forEach((p) => { row(p.id, p.name).load = p; });
    folks.filter((p) => p.access === 'active').forEach((p) => row(p.extId, p.name));
    live.filter((t) => t.dueDate && t.dueDate <= days[days.length - 1]).forEach((t) => (t.assignees || []).forEach((a) => row(a.id, a.name).tasks.push(t)));
    return [...m.values()].sort((a, b) => (b.load?.live || 0) - (a.load?.live || 0) || a.name.localeCompare(b.name));
  }, [d, live, folks, days]);
  const active = (folks || []).filter((p) => p.access === 'active').length;
  const invited = (folks || []).filter((p) => p.access === 'invited').length;
  const busy = (d?.people || []).filter((p) => p.live > 0);
  const idle = lanes.filter((l) => !l.load?.live).length;
  const lateBy = (d?.people || []).filter((p) => p.late).sort((a, b) => b.late - a.late);
  const hoursBy = (d?.people || []).filter((p) => p.hoursWeek).sort((a, b) => b.hoursWeek - a.hoursWeek);
  return (
    <HeaderSlotProvider>
      <div className="n-page">
        <PageHeader title={heading} why="Who carries what on your projects, and what falls due on whom over the next two weeks. Late tasks before today sit on today's column. A name opens the person: their work here, hours, first-time approvals and how to reach them." />
        {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the workload" hint={err} /></div>
          : !d || !live || !folks ? <HomeSkel tiles={4} lanes />
            : (
              <div className="cc-stack">
                <Band cols={4}>
                  <Tile label="Freelancers" info="Freelancers who can open Command Console, and those with an invite still open." value={active} sub={`with access${invited ? ` · ${invited} invited` : ''}`} onClick={() => setTabDirectory(nav)}>
                    <Segments legend={2} parts={[{ key: 'busy', label: 'On open work', n: busy.length, tone: 'd' }, { key: 'idle', label: 'Nothing open', n: idle, tone: 'mute' }]} />
                  </Tile>
                  <Tile label="Open work" info="Open tasks on your projects, by person." value={busy.reduce((s, p) => s + p.live, 0)} sub={`on ${busy.length} ${busy.length === 1 ? 'person' : 'people'}`}>
                    <Bars rows={busy.map((p) => ({ key: p.id, label: p.name, n: p.live }))} max={3} />
                  </Tile>
                  <Tile label="Late" info="Open tasks past their due date, by person." value={lateBy.reduce((s, p) => s + p.late, 0)} sub={lateBy.length ? `with ${lateBy.length} ${lateBy.length === 1 ? 'person' : 'people'}` : 'nothing late'}>
                    <Bars rows={lateBy.map((p) => ({ key: p.id, label: p.name, n: p.late, tone: 'bad' }))} max={3} />
                    {!lateBy.length && <p className="cc-tile-quiet">Everyone is within their dates.</p>}
                  </Tile>
                  <Tile label="Hours this week" info="Hours logged on your projects this week, by person." value={Math.round(hoursBy.reduce((s, p) => s + p.hoursWeek, 0) * 100) / 100} unit=" h" sub={`by ${hoursBy.length} ${hoursBy.length === 1 ? 'person' : 'people'}`} onClick={() => nav('/hours')}>
                    <Bars rows={hoursBy.map((p) => ({ key: p.id, label: p.name, n: p.hoursWeek }))} max={3} unit=" h" />
                  </Tile>
                </Band>
                <section className="n-card" aria-label="The next two weeks">
                  <div className="n-chd"><div><div className="n-ct">The next two weeks, by person</div><div className="n-cs mono">due {shortDay(days[0])} – {shortDay(days[13])} · late work sits on today</div></div>
                    <button type="button" className="n-btn ghost sm" onClick={() => nav('/tasks?view=calendar')}>Calendar {I.chevR}</button></div>
                  {!lanes.length ? <Empty icon={RI.people} title="Nobody yet" hint="Freelancers with access, and anyone on open work, show here." /> : (
                    <DayLanes days={days} today={today} onOpen={(t) => nav(`/tasks/${t.id}`)}
                      people={lanes.map((l) => ({ ...l, tasks: l.tasks.map((t) => (t.dueDate < today ? { ...t, dueDate: today } : t)) }))}
                      dayLabel={(x) => (x === today ? 'Today' : `${DOW[new Date(`${x}T00:00:00Z`).getUTCDay()]} ${x.slice(8)}`)}
                      who={(l) => <span className="cc-lane-name"><PersonName id={l.id} name={l.name} /><small className="mono">{l.load ? `${l.load.live} open${l.load.late ? ` · ${l.load.late} late` : ''} · ${l.load.hoursWeek} h` : 'nothing open'}</small></span>} />
                  )}
                </section>
              </div>
            )}
      </div>
    </HeaderSlotProvider>
  );
}
const setTabDirectory = (nav) => nav('/people?view=directory');

function Directory({ heading }) {
  const toast = useToast();
  const offerUndo = useUndo();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState(() => { try { return localStorage.getItem(VIEW_KEY) || 'cards'; } catch { return 'cards'; } });
  const [onboard, setOnboard] = useState(null);   // null | { extId? }
  const [busy, setBusy] = useState('');           // the extId being worked on
  const [q, setQ] = useState('');

  const load = useCallback(() => api('/console/people').then((d) => { setRows(d.people); setErr(''); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  /* an undo from the bar changes what is here */
  useEffect(() => { window.addEventListener('cc:changed', load); return () => window.removeEventListener('cc:changed', load); }, [load]);
  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view); } catch { /* private window */ } }, [view]);

  const act = async (p, what) => {
    if (busy) return;
    setBusy(p.extId);
    try {
      const d = await api(`/console/people/${encodeURIComponent(p.extId)}/${what}`, { method: 'POST' });
      const said = { resend: `Invite sent again to ${p.email}`, revoke: `${p.name} can no longer open Command Console`, restore: `${p.name}'s access is back` }[what];
      toast(said, { tone: 'success' });
      if (d.__undo) offerUndo(d, said);
      await load();
    } catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const bulk = (what) => async (sel) => {
    const list = sel.filter((p) => (what === 'resend' ? p.access === 'invited' : ['invited', 'active'].includes(p.access)));
    if (!list.length) { toast(what === 'resend' ? 'None of these has an open invite.' : 'None of these has access to remove.', { tone: 'info' }); return; }
    let ok = 0; const no = [];
    for (const p of list) {
      try { await api(`/console/people/${encodeURIComponent(p.extId)}/${what}`, { method: 'POST' }); ok += 1; } catch (e) { no.push(`${p.name} (${e.message})`); }
    }
    toast([ok ? `${ok} ${what === 'resend' ? 'invite(s) sent again' : 'removed'}` : '', no.length ? `not done: ${no.join('; ')}` : ''].filter(Boolean).join(' · '), { tone: no.length ? 'error' : 'success' });
    load();
  };

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = rows || [];
    return t ? list.filter((p) => [p.name, p.extId, p.email, p.track, ...(p.skills || [])].some((x) => String(x || '').toLowerCase().includes(t))) : list;
  }, [rows, q]);
  const counts = useMemo(() => (rows || []).reduce((m, p) => ({ ...m, [p.access]: (m[p.access] || 0) + 1 }), {}), [rows]);

  const actions = (p) => {
    const b = busy === p.extId;
    if (p.status !== 'active' && p.access === 'none') return <span className="n-cs">Inactive</span>;
    if (p.access === 'none') return <button type="button" className="n-btn sm ghost" disabled={!!busy} onClick={() => setOnboard({ extId: p.extId })}>Give access</button>;
    if (p.access === 'invited') {
      return (<>
        <button type="button" className="n-btn sm ghost" disabled={!!busy} onClick={() => act(p, 'resend')}>{b ? 'Sending…' : 'Send again'}</button>
        <button type="button" className="n-btn sm ghost" disabled={!!busy} onClick={() => act(p, 'revoke')}>Remove</button>
      </>);
    }
    if (p.access === 'active') return <button type="button" className="n-btn sm ghost" disabled={!!busy} onClick={() => act(p, 'revoke')}>{b ? 'Removing…' : 'Remove access'}</button>;
    return <button type="button" className="n-btn sm" disabled={!!busy} onClick={() => act(p, 'restore')}>{b ? 'Restoring…' : 'Restore access'}</button>;
  };

  const columns = [
    { key: 'name', label: 'Freelancer', render: (p) => (
      <span className="cc-person"><span className="cc-av">{initialsOf(p.name)}</span><span><PersonName id={p.extId} name={p.name} /><small className="mono">{p.extId}{p.email ? ` · ${p.email}` : ''}</small></span></span>
    ) },
    { key: 'track', label: 'Track', render: (p) => p.track || <span className="n-cs">—</span> },
    { key: 'access', label: 'Access', value: (p) => ['active', 'invited', 'revoked', 'none'].indexOf(p.access), render: (p) => <Badge tone={ACCESS[p.access].tone}>{ACCESS[p.access].label}</Badge> },
    { key: 'contract', label: 'Contract', value: (p) => p.contract?.to || '', render: (p) => <span className="mono cc-nowrap">{contractText(p.contract) || '—'}</span> },
    { key: 'since', label: 'Invited / joined', value: (p) => p.acceptedAt || p.invitedAt || '', render: (p) => (
      <span className="mono cc-nowrap">{p.acceptedAt ? `joined ${dayText(p.acceptedAt)}` : p.invitedAt ? `invited ${dayText(p.invitedAt)}${p.invites > 1 ? ` · ×${p.invites}` : ''}` : '—'}</span>
    ) },
    { key: 'acts', label: '', sort: false, pick: false, className: 'n-act-c', render: (p) => <span className="n-rowacts cc-acts" onClick={(e) => e.stopPropagation()} role="presentation">{actions(p)}</span> },
  ];
  const filters = [
    { key: 'accessWord', label: 'Access', column: 'access', options: Object.values(ACCESS).map((a) => a.label).filter((l) => (rows || []).some((p) => ACCESS[p.access].label === l)) },
    { key: 'track', label: 'Track', column: 'track', options: [...new Set((rows || []).map((p) => p.track).filter(Boolean))].sort() },
  ];
  const tableRows = useMemo(() => (rows || []).map((p) => ({ ...p, accessWord: ACCESS[p.access].label })), [rows]);

  return (
    <HeaderSlotProvider>
    <div className="n-page">
      <PageHeader title={heading} why="The freelancers who can be given Command Console — every external trainer on file, and where their access stands. Onboarding sends an invite; the account opens their own work and nothing else." />
      <HeaderActions>
        <div className="cc-hfilters">
          {view === 'cards' && <div className="n-search cc-hsearch">{I.search}<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by name, id, track or skill" aria-label="Find a freelancer" /></div>}
          <div className="n-seg" role="group" aria-label="Show people as">
            <button type="button" className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>{I.grid}Cards</button>
            <button type="button" className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>{I.programs}Table</button>
          </div>
          <button type="button" className="n-btn" onClick={() => setOnboard({})}>{I.plus}Onboard a freelancer</button>
        </div>
      </HeaderActions>
      {rows && <p className="cc-note mono">{counts.active || 0} active · {counts.invited || 0} invited · {counts.revoked || 0} removed · {rows.length} freelancers on file</p>}
      {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the freelancers" hint={err} /></div>
        : rows === null ? <PeopleSkel view={view} />
          : !rows.length ? <div className="n-card"><Empty icon={I.alloc} title="No freelancers yet" hint="Onboard someone new to add their profile and send them an invite." /></div>
            : view === 'table' ? (
              <DataTable viewKey="cc:people" rows={tableRows} rowId={(p) => p.extId} columns={columns} filters={filters}
                searchKeys={['name', 'extId', 'email', 'track']} initialSort={{ key: 'access', dir: 'asc' }} pageSize={rows.length > 25 ? 25 : 0}
                selectable bulkActions={[
                  { key: 'resend', label: 'Send invites again', onRun: bulk('resend') },
                  { key: 'revoke', label: 'Remove access', tone: 'ghost', onRun: bulk('revoke') },
                ]} pickColumns minWidth={760} />
            ) : (
              <>
                {!shown.length ? <div className="n-card"><Empty icon={I.search} title="Nobody matches" hint="Try another name, id or skill." /></div> : (
                  <div className="cc-cards" role="list">
                    {shown.map((p) => (
                      <article key={p.extId} className={`n-card cc-pcard${p.access === 'revoked' ? ' off' : ''}`} role="listitem">
                        <header>
                          <span className="cc-av lg">{initialsOf(p.name)}</span>
                          <span className="cc-pcard-t"><PersonName id={p.extId} name={p.name} /><small className="mono">{p.extId}</small></span>
                          <Badge tone={ACCESS[p.access].tone}>{ACCESS[p.access].label}</Badge>
                        </header>
                        <div className="cc-pcard-m">
                          {p.track ? <span>{p.track}</span> : null}
                          {contractText(p.contract) ? <span className="mono">{contractText(p.contract)}</span> : null}
                          {p.access === 'invited' && p.inviteExpires ? <span>invite open to {dayText(p.inviteExpires)}</span> : null}
                          {p.access === 'active' && p.acceptedAt ? <span>joined {dayText(p.acceptedAt)}</span> : null}
                        </div>
                        {(p.skills || []).length ? <div className="cc-chips">{p.skills.slice(0, 5).map((s) => <span key={s} className="cc-chip">{s}</span>)}{p.skills.length > 5 ? <span className="cc-chip more">+{p.skills.length - 5}</span> : null}</div> : null}
                        <footer className="cc-acts">{actions(p)}</footer>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
      {onboard && <Onboard seed={onboard} people={rows || []} onClose={() => setOnboard(null)}
        onDone={(d, said) => { setOnboard(null); toast(said, { tone: 'success' }); if (d.__undo) offerUndo(d, said); load(); }} />}
    </div>
    </HeaderSlotProvider>
  );
}

/* Onboarding: an external trainer already on the list, or someone new. The dialog says what
   will happen before it does: the profile (when new), then the invite to their email. */
function Onboard({ seed, people, onClose, onDone }) {
  const [mode, setMode] = useState(seed.extId ? 'existing' : 'existing');
  const [extId, setExtId] = useState(seed.extId || '');
  const [f, setF] = useState({ name: '', email: '', phone: '', track: '', skills: '', pay: '', from: '', to: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v && v.target ? v.target.value : v })); setErr(''); };
  const options = people.filter((p) => p.access === 'none' && p.status === 'active')
    .map((p) => ({ value: p.extId, label: p.name, sub: [p.extId, p.track, p.email].filter(Boolean).join(' · ') }));
  const pick = people.find((p) => p.extId === extId);
  const fresh = mode === 'new';
  const ready = fresh ? (f.name.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) : !!pick;
  const save = async () => {
    if (busy || !ready) return;
    setBusy(true); setErr('');
    try {
      const body = fresh
        ? { name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), track: f.track.trim(), skills: f.skills, contract: { pay: f.pay, from: f.from, to: f.to } }
        : { extId };
      const d = await api('/console/people', { method: 'POST', body });
      onDone(d, `${d.person.name} is invited — the invite went to ${d.person.inviteSentTo || d.person.email}`);
    } catch (e) { setErr(e.data?.errors?.join(' ') || e.message); setBusy(false); }
  };
  return (
    <Modal eyebrow="People" title="Onboard a freelancer" size="md" onClose={onClose} onConfirm={save} saving={busy}
      confirmLabel={busy ? 'Sending the invite…' : 'Send the invite'} confirmDisabled={!ready}>
      <SegField value={mode} onChange={(v) => { setMode(v); setErr(''); }}
        options={[{ value: 'existing', label: 'Already a freelancer here' }, { value: 'new', label: 'Someone new' }]} />
      {!fresh ? (
        <div className="cc-onb">
          {options.length ? (
            <Field label="Freelancer">
              <Select value={extId} onChange={(v) => { setExtId(v); setErr(''); }} options={options} placeholder="Pick a freelancer…" searchable />
            </Field>
          ) : <p className="n-cs">Everyone on the list already has access. Choose “Someone new”.</p>}
        </div>
      ) : (
        <div className="n-fgrid c2 cc-onb">
          <Field label="Full name"><Input value={f.name} onChange={set('name')} placeholder="As on their ID" autoFocus /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} placeholder="Their own address — the invite goes here" /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="Optional" /></Field>
          <Field label="Track"><Input value={f.track} onChange={set('track')} placeholder="e.g. Java, DSA" /></Field>
          <Field label="Skills" span="all"><Input value={f.skills} onChange={set('skills')} placeholder="Comma separated" /></Field>
          <Field label="Paid"><SegField compact value={f.pay} onChange={set('pay')} options={[{ value: '', label: 'Not set' }, { value: 'daily', label: 'Daily' }, { value: 'monthly', label: 'Monthly' }]} /></Field>
          <Field label="Contract from"><DateField value={f.from} onChange={set('from')} placeholder="Optional" /></Field>
          <Field label="Contract to"><DateField value={f.to} onChange={set('to')} min={f.from || undefined} placeholder="Optional" /></Field>
        </div>
      )}
      {ready && (
        <div className="cc-plan" aria-label="What will happen">
          <b>This will</b>
          <ol>
            {fresh ? <li>add <b>{f.name.trim()}</b> to the freelancer list with a new id</li> : null}
            <li>email an invite to <b className="mono">{fresh ? f.email.trim() : pick?.email}</b> — they choose a password and sign in</li>
            <li>give them access to their own work only; their account opens nothing else</li>
          </ol>
        </div>
      )}
      {err && <p className="cc-err" role="alert">{err}</p>}
    </Modal>
  );
}
