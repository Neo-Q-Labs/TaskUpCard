/**
 * Which sub-app is on screen, and the rule background work has to obey.
 *
 * THE GOLDEN RULE: while a sub-app is open, the only background calls that may run
 * are that sub-app's own, plus the ones it genuinely depends on. Opening Nexus must
 * not keep Timesheet polling, and a poller must never fire a call the signed-in role
 * cannot make — an endpoint that answers 403 on a timer is a dead request repeated
 * for the life of the session.
 *
 * The suite is one SPA with several sub-apps mounted at sibling routes, so "which app
 * is open" is a property of the URL and nothing else. Deriving it in one place stops
 * every provider inventing its own answer and drifting from the router.
 */
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/* Ordered longest-prefix-first: /timesheet/settings must not read as `settings`. */
const ROUTES = [
  ['/nexus', 'nexus'],
  ['/nexus', 'nexus'],     // the old address, redirected to /nexus
  ['/skynet', 'skynet'],
  ['/cerebro', 'cerebro'],
  ['/timesheet', 'timesheet'],
  ['/settings', 'settings'],
  ['/me', 'me'],
  ['/login', 'public'],
  ['/forgot-password', 'public'],
];

/** The sub-app a path belongs to. '/' (the app drawer) is its own thing: it launches
 *  the others and depends on none of them. */
export function appForPath(pathname) {
  const p = String(pathname || '/');
  for (const [prefix, id] of ROUTES) {
    if (p === prefix || p.startsWith(`${prefix}/`)) return id;
  }
  return 'drawer';
}

export function useActiveApp() {
  const { pathname } = useLocation();
  return useMemo(() => appForPath(pathname), [pathname]);
}

/**
 * A display-only ticker: re-render on a timer to keep a relative label honest
 * ("synced 2m ago", a running clock). No network — but a one-second timer
 * re-rendering a tab nobody is looking at is still work the machine is doing for
 * nobody, so it pauses with the tab like everything else here and catches up the
 * moment it comes back.
 */
export function useTicker(intervalMs = 1000, enabled = true) {
  const [, bump] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!enabled || !intervalMs) return undefined;
    let timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') bump();
    }, intervalMs);
    const onFocus = () => { if (document.visibilityState === 'visible') bump(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => { clearInterval(timer); timer = null; document.removeEventListener('visibilitychange', onFocus); };
  }, [intervalMs, enabled]);
}

/**
 * A background poller that obeys the golden rule.
 *
 *   · `enabled`  — false means not a single call, not even the first one. This is
 *                  where the sub-app test and the role test go, and both must be
 *                  answered BEFORE any request, not by discarding the response.
 *   · hidden tab — polling pauses. A tab in another window is not being read, and a
 *                  timer that fires anyway is the definition of background waste.
 *   · 403        — stops permanently. A call the role cannot make will not start
 *                  succeeding on the next tick; repeating it every thirty seconds
 *                  produces a dead response and a log line, forever.
 *
 * `fn` may return the string 'forbidden' to signal that last case; anything else,
 * including a rejection, is treated as a transient failure worth retrying.
 */
export function useBackgroundPoll(fn, { intervalMs = 30000, enabled = true, runOnFocus = true } = {}) {
  const ref = useRef(fn);
  ref.current = fn;

  useEffect(() => {
    if (!enabled || !intervalMs) return undefined;
    let alive = true;
    let stopped = false;      // set by a 403 — never polls again this session
    let timer = null;

    const tick = async (force) => {
      if (!alive || stopped) return;
      if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const out = await ref.current();
        if (out === 'forbidden') { stopped = true; clearInterval(timer); }
      } catch { /* transient — the next tick tries again */ }
    };

    tick(true);
    timer = setInterval(() => tick(false), intervalMs);
    /* Coming back to the tab is the moment stale data is about to be read, so it earns
       an immediate refresh — which is also what lets the hidden-tab pause be free. */
    const onFocus = () => { if (document.visibilityState === 'visible') tick(true); };
    if (runOnFocus) document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      clearInterval(timer);
      if (runOnFocus) document.removeEventListener('visibilitychange', onFocus);
    };
  }, [enabled, intervalMs, runOnFocus]);
}
