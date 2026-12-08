/* ══ Which kind of message a toast is ═══════════════════════════════════════════════
   Every toast used to wear the same green tick, so "Saved" and "Only an admin can do
   that" looked identical. Two hundred and fifty call sites pass a plain string, and about
   sixty of those are the server's own refusal (`toast(e.message)`), so asking each to
   say its tone would be the fix that the next call site forgets.

   Instead the tone is worked out:
     · error   — the text is (or contains) a message a request just failed with. api.js
                 notes every failure here, so a server refusal is an error whatever its
                 wording. Plus the words that only ever mean failure.
     · warn    — the app asking for something before it can go on: "Pick a date first",
                 "Give the clone a name", "Nothing pending in the selection".
     · info    — something under way ("Re-reading the workbook…").
     · success — everything else.
   A caller that knows better passes { tone } and that wins. */

const recent = new Map();   // message → when a request failed with it
const KEEP_MS = 15000;

/** api.js: a request failed with this message. */
export function noteFailure(message) {
  const m = String(message || '').trim();
  if (!m) return;
  recent.set(m, Date.now());
  if (recent.size > 40) recent.delete(recent.keys().next().value);
}

const fromFailure = (m) => {
  const now = Date.now();
  for (const [msg, at] of recent) {
    if (now - at > KEEP_MS) { recent.delete(msg); continue; }
    if (m === msg || m.includes(msg)) return true;
  }
  return false;
};

const ERROR = /\b(could ?n[o’']t|failed|cannot|can[’']t|unable|refused|denied|forbidden|not allowed|went wrong|no access|NOT emailed|error)\b/i;
const ASK = new RegExp([
  '^(pick|give|say|add|enter|type|fill|set|use|name|score|choose|select)\\b',
  '^(nothing|none|nobody|no)\\b',
  '\\b(is required|are required|must be|cannot be empty|has to|has no rows|already (exists|on the list)|is before the start)\\b',
  '\\bfirst[.)]?$', '\\b(view-only|your role|may not open)\\b', '^marked days are not saved',
].join('|'), 'i');
const INFO = /(…|\.\.\.)$|\bappears once\b/i;

export function toneOf(message, explicit) {
  if (explicit) return explicit;
  const m = String(message || '').trim();
  if (fromFailure(m)) return 'error';
  if (ASK.test(m)) return 'warn';
  if (ERROR.test(m)) return 'error';
  if (INFO.test(m)) return 'info';
  return 'success';
}
