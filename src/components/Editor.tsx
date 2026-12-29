import { useForm } from "react-hook-form";
import { z } from "zod";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Trash2 } from "lucide-react";
import {
  day,
  habit,
  minutes,
  remove,
  row,
  save,
  starter,
  type Fields,
  type Row,
} from "../database/database";
import { conflict } from "../features/planner";
export function Modal({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export function Editor({
  item,
  all,
  close,
  setup = false,
}: {
  item: Row;
  all: Row[];
  close: () => void;
  setup?: boolean;
}) {
  const k = item.kind;
  const { register, handleSubmit, watch, setValue } = useForm<Fields>({
    defaultValues: { ...item.f, date: item.date },
  });
  const [error, fail] = useState("");
  const field = (
    key: string,
    label: string,
    type: string | string[] = "text",
    required = false,
    min = 1,
    max = 100000,
    step = "any",
  ) => (
    <label key={key} className={type === "area" ? "wide" : ""}>
      {label}
      {Array.isArray(type) ? (
        <select {...register(key)}>
          {type.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      ) : type === "area" ? (
        <textarea {...register(key)} required={required} />
      ) : (
        <input
          {...register(key)}
          type={type}
          required={required}
          min={type === "number" ? min : undefined}
          max={type === "number" ? max : undefined}
          step={step}
          list={key === "category" ? "cats" : undefined}
        />
      )}
    </label>
  );
  const num = (key: string, label: string, max = 1440, min = 1) =>
    field(key, label, "number", true, min, max, "1");
  const hour = (key: string, label: string) => field(key, label, "time", true);
  const repeat = watch("repeat"),
    measure = watch("measure");
  const editing = all.some((r) => r.id === item.id);
  const submit = handleSubmit(async (data) => {
    try {
      const { date, ...f } = data;
      if (["Task", "Activity", "Habit", "Template", "Entry"].includes(k))
        f.title = z.string().trim().min(1).parse(f.title);
      if (k === "Habit") {
        if (measure === "Yes/no") f.goal = "1";
        if (repeat === "Selected days" && !/^[0-6](,?[0-6])*$/.test(f.days))
          throw Error("Choose weekdays using digits 0 to 6.");
      }
      if (
        k === "Sleep" &&
        all.some(
          (r) => r.kind === "Sleep" && r.date === date && r.id !== item.id,
        )
      )
        throw Error(
          "A sleep record already exists for this wake date. Edit it in history.",
        );
      if (k === "Sleep" && f.bed === f.wake)
        throw Error("Check your sleep times.");
      if (k === "Activity" && minutes(f.time) + Number(f.duration) > 1440)
        throw Error("Choose a time that ends by midnight.");
      if (k === "Settings") f.setup = "yes";
      if (k === "Template" && f.source) {
        const s = JSON.parse(f.source);
        delete s.title;
        delete s.date;
        delete s.done;
        delete s.checks;
        delete s.link;
        delete s.series;
        delete s.skip;
        f.source = JSON.stringify(s);
      }
      const next = { ...item, f, date };
      if (k === "Check-in" && date !== item.date) {
        next.id = "check" + date;
        if (all.some((r) => r.id === next.id))
          throw Error("A check-in already exists on that date.");
      }
      if (
        k === "Activity" &&
        conflict(next, all) &&
        !confirm("This overlaps another activity. Keep both?")
      )
        return;
      const updates = [next];
      if (next.id !== item.id && editing)
        updates.push({ ...item, deleted: true });
      if (setup)
        starter.forEach((t, i) => {
          const existing = all.find((r) => r.id === "starter:" + t);
          if (f["pick" + i] === "Yes" && !existing)
            updates.push({ ...habit(t), id: "starter:" + t });
          else if (existing && f["pick" + i] === "No")
            updates.push({ ...existing, deleted: true });
        });
      await save(...updates);
      close();
    } catch (e) {
      fail(e instanceof z.ZodError ? "Enter a title." : String(e));
    }
  });
  return (
    <Modal close={close}>
      <h2>
        {setup
          ? "Welcome to Bloom"
          : k === "Settings"
            ? "Preferences"
            : (editing ? "Edit " : "New ") + k.toLowerCase()}
      </h2>
      {setup && (
        <p>Choose a rhythm that feels right. You can change it anytime.</p>
      )}
      <form onSubmit={submit}>
        <div className="gridform">
          {["Habit", "Task", "Entry", "Activity", "Template"].includes(k) &&
            field("title", "Title", "text", true)}
          {!["Settings", "Schedule", "Template"].includes(k) &&
            field(
              "date",
              k === "Task" ? "Due date" : k === "Sleep" ? "Wake date" : "Date",
              "date",
              true,
            )}
          {["Habit", "Task", "Activity"].includes(k) && (
            <>
              {field("category", "Category")}
              <datalist id="cats">
                {Array.from(
                  new Set([
                    "Personal",
                    "Work",
                    "Health",
                    "Learning",
                    ...all.map((r) => r.f.category).filter(Boolean),
                  ]),
                ).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </datalist>
              {num("duration", "Minutes")}
              {field("repeat", "Repeat", [
                ...(k === "Habit" ? [] : ["Once"]),
                "Daily",
                "Weekdays",
                "Weekends",
                "Weekly",
                ...(k === "Habit"
                  ? ["Selected days", "Interval", "Times per week"]
                  : []),
              ])}
              {repeat === "Selected days" &&
                field("days", "Days · Sun 0 to Sat 6, e.g. 135", "text", true)}
              {repeat === "Interval" && num("every", "Every N days")}
              {repeat === "Times per week" && num("times", "Days per week", 7)}
              {field("remind", "Reminder", "time")}
            </>
          )}
          {k === "Habit" && (
            <>
              {field("icon", "Icon", [
                "Walk",
                "Book",
                "Flower",
                "Water",
                "Heart",
                "Sun",
                "Leaf",
                "Coffee",
              ])}
              {field("status", "Status", ["Active", "Paused", "Archived"])}
              {field("measure", "Measure", [
                "Yes/no",
                "Count",
                "Duration",
                "Quantity",
              ])}
              {measure !== "Yes/no" &&
                field(
                  "goal",
                  measure === "Duration" ? "Goal (minutes)" : "Goal",
                  "number",
                  true,
                )}
              {measure === "Quantity" && field("unit", "Unit")}
            </>
          )}
          {k === "Activity" && (
            <>
              {hour("time", "Start")}
              {field("mode", "Timing", ["Fixed", "Flexible"])}
            </>
          )}
          {k === "Task" && (
            <>
              {field("priority", "Priority", ["Medium", "High", "Low"])}
              {field("time", "Deadline", "time")}
              {field("subtasks", "Subtasks · one per line", "area")}
              {field("notes", "Notes", "area")}
            </>
          )}
          {k === "Water" && (
            <>
              {num("amount", "Amount (ml)", 10000)}
              {hour("time", "Time")}
            </>
          )}
          {k === "Sleep" && (
            <>
              {hour("bed", "Bedtime")}
              {hour("wake", "Wake time")}
              {field("quality", "Quality", ["", "Restful", "Fair", "Restless"])}
              {field("notes", "Notes", "area")}
            </>
          )}
          {k === "Entry" && (
            <>
              {field("tags", "Tags")}
              {hour("time", "Time")}
              <label className="wide">
                Reflection prompt
                <select
                  onChange={(e) =>
                    setValue(
                      "notes",
                      (watch("notes") || "") + "\n" + e.target.value + "\n",
                    )
                  }
                >
                  <option value="">Choose a prompt</option>
                  {[
                    "What made me smile?",
                    "What am I learning?",
                    "What can I let go of?",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              {field("notes", "Your thoughts", "area", true)}
            </>
          )}
          {k === "Check-in" && (
            <>
              {["Mood", "Energy", "Stress"].map((t) =>
                field(t, t + " · low to high", ["3", "1", "2", "4", "5"]),
              )}
              {field("good", "What went well?", "area")}
              {field("improve", "What could I improve?", "area")}
              {field("notes", "Notes", "area")}
            </>
          )}
          {k === "Template" && (
            <>
              {field("type", "Type", ["Activity", "Task", "Habit", "Entry"])}
              {field(
                "lines",
                "One title per line · optional | minutes | HH:MM | day offset",
                "area",
                true,
              )}
            </>
          )}
          {k === "Settings" && field("name", "Display name")}
          {(k === "Settings" || k === "Schedule") && (
            <>
              {hour("wake", "Wake up")}
              {hour("bed", "Bedtime")}
              {hour("start", "Work / study start")}
              {hour("end", "Work / study end")}
              {!setup && (
                <>
                  {num("flex", "Flexibility (min)", 180, 0)}
                  {field(
                    "target",
                    "Sleep target (hours)",
                    "number",
                    true,
                    1,
                    24,
                  )}
                </>
              )}
            </>
          )}
          {k === "Settings" && (
            <>
              {num("goal", "Water target (ml)", 20000)}
              {field("notifications", "In-app reminders", ["Off", "On"])}
              {setup ? (
                starter.map((t, i) =>
                  field(
                    "pick" + i,
                    t,
                    all.some((x) => x.id === "starter:" + t)
                      ? ["Yes", "No"]
                      : ["No", "Yes"],
                  ),
                )
              ) : (
                <>
                  {field("unit", "Water units", ["ml", "fl oz"])}
                  {field("first", "Week starts", ["Monday", "Sunday"])}
                  {num("duration", "Default activity (min)")}
                  {field("theme", "Theme", ["Automatic", "Light", "Dark"])}
                  {field("motion", "Animation", ["Normal", "Gentle", "Off"])}
                  {num("interval", "Water interval (min, 0 off)", 1440, 0)}
                  {hour("from", "Water start")}
                  {hour("to", "Water end")}
                  {["Bedtime", "Wind-down", "Wake-up", "Journal"].map((t) =>
                    field(t, t + " reminder", "time"),
                  )}
                  {field("frequency", "Backup interval (minutes)", [
                    "15",
                    "30",
                    "60",
                    "360",
                    "1440",
                  ])}
                  {field("retain", "Keep backups", ["7", "15", "30"])}
                </>
              )}
            </>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button className="primary">Save</button>
          {editing && k !== "Settings" && (
            <button
              type="button"
              onClick={async () => {
                if (confirm("Delete this item?")) {
                  await remove(item);
                  close();
                }
              }}
            >
              <Trash2 /> Delete
            </button>
          )}
          {setup && (
            <button
              type="button"
              onClick={() => {
                save({ ...item, f: { ...item.f, setup: "yes" } });
                close();
              }}
            >
              Skip
            </button>
          )}
          {(k === "Task" ||
            k === "Habit" ||
            k === "Activity" ||
            k === "Entry") && (
            <button
              type="button"
              onClick={async () => {
                const f = watch();
                if (f.title) {
                  await save(
                    row(
                      "Template",
                      {
                        title: f.title,
                        type: k,
                        lines: [f.title, f.duration, f.time].join("|"),
                        source: JSON.stringify({
                          ...f,
                          done: "",
                          checks: "",
                          link: "",
                          series: "",
                          skip: "",
                        }),
                      },
                      day(),
                    ),
                  );
                  close();
                } else fail("Enter a title first");
              }}
            >
              Save as template
            </button>
          )}
        </footer>
      </form>
    </Modal>
  );
}
