/* ══ The rail's flyout — a group's pages, one hover away (24 Nov 2026) ══════════════════════
   Karan: "we need to work on the sidebar flyout for submenus so that we can access them without
   going into the page itself — for all apps".

   A rail entry that stands for several pages (Programs | Engagements | Repository, Profile's
   Team, Settings' Access …) opens this beside the rail on hover or keyboard focus: the group's
   name, then each page as a link. Clicking one goes straight there. The rail button itself still
   does what it always did. A single-page entry is not wrapped and keeps its tooltip.

     <RailFlyout label="Programs" items={[{ key, label, icon, to, on }]}>
       <NavLink … className="n-nav">…</NavLink>        ← the rail's own button, unchanged
     </RailFlyout>

   items  [{ key, label, icon (element or component), to (a URL), on (the page you are on) }]
          — always the page's OWN list (its ModuleSwitch options, its tabs), passed in, never
          a copy kept here.
   Behaviour: opens after ~120 ms, stays while the pointer crosses into it (a bridge covers the
   gap), closes on leave or Escape; ArrowRight / ArrowDown from the button enter it, arrows move,
   Home/End jump, Escape returns to the button. role="menu" / "menuitem". Positioned `fixed` from
   the button, so the rail's overflow never clips it, and flipped up near the bottom of the
   window. Desktop pointers only — on touch and the ≤600px phone layer the rail is untouched.
   Colours are the host rail's own tokens (the Nexus kit's, or rail.css's), so it wears each
   app's accent in dark and light. */
import { Children, cloneElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './railFlyout.css';

const OPEN_MS = 120;
const CLOSE_MS = 160;
const MQ = '(hover: hover) and (pointer: fine) and (min-width: 601px)';

function useDesktop() {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(MQ).matches : false);
  const [ok, setOk] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const m = window.matchMedia(MQ);
    const on = () => setOk(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return ok;
}

const iconOf = (icon) => {
  if (!icon) return null;
  if (isValidElement(icon)) return icon;
  const C = icon;                       // a component (heroicons)
  return <C aria-hidden="true" />;
};

export default function RailFlyout({ label, items = [], children }) {
  const desktop = useDesktop();
  const nav = useNavigate();
  const id = useId();
  const wrap = useRef(null);
  const pop = useRef(null);
  const timer = useRef(0);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const usable = desktop && items.length > 1;

  const btn = () => wrap.current?.firstElementChild || null;
  const place = useCallback(() => {
    const b = btn(); if (!b) return;
    const r = b.getBoundingClientRect();
    const h = pop.current?.offsetHeight || 0;
    let top = r.top - 6;
    if (h && top + h > window.innerHeight - 8) top = Math.max(8, r.bottom + 6 - h);   // flip up
    setPos({ left: Math.round(r.right + 10), top: Math.round(top) });
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place, items.length]);
  useEffect(() => {
    if (!open) return undefined;
    const onScroll = () => place();
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => { window.removeEventListener('resize', onScroll); window.removeEventListener('scroll', onScroll, true); };
  }, [open, place]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const later = (fn, ms) => { clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  const show = () => later(() => setOpen(true), OPEN_MS);
  const hide = () => later(() => setOpen(false), CLOSE_MS);
  const stay = () => clearTimeout(timer.current);
  const menuItems = () => [...(pop.current?.querySelectorAll('[role="menuitem"]') || [])];
  const focusItem = (n) => { const list = menuItems(); if (!list.length) return; list[(n + list.length) % list.length].focus(); };

  const onKeyDown = (e) => {
    const inMenu = pop.current?.contains(e.target);
    if (e.key === 'Escape' && open) { e.preventDefault(); clearTimeout(timer.current); setOpen(false); btn()?.focus(); return; }
    if (!inMenu && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) {
      e.preventDefault(); clearTimeout(timer.current); setOpen(true);
      requestAnimationFrame(() => focusItem(Math.max(0, items.findIndex((x) => x.on))));
      return;
    }
    if (!inMenu) return;
    const list = menuItems(); const at = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); focusItem(at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusItem(at - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusItem(0); }
    else if (e.key === 'End') { e.preventDefault(); focusItem(list.length - 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setOpen(false); btn()?.focus(); }
  };
  const onBlur = (e) => { if (!wrap.current?.contains(e.relatedTarget)) hide(); };

  const go = (e, to) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;   // a new tab keeps the browser's way
    e.preventDefault();
    clearTimeout(timer.current);
    setOpen(false);
    nav(to);
  };

  if (!usable) return children;
  const child = Children.only(children);
  const trigger = isValidElement(child)
    ? cloneElement(child, { 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': open ? id : undefined })
    : child;
  return (
    <span ref={wrap} className={`rfly${open ? ' open' : ''}`} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={onBlur} onKeyDown={onKeyDown}>
      {trigger}
      {open && (
        <div ref={pop} id={id} className="rfly-pop" role="menu" aria-label={label}
          style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }} onMouseEnter={stay}>
          <div className="rfly-h">{label}</div>
          {items.map((it) => (
            <a key={it.key || it.to} href={it.to} role="menuitem" tabIndex={-1} className={`rfly-i${it.on ? ' on' : ''}`}
              aria-current={it.on ? 'page' : undefined} onClick={(e) => go(e, it.to)}>
              <span className="rfly-ic">{iconOf(it.icon)}</span>
              <span className="rfly-l">{it.label}</span>
              {it.on && <span className="rfly-dot" aria-hidden="true" />}
            </a>
          ))}
        </div>
      )}
    </span>
  );
}
