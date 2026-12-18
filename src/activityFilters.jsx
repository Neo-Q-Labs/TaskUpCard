/* Filters for a log of what happened (18 Dec 2026) — a project's Activity and a task's history.
   On the page, not in a column menu: Area (what kind of event), Role (who did it) and Manager —
   a task's manager is its owner, or its creator where no owner is set, and picking one keeps
   them and the people on the tasks they manage. Each option counts what it would show given the
   other two; the bar says "N of M events" with Clear. Everything is in the address, and the
   three are the page's saved default view. */
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Select, useTableDefault } from './kit/ui.jsx';

const AREA_OF_ACTION = {
  created: 'tasks', edited: 'tasks', status: 'tasks', assigned: 'tasks', unassigned: 'tasks', items: 'tasks', deleted: 'tasks', import: 'tasks',
  submitted: 'reviews', withdrawn: 'reviews', approved: 'reviews', sent_back: 'reviews',
  date_request: 'dates', date_accepted: 'dates', date_declined: 'dates', date_withdrawn: 'dates',
  time: 'hours', files: 'files', file_removed: 'files', comment: 'comments',
};
export const areaOf = (action) => AREA_OF_ACTION[action] || 'tasks';
const AREAS = [
  { value: 'tasks', label: 'Tasks' }, { value: 'reviews', label: 'Reviews' }, { value: 'dates', label: 'Due dates' },
  { value: 'hours', label: 'Hours' }, { value: 'files', label: 'Files' }, { value: 'comments', label: 'Comments' },
];
const ROLES = [{ value: 'freelancer', label: 'Freelancers' }, { value: 'manager', label: 'Managers' }, { value: 'admin', label: 'Admins' }];
const KEYS = ['area', 'role', 'lead'];
const n = (k) => `${k} event${k === 1 ? '' : 's'}`;

/**
 * items:  the log's lines; `get` reads { action, role, actor } from one
 * owners: [{ id, name, people: [ids] }] — the managers here and the people on their tasks
 */
export function useActivityFilters(items, { owners = [], get, viewKey, what }) {
  const [sp, setSp] = useSearchParams();
  const area = sp.get('area') || '';
  const role = sp.get('role') || '';
  const lead = owners.some((o) => o.id === sp.get('lead')) ? sp.get('lead') : '';
  /* one write for all three, so Clear and a saved view never race each other */
  const setAll = (v) => setSp((prev) => {
    const next = new URLSearchParams(prev);
    KEYS.forEach((k) => { if (k in v) { if (v[k]) next.set(k, v[k]); else next.delete(k); } });
    return next;
  }, { replace: true });
  const dv = useTableDefault(viewKey, { state: { area, role, lead }, apply: (v) => setAll({ area: v.area || '', role: v.role || '', lead: v.lead || '' }), what });

  const teams = useMemo(() => new Map(owners.map((o) => [o.id, new Set([o.id, ...(o.people || [])])])), [owners]);
  const pass = (x, skip, f = { area, role, lead }) => {
    const g = get(x);
    return (skip === 'area' || !f.area || areaOf(g.action) === f.area)
      && (skip === 'role' || !f.role || g.role === f.role)
      && (skip === 'lead' || !f.lead || Boolean(teams.get(f.lead)?.has(g.actor)));
  };
  const shown = items.filter((x) => pass(x));
  const count = (key, value) => items.filter((x) => pass(x, null, { area, role, lead, [key]: value })).length;
  const opts = (key, list, all) => [{ value: '', label: all, sub: n(items.filter((x) => pass(x, key)).length) },
    ...list.map((o) => ({ value: o.value, label: o.label, sub: n(count(key, o.value)) }))];
  const any = Boolean(area || role || lead);

  const bar = (
    <div className="cc-afl" role="group" aria-label="Filter the events">
      <Select value={area} prefix="Area" searchable={false} minWidth={150} onChange={(v) => setAll({ area: v })} options={opts('area', AREAS, 'Every area')} />
      <Select value={role} prefix="Role" searchable={false} minWidth={150} onChange={(v) => setAll({ role: v })} options={opts('role', ROLES, 'Every role')} />
      {owners.length > 0 && (
        <Select value={lead} prefix="Manager" searchable={owners.length > 6} minWidth={190} onChange={(v) => setAll({ lead: v })}
          options={opts('lead', owners.map((o) => ({ value: o.id, label: o.name })), 'Every manager')} />
      )}
      <span className="cc-afl-n mono" aria-live="polite">{shown.length} of {n(items.length)}</span>
      {any && <button type="button" className="n-btn ghost sm" onClick={() => setAll({ area: '', role: '', lead: '' })}>Clear</button>}
      <span className="cc-afl-dv">{dv.control}</span>
    </div>
  );
  return { shown, bar, any };
}
