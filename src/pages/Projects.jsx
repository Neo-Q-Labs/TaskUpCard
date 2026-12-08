/* Projects — Phase 1 (8 Dec 2026). A project is a pointer to the work it belongs to: a
   programme, an engagement or an internal code. What shows here is only what a project needs —
   name, client, dates, status and the project managers — read live from where it lives. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Badge, Empty, HeaderActions, HeaderSlotProvider, I, Modal, PageHeader, SkelCards, Toggle, useToast } from '../kit/ui.jsx';
import { ProjectsSkel } from './skeletons.jsx';
import { dayText, useUndo } from '../parts.jsx';

const KIND = { programme: { label: 'Programme', tone: 'b-c' }, engagement: { label: 'Engagement', tone: 'b-o' }, code: { label: 'Internal code', tone: 'b-m' } };
const span = (p) => (p.startDate || p.endDate ? `${dayText(p.startDate) || '…'} → ${dayText(p.endDate) || '…'}` : '');

export default function Projects() {
  const toast = useToast();
  const offerUndo = useUndo();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState('');
  const [show, setShow] = useState('on');

  const load = useCallback(() => api('/console/projects').then((d) => { setRows(d.projects); setErr(''); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  /* an undo from the bar changes what is here */
  useEffect(() => { window.addEventListener('cc:changed', load); return () => window.removeEventListener('cc:changed', load); }, [load]);

  const flip = async (p) => {
    if (busy) return;
    setBusy(p.id);
    try {
      const d = await api(`/console/projects/${p.id}`, { method: 'PATCH', body: { active: !p.active } });
      const said = `${p.name} ${p.active ? 'switched off — no new work can go to it' : 'switched back on'}`;
      toast(said, { tone: 'success' }); if (d.__undo) offerUndo(d, said);
      await load();
    } catch (e) { toast(e.message, { tone: 'error' }); }
    setBusy('');
  };
  const shown = useMemo(() => (rows || []).filter((p) => (show === 'all' ? true : show === 'on' ? p.active : !p.active)), [rows, show]);
  const off = (rows || []).filter((p) => !p.active).length;

  return (
    <HeaderSlotProvider>
    <div className="n-page">
      <PageHeader title="Projects" why="A project is where work is handed out: one of your programmes, an engagement or an internal code. Only its name, client, dates, status and PMs are read here — never learners, rosters or allocations." />
      <HeaderActions>
        <div className="cc-hfilters">
          {rows && off > 0 && (
            <div className="n-seg" role="group" aria-label="Show">
              {[['on', 'Open'], ['off', 'Switched off'], ['all', 'All']].map(([v, l]) => <button key={v} type="button" className={show === v ? 'on' : ''} onClick={() => setShow(v)}>{l}</button>)}
            </div>
          )}
          <button type="button" className="n-btn" onClick={() => setLinking(true)}>{I.plus}Link a project</button>
        </div>
      </HeaderActions>
      {rows && <p className="cc-note mono">{rows.length - off} open{off ? ` · ${off} switched off` : ''}</p>}
      {err ? <div className="n-card"><Empty icon={I.alert} title="Could not read the projects" hint={err} /></div>
        : rows === null ? <ProjectsSkel />
          : !rows.length ? <div className="n-card"><Empty icon={I.programs} title="No projects yet" hint="Link one of your programmes, an engagement or an internal code, and work can be handed out against it." /></div>
            : !shown.length ? <div className="n-card"><Empty icon={I.programs} title="Nothing here" hint="Every project is in the other list." /></div> : (
              <div className="cc-cards" role="list">
                {shown.map((p) => (
                  <article key={p.id} className={`n-card cc-prj${p.active ? '' : ' off'}`} role="listitem">
                    <header>
                      <Badge tone={KIND[p.kind]?.tone || 'b-m'}>{KIND[p.kind]?.label || p.kind}</Badge>
                      {p.status ? <span className="cc-prj-st">{p.status}</span> : null}
                    </header>
                    <h3>{p.name}</h3>
                    {p.missing ? <p className="cc-err">The record this pointed at no longer exists.</p> : null}
                    <dl className="cc-facts">
                      {p.client ? <><dt>Client</dt><dd>{p.client}</dd></> : null}
                      {p.deliveryId || p.code ? <><dt>Code</dt><dd className="mono">{[p.deliveryId, p.code].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')}</dd></> : null}
                      {span(p) ? <><dt>Dates</dt><dd className="mono">{span(p)}</dd></> : null}
                      {p.pms?.length ? <><dt>{p.pms.length === 1 ? 'Project manager' : 'Project managers'}</dt><dd>{p.pms.join(', ')}</dd></> : null}
                    </dl>
                    <footer>
                      <Toggle checked={p.active} disabled={!!busy} onChange={() => flip(p)} label={p.active ? 'Open for work' : 'Switched off'} />
                      <span className="n-cs">linked by {p.linkedBy || '—'}</span>
                    </footer>
                  </article>
                ))}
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
