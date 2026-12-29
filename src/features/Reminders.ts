import { useEffect } from "react";
import {
  day,
  minutes,
  amount,
  settings,
  meta,
  time,
  type Row,
} from "../database/database";
import { habits, timeline } from "./planner";
export function useReminders(
  all: Row[],
  now: Date,
  notify: (s: string) => void,
) {
  useEffect(() => {
    const d = day(now),
      p = settings(all, d);
    if (p.notifications !== "On") return;
    const list = [
      ...habits(all, d),
      ...timeline(all, d),
      ...all.filter((r) => r.kind === "Task" && r.date === d),
    ]
      .filter(
        (r) =>
          !r.f.done &&
          !r.f.skip &&
          !all.some((l) => l.id === r.id + d && +l.f.amount >= +r.f.goal),
      )
      .map((r) => [
        r.f.title,
        r.f.remind || (r.kind === "Activity" ? r.f.time : ""),
      ]);
    for (const t of ["Bedtime", "Wake-up", "Wind-down", "Journal"])
      list.push([t, p[t]]);
    if (
      +p.interval > 0 &&
      amount(all.filter((r) => r.kind === "Water" && r.date === d)) < +p.goal
    )
      for (let m = minutes(p.from); m <= minutes(p.to); m += +p.interval)
        list.push(["Water break", time(m)]);
    void (async () => {
      const messages = new Set<string>();
      for (const [title, t] of list) {
        if (!t || t > now.toTimeString().slice(0, 5)) continue;
        const id = d + title + t;
        if (await meta.get(id)) continue;
        await meta.put({ id });
        messages.add(title);
      }
      if (messages.size) {
        const body = [...messages].join(" · ");
        notify(body);
        if ("Notification" in window && Notification.permission === "granted") {
          if (navigator.serviceWorker?.controller)
            (await navigator.serviceWorker.ready).showNotification("Bloom", {
              body,
            });
          else
            try {
              new Notification("Bloom", { body });
            } catch {
              return;
            }
        }
      }
    })();
  }, [all, now, notify]);
}
