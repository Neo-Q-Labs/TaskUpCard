/* Sign in — the suite's sign-in sheet (kit/signin.css + kit/kss-tokens.css) with Command Console's mark,
   and what the console is for beside it. It stands alone to its users: nothing here names another app.
   Forgot password happens on this page too — a code to the email on the account, then a new password. */
import { useEffect, useId, useRef, useState } from 'react';
import { CircleAlert, Eye, EyeOff, IdCard, KeyRound, Lock, Moon, Sun } from 'lucide-react';
import '../kit/kss-tokens.css';
import '../kit/signin.css';
import { api, token } from '../api.js';
import Loader from '../kit/Loader.jsx';
import { Mark } from '../parts.jsx';

/* the button's left mark: the prompt, which becomes the bolt while it works */
const Go = ({ busy }) => <span className="cc-go-mark" aria-hidden="true">{busy ? <Loader size="xs" className="cc-on-btn" /> : '›_'}</span>;


export default function Login({ onIn, dark, onTheme, invite = null }) {
  const uid = useId();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);       // { msg, field: 'id' | 'pw' | null }
  const [shake, setShake] = useState(0);
  const [mode, setMode] = useState(invite ? 'accept' : 'in');   // 'in' | 'reset' | 'accept'
  const [notice, setNotice] = useState('');
  const idRef = useRef(null);
  const pwRef = useRef(null);

  useEffect(() => {
    if (!shake) return undefined;
    const t = setTimeout(() => setShake(0), 450);
    return () => clearTimeout(t);
  }, [shake]);

  const fail = (msg, field) => {
    setError({ msg, field });
    setShake((n) => n + 1);
    (field === 'pw' ? pwRef.current : field === 'id' ? idRef.current : null)?.focus();
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const id = identifier.trim();
    if (!id) { fail('Enter the email or ID on your account.', 'id'); return; }
    if (!password) { fail('Enter your password.', 'pw'); return; }
    setError(null);
    setBusy(true);
    try {
      const r = await api('/auth/login', { method: 'POST', body: { employeeId: id, password } });
      token.set(r.token);
      const [me] = await Promise.all([api('/console/whoami'), new Promise((ok) => setTimeout(ok, 900))]);
      onIn(me);
    } catch (x) {
      setBusy(false);
      fail(x.status === 403 ? x.message : (x.message && !/^The server answered/.test(x.message) ? x.message : 'That email or ID and password do not match.'), null);
    }
  };

  const errId = `${uid}-err`;
  return (
    <main className="kss kss-signin kss-signin--page cc-si" data-theme={dark ? 'dark' : 'light'}>
      <div className="si-pane">
        <div className="si-head">
          <span className="si-brand">
            <Mark />Command Console
          </span>
          <button type="button" className="si-theme" onClick={onTheme} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
            {dark ? <Sun className="ic" aria-hidden="true" /> : <Moon className="ic" aria-hidden="true" />}
          </button>
        </div>

        {mode === 'accept' ? (
          <Accept invite={invite} onIn={onIn} onBack={() => { setMode('in'); try { window.history.replaceState(null, '', '/'); } catch { /* old browser */ } }} />
        ) : mode === 'reset' ? (
          <Reset initialId={identifier} onDone={(id, msg) => { setMode('in'); setIdentifier(id); setPassword(''); setNotice(msg); }} onBack={() => setMode('in')} />
        ) : (
        <form className={`si-form${shake ? ' shake' : ''}`} onSubmit={onSubmit} noValidate aria-busy={busy || undefined}>
          <h1>Sign in to Command Console</h1>
          <p className="si-lead">Use the email or ID on your account and your password.</p>
          {notice && <p className="si-ok cc-notice" role="status">{notice}</p>}

          <div className="si-fld">
            <label htmlFor={`${uid}-id`}>Email or ID</label>
            <span className={`si-in${error?.field === 'id' ? ' bad' : ''}`}>
              <IdCard className="ic" aria-hidden="true" />
              <input ref={idRef} id={`${uid}-id`} name="username" type="text" inputMode="email" autoComplete="username"
                autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="you@example.com" value={identifier}
                onChange={(e) => { setIdentifier(e.target.value); if (error) setError(null); }}
                aria-invalid={error?.field === 'id' || undefined} aria-describedby={error ? errId : undefined} disabled={busy} />
            </span>
          </div>

          <div className="si-fld">
            <span className="si-lrow">
              <label htmlFor={`${uid}-pw`}>Password</label>
              <button type="button" className="cc-link" onClick={() => { setError(null); setNotice(''); setMode('reset'); }}>Forgot?</button>
            </span>
            <span className={`si-in${error?.field === 'pw' ? ' bad' : ''}`}>
              <Lock className="ic" aria-hidden="true" />
              <input ref={pwRef} id={`${uid}-pw`} name="password" type={showPw ? 'text' : 'password'} autoComplete="current-password"
                placeholder="••••••••" value={password}
                onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }}
                aria-invalid={error?.field === 'pw' || undefined} aria-describedby={error ? errId : undefined} disabled={busy} />
              <button type="button" className="si-eye" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}>
                {showPw ? <EyeOff className="ic" aria-hidden="true" /> : <Eye className="ic" aria-hidden="true" />}
              </button>
            </span>
          </div>

          {error && <p className="si-err" id={errId} role="alert"><CircleAlert className="ic" aria-hidden="true" />{error.msg}</p>}

          <button type="submit" className={`si-go cc-go${busy ? ' busy' : ''}`} disabled={busy}>
            {/* the prompt sits at the button's left end; signing in, it becomes the bolt */}
            <Go busy={busy} />
            <span className="si-go-lbl">{busy ? 'Opening Command Console…' : 'Open Command Console'}</span>
          </button>
          <span className="sr" role="status">{busy ? 'Signing in' : ''}</span>

        </form>
        )}

        <div className="si-legal">
          <span>Command Console</span>
        </div>
      </div>

      {/* what the console is for — the loop a task goes round */}
      <Tour />
    </main>
  );
}

/* Forgot password: 1 · who you are → a 6-digit code goes to your work email; 2 · the code and a new
   password. Both steps go to the shared account service; nothing leaves this page. */
function Reset({ initialId, onDone, onBack }) {
  const uid = useId();
  const [step, setStep] = useState('ask');      // 'ask' | 'code'
  const [id, setId] = useState(initialId || '');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const ask = async (e) => {
    e?.preventDefault();
    if (busy) return;
    if (!id.trim()) { setError('Enter the email or ID on your account.'); return; }
    setBusy(true); setError('');
    try {
      /* app: 'console' — the code arrives in a Command Console mail */
      const r = await api('/auth/forgot-password', { method: 'POST', body: { employeeId: id.trim(), app: 'console' } });
      setSent(r.message || 'If that account exists, a code is on its way to its email.');
      setStep('code');
    } catch (x) { setError(x.message || 'Could not send the code. Try again.'); }
    setBusy(false);
  };
  const reset = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from the email.'); return; }
    if (pw.length < 6) { setError('Choose a password of at least 6 characters.'); return; }
    if (pw !== pw2) { setError('The two passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      await api('/auth/reset-password', { method: 'POST', body: { employeeId: id.trim(), otp: code.trim(), newPassword: pw } });
      onDone(id.trim(), 'Password changed — sign in with the new one.');
    } catch (x) { setError(x.message || 'That code did not work. Check it, or send a new one.'); setBusy(false); }
  };

  const err = error && <p className="si-err" id={`${uid}-err`} role="alert"><CircleAlert className="ic" aria-hidden="true" />{error}</p>;
  if (step === 'ask') {
    return (
      <form className="si-form" onSubmit={ask} noValidate aria-busy={busy || undefined}>
        <h1>Reset your password</h1>
        <p className="si-lead">We'll email a 6-digit code to the address on your account.</p>
        <div className="si-fld">
          <label htmlFor={`${uid}-id`}>Email or ID</label>
          <span className="si-in"><IdCard className="ic" aria-hidden="true" />
            <input id={`${uid}-id`} type="text" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
              placeholder="you@example.com" value={id} onChange={(e) => { setId(e.target.value); setError(''); }} disabled={busy} autoFocus />
          </span>
        </div>
        {err}
        <button type="submit" className={`si-go cc-go${busy ? ' busy' : ''}`} disabled={busy}>
          <Go busy={busy} />
          <span className="si-go-lbl">{busy ? 'Sending the code…' : 'Send the code'}</span>
        </button>
        <button type="button" className="cc-back" onClick={onBack}>Back to sign in</button>
      </form>
    );
  }
  return (
    <form className="si-form" onSubmit={reset} noValidate aria-busy={busy || undefined}>
      <h1>Choose a new password</h1>
      <p className="si-lead">{sent}</p>
      <div className="si-fld">
        <label htmlFor={`${uid}-code`}>6-digit code</label>
        <span className="si-in"><KeyRound className="ic" aria-hidden="true" />
          <input id={`${uid}-code`} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000"
            value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }} disabled={busy} autoFocus />
        </span>
      </div>
      <div className="si-fld">
        <label htmlFor={`${uid}-pw`}>New password</label>
        <span className="si-in"><Lock className="ic" aria-hidden="true" />
          <input id={`${uid}-pw`} type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 6 characters"
            value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} disabled={busy} />
          <button type="button" className="si-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
            {show ? <EyeOff className="ic" aria-hidden="true" /> : <Eye className="ic" aria-hidden="true" />}
          </button>
        </span>
      </div>
      <div className="si-fld">
        <label htmlFor={`${uid}-pw2`}>New password, again</label>
        <span className="si-in"><Lock className="ic" aria-hidden="true" />
          <input id={`${uid}-pw2`} type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="The same again"
            value={pw2} onChange={(e) => { setPw2(e.target.value); setError(''); }} disabled={busy} />
        </span>
      </div>
      {err}
      <button type="submit" className={`si-go cc-go${busy ? ' busy' : ''}`} disabled={busy}>
        <Go busy={busy} />
        <span className="si-go-lbl">{busy ? 'Saving…' : 'Save the new password'}</span>
      </button>
      <span className="cc-reset-row">
        <button type="button" className="cc-back" onClick={() => { setCode(''); ask(); }} disabled={busy}>Send a new code</button>
        <button type="button" className="cc-back" onClick={onBack}>Back to sign in</button>
      </span>
    </form>
  );
}

/* Accept an invite (Phase 1, 8 Dec 2026): the link in the invite mail opens /accept?email=&code=.
   Email and code are checked first (so the page can say whose invite it is), then a password is
   chosen and the person is signed straight in. The rules are the account service's own. */
const RULES = [
  ['At least 6 characters', (p) => p.length >= 6],
  ['A lowercase letter', (p) => /[a-z]/.test(p)],
  ['A number', (p) => /\d/.test(p)],
];
function Accept({ invite, onIn, onBack }) {
  const uid = useId();
  const [email, setEmail] = useState(invite?.email || '');
  const [code, setCode] = useState(invite?.code || '');
  const [checked, setChecked] = useState(null);     // { name, expiresAt }
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const check = async (e) => {
    e?.preventDefault();
    if (busy) return;
    if (!email.trim() || !code.trim()) { setError('Enter the email and the invite code from your mail.'); return; }
    setBusy(true); setError('');
    try { setChecked(await api('/console/invite/check', { method: 'POST', body: { email: email.trim(), code: code.trim() } })); }
    catch (x) { setError(x.message || 'That invite did not work.'); }
    setBusy(false);
  };
  useEffect(() => { if (invite?.email && invite?.code) check(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const accept = async (e) => {
    e.preventDefault();
    if (busy) return;
    const miss = RULES.find(([, ok]) => !ok(pw));
    if (miss) { setError(`Your password needs: ${miss[0].toLowerCase()}.`); return; }
    if (pw !== pw2) { setError('The two passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      const r = await api('/console/invite/accept', { method: 'POST', body: { email: email.trim(), code: code.trim(), password: pw } });
      token.set(r.token);
      try { window.history.replaceState(null, '', '/'); } catch { /* old browser */ }
      onIn(await api('/console/whoami'));
    } catch (x) { setError(x.message || 'Could not set the password.'); setBusy(false); }
  };
  const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  const err = error && <p className="si-err" role="alert"><CircleAlert className="ic" aria-hidden="true" />{error}</p>;

  if (!checked) {
    return (
      <form className="si-form" onSubmit={check} noValidate aria-busy={busy || undefined}>
        <h1>Accept your invite</h1>
        <p className="si-lead">Enter the email the invite was sent to and the code in it.</p>
        <div className="si-fld">
          <label htmlFor={`${uid}-em`}>Email</label>
          <span className="si-in"><IdCard className="ic" aria-hidden="true" />
            <input id={`${uid}-em`} type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="you@example.com"
              value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} disabled={busy} autoFocus={!email} />
          </span>
        </div>
        <div className="si-fld">
          <label htmlFor={`${uid}-cd`}>Invite code</label>
          <span className="si-in"><KeyRound className="ic" aria-hidden="true" />
            <input id={`${uid}-cd`} type="text" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} maxLength={8} placeholder="8 characters"
              className="mono" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setError(''); }} disabled={busy} />
          </span>
        </div>
        {err}
        <button type="submit" className={`si-go cc-go${busy ? ' busy' : ''}`} disabled={busy}>
          <Go busy={busy} /><span className="si-go-lbl">{busy ? 'Checking…' : 'Check the invite'}</span>
        </button>
        <button type="button" className="cc-back" onClick={onBack}>I already have a password</button>
      </form>
    );
  }
  return (
    <form className="si-form" onSubmit={accept} noValidate aria-busy={busy || undefined}>
      <h1>Welcome, {String(checked.name || '').split(/\s+/)[0] || 'there'}</h1>
      <p className="si-lead">Choose a password for <b>{checked.email}</b>. This invite is valid until {day(checked.expiresAt)}.</p>
      <div className="si-fld">
        <label htmlFor={`${uid}-pw`}>Password</label>
        <span className="si-in"><Lock className="ic" aria-hidden="true" />
          <input id={`${uid}-pw`} type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Choose a password"
            value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} disabled={busy} autoFocus />
          <button type="button" className="si-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
            {show ? <EyeOff className="ic" aria-hidden="true" /> : <Eye className="ic" aria-hidden="true" />}
          </button>
        </span>
      </div>
      <ul className="cc-rules" aria-label="Password rules">
        {RULES.map(([label, ok]) => <li key={label} className={ok(pw) ? 'ok' : ''}>{label}</li>)}
      </ul>
      <div className="si-fld">
        <label htmlFor={`${uid}-pw2`}>Password, again</label>
        <span className="si-in"><Lock className="ic" aria-hidden="true" />
          <input id={`${uid}-pw2`} type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="The same again"
            value={pw2} onChange={(e) => { setPw2(e.target.value); setError(''); }} disabled={busy} />
        </span>
      </div>
      {err}
      <button type="submit" className={`si-go cc-go${busy ? ' busy' : ''}`} disabled={busy}>
        <Go busy={busy} /><span className="si-go-lbl">{busy ? 'Setting it up…' : 'Set password and open'}</span>
      </button>
      <button type="button" className="cc-back" onClick={onBack}>Back to sign in</button>
    </form>
  );
}

/* ── the right side: a self-running tour of one task's life, like the suite's own sign-in door —
   a huge mark behind, a frosted window showing the task at each step, the steps beside it.
   Illustration only (a made-up task); pauses on hover, still under reduced motion. ── */
const TOUR = [
  { b: 'Pick up the brief', s: 'What to make, for which project, and by when.', status: 'Open', tone: 'open', line: 'Assigned to you · due Thu', items: [false, false, false] },
  { b: 'Do the work', s: 'Move it along, tick the steps, ask about anything unclear.', status: 'In progress', tone: 'prog', line: 'Started today · due Thu', items: [true, true, false] },
  { b: 'Submit for review', s: "Your files and a note go to the project's reviewers.", status: 'Submitted', tone: 'sub', line: '2 files · 6 h logged', items: [true, true, true] },
  { b: 'Approved or revised', s: 'Approved work is done; a revision says exactly what to change.', status: 'Approved', tone: 'done', line: 'Approved by the reviewer', items: [true, true, true] },
];
function Tour() {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (hold || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return undefined;
    const t = setTimeout(() => setI((x) => (x + 1) % TOUR.length), 3600);
    return () => clearTimeout(t);
  }, [i, hold]);
  const st = TOUR[i];
  return (
    <section className="cc-tour" aria-label="What Command Console does" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
      <span className="cc-depth" aria-hidden="true">›_</span>
      <div className="cc-side-in">
        <h2>Every task, from brief to approved.</h2>
        <div className="cc-win" aria-hidden="true">
          <div className="cc-win-bar"><i /><i /><i /><span>Module 4 lab set</span></div>
          <div className="cc-win-b" key={i}>
            <div className="cc-win-top"><span className="mono">CC-104</span><span className={`cc-win-st ${st.tone}`}>{st.status}</span></div>
            <b className="cc-win-t">Module 4 lab set</b>
            <span className="cc-win-l">{st.line}</span>
            <ul>{['Outline', 'Draft the labs', 'Solutions'].map((x, k) => <li key={x} className={st.items[k] ? 'on' : ''}><i />{x}</li>)}</ul>
          </div>
        </div>
        <ol className="cc-flow">
          {TOUR.map((x, k) => (
            <li key={x.b} className={k === i ? 'on' : ''}><button type="button" onClick={() => setI(k)}><b>{x.b}</b><span>{x.s}</span></button></li>
          ))}
        </ol>
      </div>
    </section>
  );
}

