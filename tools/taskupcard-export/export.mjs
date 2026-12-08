#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════════════════════════
   TaskUpCard → Command Console: the export (Phase 6).

   Reads the old TaskUpCard database and writes ONE file for Command Console's import
   (Settings → Import). It only reads:
     · the session is set read-only before anything else, and every query runs inside a
       READ ONLY transaction — the database itself refuses a write;
     · only SELECTs are sent.

   Left out on purpose: password hashes, verification and reset tokens, invitation codes,
   pay rates, phone numbers, bios. Notifications, activity logs, invitations and app settings
   are counted, not copied — the console keeps its own.

   Attachments are LISTED (name, size, type, where they are stored); their bytes stay where
   they are. Moving the bytes is a separate step.

   WHERE THE DATABASE ADDRESS COMES FROM — never a command-line argument (it would sit in
   shell history), never printed:
     1. the environment variable TASKUPCARD_DATABASE_URL, or
     2. a file named source-url.txt next to this script (ignored by git).

   Run:  npm install && npm run export        → out/taskupcard-export-<date>.json
   ══════════════════════════════════════════════════════════════════════════════ */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(here, 'source-url.txt');

function sourceUrl() {
  const env = String(process.env.TASKUPCARD_DATABASE_URL || '').trim();
  if (env) return env;
  if (fs.existsSync(FILE)) {
    const v = fs.readFileSync(FILE, 'utf8').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
    if (v) return v.replace(/^DATABASE_URL\s*=\s*/, '').replace(/^["']|["']$/g, '');
  }
  return '';
}

const url = sourceUrl();
if (!url) {
  console.error('No database address. Put the DATABASE_URL value into source-url.txt next to this script (or set TASKUPCARD_DATABASE_URL), then run again.');
  process.exit(2);
}
let host = '';
try { host = new URL(url).hostname; } catch {
  console.error('The database address in source-url.txt is not a postgres:// address.');
  process.exit(2);
}
const local = ['localhost', '127.0.0.1', '::1'].includes(host);
/* Neon and other hosted Postgres carry publicly trusted certificates: verify them. */
/* sslmode in the address would override the setting below, so it is taken out and TLS is set here */
const conn = new URL(url);
conn.searchParams.delete('sslmode');
const client = new pg.Client({ connectionString: conn.toString(), ssl: local ? false : { rejectUnauthorized: true }, statement_timeout: 120000 });

const num = (v) => (v == null ? 0 : Number(v));
const iso = (v) => (v ? new Date(v).toISOString() : null);

async function main() {
  await client.connect();
  await client.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  await client.query('BEGIN TRANSACTION READ ONLY');
  const tables = new Set((await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")).rows.map((r) => r.table_name));
  const q = async (table, sql) => (tables.has(table) ? (await client.query(sql)).rows : []);
  const count = async (table) => (tables.has(table) ? Number((await client.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n) : 0);
  const missing = ['users', 'projects', 'tasks'].filter((t) => !tables.has(t));
  if (missing.length) throw new Error(`This does not look like a TaskUpCard database (no ${missing.join(', ')} table).`);

  const users = (await q('users', `SELECT u.id, r.name AS role, u.name, u.username, u.email, u.status, u.created_at
      FROM users u LEFT JOIN roles r ON r.id = u.role_id ORDER BY u.created_at`))
    .map((u) => ({ id: u.id, role: u.role || '', name: u.name, username: u.username, email: String(u.email || '').toLowerCase(), status: u.status, createdAt: iso(u.created_at) }));

  const projects = (await q('projects', `SELECT id, code, name, description, manager_id, status,
      to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date, created_by, created_at FROM projects ORDER BY created_at`))
    .map((p) => ({ id: p.id, code: p.code, name: p.name, description: p.description || '', managerId: p.manager_id, status: p.status, startDate: p.start_date, endDate: p.end_date, createdBy: p.created_by, createdAt: iso(p.created_at) }));

  const projectMembers = (await q('project_members', 'SELECT project_id, user_id, member_role FROM project_members'))
    .map((m) => ({ projectId: m.project_id, userId: m.user_id, memberRole: m.member_role }));

  const tasks = (await q('tasks', `SELECT id, task_code, project_id, creator_id, title, description, status, priority,
      to_char(assigned_date, 'YYYY-MM-DD') AS assigned_date, to_char(start_date, 'YYYY-MM-DD') AS start_date, due_date,
      estimated_hours, actual_hours, is_archived, position, completed_at, created_at, updated_at FROM tasks ORDER BY created_at`))
    .map((t) => ({ id: t.id, code: t.task_code, projectId: t.project_id, creatorId: t.creator_id, title: t.title, description: t.description || '',
      status: t.status, priority: t.priority, assignedDate: t.assigned_date, startDate: t.start_date, dueAt: iso(t.due_date),
      estimatedHours: num(t.estimated_hours), actualHours: num(t.actual_hours), archived: !!t.is_archived, position: Number(t.position) || 0,
      completedAt: iso(t.completed_at), createdAt: iso(t.created_at), updatedAt: iso(t.updated_at) }));

  const taskAssignees = (await q('task_assignees', 'SELECT task_id, user_id, assigned_at FROM task_assignees'))
    .map((a) => ({ taskId: a.task_id, userId: a.user_id, assignedAt: iso(a.assigned_at) }));

  const subtasks = (await q('subtasks', 'SELECT id, task_id, title, is_completed, assignee_id, due_date, position, updated_at FROM subtasks'))
    .map((s) => ({ id: s.id, taskId: s.task_id, title: s.title, done: !!s.is_completed, position: Number(s.position) || 0, updatedAt: iso(s.updated_at),
      hadAssignee: !!s.assignee_id, hadDue: !!s.due_date }));

  const checklists = (await q('task_checklists', 'SELECT id, task_id, title, position FROM task_checklists'))
    .map((c) => ({ id: c.id, taskId: c.task_id, title: c.title, position: Number(c.position) || 0 }));
  const checklistItems = (await q('task_checklist_items', 'SELECT id, checklist_id, label, is_checked, position, updated_at FROM task_checklist_items'))
    .map((i) => ({ id: i.id, checklistId: i.checklist_id, label: i.label, checked: !!i.is_checked, position: Number(i.position) || 0, updatedAt: iso(i.updated_at) }));

  const tags = (await q('tags', 'SELECT id, name FROM tags')).map((t) => ({ id: t.id, name: t.name }));
  const taskTags = (await q('task_tags', 'SELECT task_id, tag_id FROM task_tags')).map((t) => ({ taskId: t.task_id, tagId: t.tag_id }));
  const watchers = (await q('task_watchers', 'SELECT task_id, user_id FROM task_watchers')).map((w) => ({ taskId: w.task_id, userId: w.user_id }));

  const comments = (await q('task_comments', 'SELECT id, task_id, user_id, parent_id, body, mentions, is_edited, created_at, updated_at FROM task_comments ORDER BY created_at'))
    .map((c) => ({ id: c.id, taskId: c.task_id, userId: c.user_id, parentId: c.parent_id, body: c.body,
      mentions: Array.isArray(c.mentions) ? c.mentions : [], edited: !!c.is_edited, createdAt: iso(c.created_at), updatedAt: iso(c.updated_at) }));

  const fileRow = (on) => (a) => ({ id: a.id, on, taskId: a.task_id, commentId: a.comment_id || null, uploadedBy: a.uploaded_by, name: a.original_name,
    mime: a.mime_type, size: num(a.file_size), provider: a.storage_provider, key: a.storage_key, createdAt: iso(a.created_at) });
  const attachments = [
    ...(await q('task_attachments', 'SELECT * FROM task_attachments')).map(fileRow('task')),
    ...(await q('comment_attachments', `SELECT ca.*, c.task_id FROM comment_attachments ca JOIN task_comments c ON c.id = ca.comment_id`)).map(fileRow('comment')),
  ];

  const timeEntries = (await q('time_entries', `SELECT id, task_id, user_id, hours, description, to_char(logged_date, 'YYYY-MM-DD') AS logged_date, created_at FROM time_entries ORDER BY created_at`))
    .map((e) => ({ id: e.id, taskId: e.task_id, userId: e.user_id, hours: num(e.hours), description: e.description || '', date: e.logged_date, createdAt: iso(e.created_at) }));

  const skipped = {
    notifications: await count('notifications'),
    activityLogs: await count('activity_logs'),
    invitations: await count('invitations'),
    passwordResetTokens: await count('password_reset_tokens'),
    appSettings: await count('app_settings'),
  };
  await client.query('ROLLBACK');

  const out = {
    format: 'taskupcard-export', version: 1, exportedAt: new Date().toISOString(), source: { host },
    users, projects, projectMembers, tasks, taskAssignees, subtasks, checklists, checklistItems, tags, taskTags, watchers, comments, attachments, timeEntries, skipped,
  };
  const dir = path.join(here, 'out');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const file = path.join(dir, `taskupcard-export-${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify(out), { mode: 0o600 });
  const mb = (fs.statSync(file).size / 1048576).toFixed(2);
  console.log(`Read ${users.length} people, ${projects.length} projects, ${tasks.length} tasks, ${comments.length} comments, ${timeEntries.length} hours entries, ${attachments.length} attachments (listed, not copied).`);
  console.log(`Wrote ${path.relative(process.cwd(), file)} (${mb} MB). It holds names and emails — keep it on this machine and delete it after the import.`);
}

main().catch(async (e) => {
  /* never echo the address: pg's messages can carry the host, not the password; keep them short */
  console.error(`The export stopped: ${String(e.message || e).replace(url, '[address]')}`);
  try { await client.query('ROLLBACK'); } catch { /* ignore */ }
  process.exitCode = 1;
}).finally(() => client.end().catch(() => {}));
