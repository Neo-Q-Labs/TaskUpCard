/* Home — Phase 0 (8 Dec 2026). Nothing is built on top of the sign-in yet, so Home says honestly
   who you are here and what is coming for your role. No figures until there is data to show. */
const COMING = {
  freelancer: [
    ['Phase 2', 'Your tasks', 'Everything assigned to you — what to make, for which project, by when.'],
    ['Phase 3', 'Submit for review', 'Send your files and a note; see what the reviewers say.'],
    ['Phase 4', 'Hours and files', 'Log your time and keep every deliverable with its task.'],
  ],
  manager: [
    ['Phase 1', 'People and projects', 'Onboard freelancers and link projects to the work they belong to.'],
    ['Phase 2', 'Tasks', 'Assign, track and move work on a board, a table or a calendar.'],
    ['Phase 3', 'Review queue', 'Approve or send back submissions — one at a time or in bulk.'],
  ],
  admin: [
    ['Phase 1', 'People and projects', 'Onboard freelancers and link projects to the work they belong to.'],
    ['Phase 3', 'Review queue', 'Everything submitted, oldest first.'],
    ['Phase 5', 'Reports and settings', 'Throughput, time in review, on-time delivery — and the console’s own rules.'],
  ],
};
const ROLE_WORD = { admin: 'Admin', manager: 'Manager', freelancer: 'Freelancer' };
const LEAD = {
  freelancer: 'This is where your tasks will live. Nothing has been assigned here yet.',
  manager: 'This is where you will hand work to freelancers and review it. No projects are set up yet.',
  admin: 'You run Command Console. No projects or freelancers are set up yet.',
};

export default function Home({ me }) {
  const role = me?.consoleRole;
  const first = String(me?.name || '').split(/\s+/)[0] || 'there';
  return (
    <div className="cc-page">
      <h1 className="cc-h1">Welcome, {first}</h1>
      <p className="cc-lead">{LEAD[role] || ''}</p>
      <div className="cc-who">
        <span>Signed in as <b>{me?.name}</b></span>
        <span>Role here <b>{ROLE_WORD[role] || '—'}</b></span>
        {me?.extTrainer ? <span>Profile <b className="mono">{me.extTrainer.extId}</b>{me.extTrainer.track ? ` · ${me.extTrainer.track}` : ''}</span> : null}
      </div>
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
