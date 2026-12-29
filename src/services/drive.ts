import { useEffect, useRef, useState } from "react";
import {
  db,
  meta,
  table,
  settings,
  uid,
  schema,
  type Row,
} from "../database/database";
import { encode } from "./export";
type FileInfo = {
  id: string;
  name: string;
  size: string;
  modifiedTime: string;
};
type Token = { access_token: string; error?: string; expires_in: number };
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (options: {
            client_id: string;
            scope: string;
            callback: (result: Token) => void;
            error_callback: () => void;
          }) => { requestAccessToken: (o: { prompt: string }) => void };
          revoke: (t: string, cb: () => void) => void;
        };
      };
    };
  }
}
const api = "https://www.googleapis.com/drive/v3/files";
const scope = "https://www.googleapis.com/auth/drive.appdata";
export function validate(data: unknown) {
  const { records } = schema.parse(data);
  if (new Set(records.map((r) => r.id)).size !== records.length)
    throw Error("Duplicate record identifiers");
  for (const { kind, f } of records) {
    if (
      ["Task", "Habit", "Activity", "Entry", "Template"].includes(kind) &&
      !f.title?.trim()
    )
      throw Error("Missing title");
    if (kind === "Template" && f.source) {
      const source = JSON.parse(f.source);
      if (
        !source ||
        typeof source !== "object" ||
        Object.values(source).some((v) => typeof v !== "string")
      )
        throw Error("Invalid template fields");
    }
    if (
      kind === "Template" &&
      (!["Habit", "Task", "Activity", "Entry"].includes(f.type) || !f.lines)
    )
      throw Error("Invalid template");
    if (
      (kind === "Sleep" && (!f.bed || !f.wake)) ||
      (kind === "Activity" && (!f.time || !(+f.duration > 0))) ||
      (kind === "Water" && !(+f.amount > 0))
    )
      throw Error("Invalid tracker data");
    if (
      Object.keys(f).some((k) =>
        ["__proto__", "prototype", "constructor"].includes(k),
      )
    )
      throw Error("Invalid field");
    for (const k of [
      "time",
      "start",
      "end",
      "bed",
      "wake",
      "to",
      "from",
      "remind",
    ])
      if (f[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f[k]))
        throw Error("Invalid time");
    if (
      kind === "Settings" &&
      (!f.wake ||
        !f.bed ||
        !(+f.goal > 0) ||
        !["7", "15", "30"].includes(f.retain) ||
        !["15", "30", "60", "360", "1440"].includes(f.frequency))
    )
      throw Error("Invalid preferences");
    if (f.interval && (!Number.isInteger(+f.interval) || +f.interval < 0))
      throw Error("Invalid interval");
  }
  return records;
}
export async function restore(data: unknown) {
  const incoming = validate(data);
  if (
    !confirm(
      "Replace current data with " +
        incoming.filter((r) => !r.deleted).length +
        " records? A local safety copy will be kept. Connected devices will sync this restore.",
    )
  )
    return;
  await db.transaction("rw", table, meta, async () => {
    const original = await table.toArray();
    await meta.put({ id: "safety", records: original });
    const map = new Map(original.map((r) => [r.id, { ...r, deleted: true }]));
    for (const r of incoming) map.set(r.id, r);
    await table.bulkPut(
      [...map.values()].map((r) => {
        const old = original.find((x) => x.id === r.id);
        return {
          ...r,
          parents: [
            ...new Set([
              ...r.parents,
              r.rev,
              ...(old ? [...old.parents, old.rev] : []),
            ]),
          ],
          rev: uid(),
          updated: Date.now(),
        };
      }),
    );
  });
}
function merge(local: Row[], remote: Row[]) {
  const map = new Map(local.map((r) => [r.id, r]));
  for (const r of remote) {
    const a = map.get(r.id);
    if (!a || r.parents.includes(a.rev)) {
      map.set(r.id, r);
      continue;
    }
    if (a.rev === r.rev || a.parents.includes(r.rev)) continue;
    let chosen = r;
    if (
      a.parents.length ||
      (!a.id.startsWith("starter:") && a.id !== "prefs")
    ) {
      const answer = prompt(
        "Conflict: " +
          (a.f.title || a.kind) +
          " · " +
          a.date +
          "\nLocal " +
          new Date(a.updated).toLocaleString() +
          (a.deleted ? " (deleted)" : "") +
          "\nDrive " +
          new Date(r.updated).toLocaleString() +
          (r.deleted ? " (deleted)" : "") +
          "\nType local or drive to choose. Cancel stops sync.",
      );
      if (answer !== "local" && answer !== "drive")
        throw Error("Sync paused: conflict unresolved");
      chosen = answer === "local" ? a : r;
    }
    map.set(r.id, {
      ...chosen,
      rev: uid(),
      updated: Date.now(),
      parents: [...new Set([...a.parents, ...r.parents, a.rev, r.rev])],
    });
  }
  return [...map.values()];
}
let token = sessionStorage.getItem("bloom-session") || "",
  expires = Number(sessionStorage.getItem("bloom-expiry"));
if (expires < Date.now()) {
  token = "";
  sessionStorage.removeItem("bloom-session");
}
async function request(url: string, options: RequestInit = {}) {
  if (!token || expires < Date.now())
    throw Error("Reconnect Google Drive to renew access.");
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + token },
  });
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "Drive access expired. Reconnect."
        : "Drive " +
            response.status +
            " · " +
            (await response.text()).slice(0, 180),
    );
  return response;
}
async function list() {
  const files: FileInfo[] = [];
  let cursor = "";
  do {
    const q = new URLSearchParams({
      spaces: "appDataFolder",
      q: "trashed = false",
      fields: "nextPageToken,files(id,name,size,modifiedTime)",
      pageSize: "1000",
    });
    if (cursor) q.set("pageToken", cursor);
    const data = await (await request(api + "?" + q)).json();
    files.push(...data.files);
    cursor = data.nextPageToken;
  } while (cursor);
  return files.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
}
async function write(name: string, body: string, file?: FileInfo) {
  const url = "https://www.googleapis.com/upload/drive/v3/files";
  if (file) {
    await request(url + "/" + file.id + "?uploadType=media", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    });
    return;
  }
  const boundary = uid();
  await request(url + "?uploadType=multipart", {
    method: "POST",
    headers: { "Content-Type": "multipart/related; boundary=" + boundary },
    body:
      "--" +
      boundary +
      "\r\nContent-Type: application/json\r\n\r\n" +
      JSON.stringify({ name, parents: ["appDataFolder"] }) +
      "\r\n--" +
      boundary +
      "\r\nContent-Type: application/json\r\n\r\n" +
      body +
      "\r\n--" +
      boundary +
      "--",
  });
}
const read = async (id: string) =>
  validate(await (await request(api + "/" + id + "?alt=media")).json());
const signature = (rows: Row[]) =>
  rows
    .map((r) => r.rev)
    .sort()
    .join();
const backups = (files: FileInfo[]) =>
  files.filter((f) => f.name.startsWith("backup-"));
export function useDrive(rows?: Row[]) {
  const [client, setClient] = useState<string>(
      import.meta.env.VITE_GOOGLE_CLIENT_ID || "",
    ),
    [connected, set] = useState(!!token),
    [error, fail] = useState(""),
    [busy, working] = useState(false),
    [files, show] = useState<FileInfo[]>([]),
    [status, update] = useState({
      sync: 0,
      backup: 0,
      signature: "",
      device: "",
    });
  const lock = useRef(false);
  useEffect(() => {
    meta.get("drive").then((v) => {
      if (v) {
        update(v);
        setClient(v.client || import.meta.env.VITE_GOOGLE_CLIENT_ID || "");
      }
    });
  }, []);
  async function connect() {
    if (!client) return fail("Enter a Google web OAuth client ID first.");
    try {
      if (!window.google)
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://accounts.google.com/gsi/client";
          s.onload = () => resolve();
          s.onerror = () => reject(Error("Could not load Google sign-in"));
          document.head.append(s);
        });
      window
        .google!.accounts.oauth2.initTokenClient({
          client_id: client,
          scope,
          error_callback: () => fail("Sign-in cancelled or blocked."),
          callback: (r) => {
            if (r.error) return fail(r.error);
            token = r.access_token;
            expires = Date.now() + r.expires_in * 1000;
            sessionStorage.setItem("bloom-session", token);
            sessionStorage.setItem("bloom-expiry", String(expires));
            set(true);
            void run();
          },
        })
        .requestAccessToken({ prompt: "select_account" });
    } catch (e) {
      fail(String(e));
    }
  }
  async function run(force = false) {
    if (lock.current || !token || !navigator.onLine) return;
    lock.current = true;
    working(true);
    fail("");
    try {
      const sync = async () => {
        const prev = await meta.get("drive"),
          device = prev?.device || uid(),
          name = "latest-" + device + ".json";
        const files = await list(),
          snapshot = await table.toArray();
        let merged = snapshot;
        // Each device owns one head; simultaneous writers cannot overwrite another device's changes.
        for (const file of files.filter((f) => f.name.startsWith("latest-")))
          merged = merge(merged, await read(file.id));
        await db.transaction("rw", table, async () => {
          if (signature(await table.toArray()) !== signature(snapshot))
            throw Error("Local edits pending. Retry sync.");
          if (signature(merged) !== signature(snapshot))
            await table.bulkPut(merged);
        });
        const body = encode(merged),
          own = files.find((f) => f.name === name);
        if (!own || prev?.signature !== signature(merged))
          await write(name, body, own);
        const p = settings(merged.filter((r) => !r.deleted));
        let history = backups(files),
          backup = Date.parse(history[0]?.modifiedTime) || 0;
        if (force || Date.now() - backup >= +p.frequency * 60000) {
          await write("backup-" + Date.now() + "-" + uid() + ".json", body);
          history = backups(await list());
          backup = Date.parse(history[0].modifiedTime);
          for (const old of history.slice(
            [7, 15, 30].includes(+p.retain) ? +p.retain : 7,
          ))
            await request(api + "/" + old.id, { method: "DELETE" });
          history = history.slice(0, +p.retain);
          await write(
            "manifest.json",
            JSON.stringify({ version: 2, history }),
            files.find((f) => f.name === "manifest.json"),
          );
        }
        const state = {
          id: "drive",
          device,
          client: client || prev?.client,
          backup,
          sync: Date.now(),
          signature: signature(merged),
        };
        await meta.put(state);
        update(state);
        show(history);
      };
      if (navigator.locks) await navigator.locks.request("bloom-drive", sync);
      else await sync();
    } catch (e) {
      fail(String(e));
      if (Date.now() >= expires || String(e).includes("expired")) set(false);
    } finally {
      working(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    if (!connected) return;
    const active = () => {
      if (!document.hidden) void run();
    };
    active();
    const timer = setInterval(active, 60000);
    window.addEventListener("focus", active);
    window.addEventListener("online", active);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", active);
      window.removeEventListener("online", active);
    };
  }, [connected, client]);
  useEffect(() => {
    if (connected && rows && signature(rows) !== status.signature) {
      const timer = setTimeout(() => run(), 2500);
      return () => clearTimeout(timer);
    }
  }, [rows, connected, status.signature]);
  return {
    connect,
    client,
    setClient,
    busy,
    connected,
    error,
    files,
    status,
    run,
    pending: signature(rows || []) !== status.signature,
    disconnect: () => {
      window.google?.accounts.oauth2.revoke(token, () => {});
      token = "";
      sessionStorage.removeItem("bloom-session");
      set(false);
      show([]);
    },
    recover: async (id: string) => {
      try {
        await restore({ version: 2, records: await read(id) });
      } catch (e) {
        fail(String(e));
      }
    },
  };
}
