import { day, shift, duration, type Row } from "../database/database";
export const encode = (records: Row[]) =>
  JSON.stringify({ version: 2, records });
export function download(rows: Row[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([encode(rows)], { type: "application/json" }),
  );
  a.download = "Bloom-" + day() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export async function workbook(rows: Row[]) {
  const all = rows.filter((r) => !r.deleted),
    { report } = await import("../features/Insights"),
    X = await import("xlsx");
  const book = X.utils.book_new();
  function sheet(name: string, data: object[]) {
    const ws = X.utils.json_to_sheet(
      data.length ? data : [{ Status: "No records" }],
    );
    ws["!cols"] = Object.keys(data[0] || { Status: "" }).map((k) => ({
      wch: Math.min(
        48,
        Math.max(
          16,
          k.length + 3,
          ...data
            .slice(0, 200)
            .map((r) => String(r[k as keyof typeof r] ?? "").length + 2),
        ),
      ),
    }));
    if (ws["!ref"]) ws["!autofilter"] = { ref: ws["!ref"] };
    X.utils.book_append_sheet(book, ws, name);
  }
  sheet("Overview", [report(all, day(), 30).summary]);
  for (const [name, kind] of Object.entries({
    Habits: "Habit",
    "Habit History": "Log",
    Tasks: "Task",
    "Daily Planner": "Activity",
    Sleep: "Sleep",
    Water: "Water",
    Journal: "Entry",
    "Mood and Energy": "Check-in",
  })) {
    sheet(
      name,
      all
        .filter((r) => r.kind === kind)
        .map((r) => ({
          Date: r.date,
          ...Object.fromEntries(
            Object.entries(r.f).map(([k, v]) => [
              k[0].toUpperCase() + k.slice(1),
              [
                "duration",
                "amount",
                "Mood",
                "Energy",
                "Stress",
                "goal",
              ].includes(k)
                ? Number(v)
                : v,
            ]),
          ),
          ...(kind === "Sleep" ? { Hours: +duration(r).toFixed(2) } : {}),
        })),
    );
  }
  for (const n of [7, 30])
    sheet(
      n === 7 ? "Weekly Summary" : "Monthly Summary",
      Array.from(
        { length: 12 },
        (_, i) => report(all, shift(day(), -i * n), n).summary,
      ),
    );
  X.writeFile(book, "Bloom-" + day() + ".xlsx");
}
