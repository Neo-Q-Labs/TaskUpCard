/* Home (Phase 1, 8 Dec 2026). A freelancer sees their own profile — what they are on file as,
   and their contract window — and what is coming. Managers and admins see where people and
   projects stand, with the way in to each. Honest: no figures that do not exist yet. */
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { api } from '../api.js';
import { Badge, I, Skel } from '../kit/ui.jsx';
import { ACCESS, dayText, initialsOf } from '../parts.jsx';

const COMING = {
  freelancer: [
    ['Phase 2', 'Your tasks', 'Everything assigned to you — what to make, for which project, by when.'],
    ['Phase 3', 'Submit for review', 'Send your files and a note; see what the reviewers say.'],
    ['Phase 4', 'Hours and files', 'Log your time and keep every deliverable with its task.'],
  ],
  manager: [
    ['Phase 2', 'Tasks', 'Assign, track and move work on a board, a table or a calendar.'],
    ['Phase 3', 'Review queue', 'Approve or send back submissions — one at a time or in bulk.'],
    ['Phase 4', 'Hours and files', 'Each freelancer’s week, and every deliverable kept with its task.'],
  ],
  admin: [
    ['Phase 2', 'Tasks', 'Assign, track and move work on a board, a table or a calendar.'],
    ['Phase 3', 'Review queue', 'Everything submitted, oldest first.'],
    ['Phase 5', 'Reports and settings', 'Throughput, time in review, on-time delivery — and the console’s own rules.'],
  ],
};
const ROLE_WORD = { admin: 'Admin', manager: 'Manager', freelancer: 'Freelancer' };

function Profile() {
  const [p, setP] = useState(undefined);
  useEffect(() => { api('/console/me/profile').then((d) => setP(d.person)).catch(() => setP(null)); }, []);
  if (p === undefined) return <div className="n-card cc-me"><Skel w="40%" h={18} /><Skel w="70%" h={12} style={{ marginTop: 12 }} /><Skel w="55%" h={12} style={{ marginTop: 8 }} /></div>;
  if (!p) return null;
  const c = p.contract || {};
  const window = c.from || c.to ? `${dayText(c.from) || '…'} → ${dayText(c.to) || '…'}` : '';
  return (
    <section className="n-card cc-me" aria-label="Your profile">
      <header>
        <span className="cc-av lg">{initialsOf(p.name)}</span>
        <span className="cc-pcard-t"><b>{p.name}</b><small className="mono">{p.extId} · {p.email}</small></span>
        <Badge tone={ACCESS[p.access]?.tone || 'b-m'}>{ACCESS[p.access]?.label || p.access}</Badge>
      </header>
      <dl className="cc-facts">
        <dt>Track</dt><dd>{p.track || <span className="n-cs">not set</span>}</dd>
        <dt>Contract</dt><dd>{c.pay || window ? <span className="mono">{[c.pay && `${c.pay[0].toUpperCase()}${c.pay.slice(1)}`, window].filter(Boolean).join(' · ')}</span> : <span className="n-cs">not on file</span>}</dd>
        {p.agency ? <><dt>Agency</dt><dd>{p.agency}</dd></> : null}
      </dl>
      {(p.skills || []).length ? <div className="cc-chips">{p.skills.map((s) => <span key={s} className="cc-chip">{s}</span>)}</div> : null}
      <p className="n-cs">Something wrong here? Ask the project manager who invited you to correct it.</p>
    </section>
  );
}

export default function Home({ me }) {
  const role = me?.consoleRole;
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  const manages = role === 'admin' || role === 'manager';
  return (
    <div className="cc-page">
      <h1 className="cc-h1">Welcome, {first}</h1>
      <p className="cc-lead">{role === 'freelancer' ? 'This is where your work will live. Nothing has been assigned here yet.'
        : 'Onboard freelancers and link the projects their work belongs to. Tasks come next.'}</p>
      <div className="cc-who">
        <span>Signed in as <b>{me?.name}</b></span>
        <span>Role here <b>{ROLE_WORD[role] || '—'}</b></span>
      </div>
      {role === 'freelancer' && <Profile />}
      {manages && (
        <div className="cc-cards cc-ways" role="list">
          <NavLink to="/people" className="n-card cc-way" role="listitem">{I.alloc}<b>People</b><span>Onboard a freelancer, resend an invite, or take access away.</span></NavLink>
          <NavLink to="/projects" className="n-card cc-way" role="listitem">{I.programs}<b>Projects</b><span>Link a programme, an engagement or an internal code.</span></NavLink>
        </div>
      )}
      <div className="cc-sec">Coming next</div>
      <div className="cc-soon" role="list" aria-label="What is coming">
        {(COMING[role] || []).map(([phase, title, text]) => (
          <div key={title} className="n-card" role="listitem">
            <span className="cc-phase">Coming · {phase}</span>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
