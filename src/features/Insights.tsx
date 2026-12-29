import { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import {
  day,
  dates,
  amount,
  duration,
  minutes,
  settings,
  shift,
  history,
  type Row,
} from "../database/database";
import { timeline, habits } from "./planner";
const mean = (a: number[]) =>
  a.length ? +(a.reduce((n, v) => n + v, 0) / a.length).toFixed(1) : null;
const rate = (a: number, b: number) =>
  b ? Math.round((a * 100) / b) + "%" : "—";
export function report(all: Row[], end: string, n: number) {
  const range = dates(end, n),
    rows = all.filter((r) => range.includes(r.date)),
    tasks = rows.filter((r) => r.kind === "Task"),
    schedule = range.flatMap((d) => timeline(all, d)),
    completed = schedule.filter((r) => r.f.done);
  const sleep = rows.filter((r) => r.kind === "Sleep");
  function consistent(key: string) {
    return rate(
      sleep.filter((r) => {
        const p = settings(all, r.date),
          delta = Math.abs(minutes(r.f[key]) - minutes(p[key]));
        return Math.min(delta, 1440 - delta) <= +p.flex;
      }).length,
      sleep.length,
    );
  }
  const data = range.map((date) => {
    const a = rows.filter((r) => r.date === date),
      s = a.find((r) => r.kind === "Sleep"),
      m = a.find((r) => r.kind === "Check-in"),
      w = a.filter((r) => r.kind === "Water"),
      hs = habits(all, date);
    return {
      date: date.slice(5),
      Water: w.length ? amount(w) : null,
      Sleep: s ? +duration(s).toFixed(2) : null,
      Mood: m ? +m.f.Mood : null,
      Energy: m ? +m.f.Energy : null,
      Stress: m ? +m.f.Stress : null,
      Habits: hs.length
        ? Math.round(
            (100 *
              hs.filter((r) =>
                a.some((x) => x.id === r.id + date && +x.f.amount >= +r.f.goal),
              ).length) /
              hs.length,
          )
        : null,
    };
  });
  const counts = (list: Row[], key: string) =>
    Object.entries(
      list.reduce<Record<string, number>>((a, r) => {
        const k = r.f[key] || "Personal";
        a[k] = (a[k] || 0) + (key === "category" ? +r.f.duration : 1);
        return a;
      }, Object.create(null)),
    ).sort((a, b) => b[1] - a[1]);
  const summary = {
    Ending: end,
    "Task completion": rate(tasks.filter((r) => r.f.done).length, tasks.length),
    "Activities completed": schedule.length
      ? completed.length + " / " + schedule.length
      : "—",
    "Avg sleep (h)": mean(sleep.map(duration)),
    "Bedtime consistency": consistent("bed"),
    "Wake consistency": consistent("wake"),
    "Sleep goal": rate(
      sleep.filter((r) => duration(r) >= +settings(all, r.date).target).length,
      sleep.length,
    ),
    "Avg water (ml)": mean(
      data.flatMap((x) => (x.Water === null ? [] : [x.Water])),
    ),
    "Habit consistency": rate(
      data.reduce((n, x) => n + (x.Habits || 0), 0),
      100 * data.filter((x) => x.Habits !== null).length,
    ),
  };
  return {
    data,
    summary,
    distribution: counts(completed, "category"),
    delays: counts(
      rows.filter((r) => r.kind === "Delay"),
      "title",
    ),
  };
}
export default function Insights({ all }: { all: Row[] }) {
  const [n, set] = useState(7);
  const { data, summary, distribution, delays } = report(all, day(), n);
  const prev = report(all, shift(day(), -n), n).summary["Avg sleep (h)"],
    avg = summary["Avg sleep (h)"];
  return (
    <>
      <footer>
        {[7, 30].map((x) => (
          <button
            key={x}
            className={n === x ? "primary" : ""}
            onClick={() => set(x)}
          >
            {x === 7 ? "Weekly" : "Monthly"}
          </button>
        ))}
      </footer>
      <section className="card">
        <h2>Last {n} days</h2>
        <p>Averages use logged days only. Tasks are grouped by due date.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(summary)
            .slice(1)
            .map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <strong className="text-xl">{v ?? "—"}</strong>
              </div>
            ))}
        </div>
        {avg !== null && prev !== null && (
          <p>
            Average sleep{" "}
            {avg === prev
              ? "stayed steady"
              : (avg > prev ? "rose" : "fell") +
                " by " +
                Math.abs(avg - prev).toFixed(1) +
                " hours"}{" "}
            compared with the preceding {n} days.
          </p>
        )}
        {delays[0] && (
          <p>
            Most postponed: {delays[0][0]} ({delays[0][1]} times).
          </p>
        )}
        {distribution.length > 0 && (
          <p>
            Completed activity minutes:{" "}
            {distribution.map(([k, v]) => k + " " + v).join(" · ")}
          </p>
        )}
      </section>
      <div className="pair">
        {(
          [
            ["Water"],
            ["Sleep"],
            ["Mood", "Energy", "Stress"],
            ["Habits"],
          ] as const
        ).map((keys) => (
          <section className="card" key={keys[0]}>
            <h2>
              {keys.join(" · ")}{" "}
              {keys[0] === "Water"
                ? "(ml)"
                : keys[0] === "Sleep"
                  ? "(h)"
                  : keys[0] === "Habits"
                    ? "%"
                    : ""}
            </h2>
            {data.some((r) => keys.some((k) => r[k] !== null)) ? (
              <ResponsiveContainer width="100%" height={230}>
                {keys[0] === "Water" ? (
                  <BarChart data={data}>
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="Water" fill="#80acbf" radius={6} />
                  </BarChart>
                ) : (
                  <LineChart data={data}>
                    <XAxis dataKey="date" />
                    <YAxis width={36} />
                    <Tooltip />
                    <Legend />
                    {keys.map((k, i) => (
                      <Line
                        key={k}
                        dataKey={k}
                        stroke={["#639776", "#d49b55", "#a482b6"][i]}
                        strokeWidth={3}
                      />
                    ))}
                  </LineChart>
                )}
              </ResponsiveContainer>
            ) : (
              <p>No records yet.</p>
            )}
          </section>
        ))}
      </div>
      <section className="card">
        <h2>Habit rhythms</h2>
        {all
          .filter((r) => r.kind === "Habit")
          .map((r) => (
            <p key={r.id}>
              {r.f.title} · {history(r, all).rate(n)}
            </p>
          ))}
      </section>
    </>
  );
}
