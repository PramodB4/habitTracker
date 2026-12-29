import { useState } from "react";
import { Modal } from "./Editor";
import {
  Ellipsis,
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
const space = Object.entries(nav).slice(5);
export function Navigation({
  page,
  go,
}: {
  page: Page;
  go: (v: Page) => void;
}) {
  const [expanded, setExpanded] = useState(false);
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
        <button
          className={`more-nav ${space.some(([name]) => name === page) ? "active" : ""}`}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          onClick={() => setExpanded(true)}
        >
          <Ellipsis />
          More
        </button>
      </nav>
      {expanded && (
        <Modal close={() => setExpanded(false)}>
          <h2>My Space</h2>
          {space.map(([name, Icon]) => (
            <button
              key={name}
              className="space-link"
              aria-current={page === name ? "page" : undefined}
              onClick={() => {
                setExpanded(false);
                go(name as Page);
              }}
            >
              <Icon />
              {name}
            </button>
          ))}
        </Modal>
      )}
      <div className="asideFoot">
        <Leaf />
        Little steps,
        <br />
        lasting change.
      </div>
    </aside>
  );
}
