/* ══ Say why, not the status code ══════════════════════════════════════════════════
   Karan, 26 Nov 2026: "the toasts across applications just show whatever the backend sends.
   They should digest and say why … when the AI tool API says the document is too long or data is
   too large we should compile and show. We shouldn't say 401 or 403 like that."

   The toast passes every message through `explain`. A message that is already written for a
   person ("This interview is not yours.", "Pick a date first") comes back untouched. A technical
   one — a status code, a library's wording, an AI provider's error, a network failure — comes back
   as what happened and what to do; the original stays in the toast's Details, for whoever has to
   look into it. Order matters: the most specific reading wins. */

/* each: [test, message]. Tests run on the raw text, case-insensitive. */
const RULES = [
  /* the AI — a document too long for it, its key refused, its quota or rate */
  [/context[_ ]length|maximum context|too many tokens|token limit|prompt is too long|reduce the length|string too long|input is too long|exceeds the (model'?s )?(maximum|limit)/i,
    'The document is too long for the AI to read in one go. Try a shorter version, or split it into parts.'],
  [/(incorrect|invalid|wrong) api key|api key (not valid|is invalid|expired)|API_KEY_INVALID|invalid_api_key|PERMISSION_DENIED.*(api|key)/i,
    "The AI service refused this server's key, so nothing can be read right now. An admin needs to replace the key (Hiring settings → Résumé folder & AI → Test the reader shows which)."],
  [/insufficient_quota|exceeded your (current )?quota|RESOURCE_EXHAUSTED/i,
    'The AI service has run out of its allowance for now. Try again later; an admin may need to top up the account.'],
  [/rate.?limit|too many requests|\b429\b/i,
    'Too many requests at once. Wait a minute and try again.'],
  /* too big to send */
  [/payload too large|entity too large|request too large|\b413\b|LIMIT_FILE_SIZE|maxContentLength|maxBodyLength/i,
    'That is too large to send in one go. Try a smaller file, or fewer at a time.'],
  /* the connection */
  [/failed to fetch|network ?error|networkerror|load failed|ERR_NETWORK|ECONNREFUSED|ENOTFOUND|ECONNRESET|socket hang up|ERR_INTERNET_DISCONNECTED/i,
    'Could not reach the server. Check your connection and try again.'],
  [/timeout of \d+ ?ms exceeded|timed out|ETIMEDOUT|ECONNABORTED|deadline exceeded/i,
    'The server took too long to answer. Try again; if it keeps happening, tell an admin.'],
  [/unexpected token\s*<|is not valid json|JSON\.parse|Unexpected end of JSON/i,
    'The server sent back something unexpected — it may be restarting. Try again in a minute.'],
  /* signed out */
  [/jwt (expired|malformed)|token (has )?expired|invalid token|no token provided|not authenticated|session (has )?expired/i,
    'Your sign-in has expired. Sign in again, then retry.'],
];

/* A bare status — "Request failed (403)", "Request failed with status code 500", "403 Forbidden",
   "Microsoft answered 502" — said in words. Only when the text is no more than that. */
const STATUS = {
  400: 'The server did not accept that. Check what you entered and try again.',
  401: 'Your sign-in has expired. Sign in again, then retry.',
  403: 'You do not have access to do that. If you should, ask an admin.',
  404: 'That is no longer there — it may have been deleted or moved. Refresh the page.',
  408: 'The server took too long to answer. Try again.',
  409: 'Someone changed this at the same time. Refresh and try again.',
  413: 'That is too large to send in one go. Try a smaller file, or fewer at a time.',
  422: 'Some of that could not be used. Check the fields and try again.',
  429: 'Too many requests at once. Wait a minute and try again.',
  500: 'Something went wrong on the server. Try again; if it keeps happening, tell an admin.',
  502: 'The server is restarting or unreachable. Try again in a minute.',
  503: 'The server is restarting or unreachable. Try again in a minute.',
  504: 'The server took too long to answer. Try again in a minute.',
};
const BARE = /^(?:[A-Za-z ]*?(?:request failed|error|failed|answered|status(?: code)?|http)[^0-9]{0,24})?\(?\b([45]\d\d)\b\)?(?:\s*[-:–]?\s*(?:bad request|unauthori[sz]ed|forbidden|not found|conflict|payload too large|too many requests|internal server error|bad gateway|service unavailable|gateway time-?out|unprocessable entity|request timeout))?\.?$/i;

/** { message, changed } — the text a person should read. */
export function explain(raw) {
  const m = String(raw ?? '').trim();
  if (!m) return { message: m, changed: false };
  for (const [test, text] of RULES) if (test.test(m)) return { message: text, changed: text !== m };
  const bare = BARE.exec(m);
  if (bare) {
    const code = Number(bare[1]);
    const text = STATUS[code] || (code >= 500 ? STATUS[500] : 'That did not go through. Try again; if it keeps happening, tell an admin.');
    return { message: text, changed: true };
  }
  /* an axios/fetch wrapper's own sentence around a status */
  const inner = /status code (\d{3})/i.exec(m);
  if (inner && STATUS[Number(inner[1])]) return { message: STATUS[Number(inner[1])], changed: true };
  return { message: m, changed: false };
}
