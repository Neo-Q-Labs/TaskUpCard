/* Command Console's own drawings, beside the kit's (kit/viz.jsx) — QLabs v4 §19: pick the drawing
   by the question. Prefix `cc-`; every SVG carries a class (the kit sizes a class-less SVG to 1em).

     LoadDots   who is carrying how much: a dot per person on one scale (open tasks), late ones red
     DayLanes   who has what due on which day: a row per person, a column per day, a chip per task */
import { initialsOf } from './parts.jsx';

/** rows: [{ id, name, n, late }] — one dot per person on 0…max open tasks */
export function LoadDots({ rows, onPick }) {
  const top = Math.max(4, ...rows.map((r) => r.n));
  const stacks = new Map();
  return (
    <div className="cc-dots" role="img" aria-label={rows.map((r) => `${r.name}: ${r.n} open`).join(', ')}>
      <div className="cc-dots-track">
        {rows.map((r) => {
          const x = (r.n / top) * 100;
          const k = Math.round(x);
          const lift = stacks.get(k) || 0;
          stacks.set(k, lift + 1);
          const Tag = onPick ? 'button' : 'span';
          return (
            <Tag key={r.id} type={onPick ? 'button' : undefined} className={`cc-dot${r.late ? ' late' : ''}${r.n === 0 ? ' idle' : ''}`}
              style={{ left: `${x}%`, bottom: `${4 + lift * 11}px` }} title={`${r.name}: ${r.n} open${r.late ? ` · ${r.late} late` : ''}`}
              onClick={onPick ? (e) => { e.stopPropagation(); onPick(r); } : undefined} />
          );
        })}
      </div>
      <div className="cc-dots-axis mono"><span>0</span><span>{Math.round(top / 2)}</span><span>{top} open</span></div>
    </div>
  );
}

/** days: ['YYYY-MM-DD' …]; people: [{ id, name, tasks: [{ id, code, title, dueDate, overdue, status }] }] */
export function DayLanes({ days, people, today, onOpen, dayLabel, who }) {
  return (
    <div className={`cc-lanes${days.length > 7 ? ' tight' : ''}`} style={{ '--n': days.length, '--min': days.length > 7 ? '62px' : '110px', '--who': days.length > 7 ? '150px' : '170px' }}>
      <div className="cc-lanes-h">
        <span />
        {days.map((d) => <span key={d} className={d === today ? 'now' : ''}>{dayLabel(d)}</span>)}
      </div>
      {people.map((p) => (
        <div key={p.id} className="cc-lane">
          <span className="cc-lane-who"><span className="cc-av sm">{initialsOf(p.name)}</span>{who ? who(p) : <b>{p.name}</b>}</span>
          {days.map((d) => {
            const list = p.tasks.filter((t) => t.dueDate === d);
            return (
              <span key={d} className={`cc-lane-d${d === today ? ' now' : ''}`}>
                {list.slice(0, 3).map((t) => (
                  <button key={t.id} type="button" className={`cc-lane-t s-${t.status}`} title={`${t.code} · ${t.title}`} onClick={() => onOpen(t)}>
                    <span className="mono">{t.code}</span>{days.length > 7 ? null : <> {t.title}</>}
                  </button>
                ))}
                {list.length > 3 && <span className="cc-lane-more mono">+{list.length - 3}</span>}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
