import Dexie, { type Table } from "dexie";
import { z } from "zod";
export const kinds = [
  "Habit",
  "Task",
  "Activity",
  "Sleep",
  "Water",
  "Entry",
  "Check-in",
  "Template",
  "Settings",
  "Log",
  "History",
  "Delay",
  "Schedule",
  "State",
] as const;
export type Kind = (typeof kinds)[number];
export type Fields = Record<string, string>;
export const schema = z.object({
  version: z.literal(2),
  records: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.enum(kinds),
      date: z.iso.date(),
      created: z.number(),
      updated: z.number(),
      rev: z.string(),
      parents: z.array(z.string()),
      deleted: z.boolean(),
      f: z.record(z.string(), z.string()),
    }),
  ),
});
export type Row = z.infer<typeof schema>["records"][number];
export const db = new Dexie("Bloom");
db.version(1).stores({ records: "id,kind,date,updated", meta: "id" });
db.version(2)
  .stores({ records: "id,kind,date,updated,[kind+date]" })
  .upgrade((tx) =>
    tx
      .table("records")
      .toCollection()
      .modify((r) => {
        r.parents ??= [];
      }),
  );
export const table: Table<Row, string> = db.table("records");
export const meta = db.table("meta");
export const pad = (n: number) => String(n).padStart(2, "0");
export function day(d = new Date()) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}
export const local = (s: string) => new Date(s + "T12:00");
export function shift(s: string, n: number) {
  const d = local(s);
  d.setDate(d.getDate() + n);
  return day(d);
}
export const dates = (end: string, n: number) =>
  Array.from({ length: n }, (_, i) => shift(end, i - n + 1));
export const minutes = (s: string) =>
  Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
export const time = (m: number) =>
  pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60);
export const clock = (s: string) =>
  s
    ? new Date("2000-01-01T" + s).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
export const uid = () => crypto.randomUUID() as string;
export function row(kind: Kind, f: Fields, date = day(), id = uid()): Row {
  return {
    kind,
    f,
    date,
    id,
    created: Date.now(),
    updated: Date.now(),
    rev: uid(),
    parents: [],
    deleted: false,
  };
}
export async function save(...rows: Row[]) {
  await db.transaction("rw", table, async () => {
    for (const r of rows) {
      const old = await table.get(r.id);
      if (
        old &&
        !old.deleted &&
        old.rev !== r.rev &&
        r.kind !== "Log" &&
        r.kind !== "History"
      )
        throw Error("This item changed. Reopen it before editing.");
      await table.put({
        ...r,
        created: old?.created ?? r.created,
        updated: Date.now(),
        rev: uid(),
        parents: old ? [...old.parents, old.rev] : [],
      });
    }
  });
}
export const change = (r: Row, f: Fields) =>
  save({ ...r, f: { ...r.f, ...f } });
export const remove = (r: Row) => save({ ...r, deleted: true });
export const defaults: Fields = {
  name: "",
  wake: "07:00",
  bed: "23:00",
  start: "09:00",
  end: "17:00",
  goal: "2000",
  unit: "ml",
  duration: "30",
  target: "8",
  flex: "15",
  theme: "Automatic",
  motion: "Normal",
  interval: "0",
  from: "08:00",
  to: "21:00",
  frequency: "30",
  retain: "7",
  first: "Monday",
  notifications: "Off",
};
export function settings(records: Row[], date = day()) {
  return {
    ...defaults,
    ...records.find((r) => r.id === "prefs")?.f,
    ...records.find((r) => r.id === "schedule" + local(date).getDay())?.f,
  } as Fields;
}
export const week = (date: string, first = "Monday") =>
  shift(date, -((local(date).getDay() + (first === "Monday" ? 6 : 0)) % 7));
export function due(r: Row, d: string) {
  if (r.date > d || (r.f.status && r.f.status !== "Active")) return false;
  const w = local(d).getDay();
  switch (r.f.repeat) {
    case "Once":
      return r.date === d;
    case "Weekdays":
      return w > 0 && w < 6;
    case "Weekends":
      return w === 0 || w === 6;
    case "Selected days":
      return r.f.days?.includes(String(w));
    case "Weekly":
      return w === local(r.date).getDay();
    case "Interval":
      return (
        Math.round((+local(d) - +local(r.date)) / 86400000) %
          Number(r.f.every || 2) ===
        0
      );
    default:
      return true;
  }
}
export function history(r: Row, all: Row[], end = day()) {
  const hits = new Set(
    all
      .filter(
        (x) =>
          x.kind === "Log" &&
          x.f.link === r.id &&
          +x.f.amount >= Number(r.f.goal || 1),
      )
      .map((x) => x.date),
  );
  const quota = r.f.repeat === "Times per week",
    first = settings(all).first;
  const start = quota ? week(r.date, first) : r.date;
  const periods: boolean[] = [];
  for (let d = start; d <= end; d = shift(d, quota ? 7 : 1)) {
    if (quota)
      periods.push(
        dates(shift(d, 6), 7).filter((x) => hits.has(x)).length >= +r.f.times,
      );
    else if (due(r, d) || hits.has(d)) periods.push(hits.has(d));
  }
  let current = 0,
    best = 0;
  periods.forEach((v, i) => {
    if (v) current++;
    else if (i < periods.length - 1 || (!quota && !due(r, end))) current = 0;
    best = Math.max(best, current);
  });
  const rate = (n: number) => {
    const days = dates(end, n).filter((x) => due(r, x) || hits.has(x));
    if (!days.length) return "—";
    if (!quota)
      return (
        Math.round(
          (days.filter((x) => hits.has(x)).length / days.length) * 100,
        ) + "%"
      );
    let total = 0,
      count = 0;
    for (const w of new Set(days.map((x) => week(x, first)))) {
      const chunk = days.filter((x) => week(x, first) === w),
        goal = Math.min(chunk.length, +r.f.times);
      total += goal;
      count += Math.min(goal, chunk.filter((x) => hits.has(x)).length);
    }
    return Math.round((count / total) * 100) + "%";
  };
  return { hits, current, best, rate };
}
export const duration = (r: Row) =>
  ((minutes(r.f.wake) - minutes(r.f.bed) + 1440) % 1440) / 60;
export const amount = (rs: Row[]) =>
  rs.reduce((a, r) => a + Number(r.f.amount), 0);
export const volume = (n: number, p: Fields) =>
  p.unit === "fl oz" ? (n / 29.5735).toFixed(1) + " fl oz" : n + " ml";
export const starter = [
  "Morning walk",
  "Read for 20 minutes",
  "Meditate",
  "Drink water",
];
export function habit(title: string) {
  const water = title === "Drink water";
  return row("Habit", {
    title,
    repeat: "Daily",
    icon: water
      ? "Water"
      : title.includes("Read")
        ? "Book"
        : title === "Meditate"
          ? "Flower"
          : "Walk",
    category: "Personal",
    measure: water ? "Quantity" : title.includes("20") ? "Duration" : "Yes/no",
    goal: water ? "2000" : title.includes("20") ? "20" : "1",
    duration: title.includes("20") ? "20" : "15",
    unit: water ? "ml" : "",
  });
}
export async function initialize() {
  await db.transaction("rw", table, async () => {
    if (await table.count()) return;
    await save(
      row("Settings", defaults, day(), "prefs"),
      ...starter.slice(0, 3).map((t) => ({ ...habit(t), id: "starter:" + t })),
    );
  });
}
