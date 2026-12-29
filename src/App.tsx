import { lazy, useMemo, Suspense, useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import {
  BookOpen,
  Plus,
  Bell,
  Leaf,
  Sprout,
  ChevronRight,
  Footprints,
  Flower2,
  Droplets,
  Heart,
  Sun,
  Coffee,
  Moon,
  ArrowRight,
  Smile,
  CalendarCheck,
  CloudSun,
  Ellipsis,
  NotebookPen,
  Undo2,
  Flame,
  Pencil,
} from "lucide-react";
import "@fontsource-variable/nunito/index.css";
import "@fontsource/lora/latin-500.css";
import "./style.css";
import {
  day,
  local,
  shift,
  dates,
  clock,
  time,
  minutes,
  row,
  save,
  remove,
  change,
  defaults,
  habit,
  history,
  settings,
  table,
  amount,
  volume,
  duration,
  week,
  type Kind,
  type Row,
  type Fields,
} from "./database/database";
import {
  timeline,
  suggest,
  finish,
  priority,
  library,
  habits,
  conflict,
} from "./features/planner";
import { Editor, Modal } from "./components/Editor";
import { World } from "./features/living-world/World";
import { useReminders } from "./features/Reminders";
import { useDrive } from "./services/drive";
const Insights = lazy(() => import("./features/Insights"));
const Backup = lazy(() => import("./features/Backup"));
import { Navigation, type Page } from "./components/Navigation";
const icons: Record<string, typeof Leaf> = {
  Walk: Footprints,
  Book: BookOpen,
  Flower: Flower2,
  Water: Droplets,
  Heart,
  Sun,
  Leaf,
  Coffee,
};
import { Card, Tick } from "./components/Cards";
export default function App() {
  const rows = useLiveQuery(() => table.toArray(), []);
  const [page, setPage] = useState<Page>("Home"),
    [now, setNow] = useState(new Date()),
    [selected, select] = useState(""),
    [edit, open] = useState<Row>(),
    [popup, show] = useState(""),
    [focus, inspect] = useState<Row>(),
    [msg, notify] = useState(""),
    [query, search] = useState(""),
    [filter, filterBy] = useState("All"),
    [sort, sortBy] = useState("Due date"),
    [category, choose] = useState("");
  const all = useMemo(() => rows?.filter((r) => !r.deleted) ?? [], [rows]);
  const drive = useDrive(rows);
  useReminders(all, now, notify);
  useEffect(() => {
    const tick = () => {
      setNow(new Date());
      document.body.classList.toggle("hiddenPage", document.hidden);
    };
    const id = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  if (!rows) return <main>Opening your valley…</main>;
  const today = day(now),
    d = selected || today,
    p = settings(all, d),
    pref =
      all.find((r) => r.id === "prefs") ??
      row("Settings", defaults, today, "prefs");
  const h = now.getHours(),
    at = now.toTimeString().slice(0, 5);
  const go = (v: Page) => {
    setPage(v);
    select("");
    show("");
    search("");
    filterBy("All");
    choose("");
    window.scrollTo(0, 0);
  };
  const get = (k: Kind) => all.filter((r) => r.kind === k),
    on = (k: Kind) => get(k).filter((r) => r.date === d);
  const active = habits(all, d),
    tasks = get("Task"),
    pending = tasks.filter((r) => !r.f.done && r.date <= d).sort(priority),
    plan = timeline(all, d),
    water = on("Water"),
    ml = amount(water),
    sleep = on("Sleep")[0];
  const log = (r: Row) => all.find((x) => x.id === r.id + d);
  const done = (r: Row) => Number(log(r)?.f.amount) >= Number(r.f.goal || 1);
  const finished = active.filter(done).length;
  const agenda = [
    ...plan,
    ...tasks.filter(
      (r) => r.date === d && !plan.some((a) => a.f.link === r.id),
    ),
  ];
  const next = plan.find(
    (r) =>
      !r.f.done && !r.f.skip && minutes(r.f.time) + +r.f.duration > minutes(at),
  );
  const add = (k: Kind, f: Fields = {}) =>
    open(
      row(
        k,
        { duration: p.duration, repeat: "Once", category: "Personal", ...f },
        d,
      ),
    );
  const plus = (fn: () => void, label: string) => (
    <button className="add" aria-label={label} onClick={fn}>
      <Plus size={19} />
    </button>
  );
  const more = (v: Page) => (
    <button className="link" onClick={() => go(v)}>
      View all <ChevronRight size={15} />
    </button>
  );
  const checkin = () =>
    open(
      all.find((r) => r.id === "check" + d) ??
        row("Check-in", {}, d, "check" + d),
    );
  const entry = () => add("Entry", { time: at });
  const recordSleep = () =>
    open(sleep ?? row("Sleep", { wake: p.wake, bed: p.bed }, d));
  const activity = () =>
    add("Activity", {
      time: next
        ? time(minutes(next.f.time) + +next.f.duration)
        : d === today
          ? at
          : p.wake,
    });
  const task = () => add("Task");
  const drink = (n: number) =>
    save(row("Water", { amount: String(n), time: at }, d));
  const datePicker = (
    <div className="flex gap-2 flex-wrap items-center">
      <input
        aria-label="Selected date"
        type="date"
        value={d}
        onChange={(e) => select(e.target.value)}
      />
      <button onClick={() => select("")}>Today</button>
    </div>
  );
  function toggle(r: Row) {
    const l = log(r);
    if (done(r) && l) return remove(l);
    const value =
      r.f.measure === "Yes/no"
        ? "1"
        : prompt(
            "Total today · goal " + r.f.goal + " " + (r.f.unit || r.f.measure),
            l?.f.amount || r.f.goal,
          );
    if (value && Number.isFinite(+value) && +value > 0)
      return save(
        row(
          "Log",
          { link: r.id, title: r.f.title, amount: value, time: at },
          d,
          r.id + d,
        ),
      );
  }
  function habitItem(r: Row, i: number) {
    const Icon = icons[r.f.icon] || Leaf,
      s = history(r, all, d);
    return (
      <div className="line" key={r.id}>
        <span
          className={
            "badge tone" +
            ({ Flower: 2, Walk: 0, Book: 1, Water: 3 }[r.f.icon] ?? i % 4)
          }
        >
          <Icon />
        </span>
        <button className="grow" onClick={() => open(r)}>
          {r.f.title}
          <small>
            {r.f.status && r.f.status !== "Active"
              ? r.f.status
              : r.f.measure === "Yes/no"
                ? r.f.repeat
                : (log(r)?.f.amount || 0) +
                  " / " +
                  r.f.goal +
                  " " +
                  (r.f.unit || (r.f.measure === "Duration" ? "min" : "times"))}
          </small>
        </button>
        <button
          className="edit-habit"
          aria-label={`Edit habit: ${r.f.title}`}
          title="Edit habit"
          onClick={() => open(r)}
        >
          <Pencil />
        </button>
        <button
          className="streak"
          aria-label="Habit history"
          onClick={() => {
            inspect(r);
            show("history");
          }}
        >
          <Flame size={16} />
          {s.current}
        </button>
        <Tick title={r.f.title} done={done(r)} onClick={() => toggle(r)} />
      </div>
    );
  }
  function taskItem(r: Row) {
    const checks = (r.f.checks || "").split(",");
    return (
      <div key={r.id}>
        <div className="line">
          <Tick
            title={r.f.title}
            done={!!r.f.done}
            onClick={() => finish(r, all)}
          />
          <button className="grow" onClick={() => open(r)}>
            {r.f.title}
            <small>
              {r.date} {clock(r.f.time)} · {r.f.priority || "Medium"} ·{" "}
              {r.f.category}
            </small>
          </button>
          <button
            aria-label="Schedule task"
            onClick={() =>
              add("Activity", {
                ...r.f,
                repeat: "Once",
                time: p.wake,
                link: r.id,
                done: "",
              })
            }
          >
            <CalendarCheck />
          </button>
        </div>
        {r.f.subtasks?.split("\n").map((s, i) => (
          <label key={i} className="sub">
            <input
              type="checkbox"
              checked={checks.includes(String(i))}
              onChange={(e) =>
                change(r, {
                  checks: (e.target.checked
                    ? [...checks, String(i)]
                    : checks.filter((x) => x !== String(i))
                  ).join(","),
                })
              }
            />
            {s}
          </label>
        ))}
      </div>
    );
  }
  function eventItem(r: Row) {
    const delays = get("Delay").filter((x) => x.f.title === r.f.title);
    return (
      <div
        key={r.id}
        className={"line event " + (next?.id === r.id ? "next" : "")}
        draggable={r.f.mode === "Flexible"}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const a = plan.find(
            (x) => x.id === e.dataTransfer.getData("text/plain"),
          );
          if (a)
            open({
              ...a,
              f: { ...a.f, time: time(minutes(r.f.time) + +r.f.duration) },
            });
        }}
      >
        <time>{clock(r.f.time)}</time>
        <i />
        <button className="grow" onClick={() => open(r)}>
          {r.f.title}
          <small>
            {r.f.duration} min{" "}
            {r.f.done
              ? " · Done " + new Date(r.f.done).toLocaleTimeString()
              : r.f.skip
                ? " · Skipped"
                : next?.id === r.id
                  ? r.f.time <= at
                    ? " · Now"
                    : " · Up next"
                  : ""}
            {conflict(r, all) ? " · Overlap" : ""}
          </small>
          {delays.length >= 2 && (
            <small>
              Often moved · try{" "}
              {clock(delays.sort((a, b) => b.updated - a.updated)[0].f.time)}
            </small>
          )}
        </button>
        <button
          aria-label="Activity options"
          onClick={() => {
            inspect(r);
            show("options");
          }}
        >
          <Ellipsis />
        </button>
        <Tick
          title={r.f.title}
          done={!!r.f.done}
          onClick={() => finish(r, all)}
        />
      </div>
    );
  }
  const waterCard = (
    <Card
      title="Water"
      style="water"
      action={
        <button aria-label="Water history" onClick={() => go("Water")}>
          <Droplets />
        </button>
      }
    >
      <strong>{volume(ml, p)}</strong> / {volume(+p.goal, p)}
      <progress value={ml} max={p.goal} />
      <footer>
        {[250, 500].map((n) => (
          <button key={n} onClick={() => drink(n)}>
            + {volume(n, p)}
          </button>
        ))}
        {plus(() => open(row("Water", { time: at }, d)), "Custom water")}
      </footer>
    </Card>
  );
  const sleepCard = (
    <Card
      title="Sleep"
      style="sleep"
      action={
        <button aria-label="Sleep history" onClick={() => go("Sleep")}>
          <Moon />
        </button>
      }
    >
      <strong>
        {sleep ? duration(sleep).toFixed(1) + " h" : "Not logged"}
      </strong>
      <small>Target · {p.target} hours</small>
      <footer>
        <button onClick={recordSleep}>
          {sleep ? "Edit sleep" : "+ Log sleep"}
        </button>
      </footer>
    </Card>
  );
  const empty = (s: string, fn: () => void) => (
    <button className="empty" onClick={fn}>
      <Plus />
      {s}
    </button>
  );
  const planner = (
    <Card
      title={d === today ? "Today's timeline" : "Timeline"}
      action={
        page === "Home" ? more("Planner") : plus(activity, "Add activity")
      }
    >
      {plan.length ? (
        plan
          .slice(
            page === "Home" && next ? plan.indexOf(next) : 0,
            page === "Home" ? (next ? plan.indexOf(next) : 0) + 4 : undefined,
          )
          .map(eventItem)
      ) : (
        <>
          <p>Make a little space for what matters.</p>
          {empty("Suggest a routine", () => show("plan"))}
        </>
      )}
      <footer>
        <button className="link" onClick={activity}>
          <Plus /> Add activity
        </button>
      </footer>
    </Card>
  );
  const taskCard = (
    <Card title="Pending tasks" action={more("Tasks")}>
      {pending.slice(0, 4).map(taskItem)}
      {empty("Add a task", task)}
    </Card>
  );
  const proposal = popup === "plan" ? suggest(all, d) : null;
  const stats = focus && popup === "history" ? history(focus, all, d) : null;
  const create = (v: Page) => {
    if (v === "Habits") open({ ...habit(""), date: d });
    else if (v === "Planner") activity();
    else if (v === "Journal") entry();
    else if (v === "Tasks") task();
    else if (v === "Templates") add("Template");
    else show("add");
  };
  const greeting =
    h < 5
      ? "Good night"
      : h < 12
        ? "Good morning"
        : h < 17
          ? "Good afternoon"
          : "Good evening";
  const close = () => {
    open(undefined);
    show("");
  };
  return (
    <div className="shell" data-theme={p.theme} data-motion={p.motion}>
      <Navigation page={page} go={go} />
      <main>
        <header className="top">
          <div>
            <small>
              {now.toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </small>
            <h1>
              {page === "Home"
                ? greeting + (p.name ? ", " + p.name : "")
                : page}
              {page === "Home" && (h >= 19 || h < 5 ? <Moon /> : <Sun />)}
            </h1>
          </div>
          <div className="tools">
            <button aria-label="Notifications" onClick={() => show("alerts")}>
              <Bell />
            </button>
            <button
              className="avatar"
              aria-label="Settings"
              onClick={() => go("Settings")}
            >
              {p.name ? p.name[0].toUpperCase() : <Sprout />}
            </button>
            <button
              aria-label={page === "Home" ? "Quick add" : "Add"}
              className="primary"
              onClick={() => create(page)}
            >
              <Plus />
              <span>{page === "Home" ? "Quick add" : "Add"}</span>
            </button>
          </div>
        </header>
        {msg && (
          <button className="notice" onClick={() => notify("")}>
            {msg} ×
          </button>
        )}
        {page === "Home" && (
          <>
            <World
              days={
                new Set(
                  all
                    .filter(
                      (r) =>
                        r.kind === "Log" ||
                        r.kind === "History" ||
                        r.kind === "Check-in",
                    )
                    .map((r) => r.date),
                ).size
              }
              hour={h}
              done={finished + agenda.filter((x) => x.f.done).length}
              total={active.length + agenda.length}
              water={ml}
            />
            {!p.setup && (
              <div className="welcome">
                <button onClick={() => show("setup")}>
                  <Sprout /> Personalise Bloom <ChevronRight />
                </button>
                <button onClick={() => change(pref, { setup: "yes" })}>
                  Skip
                </button>
              </div>
            )}
            <div className="columns">
              <div>
                <Card title="Today's habits" action={more("Habits")}>
                  {active.map(habitItem)}
                  <footer>
                    <button className="link" onClick={() => create("Habits")}>
                      <Plus /> Add habit
                    </button>
                  </footer>
                </Card>
                <div className="pair">
                  {waterCard}
                  {sleepCard}
                </div>
              </div>
              <div>
                {planner}
                {taskCard}
              </div>
            </div>
            <Card title="How are you feeling?" action={<Smile />}>
              <footer>
                <button onClick={checkin}>Daily check-in</button>
                <button onClick={entry}>Write in journal</button>
              </footer>
            </Card>
          </>
        )}
        {[
          "Habits",
          "Planner",
          "Water",
          "Sleep",
          "Journal",
          "Templates",
        ].includes(page) && (
          <div className="toolbar">
            {datePicker}
            <button
              onClick={() => go(page === "Templates" ? "Planner" : "Templates")}
            >
              {page === "Templates" ? "Planner" : "Templates"}
            </button>
          </div>
        )}
        {page === "Habits" && (
          <Card
            title="My habits"
            action={plus(() => create("Habits"), "New habit")}
          >
            <p>Tap the pencil to edit a habit or the flame to see its history.</p>
            {get("Habit").map(habitItem)}
          </Card>
        )}
        {page === "Planner" && (
          <>
            <div className="week">
              {dates(shift(week(d, p.first), 6), 7).map((x) => (
                <button
                  key={x}
                  className={x === d ? "primary" : ""}
                  onClick={() => select(x)}
                >
                  {local(x).toLocaleDateString("en", { weekday: "short" })}
                  <br />
                  {x.slice(-2)}
                  <small>{timeline(all, x).length} items</small>
                </button>
              ))}
            </div>
            <footer>
              <button className="primary" onClick={() => show("plan")}>
                <CloudSun />
                Suggest routine
              </button>
              <button onClick={() => go("Tasks")}>All tasks</button>
            </footer>
            {planner}
            {taskCard}
          </>
        )}
        {page === "Tasks" && (
          <Card title="Tasks" action={plus(task, "Add task")}>
            <footer>
              {["All", "Today", "Upcoming", "Overdue", "Completed"].map((x) => (
                <button
                  className={filter === x ? "primary" : ""}
                  key={x}
                  onClick={() => filterBy(x)}
                >
                  {x}
                </button>
              ))}
              <select
                aria-label="Sort"
                onChange={(e) => sortBy(e.target.value)}
                value={sort}
              >
                <option>Due date</option>
                <option>Priority</option>
                <option>Title</option>
              </select>
              <select
                aria-label="Category"
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">All categories</option>
                {[...new Set(tasks.map((r) => r.f.category))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </footer>
            {tasks
              .filter(
                (r) =>
                  (!category || category === r.f.category) &&
                  (filter === "All" ||
                    (filter === "Completed"
                      ? r.f.done
                      : !r.f.done &&
                        (filter === "Today"
                          ? r.date === d
                          : filter === "Upcoming"
                            ? r.date > d
                            : r.date < d))),
              )
              .sort((a, b) =>
                sort === "Title"
                  ? a.f.title.localeCompare(b.f.title)
                  : sort === "Priority"
                    ? ["High", "Medium", "Low"].indexOf(a.f.priority) -
                      ["High", "Medium", "Low"].indexOf(b.f.priority)
                    : priority(a, b),
              )
              .map(taskItem)}
            {empty("Add a task", task)}
          </Card>
        )}
        {(page === "Water" || page === "Sleep") && (
          <>
            {page === "Water" ? waterCard : sleepCard}
            <Card title="History" action={more("Insights")}>
              {get(page)
                .sort((a, b) => b.created - a.created)
                .map((r) => (
                  <div className="line" key={r.id}>
                    <button className="grow" onClick={() => open(r)}>
                      {r.date} ·{" "}
                      {page === "Water"
                        ? clock(r.f.time) + " · " + volume(+r.f.amount, p)
                        : clock(r.f.bed) +
                          " – " +
                          clock(r.f.wake) +
                          " · " +
                          duration(r).toFixed(1) +
                          " h"}
                    </button>
                    <button
                      aria-label="Undo"
                      onClick={() => {
                        if (confirm("Remove record?")) remove(r);
                      }}
                    >
                      <Undo2 />
                    </button>
                  </div>
                ))}
            </Card>
          </>
        )}
        {page === "Journal" && (
          <Card title="Reflections" action={plus(entry, "Write entry")}>
            <footer>
              <button onClick={checkin}>
                <Smile />
                Daily check-in
              </button>
              <button onClick={entry}>
                <NotebookPen />
                Write
              </button>
              <input
                placeholder="Search all entries"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </footer>
            {[...get("Entry"), ...get("Check-in")]
              .filter((r) =>
                query
                  ? Object.values(r.f)
                      .join(" ")
                      .toLowerCase()
                      .includes(query.toLowerCase())
                  : r.date === d,
              )
              .sort((a, b) => b.created - a.created)
              .map((r) => (
                <button
                  className="line full"
                  key={r.id}
                  onClick={() => open(r)}
                >
                  <span>
                    {r.f.title ||
                      "Mood " +
                        r.f.Mood +
                        " · Energy " +
                        r.f.Energy +
                        " · Stress " +
                        r.f.Stress}
                    <small>
                      {r.date} {clock(r.f.time)} {r.f.tags}
                    </small>
                    <p>
                      {r.f.good} {r.f.notes}
                    </p>
                  </span>
                </button>
              ))}
          </Card>
        )}
        {page === "Templates" && (
          <Card
            title="Library"
            action={plus(() => add("Template"), "New template")}
          >
            {[
              ...get("Template"),
              ...library.map((f) => row("Template", f)),
            ].map((r) => (
              <div className="line" key={r.id}>
                <button
                  className="grow"
                  onClick={() => {
                    inspect(r);
                    show("preview");
                  }}
                >
                  {r.f.title}
                  <small>{r.f.type}</small>
                </button>
                <button onClick={() => open(r)}>Customise</button>
              </div>
            ))}
          </Card>
        )}
        <Suspense fallback={<p>Loading…</p>}>
          {page === "Insights" && <Insights all={all} />}
          {page === "Settings" && (
            <>
              <Card title="Your routine">
                <footer>
                  <button onClick={() => open(pref)}>
                    Preferences & reminders
                  </button>
                  <button onClick={() => show("setup")}>Starter setup</button>
                  <button onClick={() => show("alerts")}>Notifications</button>
                </footer>
                <p>Override sleep and work hours by weekday</p>
                <footer>
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (v, i) => (
                      <button
                        key={v}
                        onClick={() =>
                          open(
                            all.find((r) => r.id === "schedule" + i) ??
                              row(
                                "Schedule",
                                Object.fromEntries(
                                  [
                                    "wake",
                                    "bed",
                                    "start",
                                    "end",
                                    "flex",
                                    "target",
                                  ].map((k) => [k, pref.f[k]]),
                                ),
                                today,
                                "schedule" + i,
                              ),
                          )
                        }
                      >
                        {v}
                      </button>
                    ),
                  )}
                </footer>
              </Card>
              <Backup rows={rows} drive={drive} />
              <Card title="Install Bloom">
                <p>
                  iPhone: Safari → Share → Add to Home Screen. Android: Chrome →
                  Menu → Install app. Open once online before going offline.
                </p>
              </Card>
            </>
          )}
        </Suspense>
      </main>
      {(edit || popup === "setup") && (
        <Editor
          item={edit || pref}
          setup={popup === "setup"}
          all={all}
          close={close}
        />
      )}
      {popup && popup !== "setup" && (
        <Modal close={close}>
          {popup === "add" && (
            <>
              <h2>Quick add</h2>
              {Object.entries({
                Habit: () => create("Habits"),
                Task: task,
                Activity: activity,
                "Water · 250 ml": () => drink(250),
                Sleep: recordSleep,
                "Journal entry": entry,
                "Daily check-in": checkin,
              }).map(([t, fn]) => (
                <button
                  className="line full"
                  key={t}
                  onClick={() => {
                    close();
                    fn();
                  }}
                >
                  {t}
                  <ArrowRight />
                </button>
              ))}
              <footer>
                {(
                  ["Tasks", "Water", "Sleep", "Templates", "Settings"] as Page[]
                ).map((v) => (
                  <button key={v} onClick={() => go(v)}>
                    {v}
                  </button>
                ))}
              </footer>
              {!p.setup && (
                <button className="primary" onClick={() => show("setup")}>
                  Personalise Bloom
                </button>
              )}
            </>
          )}
          {popup === "alerts" && (
            <>
              <h2>Reminders</h2>
              <p>
                Bloom checks reminders while open and catches up on today’s
                missed reminders when reopened. Notifications and backups cannot
                reliably run while closed.
              </p>
              <footer>
                <button
                  onClick={() => {
                    close();
                    open(pref);
                  }}
                >
                  Configure reminders
                </button>
                <button
                  onClick={async () => {
                    const ok =
                      "Notification" in window &&
                      (await Notification.requestPermission()) === "granted";
                    notify(
                      ok
                        ? "Notifications enabled"
                        : "Browser alerts unavailable. In-app reminders enabled.",
                    );
                    await change(pref, { notifications: "On" });
                    close();
                  }}
                >
                  Enable notifications
                </button>
              </footer>
            </>
          )}
          {proposal && (
            <>
              <h2>Suggested routine</h2>
              {proposal.added.map((r) => (
                <div className="line" key={r.id}>
                  {clock(r.f.time)} · {r.f.title} · {r.f.duration} min
                </div>
              ))}
              <p>Unscheduled: {proposal.left.join(", ") || "None"}</p>
              <button
                className="primary"
                disabled={!proposal.added.length}
                onClick={() => {
                  save(...proposal.added);
                  close();
                }}
              >
                Add to {d}
              </button>
            </>
          )}
          {focus && popup === "options" && (
            <>
              <h2>{focus.f.title}</h2>
              <footer>
                <button
                  onClick={() => {
                    change(focus, {
                      skip: focus.f.skip ? "" : "yes",
                      done: "",
                    });
                    close();
                  }}
                >
                  Toggle skip
                </button>
                <button
                  onClick={() => {
                    const t = prompt(
                      "New start (HH:MM)",
                      time(minutes(focus.f.time) + 30),
                    );
                    if (t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) {
                      if (minutes(t) + +focus.f.duration > 1440)
                        return alert("Choose a time that ends by midnight.");
                      const moved = { ...focus, f: { ...focus.f, time: t } };
                      if (
                        !conflict(moved, all) ||
                        confirm("Overlap. Continue?")
                      )
                        save(
                          moved,
                          row("Delay", { title: focus.f.title, time: t }, d),
                        );
                      close();
                    }
                  }}
                >
                  Postpone
                </button>
                {focus.f.series && (
                  <button
                    onClick={() => {
                      close();
                      open(all.find((r) => r.id === focus.f.series));
                    }}
                  >
                    Edit series
                  </button>
                )}
              </footer>
            </>
          )}
          {stats && focus && (
            <>
              <h2>{focus.f.title}</h2>
              <p>
                Streak {stats.current} · Best {stats.best} ·{" "}
                {focus.f.repeat === "Times per week"
                  ? "weeks"
                  : "scheduled days"}
              </p>
              <p>
                Week {stats.rate(7)} · Month {stats.rate(30)}
              </p>
              <small>Last 12 weeks · select a day to review</small>
              <div className="heat">
                {dates(d, 84).map((x) => (
                  <button
                    title={x}
                    key={x}
                    className={stats.hits.has(x) ? "hit" : ""}
                    onClick={() => {
                      select(x);
                      close();
                      setPage("Habits");
                    }}
                  />
                ))}
              </div>
              {get("Log")
                .filter((l) => l.f.link === focus.id)
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 14)
                .map((l) => (
                  <p key={l.id}>
                    {l.date} · {clock(l.f.time)} · {l.f.amount} {focus.f.unit}
                  </p>
                ))}
            </>
          )}
          {popup === "preview" && focus && (
            <>
              <h2>{focus.f.title}</h2>
              <p className="whitespace-pre-line">{focus.f.lines}</p>
              <button
                className="primary"
                onClick={() => {
                  const items = focus.f.lines
                    .split("\n")
                    .filter(Boolean)
                    .map((line, i) => {
                      const [title, n, t, offset] = line
                          .split("|")
                          .map((x) => x.trim()),
                        type = focus.f.type as Kind;
                      const f: Fields = {
                        ...(type === "Habit"
                          ? habit(title).f
                          : { repeat: "Once", category: "Personal" }),
                        ...JSON.parse(focus.f.source || "{}"),
                        title,
                        duration:
                          n ||
                          (type === "Habit"
                            ? habit(title).f.duration
                            : p.duration),
                        time:
                          t ||
                          (type === "Activity"
                            ? time(minutes(p.wake) + i * 60)
                            : type === "Entry"
                              ? at
                              : ""),
                      };
                      return row(type, f, shift(d, Number(offset || 0)));
                    });
                  if (
                    items.some(
                      (r) =>
                        !r.f.title ||
                        !(+r.f.duration > 0 && +r.f.duration <= 1440) ||
                        !/^\d{4}-\d\d-\d\d$/.test(r.date) ||
                        (r.f.time &&
                          !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.f.time)),
                    )
                  )
                    return alert("Check template values.");
                  if (
                    items.some(
                      (r) =>
                        r.kind === "Activity" &&
                        conflict(r, [...all, ...items]),
                    ) &&
                    !confirm("Schedule overlaps. Add anyway?")
                  )
                    return;
                  save(...items);
                  go(
                    (
                      {
                        Habit: "Habits",
                        Activity: "Planner",
                        Task: "Tasks",
                        Entry: "Journal",
                      } as Record<string, Page>
                    )[focus.f.type],
                  );
                  select(d);
                }}
              >
                Apply to {d}
              </button>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
