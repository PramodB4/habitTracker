import { useState } from "react";
import { settings, meta, type Row } from "../database/database";
import { download, workbook } from "../services/export";
import { restore, type useDrive } from "../services/drive";
export default function Backup({
  rows,
  drive: b,
}: {
  rows: Row[];
  drive: ReturnType<typeof useDrive>;
}) {
  const [history, toggle] = useState(false),
    p = settings(rows.filter((r) => !r.deleted));
  const stamp = (t: number) => (t ? new Date(t).toLocaleString() : "Never");
  return (
    <>
      <section className="card">
        <h2>Data & storage</h2>
        <p>
          IndexedDB · {rows.filter((r) => !r.deleted).length} records ·{" "}
          {(new Blob([JSON.stringify(rows)]).size / 1024).toFixed(1)} KB
        </p>
        <footer>
          <button onClick={() => download(rows)}>Download local backup</button>
          <button onClick={() => workbook(rows)}>Excel workbook</button>
          <button
            onClick={async () => {
              const s = await meta.get("safety");
              if (s) download(s.records);
              else alert("No restore has been made.");
            }}
          >
            Safety copy
          </button>
        </footer>
        <label>
          Import JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                try {
                  await restore(JSON.parse(await file.text()));
                } catch (e) {
                  alert("Invalid backup: " + String(e).slice(0, 200));
                }
            }}
          />
        </label>
        <footer>
          <button
            onClick={() => {
              if (
                prompt(
                  "Type RESET to clear records on this device and sync deletions to Drive.",
                ) === "RESET"
              )
                restore({ version: 2, records: [] });
            }}
          >
            Reset application data
          </button>
        </footer>
      </section>
      <section className="card">
        <h2>Google Drive</h2>
        <p>
          {b.connected ? "Connected" : "Disconnected"} ·{" "}
          {navigator.onLine ? "Online" : "Offline"} ·{" "}
          {b.pending ? "Local changes pending" : "Up to date"}
        </p>
        {!b.connected && (
          <label>
            Google OAuth web client ID
            <input
              value={b.client}
              onChange={(e) => b.setClient(e.target.value.trim())}
              placeholder="…apps.googleusercontent.com"
            />
          </label>
        )}
        <p>
          Enable the Drive API and register {location.origin} as a JavaScript
          origin. Use the same client and account on each device. Connecting
          syncs all records, including your journal, to private app storage.
          Access lasts for this authorised session. Reconnect after closing or
          expiration.
        </p>
        <p>
          Last sync: {stamp(b.status.sync)}
          <br />
          Last backup: {stamp(b.status.backup)}
          <br />
          Next:{" "}
          {b.status.backup
            ? stamp(b.status.backup + +p.frequency * 60000)
            : "On connection"}{" "}
          · Keep {p.retain} backups
        </p>
        <p>
          Sync and backups run while open, online and authorised. Overdue
          backups run on reconnection.
        </p>
        {b.error && <p role="alert">{b.error}</p>}
        {b.busy ? (
          <p>Synchronising…</p>
        ) : (
          <footer>
            {b.connected ? (
              <>
                <button onClick={() => b.run()}>Sync now</button>
                <button onClick={() => b.run(true)}>Back up now</button>
                <button onClick={() => toggle(!history)}>Backup history</button>
                <button onClick={b.disconnect}>Disconnect</button>
              </>
            ) : (
              <button className="primary" onClick={b.connect}>
                Connect Google Drive
              </button>
            )}
          </footer>
        )}
        {history &&
          b.files.map((f) => (
            <div className="line" key={f.id}>
              {new Date(f.modifiedTime).toLocaleString()} ·{" "}
              {Math.ceil(+f.size / 1024)} KB
              <button disabled={b.busy} onClick={() => b.recover(f.id)}>
                Restore
              </button>
            </div>
          ))}
      </section>
    </>
  );
}
