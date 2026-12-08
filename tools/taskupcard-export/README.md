# TaskUpCard export

Reads the old TaskUpCard database and writes one file for **Command Console → Settings → Import**.

- It only reads: the session is set read-only and every query runs in a read-only transaction.
- It leaves out password hashes, verification and reset tokens, invitation codes, pay rates, phone numbers and bios.
- Notifications, activity logs, invitations and app settings are counted, not copied.
- Attachments are listed (name, size, type, storage key). Their bytes stay where they are.

## Run it

1. In Render, open the TaskUpCard service → **Environment** → copy the value of `DATABASE_URL`.
2. Create `source-url.txt` in this folder and paste that value on its own line. The file is ignored by git.
   Do not put it on the command line or in chat.
3. Run, from this folder:

   ```bash
   npm install
   npm run export
   ```

4. The file appears in `out/` (also ignored by git). It holds names and emails: keep it on your machine.
5. In Command Console, open **Settings → Import**, choose the file, check the dry run, decide what it asks, then **Move**.
6. Delete `source-url.txt` and the file in `out/` when you are done.

Running it again later is safe: the import adds only what is new (new tasks, and new comments and hours on any task) and never doubles anything. Changes made in TaskUpCard to a task that has already moved are not carried over.
