import {
  day,
  due,
  minutes,
  row,
  save,
  settings,
  shift,
  time,
  type Row,
  type Fields,
  local,
  week,
  dates,
} from "../database/database";
export const ordered = (a: Row, b: Row) =>
  (a.f.time || "").localeCompare(b.f.time || "");
export function timeline(all: Row[], date: string) {
  const items = all.filter((r) => r.kind === "Activity");
  return items
    .flatMap((r) => {
      if (!due(r, date)) return [];
      if (r.f.repeat === "Once") return [r];
      const id = r.id + "@" + date;
      return items.some((x) => x.id === id)
        ? []
        : [row("Activity", { ...r.f, series: r.id, repeat: "Once" }, date, id)];
    })
    .sort(ordered);
}
export function conflict(item: Row, all: Row[]) {
  return timeline(all, item.date).some(
    (r) =>
      r.id !== item.id &&
      r.f.series !== item.id &&
      minutes(r.f.time) < minutes(item.f.time) + +item.f.duration &&
      minutes(item.f.time) < minutes(r.f.time) + +r.f.duration,
  );
}
export const priority = (a: Row, b: Row) =>
  a.date.localeCompare(b.date) ||
  ordered(a, b) ||
  ["High", "Medium", "Low"].indexOf(a.f.priority) -
    ["High", "Medium", "Low"].indexOf(b.f.priority);
export function habits(all: Row[], date: string) {
  return all.filter(
    (r) =>
      r.kind === "Habit" &&
      due(r, date) &&
      (r.f.repeat !== "Times per week" ||
        dates(date, 7).filter(
          (d) =>
            d >= week(date, settings(all).first) &&
            d < date &&
            all.some((l) => l.id === r.id + d && +l.f.amount >= +r.f.goal),
        ).length < +r.f.times),
  );
}
export function suggest(all: Row[], date: string) {
  const p = settings(all, date),
    existing = timeline(all, date),
    added: Row[] = [],
    left: string[] = [];
  const start = Math.max(
    minutes(p.wake),
    date === day() ? Math.ceil(minutes(new Date().toTimeString()) / 5) * 5 : 0,
  );
  const end = minutes(p.bed) <= minutes(p.wake) ? 1440 : minutes(p.bed);
  function place(
    title: string,
    duration: number,
    earliest = start,
    latest = end,
    link = "",
    category = "Personal",
    fixed = false,
  ) {
    if (
      existing.some(
        (r) => r.f.title === title || (link && r.f.link === link),
      ) ||
      latest <= start
    )
      return;
    for (
      let m = Math.max(earliest, start);
      m + duration <= Math.min(latest, end);
      m += 5
    ) {
      if (fixed && m !== earliest) break;
      if (
        [...existing, ...added].some(
          (r) =>
            minutes(r.f.time) < m + duration &&
            m < minutes(r.f.time) + Number(r.f.duration),
        )
      )
        continue;
      added.push(
        row(
          "Activity",
          {
            title,
            duration: String(duration),
            time: time(m),
            category,
            link,
            repeat: "Once",
            mode: fixed ? "Fixed" : "Flexible",
          },
          date,
        ),
      );
      return;
    }
    left.push(title);
  }
  if (
    local(date).getDay() % 6 !== 0 ||
    all.some((r) => r.id === "schedule" + local(date).getDay())
  ) {
    const a = Math.max(start, minutes(p.start)),
      b = Math.min(end, minutes(p.end));
    for (let m = a; m < b;) {
      const rest =
        m >= 720 && m < 765
          ? 45
          : Math.min(90, b - m, m < 720 ? 720 - m : 1440);
      place(
        rest === 45 && m === 720 ? "Lunch" : "Work / study",
        Math.min(rest, b - m),
        m,
        b,
        "",
        "Work",
        true,
      );
      m += rest;
      if (m < b && m !== 720 && m !== 765) {
        place("Break", Math.min(10, b - m), m, b, "", "Personal", true);
        m += 10;
      }
    }
  }
  place("Breakfast", 20, minutes(p.wake), 660);
  if (!added.some((r) => r.f.title === "Lunch")) place("Lunch", 35, 720, 870);
  place("Dinner", 35, 1110);
  for (const r of [
    ...all
      .filter((r) => r.kind === "Task" && !r.f.done && r.date <= date)
      .sort(priority),
    ...habits(all, date),
  ]) {
    if (all.some((x) => x.id === r.id + date && +x.f.amount >= +r.f.goal))
      continue;
    const latest = r.date === date && r.f.time ? minutes(r.f.time) : end;
    if (latest <= start) {
      left.push(r.f.title);
      continue;
    }
    place(
      r.f.title,
      +r.f.duration || +p.duration,
      start,
      latest,
      r.id,
      r.f.category,
    );
  }
  return { added: added.sort(ordered), left };
}
export function finish(r: Row, all: Row[]) {
  const done = r.f.done ? "" : new Date().toISOString();
  const updates: Row[] = [{ ...r, f: { ...r.f, done, skip: "" } }];
  if (r.kind === "Activity" && r.f.link) {
    const linked = all.find((x) => x.id === r.f.link);
    if (linked?.kind === "Habit") {
      const id = linked.id + r.date,
        prior = all.find((x) => x.id === id);
      if (done && !prior)
        updates.push(
          row(
            "Log",
            {
              link: linked.id,
              title: linked.f.title,
              amount: linked.f.goal || "1",
              source: r.id,
              time: new Date().toTimeString().slice(0, 5),
            },
            r.date,
            id,
          ),
        );
      else if (!done && prior?.f.source === r.id)
        updates.push({ ...prior, deleted: true });
    }
    if (linked?.kind === "Task" && !!done !== !!linked.f.done) {
      updates.push({ ...linked, f: { ...linked.f, done } });
      r = linked;
    }
  }
  if (r.kind === "Task") {
    const nextId = r.id + "#next";
    if (done) {
      updates.push(
        row(
          "History",
          {
            title: r.f.title,
            link: r.id,
            time: new Date().toTimeString().slice(0, 5),
          },
          day(),
          r.id + "#done",
        ),
      );
      if (r.f.repeat !== "Once" && r.f.repeat) {
        let d = shift(r.date, 1);
        while (!due(r, d)) d = shift(d, 1);
        if (!all.some((x) => x.id === nextId))
          updates.push(
            row("Task", { ...r.f, done: "", checks: "" }, d, nextId),
          );
      }
    } else {
      for (const x of all.filter(
        (x) => x.id === r.id + "#done" || (x.id === nextId && !x.f.done),
      ))
        updates.push({ ...x, deleted: true });
    }
  }
  return save(...updates);
}
export const library: Fields[] = [
  ...[
    "Wake up early",
    "Drink water",
    "Exercise",
    "Read for 20 minutes",
    "Learn something new",
    "Meditate",
    "Sleep on time",
  ].map((title) => ({ title, type: "Habit", lines: title })),
  ...[
    ["Morning routine", "Stretch|10|07:00\nBreakfast|20|07:15"],
    ["Night routine", "Reflect|10|21:30\nRead|20|22:00"],
    ["Workday routine", "Focus|90|09:00\nBreak|15|10:30"],
    ["Weekend routine", "Nature walk|45|08:00\nBrunch|45|10:00"],
    ["Study routine", "Study|50|15:00\nBreak|10|15:50\nReview|20|16:00"],
    ["Healthy lifestyle", "Walk|30|07:30\nYoga|30|17:30"],
    [
      "Weekly plan",
      "Plan week|20|08:00|0\nMidweek review|15|18:00|3\nReflect|20|18:00|6",
    ],
  ].map(([title, lines]) => ({ title, type: "Activity", lines })),
  {
    title: "Home reset",
    type: "Task",
    lines: "Laundry|30\nTidy desk|10\nGroceries|40",
  },
  {
    title: "Gratitude",
    type: "Entry",
    lines: "Three things I appreciated today",
  },
];
