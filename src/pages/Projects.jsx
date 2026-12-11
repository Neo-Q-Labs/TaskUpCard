/* Projects — Phase 1 (8 Dec 2026). A project is a pointer to the work it belongs to: a
   programme, an engagement or an internal code. What shows here is only what a project needs —
   name, client, dates, status and the project managers — read live from where it lives. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, DataTable, Empty, HeaderActions, HeaderSlotProvider, I, Modal, ModuleSwitch, PageHeader, SkelCards, Toggle, useToast } from '../kit/ui.jsx';
import { Band, Bars, Segments, Tile } from '../kit/viz.jsx';
import { ProjectsSkel } from './skeletons.jsx';
import { dayText, useUndo } from '../parts.jsx';

const KIND = { programme: { label: 'Programme', tone: 'b-c' }, engagement: { label: 'Engagement', tone: 'b-o' }, code: { label: 'Internal code', tone: 'b-m' } };
const span = (p) => (p.startDate || p.endDate ? `${dayText(p.startDate) || '…'} → ${dayText(p.endDate) || '…'}` : '');

const VIEWS = [
  { value: 'cards', label: 'Projects', sub: 'Each project as a card: its work by stage, what is late, hours — a card opens the project', icon: I.grid },
  { value: 'table', label: 'Table', sub: 'Every project in rows — sort and filter', icon: I.programs },
];
const STAGE = [
  { key: 'open', label: 'Open', tone: 'mute' },
  { key: 'in_progress', label: 'In progress', tone: 'd' },
  { key: 'submitted', label: 'In review', tone: 'warn' },
  { key: 'revision', label: 'Sent back', tone: 'bad' },
];
const ago = (d) => { if (!d) return 'nothing yet'; const h = (Date.now() - new Date(d).getTime()) / 3600000; return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`; };

export default function Projects() {
  const nav = useNavigate();
  const toast = useToast();
  const offerUndo = useUndo();
  const [sp, setSp] = useSearchParams();
  const view = sp.get('view') === 'table' ? 'table' : 'cards';
  const [rows, setRows] = useState(null);
  const [work, setWork] = useState(null);      // the dashboard's per-project counts (all time)
  const [rep, setRep] = useState(null);        // on time by project
  const [err, setErr] = useState('');
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState('');
  const [show, setShow] = useState('on');

  const load = useCallback(() => Promise.all([api('/console/projects'), api('/console/dashboard?period=all')])
    .then(([d, w]) => { setRows(d.projects); setWork(w); setErr(''); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); api('/console/reports').then(setRep).catch(() => setRep({})); }, [load]);
  /* an undo from the bar changes what is here */
  useEffect(() => { window.addEventListener('cc:changed', load); return () => window.removeEventListener('cc:changed', load); }, [load]);

  const flip = async (p) => {
    if (busy) return;
    setBusy(p.id);
    try {
      const d = await api(`/console/projects/${p.id}`, { method: 'PATCH', body: { active: !p.active } });
      const said = `${p.name} ${p.active ? 'no longer takes new work' : 'takes work again'}`;
      toast(said, { tone: 'success' }); if (d.__undo) offerUndo(d, said);
      await load();
    } catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const W = useMemo(() => new Map((work?.projects || []).map((x) => [x.id, x])), [work]);
  const OT = useMemo(() => new Map((rep?.onTime?.byProject || []).map((x) => [x.id, x])), [rep]);
  const all = useMemo(() => (rows || []).map((p) => {
    const w = W.get(p.id) || { open: 0, in_progress: 0, submitted: 0, revision: 0, late: 0, done: 0, hours: 0, lastMoved: null };
    const o = OT.get(p.id);
    return { ...p, w, live: w.open + w.in_progress + w.submitted + w.revision, onTime: o ? o.rate : null };
  }), [rows, W, OT]);
  const shown = useMemo(() => all.filter((p) => (show === 'all' ? true : show === 'on' ? p.active : !p.active)), [all, show]);
  const off = all.filter((p) => !p.active).length;
  const setView = (v) => { const n = new URLSearchParams(sp); if (v === 'cards') n.delete('view'); else n.set('view', v); setSp(n, { replace: true }); };
  const open = (p) => nav(`/projects/${p.id}`);
  const topLive = Math.max(1, ...shown.map((p) => p.live));

  const columns = [
    { key: 'name', label: 'Project', render: (r) => <span className="cc-tt"><b>{r.name}</b><small className="n-cs">{KIND[r.kind]?.label}</small></span> },
    { key: 'client', label: 'Client' },
    { key: 'live', label: 'Open', render: (r) => <span className="mono">{r.live}</span> },
    { key: 'review', label: 'In review', value: (r) => r.w.submitted, render: (r) => <span className="mono">{r.w.submitted}</span> },
    { key: 'late', label: 'Late', value: (r) => r.w.late, render: (r) => (r.w.late ? <Badge tone="b-r">{r.w.late} late</Badge> : <span className="n-cs">—</span>) },
    { key: 'done', label: 'Done', value: (r) => r.w.done, render: (r) => <span className="mono">{r.w.done}</span> },
    { key: 'onTime', label: 'On time', value: (r) => (r.onTime == null ? -1 : r.onTime), render: (r) => (r.onTime == null ? <span className="n-cs">—</span> : <span className="mono">{r.onTime}%</span>) },
    { key: 'hours', label: 'Hours', value: (r) => r.w.hours, render: (r) => <span className="mono">{r.w.hours}</span> },
    { key: 'moved', label: 'Last moved', value: (r) => r.w.lastMoved || '', render: (r) => <span className="mono n-cs">{ago(r.w.lastMoved)}</span> },
    { key: 'active', label: 'Takes work', value: (r) => (r.active ? 1 : 0), render: (r) => <Badge tone={r.active ? 'b-g' : 'b-m'}>{r.active ? 'Yes' : 'No'}</Badge> },
  ];

  return (
    <HeaderSlotProvider>
    <div className="n-page">
      <PageHeader title={<ModuleSwitch label="Show" options={VIEWS} value={view} onChange={setView} />}
        why="A project is where work is handed out: one of your programmes, an engagement or an internal code. Its card shows the work by stage, what is late and the hours; it opens the project's own page. Only its name, client, dates, status and PMs are read from where it lives — never learners, rosters or allocations." />
      <HeaderActions>
        <div className="cc-hfilters">
          {rows && off > 0 && (
            <div className="n-seg" role="group" aria-label="Show">
              {[['on', 'Taking work'], ['off', 'Not taking work'], ['all', 'All']].map(([v, l]) => <button key={v} type="button" className={show === v ? 'on' : ''} onClick={() => setShow(v)}>{l}</button>)}
            </div>
          )}
          <button type="button" className="n-btn" onClick={() => setLinking(true)}>{I.plus}Link a project</button>
        </div>
      </HeaderActions>
      {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the projects" hint={err} /></div>
        : rows === null ? <ProjectsSkel />
          : !rows.length ? <div className="n-card"><Empty icon={I.programs} title="No projects yet" hint="Link one of your programmes, an engagement or an internal code, and work can be handed out against it." /></div>
            : (
              <div className="cc-stack">
                <Band cols={4}>
                  <Tile label="Projects" info="Projects that take new work, and those switched off." value={all.length - off} sub={`taking work${off ? ` · ${off} not` : ''}`}>
                    <Segments legend={3} parts={Object.keys(KIND).map((k) => ({ key: k, label: `${KIND[k].label}s`, n: all.filter((p) => p.kind === k).length, tone: k === 'programme' ? 'd' : k === 'engagement' ? 'e' : 'mute' }))} />
                  </Tile>
                  <Tile label="Late" info="Open tasks past their due date, by project." value={all.reduce((s, p) => s + p.w.late, 0)} sub={all.some((p) => p.w.late) ? `on ${all.filter((p) => p.w.late).length} project${all.filter((p) => p.w.late).length === 1 ? '' : 's'}` : 'nothing late'}>
                    <Bars rows={all.filter((p) => p.w.late).sort((a, b) => b.w.late - a.w.late).map((p) => ({ key: p.id, label: p.name, n: p.w.late, tone: 'bad' }))} max={3} />
                  </Tile>
                  <Tile label="On time" info="Completed tasks with a due date, done on or before it — by project, over the report window." value={rep?.onTime?.withDue ? `${rep.onTime.rate}` : '—'} unit={rep?.onTime?.withDue ? '%' : ''}
                    sub={rep?.onTime ? `${rep.onTime.onTime} of ${rep.onTime.withDue} overall` : 'reading…'}>
                    <Bars rows={(rep?.onTime?.byProject || []).map((p) => ({ key: p.id, label: p.name, n: p.rate ?? 0, tone: (p.rate ?? 100) < 70 ? 'warn' : '' }))} max={3} unit="%" />
                  </Tile>
                  <Tile label="Hours" info="Hours logged on each project's tasks, all time." value={Math.round(all.reduce((s, p) => s + p.w.hours, 0) * 100) / 100} unit=" h" sub="logged on project tasks">
                    <Bars rows={all.filter((p) => p.w.hours).sort((a, b) => b.w.hours - a.w.hours).map((p) => ({ key: p.id, label: p.name, n: p.w.hours }))} max={3} unit=" h" />
                  </Tile>
                </Band>
                {!shown.length ? <div className="n-card"><Empty icon={I.programs} title="Nothing here" hint="Every project is in the other list." /></div>
                  : view === 'table' ? (
                    <DataTable viewKey="cc:projects" rows={shown} rowId={(r) => r.id} columns={columns} searchKeys={['name', 'client', 'code', 'deliveryId']}
                      filters={[{ key: 'client', label: 'Client', column: 'client', options: [...new Set(shown.map((r) => r.client).filter(Boolean))].sort() }]}
                      initialSort={{ key: 'live', dir: 'desc' }} onRowClick={open} minWidth={960} />
                  ) : (
                    <div className="cc-cards" role="list">
                      {shown.map((p) => (
                        <article key={p.id} className={`n-card cc-prj cc-prj-open${p.active ? '' : ' off'}`} role="listitem" tabIndex={0}
                          onClick={(e) => { if (!e.target.closest('button, a, input, label')) open(p); }} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(p); }}>
                          <header>
                            <Badge tone={KIND[p.kind]?.tone || 'b-m'}>{KIND[p.kind]?.label || p.kind}</Badge>
                            {p.status ? <span className="cc-prj-st" title="The programme's own state, read from where it lives">Programme {String(p.status).toLowerCase()}</span> : null}
                          </header>
                          <h3>{p.name}</h3>
                          <p className="cc-prj-cl">{p.client || 'No client'}{span(p) ? <span className="mono"> · {span(p)}</span> : null}</p>
                          {p.missing ? <p className="cc-err">The record this pointed at no longer exists.</p> : null}
                          <div className="cc-prj-flow" title={STAGE.map((x) => `${x.label}: ${p.w[x.key]}`).join(' · ')}>
                            <span className="cc-load-bar" style={{ width: `${p.live ? Math.max(6, (p.live / topLive) * 100) : 0}%` }}>{STAGE.map((x) => (p.w[x.key] ? <i key={x.key} className={`t-${x.tone}`} style={{ width: `${(p.w[x.key] / Math.max(1, p.live)) * 100}%` }} /> : null))}</span>
                          </div>
                          <dl className="cc-prj-nums">
                            <div><dt>Open</dt><dd className="mono">{p.live}</dd></div>
                            <div><dt>In review</dt><dd className="mono">{p.w.submitted}</dd></div>
                            <div><dt>Late</dt><dd className={`mono${p.w.late ? ' bad' : ''}`}>{p.w.late}</dd></div>
                            <div><dt>Done</dt><dd className="mono">{p.w.done}</dd></div>
                            <div><dt>On time</dt><dd className="mono">{p.onTime == null ? '—' : `${p.onTime}%`}</dd></div>
                          </dl>
                          {p.pms?.length ? <p className="cc-prj-pm n-cs">{p.pms.length === 1 ? 'PM' : 'PMs'}: {p.pms.join(', ')}</p> : null}
                          <footer>
                            <Toggle checked={p.active} disabled={!!busy} onChange={() => flip(p)} label={p.active ? 'Taking work' : 'Not taking work'} />
                            <span className="n-cs mono">{ago(p.w.lastMoved)}</span>
                          </footer>
                        </article>
                      ))}
                    </div>
                  )}
              </div>
            )}
      {linking && <Link onClose={() => setLinking(false)} onDone={(d, said) => { setLinking(false); toast(said, { tone: 'success' }); if (d.__undo) offerUndo(d, said); load(); }} />}
    </div>
    </HeaderSlotProvider>
  );
}

/* Search what can be linked: the caller's own programmes and engagements, and internal codes. */
function Link({ onClose, onDone }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(() => {
      api(`/console/projects/linkable?q=${encodeURIComponent(q.trim())}`)
        .then((d) => { if (n === seq.current) { setItems(d.items); setErr(''); } })
        .catch((e) => { if (n === seq.current) setErr(e.message); });
    }, 220);
    return () => clearTimeout(t);
  }, [q]);
  const link = async (it) => {
    if (busy || it.linked) return;
    setBusy(`${it.kind}|${it.refId}`);
    try { const d = await api('/console/projects', { method: 'POST', body: { kind: it.kind, refId: it.refId } }); onDone(d, `${it.name} is now a project`); }
    catch (e) { setErr(e.message); setBusy(''); }
  };
  const groups = ['programme', 'engagement', 'code'].map((k) => [k, (items || []).filter((i) => i.kind === k)]).filter(([, l]) => l.length);
  return (
    <Modal eyebrow="Projects" title="Link a project" size="md" onClose={onClose} cancelLabel="Close">
      <div className="n-search cc-find">{I.search}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, code, client or delivery id" aria-label="Search" autoFocus /></div>
      {err && <p className="cc-err" role="alert">{err}</p>}
      {items === null ? <SkelCards n={3} lines={2} /> : !groups.length ? <Empty icon={I.search} title="Nothing to link" hint={q ? 'Nothing matches that search.' : 'You have no programmes or engagements to link yet.'} /> : (
        <div className="cc-linkable">
          {groups.map(([k, list]) => (
            <section key={k}>
              <div className="cc-sec">{KIND[k].label}s</div>
              {list.map((it) => {
                const b = busy === `${it.kind}|${it.refId}`;
                return (
                  <button key={`${it.kind}|${it.refId}`} type="button" className="cc-li" disabled={it.linked || !!busy} onClick={() => link(it)}>
                    <span className="cc-li-t"><b>{it.name}</b><small className="mono">{[it.deliveryId || it.code, it.client, span(it)].filter(Boolean).join(' · ')}</small></span>
                    <span className="cc-li-a">{it.linked ? 'Already a project' : b ? 'Linking…' : 'Link'}</span>
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </Modal>
  );
}
