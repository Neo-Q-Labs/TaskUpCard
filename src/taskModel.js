/* What a task can be and who may move it — the screen's copy of the server's rules
   (services/console/tasks.js), used only to offer the right moves. The server decides. */
export const STATUS = [
  { value: 'open', label: 'Open', tone: 'b-m' },
  { value: 'in_progress', label: 'In progress', tone: 'b-c' },
  { value: 'submitted', label: 'In review', tone: 'b-y' },
  { value: 'revision', label: 'Revision needed', tone: 'b-o' },
  { value: 'completed', label: 'Completed', tone: 'b-g' },
  { value: 'cancelled', label: 'Cancelled', tone: 'b-m' },
];
export const STATUS_OF = Object.fromEntries(STATUS.map((s) => [s.value, s]));
export const PRIORITY = [
  { value: 'urgent', label: 'Urgent', tone: 'b-r' },
  { value: 'high', label: 'High', tone: 'b-o' },
  { value: 'normal', label: 'Normal', tone: 'b-m' },
  { value: 'low', label: 'Low', tone: 'b-m' },
];
export const PRIORITY_OF = Object.fromEntries(PRIORITY.map((p) => [p.value, p]));
export const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };

/* why a move is not allowed, or '' — mirrors canMove on the server */
export function moveRefusal(role, me, task, to) {
  const from = task.status;
  if (from === to) return '';
  /* in and out of review only through the review record (Phase 3) */
  if (from === 'submitted') return 'Waiting for review — approve it or send it back (or withdraw the submission) first.';
  if (to === 'submitted') {
    if (role === 'freelancer' && from === 'in_progress' && (task.assignees || []).some((a) => a.id === me)) return '';
    return role === 'freelancer' ? 'Start the task first, then submit it.' : 'Only the freelancer on the task submits it, with a note.';
  }
  if (role === 'admin' || role === 'manager') return '';
  if (role === 'freelancer') {
    if (!(task.assignees || []).some((a) => a.id === me)) return 'Only the people assigned can move it.';
    if (to === 'in_progress' && (from === 'open' || from === 'revision')) return '';
    return `You can start an open task or pick one back up after a revision.`;
  }
  return 'You cannot move tasks.';
}

export const todayIso = () => {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* "10 Dec" (or "10 Dec 2027" outside this year); blank stays blank */
export const shortDay = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MON[m - 1]}${y !== new Date().getFullYear() ? ` ${y}` : ''}`;
};
/* "due in 2 days" / "due today" / "3 days late" */
export const dueWord = (iso, status) => {
  if (!iso) return '';
  if (status === 'completed' || status === 'cancelled') return `due ${shortDay(iso)}`;
  const days = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${todayIso()}T00:00:00Z`)) / 86400000);
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  if (days > 1) return `due in ${days} days`;
  return `${-days} day${days === -1 ? '' : 's'} late`;
};
