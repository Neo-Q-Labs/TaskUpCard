/* Files on a task (Phase 4). The bytes go to the task's own storage folder through the server;
   the console only lists them and hands out a short-lived link when someone opens one. If the
   server may not write to storage, the section says so ONCE and offers no upload — nobody picks a
   file only to be refused. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, openFile, uploadFile } from './api.js';
import { Badge, Empty, I, Modal, useToast } from './kit/ui.jsx';
import { initialsOf, useUndo } from './parts.jsx';

/* storage status, read once per session */
let statusP = null;
export const storageStatus = (fresh = false) => {
  if (!statusP || fresh) statusP = api('/console/files/status').catch(() => ({ writable: false, reason: '', limits: null }));
  return statusP;
};
export function useStorage() {
  const [st, setSt] = useState(null);
  useEffect(() => { let live = true; storageStatus().then((x) => live && setSt(x)); return () => { live = false; }; }, []);
  return st;
}

/* the server's reason, as the end of a sentence: lower-case start, no closing full stop */
const reasonText = (r) => { const x = String(r || 'storage is not available').trim().replace(/\.+$/, ''); return x.charAt(0).toLowerCase() + x.slice(1); };
export const sizeText = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(b >= 10485760 ? 0 : 1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`);
const extOf = (n) => String(n || '').split('.').pop().toLowerCase();
const when = (d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

/* Checks the server would make, said before anything is sent. */
function precheck(files, lim) {
  if (!lim) return [];
  const why = [];
  if (files.length > lim.maxCount) why.push(`Up to ${lim.maxCount} files at a time.`);
  for (const f of files) {
    if (!lim.types.includes(extOf(f.name))) why.push(`${f.name}: .${extOf(f.name)} files are not allowed`);
    else if (f.size > lim.maxMb * 1048576) why.push(`${f.name}: larger than ${lim.maxMb} MB`);
    else if (!f.size) why.push(`${f.name}: the file is empty`);
  }
  return why;
}

/* An upload queue with progress per file; one request per file, so one refusal names its file. */
export function useUploads(taskId, onDone) {
  const toast = useToast();
  const [queue, setQueue] = useState([]);   // { key, name, size, pct, state: 'up'|'done'|'bad', why }
  const busy = queue.some((q) => q.state === 'up');
  const send = useCallback(async (list, lim) => {
    const files = [...list];
    const why = precheck(files, lim);
    if (why.length) { toast(why.join(' · '), { tone: 'error' }); return []; }
    const items = files.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, size: f.size, pct: 0, state: 'up', why: '' }));
    setQueue((q) => [...q.filter((x) => x.state === 'up'), ...items]);
    const made = [];
    for (let i = 0; i < files.length; i += 1) {
      const k = items[i].key;
      try {
        const r = await uploadFile(taskId, files[i], (pct) => setQueue((q) => q.map((x) => (x.key === k ? { ...x, pct } : x))));
        made.push(...(r?.files || []));
        setQueue((q) => q.map((x) => (x.key === k ? { ...x, pct: 100, state: 'done' } : x)));
      } catch (e) {
        const w = e.data?.code === 'CONSOLE_FILES_OFF' ? (e.data.why || e.message) : (e.data?.errors?.join(' · ') || e.message);
        setQueue((q) => q.map((x) => (x.key === k ? { ...x, state: 'bad', why: w } : x)));
        if (e.data?.code === 'CONSOLE_FILES_OFF') { storageStatus(true); break; }
      }
    }
    if (made.length) { toast(`${made.length} file${made.length === 1 ? '' : 's'} added`, { tone: 'success' }); onDone?.(made); }
    setTimeout(() => setQueue((q) => q.filter((x) => x.state !== 'done')), 2500);
    return made;
  }, [taskId, onDone, toast]);
  return { queue, busy, send, clearBad: () => setQueue((q) => q.filter((x) => x.state !== 'bad')) };
}

export function UploadQueue({ queue, onClear }) {
  if (!queue.length) return null;
  return (
    <ul className="cc-upq" aria-live="polite">
      {queue.map((q) => (
        <li key={q.key} className={q.state}>
          <span className="cc-upq-n">{I.doc}<b>{q.name}</b><span className="mono n-cs">{sizeText(q.size)}</span></span>
          {q.state === 'up' && <span className="cc-upq-bar" role="progressbar" aria-valuenow={q.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${q.name}`}><i style={{ width: `${q.pct}%` }} /></span>}
          {q.state === 'up' && <span className="mono n-cs">{q.pct}%</span>}
          {q.state === 'done' && <Badge tone="b-g">Added</Badge>}
          {q.state === 'bad' && <span className="cc-upq-why">{q.why}</span>}
        </li>
      ))}
      {queue.some((q) => q.state === 'bad') && <li className="cc-upq-clr"><button type="button" className="n-xs" onClick={onClear}>Clear</button></li>}
    </ul>
  );
}

/* A drop zone with a picker behind it. */
export function DropZone({ onFiles, disabled, lim, compact = false }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div className={`cc-drop${over ? ' over' : ''}${compact ? ' compact' : ''}${disabled ? ' off' : ''}`}
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled && e.dataTransfer.files?.length) onFiles(e.dataTransfer.files); }}>
      <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ''; }} />
      <span className="cc-drop-ic">{I.upload || I.doc}</span>
      <span className="cc-drop-t">Drop files here or <button type="button" className="cc-linkbtn" onClick={() => input.current?.click()} disabled={disabled}>choose files</button></span>
      {lim && !compact && <span className="n-cs cc-drop-sub">Up to {lim.maxCount} at a time, {lim.maxMb} MB each</span>}
    </div>
  );
}

function FileRow({ f, me, manages, onRemove, onDelete }) {
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const open = async () => { if (opening) return; setOpening(true); try { await openFile(f.id); } catch (e) { toast(e.message, { tone: 'error' }); } setOpening(false); };
  const mine = f.by?.id === me.employeeId;
  return (
    <li>
      <span className="cc-file-ic">{I.doc}</span>
      <span className="cc-file-t">
        <button type="button" className="cc-linkbtn" onClick={open} disabled={opening} title="Open (a link that lasts about an hour)">{f.name}</button>
        <small><span className="cc-av xs">{initialsOf(f.by?.name)}</span>{f.by?.name} · <span className="mono">{sizeText(f.size)} · {when(f.at)}</span></small>
      </span>
      {f.round ? <Badge tone="b-c">Round {f.round}</Badge> : f.commentId ? <Badge tone="b-m">Comment</Badge> : null}
      <span className="cc-file-acts">
        <button type="button" className="n-xs ico mute" title="Download" aria-label={`Download ${f.name}`} onClick={open} disabled={opening}>{I.download || I.ext}</button>
        {(manages || mine) && <button type="button" className="n-xs ico mute" title="Remove from the list (storage keeps it)" aria-label={`Remove ${f.name}`} onClick={() => onRemove(f)}>{I.close}</button>}
        {me.consoleRole === 'admin' && <button type="button" className="n-xs ico danger" title="Delete from storage too" aria-label={`Delete ${f.name} from storage`} onClick={() => onDelete(f)}>{I.trash}</button>}
      </span>
    </li>
  );
}

/* The task page's Files section. */
export function FilesSection({ d, me, reload }) {
  const toast = useToast();
  const offerUndo = useUndo();
  const st = useStorage();
  const t = d.task;
  const files = d.files || [];
  const manages = me.consoleRole === 'admin' || me.consoleRole === 'manager';
  const { queue, busy, send, clearBad } = useUploads(t.id, reload);
  const [del, setDel] = useState(null);
  const [working, setWorking] = useState(false);
  const remove = async (f, hard = false) => {
    if (working) return;
    setWorking(true);
    try {
      const r = await api(`/console/files/${f.id}/remove`, { method: 'POST', body: { hard } });
      toast(hard ? `${f.name} deleted from storage` : `${f.name} removed`, { tone: 'success' });
      if (!hard && r.__undo) offerUndo(r, `${f.name} removed`);
      setDel(null); await reload();
    } catch (e) { toast(e.message, { tone: 'error' }); }
    setWorking(false);
  };
  const canUp = d.can?.upload;
  return (
    <section className="n-card cc-files" aria-label="Files">
      <div className="cc-sec">Files{files.length ? <span className="mono n-cs"> · {files.length}</span> : null}</div>
      {canUp && st && !st.writable && <p className="cc-note-box">{I.alert}<span>Files can’t be added right now: {reasonText(st.reason)}.</span></p>}
      {canUp && st?.writable && <DropZone onFiles={(fl) => send(fl, st.limits)} disabled={busy} lim={st.limits} />}
      <UploadQueue queue={queue} onClear={clearBad} />
      {files.length ? (
        <ul className="cc-filelist">
          {files.map((f) => <FileRow key={f.id} f={f} me={me} manages={manages} onRemove={(x) => remove(x)} onDelete={setDel} />)}
        </ul>
      ) : (canUp && st?.writable ? null : <Empty icon={I.doc} title="No files yet" hint={canUp ? 'Add the brief, drafts or the finished work here — or with a submission.' : ''} />)}
      {del && (
        <Modal eyebrow={t.code} title={`Delete ${del.name} from storage?`} size="sm" danger onClose={() => setDel(null)} onConfirm={() => remove(del, true)} saving={working}
          confirmLabel={working ? 'Deleting…' : 'Delete for good'}>
          <p className="n-cs">It is removed here and deleted from the task’s storage folder. This cannot be undone — removing it from the list (×) keeps the stored copy.</p>
        </Modal>
      )}
    </section>
  );
}

/* Pick files for a submission or a comment: this task's loose files you may use, plus new uploads
   (which land on the task first, then go with the round or comment). */
export function FilePicker({ task, me, value, onChange, files: given }) {
  const st = useStorage();
  const [files, setFiles] = useState(given || []);
  useEffect(() => { if (given) setFiles(given); }, [given]);
  const manages = me.consoleRole === 'admin' || me.consoleRole === 'manager';
  const loose = files.filter((f) => !f.submissionId && !f.commentId && (manages || f.by?.id === me.employeeId));
  const { queue, busy, send, clearBad } = useUploads(task.id, (made) => {
    setFiles((x) => [...made, ...x]);
    onChange([...new Set([...value, ...made.map((m) => m.id)])]);
  });
  const flip = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="cc-fpick">
      {st && !st.writable ? <p className="n-cs">Files can’t be added right now: {reasonText(st.reason)}. Say where the work is in your note.</p> : (
        <>
          {loose.length > 0 && (
            <ul className="cc-fpick-l">
              {loose.map((f) => (
                <li key={f.id}><label><input type="checkbox" className="n-cbx" checked={value.includes(f.id)} onChange={() => flip(f.id)} /><span>{f.name}</span><span className="mono n-cs">{sizeText(f.size)}</span></label></li>
              ))}
            </ul>
          )}
          <DropZone onFiles={(fl) => send(fl, st?.limits)} disabled={busy || !st} lim={st?.limits} compact />
          <UploadQueue queue={queue} onClear={clearBad} />
          {value.length > 0 && <p className="n-cs mono">{value.length} file{value.length === 1 ? '' : 's'} picked</p>}
        </>
      )}
    </div>
  );
}
