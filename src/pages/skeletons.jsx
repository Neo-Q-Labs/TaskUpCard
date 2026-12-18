/* Every page's loading shape, in one place (QLabs v4 §25): the same blocks, in the same order,
   at the loaded heights — a band of tiles, the board, the table, the task page. */
import { Skel, SkelCards, SkelTable } from '../kit/ui.jsx';

const Band = ({ n = 4 }) => (
  <section className={`sv-band c${n}`} aria-hidden="true">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="n-card sv-tile cc-skel-tile"><Skel w="45%" h={10} /><Skel w={56} h={30} style={{ marginTop: 14 }} /><Skel w="70%" h={10} style={{ marginTop: 12 }} /></div>
    ))}
  </section>
);

/* Today and the Inbox: the band, the Needs-you list, then (Today) the week by person */
export const HomeSkel = ({ tiles = 4, lanes = false }) => (
  <div role="status" aria-label="Loading" className="cc-stack">
    <Band n={tiles} />
    <div className="n-card cc-skel-list">{Array.from({ length: 4 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={58} h={12} /><Skel w="46%" h={12} /><Skel w={70} h={18} r={9} /></div>)}</div>
    {lanes && <div className="n-card cc-skel-list">{Array.from({ length: 2 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={140} h={12} /><Skel w="70%" h={36} r={8} /></div>)}</div>}
  </div>
);

export const BoardSkel = () => (
  <div className="cc-board" role="status" aria-label="Loading the board">
    {Array.from({ length: 5 }, (_, c) => (
      <section key={c} className="cc-col" aria-hidden="true">
        <header className="cc-col-h"><Skel w={90} h={11} /></header>
        <div className="cc-col-b">{Array.from({ length: 3 - (c % 2) }, (_, i) => <div key={i} className="cc-tcard"><Skel w={52} h={10} /><Skel w="86%" h={13} style={{ marginTop: 8 }} /><Skel w="54%" h={10} style={{ marginTop: 10 }} /></div>)}</div>
      </section>
    ))}
  </div>
);

export const TableSkel = () => <SkelTable rows={8} cols={7} />;

export const CalendarSkel = () => (
  <div className="n-card cc-cal" role="status" aria-label="Loading the calendar">
    <div className="cc-cal-grid">{Array.from({ length: 35 }, (_, i) => <div key={i} className="cc-cal-d"><Skel w={18} h={10} /></div>)}</div>
  </div>
);

export const TaskSkel = () => (
  <div role="status" aria-label="Loading the task" className="cc-stack">
    <div className="cc-task-head"><Skel w={70} h={12} /><Skel w="48%" h={24} style={{ marginTop: 10 }} /><Skel w="62%" h={14} style={{ marginTop: 14 }} /></div>
    <div className="cc-pair">
      <div className="n-card"><Skel w={110} h={11} /><Skel w="92%" h={12} style={{ marginTop: 14 }} /><Skel w="80%" h={12} style={{ marginTop: 8 }} /><Skel w="66%" h={12} style={{ marginTop: 8 }} /></div>
      <div className="n-card"><Skel w={110} h={11} /><Skel w="70%" h={12} style={{ marginTop: 14 }} /><Skel w="60%" h={12} style={{ marginTop: 8 }} /></div>
    </div>
    <div className="n-card"><Skel w={120} h={11} /><Skel w="96%" h={52} style={{ marginTop: 14 }} /></div>
  </div>
);

export const InboxSkel = () => (
  <div className="n-card cc-skel-list" role="status" aria-label="Loading your inbox">
    {Array.from({ length: 6 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={28} h={28} r={8} /><Skel w="58%" h={12} /><Skel w={64} h={10} /></div>)}
  </div>
);

export const PeopleSkel = ({ view }) => (view === 'table' ? <SkelTable rows={6} cols={5} /> : <SkelCards n={6} lines={3} />);
export const ProjectsSkel = () => <SkelCards n={6} lines={3} />;

/* Hours (Phase 4): the week bar, the person × day grid, then the tasks against their estimates */
export const HoursSkel = () => (
  <div role="status" aria-label="Loading the hours" className="cc-stack">
    <div className="n-card"><div className="cc-wk-grid-skel">{Array.from({ length: 4 }, (_, r) => <div key={r} className="cc-skel-row"><Skel w={140} h={12} />{Array.from({ length: 7 }, (__, c) => <Skel key={c} w={34} h={12} />)}<Skel w={44} h={12} /></div>)}</div></div>
    <div className="n-card cc-skel-list">{Array.from({ length: 3 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={58} h={12} /><Skel w="40%" h={12} /><Skel w={60} h={12} /><Skel w={60} h={12} /></div>)}</div>
  </div>
);

/* Reports (Phase 5): the band, the weekly columns, the two half cards, the ranking — or the table */
export const ReportsSkel = ({ table = false }) => (table ? <SkelTable rows={8} cols={8} /> : (
  <div role="status" aria-label="Loading the reports" className="cc-stack">
    <Band n={4} />
    <div className="n-card"><Skel w={150} h={11} /><div className="cc-skel-cols">{Array.from({ length: 12 }, (_, i) => <Skel key={i} w="100%" h={40 + ((i * 37) % 120)} r={6} />)}</div></div>
    <div className="cc-pair">
      <div className="n-card"><Skel w={190} h={11} /><div className="cc-skel-cols short">{Array.from({ length: 6 }, (_, i) => <Skel key={i} w="100%" h={30 + ((i * 53) % 110)} r={6} />)}</div></div>
      <div className="n-card cc-skel-donut"><Skel w={150} h={11} /><Skel w={150} h={150} r={999} style={{ margin: '24px auto 10px' }} /></div>
    </div>
    <div className="n-card cc-skel-list">{Array.from({ length: 4 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={140} h={12} /><Skel w="50%" h={10} /><Skel w={36} h={12} /></div>)}</div>
  </div>
));

/* A freelancer's home (Phase 5): five tiles, the due list, two half cards */
export const MyHomeSkel = () => (
  <div role="status" aria-label="Loading your work" className="cc-stack">
    <Band n={5} />
    <div className="n-card cc-skel-list">{Array.from({ length: 4 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={58} h={12} /><Skel w="46%" h={12} /><Skel w={70} h={18} r={9} /></div>)}</div>
    <div className="cc-pair">
      {[0, 1].map((c) => <div key={c} className="n-card cc-skel-list">{Array.from({ length: 2 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={58} h={12} /><Skel w="60%" h={12} /></div>)}</div>)}
    </div>
  </div>
);

/* Settings → Import (Phase 6): the band, the projects table, the people table */
export const ImportSkel = () => (
  <div role="status" aria-label="Checking the export" className="cc-stack">
    <Band n={4} />
    {[3, 5].map((rows, k) => (
      <div key={k} className="n-card cc-skel-list"><Skel w={120} h={11} />{Array.from({ length: rows }, (_, i) => <div key={i} className="cc-skel-row"><Skel w="26%" h={12} /><Skel w={40} h={12} /><Skel w="34%" h={30} r={9} /><Skel w={84} h={18} r={9} /></div>)}</div>
    ))}
  </div>
);

/* the journey: its band of six, then the timeline's card (lane headers on the left) */
export const JourneySkel = () => (
  <div role="status" aria-label="Loading" className="cc-stack">
    <Band n={6} />
    <div className="n-card cc-skel-list">{Array.from({ length: 6 }, (_, i) => <div key={i} className="cc-skel-row"><Skel w={150} h={14} /><Skel w={`${40 + ((i * 17) % 45)}%`} h={20} r={6} /></div>)}</div>
  </div>
);
