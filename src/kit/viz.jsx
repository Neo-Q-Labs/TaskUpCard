/* ══ Settings' visual band — the pieces every page's top quarter is built from ══════════
   Karan, 8 Nov: "quarter of the way through the page we can have visuals to really pop
   the UI". Each page opens with a band of answers about the thing it configures — who is
   in the directory, what the rules let through, what the register holds — drawn from
   live data, never from the settings themselves. Small, honest pieces:

     Band       the row of cards, 2–4 across
     Tile       one answer: a label, a big number, a line under it, and a drawing
     Bars       a ranked list with bars (clickable: a bar can narrow the page below)
     Segments   one bar split into parts, with a legend
     Columns    a small column chart (days, months)
     Ring       a part of a whole

   Prefix `sv-`; colours come from the .nx3 tokens and Settings' blue. A tile's `info` is
   its explanation, behind an ⓘ by the label — the line under the number stays for facts. */
import { Why } from './ui.jsx';

export const Band = ({ children, cols = 4 }) => <section className={`sv-band c${cols}`}>{children}</section>;

/* `mascot` (additive, 16 Nov): a small live character at the tile's right, e.g. the Ms Minutes
   mascot on a timesheet tile, acting out the number. */
export const Tile = ({ label, info, value, unit, sub, tone = '', children, wide = false, onClick, title, mascot }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`n-card sv-tile${wide ? ' wide' : ''}${tone ? ` ${tone}` : ''}${onClick ? ' click' : ''}`} onClick={onClick} title={title}>
      {mascot && <span className="sv-mascot" aria-hidden="true">{mascot}</span>}
      <span className="sv-l">{label}{info && <Why>{info}</Why>}</span>
      {value != null && <b className="sv-v mono">{value}{unit && <small>{unit}</small>}</b>}
      {sub && <span className="sv-s">{sub}</span>}
      {children && <div className="sv-draw">{children}</div>}
    </Tag>
  );
};

/** rows: [{ key, label, n, sub?, tone? }] — the longest bar is the largest n. */
export function Bars({ rows, onPick, picked, max: maxRows = 6, unit = '' }) {
  const top = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="sv-bars">
      {rows.slice(0, maxRows).map((r) => {
        const Tag = onPick ? 'button' : 'div';
        return (
          <li key={r.key}>
            <Tag type={onPick ? 'button' : undefined} className={`${picked === r.key ? 'on' : ''}${r.tone ? ` ${r.tone}` : ''}`}
              onClick={onPick ? () => onPick(picked === r.key ? null : r.key) : undefined} title={r.sub || r.label}>
              <span className="sv-bl">{r.label}</span>
              <span className="sv-bt"><i style={{ width: `${(r.n / top) * 100}%` }} /></span>
              <b className="mono">{r.n.toLocaleString('en-IN')}{unit}</b>
            </Tag>
          </li>
        );
      })}
      {rows.length > maxRows && <li className="sv-more">and {rows.length - maxRows} more</li>}
    </ul>
  );
}

/** parts: [{ key, label, n, tone }] — tones are a, b, c, d, e, ok, warn, bad, mute. */
export function Segments({ parts, onPick, picked, legend = 99 }) {
  const total = parts.reduce((t, p) => t + p.n, 0) || 1;
  return (
    <div className="sv-seg">
      <div className="sv-seg-bar">
        {parts.filter((p) => p.n).map((p) => (
          <i key={p.key} className={`t-${p.tone}${picked && picked !== p.key ? ' dim' : ''}`} style={{ flexGrow: p.n }} title={`${p.label}: ${p.n}`} />
        ))}
      </div>
      <ul>
        {parts.filter((p) => p.n).slice(0, legend).map((p) => {
          const Tag = onPick ? 'button' : 'span';
          return (
            <li key={p.key}>
              <Tag type={onPick ? 'button' : undefined} className={picked === p.key ? 'on' : ''} onClick={onPick ? () => onPick(picked === p.key ? null : p.key) : undefined}>
                <i className={`t-${p.tone}`} />{p.label}<b className="mono">{p.n}</b><em className="mono">{Math.round((p.n / total) * 100)}%</em>
              </Tag>
            </li>
          );
        })}
        {parts.filter((p) => p.n).length > legend && <li className="sv-seg-more">+{parts.filter((p) => p.n).length - legend} more</li>}
      </ul>
    </div>
  );
}

/** cols: [{ key, label, n, tone?, title? }] */
export function Columns({ cols, height = 64, every = 1 }) {
  const top = Math.max(1, ...cols.map((c) => c.n));
  return (
    <div className="sv-cols" style={{ height }}>
      {cols.map((c, i) => (
        <span key={c.key} title={c.title || `${c.label}: ${c.n}`}>
          <i className={c.tone ? `t-${c.tone}` : ''} style={{ height: `${c.n ? Math.max(6, (c.n / top) * 100) : 2}%`, animationDelay: `${i * 12}ms` }} />
          {(i % every === 0) && <em>{c.label}</em>}
        </span>
      ))}
    </div>
  );
}

export function Ring({ part, whole, size = 132, tone = 'a', children }) {
  /* drawn in a fixed 100-unit box and scaled, so the stroke keeps its weight at any size */
  const r = 44;
  const c = 2 * Math.PI * r;
  const f = whole ? Math.min(1, part / whole) : 0;
  return (
    <span className="sv-ring" style={{ width: size, height: size }}>
      <svg className="sv-svg" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="sv-ring-t" />
        <circle cx="50" cy="50" r={r} className={`sv-ring-f t-${tone}`} strokeDasharray={`${f * c} ${c}`} transform="rotate(-90 50 50)" />
      </svg>
      <span className="sv-ring-c">{children}</span>
    </span>
  );
}
