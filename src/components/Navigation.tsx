import {
  House,
  CircleCheckBig,
  CalendarDays,
  BookOpen,
  ChartNoAxesColumn,
  ListChecks,
  Droplets,
  Moon,
  LayoutGrid,
  Settings,
  Sprout,
  Leaf,
} from "lucide-react";
const nav = {
  Home: House,
  Habits: CircleCheckBig,
  Planner: CalendarDays,
  Journal: BookOpen,
  Insights: ChartNoAxesColumn,
  Tasks: ListChecks,
  Water: Droplets,
  Sleep: Moon,
  Templates: LayoutGrid,
  Settings,
};
export type Page = keyof typeof nav;
export function Navigation({
  page,
  go,
}: {
  page: Page;
  go: (v: Page) => void;
}) {
  return (
    <aside>
      <button className="brand" onClick={() => go("Home")}>
        <Sprout />
        Bloom
      </button>
      <nav>
        {Object.entries(nav).map(([v, Icon], i) => (
          <button
            className={page === v ? "active" : ""}
            key={v}
            onClick={() => go(v as Page)}
          >
            {i === 5 && <span>MY SPACE</span>}
            <Icon />
            {v}
          </button>
        ))}
      </nav>
      <div className="asideFoot">
        <Leaf />
        Little steps,
        <br />
        lasting change.
      </div>
    </aside>
  );
}
