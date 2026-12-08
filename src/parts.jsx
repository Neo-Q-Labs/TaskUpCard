/* Command Console's mark: a prompt — "›_" — in a cobalt tile. One component, every size. */
export function Mark({ lg = false, className = '' }) {
  return <span className={`cc-mark${lg ? ' lg' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true"><span>›_</span></span>;
}
